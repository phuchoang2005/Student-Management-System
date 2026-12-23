import { defineConfig, devices } from '@playwright/test';

/**
 * Config for the demo-recording walkthrough only (see scripts/demo-recording/README.md) — this is
 * not a general test suite. Regression tests have their own config; `testDir` is
 * scoped narrowly so `playwright test` never picks up anything outside this one script.
 */
export default defineConfig({
  testDir: './scripts/demo-recording',
  timeout: 5 * 60_000,
  expect: { timeout: 10_000 },
  retries: 0,
  workers: 1,
  fullyParallel: false,
  reporter: 'list',
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3001',
    viewport: { width: 1440, height: 900 },
    video: { mode: 'on', size: { width: 1440, height: 900 } },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
