import { existsSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// Local runs read .env; CI passes the variables directly.
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    globalSetup: ['./tests/global-setup.ts'],
    // Integration tests share one database and one Redis, so files run one at a time.
    fileParallelism: false,
  },
});
