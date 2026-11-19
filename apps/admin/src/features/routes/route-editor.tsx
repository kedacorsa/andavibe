'use client';

import {
  type AdminRoute,
  LOCALES,
  ROUTE_MODES,
  ROUTE_NAME_MAX,
  ROUTE_SUMMARY_MAX,
  type RouteMode,
} from '@andavibe/shared';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '../../components/button';
import { Field, Select, TextArea } from '../../components/field';
import { Loading } from '../../components/status';
import { ApiError } from '../../lib/api';
import { api } from '../../lib/client';
import { errorText } from '../../lib/errors';
import { messages } from '../../lib/messages';
import { Photo } from '../places/photo';
import { PhotoSources } from '../places/photo-sources';
import { fieldId } from '../places/place-form-model';
import { type PlaceAction, PublishPanel } from '../places/publish-panel';
import {
  emptyRouteDraft,
  lineOf,
  numbersValid,
  ROUTE_TEXT_FIELDS,
  type RouteDraft,
  routeDraftOf,
  routeFieldLabel,
  routeInputOf,
  routeIssueText,
  routeMissingOf,
  type StopDraft,
  stopsInputOf,
  stopsOf,
} from './route-form-model';
import { StopsEditor } from './stops-editor';

// Mapbox loads only when the editor is on screen, and only with a token.
const RouteMap = dynamic(() => import('./route-map').then((m) => m.RouteMap), {
  ssr: false,
  loading: () => <Loading />,
});
const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;

