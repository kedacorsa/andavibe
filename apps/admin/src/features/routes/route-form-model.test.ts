import type { AdminRoute } from '@andavibe/shared';
import { describe, expect, it } from 'vitest';
import { messages } from '../../lib/messages';
import {
  emptyRouteDraft,
  lineOf,
  moveStop,
  numbersValid,
  routeDraftOf,
  routeInputOf,
  routeIssueText,
  routeMissingOf,
  type StopDraft,
  stopsInputOf,
  stopsOf,
} from './route-form-model';

const t = messages.routeForm;

function stop(name: string, extra: Partial<StopDraft> = {}): StopDraft {
  return {
    placeId: `id-${name}`,
    name,
    kind: 'stop',
    status: 'published',
    location: { lat: 3.45, lng: -76.53 },
    note: { es: `Pide ${name}`, en: `Order ${name}` },
    ...extra,
  };
}

const ROUTE: AdminRoute = {
  id: '00000000-0000-4000-8000-000000000001',
  slug: 'ruta-del-pandebono',
  status: 'draft',
  mode: 'walk',
  durationMinutes: 90,
  distanceKm: 2.5,
  cover: null,
  publishedAt: null,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
  translations: {
    es: { name: 'Ruta del Pandebono', summary: 'Tres panaderías', description: null },
    en: null,
  },
  stops: [
    {
      id: '00000000-0000-4000-8000-0000000000a1',
      position: 1,
      note: { es: 'Pide el de queso', en: null },
      place: {
        id: '00000000-0000-4000-8000-0000000000b1',
        slug: 'panaderia',
        kind: 'stop',
        status: 'draft',
        name: 'Panadería',
        location: null,
      },
    },
  ],
  missing: [],
};

describe('route form', () => {
  it('turns a route into form fields and back into the request body', () => {
    const draft = routeDraftOf(ROUTE);

    expect(draft).toMatchObject({ mode: 'walk', durationMinutes: '90', distanceKm: '2.5' });
    expect(routeInputOf(draft)).toEqual({
      translations: {
        es: { name: 'Ruta del Pandebono', summary: 'Tres panaderías', description: '' },
      },
      mode: 'walk',
      durationMinutes: 90,
      distanceKm: 2.5,
      coverMediaId: null,
    });
  });

  it('refuses numbers that are not positive, and lets them be empty', () => {
    expect(numbersValid(emptyRouteDraft())).toBe(true);
    expect(numbersValid({ ...emptyRouteDraft(), distanceKm: '-1' })).toBe(false);
    expect(numbersValid({ ...emptyRouteDraft(), durationMinutes: 'una hora' })).toBe(false);
  });

  it('keeps the stops with their notes, and sends them in order', () => {
    const stops = stopsOf(ROUTE);

    expect(stops).toEqual([
      {
        placeId: '00000000-0000-4000-8000-0000000000b1',
        name: 'Panadería',
        kind: 'stop',
        status: 'draft',
        location: null,
        note: { es: 'Pide el de queso', en: '' },
      },
    ]);
    expect(stopsInputOf([stop('a'), stop('b')])).toEqual({
      items: [
        { placeId: 'id-a', note: { es: 'Pide a', en: 'Order a' } },
        { placeId: 'id-b', note: { es: 'Pide b', en: 'Order b' } },
      ],
    });
  });
});

describe('moveStop', () => {
  const stops = [stop('a'), stop('b'), stop('c')];
  const names = (list: StopDraft[]) => list.map((item) => item.name);

  it('moves a stop to where it is dropped, before or after', () => {
    expect(names(moveStop(stops, 0, 2))).toEqual(['b', 'c', 'a']);
    expect(names(moveStop(stops, 2, 0))).toEqual(['c', 'a', 'b']);
    expect(names(moveStop(stops, 1, 2))).toEqual(['a', 'c', 'b']);
  });

  it('leaves the list alone past its ends', () => {
    expect(moveStop(stops, 0, -1)).toBe(stops);
    expect(moveStop(stops, 2, 3)).toBe(stops);
  });
});

describe('routeMissingOf (D-052)', () => {
  const texts = { name: 'Ruta', summary: 'Resumen', description: 'Descripción' };
  const ready = { ...emptyRouteDraft(), translations: { es: texts, en: texts } };

  it('is empty for a complete route with three published stops', () => {
    expect(routeMissingOf(ready, [stop('a'), stop('b'), stop('c')])).toEqual([]);
  });

  it('names what is missing, stop by stop', () => {
    const stops = [stop('a'), stop('Panadería', { status: 'draft', note: { es: 'x', en: '' } })];
    const issues = routeMissingOf(ready, stops);

    expect(issues.map((issue) => routeIssueText(issue, stops))).toEqual([
      t.minStops,
      t.stopNotPublished.replace('{stop}', 'Panadería'),
      messages.placeForm.pending.required.replace(
        '{field}',
        `${t.noteOf.replace('{stop}', 'Panadería')} (${messages.placeForm.english})`,
      ),
    ]);
  });
});

describe('lineOf', () => {
  it('joins the stops with a location, in order, as straight lines (D-056)', () => {
    const stops = [
      stop('a', { location: { lat: 1, lng: 2 } }),
      stop('b', { location: null }),
      stop('c', { location: { lat: 3, lng: 4 } }),
    ];

    expect(lineOf(stops)).toEqual([
      [2, 1],
      [4, 3],
    ]);
  });
});
