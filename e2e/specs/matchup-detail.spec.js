import { setTargetThreshold } from '../fixtures/targetControls';
import {
  expect,
  HISTORICAL_GAME_ID,
  installApiContract,
  matchupPayload,
  test,
} from '../fixtures/courtai';

// --ct-gold, the colour the live header has always used for a data warning.
const WARNING_COLOUR = 'rgb(232, 163, 61)';

// PTS REB AST 3PM stand in the market control; every other market is under More.
const pickMarket = async (page, name, { tap = false } = {}) => {
  const group = page.getByRole('group', { name: /^(Market|Stat category)$/ });
  const press = (locator) => (tap ? locator.tap() : locator.click());
  const button = group.getByRole('button', { name, exact: true });
  if (await button.count()) return press(button);
  const more = group.getByRole('button', { name: 'More' });
  await press(more);
  const menu = page.locator(`#${await more.getAttribute('aria-controls')}`);
  return press(menu.getByRole('button', { name, exact: true }));
};

test('@critical a completed-season matchup reads as one sentence, a readable sheet and game-log players', async ({
  authenticatedPage: page,
}, testInfo) => {
  await page.clock.setFixedTime(new Date('2026-04-02T12:00:00Z'));
  const matchupRequests = [];
  const consoleErrors = [];
  const failedResponses = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('response', (response) => {
    if (response.status() >= 400) failedResponses.push(`${response.status()} ${response.url()}`);
  });
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/games/matchup')
      matchupRequests.push(request.url());
  });

  await page.goto(`/matchups/${HISTORICAL_GAME_ID}`);

  // Season defense renders even though the legacy stats marker is missing.
  const sheet = page.getByRole('region', { name: 'What MIL allows' });
  await expect(page.getByRole('heading', { name: 'What MIL allows' })).toBeVisible();
  await expect(sheet).toContainText(
    'Compared with the league average, softest spots first. 1 close to average hidden.',
  );
  await expect(page.getByText('Defense Sheet unavailable because stats are missing.')).toHaveCount(
    0,
  );

  // One sentence replaces the provenance block: when, what it is built on,
  // and what this game does not have.
  await expect(page.getByRole('region', { name: 'Matchup summary' })).toHaveText(
    /^\w{3} Mar (29|30) · Final · Full-season defense ranks; no Last 15 or injury report\.$/,
  );
  await expect(page.getByText(/provenance/i)).toHaveCount(0);
  await expect(page.getByText(/Completed-season context/)).toHaveCount(0);
  await expect(page.getByText(/Tap a player/)).toHaveCount(0);
  await expect(page.getByText(/data warning|stale/i)).toHaveCount(0);
  const last15 = page.getByRole('button', { name: 'L15', exact: true });
  await expect(last15).toBeDisabled();
  await expect(last15).toHaveAttribute(
    'title',
    'No point-in-time snapshot was captured for this game.',
  );
  await expect(
    page.getByText('No pregame injury snapshot was archived for this game.'),
  ).toHaveCount(0);

  // The list is Players in game, drawn from both sides' game logs, away first,
  // one stat at a time: points, what each did, against his season average.
  const categories = page.getByRole('group', { name: 'Stat category' });
  await expect(categories.getByRole('button', { name: 'PTS', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const rail = page.getByRole('complementary', { name: 'Players in game' });
  await expect(rail.getByRole('region', { name: 'LAC players' })).toContainText('Clippers');
  await expect(rail.getByRole('article', { name: /player$/ })).toHaveText([
    /^Kawhi Leonard35 min · \+2\.6 vs his season average24PTS$/,
    /^James Harden36 min · −0\.8 vs his season average19PTS$/,
    /^Ivica Zubac28 min · −2\.1 vs his season average10PTS$/,
    /^Giannis Antetokounmpo35 min · \+2\.8 vs his season average33PTS$/,
    /^Damian Lillard33 min · −2\.6 vs his season average22PTS$/,
  ]);
  await expect(page.getByText('Targetable players')).toHaveCount(0);
  await expect(page.getByText(/targetable returned/)).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Market' })).toHaveCount(0);

  // Points read Play types only, softest first, with who leans on each.
  await expect(sheet.getByRole('article')).toHaveText([/^Post up/, /^Transition/]);
  await expect(page.getByRole('list', { name: 'Players leaning on Transition' })).toHaveText(
    'Kawhi Leonard 22%',
  );
  await page.screenshot({
    path: testInfo.outputPath('historical-matchup-desktop.png'),
    fullPage: true,
  });

  // On All the sheet reads every category in plain English; the list still
  // reads points.
  await pickMarket(page, 'All');
  await expect(rail.getByRole('article', { name: 'Kawhi Leonard player' })).toContainText('24PTS');
  await expect(sheet.getByRole('article')).toHaveText([
    /^Post up/,
    /^Transition/,
    /^Catch-and-shoot 3s/,
    /^Restricted area/,
    /^Above-the-break 3s/,
    /^At the rim/,
    /^Turnovers forced/,
    /^Blocks/,
    /^Rebounds/,
    /^Steals/,
    /^OREB off 2PT misses/,
    /^DREB off 3PT misses/,
    /^DREB off FT misses/,
    /^DREB off 2PT misses/,
    /^OREB off FT misses/,
    /^OREB off 3PT misses/,
  ]);
  await expect(page.getByRole('list', { name: 'Players leaning on At the rim' })).toHaveText(
    'James Harden 38%Kawhi Leonard 30%',
  );
  await expect(
    page.getByRole('list', { name: 'Players leaning on Above-the-break 3s' }),
  ).toHaveText('James Harden 31%');
  await expect(
    page.getByRole('list', { name: 'Players leaning on Catch-and-shoot 3s' }),
  ).toHaveText('Kawhi Leonard 32%');
  await pickMarket(page, 'FG3A');
  await expect(rail.getByRole('article', { name: 'James Harden player' })).toContainText('9FG3A');
  await categories.getByRole('button', { name: 'PTS', exact: true }).click();

  // The DEFENSE switch turns the sheet; the list keeps both teams.
  await page.getByRole('button', { name: 'LAC defense' }).click();
  await expect(page.getByRole('heading', { name: 'What LAC allows' })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Kawhi Leonard player' })).toBeVisible();
  await page.getByRole('button', { name: 'MIL defense' }).click();

  // Selecting a game-log participant opens the stored-data dossier.
  await page
    .getByRole('article', { name: 'Kawhi Leonard player' })
    .getByRole('button', { name: 'Open selection card' })
    .click();
  await expect(page).toHaveURL(new RegExp(`player=202695`));
  const card = page.getByRole('dialog', { name: 'Kawhi Leonard' });
  await expect(card.getByRole('tab', { name: 'Kawhi Leonard' })).toBeVisible();
  await expect(card.getByText('LAC vs MIL')).toContainText('2026-03-29');
  const strip = page.getByRole('group', { name: 'Selection log stat' });
  await expect(strip).toContainText('34.5');
  await expect(strip.getByRole('button', { name: 'PTS' })).toContainText('24.0');
  await expect(strip.getByRole('button', { name: 'REB' })).toContainText('5.0');
  await expect(strip.getByRole('button', { name: 'AST' })).toContainText('7.0');
  // Head to head is one line; its games fold beneath it.
  const headToHead = card.getByRole('region', { name: 'Games vs this opponent' });
  await expect(headToHead).toContainText(/vs MIL · \d+ games? before this one/);
  await expect(headToHead.getByTitle('Thin sample: interpret cautiously')).toHaveText('thin');
  await expect(page.getByText(/hindsight/)).toHaveCount(0);
  await expect(page.getByText('Archetype sample')).toHaveCount(0);
  await expect(page.getByText('Matchup Scores reflect completed-season context.')).toBeVisible();
  await expect(card.getByTitle('PTS Season Matchup Score')).toHaveText('+18.0%');
  await headToHead.getByText(/before this one/).click();
  await expect(headToHead.getByRole('rowheader', { name: '2026-01-12' })).toBeVisible();
  await expect(headToHead.getByRole('rowheader', { name: /2026-03-29/ })).toHaveCount(0);
  await page.screenshot({
    path: testInfo.outputPath('historical-selection-card.png'),
    fullPage: true,
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('heading', { name: 'What MIL allows' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.screenshot({
    path: testInfo.outputPath('historical-matchup-narrow.png'),
    fullPage: true,
  });

  expect(matchupRequests).toHaveLength(1);
  expect(consoleErrors).toEqual([]);
  expect(failedResponses).toEqual([]);
});

test('matchup detail preserves the approved Open Team Sheets hierarchy', async ({
  authenticatedPage: page,
}) => {
  await page.clock.setFixedTime(new Date('2026-01-15T12:00:00Z'));
  await page.goto('/matchups/0022500584');

  // The players lead on the left, the sheet takes the rest, and the market
  // and window controls head both.
  const rail = page.getByRole('complementary', { name: 'Players' });
  const sheet = page.getByRole('region', { name: 'What BOS allows' });
  const controls = page.getByRole('region', { name: 'Market and window' });
  await expect(rail).toBeVisible();
  await expect(sheet).toBeVisible();
  await expect(controls).toBeVisible();

  const [railBox, sheetBox, controlsBox] = await Promise.all([
    rail.boundingBox(),
    sheet.boundingBox(),
    controls.boundingBox(),
  ]);
  expect(railBox.x).toBeLessThan(sheetBox.x);
  expect(controlsBox.y + controlsBox.height).toBeLessThanOrEqual(railBox.y);
  expect(sheetBox.width).toBeGreaterThan(railBox.width);

  // On a desktop the categories flow in two columns.
  await pickMarket(page, 'All');
  await expect(
    page.getByRole('group', { name: 'Market' }).getByRole('button', { name: 'All' }),
  ).toHaveAttribute('aria-pressed', 'true');
  const columns = new Set();
  for (const region of await sheet.getByRole('region').all()) {
    columns.add(Math.round((await region.boundingBox()).x));
  }
  expect(columns.size).toBe(2);
});

test('@critical user opens a Defense Sheet and changes local spotting controls', async ({
  authenticatedPage: page,
}, testInfo) => {
  await page.clock.setFixedTime(new Date('2026-01-15T12:00:00Z'));
  const matchupRequests = [];
  const consoleErrors = [];
  const failedResponses = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('response', (response) => {
    if (response.status() >= 400) failedResponses.push(`${response.status()} ${response.url()}`);
  });
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/games/matchup')
      matchupRequests.push(request.url());
  });

  await page.goto('/matchups/0022500584');
  const sheet = page.getByRole('region', { name: 'What BOS allows' });
  await expect(page.getByRole('heading', { name: 'What BOS allows' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Matchup summary' })).toHaveText(
    /^\w{3} Jan 1[56] · \d{1,2}:30\s[AP]M$/,
  );

  // The page opens on PTS: both teams' players, each row one source's line
  // with that source's own Over and Under.
  const market = page.getByRole('group', { name: 'Market' });
  await expect(market.getByRole('button', { name: 'PTS' })).toHaveAttribute('aria-pressed', 'true');
  const rail = page.getByRole('complementary', { name: 'Players' });
  const lebron = rail.getByRole('article', { name: 'LeBron James player' });
  // The 27.5 most apps post, priced by BetMGM; every other source waits in his card.
  await expect(lebron).toHaveText('LeBron JamesMG27.5O −110U −120');
  await expect(lebron.getByLabel('BetMGM')).toHaveText('MG');
  const lebronLogs = '/?player_name=LeBron+James&season_filter=2025-26';
  await expect(lebron.getByRole('link', { name: 'LeBron James game logs' })).toHaveAttribute(
    'href',
    lebronLogs,
  );
  const austin = rail.getByRole('article', { name: 'Austin Reaves player' });
  // Nobody posts his points: a dash, never his average passed off as a line.
  await expect(austin).toHaveText('Austin ReavesGame-time decision—');
  await expect(austin.getByText('Game-time decision')).toBeVisible();
  await expect(rail.getByRole('article', { name: /player$/ })).toHaveText([
    /^LeBron James/,
    /^Austin Reaves/,
    /^Jayson Tatum/,
  ]);
  await expect(page.getByRole('article', { name: 'Maxi Kleber player' })).toHaveCount(0);
  // The injury line names who is out once it is opened.
  await expect(page.getByText('Maxi Kleber')).toHaveCount(0);
  await page.getByRole('button', { name: /^Injuries · / }).click();
  await expect(page.getByText('Maxi Kleber')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Matchup Score' })).toHaveCount(0);

  await expect(sheet).toContainText(
    'Compared with the league average, softest spots first. 1 close to average hidden.',
  );
  await expect(sheet.getByRole('article')).toHaveText([/^Transition\+12%/, /^Post up\+10%/]);
  await expect(page.getByRole('list', { name: 'Players leaning on Transition' })).toHaveText(
    'LeBron James 19%Austin Reaves 18%',
  );
  await expect(page.getByRole('list', { name: 'Players leaning on Post up' })).toHaveCount(0);
  await page.screenshot({
    path: testInfo.outputPath('matchup-detail-desktop.png'),
    fullPage: true,
  });

  // A stat only PrizePicks numbers him in, unpriced: the line stands alone.
  await market.getByRole('button', { name: 'REB' }).click();
  await expect(lebron).toHaveText('LeBron JamesPP7.5');
  await expect(sheet.getByRole('heading', { level: 3, name: 'Rebound Types' })).toBeVisible();
  await expect(
    sheet.getByRole('article', { name: 'OREB off 2PT misses' }).getByTitle(/rank 27 of 30/),
  ).toContainText('+14%');
  await expect(
    page.getByRole('list', { name: 'Players leaning on OREB off 2PT misses' }),
  ).toHaveText('LeBron James 12%Austin Reaves 12% · thin');
  const reboundLeans = page
    .getByRole('list', { name: 'Players leaning on OREB off 2PT misses' })
    .getByRole('listitem');
  await expect(reboundLeans.nth(0)).toHaveAttribute('title', '12% of his rebounds');
  await expect(reboundLeans.nth(1)).toHaveAttribute(
    'title',
    '12% of his rebounds · thin sample (0.6 rebounds per game)',
  );
  await expect(sheet.getByRole('button', { name: /Save OREB .* as a Target/ })).toHaveCount(0);
  await market.getByRole('button', { name: 'PTS' }).click();
  await expect(sheet.getByRole('heading', { level: 3, name: 'Rebound Types' })).toHaveCount(0);
  await market.getByRole('button', { name: 'REB' }).click();

  await pickMarket(page, 'All');
  await expect(sheet.getByRole('heading', { level: 3 })).toHaveText([
    'Play types',
    'Shot types',
    'Shot zones',
    'Assists by location',
    'Box score',
    'Rebound Types',
  ]);
  await expect(sheet.getByRole('article')).toHaveText([
    /^Transition/,
    /^Post up/,
    /^Catch-and-shoot 3s/,
    /^Restricted area/,
    /^Above-the-break 3s/,
    /^At the rim/,
    /^Turnovers forced/,
    /^Blocks/,
    /^Rebounds/,
    /^Steals/,
    /^OREB off 2PT misses/,
    /^DREB off 3PT misses/,
    /^DREB off FT misses/,
    /^DREB off 2PT misses/,
    /^OREB off FT misses/,
    /^OREB off 3PT misses/,
  ]);
  await expect(page.getByText(/OPP|Backcourt|Arc3|AtRim/)).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Players leaning on Restricted area' })).toHaveText(
    'LeBron James 27%Austin Reaves 25%',
  );
  await expect(page.getByRole('list', { name: 'Players leaning on At the rim' })).toHaveText(
    'LeBron James 31%',
  );
  await expect(
    sheet.getByRole('article', { name: 'Transition' }).getByRole('img'),
  ).toHaveAccessibleName('Rank 27 of 30: allows the 4th most');
  await expect(
    sheet.getByTitle('18.4 per 48 · +1.4σ · rank 27 of 30 (30 allows the most)'),
  ).toContainText('+12%');

  await page.getByRole('button', { name: 'L15', exact: true }).click();
  await expect(
    page.getByText('Play types unavailable for Last 15: provider_unsupported.'),
  ).toBeVisible();
  await expect(
    page.getByText(
      'Shot types unavailable for Last 15: Last 15 has not opened yet; it opens once every team has played 15 games.',
    ),
  ).toBeVisible();
  await expect(page.getByText(/window_not_ready/)).toHaveCount(0);
  await expect(page.getByText('Opponent rebounds unavailable for Last 15.')).toBeVisible();
  await expect(sheet.getByRole('article', { name: 'Turnovers forced' })).toBeVisible();
  await expect(page.getByText('No Defense Sheet rows match these controls.')).toHaveCount(0);
  await page.screenshot({
    path: testInfo.outputPath('matchup-detail-legacy-traditional.png'),
    fullPage: true,
  });
  await market.getByRole('button', { name: 'REB' }).click();
  await expect(page.getByText('Opponent rebounds unavailable for Last 15.')).toBeVisible();
  await expect(page.getByText('No Defense Sheet rows match these controls.')).toHaveCount(0);
  await market.getByRole('button', { name: 'AST' }).click();
  await expect(
    page.getByText('Play types unavailable for Last 15: provider_unsupported.'),
  ).toHaveCount(0);
  await expect(sheet.getByRole('article', { name: 'At the rim' })).toBeVisible();
  await page.getByRole('button', { name: 'Season', exact: true }).click();

  await pickMarket(page, 'TOV');
  await expect(sheet.getByRole('article')).toHaveText([/^Turnovers forced/]);

  // Attempts and makes sit side by side; the measure outside the stat dims.
  await pickMarket(page, 'FG2A');
  await expect(sheet.getByRole('article')).toHaveText([/^Restricted area/]);
  await pickMarket(page, 'FG3A');
  await expect(sheet.getByRole('article')).toHaveText([
    /^Catch-and-shoot 3s/,
    /^Above-the-break 3s/,
  ]);
  await page.screenshot({
    path: testInfo.outputPath('matchup-detail-real-market-split.png'),
    fullPage: true,
  });
  await page.getByRole('button', { name: 'All deviations' }).click();
  await expect(sheet).toContainText('Compared with the league average, softest spots first.');
  await expect(sheet).not.toContainText('close to average hidden');

  await page.getByRole('button', { name: 'LAL defense' }).click();
  await expect(page.getByRole('heading', { name: 'What LAL allows' })).toBeVisible();
  expect(matchupRequests).toHaveLength(1);
  expect(consoleErrors).toEqual([]);
  expect(failedResponses).toEqual([]);
});

test('preseason matchups show a clear limited-sample caveat', async ({ page }, testInfo) => {
  await page.clock.setFixedTime(new Date('2026-01-15T12:00:00Z'));
  await page.addInitScript(() => localStorage.setItem('courtai:e2e-authenticated', 'true'));
  const candidate = JSON.parse(JSON.stringify(matchupPayload));
  candidate.game.preseason = true;
  const consoleErrors = [];
  const failedResponses = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('response', (response) => {
    if (response.status() >= 400) failedResponses.push(`${response.status()} ${response.url()}`);
  });
  await installApiContract(page, { '/api/games/matchup': candidate });

  await page.goto('/matchups/0022500584');
  await expect(page.getByRole('note', { name: 'Preseason matchup caveat' })).toContainText(
    'Preseason matchup — current-season samples may be limited.',
  );
  await expect(
    page.getByText('Preseason matchup — current-season samples may be limited.'),
  ).toBeVisible();
  expect(consoleErrors).toEqual([]);
  expect(failedResponses).toEqual([]);
  await page.screenshot({
    path: testInfo.outputPath('matchup-detail-preseason.png'),
    fullPage: true,
  });
});

test('null relative percentages stay neutral when the matching league average is zero', async ({
  page,
}, testInfo) => {
  await page.clock.setFixedTime(new Date('2026-01-15T12:00:00Z'));
  await page.addInitScript(() => localStorage.setItem('courtai:e2e-authenticated', 'true'));
  const candidate = JSON.parse(JSON.stringify(matchupPayload));
  candidate.league.defense_sheet.play_types[0].season.average_allowed_per_48 = 0;
  candidate.teams.find((team) => team.tricode === 'BOS').defense_sheet.play_types[0].season = {
    allowed_per_48: 7.5,
    percent_vs_league_average: null,
    sigma_deviation: 1.4,
    rank: 1,
  };
  const consoleErrors = [];
  const failedResponses = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('response', (response) => {
    if (response.status() >= 400) failedResponses.push(`${response.status()} ${response.url()}`);
  });
  await installApiContract(page, { '/api/games/matchup': candidate });

  await page.goto('/matchups/0022500584');
  await page.getByRole('button', { name: 'All deviations', exact: true }).click();
  const transition = page.getByRole('article', { name: 'Transition' });
  await expect(
    transition.getByTitle(
      '7.5 per 48 · +1.4σ · rank 1 of 30 (30 allows the most) · vs league: unavailable (not comparable)',
    ),
  ).toHaveText('—1');
  await expect(page.getByText(/null%/)).toHaveCount(0);
  expect(consoleErrors).toEqual([]);
  expect(failedResponses).toEqual([]);
  await page.screenshot({
    path: testInfo.outputPath('matchup-detail-neutral-relative.png'),
    fullPage: true,
  });
});

test('matchup renders disabled injuries and unavailable surfaces without inventing data', async ({
  page,
}, testInfo) => {
  await page.clock.setFixedTime(new Date('2026-01-15T12:00:00Z'));
  await page.addInitScript(() => localStorage.setItem('courtai:e2e-authenticated', 'true'));
  const consoleErrors = [];
  const failedResponses = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('response', (response) => {
    if (response.status() >= 400) failedResponses.push(`${response.status()} ${response.url()}`);
  });
  await installApiContract(page, {
    '/api/games/matchup': {
      ...matchupPayload,
      players: [],
      injuries: {
        ...matchupPayload.injuries,
        status: 'unavailable',
        unavailable_reason: 'disabled',
        retrieved_at: null,
        teams: [],
      },
      freshness: {
        ...matchupPayload.freshness,
        pool: { status: 'unavailable', retrieved_at: null, providers: {} },
        stats: { status: 'stale', retrieved_at: '2026-01-13T10:00:00Z' },
        injuries: { status: 'unavailable', retrieved_at: null },
      },
    },
  });

  await page.goto('/matchups/0022500584');
  const summary = page.getByRole('region', { name: 'Matchup summary' });
  // Missing lines say so once; the stale stats and absent report go unsaid.
  await expect(summary).toHaveText(/ · \d{1,2}:\d{2}\s[AP]M · No lines yet$/);
  await expect(summary.locator('.matchup-warning')).toHaveCount(0);
  await expect(page.getByText('No posted players are available for this market.')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Injury report' })).toHaveCount(0);
  expect(consoleErrors).toEqual([]);
  expect(failedResponses).toEqual([]);
  await page.screenshot({
    path: testInfo.outputPath('matchup-detail-degraded.png'),
    fullPage: true,
  });
});

test('traditional unavailability has one market-relevant owner', async ({ page }, testInfo) => {
  await page.clock.setFixedTime(new Date('2026-01-15T12:00:00Z'));
  await page.addInitScript(() => localStorage.setItem('courtai:e2e-authenticated', 'true'));
  const candidate = JSON.parse(JSON.stringify(matchupPayload));
  candidate.league.surface_availability.traditional.last_15 = {
    status: 'unavailable',
    unavailable_reason: 'not_stored',
  };
  candidate.league.defense_sheet.traditional.forEach((row) => {
    row.last_15 = null;
  });
  Object.values(candidate.league.defensive_columns).forEach((column) => {
    column.last_15 = null;
  });
  candidate.teams.forEach((team) => {
    team.defense_sheet.traditional.forEach((row) => {
      row.last_15 = null;
    });
    Object.values(team.defensive_columns).forEach((column) => {
      column.last_15 = null;
    });
  });
  await installApiContract(page, { '/api/games/matchup': candidate });
  const consoleErrors = [];
  const failedResponses = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('response', (response) => {
    if (response.status() >= 400) failedResponses.push(`${response.status()} ${response.url()}`);
  });

  await page.goto('/matchups/0022500584');
  await pickMarket(page, 'All');
  await page.getByRole('button', { name: 'L15', exact: true }).click();
  await expect(page.getByText('Box score unavailable for Last 15: not_stored.')).toHaveCount(1);
  await page.screenshot({
    path: testInfo.outputPath('matchup-detail-traditional-unavailable.png'),
    fullPage: true,
  });
  await page.getByRole('button', { name: 'AST', exact: true }).click();
  await expect(page.getByText('Box score unavailable for Last 15: not_stored.')).toHaveCount(0);
  expect(consoleErrors).toEqual([]);
  expect(failedResponses).toEqual([]);
});

test('explains a withheld Last-15 window in a sentence instead of a raw reason', async ({
  page,
}, testInfo) => {
  await page.clock.setFixedTime(new Date('2026-01-15T12:00:00Z'));
  await page.addInitScript(() => localStorage.setItem('courtai:e2e-authenticated', 'true'));
  const candidate = JSON.parse(JSON.stringify(matchupPayload));
  candidate.league.surface_availability.traditional.last_15 = {
    status: 'unavailable',
    unavailable_reason: 'insufficient_governed_games',
  };
  candidate.league.defense_sheet.traditional.forEach((row) => {
    row.last_15 = null;
  });
  Object.values(candidate.league.defensive_columns).forEach((column) => {
    column.last_15 = null;
  });
  candidate.teams.forEach((team) => {
    team.defense_sheet.traditional.forEach((row) => {
      row.last_15 = null;
    });
    Object.values(team.defensive_columns).forEach((column) => {
      column.last_15 = null;
    });
  });
  await installApiContract(page, { '/api/games/matchup': candidate });
  const consoleErrors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });

  await page.goto('/matchups/0022500584');
  await pickMarket(page, 'All');
  await page.getByRole('button', { name: 'L15', exact: true }).click();
  await expect(
    page.getByText(
      'Box score unavailable for Last 15: Last 15 has not opened yet; it opens once every team has played 15 games.',
    ),
  ).toHaveCount(1);
  await expect(page.getByText(/insufficient_governed_games/)).toHaveCount(0);
  await page.screenshot({
    path: testInfo.outputPath('matchup-detail-last15-withheld.png'),
    fullPage: true,
  });

  await page.getByRole('button', { name: 'Season', exact: true }).click();
  await expect(page.getByRole('article', { name: 'Turnovers forced' })).toBeVisible();
  expect(consoleErrors).toEqual([]);
});

test('matchup keeps stale unmatched injury entries visible', async ({ page }, testInfo) => {
  await page.clock.setFixedTime(new Date('2026-01-15T12:30:00Z'));
  await page.addInitScript(() => localStorage.setItem('courtai:e2e-authenticated', 'true'));
  const staleRetrievedAt = '2026-01-15T11:55:00Z';
  await installApiContract(page, {
    '/api/games/matchup': {
      ...matchupPayload,
      injuries: {
        ...matchupPayload.injuries,
        status: 'stale',
        retrieved_at: staleRetrievedAt,
      },
      freshness: {
        ...matchupPayload.freshness,
        injuries: { status: 'stale', retrieved_at: staleRetrievedAt },
      },
    },
  });
  const consoleErrors = [];
  const failedResponses = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('response', (response) => {
    if (response.status() >= 400) failedResponses.push(`${response.status()} ${response.url()}`);
  });

  await page.goto('/matchups/0022500584');
  await page.getByRole('button', { name: /^Injuries · / }).click();
  await expect(page.getByText('Gabe Vincent')).toBeVisible();
  await expect(page.getByText('Probable', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Injury report' })).toContainText('stale · as of');
  expect(consoleErrors).toEqual([]);
  expect(failedResponses).toEqual([]);
  await page.screenshot({
    path: testInfo.outputPath('matchup-detail-stale-injuries.png'),
    fullPage: true,
  });
});

test('matchup detail is usable at a narrow viewport with keyboard-only controls', async ({
  authenticatedPage: page,
}, testInfo) => {
  await page.clock.setFixedTime(new Date('2026-01-15T12:00:00Z'));
  const consoleErrors = [];
  const failedResponses = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('response', (response) => {
    if (response.status() >= 400) failedResponses.push(`${response.status()} ${response.url()}`);
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/matchups/0022500584');
  await expect(page.getByRole('heading', { name: 'What BOS allows' })).toBeVisible();
  const market = page.getByRole('group', { name: 'Market' });
  await market.getByRole('button', { name: 'PTS', exact: true }).focus();
  await page.keyboard.press('Tab');
  await expect(market.getByRole('button', { name: 'REB', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(market.getByRole('button', { name: 'REB', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  // Every phone tap target is at least 44px tall.
  for (const button of await market.getByRole('button').all()) {
    expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(44);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  expect(consoleErrors).toEqual([]);
  expect(failedResponses).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('matchup-detail-narrow.png'), fullPage: true });
});

test('matchup exposes a truthful loading state before the fixture resolves', async ({
  page,
}, testInfo) => {
  await page.addInitScript(() => localStorage.setItem('courtai:e2e-authenticated', 'true'));
  await installApiContract(page, {
    '/api/games/matchup': async () => {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      return matchupPayload;
    },
  });
  await page.goto('/matchups/0022500584', { waitUntil: 'commit' });
  await expect(page.getByRole('status')).toHaveText('Loading matchup…');
  await page.screenshot({
    path: testInfo.outputPath('matchup-detail-loading.png'),
    fullPage: true,
  });
  await expect(page.getByRole('heading', { name: 'What BOS allows' })).toBeVisible();
});

test('matchup freshness ages cross named bars without refetching', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-15T12:00:00Z') });
  await page.addInitScript(() => localStorage.setItem('courtai:e2e-authenticated', 'true'));
  await installApiContract(page, {
    '/api/games/matchup': {
      ...matchupPayload,
      freshness: {
        ...matchupPayload.freshness,
        schedule: { status: 'fresh', retrieved_at: '2026-01-14T06:01:00Z' },
        // Underdog is read as often as the pool, one minute before the clock starts; PrizePicks
        // was read at 11:50 and hourly, so the backend keeps it fresh for 90 minutes.
        pool: {
          ...matchupPayload.freshness.pool,
          providers: {
            ...matchupPayload.freshness.pool.providers,
            underdog: { status: 'fresh', retrieved_at: '2026-01-15T11:59:00Z' },
          },
        },
      },
    },
  });
  let matchupRequests = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/games/matchup') matchupRequests += 1;
  });
  await page.goto('/matchups/0022500584');
  const summary = page.getByRole('region', { name: 'Matchup summary' });
  await expect(summary).toHaveText(/^\w{3} Jan 1[56] · \d{1,2}:30\s[AP]M$/);

  // 12:31: Underdog (read 12:00 minus one minute) is past 15m and warns with its own age; PrizePicks,
  // read 41 minutes ago, is inside its 90 and does not set the age. The schedule crossing 30h stays unsaid.
  await page.clock.runFor(31 * 60 * 1000);
  await expect(summary.getByText('Lines last read 32m ago.')).toHaveCSS('color', WARNING_COLOUR);
  await expect(summary).not.toContainText('41m');
  await expect(summary).not.toContainText('Schedule');

  // 13:21: PrizePicks is 91 minutes old, and now the oldest line that warns.
  await page.clock.runFor(50 * 60 * 1000);
  await expect(summary.getByText('Lines last read 2h ago.')).toHaveCSS('color', WARNING_COLOUR);
  expect(matchupRequests).toBe(1);
});

test('a matchup pool only PrizePicks has read holds its 90 minute bar without refetching', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-01-15T12:00:00Z') });
  await page.addInitScript(() => localStorage.setItem('courtai:e2e-authenticated', 'true'));
  // The fixture's pool names PrizePicks alone, read at 11:50.
  await installApiContract(page);
  let matchupRequests = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/games/matchup') matchupRequests += 1;
  });
  await page.goto('/matchups/0022500584');
  const summary = page.getByRole('region', { name: 'Matchup summary' });
  await expect(summary).toHaveText(/^\w{3} Jan 1[56] · \d{1,2}:30\s[AP]M$/);

  // 12:41: the only provider is 51 minutes old, past 15 and inside 90.
  await page.clock.runFor(41 * 60 * 1000);
  await expect(summary).not.toContainText('Lines last read');

  // 13:21: 91 minutes old.
  await page.clock.runFor(40 * 60 * 1000);
  await expect(summary.getByText('Lines last read 2h ago.')).toHaveCSS('color', WARNING_COLOUR);
  expect(matchupRequests).toBe(1);
});

test('@critical selection card supports selection, deep links, and tab flips without refetching', async ({
  authenticatedPage: page,
}, testInfo) => {
  await page.clock.setFixedTime(new Date('2026-01-15T12:00:00Z'));
  let selectionRequests = 0;
  const consoleErrors = [];
  const failedResponses = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('response', (response) => {
    if (response.status() >= 400) failedResponses.push(`${response.status()} ${response.url()}`);
  });
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/games/matchup/selection') selectionRequests += 1;
  });
  await page.goto('/matchups/0022500584?context=kept');
  await page
    .getByRole('article', { name: 'LeBron James player' })
    .getByRole('button', { name: 'Open selection card' })
    .click();
  await expect(page).toHaveURL(/context=kept.*player=2544|player=2544.*context=kept/);
  const sheetPts = page.getByRole('group', { name: 'Market' }).getByRole('button', { name: 'PTS' });
  await expect(sheetPts).toHaveAttribute('aria-pressed', 'true');
  // On a desktop the card stands in the right column in the sheet's place.
  const card = page.getByRole('dialog', { name: 'LeBron James' });
  await expect(card).toBeVisible();
  await expect(page.getByRole('heading', { name: 'What BOS allows' })).toBeHidden();
  await expect(
    page
      .getByRole('article', { name: 'LeBron James player' })
      .getByRole('button', { name: 'Selected' }),
  ).toHaveAttribute('aria-expanded', 'true');
  const tabs = card.getByRole('tablist', { name: 'Player or defense' });
  await expect(tabs.getByRole('tab')).toHaveText(['LeBron James', 'BOSdefense']);
  await expect(tabs.getByRole('tab', { name: 'LeBron James' })).toBeFocused();
  await expect(card.getByTitle('PTS Season Matchup Score')).toHaveText('+12.0%');
  await expect(card.getByRole('region', { name: 'Matchup Score' })).toContainText(
    'Where his PTS come from',
  );
  await expect(card.getByText('PTS · 25.4 avg')).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('selection-card-desktop.png'),
    fullPage: true,
  });

  // The Defense tab keeps the sheet one tap away, read against the defense he faces.
  await tabs.getByRole('tab', { name: 'BOS defense' }).click();
  await expect(card.getByRole('heading', { name: 'What BOS allows' })).toBeVisible();
  // The slices his diet leans on are the ones the card points at.
  await expect(card.getByRole('article', { name: 'Transition' })).toContainText('LeBron James 19%');
  await page.keyboard.press('ArrowLeft');
  await expect(tabs.getByRole('tab', { name: 'LeBron James' })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  await card
    .getByRole('group', { name: 'Selection log stat' })
    .getByRole('button', { name: 'PRA' })
    .click();
  const headToHead = card.getByRole('region', { name: 'Games vs this opponent' });
  await headToHead.getByText(/^vs BOS/).click();
  await expect(headToHead.getByRole('columnheader', { name: 'PRA' })).toBeVisible();
  await expect(headToHead.getByText('+0.102').first()).toBeVisible();
  expect(selectionRequests).toBe(1);

  await page.goBack();
  await expect(page).toHaveURL('/matchups/0022500584?context=kept');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.goForward();
  await expect(page).toHaveURL(/context=kept.*player=2544|player=2544.*context=kept/);
  await expect(card).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(
    page.getByRole('article', { name: 'LeBron James player' }).getByRole('button'),
  ).toBeFocused();
  // The page behind the card takes clicks again once it closes.
  await page.getByRole('button', { name: 'L15', exact: true }).click();
  await expect(page.getByRole('article', { name: 'Post up' })).toHaveCount(0);
  await expect(sheetPts).toHaveAttribute('aria-pressed', 'true');

  await page.goto('/matchups/0022500584?player=1630559');
  const austin = page.getByRole('dialog', { name: 'Austin Reaves' });
  await expect(austin.getByText('No games vs this opponent yet.')).toBeVisible();
  await expect(
    austin.getByText('No score components were computable for FG3A in Season.'),
  ).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('selection-empty-thin.png'), fullPage: true });

  // On a phone the card is a bottom sheet; × hands the page back.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/matchups/0022500584?player=2544');
  await expect(card).toBeVisible();
  const cardBox = await card.boundingBox();
  expect(cardBox.y + cardBox.height).toBeCloseTo(844, 0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.screenshot({ path: testInfo.outputPath('selection-card-narrow.png') });
  await card.getByRole('button', { name: 'Close player, back to the Defense Sheet' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).toHaveURL('/matchups/0022500584');
  expect(consoleErrors).toEqual([]);
  expect(failedResponses).toEqual([]);
});

test('the card’s line opens every source’s odds, the best marked only on the common line', async ({
  authenticatedPage: page,
}, testInfo) => {
  await page.clock.setFixedTime(new Date('2026-01-15T12:00:00Z'));
  await page.goto('/matchups/0022500584?player=2544');
  const card = page.getByRole('dialog', { name: 'LeBron James' });
  const lead = card.getByRole('button', { name: /sources$/ });
  await expect(lead).toHaveText('27.5O −110U −120MGPTS · 25.4 avg9 sources');
  await expect(lead).toHaveAttribute('aria-expanded', 'false');
  await expect(card.getByRole('table')).toHaveCount(0);

  await lead.click();
  await expect(lead).toHaveAttribute('aria-expanded', 'true');
  const table = card.getByRole('table', { name: 'PTS odds by source' });
  // Apps first, then the sportsbooks; a line other than 27.5 is boxed and never best.
  await expect(table.getByRole('row')).toHaveText([
    'BookLineOverUnder',
    'Apps',
    'PrizePicks27.5——',
    'Underdog26.5 (different line)-112-112',
    'Dabble27.5-122-122',
    'Polymarket27.5-110 best over-102 best under',
    'Sportsbooks',
    'FanDuel26.5 (different line)-135+110',
    'BetMGM27.5-110 best over-120',
    'BetRivers27.5-115-105',
    'DraftKings27.5-110 best over-115',
    'Caesars28.5 (different line)+105-125',
  ]);
  await expect(card.getByText(/^As of \d{2}:\d{2}$/)).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('odds-desktop.png') });

  // The table stays open across stats while his card is open.
  await card
    .getByRole('group', { name: 'Selection log stat' })
    .getByRole('button', { name: 'REB' })
    .click();
  await expect(card.getByRole('table', { name: 'REB odds by source' })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await card
    .getByRole('group', { name: 'Selection log stat' })
    .getByRole('button', { name: 'PTS' })
    .click();
  await expect(table).toBeVisible();
  expect(await table.evaluate((node) => node.scrollWidth <= node.parentElement.clientWidth)).toBe(
    true,
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.screenshot({ path: testInfo.outputPath('odds-phone.png') });

  // No app or book numbers Austin Reaves: his line is a dash with nothing to open.
  await page.goto('/matchups/0022500584?player=1630559');
  const austin = page.getByRole('dialog', { name: 'Austin Reaves' });
  await expect(austin.getByText(/^no line/)).toBeVisible();
  await expect(austin.getByRole('button', { name: /sources$/ })).toHaveCount(0);
});

test('selection clamps on a player switch, and the Defense tab reads the defense he faces', async ({
  authenticatedPage: page,
}, testInfo) => {
  let selectionRequests = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/games/matchup/selection') selectionRequests += 1;
  });
  await page.goto('/matchups/0022500584');
  await page
    .getByRole('article', { name: 'LeBron James player' })
    .getByRole('button', { name: 'Open selection card' })
    .click();
  const strip = page.getByRole('group', { name: 'Selection log stat' });
  await strip.getByRole('button', { name: 'PRA' }).click();
  await expect(strip.getByRole('button', { name: 'PRA' })).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page.getByRole('group', { name: 'Market' }).getByRole('button', { name: 'PTS' }),
  ).toHaveAttribute('aria-pressed', 'true');
  // His game-log bars follow the card's stat; a combo is the sum of its parts.
  await expect(page.getByRole('region', { name: 'Last 2 games, PRA' })).toBeVisible();
  expect(selectionRequests).toBe(1);
  await page.screenshot({
    path: testInfo.outputPath('selection-sheet-pts-card-pra.png'),
    fullPage: true,
  });
  await page.getByRole('button', { name: 'Close player, back to the Defense Sheet' }).click();
  await page
    .getByRole('article', { name: 'Austin Reaves player' })
    .getByRole('button', { name: 'Open selection card' })
    .click();
  await expect(page.getByRole('dialog', { name: 'Austin Reaves' })).toBeVisible();
  await expect(strip.getByRole('button', { name: 'PTS' })).toHaveAttribute('aria-pressed', 'true');
  expect(selectionRequests).toBe(2);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'LAL defense' }).click();
  await expect(page.getByRole('button', { name: 'LAL defense' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  // A link to his card under the other defense: his Defense tab turns it back.
  await page.goto('/matchups/0022500584?team=1610612747&player=1630559');
  const card = page.getByRole('dialog', { name: 'Austin Reaves' });
  await card.getByRole('tab', { name: 'BOS defense' }).click();
  await expect(card.getByRole('heading', { name: 'What BOS allows' })).toBeVisible();
  await expect(page).toHaveURL('/matchups/0022500584?player=1630559');
  await page.screenshot({
    path: testInfo.outputPath('selection-player-switch-defense-tab.png'),
    fullPage: true,
  });
});

test('Back from Game Logs returns to the Matchup settings, and Back again reopens the card', async ({
  authenticatedPage: page,
}) => {
  const settingsUrl = '/matchups/0022500584?team=1610612747&window=last15&deviation=2';
  const pressed = (group, name) =>
    expect(page.getByRole('group', { name: group }).getByRole('button', { name })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  await page.goto('/matchups/0022500584');
  await page.getByRole('button', { name: 'LAL defense' }).click();
  await page.getByRole('button', { name: 'L15', exact: true }).click();
  await page.getByRole('button', { name: 'At least 2 sigma' }).click();
  // The market is remembered on the device rather than in the link.
  await page.getByRole('group', { name: 'Market' }).getByRole('button', { name: 'REB' }).click();
  await expect(page).toHaveURL(settingsUrl);
  await page
    .getByRole('article', { name: 'Jayson Tatum player' })
    .getByRole('button', { name: 'Open selection card' })
    .click();
  await expect(page).toHaveURL(`${settingsUrl}&player=1628369`);
  await page.getByRole('button', { name: 'Close player, back to the Defense Sheet' }).click();
  await expect(page).toHaveURL(settingsUrl);

  await page.getByRole('link', { name: 'Jayson Tatum game logs' }).click();
  await expect(page).toHaveURL(/player_name=Jayson\+Tatum/);
  await page.goBack();

  await expect(page).toHaveURL(settingsUrl);
  await pressed('Defense team', 'LAL defense');
  await pressed('Stat window', 'L15');
  await pressed('Deviation filter', 'At least 2 sigma');
  await pressed('Market', 'REB');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Closing the card was its own entry, so one more Back reopens it.
  await page.goBack();
  await expect(page).toHaveURL(`${settingsUrl}&player=1628369`);
  await expect(page.getByRole('dialog', { name: 'Jayson Tatum' })).toBeVisible();
  await pressed('Market', 'REB');
});

test('selection request failure renders an honest handled error', async ({ page }, testInfo) => {
  await page.addInitScript(() => localStorage.setItem('courtai:e2e-authenticated', 'true'));
  await installApiContract(page, {
    '/api/games/matchup/selection': {
      status: 500,
      body: { error: { code: 'provider_unavailable' } },
    },
  });
  const failedResponses = [];
  page.on('response', (response) => {
    if (response.status() >= 400) failedResponses.push(`${response.status()} ${response.url()}`);
  });
  await page.goto('/matchups/0022500584?player=2544');
  await expect(page.getByRole('alert')).toContainText('Unable to load selection logs');
  await expect(page.getByText('Loading selection logs…')).toHaveCount(0);
  expect(failedResponses).toHaveLength(1);
  await page.screenshot({ path: testInfo.outputPath('selection-error.png'), fullPage: true });
});

/*
 * Capture is why a Defense Sheet row is worth reading twice: the row is the
 * evidence and the Target is the filter it implies. One journey follows that
 * from the row to the card the Targets page then holds, so the prefill, the
 * derived title, and the duplicate rule are all proved against the contract
 * rather than against the page's own idea of them.
 */
test('@critical a Defense Sheet row becomes a Target the Targets page then holds', async ({
  authenticatedPage: page,
}, testInfo) => {
  await page.clock.setFixedTime(new Date('2026-01-15T12:00:00Z'));
  // A Qualifier is written on the wire, not on the screen, so the journey reads
  // the bodies the page actually posted rather than only the titles they earned.
  const created = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/user/targets' && request.method() === 'POST')
      created.push(request.postDataJSON());
  });
  await installApiContract(page);
  await page.goto('/matchups/0022500584');
  await expect(page.getByRole('heading', { name: 'What BOS allows' })).toBeVisible();

  // Shot-zone attempts read on All rather than the opening PTS tab.
  await pickMarket(page, 'All');
  const rowAction = page.getByRole('button', { name: 'Save Restricted area as a Target' });
  // The save icon waits at the row's end until the row is hovered.
  await expect(rowAction).toHaveCSS('opacity', '0');
  await page.getByRole('article', { name: 'Restricted area' }).hover();
  await expect(rowAction).toHaveCSS('opacity', '1');
  await rowAction.click();

  // BOS owns the sheet, so BOS is the opponent and it is not up for editing.
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Opponent', { exact: true })).toBeVisible();
  await expect(dialog.getByRole('combobox', { name: 'Opponent', exact: true })).toHaveCount(0);
  await expect(dialog.getByLabel('Qualifier 1 diet base')).toHaveValue('shot_zones');
  await expect(dialog.getByLabel('Qualifier 1 slice')).toHaveValue('Restricted Area');
  await expect(
    dialog.getByRole('button', { name: 'At or above; switch to at or below' }),
  ).toBeVisible();
  // 20% is the league average this row is already being read against.
  await expect(dialog.getByLabel('Qualifier 1 threshold percent')).toHaveValue('20');
  await expect(dialog.getByText('BOS vs Restricted area ≥ 20%')).toBeVisible();
  // The Lab reads the prefilled draft beneath the form: BOS plays tonight and
  // nobody qualifying has faced them yet.
  await expect(dialog.getByText(/fit tonight vs BOS/)).toBeVisible();
  await expect(dialog.getByText('Nobody qualifying has faced BOS yet.')).toBeVisible();
  // The dialog is fixed to the viewport, so a full-page capture would show the
  // page it floats over; its fade is finished rather than waited out.
  await page.screenshot({
    path: testInfo.outputPath('matchup-capture.png'),
    animations: 'disabled',
  });

  // Closing hands the keyboard back to the row the capture started from.
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(rowAction).toBeFocused();

  // The prefill is a starting point: the threshold is the reader's to move.
  await rowAction.click();
  await setTargetThreshold(dialog, 26);
  await dialog.getByLabel('Why · optional').fill('Rim leaks against big lineups.');
  await dialog.getByRole('button', { name: 'Save Target' }).click();

  // The saved draft is the record, and opens on its own page under the title
  // the backend derived and stored.
  await expect(page).toHaveURL(/\/targets\/\d+$/);
  await expect(page.getByRole('heading', { name: 'BOS vs Restricted area ≥ 26%' })).toBeVisible();
  expect(created).toEqual([
    {
      opponent: 'BOS',
      note: 'Rim leaks against big lineups.',
      qualifiers: [
        {
          base: 'shot_zones',
          slice_key: 'Restricted Area',
          comparator: 'at_or_above',
          threshold: 0.26,
        },
      ],
    },
  ]);

  // The same row saved again is the duplicate the account already holds.
  // The market is remembered, so the page reopens on All.
  await page.goto('/matchups/0022500584');
  await rowAction.click();
  await setTargetThreshold(dialog, 26);
  await dialog.getByRole('button', { name: 'Save Target' }).click();
  await expect(dialog.getByRole('alert')).toContainText('You already have that Target for BOS.');
  await expect(dialog.getByLabel('Qualifier 1 threshold percent')).toHaveValue('26');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // A slice on a different base captures just as readily. Its league average is
  // 9.25%, so the prefill is the whole percent rather than the raw share, and
  // the backend spells this slice differently from the page: the confirmation
  // and the card both have to read the stored title, not the local preview.
  await page.getByRole('button', { name: 'Save Transition as a Target' }).click();
  await expect(dialog.getByLabel('Qualifier 1 diet base')).toHaveValue('play_types');
  await expect(dialog.getByLabel('Qualifier 1 threshold percent')).toHaveValue('9');
  await expect(dialog.getByText('BOS vs Transition ≥ 9%')).toBeVisible();
  await dialog.getByRole('button', { name: 'Save Target' }).click();
  await expect(page).toHaveURL(/\/targets\/\d+$/);
  await expect(page.getByRole('heading', { name: 'BOS vs Transition offense ≥ 9%' })).toBeVisible();
  expect(created[created.length - 1]).toEqual({
    opponent: 'BOS',
    note: '',
    qualifiers: [
      {
        base: 'play_types',
        slice_key: 'Transition',
        comparator: 'at_or_above',
        threshold: 0.09,
      },
    ],
  });
  await page.getByRole('link', { name: '← All Targets' }).click();

  await expect(page).toHaveURL('/targets');
  await expect(page.getByText('2 Targets active today')).toBeVisible();
  const card = page.getByRole('article', { name: 'BOS vs Restricted area ≥ 26%' });
  await expect(card).toBeVisible();
  await expect(card).toContainText('Rim leaks against big lineups.');
  await expect(page.getByRole('article', { name: 'BOS vs Transition offense ≥ 9%' })).toBeVisible();
});

test('capture stays reachable and the sheet stays unscrolled at a phone width', async ({
  authenticatedPage: page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installApiContract(page);
  await page.goto('/matchups/0022500584');
  await expect(page.getByRole('heading', { name: 'What BOS allows' })).toBeVisible();

  await pickMarket(page, 'All');
  const save = page.getByRole('button', { name: 'Save Restricted area as a Target' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

  await save.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Qualifier 1 threshold percent')).toHaveValue('20');
  await expect(dialog.getByText(/fit tonight vs BOS/)).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('matchup-capture-narrow.png'),
    animations: 'disabled',
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test('on a phone the card is modal: capture rises above it, Escape closes the top layer, Tab stays inside', async ({
  authenticatedPage: page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installApiContract(page);
  await page.goto('/matchups/0022500584');
  const row = page
    .getByRole('article', { name: 'LeBron James player' })
    .getByRole('button', { name: 'Open selection card' });
  await row.click();
  const card = page.getByRole('dialog', { name: 'LeBron James' });
  const playerTab = card.getByRole('tab', { name: 'LeBron James' });
  await expect(playerTab).toBeFocused();

  // Shift+Tab from the first stop wraps to the last one in the card, never the dimmed page.
  await page.keyboard.press('Shift+Tab');
  expect(await card.evaluate((node) => node.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Tab');
  await expect(playerTab).toBeFocused();

  // The capture raised from the card's Defense tab takes pointer input above it.
  await card.getByRole('tab', { name: 'BOS defense' }).click();
  await card.getByRole('button', { name: 'Save Transition as a Target' }).click();
  const capture = page.getByRole('dialog', { name: 'Save as Target' });
  const threshold = capture.getByRole('slider', { name: 'Qualifier 1 threshold percent' });
  await threshold.click({ timeout: 2000 });
  await expect(threshold).toBeFocused();
  // Nothing from the sheet covers any part of the capture.
  const covered = await capture.locator('.modal-content').evaluate((content) => {
    const box = content.getBoundingClientRect();
    const points = [];
    for (let x = 0.1; x < 1; x += 0.2)
      for (let y = 0.05; y < 1; y += 0.1)
        points.push([box.left + box.width * x, box.top + box.height * y]);
    return points.filter(
      ([x, y]) => y < window.innerHeight && !content.contains(document.elementFromPoint(x, y)),
    ).length;
  });
  expect(covered).toBe(0);

  // Escape closes the capture alone; a second Escape closes the card and hands focus back.
  await page.keyboard.press('Escape');
  await expect(capture).toHaveCount(0);
  await expect(card).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
  await expect(row).toBeFocused();
});

const insideInert = (locator) => locator.evaluate((node) => node.closest('[inert]') !== null);

test('on a phone the open sheet hides the page behind it from assistive technology until it closes', async ({
  authenticatedPage: page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installApiContract(page);
  await page.goto('/matchups/0022500584');
  const row = page
    .getByRole('article', { name: 'LeBron James player' })
    .getByRole('button', { name: 'Open selection card' });
  const rail = page.getByRole('article', { name: 'LeBron James player' });
  const nav = page.getByRole('navigation', { name: 'Primary' });
  await row.click();
  const card = page.getByRole('dialog', { name: 'LeBron James' });
  await expect(card).toHaveAttribute('aria-modal', 'true');
  expect(await insideInert(rail)).toBe(true);
  expect(await insideInert(nav)).toBe(true);
  expect(await insideInert(card)).toBe(false);

  // Widening to a desktop turns the sheet into a side panel beside a live page.
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(card).not.toHaveAttribute('aria-modal', 'true');
  expect(await insideInert(rail)).toBe(false);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(card).toHaveAttribute('aria-modal', 'true');

  // A tap on the dimmed page above the sheet closes it.
  await page.locator('.card-scrim').click({ position: { x: 195, y: 20 } });
  await expect(card).toHaveCount(0);
  expect(await insideInert(rail)).toBe(false);
  expect(await insideInert(nav)).toBe(false);
  await expect(row).toBeFocused();
});

test('on a desktop the card is a side panel and Tab moves on past it', async ({
  authenticatedPage: page,
}) => {
  await installApiContract(page);
  await page.goto('/matchups/0022500584?player=2544');
  const card = page.getByRole('dialog', { name: 'LeBron James' });
  await expect(card.getByRole('tab', { name: 'LeBron James' })).toBeFocused();
  await expect(card).not.toHaveAttribute('aria-modal', 'true');
  expect(await insideInert(page.getByRole('navigation', { name: 'Primary' }))).toBe(false);
  expect(await insideInert(page.getByRole('article', { name: 'LeBron James player' }))).toBe(false);
  await page.keyboard.press('Shift+Tab');
  expect(await card.evaluate((node) => node.contains(document.activeElement))).toBe(false);
});

/*
 * What the sheet looks like is CSS, which jsdom does not apply, so these read
 * computed styles in the browser (crf04/statsplus#179 AC 9, 13, 15, 17, 18).
 */
const withMakesBesideAttempts = () => {
  const candidate = JSON.parse(JSON.stringify(matchupPayload));
  candidate.teams
    .find((team) => team.tricode === 'BOS')
    .defense_sheet.shot_zones.push({
      key: 'Restricted Area:FGM',
      label: 'Restricted Area FGM',
      markets: ['PTS', 'PA', 'PR', 'PRA'],
      season: { allowed_per_48: 14, percent_vs_league_average: 6, sigma_deviation: 1.2, rank: 22 },
      last_15: { allowed_per_48: 13, percent_vs_league_average: 4, sigma_deviation: 1.1, rank: 20 },
    });
  candidate.league.defense_sheet.shot_zones.push({
    key: 'Restricted Area:FGM',
    season: { average_allowed_per_48: 13.2, sigma: 1 },
    last_15: { average_allowed_per_48: 12.5, sigma: 1 },
  });
  return candidate;
};

test('the sheet shows both measures at full strength, draws no category boxes and reads at the larger type', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-01-15T12:00:00Z'));
  await page.addInitScript(() => localStorage.setItem('courtai:e2e-authenticated', 'true'));
  await installApiContract(page, { '/api/games/matchup': withMakesBesideAttempts() });
  await page.goto('/matchups/0022500584');

  // On PTS the makes are in the stat; the attempts beside them are not, and read just as strongly.
  const restricted = page.getByRole('article', { name: 'Restricted area' });
  await expect(restricted.getByTitle(/per 48/)).toHaveCount(2);
  const [attempts, makes] = await restricted.getByTitle(/per 48/).all();
  const opacity = async (locator) =>
    Number(await locator.evaluate((node) => getComputedStyle(node).opacity));
  expect(await opacity(attempts)).toBe(1);
  expect(await opacity(makes)).toBe(1);

  // A category is a label and a rule, not a box.
  const category = page.getByRole('region', { name: 'Shot zones' });
  const box = await category.evaluate((node) => {
    const style = getComputedStyle(node);
    return [
      style.borderTopWidth,
      style.borderRightWidth,
      style.borderBottomWidth,
      style.borderLeftWidth,
      style.backgroundColor,
    ];
  });
  expect(box).toEqual(['0px', '0px', '0px', '0px', 'rgba(0, 0, 0, 0)']);

  // Body text is at least 15% larger than the 0.68rem (10.88px) an injury
  // entry once read at.
  const fontSize = async (locator) =>
    Number.parseFloat(await locator.evaluate((node) => getComputedStyle(node).fontSize));
  expect(await fontSize(page.getByRole('button', { name: /^Injuries · / }))).toBeGreaterThanOrEqual(
    10.88 * 1.15,
  );
});

test.describe('on a touch screen', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the save icon shows without hover and the page does not scroll sideways', async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date('2026-01-15T12:00:00Z'));
    await page.addInitScript(() => localStorage.setItem('courtai:e2e-authenticated', 'true'));
    await installApiContract(page, { '/api/games/matchup': withMakesBesideAttempts() });
    await page.goto('/matchups/0022500584');

    expect(await page.evaluate(() => matchMedia('(hover: none)').matches)).toBe(true);
    const save = page.getByRole('button', { name: 'Save Restricted area as a Target' });
    const opacity = Number(await save.evaluate((node) => getComputedStyle(node).opacity));
    expect(opacity).toBeGreaterThan(0.5);
    for (const stat of ['PTS', 'All']) {
      await pickMarket(page, stat, { tap: true });
      // A mobile browser widens its layout viewport to fit overflow, so the
      // page is held to the 390 px screen itself rather than to innerWidth.
      const widths = await page.evaluate(() => [
        window.innerWidth,
        document.documentElement.scrollWidth,
      ]);
      expect(widths).toEqual([390, 390]);
    }
  });
});

test('a rank marker sits along its fewest-to-most track by rank', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-01-15T12:00:00Z'));
  await page.addInitScript(() => localStorage.setItem('courtai:e2e-authenticated', 'true'));
  await installApiContract(page);
  await page.goto('/matchups/0022500584');
  await pickMarket(page, 'All');

  // Rank 1 is the track's left end and rank 30 its right end.
  for (const [slice, rank] of [
    ['Above-the-break 3s', 3],
    ['At the rim', 28],
  ]) {
    const track = page.getByRole('article', { name: slice }).getByRole('img');
    await expect(track).toHaveAccessibleName(new RegExp(`^Rank ${rank} of 30`));
    const [trackBox, markerBox] = await Promise.all([
      track.boundingBox(),
      track.locator('i').boundingBox(),
    ]);
    const centre = markerBox.x + markerBox.width / 2;
    const expected = trackBox.x + ((rank - 1) / 29) * trackBox.width;
    expect(Math.abs(centre - expected)).toBeLessThan(2);
  }
});

// A Rotation Player (crf04/statsplus#459): listed for his recent minutes with
// no line in CourtAI's books, so his card loads no Matchup Selection.
test('a Rotation Player is listed with no line and opens without a Selection request', async ({
  page,
}, testInfo) => {
  await page.clock.setFixedTime(new Date('2026-01-15T12:00:00Z'));
  await page.addInitScript(() => localStorage.setItem('courtai:e2e-authenticated', 'true'));
  const candidate = JSON.parse(JSON.stringify(matchupPayload));
  const lebron = candidate.players.find((player) => player.canonical_id === 2544);
  candidate.players.push({
    canonical_id: 1001,
    name: 'Rotation Guy',
    team_id: lebron.team_id,
    tricode: lebron.tricode,
    player_source: 'rotation',
    stat_categories: [],
    focal_game_line: null,
    posted_markets: [],
    provenance: {},
    lines: {},
    line_prices: {},
    book_lines: {},
    season_scoring: 5,
    last_five_games: [
      {
        game_id: '0022500577',
        game_date: '2026-01-13',
        matchup: 'LAL vs. UTA',
        minutes: 12,
        stats: {},
      },
    ],
    season_averages: {},
    last_10_minutes: [12, 14],
    diet_shares: lebron.diet_shares,
    injury_badge_ref: null,
    scores: lebron.scores,
  });
  let selectionRequests = 0;
  const consoleErrors = [];
  const failedResponses = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('response', (response) => {
    if (response.status() >= 400) failedResponses.push(`${response.status()} ${response.url()}`);
  });
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/games/matchup/selection') selectionRequests += 1;
  });
  await installApiContract(page, { '/api/games/matchup': candidate });

  await page.goto('/matchups/0022500584');
  const rail = page.getByRole('complementary', { name: 'Players' });
  const row = rail.getByRole('article', { name: 'Rotation Guy player' });
  await expect(row.getByTitle('No line in CourtAI’s books')).toHaveText('no line');
  await pickMarket(page, 'STL');
  await expect(row.getByTitle('No line in CourtAI’s books')).toBeVisible();

  await row.getByRole('button', { name: 'Open selection card' }).click();
  const card = page.getByRole('dialog', { name: 'Rotation Guy' });
  await expect(card.getByText(/^no line/)).toBeVisible();
  await expect(card.getByTitle('STL Season Matchup Score')).toBeVisible();
  await expect(card.getByRole('alert')).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('matchup-rotation-player-card.png') });
  await card.getByRole('button', { name: 'Close player, back to the Defense Sheet' }).click();

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(row.getByTitle('No line in CourtAI’s books')).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
  await page.screenshot({
    path: testInfo.outputPath('matchup-rotation-player-phone.png'),
    fullPage: true,
  });
  expect(selectionRequests).toBe(0);
  expect(consoleErrors).toEqual([]);
  expect(failedResponses).toEqual([]);
});
