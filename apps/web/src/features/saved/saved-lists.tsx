'use client';

import {
  pageEnvelope,
  type SavedItem,
  savedItemOutputSchema,
  type VisitedItem,
  visitedItemOutputSchema,
} from '@andavibe/shared';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useEffect, useId, useState } from 'react';
import { Photo } from '../../components/photo';
import { EmptyNote } from '../../components/section';
import { Link } from '../../i18n/navigation';
import { api } from '../../lib/browser-api';
import { RequireSession } from '../account/require-session';

type Tab = 'favorites' | 'visits';

/** What a card needs, whether it is a favorite or a visit. */
interface Item {
  key: string;
  removePath: string;
  type: 'place' | 'route';
  kind: SavedItem['kind'];
  slug: string;
  name: string;
  summary: string | null;
  cover: SavedItem['cover'];
}

const favoritesSchema = pageEnvelope(savedItemOutputSchema);
const visitsSchema = pageEnvelope(visitedItemOutputSchema);

function fromFavorite(city: string, item: SavedItem): Item {
  return {
    ...item,
    key: `${item.type}-${item.id}`,
    removePath: `/v1/${city}/me/favorites/${item.type}/${item.id}`,
  };
}

function fromVisit(city: string, item: VisitedItem): Item {
  return {
    ...item,
    type: 'place',
    key: `visit-${item.id}`,
    removePath: `/v1/${city}/me/visits/${item.id}`,
  };
}

/** Each target goes to its own page: routes, getaways or places (stops use the place page). */
function hrefOf(city: string, item: Item) {
  if (item.type === 'route') {
    return { pathname: '/[city]/routes/[slug]', params: { city, slug: item.slug } } as const;
  }
  if (item.kind === 'getaway') {
    return { pathname: '/[city]/getaways/[slug]', params: { city, slug: item.slug } } as const;
  }
  return { pathname: '/[city]/places/[slug]', params: { city, slug: item.slug } } as const;
}

type ListState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; items: Item[]; nextCursor: string | null; loadingMore: boolean };

