import { defineConfig, devices } from '@playwright/test';

/**
 * Browser E2E (Phase 13). Lightest viable setup: headless-shell Chromium,
 * serial workers (shared dev SQLite), production standalone server.
 *
 * Run: 1) npm run build  2) npx playwright test
 * The webServer block reuses a manually started server when present.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: process.env['E2E_BASE_URL'] ?? 'http://127.0.0.1:3100',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: 'node .next/standalone/server.js',
    port: 3100,
    reuseExistingServer: true,
    timeout: 120_000,
    env: { PORT: '3100' },
  },
});
