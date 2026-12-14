import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  webServer: {
    command: 'python3 -m http.server 8123',
    url: 'http://localhost:8123',
    reuseExistingServer: true,
  },
  use: {
    baseURL: 'http://localhost:8123',
    headless: true,
  },
});
