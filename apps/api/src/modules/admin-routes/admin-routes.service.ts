import type { Tx } from '@andavibe/db';
import {
  type AdminRoute,
  type CreateRouteInput,
  LOCALES,
  type RouteStopsInput,
  type UpdateRouteInput,
} from '@andavibe/shared';
import type { AppDeps } from '../../app';
import { type AuditActor, recordAudit } from '../../lib/audit';
import { bumpContentVersion } from '../../lib/content-version';
import type { TenantContext } from '../../lib/context';
import { AppError, type ErrorDetail } from '../../lib/errors';
import { uniqueViolationOf } from '../../lib/pg-errors';
import { firstFreeSlug, slugify } from '../../lib/slug';
import { requireRoute } from './admin-routes.read';
import {
  firstPublishedAt,
  insertRoute,
  mediaExists,
  replaceStops,
  type RouteInsert,
  type RouteTextsValues,
  routeSlugsLike,
  routeSlugTaken,
  updateRouteRow,
  upsertRouteTexts,
  usablePlaces,
} from './admin-routes.repo';

type FieldsInput = Omit<UpdateRouteInput, 'slug' | 'translations'>;
type Deps = Pick<AppDeps, 'db' | 'redis' | 'logger'>;

const invalid = (details: ErrorDetail[]) => new AppError('validation_failed', undefined, details);

/** The cover must be media of this city; else 400 naming the field. */
async function assertCover(tx: Tx, fields: FieldsInput): Promise<void> {
  if (fields.coverMediaId && !(await mediaExists(tx, fields.coverMediaId))) {
    throw invalid([{ path: 'body.coverMediaId', code: 'invalid_reference' }]);
  }
}

/** The columns of routes that the input sets; untouched fields stay as they are. */
type RouteColumns = Partial<
  Pick<RouteInsert, 'mode' | 'durationMinutes' | 'distanceKm' | 'coverMediaId'>
>;

function routeColumns(fields: FieldsInput): RouteColumns {
  const columns: RouteColumns = {};
  if (fields.mode !== undefined) columns.mode = fields.mode;
  if (fields.durationMinutes !== undefined) columns.durationMinutes = fields.durationMinutes;
  if (fields.distanceKm !== undefined) {
    columns.distanceKm = fields.distanceKm === null ? null : fields.distanceKm.toFixed(2);
  }
  if (fields.coverMediaId !== undefined) columns.coverMediaId = fields.coverMediaId;
  return columns;
}

/** As in places: a locale row exists only with a name. */
async function saveTexts(
  tx: Tx,
  key: { tenantId: string; routeId: string },
  current: AdminRoute['translations'] | null,
  translations: UpdateRouteInput['translations'],
): Promise<void> {
  for (const locale of LOCALES) {
    const input = translations?.[locale];
    if (!input) continue;
    const values: RouteTextsValues = input;
    const name = values.name ?? current?.[locale]?.name;
    if (!name) {
      throw invalid([{ path: `body.translations.${locale}.name`, code: 'required' }]);
    }
    await upsertRouteTexts(tx, { ...key, locale }, { ...values, name });
  }
}

/** A published route must keep meeting the rule after any change; else 422 and nothing saved. */
function assertStillPublishable(route: AdminRoute): void {
  if (route.status === 'published' && route.missing.length > 0) {
    throw new AppError('not_publishable', undefined, route.missing);
  }
}

const MAX_SLUG_ATTEMPTS = 10;
const SLUG_CONSTRAINT = 'routes_tenant_slug_unique';

/** Inserts with the first free slug, each try in a savepoint, as places do. */
async function insertWithFreeSlug(
  tx: Tx,
  base: string,
  values: Omit<RouteInsert, 'slug'>,
): Promise<string> {
  const taken = await routeSlugsLike(tx, base);
  for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt += 1) {
    const slug = firstFreeSlug(base, taken);
    try {
      return await tx.transaction((savepoint) => insertRoute(savepoint, { ...values, slug }));
    } catch (error) {
      if (uniqueViolationOf(error)?.constraint !== SLUG_CONSTRAINT) throw error;
      taken.add(slug);
    }
  }
  throw new AppError('conflict', 'No se encontró un slug libre');
}

/** Creates a draft. Only the Spanish name is needed. */
export async function createPanelRoute(
  deps: Pick<AppDeps, 'db'>,
  tenant: TenantContext,
  actor: AuditActor,
  input: CreateRouteInput,
): Promise<AdminRoute> {
  return deps.db.withTenant({ tenantId: tenant.id, userId: actor.userId }, async (tx) => {
    const { translations, ...fields } = input;
    await assertCover(tx, fields);
    const routeId = await insertWithFreeSlug(tx, slugify(translations.es.name), {
      ...routeColumns(fields),
      mode: fields.mode,
      tenantId: tenant.id,
      status: 'draft',
      createdBy: actor.userId,
      updatedBy: actor.userId,
    });
    await saveTexts(tx, { tenantId: tenant.id, routeId }, null, translations);
    await recordAudit(tx, tenant.id, actor, {
      action: 'route.create',
      entityType: 'route',
      entityId: routeId,
      changes: input,
    });
    return requireRoute(tx, routeId);
  });
}

