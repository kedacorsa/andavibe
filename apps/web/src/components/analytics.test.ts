import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

async function render(token: string): Promise<string> {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_CF_ANALYTICS_TOKEN', token);
  const { Analytics } = await import('./analytics');
  return renderToStaticMarkup(createElement(Analytics));
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('Cloudflare Web Analytics (D-084)', () => {
  it('loads nothing without a token', async () => {
    expect(await render('')).toBe('');
  });

  it('loads the beacon with the token and client navigation on', async () => {
    const html = await render('site-token');
    expect(html).toContain('src="https://static.cloudflareinsights.com/beacon.min.js"');
    expect(html).toContain(
      'data-cf-beacon="{&quot;token&quot;:&quot;site-token&quot;,&quot;spa&quot;:true}"',
    );
  });
});
