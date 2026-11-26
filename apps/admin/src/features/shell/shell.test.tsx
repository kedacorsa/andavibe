import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ErrorNotice, Loading } from '../../components/status';
import type { PanelCity } from '../../lib/access';
import { messages } from '../../lib/messages';
import { CityList } from '../cities/city-list';
import { PanelNav } from './panel-nav';

const CALI: PanelCity = { slug: 'cali', name: 'Cali', role: 'editor' };
const noop = () => undefined;

describe('CityList', () => {
  it('links each city and shows the role the user has in it', () => {
    const html = renderToStaticMarkup(
      <CityList cities={[CALI, { slug: 'medellin', name: 'Medellín', role: 'admin' }]} />,
    );

    expect(html).toContain(messages.cities.title);
    expect(html).toContain('href="/cali"');
    expect(html).toContain('href="/medellin"');
    expect(html).toContain(messages.cities.roles.editor);
    expect(html).toContain(messages.cities.roles.admin);
  });

  it('has an empty state', () => {
    expect(renderToStaticMarkup(<CityList cities={[]} />)).toContain(messages.cities.empty);
  });
});

describe('PanelNav', () => {
  const nav = (overrides: Partial<Parameters<typeof PanelNav>[0]> = {}) =>
    renderToStaticMarkup(
      <PanelNav
        city={CALI}
        canChangeCity={false}
        userName="Ana"
        currentPath="/cali/lugares"
        onSignOut={noop}
        {...overrides}
      />,
    );

  it('shows the city, the places section marked as current, the user and the way out', () => {
    const html = nav();

    expect(html).toContain('Cali');
    expect(html).toMatch(
      /<a[^>]*aria-current="page"[^>]*href="\/cali\/lugares"|<a[^>]*href="\/cali\/lugares"[^>]*aria-current="page"/,
    );
    expect(html).toContain('Ana');
    expect(html).toContain(messages.common.signOut);
    expect(html).toContain(`aria-label="${messages.nav.label}"`);
  });

  it('hides team, zones, settings and audit from an editor (criterion), and shows them to an admin', () => {
    const adminOnly = ['/cali/equipo', '/cali/zonas', '/cali/ajustes', '/cali/bitacora'];
    const editor = nav();
    const admin = nav({ city: { ...CALI, role: 'admin' } });

    for (const href of adminOnly) {
      expect(editor).not.toContain(`href="${href}"`);
      expect(admin).toContain(`href="${href}"`);
    }
    for (const href of ['/cali', '/cali/escapadas', '/cali/rutas', '/cali/medios']) {
      expect(editor).toContain(`href="${href}"`);
    }
    expect(editor).not.toContain('href="/plataforma/ciudades"');
    expect(nav({ city: { ...CALI, role: 'superadmin' } })).toContain('href="/plataforma/ciudades"');
  });

  it('marks the dashboard only on its own address', () => {
    const dashboardLink = (html: string) => /<a [^>]*href="\/cali"[^>]*>/.exec(html)?.[0] ?? '';

    expect(dashboardLink(nav({ currentPath: '/cali' }))).toContain('aria-current="page"');
    expect(dashboardLink(nav({ currentPath: '/cali/lugares' }))).not.toContain('aria-current');
  });

  it('offers to change city only to users with more than one', () => {
    expect(nav()).not.toContain(messages.nav.changeCity);
    expect(nav({ canChangeCity: true })).toContain(messages.nav.changeCity);
  });
});

describe('screen states', () => {
  it('has a loading state that announces itself', () => {
    const html = renderToStaticMarkup(<Loading />);

    expect(html).toContain('role="status"');
    expect(html).toContain(messages.common.loading);
  });

  it('has an error state with the text for the code and a retry button', () => {
    const html = renderToStaticMarkup(<ErrorNotice error={{ code: 'network' }} onRetry={noop} />);

    expect(html).toContain('role="alert"');
    expect(html).toContain(messages.errors.network);
    expect(html).toContain(messages.common.retry);
  });
});

describe('error exits', () => {
  const render = (error: unknown, back?: { href: string; label: string }) =>
    renderToStaticMarkup(<ErrorNotice error={error} onRetry={noop} back={back} />);
  const BACK = { href: '/cali/lugares', label: 'Volver a lugares' };

  it('sends a lost session to sign in again, with a full page load', () => {
    for (const code of ['unauthenticated', 'mfa_required']) {
      const html = render({ code });

      expect(html).toContain(`href="/ingresar"`);
      expect(html).toContain(messages.common.signInAgain);
      expect(html).not.toContain(messages.common.retry);
    }
  });

  it('offers the way back, not a retry, when the answer will not change', () => {
    const html = render({ code: 'not_found' }, BACK);

    expect(html).toContain(messages.errors.not_found);
    expect(html).toContain('href="/cali/lugares"');
    expect(html).not.toContain(messages.common.retry);
  });

  it('offers to try again after a failure that may pass', () => {
    for (const code of ['network', 'internal_error', 'rate_limited']) {
      expect(render({ code }, BACK)).toContain(messages.common.retry);
    }
  });
});
