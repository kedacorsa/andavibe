import { configDefaults, defineConfig } from 'vitest/config';

// Unit tests only; the Playwright walkthroughs in e2e/ run with `pnpm e2e` (D-046).
export default defineConfig({
  test: {
    exclude: [...configDefaults.exclude, 'e2e/**'],
    // Components that import the API client need its address; tests never call it.
    env: { NEXT_PUBLIC_API_URL: 'http://api.test' },
  },
});
