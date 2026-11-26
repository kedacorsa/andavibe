import { type Action, can } from '@andavibe/shared';
import Link from 'next/link';
import { Button } from '../../components/button';
import type { PanelCity } from '../../lib/access';
import { messages } from '../../lib/messages';

/** Sections of a city, each with the permission that shows it (docs/05-permisos.md). */
const SECTIONS: { path: string; label: string; action: Action }[] = [
  { path: '', label: messages.nav.dashboard, action: 'dashboard.view' },
  { path: 'lugares', label: messages.nav.places, action: 'content.viewDrafts' },
  { path: 'escapadas', label: messages.nav.getaways, action: 'content.viewDrafts' },
  { path: 'rutas', label: messages.nav.routes, action: 'content.viewDrafts' },
  { path: 'medios', label: messages.nav.media, action: 'media.upload' },
  { path: 'zonas', label: messages.nav.zones, action: 'zones.manage' },
  { path: 'equipo', label: messages.nav.team, action: 'members.manage' },
  { path: 'bitacora', label: messages.nav.audit, action: 'audit.view' },
  { path: 'ajustes', label: messages.nav.settings, action: 'settings.manage' },
];

interface Props {
  city: PanelCity;
  /** Shown only to users with more than one city. */
  canChangeCity: boolean;
  userName: string;
  /** Path of the current screen, to mark its link. */
  currentPath: string;
  onSignOut: () => void;
}

/**
 * The header of every city screen. Links are hidden by role for comfort only; the API
 * answers 403 to whoever calls what they may not.
 */
export function PanelNav({ city, canChangeCity, userName, currentPath, onSignOut }: Props) {
  const t = messages.nav;
  return (
    <header className="border-b border-dark/10 bg-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
        <p className="font-heading text-lg font-extrabold text-primary">
          {messages.common.brand} <span className="text-dark">· {city.name}</span>
        </p>
        <nav aria-label={t.label} className="flex flex-1 flex-wrap gap-x-4 gap-y-1">
          {SECTIONS.filter((section) => can(city.role, section.action)).map((section) => {
            const href = section.path ? `/${city.slug}/${section.path}` : `/${city.slug}`;
            // The dashboard is the root of the city: only its own address marks it.
            const current = section.path ? currentPath.startsWith(href) : currentPath === href;
            return (
              <Link
                key={section.path || 'dashboard'}
                href={href}
                aria-current={current ? 'page' : undefined}
                className={`rounded-md px-2 py-1 font-semibold hover:bg-surface ${current ? 'text-primary' : ''}`}
              >
                {section.label}
              </Link>
            );
          })}
        </nav>
        {city.role === 'superadmin' ? (
          <Link href="/plataforma/ciudades" className="text-sm underline">
            {t.platform}
          </Link>
        ) : null}
        {canChangeCity ? (
          <Link href="/" className="text-sm underline">
            {t.changeCity}
          </Link>
        ) : null}
        <span className="text-sm text-dark/70">{userName}</span>
        <Button variant="plain" onClick={onSignOut}>
          {messages.common.signOut}
        </Button>
      </div>
    </header>
  );
}
