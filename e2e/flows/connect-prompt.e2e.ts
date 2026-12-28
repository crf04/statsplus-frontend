// Flow: an account that has never used the connector is pointed to Connect from
// every signed-in page but Connect itself, until it dismisses the prompt
// (crf04/statsplus#641).
import { expect } from 'e2e';
import { overflowsHorizontally, signedInTest } from './support/courtai.ts';

const STATUS = '/api/usage/mcp-status';

signedInTest(
  'an account that never connected is prompted to set up, and a dismissal survives reload',
  async ({ app, screen, browser, api }) => {
    // Hold the answer until the page has drawn, as a slow status read would.
    let release = () => {};
    const answered = new Promise<void>((resolve) => {
      release = resolve;
    });
    await api.override({
      [STATUS]: async () => {
        await answered;
        return { body: { last_success_at: null, connected: false } };
      },
    });
    await app.open('/matchups');
    const heading = screen.getByRole('heading', { level: 1 });
    await expect(heading).toBeVisible();
    const prompt = screen.getByRole('complementary', 'Use CourtAI in Claude or ChatGPT');
    await expect(prompt).toHaveCount(0);
    const before = await heading.boundingBox();
    release();

    await expect(prompt).toBeVisible();
    expect(await heading.boundingBox()).toEqual(before);
    expect(await overflowsHorizontally(browser)).toBe(false);
    await app.screenshot('connect-prompt');

    await prompt.getByRole('link', 'Set it up').tap();
    await expect(browser).toHaveURL('/connect#guide-setup');
    await expect(screen.getByRole('region', 'Connect CourtAI')).toBeVisible();
    await expect(prompt).toHaveCount(0);

    // The home page's own Connect link gives way while the prompt shows.
    const homeLink = screen.getByRole('link', /Ask CourtAI in/);
    await app.open('/');
    await expect(prompt).toBeVisible();
    await expect(homeLink).toHaveCount(0);
    await prompt.getByRole('button', 'Dismiss').tap();
    await expect(prompt).toHaveCount(0);
    await expect(homeLink).toBeVisible();
    const reads = api.sent(STATUS).length;

    await browser.reload();
    await expect(screen.getByRole('navigation', 'Primary')).toBeVisible();
    await expect(screen.getByRole('heading', 'Your Targets')).toBeVisible();
    await expect(prompt).toHaveCount(0);
    expect(api.sent(STATUS)).toHaveLength(reads);
  },
);
