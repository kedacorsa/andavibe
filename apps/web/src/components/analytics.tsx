import { CF_ANALYTICS_TOKEN } from '../lib/config';
import { ANALYTICS_SCRIPT_ORIGIN } from '../lib/security-headers';

/**
 * Cloudflare Web Analytics: no cookies and nothing stored in the browser (D-084). Without a
 * token, as in development and the walkthroughs, nothing loads. `spa` counts the pages opened
 * by client navigation too.
 */
export function Analytics() {
  if (!CF_ANALYTICS_TOKEN) return null;
  return (
    <script
      defer
      src={`${ANALYTICS_SCRIPT_ORIGIN}/beacon.min.js`}
      data-cf-beacon={JSON.stringify({ token: CF_ANALYTICS_TOKEN, spa: true })}
    />
  );
}
