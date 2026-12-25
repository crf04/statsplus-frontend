// Ported from e2e/specs/waitlist.spec.js, which keeps the tests that observe
// browser responses (see MIGRATION.md). Titles are the source titles.
import { expect } from 'e2e';
import { waitlistedTest } from './support/courtai.ts';

// A link naming a Filter Set stays and is read (shared-links.e2e.ts).
waitlistedTest(
  'a waitlisted account opening /?browse=1 lands on the public home page under the banner',
  async ({ app, screen, browser }) => {
    await app.open('/?browse=1');

    await expect(screen.getByRole('heading', "You're on the waitlist")).toBeVisible();
    await expect(browser).toHaveURL(/\/$/);
    await expect(screen.getByRole('heading', 'Get more specific')).toBeVisible();
    await expect(screen.getByRole('textbox')).toBeDisabled();
  },
);
