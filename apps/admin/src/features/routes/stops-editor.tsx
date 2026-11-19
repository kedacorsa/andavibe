'use client';

import {
  type AdminPlace,
  type AdminPlaceSummary,
  type Locale,
  LOCALES,
  STOP_NOTE_MAX,
} from '@andavibe/shared';
import { useEffect, useState } from 'react';
import { Button } from '../../components/button';
import { Field, TextArea } from '../../components/field';
import { api } from '../../lib/client';
import { errorText } from '../../lib/errors';
import { messages } from '../../lib/messages';
import { fieldId } from '../places/place-form-model';
import { kindEditHref } from '../places/place-list-query';
import { moveStop, type StopDraft, stopFromPlace } from './route-form-model';

interface Props {
  city: string;
  stops: StopDraft[];
  onChange: (stops: StopDraft[]) => void;
}

const SEARCH_DELAY_MS = 300;
const MIN_QUERY = 2;

type SearchState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | { status: 'ready'; places: AdminPlaceSummary[] };

/** Searches the places of the city, of every kind, that can be stops: not archived. */
function useStopSearch(city: string, query: string): SearchState {
  const [state, setState] = useState<SearchState>({ status: 'idle' });
  useEffect(() => {
    const q = query.trim();
    if (q.length < MIN_QUERY) {
      setState({ status: 'idle' });
      return;
    }
    let current = true;
    setState({ status: 'loading' });
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ q, limit: '10' });
      void api
        .get<{ data: AdminPlaceSummary[] }>(
          `/v1/${encodeURIComponent(city)}/admin/places?${params.toString()}`,
        )
        .then(({ data }): SearchState => ({
          status: 'ready',
          places: data.filter((place) => place.status !== 'archived'),
        }))
        .catch((error: unknown): SearchState => ({ status: 'error', error }))
        .then((next) => {
          if (current) setState(next);
        });
    }, SEARCH_DELAY_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [city, query]);
  return state;
}

/**
 * The stops of a route: search a place and add it, or create a stop that only exists in
 * this route; reorder by dragging or with the buttons; one note per stop in both languages
 * (docs/04-pantallas.md, D-056).
 */
