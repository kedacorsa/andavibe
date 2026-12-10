import type { IconName } from './icon';

/** Sections reachable from the bars: they take only the city as a param. */
export type SectionPathname =
  '/[city]' | '/[city]/places' | '/[city]/map' | '/[city]/routes' | '/[city]/getaways';

export interface NavItem {
  key: 'home' | 'places' | 'map' | 'routes' | 'getaways';
  pathname: SectionPathname;
  icon: IconName;
}

/** The bottom bar on phones (D-070). */
export const MOBILE_NAV: NavItem[] = [
  { key: 'home', pathname: '/[city]', icon: 'home' },
  { key: 'places', pathname: '/[city]/places', icon: 'pin' },
  { key: 'map', pathname: '/[city]/map', icon: 'map' },
  { key: 'routes', pathname: '/[city]/routes', icon: 'route' },
];

/** The top bar on larger screens adds getaways. */
export const DESKTOP_NAV: NavItem[] = [
  ...MOBILE_NAV.filter((item) => item.key !== 'map'),
  { key: 'getaways', pathname: '/[city]/getaways', icon: 'mountain' },
  { key: 'map', pathname: '/[city]/map', icon: 'map' },
];

/** Whether a nav item is the section of the current page. */
export function isCurrent(item: NavItem, pathname: string): boolean {
  if (item.pathname === '/[city]') return pathname === '/[city]';
  return pathname === item.pathname || pathname.startsWith(`${item.pathname}/`);
}
