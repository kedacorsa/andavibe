import type { Dashboard, DashboardItem } from '@andavibe/shared';
import Link from 'next/link';
import { messages } from '../../lib/messages';
import { kindEditHref } from '../places/place-list-query';

/** Where each pending item is fixed: its own form. */
export function itemHref(city: string, item: DashboardItem): string {
  if (item.type === 'route') return `/${city}/rutas/${item.id}`;
  return kindEditHref(city, item.kind ?? 'place', item.id);
}

function Group({
  city,
  title,
  empty,
  group,
  showCover,
}: {
  city: string;
  title: string;
  empty: string;
  group: Dashboard['drafts'];
  showCover: boolean;
}) {
  const t = messages.dashboard;
  return (
    <section className="mb-8 rounded-md border border-dark/15 bg-white p-4" aria-label={title}>
      <h2 className="mb-1 font-heading text-xl font-extrabold">{title}</h2>
      {group.total === 0 ? (
        <p className="text-sm">{empty}</p>
      ) : (
        <>
          <p className="mb-3 text-sm text-dark/70">
            {t.total.replace('{n}', String(group.total))}
            {group.total > group.items.length ? ` ${t.showing}` : ''}
          </p>
          <ul className="space-y-2">
            {group.items.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-2 text-sm">
                <Link href={itemHref(city, item)} className="font-semibold underline">
                  {item.name || t.noName}
                </Link>
                <span className="rounded-full bg-dark/10 px-2 py-0.5 text-xs">
                  {t.types[item.type === 'route' ? 'route' : (item.kind ?? 'place')]}
                </span>
                {showCover ? (
                  <span className="text-xs text-dark/70">
                    {item.coverKind === 'illustration' ? t.coverIllustration : t.coverNone}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** The dashboard: what asks for action in the city (D-055). */
export function DashboardView({ city, dashboard }: { city: string; dashboard: Dashboard }) {
  const t = messages.dashboard;
  return (
    <div>
      <h1 className="mb-1 font-heading text-2xl font-extrabold">{t.title}</h1>
      <p className="mb-6 text-sm text-dark/80">{t.intro}</p>
      <Group
        city={city}
        title={t.drafts}
        empty={t.draftsEmpty}
        group={dashboard.drafts}
        showCover={false}
      />
      <Group
        city={city}
        title={t.withoutRealPhoto}
        empty={t.withoutRealPhotoEmpty}
        group={dashboard.withoutRealPhoto}
        showCover
      />
    </div>
  );
}