export function StopsEditor({ city, stops, onChange }: Props) {
  const t = messages.routeForm;
  const p = messages.placeForm;
  const base = `/v1/${encodeURIComponent(city)}/admin/places`;
  const [query, setQuery] = useState('');
  const search = useStopSearch(city, query);
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  const inRoute = new Set(stops.map((stop) => stop.placeId));

  /** Reads the whole place, so the stop knows its status and its location for the map. */
  async function addPlace(id: string) {
    const { data } = await api.get<{ data: AdminPlace }>(`${base}/${encodeURIComponent(id)}`);
    onChange([...stops, stopFromPlace(data)]);
  }

  function run(task: () => Promise<void>) {
    setBusy(true);
    setError(null);
    task()
      .catch(setError)
      .finally(() => {
        setBusy(false);
      });
  }

  function setNote(index: number, locale: Locale, value: string) {
    onChange(
      stops.map((stop, at) =>
        at === index ? { ...stop, note: { ...stop.note, [locale]: value } } : stop,
      ),
    );
  }

  return (
    <fieldset className="mb-8" id={fieldId('stops')}>
      <legend className="mb-2 font-heading text-xl font-extrabold">{t.stops}</legend>
      <p className="mb-4 text-sm text-dark/80">{t.stopsHint}</p>
      {stops.length === 0 ? <p className="mb-4 text-sm">{t.noStops}</p> : null}
      <ol className="mb-6 space-y-3">
        {stops.map((stop, index) => (
          <li
            key={stop.placeId}
            id={fieldId(`stops.${String(index)}`)}
            draggable
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = 'move';
              setDragging(index);
            }}
            onDragOver={(event) => {
              event.preventDefault();
            }}
            onDrop={(event) => {
              event.preventDefault();
              if (dragging !== null) onChange(moveStop(stops, dragging, index));
              setDragging(null);
            }}
            onDragEnd={() => {
              setDragging(null);
            }}
            className={`rounded-md border bg-white p-3 ${dragging === index ? 'border-primary opacity-60' : 'border-dark/15'}`}
          >
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span aria-hidden="true" title={t.dragHandle} className="cursor-grab select-none">
                ⠿
              </span>
              <span className="font-semibold">
                {t.stopNumber.replace('{n}', String(index + 1))}: {stop.name}
              </span>
              <span className="rounded-full bg-dark/10 px-2 py-0.5 text-xs">
                {t.kinds[stop.kind]}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs ${stop.status === 'published' ? 'bg-primary/15' : 'bg-cta/15'}`}
              >
                {messages.places.statuses[stop.status]}
              </span>
              {stop.location ? null : <span className="text-xs text-dark/70">{t.noLocation}</span>}
              <span className="ml-auto flex flex-wrap gap-2 text-sm">
                <Button
                  variant="plain"
                  disabled={index === 0}
                  onClick={() => {
                    onChange(moveStop(stops, index, index - 1));
                  }}
                >
                  {t.moveUp}
                </Button>
                <Button
                  variant="plain"
                  disabled={index === stops.length - 1}
                  onClick={() => {
                    onChange(moveStop(stops, index, index + 1));
                  }}
                >
                  {t.moveDown}
                </Button>
                <Button
                  variant="plain"
                  onClick={() => {
                    onChange(stops.filter((_, at) => at !== index));
                  }}
                >
                  {t.remove}
                </Button>
              </span>
            </div>
            <div className="grid gap-x-4 md:grid-cols-2">
              {LOCALES.map((locale) => (
                <TextArea
                  key={locale}
                  label={`${t.note} (${locale === 'es' ? p.spanish : p.english})`}
                  name={`stop-${String(index)}-${locale}`}
                  id={fieldId(`stops.${String(index)}.note.${locale}`)}
                  lang={locale}
                  rows={2}
                  maxLength={STOP_NOTE_MAX}
                  hint={locale === 'es' ? t.noteHint : undefined}
                  value={stop.note[locale]}
                  onChange={(event) => {
                    setNote(index, locale, event.target.value);
                  }}
                />
              ))}
            </div>
            <a
              href={kindEditHref(city, stop.kind, stop.placeId)}
              target="_blank"
              rel="noopener"
              className="text-sm underline"
            >
              {t.editStop}
            </a>
          </li>
        ))}
      </ol>

      <div className="mb-6 rounded-md border border-dark/15 bg-white p-4">
        <Field
          label={t.search}
          name="stop-search"
          type="search"
          hint={t.searchHint}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
          }}
        />
        {search.status === 'loading' ? <p className="text-sm">{t.searching}</p> : null}
        {search.status === 'error' ? (
          <p role="alert" className="text-sm">
            {errorText(search.error)}
          </p>
        ) : null}
        {search.status === 'ready' && search.places.length === 0 ? (
          <p className="text-sm">{t.noMatches}</p>
        ) : null}
        {search.status === 'ready' && search.places.length > 0 ? (
          <ul className="space-y-2">
            {search.places.map((place) => (
              <li key={place.id} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-semibold">{place.name}</span>
                <span className="rounded-full bg-dark/10 px-2 py-0.5 text-xs">
                  {t.kinds[place.kind]}
                </span>
                <span className="text-xs text-dark/70">
                  {messages.places.statuses[place.status]}
                </span>
                <Button
                  variant="plain"
                  className="ml-auto"
                  disabled={busy || inRoute.has(place.id)}
                  onClick={() => {
                    run(() => addPlace(place.id));
                  }}
                >
                  {inRoute.has(place.id) ? t.added : t.add}
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <form
        className="rounded-md border border-dark/15 bg-white p-4"
        onSubmit={(event) => {
          event.preventDefault();
          const name = newName.trim();
          if (!name) return;
          run(async () => {
            const { data } = await api.post<{ data: AdminPlace }>(base, {
              kind: 'stop',
              translations: { es: { name } },
            });
            onChange([...stops, stopFromPlace(data)]);
            setNewName('');
          });
        }}
      >
        <p className="mb-2 font-semibold">{t.newStop}</p>
        <Field
          label={t.newStopName}
          name="new-stop-name"
          hint={t.newStopHint}
          value={newName}
          onChange={(event) => {
            setNewName(event.target.value);
          }}
        />
        <Button type="submit" variant="plain" disabled={busy || newName.trim() === ''}>
          {busy ? t.creatingStop : t.createStop}
        </Button>
      </form>
      {error ? (
        <p role="alert" className="mt-4 rounded-md bg-cta/10 p-3 text-sm">
          {errorText(error)}
        </p>
      ) : null}
    </fieldset>
  );
}
