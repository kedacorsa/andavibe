import type { Tx } from '@andavibe/db';
import {
  type AdminPlace,
  type CreatePlaceInput,
  LOCALES,
  type PlaceMediaInput,
  type UpdatePlaceInput,
} from '@andavibe/shared';
import type { AppDeps } from '../../app';
import { type AuditActor, recordAudit } from '../../lib/audit';
import { contentChanged } from '../../lib/content-version';
import type { TenantContext } from '../../lib/context';
import { AppError, type ErrorDetail } from '../../lib/errors';
import { uniqueViolationOf } from '../../lib/pg-errors';
import { firstFreeSlug, slugify } from '../../lib/slug';
import { requirePlace } from './admin-places.read';
import {
  existingMedia,
  firstPublishedAt,
  insertPlace,
  isPlaceCategory,
  isStopOfPublishedRoute,
  type PlaceInsert,
  type PlaceTextsValues,
  replacePlaceMedia,
  setStatus,
  slugsLike,
  slugTaken,
  updatePlaceRow,
  upsertTexts,
  zoneExists,
} from './admin-places.repo';

type FieldsInput = Omit<UpdatePlaceInput, 'slug' | 'translations'>;
type Kind = AdminPlace['kind'];

const invalid = (details: ErrorDetail[]) => new AppError('validation_failed', undefined, details);

/**
 * Category and zone must exist in the catalog and in this city; else 400 naming the field.
 * The time from the city belongs to getaways only (D-052).
 */
async function assertReferences(tx: Tx, kind: Kind, fields: FieldsInput): Promise<void> {
  const details: ErrorDetail[] = [];
  if (kind !== 'getaway' && fields.travelMinutes !== undefined && fields.travelMinutes !== null) {
    details.push({ path: 'body.travelMinutes', code: 'not_allowed' });
  }
  if (fields.categoryId && !(await isPlaceCategory(tx, fields.categoryId))) {
    details.push({ path: 'body.categoryId', code: 'invalid_reference' });
  }
  if (fields.zoneId && !(await zoneExists(tx, fields.zoneId))) {
    details.push({ path: 'body.zoneId', code: 'invalid_reference' });
  }
  if (details.length > 0) throw invalid(details);
}

/** The columns of places that the input sets; untouched fields stay as they are. */
function placeColumns(fields: FieldsInput): Partial<PlaceInsert> {
  const columns: Partial<PlaceInsert> = {};
  if (fields.categoryId !== undefined) columns.categoryId = fields.categoryId;
  if (fields.zoneId !== undefined) columns.zoneId = fields.zoneId;
  if (fields.location !== undefined) columns.location = fields.location;
  if (fields.address !== undefined) columns.address = fields.address;
  if (fields.isIconic !== undefined) columns.isIconic = fields.isIconic;
  if (fields.isFree !== undefined) columns.isFree = fields.isFree;
  if (fields.visitMinutes !== undefined) columns.visitMinutes = fields.visitMinutes;
  if (fields.websiteUrl !== undefined) columns.websiteUrl = fields.websiteUrl;
  if (fields.travelMinutes !== undefined) columns.travelMinutes = fields.travelMinutes;
  return columns;
}

/**
 * Saves the texts of each locale sent. A locale row exists only with a name, so English
 * texts without an English name answer 400 (docs/02-modelo-de-datos.md).
 */
async function saveTexts(
  tx: Tx,
  key: { tenantId: string; placeId: string },
  current: AdminPlace['translations'] | null,
  translations: UpdatePlaceInput['translations'],
): Promise<void> {
  for (const locale of LOCALES) {
    const input = translations?.[locale];
    if (!input) continue;
    // Zod leaves out the fields that were not sent, so only those sent are written.
    const values: PlaceTextsValues = input;
    const name = values.name ?? current?.[locale]?.name;
    if (!name) {
      throw invalid([{ path: `body.translations.${locale}.name`, code: 'required' }]);
    }
    await upsertTexts(tx, { ...key, locale }, { ...values, name });
  }
}

/** A published place must keep meeting the rule after any change; else 422 and nothing saved. */
function assertStillPublishable(place: AdminPlace): void {
  if (place.status === 'published' && place.missing.length > 0) {
    throw new AppError('not_publishable', undefined, place.missing);
  }
}

/** Two editors can create the same name at once; each try after a clash moves to the next suffix. */
const MAX_SLUG_ATTEMPTS = 10;
const SLUG_CONSTRAINT = 'places_tenant_slug_unique';

/**
 * Inserts with the first free slug. Another transaction may take that slug between the
 * check and the insert, so each insert runs in a savepoint: a clash on the slug rolls back
 * only the savepoint, and the next suffix is tried.
 */
async function insertWithFreeSlug(
  tx: Tx,
  base: string,
  values: Omit<PlaceInsert, 'slug'>,
): Promise<string> {
  const taken = await slugsLike(tx, base);
  for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt += 1) {
    const slug = firstFreeSlug(base, taken);
    try {
      return await tx.transaction((savepoint) => insertPlace(savepoint, { ...values, slug }));
    } catch (error) {
      if (uniqueViolationOf(error)?.constraint !== SLUG_CONSTRAINT) throw error;
      taken.add(slug);
    }
  }
  throw new AppError('conflict', 'No se encontró un slug libre');
}

