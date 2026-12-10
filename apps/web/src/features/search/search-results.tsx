'use client';

import {
  dataEnvelope,
  type Locale,
  SEARCH_QUERY_LENGTH,
  type SearchResult,
  searchResultOutputSchema,
} from '@andavibe/shared';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Photo } from '../../components/photo';
import { EmptyNote } from '../../components/section';
import { Link } from '../../i18n/navigation';
import { PUBLIC_API_URL } from '../../lib/config';

type State =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'done'; results: SearchResult[] }
  | { status: 'error'; limited: boolean };

const resultsSchema = dataEnvelope(searchResultOutputSchema.array());

/**
 * Asks the API from the browser, so the limit of 30 searches a minute counts per visitor and
 * not for the whole web server (D-067).
 */
async function search(city: string, q: string, locale: Locale, signal: AbortSignal) {
  const url = new URL(`/v1/${city}/search`, PUBLIC_API_URL);
  url.search = new URLSearchParams({ q, locale }).toString();
  const res = await fetch(url, { signal, headers: { accept: 'application/json' } });
  if (!res.ok) return { ok: false as const, limited: res.status === 429 };
  return { ok: true as const, results: resultsSchema.parse(await res.json()).data };
}

function ResultLink({ city, result }: { city: string; result: SearchResult }) {
  const t = useTranslations('search.types');
  const type = result.type === 'route' ? 'route' : result.kind === 'getaway' ? 'getaway' : 'place';
  const href =
    type === 'route'
      ? ({ pathname: '/[city]/routes/[slug]', params: { city, slug: result.slug } } as const)
      : type === 'getaway'
        ? ({ pathname: '/[city]/getaways/[slug]', params: { city, slug: result.slug } } as const)
        : ({ pathname: '/[city]/places/[slug]', params: { city, slug: result.slug } } as const);
  return (
    <Link
      href={href}
      className="flex gap-3 rounded-2xl border border-dark/10 bg-white p-2 hover:bg-dark/5"
    >
      <Photo
        media={result.cover}
        fallbackAlt={result.name}
        sizes="96px"
        maxWidth={320}
        className="h-20 w-24 shrink-0 rounded-xl"
      />
      <div className="min-w-0 py-1">
        <p className="text-xs text-dark/80">{t(type)}</p>
        <p className="font-medium">{result.name}</p>
        {result.summary ? <p className="line-clamp-1 text-sm">{result.summary}</p> : null}
      </div>
    </Link>
  );
}

export function SearchResults({ city, q }: { city: string; q: string }) {
  const t = useTranslations('search');
  const locale = useLocale();
  const valid = q.length >= SEARCH_QUERY_LENGTH.min && q.length <= SEARCH_QUERY_LENGTH.max;
  const [state, setState] = useState<State>({ status: 'idle' });

  useEffect(() => {
    if (!valid) return;
    const controller = new AbortController();
    setState({ status: 'loading' });
    search(city, q, locale, controller.signal)
      .then((answer) => {
        setState(
          answer.ok
            ? { status: 'done', results: answer.results }
            : { status: 'error', limited: answer.limited },
        );
      })
      .catch(() => {
        // Leaving the page aborts the request; only a real failure is shown.
        if (!controller.signal.aborted) setState({ status: 'error', limited: false });
      });
    return () => {
      controller.abort();
    };
  }, [city, q, locale, valid]);

  if (!valid) return <EmptyNote>{t('prompt')}</EmptyNote>;
  if (state.status === 'idle' || state.status === 'loading') {
    return (
      <p role="status" className="text-sm">
        {t('searching')}
      </p>
    );
  }
  if (state.status === 'error') {
    return (
      <p role="alert" className="rounded-xl border border-dark/20 bg-white p-4 text-sm">
        {state.limited ? t('tooMany') : t('error')}
      </p>
    );
  }
  if (state.results.length === 0) return <EmptyNote>{t('noResults', { q })}</EmptyNote>;
  return (
    <section aria-live="polite">
      <h2 className="mb-3 text-sm font-medium">
        {t('results', { count: state.results.length, q })}
      </h2>
      <ul className="grid gap-3 md:grid-cols-2">
        {state.results.map((result) => (
          <li key={`${result.type}-${result.slug}`}>
            <ResultLink city={city} result={result} />
          </li>
        ))}
      </ul>
    </section>
  );
}
