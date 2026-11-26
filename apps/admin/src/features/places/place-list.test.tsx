import type { AdminPlaceSummary } from '@andavibe/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { messages } from '../../lib/messages';
import { PlaceList } from './place-list';
import { hasFilters, NO_FILTERS, type PlaceFilters, placeListPath } from './place-list-query';
import type { PlaceListState } from './use-place-list';

const t = { ...messages.places, ...messages.placeKinds.place };
const noop = () => undefined;

const PLACE: AdminPlaceSummary = {
  id: '00000000-0000-4000-8000-000000000001',
  slug: 'cristo-rey',
  kind: 'place',
  status: 'published',
  name: 'Cristo Rey',
  publishedAt: '2026-11-01T15:00:00.000Z',
  updatedAt: '2026-11-02T15:00:00.000Z',
};

function ready(places: AdminPlaceSummary[], extra: Partial<PlaceListState> = {}): PlaceListState {
  return {
    status: 'ready',
    places,
    nextCursor: null,
    loadingMore: false,
    moreError: null,
    ...extra,
  } as PlaceListState;
}

function render(state: PlaceListState, filters: PlaceFilters = NO_FILTERS) {
  return renderToStaticMarkup(
    <PlaceList
      city="cali"
      kind="place"
      state={state}
      filters={filters}
      onFilters={noop}
      onRetry={noop}
      onLoadMore={noop}
    />,
  );
}

describe('placeListPath', () => {
  it('asks for the places of the city, with only the filters that are set', () => {
    expect(placeListPath('cali', NO_FILTERS)).toBe('/v1/cali/admin/places?kind=place');
    expect(placeListPath('cali', { status: 'draft', q: '  cristo rey ' }, 'abc')).toBe(
      '/v1/cali/admin/places?kind=place&status=draft&q=cristo+rey&cursor=abc',
    );
  });

  it('knows when a filter is on, ignoring blank searches', () => {
    expect(hasFilters(NO_FILTERS)).toBe(false);
    expect(hasFilters({ status: '', q: '   ' })).toBe(false);
    expect(hasFilters({ status: 'archived', q: '' })).toBe(true);
  });
});

describe('PlaceList', () => {
  it('always shows the search and the status filter, with every status', () => {
    const html = render({ status: 'loading' });

    expect(html).toContain('role="search"');
    expect(html).toContain(t.search);
    for (const label of [
      t.statusAll,
      t.statuses.draft,
      t.statuses.published,
      t.statuses.archived,
    ]) {
      expect(html).toContain(`>${label}</option>`);
    }
  });

  it('has a loading state', () => {
    expect(render({ status: 'loading' })).toContain(messages.common.loading);
  });

  it('has an error state with a retry', () => {
    const html = render({ status: 'error', error: { code: 'network' } });

    expect(html).toContain(messages.errors.network);
    expect(html).toContain(messages.common.retry);
  });

  it('has an empty state for a city without places', () => {
    const html = render(ready([]));

    expect(html).toContain(t.empty);
    expect(html).not.toContain(t.noResults);
  });

  it('has a no-results state when filters leave nothing, with a way to clear them', () => {
    const html = render(ready([]), { status: 'archived', q: '' });

    expect(html).toContain(t.noResults);
    expect(html).toContain(t.clearFilters);
    expect(html).not.toContain(t.empty);
  });

  it('lists each place with its status and last change', () => {
    const html = render(ready([PLACE, { ...PLACE, id: 'b', name: 'Borrador', status: 'draft' }]));

    expect(html).toContain('Cristo Rey');
    expect(html).toContain(`>${t.statuses.published}</span>`);
    expect(html).toContain(`>${t.statuses.draft}</span>`);
    expect(html).toContain('dateTime="2026-11-02T15:00:00.000Z"');
    expect(html).not.toContain(t.loadMore);
  });

  it('offers to load more only when there is another page, and shows a failed load', () => {
    const more = render(ready([PLACE], { nextCursor: 'next' }));
    const failed = render(ready([PLACE], { nextCursor: 'next', moreError: { code: 'network' } }));

    expect(more).toContain(t.loadMore);
    expect(failed).toContain(messages.errors.network);
    expect(failed).toContain('Cristo Rey');
  });
});