/** One list, page by page, with a button to remove each card. */
function SavedList({ city, tab }: { city: string; tab: Tab }) {
  const t = useTranslations('saved');
  const locale = useLocale();
  const [state, setState] = useState<ListState>({ status: 'loading' });
  const [announcement, setAnnouncement] = useState('');

  const load = useCallback(
    async (cursor: string | null) => {
      const query = new URLSearchParams({ locale });
      if (cursor) query.set('cursor', cursor);
      const raw = await api.get<unknown>(`/v1/${city}/me/${tab}?${query.toString()}`);
      if (tab === 'favorites') {
        const page = favoritesSchema.parse(raw);
        return { items: page.data.map((item) => fromFavorite(city, item)), ...page.page };
      }
      const page = visitsSchema.parse(raw);
      return { items: page.data.map((item) => fromVisit(city, item)), ...page.page };
    },
    [city, locale, tab],
  );

  useEffect(() => {
    let current = true;
    setState({ status: 'loading' });
    load(null)
      .then((page) => {
        if (current) {
          setState({
            status: 'ready',
            items: page.items,
            nextCursor: page.nextCursor,
            loadingMore: false,
          });
        }
      })
      .catch(() => {
        if (current) setState({ status: 'error' });
      });
    return () => {
      current = false;
    };
  }, [load]);

  async function more() {
    if (state.status !== 'ready' || !state.nextCursor) return;
    setState({ ...state, loadingMore: true });
    try {
      const page = await load(state.nextCursor);
      setState({
        status: 'ready',
        items: [...state.items, ...page.items],
        nextCursor: page.nextCursor,
        loadingMore: false,
      });
    } catch {
      setState({ status: 'error' });
    }
  }

  async function remove(item: Item) {
    if (state.status !== 'ready') return;
    try {
      await api.delete(item.removePath);
      setState({ ...state, items: state.items.filter((other) => other.key !== item.key) });
      setAnnouncement(
        tab === 'favorites'
          ? t('announceUnsaved', { name: item.name })
          : t('announceUnvisited', { name: item.name }),
      );
    } catch {
      setAnnouncement(t('failed'));
    }
  }

  const status = (
    <p role="status" className="sr-only">
      {announcement}
    </p>
  );
  if (state.status === 'loading') return <p role="status">{t('loading')}</p>;
  if (state.status === 'error') {
    return (
      <p role="alert" className="rounded-xl border border-dark/20 bg-white p-4 text-sm">
        {t('error')}
      </p>
    );
  }
  if (state.items.length === 0) {
    return (
      <>
        {status}
        <EmptyNote>{tab === 'favorites' ? t('emptyFavorites') : t('emptyVisits')}</EmptyNote>
      </>
    );
  }
  return (
    <div className="space-y-4">
      {status}
      <ul className="grid gap-3 md:grid-cols-2">
        {state.items.map((item) => (
          <li key={item.key} className="flex gap-3 rounded-2xl border border-dark/10 bg-white p-2">
            <Link href={hrefOf(city, item)} className="flex min-w-0 flex-1 gap-3 hover:opacity-90">
              <Photo
                media={item.cover}
                fallbackAlt={item.name}
                sizes="96px"
                maxWidth={320}
                className="h-20 w-24 shrink-0 rounded-xl"
              />
              <div className="min-w-0 py-1">
                <p className="text-xs text-dark/80">
                  {t(`types.${item.type === 'route' ? 'route' : (item.kind ?? 'place')}`)}
                </p>
                <p className="font-medium">{item.name}</p>
                {item.summary ? <p className="line-clamp-1 text-sm">{item.summary}</p> : null}
              </div>
            </Link>
            <button
              type="button"
              onClick={() => void remove(item)}
              aria-label={t('removeLabel', { name: item.name })}
              className="self-center rounded-xl border border-dark/30 px-3 py-2 text-sm hover:bg-dark/5"
            >
              {t('remove')}
            </button>
          </li>
        ))}
      </ul>
      {state.nextCursor ? (
        <button
          type="button"
          onClick={() => void more()}
          disabled={state.loadingMore}
          className="rounded-xl border border-dark px-4 py-2 text-sm font-medium disabled:opacity-60"
        >
          {state.loadingMore ? t('loading') : t('more')}
        </button>
      ) : null}
    </div>
  );
}

/** Two tabs, Favoritos and "Ya fui", with the keyboard pattern of tabs (arrows move). */
function SavedTabs({ city }: { city: string }) {
  const t = useTranslations('saved');
  const [tab, setTab] = useState<Tab>('favorites');
  const id = useId();
  const tabs: { key: Tab; label: string }[] = [
    { key: 'favorites', label: t('tabFavorites') },
    { key: 'visits', label: t('tabVisits') },
  ];

  function onKey(event: React.KeyboardEvent) {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    const next: Tab = tab === 'favorites' ? 'visits' : 'favorites';
    setTab(next);
    document.getElementById(`${id}-${next}-tab`)?.focus();
  }

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label={t('tabs')} className="flex gap-2" onKeyDown={onKey}>
        {tabs.map((item) => {
          const selected = item.key === tab;
          return (
            <button
              key={item.key}
              id={`${id}-${item.key}-tab`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`${id}-panel`}
              tabIndex={selected ? 0 : -1}
              onClick={() => {
                setTab(item.key);
              }}
              className={`rounded-full border border-dark px-4 py-2 text-sm font-medium ${
                selected ? 'bg-dark text-surface' : 'hover:bg-dark/5'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${tab}-tab`}>
        <SavedList key={tab} city={city} tab={tab} />
      </div>
    </div>
  );
}

/** Mis guardados, all from the browser and only with a session (docs/04-pantallas.md). */
export function SavedScreen({ city }: { city: string }) {
  return (
    <RequireSession here={{ pathname: '/[city]/saved', params: { city } }}>
      {() => <SavedTabs city={city} />}
    </RequireSession>
  );
}
