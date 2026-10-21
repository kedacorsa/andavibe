import { describe, expect, it } from 'vitest';
import { type Action, can, PERMISSIONS, STAFF_ROLES } from './permissions';

describe('permissions', () => {
  it.each<[Action, boolean, boolean, boolean]>([
    // action, editor, admin, superadmin
    ['content.edit', true, true, true],
    ['content.publish', true, true, true],
    ['content.delete', false, false, true],
    ['eventSources.manage', false, true, true],
    ['media.deleteOwn', true, true, true],
    ['media.deleteAny', false, true, true],
    ['zones.manage', false, true, true],
    ['members.manage', false, true, true],
    ['audit.view', false, true, true],
    ['settings.manage', false, true, true],
    ['platform.tenants', false, false, true],
    ['platform.categories', false, false, true],
  ])('%s: editor %s, admin %s, superadmin %s', (action, editor, admin, superadmin) => {
    expect([can('editor', action), can('admin', action), can('superadmin', action)]).toEqual([
      editor,
      admin,
      superadmin,
    ]);
  });

  it('gives the superadmin every action, as admin in any city plus the platform', () => {
    for (const action of Object.keys(PERMISSIONS) as Action[]) {
      expect(can('superadmin', action)).toBe(true);
    }
  });

  it('never gives an editor more than an admin', () => {
    for (const action of Object.keys(PERMISSIONS) as Action[]) {
      if (can('editor', action)) expect(can('admin', action)).toBe(true);
    }
  });

  it('only knows the three staff roles; business and guide have no permissions yet', () => {
    expect(STAFF_ROLES).toEqual(['editor', 'admin', 'superadmin']);
  });
});
