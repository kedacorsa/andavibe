import type { MetadataRoute } from 'next';

/** The panel is never indexed (docs/04-pantallas.md). */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', disallow: '/' } };
}
