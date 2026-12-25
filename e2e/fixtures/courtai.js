import { expect, test as base } from '@playwright/test';
import {
  E2E_ADMIN_STORAGE_KEY,
  E2E_AUTH_STORAGE_KEY,
  installApiContract,
  unpublishedSeasons,
} from './courtai-contract.mjs';
export * from './courtai-contract.mjs';

const signIn = (page, ...storageKeys) =>
  page.addInitScript((keys) => {
    // Init scripts run in every frame; a sandboxed card frame has no storage.
    if (window === window.top) keys.forEach((key) => window.localStorage.setItem(key, 'true'));
  }, storageKeys);

export const offerUnpublishedSeason = (page) =>
  page.route('**/api/games/seasons', (route) => route.fulfill({ json: unpublishedSeasons() }));

// True unless the page scrolls sideways.
export const fitsWidth = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

// Filled in as the page runs. A test that expects no errors asserts both are empty.
export const recordPageErrors = (page) => {
  const consoleErrors = [];
  const failedResponses = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('response', (response) => {
    if (response.status() >= 400) failedResponses.push(`${response.status()} ${response.url()}`);
  });
  return { consoleErrors, failedResponses };
};

export const test = base.extend({
  browserHealth: [
    async ({ page }, run) => {
      const pageErrors = [];
      page.on('pageerror', (error) => pageErrors.push(error.message));
      await run();
      expect(pageErrors, 'The browser page should not throw uncaught errors').toEqual([]);
    },
    { auto: true },
  ],
  authenticatedPage: async ({ page }, run) => {
    await signIn(page, E2E_AUTH_STORAGE_KEY);
    await installApiContract(page);
    await run(page);
  },
  // Signed in, but every API route answers with the backend's `waitlisted` refusal.
  waitlistedPage: async ({ page }, run) => {
    await signIn(page, E2E_AUTH_STORAGE_KEY);
    await installApiContract(page, {}, { waitlisted: true });
    await run(page);
  },
  adminPage: async ({ page }, run) => {
    await signIn(page, E2E_AUTH_STORAGE_KEY, E2E_ADMIN_STORAGE_KEY);
    await installApiContract(page);
    await run(page);
  },
});

export { expect };
