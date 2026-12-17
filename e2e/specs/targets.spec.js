import {
  backtestSummary,
  expect,
  installApiContract,
  RATE_LIMITED,
  test,
} from '../fixtures/courtai';
import { setTargetThreshold } from '../fixtures/targetControls';

const card = (page, title) => page.getByRole('article', { name: title });

// A backend serving 2026-27 before its cutover offers it (crf04/statsplus#330).
const offerUnpublishedSeason = (page) =>
  page.route('**/api/games/seasons', (route) =>
    route.fulfill({
      json: {
        seasons: ['2025-26'],
        default_season: '2025-26',
        choices: [
          {
            season: '2026-27',
            mode: 'unpublished',
            families: { game_logs: { served_season: '2026-27', state: 'serving' } },
            team_games: { min: 2, max: 4 },
          },
          {
            season: '2025-26',
            mode: 'published',
            families: { game_logs: { served_season: '2025-26', state: 'serving' } },
          },
        ],
      },
    }),
  );
const composeTarget = async (page, { opponent, base = 'shot_zones', slice, percent, note }) => {
  if (!(await page.getByRole('combobox', { name: 'Opponent', exact: true }).isVisible()))
    await page.getByRole('button', { name: '+ New Target' }).click();
  await page.getByRole('combobox', { name: 'Opponent', exact: true }).selectOption(opponent);
  await page.getByLabel('Qualifier 1 diet base').selectOption(base);
  await page.getByLabel('Qualifier 1 slice').selectOption(slice);
  await setTargetThreshold(page, percent);
  if (note) await page.getByLabel('Why · optional').fill(note);
};
const saveTarget = async (page) => {
  await page.getByRole('button', { name: 'Save Target' }).click();
  await expect(page).toHaveURL(/\/targets\/\d+$/);
  await page.getByRole('link', { name: '← All Targets' }).click();
};
const openTarget = async (page, title) =>
  card(page, title).getByRole('link', { name: /Edit/ }).click();
// A range input refuses fill(), so the floor is set the way a drag would leave it.
const setFloor = async (page, minutes) => {
  await page.getByRole('slider', { name: 'Player game minutes' }).evaluate((input, value) => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, String(value));
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, minutes);
};

const summaryItem = (scope, label) =>
  scope.getByRole('list', { name: 'Backtest summary' }).getByRole('listitem', { name: label });

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test(`sample targets become a personal target only after saving at ${viewport.width}px`, async ({
    authenticatedPage: page,
  }) => {
    await page.setViewportSize(viewport);
    await installApiContract(page);
    const writes = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname === '/api/user/targets' && request.method() === 'POST')
        writes.push(request);
    });
    await page.goto('/targets');
    const samples = page.getByRole('region', { name: 'Sample Targets' });
    await expect(samples.getByRole('article')).toHaveCount(2);
    await expect(samples.getByText('Sample', { exact: true })).toHaveCount(2);
    await expect(samples.getByRole('list', { name: 'Backtest summary' })).toHaveCount(2);
    await expect(page.getByText('No Targets active today')).toBeVisible();
    expect(writes).toHaveLength(0);
    await samples.getByRole('button', { name: 'Add to my targets' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'New Target' });
    await expect(dialog.getByRole('combobox', { name: 'Opponent', exact: true })).toHaveValue(
      'ORL',
    );
    await expect(dialog.getByLabel('Qualifier 1 threshold percent')).toHaveValue('25');
    await dialog.getByLabel('Qualifier 1 threshold percent').press('ArrowRight');
    await expect(dialog.getByLabel('Qualifier 1 threshold percent')).toHaveValue('26');
    expect(writes).toHaveLength(0);
    await dialog.getByRole('button', { name: 'Save Target' }).click();
    await expect(page).toHaveURL(/\/targets\/\d+$/);
    expect(writes).toHaveLength(1);
    await page.getByRole('link', { name: '← All Targets' }).click();
    await expect(card(page, 'ORL vs P&R ball handler ≥ 26%')).toBeVisible();
    await expect(samples).toHaveCount(0);
    await page.reload();
    await expect(card(page, 'ORL vs P&R ball handler ≥ 26%')).toBeVisible();
    await expect(samples).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  });
}