/** Edits data and texts. The slug changes only while the route was never published. */
export async function updatePanelRoute(
  deps: Deps,
  tenant: TenantContext,
  actor: AuditActor,
  id: string,
  input: UpdateRouteInput,
): Promise<AdminRoute> {
  const route = await deps.db.withTenant(
    { tenantId: tenant.id, userId: actor.userId },
    async (tx) => {
      const current = await requireRoute(tx, id);
      const { slug, translations, ...fields } = input;
      if (slug !== undefined && slug !== current.slug) {
        if (current.publishedAt !== null) {
          throw new AppError('conflict', 'El slug no cambia después de publicar');
        }
        if (await routeSlugTaken(tx, slug, id)) throw new AppError('conflict', 'El slug ya existe');
      }
      await assertCover(tx, fields);
      await updateRouteRow(tx, id, {
        ...routeColumns(fields),
        ...(slug === undefined ? {} : { slug }),
        updatedBy: actor.userId,
      });
      await saveTexts(tx, { tenantId: tenant.id, routeId: id }, current.translations, translations);
      const updated = await requireRoute(tx, id);
      assertStillPublishable(updated);
      await recordAudit(tx, tenant.id, actor, {
        action: 'route.update',
        entityType: 'route',
        entityId: id,
        changes: input,
      });
      return updated;
    },
  );
  if (route.status === 'published') await bumpContentVersion(deps, tenant.slug);
  return route;
}

/** Replaces the ordered stops of a route, keeping the rows and notes of those that stay. */
export async function setPanelRouteStops(
  deps: Deps,
  tenant: TenantContext,
  actor: AuditActor,
  id: string,
  input: RouteStopsInput,
): Promise<AdminRoute> {
  const route = await deps.db.withTenant(
    { tenantId: tenant.id, userId: actor.userId },
    async (tx) => {
      await requireRoute(tx, id);
      const usable = await usablePlaces(
        tx,
        input.items.map((item) => item.placeId),
      );
      const unknown = input.items.flatMap((item, index) =>
        usable.has(item.placeId)
          ? []
          : [{ path: `body.items.${String(index)}.placeId`, code: 'invalid_reference' }],
      );
      if (unknown.length > 0) throw invalid(unknown);
      await replaceStops(tx, { tenantId: tenant.id, routeId: id }, input.items);
      await updateRouteRow(tx, id, { updatedBy: actor.userId });
      const updated = await requireRoute(tx, id);
      assertStillPublishable(updated);
      await recordAudit(tx, tenant.id, actor, {
        action: 'route.stops',
        entityType: 'route',
        entityId: id,
        changes: input,
      });
      return updated;
    },
  );
  if (route.status === 'published') await bumpContentVersion(deps, tenant.slug);
  return route;
}

type Transition = 'publish' | 'unpublish' | 'archive';

const ALLOWED_FROM: Record<Transition, AdminRoute['status'][]> = {
  publish: ['draft'],
  unpublish: ['published', 'archived'],
  archive: ['draft', 'published'],
};

/** Publishes, unpublishes or archives, with the same answers as places (docs/03-api.md). */
export async function changePanelRouteStatus(
  deps: Deps,
  tenant: TenantContext,
  actor: AuditActor,
  id: string,
  transition: Transition,
): Promise<AdminRoute> {
  const { route, from } = await deps.db.withTenant(
    { tenantId: tenant.id, userId: actor.userId },
    async (tx) => {
      const current = await requireRoute(tx, id);
      if (!ALLOWED_FROM[transition].includes(current.status)) {
        throw new AppError('conflict', `No se puede ${transition} desde ${current.status}`);
      }
      if (transition === 'publish') {
        if (current.missing.length > 0) {
          throw new AppError('not_publishable', undefined, current.missing);
        }
        await updateRouteRow(tx, id, {
          status: 'published',
          publishedAt: firstPublishedAt,
          updatedBy: actor.userId,
        });
      } else {
        const status = transition === 'archive' ? 'archived' : 'draft';
        await updateRouteRow(tx, id, { status, updatedBy: actor.userId });
      }
      await recordAudit(tx, tenant.id, actor, {
        action: `route.${transition}`,
        entityType: 'route',
        entityId: id,
        changes: { from: current.status },
      });
      return { route: await requireRoute(tx, id), from: current.status };
    },
  );
  if (from === 'published' || route.status === 'published') {
    await bumpContentVersion(deps, tenant.slug);
  }
  return route;
}
