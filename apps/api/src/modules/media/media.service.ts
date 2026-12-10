import {
  type AdminMediaQuery,
  MAX_MEDIA_BYTES,
  MEDIA_FORMATS,
  type MediaFormat,
  type MediaLibraryItem,
  mediaLibraryItemSchema,
  type RegisterMediaInput,
  type StaffRole,
  type UpdateMediaInput,
  can,
} from '@andavibe/shared';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { type AuditActor, recordAudit } from '../../lib/audit';
import type { SignedUpload, StoredImage } from '../../lib/cloudinary';
import type { TenantContext } from '../../lib/context';
import { decodeCursor, paginate } from '../../lib/cursor';
import { contentChanged } from '../../lib/content-version';
import { AppError } from '../../lib/errors';
import {
  deleteMedia,
  findMedia,
  insertMedia,
  listMedia,
  type MediaCursor,
  mediaInUse,
  type MediaRow,
  updateMedia,
} from './media.repo';

const cursorSchema = z.object({ createdMs: z.number().min(0), id: z.uuid() });

/** Every image of a city lives in its own Cloudinary folder (D-038). */
export function cityFolder(tenant: TenantContext): string {
  return `andavibe/${tenant.slug}`;
}

const refused = (code: string) =>
  new AppError('validation_failed', undefined, [{ path: 'body.publicId', code }]);

function toItem(row: MediaRow): MediaLibraryItem {
  return mediaLibraryItemSchema.parse({
    id: row.id,
    publicId: row.publicId,
    width: row.width,
    height: row.height,
    format: row.format,
    bytes: row.bytes,
    kind: row.kind,
    credit: row.credit,
    license: row.license,
    sourceUrl: row.sourceUrl,
    createdBy: row.createdBy,
    altEs: row.altEs,
    altEn: row.altEn,
    createdAt: row.createdAt.toISOString(),
  });
}

/** POST /media/sign: a direct upload into the city folder, for jpg, png and webp only. */
export function signMediaUpload(deps: Pick<AppDeps, 'media'>, tenant: TenantContext): SignedUpload {
  return deps.media.signUpload(cityFolder(tenant));
}

/** The accepted format of a stored image, or why it is refused (control 16). */
function check(stored: StoredImage): { format: MediaFormat } | { problem: string } {
  const format = MEDIA_FORMATS.find((allowed) => allowed === stored.format);
  if (stored.resourceType !== 'image' || !format) return { problem: 'unsupported_format' };
  if (stored.bytes > MAX_MEDIA_BYTES) return { problem: 'file_too_large' };
  return { format };
}

/**
 * Registers an image the browser already uploaded. Nothing the browser says about the file
 * is trusted: format, size and dimensions come from Cloudinary. An image of another type or
 * over 10 MB is refused and deleted from Cloudinary (control 16, D-038).
 */
export async function registerMedia(
  deps: Pick<AppDeps, 'db' | 'media' | 'logger'>,
  tenant: TenantContext,
  actor: AuditActor,
  input: RegisterMediaInput,
): Promise<MediaLibraryItem> {
  if (!input.publicId.startsWith(`${cityFolder(tenant)}/`)) throw refused('outside_city_folder');
  const stored = await deps.media.describe(input.publicId);
  if (!stored) throw refused('not_uploaded');

  const result = check(stored);
  if ('problem' in result) {
    await deps.media.destroy(input.publicId).catch((error: unknown) => {
      deps.logger.warn(
        { reason: error instanceof Error ? error.message : 'unknown' },
        'refused image was not deleted from Cloudinary',
      );
    });
    throw refused(result.problem);
  }

  return deps.db.withTenant({ tenantId: tenant.id, userId: actor.userId }, async (tx) => {
    const row = await insertMedia(tx, {
      tenantId: tenant.id,
      publicId: input.publicId,
      width: stored.width,
      height: stored.height,
      format: result.format,
      bytes: stored.bytes,
      kind: input.kind,
      credit: input.credit,
      license: input.license,
      sourceUrl: input.sourceUrl ?? null,
      altEs: input.altEs,
      altEn: input.altEn,
      createdBy: actor.userId,
    });
    await recordAudit(tx, tenant.id, actor, {
      action: 'media.create',
      entityType: 'media',
      entityId: row.id,
      changes: input,
    });
    return toItem(row);
  });
}

/** GET /media: the library of the city, newest first. */
export async function listMediaLibrary(
  deps: Pick<AppDeps, 'db'>,
  tenant: TenantContext,
  query: AdminMediaQuery,
) {
  const after = decodeCursor(query.cursor, cursorSchema);
  const rows = await deps.db.withTenant({ tenantId: tenant.id }, (tx) =>
    listMedia(tx, { query, after }),
  );
  const { items, nextCursor } = paginate(rows, query.limit, (last): MediaCursor => ({
    createdMs: last.createdMs,
    id: last.row.id,
  }));
  return { data: items.map((item) => toItem(item.row)), page: { nextCursor, limit: query.limit } };
}

/**
 * PATCH /media/{id}: credit, license, source, kind and alternative text (D-048). The public
 * pages show the credit and the alt text, so an image in use leaves the city's content cache
 * behind after the commit, in Redis and on the web (D-071).
 */
export async function editMedia(
  deps: Pick<AppDeps, 'db' | 'redis' | 'logger' | 'webCache'>,
  tenant: TenantContext,
  actor: AuditActor,
  id: string,
  input: UpdateMediaInput,
): Promise<MediaLibraryItem> {
  const { item, inUse } = await deps.db.withTenant(
    { tenantId: tenant.id, userId: actor.userId },
    async (tx) => {
      if (!(await findMedia(tx, id))) throw new AppError('not_found');
      const row = await updateMedia(tx, id, input);
      await recordAudit(tx, tenant.id, actor, {
        action: 'media.update',
        entityType: 'media',
        entityId: id,
        changes: input,
      });
      return { item: toItem(row), inUse: await mediaInUse(tx, id) };
    },
  );
  if (inUse) await contentChanged(deps, tenant.slug);
  return item;
}

/**
 * DELETE /media/{id}: only an image nobody uses. The editor deletes only the images they
 * uploaded, checked against the session user (rule 4 of 05-permisos.md); admin and
 * superadmin delete any. The row goes first; Cloudinary after the commit.
 */
export async function removeMedia(
  deps: Pick<AppDeps, 'db' | 'media' | 'logger'>,
  tenant: TenantContext,
  actor: AuditActor & { role: StaffRole },
  id: string,
): Promise<void> {
  const publicId = await deps.db.withTenant(
    { tenantId: tenant.id, userId: actor.userId },
    async (tx) => {
      const row = await findMedia(tx, id);
      if (!row) throw new AppError('not_found');
      if (!can(actor.role, 'media.deleteAny') && row.createdBy !== actor.userId) {
        throw new AppError('forbidden');
      }
      if (await mediaInUse(tx, id)) throw new AppError('conflict', 'La imagen está en uso');
      await deleteMedia(tx, id);
      await recordAudit(tx, tenant.id, actor, {
        action: 'media.delete',
        entityType: 'media',
        entityId: id,
        changes: { publicId: row.publicId },
      });
      return row.publicId;
    },
  );
  await deps.media.destroy(publicId).catch((error: unknown) => {
    deps.logger.warn(
      { reason: error instanceof Error ? error.message : 'unknown' },
      'deleted image was not removed from Cloudinary',
    );
  });
}
