import { DM_Sans, Montserrat } from 'next/font/google';

// The fonts of Verde Pacífico, served by the site itself (no request to Google from the
// browser). A city theme that names one of them gets it; any other family falls back to the
// system sans-serif until it is added here.
export const montserrat = Montserrat({
  subsets: ['latin'],
  weight: ['800'],
  display: 'swap',
  variable: '--av-font-montserrat',
});

export const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500'],
  display: 'swap',
  variable: '--av-font-dm-sans',
});

const SERVED: Record<string, string> = {
  Montserrat: montserrat.style.fontFamily,
  'DM Sans': dmSans.style.fontFamily,
};

/** CSS font stack for a theme family. The family was validated by tenantThemeSchema. */
export function fontStack(family: string): string {
  return `${SERVED[family] ?? `'${family}'`}, sans-serif`;
}
