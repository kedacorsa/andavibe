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
