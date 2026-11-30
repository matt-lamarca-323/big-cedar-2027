import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 20000,
  expect: { timeout: 7000 },
  fullyParallel: false,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:8099', headless: true },
  webServer: {
    command: 'python -m http.server 8099',
    port: 8099,
    reuseExistingServer: true,
    timeout: 20000,
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
