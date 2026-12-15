// Ported from e2e/specs/connect.spec.js, retired 2026-10-16 (see MIGRATION.md).
// Titles are the source titles, in source order.
import { expect } from 'e2e';
import { signedInTest, signedOutTest } from './support/courtai.ts';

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

signedOutTest(
  'the connector card renders the captured Matchup and sizes its frame',
  async ({ app, browser }) => {
    // e2e clips an iframe's bounding boxes to the frame, so the card's own height
    // is reported from inside it: the sandboxed card (no allow-same-origin) posts
    // its unclipped document height to the page, which stores it for the test.
    await browser.addInitScript(() => {
      if (window.parent === window) {
        window.addEventListener('message', (event) => {
          const height = event.data?.e2eCardHeight;
          if (typeof height === 'number') {
            window.sessionStorage.setItem('connect:card-height', String(height));
          }
        });
        return;
      }
      const report = () => {
        const root = document.documentElement;
        if (root) {
          window.parent.postMessage(
            { e2eCardHeight: Math.ceil(root.getBoundingClientRect().height) },
            '*',
          );
        }
      };
      const loop = () => {
        report();
        window.setTimeout(loop, 50);
      };
      loop();
    });
    await app.open('/connect');

    const frame = browser.frameLocator('iframe[title^="CourtAI Matchup card"]');
    await expect(frame.getByText('Cade Cunningham').first()).toBeVisible();
    await expect(frame.getByText(/Unscheduled Matchup/).first()).toBeVisible();
    await expect(frame.getByText(/State this once/)).toHaveCount(0);

    // The phone replay puts the card below the fold. Chromium can defer
    // ResizeObserver inside offscreen sandboxed frames until they scroll into view.
    await browser.evaluate(() => {
      document.querySelector('iframe[title^="CourtAI Matchup card"]')?.scrollIntoView();
      return null;
    });
    // The frame follows the card's own size report; a frame stuck at the
    // initial 560px would clip it or leave a gap.
    await expect
      .poll(() =>
        browser.evaluate(() => {
          const outer = document
            .querySelector('iframe[title^="CourtAI Matchup card"]')
            ?.getBoundingClientRect().height;
          const inner = Number(window.sessionStorage.getItem('connect:card-height'));
          return outer !== undefined && inner > 0 && Math.abs(outer - inner) <= 2 && inner !== 560;
        }),
      )
      .toBe(true);

    // The source ran at 1280px only. The card puts the court beside the Bases above
    // 520px of frame width (public/mcp-cards/matchup.html) and stacks them below it.
    // The layout comes from the target's viewport, not the measured frame, so a frame
    // squeezed on desktop fails. Desktop is 1440px wide and phone 390px.
    const wide = await browser.evaluate(() => window.innerWidth >= 768);
    const court = await frame.locator('.court >> nth=0').boundingBox();
    const bases = await frame.getByText('Play types · PTS', { exact: false }).first().boundingBox();
    expect(court).not.toBeNull();
    expect(bases).not.toBeNull();
    if (wide) {
      expect(bases!.x).toBeGreaterThan(court!.x + court!.width - 1);
    } else {
      expect(bases!.y).toBeGreaterThan(court!.y + court!.height - 1);
    }
  },
);

