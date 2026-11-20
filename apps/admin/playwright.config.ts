import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

// Walkthroughs of docs/06-convenciones.md against a real API and database (D-046). Locally
// they reuse `pnpm dev` and read the dev superadmin from packages/db/.env; CI passes the
// same development values as variables and starts both servers itself.
if (existsSync('../../packages/db/.env')) process.loadEnvFile('../../packages/db/.env');

const CI = Boolean(process.env.CI);
const ADMIN_URL = 'http://localhost:3001';

export default defineConfig({
  testDir: 'e2e',
  // Every run starts and ends without the rows of earlier runs (D-060).
  globalSetup: './e2e/clean.ts',
  globalTeardown: './e2e/clean.ts',
  // One walkthrough at a time: they share the dev superadmin and its two-factor steps.
  workers: 1,
  fullyParallel: false,
  forbidOnly: CI,
  retries: 0,
  timeout: 60_000,
  reporter: CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: ADMIN_URL,
    locale: 'es-CO',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'pnpm --filter @andavibe/api exec tsx --env-file-if-exists=.env src/server.ts',
      url: 'http://localhost:4000/healthz',
      // The API runs in development mode here; Next.js sets its own mode for the build.
      env: { NODE_ENV: 'development' },
      reuseExistingServer: !CI,
      timeout: 60_000,
    },
    {
      // CI runs the production build, so a build break also fails here.
      command: CI ? 'pnpm build && pnpm start' : 'pnpm dev',
      url: `${ADMIN_URL}/ingresar`,
      reuseExistingServer: !CI,
      timeout: 240_000,
    },
  ],
});
