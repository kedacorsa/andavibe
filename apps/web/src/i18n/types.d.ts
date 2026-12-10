import type es from '../messages/es.json';
import type { routing } from './routing';

// Typed message keys and locales for next-intl: a missing key fails the typecheck.
declare module 'next-intl' {
  interface AppConfig {
    Locale: (typeof routing.locales)[number];
    Messages: typeof es;
  }
}
