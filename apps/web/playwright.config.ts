import { defineConfig, devices } from '@playwright/test';

// Walkthroughs of the public site against a real API and the seeded database (D-046).
// Locally they reuse `pnpm dev`; CI starts the API and the production build of the web.

const CI = Boolean(process.env.CI);
const WEB_URL = 'http://localhost:3000';

export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  fullyParallel: false,
  forbidOnly: CI,
  retries: 0,
  timeout: 90_000,
  globalSetup: './e2e/reset-signup-limit.ts',
  reporter: CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: WEB_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: [
    {
      command: 'pnpm --filter @andavibe/api exec tsx --env-file-if-exists=.env src/server.ts',
      url: 'http://localhost:4000/healthz',
      env: { NODE_ENV: 'development' },
      reuseExistingServer: !CI,
      timeout: 60_000,
    },
    {
      // CI runs the production build, so a build break also fails here.
      command: CI ? 'pnpm build && pnpm start' : 'pnpm dev',
      url: `${WEB_URL}/es/cali`,
      reuseExistingServer: !CI,
      timeout: 240_000,
    },
  ],
});