signedOutTest(
  'the guide links its six lessons, folds its replays and opens all 25 capabilities',
  async ({ app, screen, browser }) => {
    await app.open('/connect');

    const contents = screen.getByRole('navigation', 'In this guide');
    const lessons = [
      ['Connect CourtAI', '#guide-setup'],
      ['Ask one question', '#guide-ask'],
      ['Watch the tutorials', '#guide-tutorials'],
      ['Hand it an outcome', '#guide-outcome'],
      ['Let it run the research', '#guide-research'],
      ['Everything it can do', '#guide-tools'],
    ];
    await expect(contents.getByRole('link')).toHaveCount(lessons.length);
    await expect(screen.getByRole('heading', { level: 2 })).toHaveCount(lessons.length);
    for (const [index, [title, href]] of lessons.entries()) {
      await expect(contents.getByRole('link').nth(index)).toHaveAccessibleName(title);
      await expect(contents.getByRole('link').nth(index)).toHaveAttribute('href', href);
      await expect(screen.getByRole('heading', { level: 2 }).nth(index)).toHaveAccessibleName(
        title,
      );
    }

    const tutorials = screen.getByRole('region', 'Watch the tutorials');
    await expect(tutorials.getByRole('button', 'Play: Who cooks the Kings?')).toBeVisible();
    await expect(tutorials.getByRole('link', 'Watch on X')).toHaveAttribute(
      'href',
      'https://x.com/CourtAI_App/status/2113463424667496619',
    );

    const outcome = screen.getByRole('region', 'Hand it an outcome');
    await expect(outcome.getByRole('tab', 'Scan the injury report')).toBeHidden();
    await outcome.getByText('Step through four runs').tap();
    await expect(outcome.getByRole('tab', 'Scan the injury report')).toBeVisible();

    await contents.getByRole('link', 'Everything it can do').tap();
    await expect(browser).toHaveURL(/#guide-tools$/);
    const tools = screen.getByRole('region', 'Everything it can do');
    await expect(tools.getByRole('heading', { level: 4 })).toHaveCount(8);
    await tools.getByRole('button', 'Show all 25 (17 more)').tap();
    await expect(tools.getByRole('heading', { level: 4 })).toHaveCount(25);
    await expect(tools.getByRole('button', 'Show all 25 (17 more)')).toHaveCount(0);
  },
);

signedOutTest('the home page points to the Connect page', async ({ app, screen, browser }) => {
  await app.open('/');

  await screen.getByRole('link', 'New Ask CourtAI in Claude, ChatGPT or Gemini').tap();
  await expect(browser).toHaveURL(/\/connect$/);
  await expect(
    screen.getByRole('heading', 'Ask CourtAI from your chat', { level: 1 }),
  ).toBeVisible();
});

signedOutTest(
  'the home page plays the newest tutorial and links the rest on Connect',
  async ({ app, screen, browser }) => {
    await app.open('/');

    const strip = screen.getByRole('region', 'Who cooks the Kings?');
    await expect(strip.getByText('New tutorial · Part 1')).toBeVisible();
    // Desktop: the 260 px thumbnail sits left of the text. Phone (<=760 px): stacked, full width.
    const layout = await browser.evaluate(() => {
      const box = (selector: string) => {
        const rect = document.querySelector(selector)!.getBoundingClientRect();
        return { left: rect.left, top: rect.top, width: rect.width, bottom: rect.bottom };
      };
      return {
        phone: window.innerWidth <= 760,
        strip: box('.home-tutorial'),
        thumb: box('.home-tutorial-thumb'),
        text: box('.home-tutorial-text'),
      };
    });
    if (layout.phone) {
      expect(layout.text.top).toBeGreaterThanOrEqual(layout.thumb.bottom);
      expect(layout.thumb.width).toBeGreaterThan(layout.strip.width * 0.8);
    } else {
      expect(Math.round(layout.thumb.width)).toBe(260);
      expect(layout.text.left).toBeGreaterThanOrEqual(layout.thumb.left + layout.thumb.width);
    }

    await strip.getByRole('button', 'Play: Who cooks the Kings?').tap();
    await expect(screen.getByRole('dialog', 'Who cooks the Kings?')).toBeVisible();
    await screen.getByRole('button', 'Close').tap();
    await expect(screen.getByRole('dialog', 'Who cooks the Kings?')).toBeHidden();

    await strip.getByRole('button', 'Watch · 1:16').tap();
    await expect(screen.getByRole('dialog', 'Who cooks the Kings?')).toBeVisible();
    await screen.getByRole('button', 'Close').tap();
    await expect(screen.getByRole('dialog', 'Who cooks the Kings?')).toBeHidden();

    await strip.getByRole('link', 'All tutorials').tap();
    await expect(browser).toHaveURL(/\/connect#guide-tutorials$/);
    await expect(screen.getByRole('region', 'Watch the tutorials')).toBeVisible();
    // Scrolled to the top of the window below the sticky header, and still there
    // once the card above has settled its height.
    await browser.evaluate(
      () => new Promise<null>((resolve) => setTimeout(() => resolve(null), 2000)),
    );
    const top = await browser.evaluate(
      () => document.getElementById('guide-tutorials')?.getBoundingClientRect().top ?? null,
    );
    expect(top).toBeGreaterThanOrEqual(0);
    expect(top).toBeLessThan(200);
  },
);

// Grows the page above the lesson, as the Matchup card does when it settles, then reports
// where the lesson sits once the observer has had time to react.
const growAboveLesson = (id: string) =>
  `(() => {
    // Browser scroll anchoring would hide the shift this simulates.
    document.documentElement.style.overflowAnchor = 'none';
    const lesson = document.getElementById(${JSON.stringify(id)});
    const spacer = document.createElement('div');
    spacer.style.height = '600px';
    document.body.prepend(spacer);
    return new Promise((resolve) =>
      setTimeout(() => resolve(lesson.getBoundingClientRect().top), 500),
    );
  })()`;

signedOutTest(
  'a fresh load of a lesson link holds the lesson until the visitor presses a key',
  async ({ app, screen, browser }) => {
    await app.open('/connect#guide-tools');
    await expect(screen.getByRole('region', 'Everything it can do')).toBeVisible();
    await browser.evaluate(
      () => new Promise<null>((resolve) => setTimeout(() => resolve(null), 1000)),
    );
    // Layout settling before any input: the lesson is kept at the top.
    const held = (await browser.evaluate(growAboveLesson('guide-tools'))) as number;
    expect(held).toBeGreaterThanOrEqual(0);
    expect(held).toBeLessThan(200);
    // After a key press the page no longer re-aligns.
    await browser.keyboard.press('Shift');
    const free = (await browser.evaluate(growAboveLesson('guide-tools'))) as number;
    expect(free).toBeGreaterThanOrEqual(600);
  },
);

signedOutTest(
  'a lesson link stops re-aligning after five seconds without input',
  async ({ app, screen, browser }) => {
    await app.open('/connect#guide-tools');
    await expect(screen.getByRole('region', 'Everything it can do')).toBeVisible();
    await browser.evaluate(
      () => new Promise<null>((resolve) => setTimeout(() => resolve(null), 5500)),
    );
    const free = (await browser.evaluate(growAboveLesson('guide-tools'))) as number;
    expect(free).toBeGreaterThanOrEqual(600);
  },
);

signedOutTest(
  'try recorded research before loading the public slate',
  async ({ app, screen, api, browser }) => {
    // Returning to setup from the demo must scroll even when the hash stays the same.
    await app.open('/connect#guide-setup');
    const demo = screen.getByRole('region', 'Try CourtAI');
    await demo.getByRole('button', 'Without Cade').tap();
    await demo.getByRole('button', 'How did Detroit use him against Golden State?').tap();
    await expect(demo.getByText(/38\.4 minutes, including the entire third quarter/)).toBeVisible();
    expect(api.requests).toEqual([]);
    await demo.getByRole('button', 'Explore today’s slate').tap();
    await expect(demo.getByRole('link', 'Explore this slate')).toBeVisible();
    expect(api.requests.map((r) => [r.method, r.path, r.search.get('fallback')])).toEqual([
      ['GET', '/api/games/slate/edges', 'next_game_day'],
    ]);
    await demo.getByRole('link', 'Ask your own question in Claude, ChatGPT or Gemini →').tap();
    await screen.getByRole('tab', 'ChatGPT').tap();
    await expect(screen.getByRole('tabpanel', 'ChatGPT')).toBeVisible();
    await expect
      .poll(() =>
        browser.evaluate(() => {
          const top = document.getElementById('guide-setup')?.getBoundingClientRect().top;
          return top !== undefined && top >= 0 && top < 200;
        }),
      )
      .toBe(true);
    await screen.getByRole('button', 'Next step').tap();
    await expect(screen.getByText(/Name it CourtAI/)).toBeVisible();
  },
);

signedInTest('check recorded connector activity on demand', async ({ app, screen }) => {
  await app.open('/connect?app=chatgpt#guide-setup');
  for (let i = 0; i < 3; i++) await screen.getByRole('button', 'Next step').tap();
  await expect(screen.getByText(/Last successful call .*Oct 14, 2026/)).toBeVisible();
  await screen.getByRole('button', 'Check activity').tap();
  await expect(screen.getByRole('button', 'Check activity')).toBeVisible();
  await expect(screen.getByText(/New CourtAI activity/)).toHaveCount(0);
});

signedOutTest(
  'recorded follow-ups draw the original interactive cards without calling the API',
  async ({ app, screen, browser, api }) => {
    await app.open('/connect');
    const demo = screen.getByRole('region', 'Try CourtAI');
    const select = (name: string) => demo.getByRole('button', name).tap();
    const card = browser.frameLocator('#try figure iframe');
    await select('Who was available?');
    await expect(card.getByText(/Isaac Jones/).first()).toBeVisible();
    await select('Did it hold up in past games?');
    await expect(card.getByText('Cade Cunningham').first()).toBeVisible();
    await expect(card.locator('svg rect.hit')).toHaveCount(21);

    await select('Without Cade');
    await expect(card.getByText('Daniss Jenkins').first()).toBeVisible();
    await expect(card.locator('svg rect.hit')).toHaveCount(18);
    await select('How did Detroit use him against Golden State?');
    const layout = await browser.evaluate(() =>
      window.innerWidth <= 520 ? '.only-phone' : '.only-desk',
    );
    await expect(card.locator(layout + ' [title="Daniss Jenkins"]')).toBeVisible();
    await expect(card.getByText('GSW @ DET').first()).toBeVisible();
    await select('Did his usage rise?');
    await card.getByRole('button', 'Per 36').tap();
    await expect(card.locator('button.sel[data-by="rate"]')).toBeVisible();
    await select('How did he compare with his season?');
    await expect(card.locator('svg[aria-label^="AST by game"]')).toBeVisible();

    await select('Miami at Washington');
    await expect(card.getByText("Kel'el Ware").first()).toBeVisible();
    await select('How did similar players do?');
    await expect(card.locator('.waffle li')).toHaveCount(201);
    await card.locator('[data-grade$="|PTS/36"]').tap();
    await expect(card.locator('[data-grade$="|PTS/36"]')).toHaveAttribute('aria-pressed', 'true');
    await select('Who fits that profile?');
    await expect(card.getByText("Kel'el Ware").first()).toBeVisible();
    await expect(card.getByText('15 games').first()).toBeVisible();
    await select('What do his game logs show?');
    await expect(card.locator('svg rect.hit')).toHaveCount(26);
    await select('Expand card');
    const dialog = screen.getByRole('dialog', /Kel.el Ware/);
    await expect(dialog).toBeVisible();
    await expect(browser.frameLocator('dialog[open] iframe').locator('svg rect.hit')).toHaveCount(
      26,
    );
    await dialog.getByRole('button', 'Close card').tap();
    await expect(dialog).toHaveCount(0);
    await select('Cade vs Charlotte');
    await expect(card.getByText('Cade Cunningham').first()).toBeVisible();
    expect(api.requests).toEqual([]);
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
      await api.override({ [endpoint]: () => ({ body: { last_success_at: latest } }) });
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
