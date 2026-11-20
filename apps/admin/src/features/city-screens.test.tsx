import { type MediaLibraryItem, VERDE_PACIFICO } from '@andavibe/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { inviteErrorText, inviteProblemOf, tokenLooksValid } from './auth/invite-errors';
import { ApiError } from '../lib/api';
import { messages } from '../lib/messages';
import { auditPath } from './audit/audit-screen';
import { DashboardView, itemHref } from './dashboard/dashboard-view';
import { canDelete, deleteErrorText } from './media/media-screen';
import { categoryInputOf } from './platform/categories-screen';
import { cityInputOf } from './platform/cities-screen';
import { settingsInputOf, toggleLocale } from './settings/settings-form-model';
import { teamErrorText } from './team/team-screen';
import { zoneInputOf } from './zones/zones-screen';

// The rules of the city and platform screens, without React state (docs/04-pantallas.md).

const ME = '00000000-0000-4000-8000-000000000001';
const OTHER = '00000000-0000-4000-8000-000000000002';

describe('dashboard', () => {
  const item = (type: 'place' | 'route', kind: 'place' | 'getaway' | 'stop' | null) => ({
    id: 'x',
    type,
    kind,
    name: 'Cristo Rey',
    status: 'draft' as const,
    coverKind: null,
    updatedAt: '2026-11-01T00:00:00.000Z',
  });

  it('links each pending item to its own form', () => {
    expect(itemHref('cali', item('route', null))).toBe('/cali/rutas/x');
    expect(itemHref('cali', item('place', 'getaway'))).toBe('/cali/escapadas/x');
    expect(itemHref('cali', item('place', 'stop'))).toBe('/cali/lugares/x');
  });

  it('shows both groups, with their empty state', () => {
    const html = renderToStaticMarkup(
      <DashboardView
        city="cali"
        dashboard={{
          drafts: { total: 1, items: [item('place', 'place')] },
          withoutRealPhoto: { total: 0, items: [] },
        }}
      />,
    );

    expect(html).toContain('Cristo Rey');
    expect(html).toContain(messages.dashboard.withoutRealPhotoEmpty);
  });
});

describe('media', () => {
  const photo = { createdBy: OTHER } as MediaLibraryItem;

  it('offers delete to an editor only for their own images, to an admin for any', () => {
    expect(canDelete('editor', ME, photo)).toBe(false);
    expect(canDelete('editor', OTHER, photo)).toBe(true);
    expect(canDelete('admin', ME, photo)).toBe(true);
  });

  it('explains a refused delete', () => {
    expect(deleteErrorText(new ApiError('conflict', 409))).toBe(messages.media.inUse);
    expect(deleteErrorText(new ApiError('forbidden', 403))).toBe(messages.media.notOwn);
  });
});

describe('team', () => {
  it('explains the own role and the last admin', () => {
    expect(teamErrorText(new ApiError('forbidden', 403))).toBe(messages.team.ownRole);
    expect(teamErrorText(new ApiError('conflict', 409))).toBe(messages.team.lastAdmin);
  });
});

describe('zones and categories', () => {
  it('send names in both languages', () => {
    expect(zoneInputOf({ slug: ' oeste ', position: '2', es: 'Oeste', en: 'West' })).toEqual({
      slug: 'oeste',
      position: 2,
      names: { es: 'Oeste', en: 'West' },
    });
    const values = {
      kind: 'place' as const,
      slug: 'bar',
      icon: '',
      position: '',
      es: 'Bar',
      en: 'Bar',
    };
    expect(categoryInputOf(values, true)).toMatchObject({ kind: 'place', icon: null, position: 0 });
    expect(categoryInputOf(values, false)).not.toHaveProperty('kind');
  });
});

describe('audit log', () => {
  it('filters by what changed', () => {
    expect(auditPath('cali', '')).toBe('/v1/cali/admin/audit');
    expect(auditPath('cali', 'route')).toBe('/v1/cali/admin/audit?entityType=route');
  });
});

describe('settings', () => {
  const draft = {
    lat: '3.45',
    lng: '-76.53',
    zoom: '12',
    locales: ['es', 'en'] as ('es' | 'en')[],
    defaultLocale: 'es' as const,
    theme: VERDE_PACIFICO,
  };

  it('sends a valid draft and refuses a broken one', () => {
    expect(settingsInputOf(draft)).toMatchObject({
      center: { lat: 3.45, lng: -76.53 },
      defaultZoom: 12,
    });
    expect(settingsInputOf({ ...draft, zoom: '25' })).toBeNull();
    expect(settingsInputOf({ ...draft, locales: ['en'] })).toBeNull();
    expect(settingsInputOf({ ...draft, lat: '' })).toBeNull();
  });

  it('keeps the languages in their order', () => {
    expect(toggleLocale(['en'], 'es')).toEqual(['es', 'en']);
    expect(toggleLocale(['es', 'en'], 'es')).toEqual(['en']);
  });
});

describe('platform cities', () => {
  it('creates a city in both languages, with the default theme', () => {
    expect(
      cityInputOf({
        slug: 'medellin',
        name: 'Medellín',
        timezone: 'America/Bogota',
        lat: '6.25',
        lng: '-75.57',
        zoom: '12',
      }),
    ).toEqual({
      slug: 'medellin',
      name: 'Medellín',
      timezone: 'America/Bogota',
      center: { lat: 6.25, lng: -75.57 },
      defaultZoom: 12,
      locales: ['es', 'en'],
      defaultLocale: 'es',
      theme: VERDE_PACIFICO,
    });
  });
});

describe('invitation (D-059)', () => {
  const refused = (code: string) =>
    new ApiError('validation_failed', 400, [{ path: 'body.token', code }]);

  it('catches a link with a piece missing before asking the API', () => {
    expect(tokenLooksValid('A'.repeat(43))).toBe(true);
    expect(tokenLooksValid('A'.repeat(42))).toBe(false);
    expect(tokenLooksValid('A'.repeat(42) + '%')).toBe(false);
  });

  it('tells apart a link that is not valid, expired or already used', () => {
    expect(inviteErrorText(refused('invalid_token'))).toBe(messages.invite.problems.invalid);
    expect(inviteErrorText(refused('token_expired'))).toBe(messages.invite.problems.expired);
    expect(inviteErrorText(refused('token_used'))).toBe(messages.invite.problems.used);
    expect(messages.invite.problems.invalid).toBe(
      'Este enlace no es válido. Ábrelo directo desde el correo de invitación.',
    );
  });

  it('keeps the usual texts for anything else', () => {
    expect(inviteProblemOf(new ApiError('rate_limited', 429))).toBeNull();
    expect(inviteErrorText(new ApiError('rate_limited', 429))).toBe(messages.errors.rate_limited);
  });
});