test('@critical authenticated user creates, opens, edits, and deletes a Target', async ({
  authenticatedPage: page,
}) => {
  await installApiContract(page);
  await page.goto('/targets');
  await expect(page.getByRole('heading', { name: 'No Targets yet.' })).toBeVisible();
  await expect(page.getByRole('slider', { name: /threshold percent/ })).toHaveCount(0);
  await page.getByRole('button', { name: '+ New Target' }).click();
  await expect(page.getByRole('button', { name: 'Save Target' })).toBeDisabled();
  await composeTarget(page, {
    opponent: 'OKC',
    slice: 'Corner 3',
    percent: '40',
    note: 'Leaves the corner late.',
  });
  await expect(page.getByText('league 10%')).toBeVisible();
  const track = await page.getByRole('slider', { name: /threshold percent/ }).boundingBox();
  const value = await page.getByText('40%', { exact: true }).boundingBox();
  expect(track.height).toBeLessThanOrEqual(8);
  expect(value.y + value.height).toBeLessThan(track.y);
  // The rail is what places the threshold against the league mark, so it has to
  // stay painted rather than take the card colour from the shared control skin.
  await expect(page.getByRole('slider', { name: 'Qualifier 1 threshold percent' })).toHaveCSS(
    'background-image',
    /linear-gradient/,
  );
  await saveTarget(page);
  await expect(card(page, 'OKC vs Corner 3 ≥ 40%')).toContainText('Leaves the corner late.');
  await expect(page.getByText('No Targets active today')).toBeVisible();
  await composeTarget(page, { opponent: 'OKC', slice: 'Corner 3', percent: '40' });
  await page.getByRole('button', { name: 'Save Target' }).click();
  await expect(page.getByRole('alert')).toContainText('You already have that Target for OKC.');
  await composeTarget(page, { opponent: 'MIA', slice: 'Restricted Area', percent: '22' });
  await saveTarget(page);
  await expect(page.getByRole('article')).toHaveCount(2);
  await openTarget(page, 'OKC vs Corner 3 ≥ 40%');
  await expect(page.getByRole('button', { name: 'Save changes' })).toHaveCount(0);
  await page.getByRole('slider', { name: /threshold percent/ }).press('ArrowRight');
  await expect(page.getByRole('slider', { name: /threshold percent/ })).toHaveValue('41');
  await page.getByRole('button', { name: 'Revert' }).click();
  await expect(page.getByRole('slider', { name: /threshold percent/ })).toHaveValue('40');
  await page.getByRole('button', { name: 'At or above; switch to at or below' }).click();
  await setTargetThreshold(page, 18);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('heading', { name: 'OKC vs Corner 3 ≤ 18%' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save changes' })).toHaveCount(0);
  await page.getByRole('link', { name: '← All Targets' }).click();
  await openTarget(page, 'OKC vs Corner 3 ≤ 18%');
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Keep it' }).click();
  await expect(page.getByRole('slider', { name: /threshold percent/ })).toBeVisible();
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Yes, delete' }).click();
  await expect(page).toHaveURL('/targets');
  await expect(card(page, 'MIA vs Restricted area ≥ 22%')).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(1);
});

test('list and workbench fit a phone width', async ({ authenticatedPage: page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installApiContract(page);
  await page.goto('/targets');
  await composeTarget(page, {
    opponent: 'ATL',
    base: 'assist_locations',
    slice: 'AtRimAssists',
    percent: 30,
  });
  await expect(
    summaryItem(page.getByRole('region', { name: /Lab · Backtest/ }), 'Player-games'),
  ).toHaveText(/^4 player-games$/);
  await saveTarget(page);
  await expect(card(page, 'ATL vs At-rim assists ≥ 30%')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await openTarget(page, 'ATL vs At-rim assists ≥ 30%');
  await expect(page.getByRole('region', { name: 'Backtest games' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

const backtestPath = (request) => {
  const { pathname } = new URL(request.url());
  return /^\/api\/user\/targets\/(\d+\/backtest|backtests)$/.test(pathname) ? pathname : null;
};
const saveTwoTargets = async (page) => {
  await composeTarget(page, {
    opponent: 'ATL',
    base: 'assist_locations',
    slice: 'AtRimAssists',
    percent: 30,
  });
  await saveTarget(page);
  await composeTarget(page, { opponent: 'OKC', slice: 'Corner 3', percent: '40' });
  await saveTarget(page);
};
const expectCardBacktests = async (page) => {
  for (const title of ['ATL vs At-rim assists ≥ 30%', 'OKC vs Corner 3 ≥ 40%'])
    await expect(card(page, title).getByRole('list', { name: 'Backtest summary' })).toBeVisible();
};

test('@critical the Targets list reads uncached Backtests singly, then warm ones in one request', async ({
  authenticatedPage: page,
}) => {
  await installApiContract(page);
  const reads = [];
  page.on('request', (request) => {
    const path = backtestPath(request);
    if (path) reads.push(`${request.method()} ${path.replace(/\d+/, ':id')}`);
  });
  await page.goto('/targets');
  await saveTwoTargets(page);
  await expectCardBacktests(page);
  // Each visit asks the batch first; only the Target not yet cached is scanned.
  expect(reads).toEqual([
    'GET /api/user/targets/backtests',
    'GET /api/user/targets/:id/backtest',
    'GET /api/user/targets/backtests',
    'GET /api/user/targets/:id/backtest',
  ]);
  reads.length = 0;
  await page.reload();
  await expectCardBacktests(page);
  expect(reads).toEqual(['GET /api/user/targets/backtests']);
});

test('the Targets list falls back to one read per Target without the batch route', async ({
  authenticatedPage: page,
}) => {
  await installApiContract(page);
  // The batch names its season, so the route matches any query.
  await page.route(/\/api\/user\/targets\/backtests(\?.*)?$/, (route) =>
    route.fulfill({
      status: 404,
      json: { error: { code: 'resource_not_found', message: 'Not found.' } },
    }),
  );
  await page.goto('/targets');
  await saveTwoTargets(page);
  // Count only the reload's reads, not the one the save left in flight.
  await expectCardBacktests(page);
  const reads = [];
  page.on('request', (request) => {
    const path = backtestPath(request);
    if (path) reads.push(path.replace(/\d+/, ':id'));
  });
  await page.reload();
  await expectCardBacktests(page);
  expect(reads).toEqual([
    '/api/user/targets/backtests',
    '/api/user/targets/:id/backtest',
    '/api/user/targets/:id/backtest',
  ]);
});

test('signed-out Targets keep explicit states', async ({ page }) => {
  await installApiContract(page);
  await page.goto('/targets');
  await expect(page.getByRole('heading', { name: 'Sign in to view your Targets' })).toBeVisible();
  await page.goto('/targets/7');
  await expect(page.getByRole('heading', { name: 'Sign in to view your Targets' })).toBeVisible();
  await expect(page).toHaveURL('/targets/7');
  await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible();
});
test('missing Targets keep an explicit state', async ({ authenticatedPage: page }) => {
  await installApiContract(page);
  await page.goto('/targets/404');
  await expect(page.getByRole('heading', { name: 'That Target is gone.' })).toBeVisible();
  await page.getByRole('link', { name: '← All Targets' }).click();
  await expect(page).toHaveURL('/targets');
});

test('@critical saved Targets show fits on the list and under the Slate game', async ({
  authenticatedPage: page,
}) => {
  await installApiContract(page);
  await page.goto('/targets');
  await composeTarget(page, {
    opponent: 'BOS',
    base: 'assist_locations',
    slice: 'AtRimAssists',
    percent: 30,
  });
  await saveTarget(page);
  await composeTarget(page, { opponent: 'BOS', slice: 'Mid-Range', percent: 30 });
  await saveTarget(page);
  await composeTarget(page, { opponent: 'OKC', slice: 'Corner 3', percent: 40 });
  await saveTarget(page);
  await expect(page.getByText('2 Targets active today')).toBeVisible();
  const bos = card(page, 'BOS vs At-rim assists ≥ 30%');
  await expect(bos.getByText(/LeBron James/)).toBeVisible();
  await expect(bos.getByRole('link', { name: /LAL @ BOS/ })).toHaveAttribute(
    'href',
    '/matchups/0022500584',
  );
  await expect(card(page, 'OKC vs Corner 3 ≥ 40%')).toContainText('no game today');
  await page.goto('/matchups?date=2026-01-15');
  await expect(page.getByRole('link', { name: '2 Targets' })).toBeVisible();
  // The chosen game's Targets fold to one line until opened.
  await page.getByRole('button', { name: /^\d Targets? · \d players? fits?$/ }).click();
  const row = page.getByRole('region', { name: /Lakers.*Celtics/ });
  const fits = row.getByRole('article').filter({ hasText: 'At-rim assists' });
  // Graded by AST, which nobody posts for him: his last five read with no line.
  const lebron = fits.getByRole('row', { name: /LeBron James/ });
  await expect(lebron.getByRole('group', { name: 'Last 5 AST, newest first' })).toHaveText(
    '861079',
  );
  await expect(lebron).toContainText('no line');
  await expect(lebron).not.toContainText('31%');
  await expect(fits.getByRole('row', { name: /Austin Reaves/ })).toContainText('thin');
  await expect(row.getByText('No LAL player meets every Qualifier today.')).toBeVisible();
});

test('completed-game Targets use canonical game-log participants on the Slate', async ({
  authenticatedPage: page,
}) => {
  await installApiContract(page);
  await page.goto('/targets');
  await composeTarget(page, { opponent: 'MIL', slice: 'Restricted Area', percent: 25 });
  await saveTarget(page);
  await page.goto('/matchups?date=2026-03-29');
  await page.getByRole('button', { name: /^\d Targets? · \d players? fits?$/ }).click();
  const row = page.getByRole('region', { name: /Clippers.*Bucks/ });
  await expect(row.getByRole('row', { name: /Kawhi Leonard/ })).toBeVisible();
  await expect(row.getByText('from game logs')).toBeVisible();
});

test('Target defaults follow each Qualifier base and keep their declared order', async ({
  authenticatedPage: page,
}) => {
  await installApiContract(page);
  const cases = [
    {
      base: 'play_types',
      slice: 'Transition',
      expected: ['PTS', 'FGA', 'PTS/36', 'FGA/36'],
    },
    {
      base: 'shot_zones',
      slice: 'Restricted Area',
      expected: ['FG2A', 'FG2A/36', 'PTS', 'PTS/36'],
    },
    {
      base: 'shot_zones',
      slice: 'Corner 3',
      expected: ['3PA', '3PA/36', 'PTS', 'PTS/36'],
    },
    {
      base: 'shot_types',
      slice: 'Catch and Shoot',
      expected: ['FGA', 'FGA/36', 'PTS', 'PTS/36'],
    },
    { base: 'assist_locations', slice: 'AtRimAssists', expected: ['AST', 'AST/36'] },
  ];

  for (const { base, slice, expected } of cases) {
    await page.goto('/targets');
    await composeTarget(page, { opponent: 'OKC', base, slice, percent: 10 });
    const summary = page
      .getByRole('dialog', { name: 'New Target' })
      .getByRole('list', { name: 'Backtest summary' });
    await expect(summary).toBeVisible();
    await expect
      .poll(() =>
        summary
          .getByRole('listitem')
          .evaluateAll((items) =>
            items.map((item) => item.getAttribute('aria-label')).filter(Boolean),
          ),
      )
      .toEqual(['Player-games', ...expected]);
  }
});

test('Target fixture summaries omit unavailable stat pairs', () => {
  const players = [
    { season_averages: { FG2A: 5 }, games: [{ stats: { FG2A: null } }] },
    { season_averages: { FG2A: null }, games: [{ stats: { FG2A: 10 } }] },
    { season_averages: { FG2A: 5 }, games: [{ stats: { FG2A: 7 } }] },
  ];

  expect(backtestSummary(players, ['FG2A'])).toEqual({
    players: 3,
    games: 3,
    columns: { FG2A: { mean_difference: 2, over_average_share: 1 } },
  });
});

test('@critical the Lab reads on change and the workbench preserves its evidence and log handoff', async ({
  authenticatedPage: page,
}) => {
  await installApiContract(page);
  await page.goto('/targets');
  await page.getByRole('button', { name: '+ New Target' }).click();
  await expect(page.getByText('Complete the Qualifiers to see the Backtest.')).toBeVisible();
  await composeTarget(page, {
    opponent: 'ATL',
    base: 'assist_locations',
    slice: 'AtRimAssists',
    percent: 30,
  });
  await expect(
    summaryItem(page.getByRole('region', { name: /Lab · Backtest/ }), 'Player-games'),
  ).toHaveText(/^4 player-games$/);
  await page.getByRole('slider', { name: /threshold percent/ }).press('ArrowRight');
  await expect(
    summaryItem(page.getByRole('region', { name: /Lab · Backtest/ }), 'Player-games'),
  ).toHaveText(/^3 player-games$/);
  const summaryItems = page
    .getByRole('region', { name: /Lab · Backtest/ })
    .getByRole('list', { name: 'Backtest summary' })
    .getByRole('listitem')
    .filter({ hasNot: page.getByRole('button', { name: 'stats ▾' }) });
  const summary = await summaryItems.allTextContents();
  await page.getByRole('button', { name: 'Save Target' }).click();
  await expect(page).toHaveURL(/\/targets\/\d+$/);
  await expect(summaryItems).toHaveText(summary);
  const games = page.getByRole('region', { name: 'Backtest games' });
  await expect(games.getByRole('listitem')).toHaveCount(3);
  await expect(games).not.toContainText('Austin Reaves');
  await page.getByRole('button', { name: /^AST\/36 / }).click();
  await expect(page.getByRole('list', { name: /graded by AST\/36 margin/ })).toBeVisible();
  await games.getByRole('link', { name: 'LeBron James games vs ATL' }).click();
  // The handoff names the Backtest's season: the log's own default may be newer.
  await expect(page).toHaveURL(
    '/?player_name=LeBron+James&season_filter=2025-26&opponent_tricode=ATL',
  );
  await expect(page.getByRole('button', { name: 'Remove versus ATL' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'ATL', exact: true })).toBeVisible();
});

// Today's slate season is 2026-27, so the Lab opens on it; this backend
// refuses it, so the Lab reads the default and says so (crf04/statsplus#446).
test('the Lab opens on the newest offered season, falls back when refused, and a saved card names it', async ({
  authenticatedPage: page,
}) => {
  await installApiContract(page);
  await offerUnpublishedSeason(page);
  const previews = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/api/user/targets/preview')) previews.push(request.postDataJSON());
  });
  await page.goto('/targets');
  await composeTarget(page, {
    opponent: 'ATL',
    base: 'assist_locations',
    slice: 'AtRimAssists',
    percent: 30,
  });
  const lab = page.getByRole('region', { name: /Lab · Backtest/ });
  const season = page.getByRole('group', { name: 'Evidence season' });
  await expect(summaryItem(lab, 'Player-games')).toHaveText(/^4 player-games$/);
  await expect(season.getByRole('button')).toHaveText(['2026-27', '2025-26']);
  await expect(season.getByRole('button', { name: '2025-26' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(lab.getByText('2026-27 isn’t offered, so this is 2025-26 evidence.')).toBeVisible();
  await expect(lab.getByRole('alert')).toHaveCount(0);
  await expect(
    page.getByRole('region', { name: 'Lab · Backtest · 2025-26 · vs ATL' }),
  ).toBeVisible();
  await expect(page.getByText(/default season|has played/)).toHaveCount(0);
  // The Sample Targets read on their own; the Lab tried 2026-27 once, then the default.
  expect(
    previews.filter((body) => body.opponent === 'ATL').map((body) => body.season ?? 'default'),
  ).toEqual(['2026-27', 'default']);

  // Picked again, 2026-27 is refused plainly, never an empty Backtest.
  await season.getByRole('button', { name: '2026-27' }).click();
  await expect(page).toHaveURL('/targets?season=2026-27');
  await expect(lab.getByRole('alert')).toHaveText(
    "2026-27 isn't available yet. CourtAI still reads 2025-26 by default.Show 2025-26",
  );
  await expect(lab.getByRole('list', { name: 'Backtest summary' })).toHaveCount(0);
  expect(previews.at(-1)).toMatchObject({ opponent: 'ATL', season: '2026-27' });

  await lab.getByRole('button', { name: 'Show 2025-26' }).click();
  await expect(page).toHaveURL('/targets?season=2025-26');
  await expect(summaryItem(lab, 'Player-games')).toHaveText(/^4 player-games$/);
  await expect.poll(() => previews.at(-1)).toMatchObject({ opponent: 'ATL', season: '2025-26' });

  // Only an omitted season is the default; 2024-25 and an explicit null are refused.
  const preview = (body) =>
    page.evaluate(async (data) => {
      const response = await fetch('/api/user/targets/preview', {
        method: 'POST',
        headers: {
          authorization: 'Bearer courtai-e2e-token',
          'content-type': 'application/json',
        },
        body: JSON.stringify(data),
      });
      const json = await response.json();
      return [response.status, json.season_reason ?? json.error?.code];
    }, body);
  const { season: _picked, ...omitted } = previews.at(-1);
  expect(await preview(omitted)).toEqual([200, 'default']);
  expect(await preview({ ...omitted, season: '2024-25' })).toEqual([400, 'invalid_input']);
  expect(await preview({ ...omitted, season: null })).toEqual([400, 'invalid_input']);

  await saveTarget(page);
  await expect(
    card(page, 'ATL vs At-rim assists ≥ 30%').getByRole('region', { name: 'Backtest' }),
  ).toContainText('Backtest · 2025-26');
  await expect(card(page, 'ATL vs At-rim assists ≥ 30%')).not.toContainText(
    /default season|has played/,
  );
  const batch = (query) =>
    page.evaluate(async (path) => {
      const response = await fetch(path, {
        headers: { authorization: 'Bearer courtai-e2e-token' },
      });
      const json = await response.json();
      return [response.status, json.backtests?.map((item) => item.status) ?? json.error?.code];
    }, `/api/user/targets/backtests${query}`);
  expect(await batch('')).toEqual([200, ['ok']]);
  expect(await batch('?season=2026-27')).toEqual([503, 'season_unavailable']);
  expect(await batch('?season=2024-25')).toEqual([400, 'invalid_input']);
});

// A backend that lists no Evidence seasons (production until
// crf04/statsplus#330 B1 is released) keeps the Lab's own pair.
test('without listed choices the Lab keeps its 2025-26 then 2026-27 toggle', async ({
  authenticatedPage: page,
}) => {
  await installApiContract(page);
  const previews = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/api/user/targets/preview')) previews.push(request.postDataJSON());
  });
  await page.goto('/targets');
  await composeTarget(page, {
    opponent: 'ATL',
    base: 'assist_locations',
    slice: 'AtRimAssists',
    percent: 30,
  });
  const lab = page.getByRole('region', { name: /Lab · Backtest/ });
  const season = page.getByRole('group', { name: 'Backtest season' });
  await expect(summaryItem(lab, 'Player-games')).toHaveText(/^4 player-games$/);
  await expect(season.getByRole('button')).toHaveText(['2025-26', '2026-27']);
  await expect(season.getByRole('button', { name: '2025-26' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(previews.at(-1)).not.toHaveProperty('season');

  await season.getByRole('button', { name: '2026-27' }).click();
  await expect(lab.getByRole('alert')).toContainText('That season’s data is unavailable.');
  await expect(page).toHaveURL('/targets');
  expect(previews.at(-1)).toMatchObject({ opponent: 'ATL', season: '2026-27' });

  await season.getByRole('button', { name: '2025-26' }).click();
  await expect.poll(() => previews.at(-1)?.season).toBe('2025-26');
  await expect(summaryItem(lab, 'Player-games')).toHaveText(/^4 player-games$/);
});

test('a Defender chosen for 2025-26 keeps his name while 2026-27 is unavailable', async ({
  authenticatedPage: page,
}) => {
  await installApiContract(page);
  await offerUnpublishedSeason(page);
  await page.goto('/targets');
  await composeTarget(page, {
    opponent: 'ATL',
    base: 'assist_locations',
    slice: 'AtRimAssists',
    percent: 30,
  });
  await page.getByRole('button', { name: 'Save Target' }).click();
  await expect(page).toHaveURL(/\/targets\/\d+$/);
  const lab = page.getByRole('region', { name: /Lab · Backtest/ });
  await expect(summaryItem(lab, 'Player-games')).toHaveText(/^4 player-games$/);
  await page.getByRole('button', { name: '+ and' }).click();
  await page.getByRole('button', { name: 'a defender’s minutes' }).click();
  await page
    .getByLabel('Defender', { exact: true })
    .selectOption({ label: 'Clint Capela · 28.0 min · 3 games' });
  await expect(summaryItem(lab, 'Player-games')).toHaveText(/^1 player-games$/);

  const rosterSeasons = [];
  page.on('request', (request) => {
    if (request.url().includes('/season-minutes'))
      rosterSeasons.push(new URL(request.url()).searchParams.get('season'));
  });
  const refused = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/user/targets/preview') &&
      response.request().postDataJSON()?.season === '2026-27',
  );
  await page
    .getByRole('group', { name: 'Evidence season' })
    .getByRole('button', { name: '2026-27' })
    .click();
  const response = await refused;
  expect(response.status()).toBe(503);
  expect(response.request().postDataJSON().conditions.defender).toMatchObject({
    player_id: 203991,
  });
  await expect(lab.getByRole('button', { name: 'Show 2025-26' })).toBeVisible();
  // The 2025-26 numbers are not that refused season's Backtest.
  await expect(lab.getByRole('list', { name: 'Backtest summary' })).toHaveCount(0);
  // The roster is read for 2026-27 too, and refused: 2025-26 minutes are not
  // offered in its place, but the defender keeps the name he was chosen by.
  await expect.poll(() => rosterSeasons).toContain('2026-27');
  await expect(page.getByLabel('Defender', { exact: true }).locator('option')).toHaveText([
    'Choose a defender',
    'Clint Capela · roster unavailable',
  ]);

  await page
    .getByRole('group', { name: 'Evidence season' })
    .getByRole('button', { name: '2025-26' })
    .click();
  await expect(summaryItem(lab, 'Player-games')).toHaveText(/^1 player-games$/);
  await expect(page.getByLabel('Defender', { exact: true })).toHaveValue('203991');
  await expect(page.getByLabel('Defender', { exact: true }).locator('option')).toHaveText([
    'Choose a defender',
    'Clint Capela · 28.0 min · 3 games',
  ]);
});

test('Slate fits show the line, its best Over price and the last five on a phone', async ({
  authenticatedPage: page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installApiContract(page);
  await page.goto('/targets');
  await composeTarget(page, {
    opponent: 'BOS',
    base: 'play_types',
    slice: 'Transition',
    percent: 15,
  });
  await saveTarget(page);
  // The list reads the Backtest, so the Slate's one batch read finds it
  // cached. Nobody qualifying has faced BOS, so it grades nothing: no lean.
  await expect(
    summaryItem(card(page, 'BOS vs Transition offense ≥ 15%'), 'Player-games'),
  ).toHaveText('0 player-games');
  await page.goto('/matchups?date=2026-01-15');
  await page.getByRole('button', { name: /^\d Targets? · \d players? fits?$/ }).click();
  // Graded by PTS. PrizePicks, Polymarket and Dabble post 27.5 against
  // Underdog's 26.5; Polymarket's -110 is the best Over at 27.5.
  const lebron = page.getByRole('row', { name: /LeBron James/ });
  await expect(lebron).toContainText('27.5Polymarket o−110 u−102');
  // The group says how many went over; each over chip is painted the hit
  // colour and each under chip is not.
  const chips = lebron.getByRole('group', { name: 'Last 5 PTS, newest first, 3 over 27.5' });
  await expect(chips).toHaveText('3318292231');
  const hit = await page.evaluate(() => {
    const probe = document.body.appendChild(document.createElement('span'));
    probe.style.color = 'var(--ct-hit)';
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  });
  for (const [value, over] of [
    ['33', true],
    ['18', false],
    ['29', true],
    ['22', false],
    ['31', true],
  ]) {
    const chip = chips.getByText(value, { exact: true });
    if (over) await expect(chip).toHaveCSS('color', hit);
    else await expect(chip).not.toHaveCSS('color', hit);
  }
  await expect(page.getByRole('row', { name: /Austin Reaves/ })).toContainText('no line');
  await expect(page.getByText(/^(fade|boost) /)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test('@critical a defender Condition narrows the Lab, persists, and appears on the list', async ({
  authenticatedPage: page,
}) => {
  await installApiContract(page);
  await page.goto('/targets');
  await composeTarget(page, {
    opponent: 'ATL',
    base: 'assist_locations',
    slice: 'AtRimAssists',
    percent: 30,
  });
  await page.getByRole('button', { name: 'Save Target' }).click();
  await expect(page).toHaveURL(/\/targets\/\d+$/);
  await expect(
    summaryItem(page.getByRole('region', { name: /Lab · Backtest/ }), 'Player-games'),
  ).toHaveText(/^4 player-games$/);
  await page.getByRole('button', { name: '+ and' }).click();
  await page.getByRole('button', { name: 'a defender’s minutes' }).click();
  await page
    .getByLabel('Defender', { exact: true })
    .selectOption({ label: 'Clint Capela · 28.0 min · 3 games' });
  await expect(
    summaryItem(page.getByRole('region', { name: /Lab · Backtest/ }), 'Player-games'),
  ).toHaveText(/^1 player-games$/);
  await expect(page.getByRole('region', { name: 'Backtest games' })).toContainText('Jayson Tatum');
  await page.getByRole('button', { name: 'stats ▾' }).click();
  await page.getByRole('checkbox', { name: 'PTS/36', exact: true }).check();
  await page.getByRole('button', { name: 'stats ▾' }).click();
  const savedLens = page.waitForResponse(
    (response) =>
      response.request().method() === 'PATCH' &&
      response.request().postDataJSON()?.stat_preferences?.graded_by === 'PTS/36',
  );
  await page.getByRole('button', { name: /^PTS\/36 / }).click();
  await savedLens;
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('button', { name: 'Save changes' })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('list', { name: /graded by PTS\/36/ })).toBeVisible();
  await expect(page.getByLabel('Defender', { exact: true })).toHaveValue('203991');
  await expect(
    summaryItem(page.getByRole('region', { name: /Lab · Backtest/ }), 'Player-games'),
  ).toHaveText(/^1 player-games$/);
  const cardRead = page.waitForResponse(
    (response) =>
      response.request().method() === 'GET' &&
      new URL(response.url()).pathname === '/api/user/targets/backtests',
  );
  await page.getByRole('link', { name: '← All Targets' }).click();
  expect((await cardRead).status()).toBe(200);
  const savedCard = card(page, 'ATL vs At-rim assists ≥ 30%');
  await expect(summaryItem(savedCard, 'Player-games')).toHaveText(/^1 player-games$/);
  await expect(
    savedCard.getByRole('list', { name: /1 games, oldest to newest, graded by PTS\/36 margin/ }),
  ).toBeVisible();
  await expect(card(page, 'ATL vs At-rim assists ≥ 30%')).toContainText(
    'Clint Capela under 10 min',
  );
  await openTarget(page, 'ATL vs At-rim assists ≥ 30%');
  await page.getByRole('button', { name: '+ and' }).click();
  await page.getByRole('button', { name: 'a date window' }).click();
  await page.getByLabel('From', { exact: true }).fill('2025-01-11');
  await expect(
    summaryItem(page.getByRole('region', { name: /Lab · Backtest/ }), 'Player-games'),
  ).toHaveText(/^0 player-games$/);
});

test('@critical a player game minutes Condition filters appearances, persists, and can revert', async ({
  authenticatedPage: page,
}) => {
  await installApiContract(page);
  await page.goto('/targets');
  await composeTarget(page, {
    opponent: 'ATL',
    base: 'assist_locations',
    slice: 'AtRimAssists',
    percent: 30,
  });
  const playerMinutes = page.getByRole('slider', { name: 'Player game minutes' });
  await expect(playerMinutes).toHaveAttribute('aria-valuetext', 'any');
  await expect(
    summaryItem(page.getByRole('region', { name: /Lab · Backtest/ }), 'Player-games'),
  ).toHaveText(/^4 player-games$/);
  await setFloor(page, 36);
  await expect(
    summaryItem(page.getByRole('region', { name: /Lab · Backtest/ }), 'Player-games'),
  ).toHaveText(/^0 player-games$/);
  await expect(
    page.getByText('No qualifying appearances match these backtest conditions.'),
  ).toBeVisible();
  await setFloor(page, 35);
  await expect(
    summaryItem(page.getByRole('region', { name: /Lab · Backtest/ }), 'Player-games'),
  ).toHaveText(/^4 player-games$/);
  await page.getByRole('button', { name: 'Save Target' }).click();
  await expect(page).toHaveURL(/\/targets\/\d+$/);
  await expect(playerMinutes).toHaveValue('35');
  // The workbench already carries the Condition in its own control, so the Lab
  // does not restate it beneath the evidence.
  await expect(page.getByText(/min \(backtest only\)/)).toHaveCount(0);
  await setFloor(page, 36);
  await expect(
    summaryItem(page.getByRole('region', { name: /Lab · Backtest/ }), 'Player-games'),
  ).toHaveText(/^0 player-games$/);
  await page.getByRole('button', { name: 'Revert' }).click();
  await expect(playerMinutes).toHaveValue('35');
  await expect(
    summaryItem(page.getByRole('region', { name: /Lab · Backtest/ }), 'Player-games'),
  ).toHaveText(/^4 player-games$/);
  await page.getByRole('button', { name: 'stats ▾' }).click();
  await page.getByRole('checkbox', { name: 'PTS/36', exact: true }).check();
  await page.getByRole('button', { name: 'stats ▾' }).click();
  const savedLens = page.waitForResponse(
    (response) =>
      response.request().method() === 'PATCH' &&
      response.request().postDataJSON()?.stat_preferences?.graded_by === 'PTS/36',
  );
  await page.getByRole('button', { name: /^PTS\/36 / }).click();
  await savedLens;
  await page.reload();
  await expect(page.getByRole('list', { name: /graded by PTS\/36/ })).toBeVisible();
  await expect(page.getByRole('slider', { name: 'Player game minutes' })).toHaveValue('35');
  await expect(
    summaryItem(page.getByRole('region', { name: /Lab · Backtest/ }), 'Player-games'),
  ).toHaveText(/^4 player-games$/);
  await page.getByRole('link', { name: '← All Targets' }).click();
  await expect(card(page, 'ATL vs At-rim assists ≥ 30%')).toContainText(
    'Backtest · 2025-26 · excludes games ≤ 35 min',
  );
});

test('@critical a saved player game minutes floor can be cleared while a date Condition remains', async ({
  authenticatedPage: page,
}) => {
  await installApiContract(page);
  await page.goto('/targets');
  await composeTarget(page, {
    opponent: 'ATL',
    base: 'assist_locations',
    slice: 'AtRimAssists',
    percent: 30,
  });
  const playerMinutes = page.getByRole('slider', { name: 'Player game minutes' });
  await setFloor(page, 36);
  await page.getByRole('button', { name: '+ and' }).click();
  await page.getByRole('button', { name: 'a date window' }).click();
  await page.getByLabel('From', { exact: true }).fill('2025-01-10');
  await expect(
    summaryItem(page.getByRole('region', { name: /Lab · Backtest/ }), 'Player-games'),
  ).toHaveText(/^0 player-games$/);
  await page.getByRole('button', { name: 'Save Target' }).click();
  await expect(page).toHaveURL(/\/targets\/\d+$/);
  await expect(page.getByLabel('From', { exact: true })).toHaveValue('2025-01-10');
  await expect(playerMinutes).toHaveValue('36');
  await setFloor(page, -1);
  await expect(
    summaryItem(page.getByRole('region', { name: /Lab · Backtest/ }), 'Player-games'),
  ).toHaveText(/^4 player-games$/);
  const clearedConditions = page.waitForRequest(
    (request) =>
      request.method() === 'PATCH' && request.postDataJSON()?.conditions?.from === '2025-01-10',
  );
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect((await clearedConditions).postDataJSON().conditions).toEqual({
    defender: null,
    from: '2025-01-10',
    to: null,
  });
  await expect(page.getByRole('button', { name: 'Save changes' })).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel('From', { exact: true })).toHaveValue('2025-01-10');
  await expect(page.getByRole('slider', { name: 'Player game minutes' })).toHaveAttribute(
    'aria-valuetext',
    'any',
  );
  await expect(
    summaryItem(page.getByRole('region', { name: /Lab · Backtest/ }), 'Player-games'),
  ).toHaveText(/^4 player-games$/);
});

test('Slate fits honor a defender who is out and an inclusive date window', async ({
  authenticatedPage: page,
}) => {
  await installApiContract(page);
  await page.goto('/targets');
  await composeTarget(page, {
    opponent: 'BOS',
    base: 'assist_locations',
    slice: 'AtRimAssists',
    percent: 30,
  });
  await page.getByRole('button', { name: '+ and' }).click();
  await page.getByRole('button', { name: 'a defender’s minutes' }).click();
  await page.getByLabel('Defender', { exact: true }).selectOption('204001');
  await expect(page.getByText('2 fit tonight vs BOS')).toBeVisible();
  await page.getByRole('button', { name: '+ and' }).click();
  await page.getByRole('button', { name: 'a date window' }).click();
  await page.getByLabel('From', { exact: true }).fill('2026-01-15');
  await page.getByLabel('Through', { exact: true }).fill('2026-01-15');
  await expect(page.getByText('2 fit tonight vs BOS')).toBeVisible();
  await page.getByRole('button', { name: 'Under; switch to at least' }).click();
  await expect(page.getByText('0 fit tonight vs BOS')).toBeVisible();
  await saveTarget(page);
  await page.goto('/matchups?date=2026-01-15');
  // The Slate counts the Target, but a game nobody fits folds nothing.
  await expect(page.getByRole('link', { name: '1 Target' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open game' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Targets? ·/ })).toHaveCount(0);
});

test('@critical a Target remembers PTS/36 across reload and its collection card', async ({
  authenticatedPage: page,
}) => {
  await installApiContract(page);
  await page.goto('/targets');
  await composeTarget(page, { opponent: 'ATL', slice: 'Restricted Area', percent: 30 });
  await page.getByRole('button', { name: 'Save Target' }).click();
  await expect(page).toHaveURL(/\/targets\/\d+$/);
  await page.getByRole('button', { name: 'stats ▾' }).click();
  await page.getByRole('checkbox', { name: 'PTS/36', exact: true }).check();
  await page.getByRole('button', { name: 'stats ▾' }).click();
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === 'PATCH' &&
      response.url().includes('/api/user/targets/') &&
      response.request().postDataJSON().stat_preferences?.graded_by === 'PTS/36',
  );
  await page.getByRole('button', { name: /^PTS\/36 / }).click();
  await saved;
  await expect(page.getByRole('button', { name: 'Save changes' })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('list', { name: /graded by PTS\/36/ })).toBeVisible();
  await page.getByRole('link', { name: '← All Targets' }).click();
  await expect(page.getByRole('list', { name: /graded by PTS\/36/ })).toBeVisible();
  await expect(
    page.getByRole('article').getByRole('listitem', { name: 'PTS/36', exact: true }),
  ).toBeVisible();
});

test('desktop workbench exposes every stats group without scrolling a hidden bench', async ({
  authenticatedPage: page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await installApiContract(page);
  await page.goto('/targets');
  await composeTarget(page, {
    opponent: 'ATL',
    base: 'assist_locations',
    slice: 'AtRimAssists',
    percent: 30,
  });
  await page.getByRole('button', { name: 'Save Target' }).click();
  await expect(page).toHaveURL(/\/targets\/\d+$/);
  await expect(
    summaryItem(page.getByRole('region', { name: /Lab · Backtest/ }), 'Player-games'),
  ).toHaveText(/^4 player-games$/);
  await page.getByRole('button', { name: 'stats ▾' }).click();
  for (const stat of ['FGA', 'PTS/36', 'PTS/FGA']) {
    const checkbox = page.getByRole('checkbox', { name: stat, exact: true });
    const box = await checkbox.boundingBox();
    // Click the rendered position: locator.click would scroll a clipped ancestor
    // and conceal the hidden-scroll-container defect this journey guards.
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(checkbox).toBeChecked();
    if (stat !== 'PTS/FGA') {
      const selectedBox = await checkbox.boundingBox();
      await page.mouse.click(
        selectedBox.x + selectedBox.width / 2,
        selectedBox.y + selectedBox.height / 2,
      );
      await expect(checkbox).not.toBeChecked();
    }
  }
  await page.getByRole('button', { name: 'stats ▾' }).click();
  const explanation = page.getByText(/vs the player’s own season average/, { exact: false });
  await explanation.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText(/Outcomes are box-score proxies/)).toBeVisible();
});

test('@critical target context follows the selected defense and survives context-read failure', async ({
  authenticatedPage: page,
}) => {
  await installApiContract(page);
  let fail = false;
  const reads = [];
  await page.route('**/api/teams/stats?**', async (route) => {
    const url = new URL(route.request().url());
    reads.push({ team: url.searchParams.get('team'), category: url.searchParams.get('category') });
    if (fail)
      return route.fulfill({
        status: 503,
        json: { error: { code: 'unavailable', message: 'Unavailable' } },
      });
    return route.fallback();
  });
  await page.goto('/targets');
  await page.getByRole('button', { name: '+ New Target' }).click();
  await composeTarget(page, {
    opponent: 'ORL',
    base: 'shot_types',
    slice: 'Catch and Shoot',
    percent: 40,
    note: 'Watch the perimeter.',
  });
  let context = page.getByLabel('ORL opponent context');
  await expect(context).toContainText('#30/30');
  await expect(context).toContainText('+60%');
  await expect(context).toContainText('FGA allowed /48');
  const note = await page.getByLabel('Why · optional').boundingBox();
  const opponent = await page
    .getByRole('combobox', { name: 'Opponent', exact: true })
    .boundingBox();
  expect(note.x).toBeGreaterThan(opponent.x);
  expect(Math.abs(note.y - opponent.y)).toBeLessThan(12);
  const count = reads.length;
  await page.getByLabel('Qualifier 1 threshold percent').press('ArrowRight');
  await expect(page.getByRole('status').filter({ hasText: 'Backtest up to date.' })).toBeVisible();
  expect(reads.length).toBe(count);
  await page.getByLabel('Qualifier 1 diet base').selectOption('play_types');
  await page.getByLabel('Qualifier 1 slice').selectOption('Spotup');
  await expect(context).toContainText('Points allowed /48');
  await expect(context).toContainText('#12/30');
  expect(reads).toContainEqual({ team: 'Orlando Magic', category: 'Playtype Points' });
  fail = true;
  await page.getByRole('combobox', { name: 'Opponent', exact: true }).selectOption('BOS');
  context = page.getByLabel('BOS opponent context');
  await expect(context).toContainText('Context unavailable');
  await expect(context).not.toContainText('#12');
  await expect(page.getByRole('button', { name: 'Save Target', exact: true })).toBeEnabled();
  fail = false;
  await context.getByRole('button', { name: 'Retry opponent context' }).click();
  await expect(context).toContainText('#12/30');
  await page.getByRole('button', { name: 'Save Target', exact: true }).click();
  await expect(page).toHaveURL(/\/targets\/\d+$/);
  await expect(page.getByLabel('Why · optional')).toHaveValue('Watch the perimeter.');
  const summary = await page.getByRole('list', { name: 'Backtest summary' }).boundingBox();
  const form = await page.getByLabel('Qualifier 1 threshold percent').boundingBox();
  const games = await page.getByRole('heading', { name: /^Games/ }).boundingBox();
  expect(summary.y + summary.height).toBeLessThan(form.y);
  expect(summary.y + summary.height).toBeLessThan(games.y);
  expect(summary.x + summary.width).toBeGreaterThanOrEqual(games.x + games.width);
  expect(games.x).toBeGreaterThan(form.x);
  await expect(page.getByRole('navigation', { name: /prototype/i })).toHaveCount(0);
});

test('a rate-limited Backtest read shows the backend message on its card, without retrying', async ({
  authenticatedPage: page,
}) => {
  await page.clock.install();
  await installApiContract(page, { '/api/user/targets/:id/backtest': RATE_LIMITED });
  const reads = [];
  page.on('request', (request) => {
    const path = backtestPath(request);
    if (path) reads.push(`${request.method()} ${path.replace(/\d+/, ':id')}`);
  });
  await page.goto('/targets');
  await composeTarget(page, { opponent: 'OKC', slice: 'Corner 3', percent: '40' });
  await saveTarget(page);
  const okc = card(page, 'OKC vs Corner 3 ≥ 40%');
  await expect(okc.getByText('Too many requests. Try again in 3 seconds.')).toBeVisible();
  await expect(okc).not.toContainText('(ref');
  await expect(okc.getByRole('list', { name: 'Backtest summary' })).toHaveCount(0);
  // Well past the 3 s Retry-After: still nothing repeated.
  await page.clock.fastForward(10000);
  // The batch read, then the one single read it queued.
  expect(reads).toEqual(['GET /api/user/targets/backtests', 'GET /api/user/targets/:id/backtest']);
});
