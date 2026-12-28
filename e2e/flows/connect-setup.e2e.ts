import { expect } from 'e2e';
import { signedOutTest } from './support/courtai.ts';

const CONNECTOR_URL = 'https://mcp.courtai.app/mcp';

signedOutTest(
  'a signed-out visitor can copy the connector URL by hand or with the button',
  async ({ app, screen, browser, api }) => {
    // Browser clipboard permissions are not exposed by e2e; grant a local clipboard
    // sink so this flow checks the exact write and feedback without OS permissions.
    await browser.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (text: string) => {
            window.sessionStorage.setItem('connect:clipboard', text);
          },
        },
      });
    });
    // The page is static: no request from the page or the card frame reaches the
    // connector. The route sees sub-frame requests too. The card's own HTML under
    // /mcp-cards/ is a static asset, not the connector.
    const connectorRequests: string[] = [];
    await browser.route(
      /^https?:\/\/[^/]+\/mcp(\/|\?|#|$)|statsplus-mcp-production\.up\.railway\.app/,
      async (route) => {
        connectorRequests.push(route.request.url);
        await route.fulfill({ status: 204, body: '' });
      },
    );
    await app.open('/connect');
    await expect(
      screen.getByRole('heading', 'Ask CourtAI from your chat', { level: 1 }),
    ).toBeVisible();
    await screen.getByText(CONNECTOR_URL).tap();

    expect(await browser.evaluate(() => window.getSelection()?.toString().trim() ?? '')).toBe(
      CONNECTOR_URL,
    );
    await screen.getByRole('button', 'Copy connector URL').tap();
    await expect(screen.getByRole('button', 'Copied')).toBeVisible();
    expect(await browser.evaluate(() => window.sessionStorage.getItem('connect:clipboard'))).toBe(
      CONNECTOR_URL,
    );
    await expect(screen.getByRole('button', 'Copy connector URL')).toBeVisible({ timeout: 5000 });
    expect(api.requests).toEqual([]);
    expect(connectorRequests).toEqual([]);
    await app.screenshot('connect-guide');
  },
);

signedOutTest(
  'setup steps render as numbered lists in all tabs',
  async ({ app, screen, browser }) => {
    await app.open('/connect');
    for (const client of ['Claude', 'ChatGPT', 'Gemini']) {
      await screen.getByRole('tab', client).tap();
      await expect(screen.getByRole('tabpanel', client).getByRole('list')).toBeVisible();
      // The visible list, not both: a list styled only while hidden must not pass.
      expect(
        await browser.evaluate(() =>
          Array.from(document.querySelectorAll('.connect-steps'))
            .filter((list) => list.getClientRects().length > 0)
            .map((list) => getComputedStyle(list).listStyleType),
        ),
      ).toEqual(['decimal']);
    }
  },
);

