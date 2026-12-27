// Flow: Home. A signed-in reader sees today's games, the slate's best and
// toughest points Matchup, their Targets, and what each ladder rung returns,
// above and around the Query Prompt (crf04/statsplus#204). The games, Tonight
// and the ladder are public, so a signed-out visitor sees them too, with a
// sign-up card where Targets would be (crf04/statsplus#211).
import type { Browser } from '@e2e-dev/web';
import { expect } from 'e2e';
import { slateEdgesPayload, slateGame, slatePayload } from '../fixtures/courtai.js';
import { overflowsHorizontally, signedInTest, signedOutTest } from './support/courtai.ts';

// Whether a ticker cell's two team columns stop sitting side by side, or any
// part of a team column (its head or an injured row) sticks out past its cell.
const tickerColumnsBroken = (browser: Browser) =>
  browser.evaluate(() =>
    [...document.querySelectorAll('.home-tick')].some((cell) => {
      const cellBox = cell.getBoundingClientRect();
      const [away, home] = [...cell.querySelectorAll('.home-tick-team')].map((column) =>
        column.getBoundingClientRect(),
      );
      const parts = cell.querySelectorAll(
        '.home-tick-head > *, .home-tick-injured li > *, .home-tick-none',
      );
      return (
        away.right > home.left ||
        Math.abs(away.top - home.top) > 0.5 ||
        [...parts].some(
          (part) =>
            part.getBoundingClientRect().right > cellBox.right + 0.5 ||
            part.scrollWidth > part.clientWidth + 0.5,
        )
      );
    }),
  );