interface Props {
  city: string;
  /** Null for a route that does not exist yet. */
  route: AdminRoute | null;
  center: { lat: number; lng: number };
  zoom: number;
  initialNotice?: string | null;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * The route form: data, texts in both languages, cover, stops with their notes and the map,
 * and publishing with what is still missing (docs/04-pantallas.md, D-052, D-056).
 */
export function RouteEditor({ city, route: initial, center, zoom, initialNotice = null }: Props) {
  const t = messages.routeForm;
  const p = messages.placeForm;
  const router = useRouter();
  const base = `/v1/${encodeURIComponent(city)}/admin/routes`;
  const [route, setRoute] = useState(initial);
  const [draft, setDraft] = useState<RouteDraft>(
    initial ? routeDraftOf(initial) : emptyRouteDraft(),
  );
  const [stops, setStops] = useState<StopDraft[]>(initial ? stopsOf(initial) : []);
  const [busy, setBusy] = useState<PlaceAction | null>(null);
  const [notice, setNotice] = useState<string | null>(initialNotice);
  const [error, setError] = useState<unknown>(null);

  const missing = routeMissingOf(draft, stops);
  const draftDirty = route ? !same(draft, routeDraftOf(route)) : !same(draft, emptyRouteDraft());
  const stopsDirty = route ? !same(stops, stopsOf(route)) : false;
  const canSave = draft.translations.es.name.trim() !== '' && numbersValid(draft);

  function show(saved: AdminRoute) {
    setRoute(saved);
    setDraft(routeDraftOf(saved));
    setStops(stopsOf(saved));
  }

  /** Saves what changed: data and texts, then the stops in their order. */
  async function save(): Promise<AdminRoute> {
    if (!route) {
      const { data } = await api.post<{ data: AdminRoute }>(base, routeInputOf(draft));
      return data;
    }
    let saved = route;
    if (draftDirty) {
      saved = (await api.patch<{ data: AdminRoute }>(`${base}/${route.id}`, routeInputOf(draft)))
        .data;
    }
    if (stopsDirty) {
      const body = stopsInputOf(stops);
      saved = (await api.put<{ data: AdminRoute }>(`${base}/${route.id}/stops`, body)).data;
    }
    return saved;
  }

  async function run(action: PlaceAction): Promise<string> {
    if (action === 'save' || !route) {
      const saved = await save();
      if (!route) {
        router.replace(`/${city}/rutas/${saved.id}?guardado=1`);
        return p.saved;
      }
      show(saved);
      return p.saved;
    }
    const current = action === 'publish' ? await save() : route;
    show(current);
    const { data } = await api.post<{ data: AdminRoute }>(`${base}/${current.id}/${action}`);
    show(data);
    return action === 'publish' ? t.published : p.saved;
  }

  function onAction(action: PlaceAction) {
    if (action === 'publish' && missing.length > 0) {
      document.getElementById('pending')?.focus();
      return;
    }
    if (action === 'unpublish' && route?.status === 'published' && !confirm(t.confirmUnpublish)) {
      return;
    }
    if (action === 'archive' && !confirm(t.confirmArchive)) return;
    setBusy(action);
    setNotice(null);
    setError(null);
    run(action)
      .then(setNotice)
      .catch(setError)
      .finally(() => {
        setBusy(null);
      });
  }

  const setTexts = (
    locale: 'es' | 'en',
    field: (typeof ROUTE_TEXT_FIELDS)[number],
    value: string,
  ) => {
    setDraft({
      ...draft,
      translations: {
        ...draft.translations,
        [locale]: { ...draft.translations[locale], [field]: value },
      },
    });
  };
  const details = error instanceof ApiError ? error.details.filter((detail) => detail.path) : [];
  const points = lineOf(stops).map(([lng, lat]) => ({ lat, lng }));

  return (
    <div>
      <p className="mb-2">
        <Link href={`/${city}/rutas`} className="text-sm underline">
          {t.backToList}
        </Link>
      </p>
      <h1 className="mb-6 font-heading text-2xl font-extrabold">
        {route?.translations.es?.name ?? t.newTitle}
      </h1>

      <fieldset className="mb-8">
        <legend className="mb-4 font-heading text-xl font-extrabold">{t.basics}</legend>
        <div className="grid gap-x-6 md:grid-cols-3">
          <Select
            label={t.mode}
            name="mode"
            id={fieldId('mode')}
            value={draft.mode}
            onChange={(event) => {
              setDraft({ ...draft, mode: event.target.value as RouteMode });
            }}
          >
            {ROUTE_MODES.map((mode) => (
              <option key={mode} value={mode}>
                {messages.routes.modes[mode]}
              </option>
            ))}
          </Select>
          <Field
            label={t.durationMinutes}
            name="durationMinutes"
            id={fieldId('durationMinutes')}
            type="number"
            min={1}
            value={draft.durationMinutes}
            onChange={(event) => {
              setDraft({ ...draft, durationMinutes: event.target.value });
            }}
          />
          <Field
            label={t.distanceKm}
            name="distanceKm"
            id={fieldId('distanceKm')}
            type="number"
            min={0.01}
            step={0.01}
            value={draft.distanceKm}
            onChange={(event) => {
              setDraft({ ...draft, distanceKm: event.target.value });
            }}
          />
        </div>
        {numbersValid(draft) ? null : (
          <p role="alert" className="text-sm text-cta">
            {t.numbersInvalid}
          </p>
        )}
      </fieldset>

      <fieldset className="mb-8">
        <legend className="mb-4 font-heading text-xl font-extrabold">{t.texts}</legend>
        <div className="grid gap-x-6 md:grid-cols-2">
          {ROUTE_TEXT_FIELDS.flatMap((field) =>
            LOCALES.map((locale) => {
              const common = {
                label: `${t.fields[field]} (${locale === 'es' ? p.spanish : p.english})`,
                name: `${locale}-${field}`,
                id: fieldId(`translations.${locale}.${field}`),
                lang: locale,
                value: draft.translations[locale][field],
              };
              return field === 'name' ? (
                <Field
                  key={`${locale}-${field}`}
                  {...common}
                  maxLength={ROUTE_NAME_MAX}
                  required={locale === 'es'}
                  onChange={(event) => {
                    setTexts(locale, field, event.target.value);
                  }}
                />
              ) : (
                <TextArea
                  key={`${locale}-${field}`}
                  {...common}
                  rows={field === 'description' ? 4 : 2}
                  {...(field === 'summary' ? { maxLength: ROUTE_SUMMARY_MAX } : {})}
                  onChange={(event) => {
                    setTexts(locale, field, event.target.value);
                  }}
                />
              );
            }),
          )}
        </div>
      </fieldset>

      <fieldset className="mb-8" id={fieldId('coverMediaId')}>
        <legend className="mb-2 font-heading text-xl font-extrabold">{t.cover}</legend>
        <p className="mb-4 text-sm text-dark/80">{t.coverHint}</p>
        {route === null ? <p className="text-sm">{t.coverAfterSave}</p> : null}
        {route !== null && draft.cover ? (
          <div className="mb-4 max-w-xs">
            <Photo {...draft.cover} width={400} />
            <Button
              variant="plain"
              className="mt-2"
              onClick={() => {
                setDraft({ ...draft, cover: null });
              }}
            >
              {t.removeCover}
            </Button>
          </div>
        ) : null}
        {route !== null && !draft.cover ? <p className="mb-4 text-sm">{t.noCover}</p> : null}
        {route !== null ? (
          <PhotoSources
            city={city}
            used={draft.cover ? [draft.cover.mediaId] : []}
            onAdd={({ mediaId, publicId, kind, credit }) => {
              setDraft((current) => ({ ...current, cover: { mediaId, publicId, kind, credit } }));
            }}
          />
        ) : null}
      </fieldset>

      {route === null ? (
        <p className="mb-8 text-sm text-dark/80">{t.stopsAfterSave}</p>
      ) : (
        <>
          <StopsEditor city={city} stops={stops} onChange={setStops} />
          <section className="mb-8" aria-label={t.map}>
            {MAPBOX_TOKEN ? (
              <RouteMap
                token={MAPBOX_TOKEN}
                center={center}
                zoom={zoom}
                points={points}
                label={t.map}
              />
            ) : (
              <p className="text-sm text-dark/80">{t.noMap}</p>
            )}
          </section>
        </>
      )}

      {notice ? (
        <p role="status" className="mb-4 rounded-md bg-primary/15 p-3 text-sm">
          {notice}
        </p>
      ) : null}
      {error ? (
        <div role="alert" className="mb-4 rounded-md bg-cta/10 p-3 text-sm">
          <p>{details.length > 0 ? p.invalidFields : errorText(error)}</p>
          {details.length > 0 ? (
            <ul className="mt-2 list-disc pl-5">
              {details.map((detail) => (
                <li key={`${detail.path ?? ''}-${detail.code}`}>
                  <a href={`#${fieldId(detail.path ?? '')}`} className="underline">
                    {routeFieldLabel(detail.path ?? '', stops)}
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      <PublishPanel
        status={route?.status ?? null}
        missing={missing}
        dirty={draftDirty || stopsDirty}
        busy={busy}
        canSave={canSave}
        onAction={onAction}
        describe={(issue) => routeIssueText(issue, stops)}
      />
    </div>
  );
}
