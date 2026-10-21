import type { TenantTheme } from '../schemas/theme';

/** Cali's theme and the platform default (docs/01-arquitectura.md, D-024). */
export const VERDE_PACIFICO = {
  colors: {
    primary: '#00A86B',
    accent: '#7ED957',
    dark: '#0D2B1F',
    background: '#F0FAF4',
    cta: '#FF6B35',
  },
  fonts: {
    heading: { family: 'Montserrat', weight: 800 },
    body: { family: 'DM Sans', weight: 400 },
  },
} as const satisfies TenantTheme;
