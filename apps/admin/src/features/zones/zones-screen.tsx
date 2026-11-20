'use client';

import type { AdminZone } from '@andavibe/shared';
import { type SyntheticEvent, useState } from 'react';
import { Button } from '../../components/button';
import { Field } from '../../components/field';
import { ErrorNotice, Loading } from '../../components/status';
import { api } from '../../lib/client';
import { errorText } from '../../lib/errors';
import { messages } from '../../lib/messages';
import { useApiData } from '../../lib/use-api-data';

interface ZoneValues {
  slug: string;
  position: string;
  es: string;
  en: string;
}

const EMPTY: ZoneValues = { slug: '', position: '0', es: '', en: '' };

/** The body for POST or PATCH /zones: names in both languages (CLAUDE.md, rule 3). */
export function zoneInputOf(values: ZoneValues) {
  return {
    slug: values.slug.trim(),
    position: Number(values.position) || 0,
    names: { es: values.es.trim(), en: values.en.trim() },
  };
}

function ZoneForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: ZoneValues;
  submitLabel: string;
  onSubmit: (values: ZoneValues) => Promise<void>;
  onCancel?: () => void;
}) {
  const t = messages.zones;
  const [values, setValues] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const set = (key: keyof ZoneValues) => (event: { target: { value: string } }) => {
    setValues({ ...values, [key]: event.target.value });
  };
  const ready = values.slug.trim() !== '' && values.es.trim() !== '' && values.en.trim() !== '';

  function submit(event: SyntheticEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    onSubmit(values)
      .catch(setError)
      .finally(() => {
        setBusy(false);
      });
  }

  return (
    <form onSubmit={submit} className="grid gap-x-4 md:grid-cols-4">
      <Field
        label={t.slug}
        name="slug"
        hint={t.slugHint}
        value={values.slug}
        onChange={set('slug')}
      />
      <Field
        label={t.position}
        name="position"
        type="number"
        min={0}
        value={values.position}
        onChange={set('position')}
      />
      <Field label={t.nameEs} name="nameEs" lang="es" value={values.es} onChange={set('es')} />
      <Field label={t.nameEn} name="nameEn" lang="en" value={values.en} onChange={set('en')} />
      <div className="flex gap-2 md:col-span-4">
        <Button type="submit" disabled={busy || !ready}>
          {busy ? messages.common.saving : submitLabel}
        </Button>
        {onCancel ? (
          <Button variant="plain" onClick={onCancel}>
            {messages.common.cancel}
          </Button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-cta md:col-span-4">
          {errorText(error)}
        </p>
      ) : null}
    </form>
  );
}

/** /{city}/zonas: the zones of the city, with names in both languages. Admin only. */
export function ZonesScreen({ city }: { city: string }) {
  const t = messages.zones;
  const base = `/v1/${encodeURIComponent(city)}/admin/zones`;
  const { state, reload, replace } = useApiData<AdminZone[]>(base);
  const [editing, setEditing] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);

  if (state.status === 'loading') return <Loading />;
  if (state.status === 'error') return <ErrorNotice error={state.error} onRetry={reload} />;
  const zones = state.data;

  return (
    <div>
      <h1 className="mb-6 font-heading text-2xl font-extrabold">{t.title}</h1>
      {notice ? (
        <p role="status" className="mb-4 rounded-md bg-primary/15 p-3 text-sm">
          {notice}
        </p>
      ) : null}
      {zones.length === 0 ? <p className="mb-6">{t.empty}</p> : null}
      <ul className="mb-8 space-y-3">
        {zones.map((zone) => (
          <li key={zone.id} className="rounded-md border border-dark/15 bg-white p-3">
            {editing === zone.id ? (
              <ZoneForm
                initial={{
                  slug: zone.slug,
                  position: String(zone.position),
                  es: zone.names.es ?? '',
                  en: zone.names.en ?? '',
                }}
                submitLabel={messages.common.save}
                onCancel={() => {
                  setEditing(null);
                }}
                onSubmit={async (values) => {
                  const { data } = await api.patch<{ data: AdminZone }>(
                    `${base}/${zone.id}`,
                    zoneInputOf(values),
                  );
                  replace(zones.map((item) => (item.id === data.id ? data : item)));
                  setEditing(null);
                  setNotice(messages.common.saved);
                }}
              />
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-semibold">{zone.names.es ?? zone.slug}</span>
                <span lang="en" className="text-sm text-dark/70">
                  {zone.names.en}
                </span>
                <code className="text-xs">{zone.slug}</code>
                <Button
                  variant="plain"
                  className="ml-auto"
                  onClick={() => {
                    setEditing(zone.id);
                  }}
                >
                  {messages.common.edit}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <section className="rounded-md border border-dark/15 bg-white p-4" aria-label={t.new}>
        <h2 className="mb-4 font-heading text-xl font-extrabold">{t.new}</h2>
        <ZoneForm
          key={formKey}
          initial={EMPTY}
          submitLabel={t.create}
          onSubmit={async (values) => {
            const { data } = await api.post<{ data: AdminZone }>(base, zoneInputOf(values));
            replace([...zones, data].sort((a, b) => a.position - b.position));
            setFormKey((key) => key + 1);
            setNotice(t.created);
          }}
        />
      </section>
    </div>
  );
}
