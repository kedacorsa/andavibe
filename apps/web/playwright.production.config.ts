import { defineConfig, devices } from '@playwright/test';
import { REVALIDATE_SECRET, WEB_URL } from './e2e-production/settings';

// What only the production build can show: whether a shared cache may store the pages (D-089).
// Always a fresh build under `next start`, on its own port, never a running `pnpm dev`.

const CI = Boolean(process.env.CI);

export default defineConfig({
  testDir: 'e2e-production',
  outputDir: 'test-results/production',
  workers: 1,
  fullyParallel: false,
  forbidOnly: CI,
  retries: 0,
  timeout: 60_000,
  reporter: CI
    ? [['list'], ['html', { open: 'never', outputFolder: 'playwright-report/production' }]]
    : 'list',
  use: { baseURL: WEB_URL, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [{ name: 'production', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'pnpm --filter @andavibe/api exec tsx --env-file-if-exists=.env src/server.ts',
      url: 'http://localhost:4000/healthz',
      env: { NODE_ENV: 'development' },
      reuseExistingServer: !CI,
      timeout: 60_000,
    },
    {
      command: `pnpm build && pnpm exec next start -p ${new URL(WEB_URL).port}`,
      url: `${WEB_URL}/es/cali`,
      env: { REVALIDATE_SECRET },
      reuseExistingServer: false,
      timeout: 240_000,
    },
  ],
});
