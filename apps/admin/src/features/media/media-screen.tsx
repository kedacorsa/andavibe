'use client';

import {
  can,
  MEDIA_ALT_MAX,
  MEDIA_KINDS,
  MEDIA_LICENSES,
  type MediaKind,
  type MediaLibraryItem,
  type MediaLicense,
  type StaffRole,
} from '@andavibe/shared';
import { type SyntheticEvent, useState } from 'react';
import { Button } from '../../components/button';
import { Field, Select } from '../../components/field';
import { ErrorNotice, Loading } from '../../components/status';
import { ApiError } from '../../lib/api';
import { api } from '../../lib/client';
import { errorText } from '../../lib/errors';
import { messages } from '../../lib/messages';
import { usePagedList } from '../../lib/use-api-data';
import { Photo } from '../places/photo';

/** Whether the delete button shows: any image for admin, the own ones for an editor. */
export function canDelete(role: StaffRole, userId: string, item: MediaLibraryItem): boolean {
  return can(role, 'media.deleteAny') || item.createdBy === userId;
}

/** The panel text for a refused delete: in use (409) or not one's own (403). */
export function deleteErrorText(error: unknown): string {
  if (error instanceof ApiError && error.code === 'conflict') return messages.media.inUse;
  if (error instanceof ApiError && error.code === 'forbidden') return messages.media.notOwn;
  return errorText(error);
}

interface Values {
  kind: MediaKind;
  credit: string;
  license: MediaLicense;
  sourceUrl: string;
  altEs: string;
  altEn: string;
}

