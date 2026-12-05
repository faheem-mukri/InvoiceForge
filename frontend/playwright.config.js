// Playwright configuration for E2E smoke tests.
// Run manually after starting backend + frontend: npx playwright test

/** @type {import('@playwright/test').PlaywrightTestConfig} */
const config = {
  testDir: './e2e',
  timeout: 30_000,
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000',
    trace: 'on-first-retry',
  },
};

export default config;
