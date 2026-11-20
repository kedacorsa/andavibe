'use client';

import {
  type PlatformTenant,
  TENANT_STATUSES,
  type TenantStatus,
  VERDE_PACIFICO,
} from '@andavibe/shared';
import Link from 'next/link';
import { type SyntheticEvent, useState } from 'react';
import { Button } from '../../components/button';
import { Field } from '../../components/field';
import { ErrorNotice, Loading } from '../../components/status';
import { api } from '../../lib/client';
import { errorText } from '../../lib/errors';
import { messages } from '../../lib/messages';
import { usePagedList } from '../../lib/use-api-data';

const BASE = '/v1/admin/tenants';

interface CityValues {
  slug: string;
  name: string;
  timezone: string;
  lat: string;
  lng: string;
  zoom: string;
}

const EMPTY: CityValues = {
  slug: '',
  name: '',
  timezone: 'America/Bogota',
  lat: '',
  lng: '',
  zoom: '12',
};

/** The body for POST /tenants: in Spanish and English, with the default theme (D-024, D-050). */
export function cityInputOf(values: CityValues): Record<string, unknown> {
  return {
    slug: values.slug.trim(),
    name: values.name.trim(),
    timezone: values.timezone.trim(),
    center: { lat: Number(values.lat), lng: Number(values.lng) },
    defaultZoom: Number(values.zoom),
    locales: ['es', 'en'],
    defaultLocale: 'es',
    theme: VERDE_PACIFICO,
  };
}

/** /plataforma/ciudades: every city in any status; create one and change its status. */
export function CitiesScreen() {
  const t = messages.platform;
  const { state, reload, loadMore } = usePagedList<PlatformTenant>(`${BASE}?limit=100`);
  const [created, setCreated] = useState<PlatformTenant[]>([]);
  const [changed, setChanged] = useState<Record<string, PlatformTenant>>({});
  const [values, setValues] = useState<CityValues>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const set = (key: keyof CityValues) => (event: { target: { value: string } }) => {
    setValues({ ...values, [key]: event.target.value });
  };
  const ready = (Object.values(values) as string[]).every((value) => value.trim() !== '');

  function run(task: () => Promise<string>) {
    setBusy(true);
    setNotice(null);
    setError(null);
    task()
      .then(setNotice)
      .catch(setError)
      .finally(() => {
        setBusy(false);
      });
  }

  function create(event: SyntheticEvent) {
    event.preventDefault();
    run(async () => {
      const { data } = await api.post<{ data: PlatformTenant }>(BASE, cityInputOf(values));
      setCreated([...created, data]);
      setValues(EMPTY);
      return t.cityCreated;
    });
  }

  let list;
  if (state.status === 'loading') list = <Loading />;
  else if (state.status === 'error') list = <ErrorNotice error={state.error} onRetry={reload} />;
  else {
    const known = new Set(state.items.map((city) => city.id));
    const cities = [...state.items, ...created.filter((city) => !known.has(city.id))].map(
      (city) => changed[city.id] ?? city,
    );
    list =
      cities.length === 0 ? (
        <p className="mb-6">{t.citiesEmpty}</p>
      ) : (
        <>
          <ul className="mb-4 space-y-2">
            {cities.map((city) => (
              <li
                key={city.id}
                className="flex flex-wrap items-center gap-3 rounded-md border border-dark/15 bg-white p-3"
              >
                <span className="font-semibold">{city.name}</span>
                <code className="text-xs">{city.slug}</code>
                <label className="ml-auto text-sm">
                  <span className="mr-2">{t.status}</span>
                  <select
                    value={city.status}
                    disabled={busy}
                    onChange={(event) => {
                      const status = event.target.value as TenantStatus;
                      run(async () => {
                        const { data } = await api.patch<{ data: PlatformTenant }>(
                          `${BASE}/${city.id}`,
                          { status },
                        );
                        setChanged({ ...changed, [city.id]: data });
                        return messages.common.saved;
                      });
                    }}
                    className="rounded-md border border-dark/30 bg-white px-2 py-1"
                  >
                    {TENANT_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {t.statuses[status]}
                      </option>
                    ))}
                  </select>
                </label>
                <Link href={`/${city.slug}`} className="text-sm underline">
                  {t.open}
                </Link>
              </li>
            ))}
          </ul>
          {state.nextCursor ? (
            <Button variant="plain" onClick={loadMore} disabled={state.loadingMore}>
              {state.loadingMore ? messages.common.loadingMore : messages.common.loadMore}
            </Button>
          ) : null}
        </>
      );
  }

  return (
    <div>
      <h1 className="mb-6 font-heading text-2xl font-extrabold">{t.cityList}</h1>
      {notice ? (
        <p role="status" className="mb-4 rounded-md bg-primary/15 p-3 text-sm">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mb-4 rounded-md bg-cta/10 p-3 text-sm">
          {errorText(error)}
        </p>
      ) : null}
      {list}
      <section
        className="mt-8 rounded-md border border-dark/15 bg-white p-4"
        aria-label={t.newCity}
      >
        <h2 className="mb-2 font-heading text-xl font-extrabold">{t.newCity}</h2>
        <p className="mb-4 text-sm text-dark/80">{t.newCityHint}</p>
        <form onSubmit={create} className="grid gap-x-4 md:grid-cols-3">
          <Field
            label={t.slug}
            name="slug"
            hint={messages.zones.slugHint}
            value={values.slug}
            onChange={set('slug')}
          />
          <Field label={t.name} name="name" value={values.name} onChange={set('name')} />
          <Field
            label={t.timezone}
            name="timezone"
            value={values.timezone}
            onChange={set('timezone')}
          />
          <Field
            label={t.lat}
            name="lat"
            inputMode="decimal"
            value={values.lat}
            onChange={set('lat')}
          />
          <Field
            label={t.lng}
            name="lng"
            inputMode="decimal"
            value={values.lng}
            onChange={set('lng')}
          />
          <Field
            label={t.zoom}
            name="zoom"
            type="number"
            min={1}
            max={20}
            value={values.zoom}
            onChange={set('zoom')}
          />
          <div className="md:col-span-3">
            <Button type="submit" disabled={busy || !ready}>
              {busy ? messages.common.saving : t.createCity}
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}