function EditForm({
  item,
  onSave,
  onCancel,
}: {
  item: MediaLibraryItem;
  onSave: (values: Values) => Promise<void>;
  onCancel: () => void;
}) {
  const p = messages.placeForm;
  const [values, setValues] = useState<Values>({
    kind: item.kind,
    credit: item.credit,
    license: item.license,
    sourceUrl: item.sourceUrl ?? '',
    altEs: item.altEs ?? '',
    altEn: item.altEn ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const ready = [values.credit, values.altEs, values.altEn].every((text) => text.trim() !== '');
  const set = (key: keyof Values) => (event: { target: { value: string } }) => {
    setValues({ ...values, [key]: event.target.value });
  };

  function submit(event: SyntheticEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    onSave(values)
      .catch(setError)
      .finally(() => {
        setBusy(false);
      });
  }

  return (
    <form onSubmit={submit} className="mt-3 grid gap-x-4 text-sm md:grid-cols-2">
      <Field label={p.credit} name="credit" value={values.credit} onChange={set('credit')} />
      <Select label={p.license} name="license" value={values.license} onChange={set('license')}>
        {MEDIA_LICENSES.map((license) => (
          <option key={license} value={license}>
            {p.licenses[license]}
          </option>
        ))}
      </Select>
      <Select label={p.kind} name="kind" value={values.kind} onChange={set('kind')}>
        {MEDIA_KINDS.map((kind) => (
          <option key={kind} value={kind}>
            {p.kinds[kind]}
          </option>
        ))}
      </Select>
      <Field
        label={messages.media.source}
        name="sourceUrl"
        type="url"
        value={values.sourceUrl}
        onChange={set('sourceUrl')}
      />
      <Field
        label={p.altEs}
        name="altEs"
        lang="es"
        maxLength={MEDIA_ALT_MAX}
        value={values.altEs}
        onChange={set('altEs')}
      />
      <Field
        label={p.altEn}
        name="altEn"
        lang="en"
        maxLength={MEDIA_ALT_MAX}
        value={values.altEn}
        onChange={set('altEn')}
      />
      <div className="flex gap-2 md:col-span-2">
        <Button type="submit" disabled={busy || !ready}>
          {busy ? messages.common.saving : messages.common.save}
        </Button>
        <Button variant="plain" onClick={onCancel}>
          {messages.common.cancel}
        </Button>
      </div>
      {ready ? null : <p className="text-cta md:col-span-2">{p.altRequired}</p>}
      {error ? (
        <p role="alert" className="text-cta md:col-span-2">
          {errorText(error)}
        </p>
      ) : null}
    </form>
  );
}

/**
 * /{city}/medios: the library of the city. Credit, license and alternative text can be
 * corrected; an image nobody uses can be deleted (D-039, D-048).
 */
export function MediaScreen({
  city,
  role,
  userId,
}: {
  city: string;
  role: StaffRole;
  userId: string;
}) {
  const t = messages.media;
  const base = `/v1/${encodeURIComponent(city)}/admin/media`;
  const [kind, setKind] = useState<MediaKind | ''>('');
  const { state, reload, loadMore } = usePagedList<MediaLibraryItem>(
    kind ? `${base}?kind=${kind}` : base,
  );
  const [edited, setEdited] = useState<Record<string, MediaLibraryItem>>({});
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filter = (
    <label htmlFor="media-kind" className="mb-4 block">
      <span className="mb-1 block text-sm font-semibold">{t.filter}</span>
      <select
        id="media-kind"
        value={kind}
        onChange={(event) => {
          setKind(event.target.value as MediaKind | '');
        }}
        className="rounded-md border border-dark/30 bg-white px-3 py-2"
      >
        <option value="">{t.filterAll}</option>
        {MEDIA_KINDS.map((option) => (
          <option key={option} value={option}>
            {messages.placeForm.kinds[option]}
          </option>
        ))}
      </select>
    </label>
  );

  let body;
  if (state.status === 'loading') body = <Loading />;
  else if (state.status === 'error') body = <ErrorNotice error={state.error} onRetry={reload} />;
  else {
    const items = state.items
      .filter((item) => !removed.has(item.id))
      .map((item) => edited[item.id] ?? item);
    body =
      items.length === 0 ? (
        <p className="p-8 text-center">{t.empty}</p>
      ) : (
        <>
          <ul className="grid gap-4 sm:grid-cols-2">
            {items.map((item) => (
              <li key={item.id} className="rounded-md border border-dark/15 bg-white p-3">
                <Photo {...item} width={400} />
                <p className="mt-2 text-sm">
                  {messages.placeForm.licenses[item.license]} ·{' '}
                  {messages.placeForm.kinds[item.kind]}
                </p>
                {editing === item.id ? (
                  <EditForm
                    item={item}
                    onCancel={() => {
                      setEditing(null);
                    }}
                    onSave={async (values) => {
                      const { data } = await api.patch<{ data: MediaLibraryItem }>(
                        `${base}/${item.id}`,
                        { ...values, sourceUrl: values.sourceUrl.trim() || null },
                      );
                      setEdited({ ...edited, [item.id]: data });
                      setEditing(null);
                      setNotice(messages.common.saved);
                    }}
                  />
                ) : (
                  <div className="mt-2 flex gap-2 text-sm">
                    <Button
                      variant="plain"
                      onClick={() => {
                        setEditing(item.id);
                      }}
                    >
                      {messages.common.edit}
                    </Button>
                    {canDelete(role, userId, item) ? (
                      <Button
                        variant="plain"
                        onClick={() => {
                          if (!confirm(t.confirmDelete)) return;
                          setError(null);
                          api
                            .delete(`${base}/${item.id}`)
                            .then(() => {
                              setRemoved(new Set([...removed, item.id]));
                              setNotice(t.deleted);
                            })
                            .catch((failure: unknown) => {
                              setError(deleteErrorText(failure));
                            });
                        }}
                      >
                        {t.delete}
                      </Button>
                    ) : null}
                  </div>
                )}
              </li>
            ))}
          </ul>
          {state.moreError ? (
            <p role="alert" className="mt-4 text-center text-sm">
              {errorText(state.moreError)}
            </p>
          ) : null}
          {state.nextCursor ? (
            <div className="mt-4 text-center">
              <Button variant="plain" onClick={loadMore} disabled={state.loadingMore}>
                {state.loadingMore ? messages.common.loadingMore : messages.common.loadMore}
              </Button>
            </div>
          ) : null}
        </>
      );
  }

  return (
    <div>
      <h1 className="mb-1 font-heading text-2xl font-extrabold">{t.title}</h1>
      <p className="mb-4 text-sm text-dark/80">{t.intro}</p>
      {filter}
      {notice ? (
        <p role="status" className="mb-4 rounded-md bg-primary/15 p-3 text-sm">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mb-4 rounded-md bg-cta/10 p-3 text-sm">
          {error}
        </p>
      ) : null}
      {body}
    </div>
  );
}
