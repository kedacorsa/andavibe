import Link from 'next/link';
import { Notice } from '../../components/status';
import type { PanelCity } from '../../lib/access';
import { messages } from '../../lib/messages';

/** The city selector: one link per city, with the user's role in it. */
export function CityList({ cities }: { cities: PanelCity[] }) {
  const t = messages.cities;
  if (cities.length === 0) return <Notice title={t.title}>{t.empty}</Notice>;

  return (
    <section className="mx-auto max-w-md p-8">
      <h1 className="mb-6 font-heading text-2xl font-extrabold">{t.title}</h1>
      <ul className="space-y-3">
        {cities.map((city) => (
          <li key={city.slug}>
            <Link
              href={`/${city.slug}`}
              className="flex items-center justify-between rounded-md border border-dark/20 bg-white px-4 py-3 hover:border-primary focus-visible:outline-2 focus-visible:outline-primary"
            >
              <span className="font-semibold">{city.name}</span>
              <span className="text-sm text-dark/70">{t.roles[city.role]}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
