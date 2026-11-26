import { CONTENT_STATUSES, type ContentStatus } from '@andavibe/shared';
import Link from 'next/link';
import { Button } from '../../components/button';
import { Field } from '../../components/field';
import { ErrorNotice, Loading } from '../../components/status';
import { errorText } from '../../lib/errors';
import { messages } from '../../lib/messages';
import { hasFilters, kindEditHref, type PlaceFilters } from './place-list-query';
import type { PlaceListState } from './use-place-list';

const STATUS_STYLES: Record<ContentStatus, string> = {
  draft: 'bg-dark/10 text-dark',
  published: 'bg-primary/15 text-dark',
  archived: 'bg-cta/15 text-dark',
};

const dateFormat = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short' });

interface Props {
  city: string;
  /** Places or getaways: each has its own screen (D-053). */
  kind: 'place' | 'getaway';
  state: PlaceListState;
  filters: PlaceFilters;
  onFilters: (filters: PlaceFilters) => void;
  onRetry: () => void;
  onLoadMore: () => void;
}

/** The filters stay on screen in every state, so a search can always be changed. */
function Filters({ filters, onFilters }: Pick<Props, 'filters' | 'onFilters'>) {
  const t = messages.places;
  return (
    <form
      role="search"
      className="mb-4 flex flex-wrap items-end gap-4"
      onSubmit={(event) => {
        event.preventDefault();
      }}
    >
      <div className="min-w-56 flex-1">
        <Field
          label={t.search}
          name="q"
          type="search"
          value={filters.q}
          onChange={(event) => {
            onFilters({ ...filters, q: event.target.value });
          }}
        />
      </div>
      <label htmlFor="status" className="mb-4 block">
        <span className="mb-1 block text-sm font-semibold">{t.status}</span>
        <select
          id="status"
          name="status"
          value={filters.status}
          onChange={(event) => {
            onFilters({ ...filters, status: event.target.value as PlaceFilters['status'] });
          }}
          className="rounded-md border border-dark/30 bg-white px-3 py-2"
        >
          <option value="">{t.statusAll}</option>
          {CONTENT_STATUSES.map((status) => (
            <option key={status} value={status}>
              {t.statuses[status]}
            </option>
          ))}
        </select>
      </label>
    </form>
  );
}

function Results({ city, kind, state, filters, onFilters, onRetry, onLoadMore }: Props) {
  const t = messages.places;
  const k = messages.placeKinds[kind];
  if (state.status === 'loading') return <Loading />;
  if (state.status === 'error') return <ErrorNotice error={state.error} onRetry={onRetry} />;

  if (state.places.length === 0) {
    // "Nothing here yet" and "nothing matches" are different states (docs/04-pantallas.md).
    return hasFilters(filters) ? (
      <div className="p-8 text-center">
        <p className="mb-4">{k.noResults}</p>
        <Button
          variant="plain"
          onClick={() => {
            onFilters({ status: '', q: '' });
          }}
        >
          {t.clearFilters}
        </Button>
      </div>
    ) : (
      <p className="p-8 text-center">{k.empty}</p>
    );
  }

  return (
    <>
      <table className="w-full border-collapse overflow-hidden rounded-md bg-white text-left">
        <thead>
          <tr className="border-b border-dark/10 text-sm">
            <th scope="col" className="px-4 py-3">
              {t.columns.name}
            </th>
            <th scope="col" className="px-4 py-3">
              {t.columns.status}
            </th>
            <th scope="col" className="px-4 py-3">
              {t.columns.updated}
            </th>
          </tr>
        </thead>
        <tbody>
          {state.places.map((place) => (
            <tr key={place.id} className="border-b border-dark/5 last:border-0">
              <th scope="row" className="px-4 py-3 font-semibold">
                <Link href={kindEditHref(city, kind, place.id)} className="underline">
                  {place.name}
                </Link>
              </th>
              <td className="px-4 py-3">
                <span className={`rounded-full px-2 py-1 text-sm ${STATUS_STYLES[place.status]}`}>
                  {t.statuses[place.status]}
                </span>
              </td>
              <td className="px-4 py-3 text-sm text-dark/80">
                <time dateTime={place.updatedAt}>
                  {dateFormat.format(new Date(place.updatedAt))}
                </time>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {state.moreError ? (
        <p role="alert" className="mt-4 text-center text-sm">
          {errorText(state.moreError)}
        </p>
      ) : null}
      {state.nextCursor ? (
        <div className="mt-4 text-center">
          <Button variant="plain" onClick={onLoadMore} disabled={state.loadingMore}>
            {state.loadingMore ? t.loadingMore : t.loadMore}
          </Button>
        </div>
      ) : null}
    </>
  );
}

/** Places or getaways of a city: search by name, filter by status, and the list or its state. */
export function PlaceList(props: Props) {
  const k = messages.placeKinds[props.kind];
  return (
    <section>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-heading text-2xl font-extrabold">{k.title}</h1>
        <Link
          href={`/${props.city}/${props.kind === 'getaway' ? 'escapadas/nueva' : 'lugares/nuevo'}`}
          className="rounded-md bg-primary px-4 py-2 font-semibold text-white hover:bg-dark"
        >
          {k.new}
        </Link>
      </div>
      <Filters filters={props.filters} onFilters={props.onFilters} />
      <Results {...props} />
    </section>
  );
}