const matchupQuestion = 'Use CourtAI to show Cade Cunningham’s assists matchup against Charlotte.';
for (const guide of [
  {
    client: 'Claude',
    launch: 'Add CourtAI to Claude',
    setupUrl:
      'https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=CourtAI&connectorUrl=https%3A%2F%2Fmcp.courtai.app%2Fmcp',
    details: 'Review sign-in settings',
    consent: 'Sign in to CourtAI',
    question: matchupQuestion,
    chat: 'Open in Claude ↗',
    chatUrl:
      'https://claude.ai/new?q=Use%20CourtAI%20to%20show%20Cade%20Cunningham%E2%80%99s%20assists%20matchup%20against%20Charlotte.',
  },
  {
    client: 'ChatGPT',
    launch: 'Copy URL and open Plugins',
    setupUrl: 'https://chatgpt.com/plugins',
    connector: CONNECTOR_URL,
    details: 'Enter the server details',
    consent: 'Review and sign in',
    question: matchupQuestion,
    chat: 'Open ChatGPT ↗',
    chatUrl: 'https://chatgpt.com/',
  },
  {
    client: 'Gemini',
    launch: 'Copy URL and open Connectors',
    setupUrl: 'https://gemini.google.com/customize/connectors',
    connector: 'https://mcp-staging.courtai.app/mcp',
    details: 'Paste the CourtAI URL',
    consent: 'Review and connect',
    question:
      'Show Daniss Jenkins’s assists by game without Cade Cunningham in 2025-26. Draw an interactive bar chart right here in chat with a line for his full-season average. Use only CourtAI data and include the CourtAI chart link.',
    chat: 'Open Gemini ↗',
    chatUrl: 'https://gemini.google.com/app',
  },
]) {
  const { client } = guide;
  signedOutTest(
    'new visitor sets up ' + client + ' and confirms a first request',
    async ({ app, screen, browser, api }) => {
      // Simulate the chat boundary without creating a third-party account or sending a prompt.
      await browser.addInitScript(() => {
        if (window.self !== window.top) return;
        Object.defineProperty(navigator, 'clipboard', {
          value: {
            writeText: async (text: string) => {
              window.sessionStorage.setItem('copied', text);
            },
          },
        });
        document.addEventListener('click', (e) => {
          const link = (e.target as Element).closest('a');
          if (link?.target === '_blank') {
            e.preventDefault();
            window.sessionStorage.setItem('opened', link.href);
          }
        });
      });
      const endpoint = '/api/usage/mcp-status';
      let latest: string | null = null;
      await api.override({
        [endpoint]: () => ({
          body: {
            last_success_at: latest,
            connected: latest !== null,
            month_calls: latest === null ? 0 : 1,
          },
        }),
      });
      await app.open('/');
      await screen.getByRole('link', 'New Ask CourtAI in Claude, ChatGPT or Gemini').tap();
      const phone = await browser.evaluate(() => window.innerWidth <= 760);
      const setup = screen.getByRole('region', 'Connect CourtAI');
      const chatgpt = client === 'ChatGPT';
      await expect(setup).toBeVisible();
      await app.screenshot('start-' + client);
      if (phone) {
        await setup.getByRole('tab', client).tap();
        await setup.getByRole('button', 'Copy setup link').tap();
        const origin = await browser.evaluate(() => location.origin);
        const href = origin + '/connect?app=' + client.toLowerCase() + '#guide-setup';
        expect(await browser.evaluate(() => sessionStorage.getItem('copied'))).toBe(href);
        const mail = await browser.evaluate(
          () => document.querySelector<HTMLAnchorElement>('.demo-handoff a')?.href ?? null,
        );
        expect(mail).toContain(encodeURIComponent(href));
        await app.open('/connect?app=' + client.toLowerCase() + '#guide-setup');
        await expect(setup.getByRole('tabpanel', client)).toBeVisible();
        await setup.getByRole('link', guide.launch).tap();
      } else {
        await expect(setup.getByRole('button', 'Copy setup link')).toBeHidden();
        await screen.getByRole('link', 'Connect to ' + client).tap();
      }
      expect(await browser.evaluate(() => sessionStorage.getItem('opened'))).toBe(guide.setupUrl);
      if (guide.connector)
        expect(await browser.evaluate(() => sessionStorage.getItem('copied'))).toBe(
          guide.connector,
        );
      // A visitor may finish before reading the remaining steps. Exercise both timings.
      if (!chatgpt) latest = new Date().toISOString().replace('Z', '+00:00');
      const panel = setup.getByRole('tabpanel', client);
      const next = panel.getByRole('button', 'Next step');
      await expect(panel.getByText('Step 1 of 4')).toBeVisible();
      await expect(panel.getByRole('listitem')).toHaveCount(1);
      await next.tap();
      await expect(panel.getByText('Step 2 of 4')).toBeVisible();
      await expect(panel.getByText(guide.details)).toBeVisible();
      await panel.getByRole('button', 'Back').tap();
      await expect(panel.getByText('Step 1 of 4')).toBeVisible();
      await next.tap();
      await next.tap();
      await expect(panel.getByText(guide.consent)).toBeVisible();
      await next.tap();
      await panel.getByRole('button', 'Copy question').tap();
      expect(await browser.evaluate(() => sessionStorage.getItem('copied'))).toBe(guide.question);
      expect(api.sent(endpoint)).toHaveLength(0);
      await panel.getByRole('button', 'Sign in to check activity').tap();
      if (chatgpt) await expect(panel.getByText(/No successful call recorded/)).toBeVisible();
      else {
        await expect(panel.getByText(/New CourtAI activity/)).toBeVisible();
        await panel.getByRole('button', 'Back').tap();
        await next.tap();
        await expect(panel.getByText(/New CourtAI activity/)).toBeVisible();
      }
      await panel.getByRole('link', guide.chat).tap();
      expect(await browser.evaluate(() => sessionStorage.getItem('opened'))).toBe(guide.chatUrl);
      if (chatgpt) latest = new Date().toISOString().replace('Z', '+00:00');
      await browser.evaluate(() => {
        window.dispatchEvent(new Event('focus'));
        return null;
      });
      await expect(panel.getByText(/New CourtAI activity/)).toBeVisible();
      // The check that confirms the first call also brings in the month's count.
      await expect(screen.getByText(/^1 call in [A-Z][a-z]+, across all/)).toBeVisible();
      // Production Google sign-in returns via a full page load. An earlier
      // result from this same attempt must still count after the redirect.
      await browser.reload();
      await expect(screen.getByRole('tabpanel', client).getByText('Step 4 of 4')).toBeVisible();
      await expect(
        screen.getByRole('tabpanel', client).getByText(/New CourtAI activity/),
      ).toBeVisible();
      expect(api.sent(endpoint, 'GET').length).toBeGreaterThanOrEqual(2);
      await app.screenshot('success-' + client);
    },
  );
}
