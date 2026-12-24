import { defineConfig, devices } from '@playwright/test';

const externalBaseUrl = process.env.E2E_BASE_URL;
// Parallel worktrees each need their own port. Reusing a server is opt-in so a
// run never silently tests another checkout's build.
const localPort = process.env.E2E_PORT || '4173';
const localBaseUrl = `http://127.0.0.1:${localPort}`;
const vercelAutomationBypassSecret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
const bypassSecretActive = Boolean(vercelAutomationBypassSecret);

export default defineConfig({
  testDir: './e2e/specs',
  outputDir: 'test-results',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  // Two per CI shard: a third worker on the four-core runner starves clicks
  // and reloads into their timeouts (frontend issue #293).
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI
    ? [['line'], ['html', { outputFolder: 'playwright-report', open: 'never' }]]
    : [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]],
  use: {
    baseURL: externalBaseUrl || localBaseUrl,
    // The app follows the device's scheme; specs see dark unless they choose.
    colorScheme: 'dark',
    trace: bypassSecretActive ? 'off' : 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: bypassSecretActive ? 'off' : 'retain-on-failure',
  },
  expect: {
    timeout: 10_000,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'mobile-chromium',
      grep: /@smoke/,
      use: { ...devices['Pixel 7'] },
    },
  ],
  webServer: externalBaseUrl
    ? undefined
    : {
        // CI serves a bundle: the dev server sends every source module as its
        // own request to every test. The bundle stays in development mode, the
        // only one with the E2E sign-in. Keep the hermetic auth adapter
        // cross-platform. The previous inline POSIX assignment is not
        // understood by Windows PowerShell/cmd.
        command: process.env.CI
          ? `npx vite build --mode development --outDir .e2e/playwright --minify false && npx vite preview --outDir .e2e/playwright --host 127.0.0.1 --port ${localPort} --strictPort`
          : `npm start -- --host 127.0.0.1 --port ${localPort} --strictPort`,
        env: { ...process.env, REACT_APP_E2E_MODE: 'true' },
        url: localBaseUrl,
        reuseExistingServer: process.env.E2E_REUSE_SERVER === 'true',
        timeout: 120_000,
      },
});
