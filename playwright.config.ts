import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 180_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4188',
    // Default headless mode is deliberate: it renders Canvas2D on SwiftShader in
    // CI, where timers and CSS transitions are deterministic. The headed browser
    // (and real GPUs) follow the same code path at 60fps.
    headless: true,
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    actionTimeout: 12_000,
    navigationTimeout: 25_000,
    screenshot: 'only-on-failure',
    trace: 'off',
    video: 'off',
  },
  webServer: {
    // npm run preview is pinned to 127.0.0.1:4188 in package.json.
    command: 'npm run preview -- --strictPort',
    url: 'http://127.0.0.1:4188',
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