// The lowest WCAG contrast between a status marker (O, D, Q) and the
// background it sits on. Small text needs 4.5:1.
const lowestMarkerContrast = (browser: Browser) =>
  browser.evaluate(() => {
    // "rgb(224, 133, 133)", or "color(srgb 0.88 0.52 0.52)" from color-mix().
    const rgb = (value: string) => {
      const parts = value.match(/[\d.]+/g)!.map(Number);
      return value.startsWith('color(')
        ? [...parts.slice(0, 3).map((c) => c * 255), ...parts.slice(3)]
        : parts;
    };
    const luminance = ([r, g, b]: number[]) => {
      const [lr, lg, lb] = [r, g, b].map((c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
    };
    const backgroundOf = (element: Element | null): number[] => {
      for (let node = element; node; node = node.parentElement) {
        const paint = rgb(getComputedStyle(node).backgroundColor);
        if (paint.length < 4 || paint[3] > 0) return paint;
      }
      return [255, 255, 255];
    };
    const ratios = [...document.querySelectorAll('.home-tick-mark')].map((mark) => {
      const [a, b] = [rgb(getComputedStyle(mark).color), backgroundOf(mark)]
        .map(luminance)
        .sort((x, y) => y - x);
      return (a + 0.05) / (b + 0.05);
    });
    return ratios.length ? Math.min(...ratios) : null;
  });

signedInTest(
  'the home page previews today and answers the ladder',
  { tags: ['critical'] },
  async ({ app, screen, api, browser }) => {
    await app.open('/');

    // The ticker: one cell per game, AWAY @ HOME, each team heading its own
    // column with its posted-line count and its injured regulars
    // (crf04/statsplus#565).
    const ticker = screen.getByRole('navigation', "Today's games");
    const cell = ticker.getByRole('link', { name: 'LAL at BOS Matchup', exact: false });
    await expect(cell).toHaveAttribute('href', '/matchups/0022500584');
    await expect(cell).toHaveAttribute(
      'aria-label',
      /\. LAL 8 with lines, Dončić Out, Hachimura Doubtful, Smart Questionable\. BOS\.$/,
    );
    await expect(cell).toContainText(/O\s*Dončić/);
    await expect(cell).not.toContainText('%');
    expect(await tickerColumnsBroken(browser)).toBe(false);
    expect(await lowestMarkerContrast(browser)).toBeGreaterThanOrEqual(4.5);
    expect(api.sent('/api/games/slate/edges', 'GET')).toHaveLength(1);
    await expect(screen.getByRole('heading', 'Your Targets')).toBeVisible();
    // Each home read asks for the next game day itself and names no date.
    for (const path of [
      '/api/games/slate',
      '/api/games/slate/edges',
      '/api/user/targets/resolve',
    ]) {
      const [request] = api.sent(path, 'GET');
      expect([path, request.search.get('fallback'), request.search.has('date')]).toEqual([
        path,
        'next_game_day',
        false,
      ]);
    }
    await app.screenshot('home-top');

    // Tonight: Best with its reason; no unfavourable Matchup, so no Toughest.
    const best = screen.getByRole('article', 'Best: Austin Reaves');
    await expect(best).toContainText('+24.0%');
    await expect(best).toContainText('Transition 18% of plays · BOS allow the 4th most');
    await expect(screen.getByText('No standout matchup')).toBeVisible();
    await best.getByRole('button', 'Try it').tap();
    // The prompt's placeholder rotates, so it is found by role alone.
    await expect(screen.getByRole('textbox')).toHaveValue(
      'Austin Reaves this year against bottom 10 defenses',
    );
    await expect(browser).toHaveURL('/');

    // The ladder answers come from one anonymous ladder read.
    await expect(screen.getByRole('heading', 'Get more specific')).toBeVisible();
    const firstRung = screen.getByRole('button', { name: 'Start with a player', exact: false });
    await expect(firstRung).toContainText('PTS');
    await expect(firstRung).toContainText('2 games');
    expect(api.sent('/api/games/ladder', 'GET')).toHaveLength(1);
    expect(api.sent('/api/games/game_logs')).toHaveLength(0);

    await expect(screen.getByRole('heading', 'Your Targets')).toBeVisible();
    await app.screenshot('home-today');
  },
);

signedInTest(
  'long names and big counts fit inside the ticker cell, the teams side by side',
  async ({ app, screen, api, browser }) => {
    const injured = (name: string, status: string) => ({ player_id: null, name, status });
    const game = {
      ...slateGame,
      away_team: {
        ...slateGame.away_team,
        posted_player_count: 18,
        injured: [
          injured('Giannis Antetokounmpo', 'Out'),
          injured('Shai Gilgeous-Alexander', 'Doubtful'),
          injured('Nickeil Alexander-Walker', 'Questionable'),
          injured('Kentavious Caldwell-Pope', 'Out'),
          injured('Dorian Finney-Smith', 'Out'),
          injured('Luka Dončić', 'Out'),
        ],
      },
      home_team: {
        ...slateGame.home_team,
        posted_player_count: 0,
        injured: [],
      },
    };
    await api.override({
      '/api/games/slate': { body: slatePayload('2026-01-15', [game]) },
      // Tonight's read failing leaves the ticker, which reads the Slate alone.
      '/api/games/slate/edges': { status: 500, body: {} },
    });
    await app.open('/');

    const cell = screen
      .getByRole('navigation', "Today's games")
      .getByRole('link', { name: 'LAL at BOS Matchup', exact: false });
    await expect(cell).toHaveAttribute('aria-label', /, Alexander-Walker Questionable, /);
    await expect(cell).toContainText('No one out');
    expect(await tickerColumnsBroken(browser)).toBe(false);
    expect(await overflowsHorizontally(browser)).toBe(false);
    await app.screenshot('home-ticker-long-names');

    // Past four players the rest wait behind the button, which stays on the page.
    await expect(cell).not.toContainText('Finney-Smith');
    await screen.getByRole('button', 'All injured players, LAL at BOS').click();
    await expect(cell).toContainText('Finney-Smith');
    await expect(cell).toContainText('Dončić');
    expect(await tickerColumnsBroken(browser)).toBe(false);
    await app.screenshot('home-ticker-expanded');
  },
);

signedInTest('no games today leaves the Query Prompt on its own', async ({ app, screen, api }) => {
  await api.override({
    '/api/games/slate': { body: slatePayload('2026-10-15', []) },
    '/api/games/slate/edges': {
      body: { slate_date: '2026-10-15', games: [], spotlight: { best: null, toughest: null } },
    },
  });
  await app.open('/');

  await expect(screen.getByRole('heading', 'Get more specific')).toBeVisible();
  await expect(screen.getByRole('navigation', "Today's games")).toHaveCount(0);
  await expect(screen.getByRole('heading', 'Tonight')).toHaveCount(0);
});

signedOutTest(
  'signed out sees the same public sections and a sign-up card for Targets',
  { tags: ['critical'] },
  async ({ app, screen, api }) => {
    await app.open('/');

    await expect(screen.getByRole('heading', 'Ask the box score')).toBeVisible();
    const ticker = screen.getByRole('navigation', "Today's games");
    await expect(
      ticker.getByRole('link', { name: 'LAL at BOS Matchup', exact: false }),
    ).toBeVisible();
    const firstRung = screen.getByRole('button', { name: 'Start with a player', exact: false });
    await expect(firstRung).toContainText('2 games');
    await expect(screen.getByRole('article', 'Best: Austin Reaves')).toContainText('+24.0%');
    const targets = screen.getByRole('region', 'Your Targets');
    await expect(targets.getByRole('button', 'Sign up free')).toBeVisible();
    await expect(screen.getByText('Free account. Sign up with Google to run it.')).toBeVisible();
    expect(api.sent('/api/user/targets/resolve')).toHaveLength(0);
    expect(api.sent('/api/games/game_logs')).toHaveLength(0);
    // Every read behind these sections is sent with no credentials.
    expect(api.requests.filter((r) => r.authorization !== undefined)).toEqual([]);
    await app.screenshot('home-signed-out');
  },
);

signedInTest(
  'no game day ahead shows the last game day, labelled',
  async ({ app, screen, api }) => {
    // One fallback read answers each of the three: the Slate says so, and
    // Edges and Targets name the same day.
    await api.override({
      '/api/games/slate': (request) => {
        expect(new URL(request.url()).searchParams.get('fallback')).toBe('next_game_day');
        expect(new URL(request.url()).searchParams.has('date')).toBe(false);
        return {
          body: slatePayload('2026-01-15', [slateGame], {
            previousGameDate: '2026-01-14',
            fallback: 'previous_game_day',
          }),
        };
      },
      '/api/games/slate/edges': { body: slateEdgesPayload('2026-01-15', [slateGame]) },
    });
    await app.open('/');

    await expect(screen.getByRole('heading', 'Last game day')).toBeVisible();
    await expect(
      screen.getByRole('link', { name: 'Last game day · ', exact: false }).first(),
    ).toHaveAttribute('href', '/matchups?date=2026-01-15');
    await expect(screen.getByRole('article', 'Best: Austin Reaves')).toBeVisible();
  },
);

signedInTest(
  'no games today previews the next game day, labelled, linking to its date',
  async ({ app, screen, api, browser }) => {
    // A saved Target aimed at BOS fires on the fixture's 2026-01-15 game.
    await app.open('/targets');
    await screen.getByRole('button', '+ New Target').tap();
    await screen.getByRole('combobox', 'Opponent').selectOption({ value: 'BOS' });
    await screen.getByLabel('Qualifier 1 diet base').selectOption({ value: 'assist_locations' });
    await screen.getByLabel('Qualifier 1 slice').selectOption({ value: 'AtRimAssists' });
    await screen.getByLabel('Qualifier 1 threshold percent').fill('30');
    await screen.getByRole('button', 'Save Target').tap();
    await expect(screen.getByRole('heading', 'BOS vs At-rim assists ≥ 30%')).toBeVisible();
    // The backend resolves Targets for the day the Slate fell forward to; the
    // fixture answers for 2026-01-15, so its answer is relabelled to that day.
    const resolution = await browser.evaluate(async () => {
      const response = await fetch('/api/user/targets/resolve?date=2026-01-15', {
        headers: { Authorization: 'Bearer courtai-e2e-token' },
      });
      return response.json();
    });
    await api.override({
      '/api/games/slate': (request) => {
        expect(new URL(request.url()).searchParams.get('fallback')).toBe('next_game_day');
        expect(new URL(request.url()).searchParams.has('date')).toBe(false);
        return {
          body: slatePayload('2026-10-20', [slateGame], {
            previousGameDate: '2026-04-12',
            fallback: 'next_game_day',
          }),
        };
      },
      '/api/games/slate/edges': { body: slateEdgesPayload('2026-10-20', [slateGame]) },
    });
    // Registered after the override, which installs the contract again.
    await browser.route('**/api/user/targets/resolve**', async (route) => {
      expect(new URL(route.request.url).searchParams.get('fallback')).toBe('next_game_day');
      await route.fulfill({ json: { ...resolution, slate_date: '2026-10-20' } });
    });
    await screen.getByRole('link', 'Search').tap();

    await expect(screen.getByRole('heading', 'Next game day')).toBeVisible();
    await expect(screen.getByText('Last game day')).toHaveCount(0);
    await expect(screen.getByText('Tonight')).toHaveCount(0);
    const label = screen.getByRole('link', { name: 'Next game day · ', exact: false }).first();
    await expect(label).toContainText(/tue, oct 20/i);
    await expect(label).toHaveAttribute('href', '/matchups?date=2026-10-20');
    await expect(screen.getByRole('article', 'Best: Austin Reaves')).toBeVisible();
    // Targets are resolved for the same day, so the firing one shows.
    const targets = screen.getByRole('region', 'Your Targets');
    await expect(targets).toContainText('BOS');
    await expect(targets).toContainText('At-rim assists');
    await expect(targets).not.toContainText('None of your Targets fire today');
  },
);

signedInTest(
  'Tonight notes once which inputs its scores take from an earlier season',
  async ({ app, screen, api, browser }) => {
    const rule = 'every team has played 10 games';
    await api.override({
      '/api/games/slate': {
        body: slatePayload('2026-01-15', [slateGame], {
          trailing: [
            { family: 'team_defense', serving_season: '2025-26', rule },
            { family: 'player_diets', serving_season: '2025-26', rule },
          ],
        }),
      },
      '/api/games/slate/edges': { body: slateEdgesPayload('2026-01-15', [slateGame]) },
    });
    await app.open('/');

    const note = screen
      .getByRole('region', 'Tonight')
      .getByText('Scores use 2025-26 team defense and Diets until every team has played 10 games.');
    await note.scrollIntoView();
    await expect(note).toBeVisible();
    expect(await overflowsHorizontally(browser)).toBe(false);
    await app.screenshot('home-trailing-note');
  },
);