/** Creates a draft of a place, getaway or stop. Only the Spanish name is needed (D-036, D-053). */
export async function createPanelPlace(
  deps: Pick<AppDeps, 'db'>,
  tenant: TenantContext,
  actor: AuditActor,
  input: CreatePlaceInput,
): Promise<AdminPlace> {
  return deps.db.withTenant({ tenantId: tenant.id, userId: actor.userId }, async (tx) => {
    const { kind, ...fields } = input;
    await assertReferences(tx, kind, fields);
    const placeId = await insertWithFreeSlug(tx, slugify(input.translations.es.name), {
      ...placeColumns(fields),
      tenantId: tenant.id,
      kind,
      status: 'draft',
      createdBy: actor.userId,
      updatedBy: actor.userId,
    });
    await saveTexts(tx, { tenantId: tenant.id, placeId }, null, input.translations);
    await recordAudit(tx, tenant.id, actor, {
      action: 'place.create',
      entityType: 'place',
      entityId: placeId,
      changes: input,
    });
    return requirePlace(tx, placeId);
  });
}

/** Edits data and texts. The slug changes only while the place was never published. */
export async function updatePanelPlace(
  deps: Pick<AppDeps, 'db' | 'redis' | 'logger' | 'webCache'>,
  tenant: TenantContext,
  actor: AuditActor,
  id: string,
  input: UpdatePlaceInput,
): Promise<AdminPlace> {
  const place = await deps.db.withTenant(
    { tenantId: tenant.id, userId: actor.userId },
    async (tx) => {
      const current = await requirePlace(tx, id);
      const { slug, translations, ...fields } = input;
      if (slug !== undefined && slug !== current.slug) {
        if (current.publishedAt !== null) {
          throw new AppError('conflict', 'El slug no cambia después de publicar');
        }
        if (await slugTaken(tx, slug, id)) throw new AppError('conflict', 'El slug ya existe');
      }
      await assertReferences(tx, current.kind, fields);
      await updatePlaceRow(tx, id, {
        ...placeColumns(fields),
        ...(slug === undefined ? {} : { slug }),
        updatedBy: actor.userId,
      });
      await saveTexts(tx, { tenantId: tenant.id, placeId: id }, current.translations, translations);
      const updated = await requirePlace(tx, id);
      assertStillPublishable(updated);
      await recordAudit(tx, tenant.id, actor, {
        action: 'place.update',
        entityType: 'place',
        entityId: id,
        changes: input,
      });
      return updated;
    },
  );
  // A draft is not public: only a published place leaves the public cache behind (D-043).
  if (place.status === 'published') await contentChanged(deps, tenant.slug);
  return place;
}

/** Replaces the photos of a place, in order, with at most one cover. */
export async function setPanelPlaceMedia(
  deps: Pick<AppDeps, 'db' | 'redis' | 'logger' | 'webCache'>,
  tenant: TenantContext,
  actor: AuditActor,
  id: string,
  input: PlaceMediaInput,
): Promise<AdminPlace> {
  const place = await deps.db.withTenant(
    { tenantId: tenant.id, userId: actor.userId },
    async (tx) => {
      await requirePlace(tx, id);
      const found = await existingMedia(
        tx,
        input.items.map((item) => item.mediaId),
      );
      const unknown = input.items.flatMap((item, index) =>
        found.has(item.mediaId)
          ? []
          : [{ path: `body.items.${String(index)}.mediaId`, code: 'invalid_reference' }],
      );
      if (unknown.length > 0) throw invalid(unknown);
      await replacePlaceMedia(tx, { tenantId: tenant.id, placeId: id }, input.items);
      await updatePlaceRow(tx, id, { updatedBy: actor.userId });
      const updated = await requirePlace(tx, id);
      assertStillPublishable(updated);
      await recordAudit(tx, tenant.id, actor, {
        action: 'place.media',
        entityType: 'place',
        entityId: id,
        changes: input,
      });
      return updated;
    },
  );
  if (place.status === 'published') await contentChanged(deps, tenant.slug);
  return place;
}

type Transition = 'publish' | 'unpublish' | 'archive';

/** Which statuses each transition starts from (docs/03-api.md). */
const ALLOWED_FROM: Record<Transition, AdminPlace['status'][]> = {
  publish: ['draft'],
  unpublish: ['published', 'archived'],
  archive: ['draft', 'published'],
};

/**
 * Publishes, unpublishes or archives. Publishing checks the rule first and answers 422 with
 * what is missing; a transition from the wrong status answers 409.
 */
export async function changePanelPlaceStatus(
  deps: Pick<AppDeps, 'db' | 'redis' | 'logger' | 'webCache'>,
  tenant: TenantContext,
  actor: AuditActor,
  id: string,
  transition: Transition,
): Promise<AdminPlace> {
  const { place, from } = await deps.db.withTenant(
    { tenantId: tenant.id, userId: actor.userId },
    async (tx) => {
      const current = await requirePlace(tx, id);
      if (!ALLOWED_FROM[transition].includes(current.status)) {
        throw new AppError('conflict', `No se puede ${transition} desde ${current.status}`);
      }
      // A published route keeps every stop published: take it out of the route first (D-052).
      if (
        current.status === 'published' &&
        transition !== 'publish' &&
        (await isStopOfPublishedRoute(tx, id))
      ) {
        throw new AppError('conflict', 'Es parada de una ruta publicada');
      }
      if (transition === 'publish') {
        if (current.missing.length > 0) {
          throw new AppError('not_publishable', undefined, current.missing);
        }
        await setStatus(tx, id, {
          status: 'published',
          publishedAt: firstPublishedAt,
          updatedBy: actor.userId,
        });
      } else {
        const status = transition === 'archive' ? 'archived' : 'draft';
        await setStatus(tx, id, { status, updatedBy: actor.userId });
      }
      await recordAudit(tx, tenant.id, actor, {
        action: `place.${transition}`,
        entityType: 'place',
        entityId: id,
        changes: { from: current.status },
      });
      return { place: await requirePlace(tx, id), from: current.status };
    },
  );
  // Leaving or reaching published changes what the public sees (D-043).
  if (from === 'published' || place.status === 'published') {
    await contentChanged(deps, tenant.slug);
  }
  return place;
}
