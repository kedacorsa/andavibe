import { configDefaults, defineConfig } from 'vitest/config';

// Unit tests only; the Playwright walkthroughs in e2e/ and e2e-production/ run with `pnpm e2e` (D-073).
export default defineConfig({
  test: {
    exclude: [...configDefaults.exclude, 'e2e/**', 'e2e-production/**'],
  },
});
