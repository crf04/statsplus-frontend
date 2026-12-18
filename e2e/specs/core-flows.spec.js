import {
  averages,
  curryGameLogs,
  E2E_AUTH_STORAGE_KEY,
  expect,
  gameLogs,
  installApiContract,
  RATE_LIMITED,
} from '../fixtures/courtai';
import { test } from '../fixtures/deployedSmoke';

// The signed-in landing reads the ladder rungs' Game Logs (all Jalen Johnson) on
// its own; request-seam assertions count only the Log Workspace's requests.
const isWorkspaceGameLogs = (requestUrl) => {
  const url = new URL(requestUrl);
  return (
    url.pathname === '/api/games/game_logs' &&
    url.searchParams.get('player_name') !== 'Jalen Johnson'
  );
};

const productionBackendOrigin = 'https://statsplus-backend-production.up.railway.app';

test('@smoke public landing page explains how to authenticate', async ({ deployedPage: page }) => {
  const rawBypassHeaders = [];
  page.on('request', (request) => {
    const headers = request.headers();
    if (headers['x-vercel-protection-bypass'] || headers['x-vercel-set-bypass-cookie']) {
      rawBypassHeaders.push(request.url());
    }
  });
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Ask the box score' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
  await expect(page.getByRole('textbox')).toBeEnabled();
  expect(rawBypassHeaders).toHaveLength(0);
});

test('@smoke deployed Matchups shell and deep links resolve', async ({ deployedPage: page }) => {
  await page.goto('/matchups');
  await expect(page.getByRole('heading', { name: 'Sign in to view the slate' })).toBeVisible();

  await page.goto('/matchups/0022500584');
  await expect(page.getByRole('heading', { name: 'Sign in to view this matchup' })).toBeVisible();

  const bundledAssetUrls = await page
    .locator('script[src], link[rel="modulepreload"][href]')
    .evaluateAll((elements) =>
      elements
        .map((element) => element.src || element.href)
        .filter((url) => new URL(url).origin === window.location.origin),
    );
  expect(bundledAssetUrls.length).toBeGreaterThan(0);

  const bundledAssets = await Promise.all(
    bundledAssetUrls.map((url) => page.request.get(url).then((response) => response.text())),
  );
  expect(bundledAssets.length).toBeGreaterThan(0);
  expect(bundledAssets.join('\n')).not.toContain(productionBackendOrigin);
});

test('@smoke production Matchup API routing reaches authenticated backend', async ({ request }) => {
  test.skip(!process.env.E2E_BASE_URL, 'Only meaningful against a deployed environment.');
  test.skip(
    process.env.E2E_PROTECTED_PREVIEW === 'true',
    'Production-only check avoids forwarding the protected-preview cookie through the proxy.',
  );

  const response = await request.get(
    new URL('/api/games/matchup?game_id=0022500584', process.env.E2E_BASE_URL).href,
  );

  expect(response.status()).toBe(401);
  expect(response.headers()['content-type']).toContain('application/json');
  await expect(response.json()).resolves.toMatchObject({
    error: { code: 'authentication_required' },
  });
});

// Release Check (crf04/statsplus#249). The checks below run logged out against a
// deployed frontend (E2E_BASE_URL), the API it serves (E2E_API_BASE_URL) and the
// MCP server (E2E_MCP_BASE_URL). They only read: the deployedPage fixture aborts
// any non-GET browser request, and the one POST, an unauthenticated /mcp call, is
// refused by the server before it acts.
const apiBaseUrl = () =>
  process.env.E2E_API_BASE_URL || 'https://statsplus-backend-production.up.railway.app';
const mcpBaseUrl = () => process.env.E2E_MCP_BASE_URL || 'https://mcp.courtai.app';

const requireDeployedTarget = () =>
  test.skip(!process.env.E2E_BASE_URL, 'The Release Check needs a deployed frontend.');

const getJson = async (request, url) => {
  const response = await request.get(url);
  expect(response.status(), url).toBe(200);
  return response.json();
};

// The public home reads the Slate and its Edges anonymously, and which day it asks
// for is the page's business. The check records the responses the page itself
// fetches and asserts what it rendered against exactly those bodies.
const openPublicHome = async (page, request) => {
  const bodies = { slate: [], edges: [] };
  page.on('response', (response) => {
    const { pathname } = new URL(response.url());
    const kind =
      pathname === '/api/games/slate'
        ? 'slate'
        : pathname === '/api/games/slate/edges'
          ? 'edges'
          : null;
    if (kind && response.ok()) {
      const { pathname: path, search } = new URL(response.url());
      bodies[kind].push({ target: `${path}${search}`, body: response.json() });
    }
  });
  await page.goto('/');
  await page.waitForLoadState('networkidle');

  expect(bodies.slate.length, 'the page fetched the Slate').toBeGreaterThan(0);
  expect(bodies.edges.length, 'the page fetched the Slate edges').toBeGreaterThan(0);
  // The last response is the one the page settled on (a fallback may follow an empty day).
  const { target: slateTarget, body: slateBody } = bodies.slate.at(-1);
  const { target: edgesTarget, body: edgesBody } = bodies.edges.at(-1);
  const slate = await slateBody;
  const edges = await edgesBody;

  // Tie the frontend under test to the configured API: the same requests, sent
  // to E2E_API_BASE_URL, must answer 200 with the same games and edge effects.
  const replayedSlate = await getJson(request, `${apiBaseUrl()}${slateTarget}`);
  const replayedEdges = await getJson(request, `${apiBaseUrl()}${edgesTarget}`);
  const gameIds = (body) => body.games.map((game) => game.game_id).sort();
  expect(gameIds(replayedSlate), 'the configured API serves the page its games').toEqual(
    gameIds(slate),
  );
  const effectsByGame = (body) =>
    Object.fromEntries(
      body.games
        .map((game) => [game.game_id, edgeRows(game).map(({ name, value }) => [name, value])])
        .sort(([a], [b]) => (a < b ? -1 : 1)),
    );
  expect(effectsByGame(replayedEdges), 'the configured API serves the page its edges').toEqual(
    effectsByGame(edges),
  );
  // What the page rendered its games from names the same teams the configured API names
  // (in the compatibility Release Check the page reads from that API, so a team change
  // the production frontend cannot render is seen here).
  const teamsByGame = (body) =>
    Object.fromEntries(
      body.games
        .map((game) => [game.game_id, [game.away_team.tricode, game.home_team.tricode]])
        .sort(([a], [b]) => (a < b ? -1 : 1)),
    );
  expect(teamsByGame(replayedSlate), 'the configured API names the page its teams').toEqual(
    teamsByGame(slate),
  );
  expect(slate.games.length, 'the page was served at least one game').toBeGreaterThan(0);
  const slateGame = (id) => slate.games.find((game) => game.game_id === id);
  const edgeGames = edges.games.filter(
    (game) => edgeRows(game).length > 0 && slateGame(game.game_id),
  );
  return { slate, edgeGames, slateGame };
};

// A game's Matchup effects: the leaders across stats when the backend sends
// them (crf04/statsplus#470), otherwise the PTS effects.
const edgeRows = (game) => game.leaders ?? game.effects;

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Mirrors src/home/homeFormat.js lastName: the surname, keeping a suffix.
const lastName = (name) => {
  const parts = name.split(' ');
  let surname = parts.length - 1;
  while (surname > 0 && ['Jr.', 'Sr.', 'II', 'III', 'IV'].includes(parts[surname])) surname -= 1;
  return parts.slice(surname).join(' ');
};

test('@smoke public home ticker renders the games and team columns the page was served', async ({
  deployedPage: page,
  request,
}) => {
  requireDeployedTarget();
  const { slate } = await openPublicHome(page, request);

  // Each team heads its own column: its posted-line count when known, then its
  // injured regulars, "No one out" for an empty report, nothing for none
  // (crf04/statsplus#565). A backend that sends neither field shows neither.
  for (const game of slate.games) {
    const cell = page.locator(`a[href="/matchups/${game.game_id}"]`);
    await expect(cell).toBeVisible();
    const columns = cell.locator('.home-tick-team');
    await expect(columns).toHaveCount(2);
    for (const [index, team] of [game.away_team, game.home_team].entries()) {
      const column = columns.nth(index);
      await expect(column.locator('.team-badge')).toHaveText(team.tricode);
      const count = column.locator('.home-tick-count');
      if (Number.isInteger(team.posted_player_count)) {
        await expect(count).toHaveText(String(team.posted_player_count));
      } else {
        await expect(count).toHaveCount(0);
      }
      const injured = Array.isArray(team.injured) ? team.injured : [];
      await expect(column.locator('.home-tick-injured li')).toHaveText(
        injured.map(({ name }) => new RegExp(`${escapeRegExp(lastName(name))}$`)),
      );
      await expect(column.getByText('No one out')).toHaveCount(
        Array.isArray(team.injured) && team.injured.length === 0 ? 1 : 0,
      );
    }
  }
  // The ticker shows no Matchup Score rows.
  await expect(page.locator('.home-ticker')).not.toContainText('%');
});

test('@smoke Matchup deep links from the Slate resolve and their data is served', async ({
  deployedPage: page,
  request,
}) => {
  requireDeployedTarget();
  const { slate, edgeGames } = await openPublicHome(page, request);
  const gameId = (edgeGames[0] ?? slate.games[0]).game_id;

  // A Matchup is a signed-in read: logged out, the real route answers with its
  // sign-in gate (not the landing redirect or a blank page) and the API answers
  // for that game with the stable authentication error, not a 404 or a 5xx.
  await page.locator(`a[href="/matchups/${gameId}"]`).click();
  await expect(page).toHaveURL(new RegExp(`/matchups/${gameId}$`));
  await expect(page.getByRole('heading', { name: 'Sign in to view this matchup' })).toBeVisible();

  const response = await request.get(`${apiBaseUrl()}/api/games/matchup?game_id=${gameId}`);
  expect(response.status()).toBe(401);
  await expect(response.json()).resolves.toMatchObject({
    error: { code: 'authentication_required' },
  });
});

test('@smoke MCP serves OAuth authorization-server metadata for its own issuer', async ({
  request,
}) => {
  requireDeployedTarget();
  const mcp = new URL(mcpBaseUrl());
  const metadata = await getJson(request, `${mcp.origin}/.well-known/oauth-authorization-server`);

  // The server emits its issuer with a trailing slash; nothing else is accepted.
  expect(metadata.issuer).toBe(`${mcp.origin}/`);
  expect(metadata.authorization_endpoint).toBe(`${mcp.origin}/authorize`);
  expect(metadata.token_endpoint).toBe(`${mcp.origin}/token`);
});

test('@smoke MCP rejects an unauthenticated /mcp request with the protected-resource challenge', async ({
  request,
}) => {
  requireDeployedTarget();
  const mcp = new URL(mcpBaseUrl());
  const response = await request.post(`${mcp.origin}/mcp`, { data: {} });

  expect(response.status()).toBe(401);
  const challenge = response.headers()['www-authenticate'] ?? '';
  expect(challenge).toMatch(/^Bearer /);
  const resourceMetadata = /resource_metadata="([^"]+)"/.exec(challenge)?.[1];
  expect(resourceMetadata).toBe(`${mcp.origin}/.well-known/oauth-protected-resource/mcp`);
  const protectedResource = await getJson(request, resourceMetadata);
  expect(protectedResource.resource).toBe(`${mcp.origin}/mcp`);
});

test('@critical the development auth adapter unlocks the search seam', async ({ page }) => {
  await installApiContract(page);
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Ask the box score' })).toBeVisible();
  await page.getByRole('button', { name: 'Sign in with Google' }).click();
  await expect(page.getByRole('textbox')).toBeEnabled();
  await expect(page.getByText('CourtAI Test User')).toBeVisible();
});

test('@critical natural-language search renders results and returns to search', async ({
  authenticatedPage: page,
}) => {
  await page.goto('/');

  const query = 'LeBron James last 10 games';
  await page.getByRole('textbox').fill(query);
  await page.getByRole('textbox').press('Enter');

  await expect(page.getByRole('heading', { name: 'LeBron James', exact: true })).toBeVisible();
  await expect(page.getByText(`"${query}"`)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: '31', exact: true })).toBeVisible();

  // The prose was scaffolding. The Filter Set it resolved to is the artifact
  // worth keeping, so it goes in the address bar; the prose does not.
  await expect(page).toHaveURL(/player_name=LeBron\+James/);
  await expect(page).toHaveURL(/game_filter=10/);
  expect(new URL(page.url()).searchParams.has('query')).toBe(false);

  await page.getByRole('button', { name: 'Back to search' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: 'Ask the box score' })).toBeVisible();
  await expect(page.getByRole('textbox')).toHaveValue('');
});

test('@critical a shared link reproduces a prose query with no language model', async ({
  authenticatedPage: page,
}) => {
  const parserCalls = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/nl-query') parserCalls.push(request.url());
  });

  await page.goto('/');
  await page.getByRole('textbox').fill('LeBron James last 10 games');
  await page.getByRole('textbox').press('Enter');
  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();
  await expect(page).toHaveURL(/player_name=/);

  // What the sender is looking at, opened by someone else.
  const shared = new URL(page.url());
  await page.goto('/');
  parserCalls.length = 0;
  await page.goto(shared.pathname + shared.search);

  await expect(page.getByRole('heading', { name: 'LeBron James', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: '31', exact: true })).toBeVisible();
  expect(parserCalls).toHaveLength(0);
});

test('@critical Back undoes the last filter change', async ({ authenticatedPage: page }) => {
  const gameLogRequests = [];
  // Make the two Filter Sets observably different at the HTTP seam.
  await page.route('**/api/games/game_logs*', async (route) => {
    const url = new URL(route.request().url());
    gameLogRequests.push(url);
    await route.fulfill({
      json: {
        game_logs: url.searchParams.get('game_filter') === '1' ? gameLogs.slice(0, 1) : gameLogs,
        averages: [averages],
        season_averages: [averages],
        next_game: 'Atlanta Hawks',
      },
    });
  });

  await page.goto('/?player_name=LeBron+James');
  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: '27', exact: true })).toBeVisible();

  if (await page.getByRole('button', { name: 'Done', exact: true }).isVisible())
    await page.getByRole('button', { name: 'Done', exact: true }).click();
  if (!(await page.getByLabel('Last N games', { exact: true }).isVisible()))
    await page.getByTestId('filter-panel').getByRole('button', { name: '+ Last N' }).click();
  await page.getByLabel('Last N games', { exact: true }).fill('1');
  await page.getByRole('button', { name: /^Apply/ }).click();
  await expect(page).toHaveURL(/game_filter=1/);
  await expect(page.getByText('GAMES <= 1').first()).toBeVisible();
  await expect(page.getByRole('cell', { name: '31', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: '27', exact: true })).toHaveCount(0);
  expect(gameLogRequests.at(-1).searchParams.get('game_filter')).toBe('1');
  const requestsBeforeBack = gameLogRequests.length;

  await page.goBack();
  await expect(page).not.toHaveURL(/game_filter/);
  await expect(page).toHaveURL(/player_name=LeBron\+James/);
  // Cached navigation must restore the table as well as its URL and badges.
  await expect(page.getByRole('cell', { name: '27', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: '31', exact: true })).toBeVisible();
  await expect(page.getByText('GAMES <= 1')).toHaveCount(0);
  expect(gameLogRequests).toHaveLength(requestsBeforeBack);
});

test('@critical leaving is one action however many filters were applied', async ({
  authenticatedPage: page,
}) => {
  await page.goto('/?player_name=LeBron+James');
  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();

  for (const games of ['9', '8', '7']) {
    if (await page.getByRole('button', { name: 'Done', exact: true }).isVisible())
      await page.getByRole('button', { name: 'Done', exact: true }).click();
    if (!(await page.getByLabel('Last N games', { exact: true }).isVisible()))
      await page.getByTestId('filter-panel').getByRole('button', { name: '+ Last N' }).click();
    await page.getByLabel('Last N games', { exact: true }).fill(games);
    await page.getByRole('button', { name: /^Apply/ }).click();
    await expect(page).toHaveURL(new RegExp(`game_filter=${games}`));
    // The Workspace hides whole until the applied Filter Set's game logs
    // arrive; read the panel again only once it is back.
    await expect(page.getByText(`GAMES <= ${games}`).first()).toBeVisible();
  }

  await page.getByRole('button', { name: 'Back to search' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: 'Ask the box score' })).toBeVisible();
});

test('a season the panel cannot express survives an unrelated apply', async ({
  authenticatedPage: page,
}) => {
  const gameLogRequests = [];
  page.on('request', (request) => {
    if (isWorkspaceGameLogs(request.url())) {
      gameLogRequests.push(request.url());
    }
  });

  await page.goto('/?player_name=LeBron+James&season_filter=2023-24');
  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();

  if (await page.getByRole('button', { name: 'Done', exact: true }).isVisible())
    await page.getByRole('button', { name: 'Done', exact: true }).click();
  if (!(await page.getByLabel('Last N games', { exact: true }).isVisible()))
    await page.getByTestId('filter-panel').getByRole('button', { name: '+ Last N' }).click();
  await page.getByLabel('Last N games', { exact: true }).fill('5');
  // Observe the initial game-log read before Apply.
  await expect.poll(() => gameLogRequests.length).toBe(1);
  const requestsBeforeApply = gameLogRequests.length;
  await page.getByRole('button', { name: /^Apply/ }).click();

  await expect(page).toHaveURL(/season_filter=2023-24/);
  // Observe the new Apply request without constraining unrelated defaults.
  await expect.poll(() => gameLogRequests.length).toBe(requestsBeforeApply + 1);
  const applied = new URL(gameLogRequests[requestsBeforeApply]).searchParams;
  expect(applied.get('player_name')).toBe('LeBron James');
  expect(applied.get('season_filter')).toBe('2023-24');
  expect(applied.get('game_filter')).toBe('5');
  // Untouched controls stay absent so the API applies its own defaults.
  expect(applied.has('minutes_filter')).toBe(false);
  expect(applied.has('location_filter')).toBe(false);
});

test('@critical the query reference is linkable and hands an example back to search', async ({
  authenticatedPage: page,
}) => {
  await page.goto('/');

  await page.getByRole('link', { name: 'All filters' }).click();
  await expect(page).toHaveURL(/\/help$/);
  await expect(page.getByRole('heading', { name: 'Query reference' })).toBeVisible();
  await expect(page.getByRole('rowheader', { name: 'Less Than 10 ft' })).toBeVisible();

  // The reference survives a reload because it is a route, not an overlay.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Query reference' })).toBeVisible();

  const example = 'Giannis games at home with 10+ FGA playing 30+ minutes';
  await page.getByRole('link', { name: example }).click();
  await expect(page.getByRole('heading', { name: 'Ask the box score' })).toBeVisible();
  await expect(page.getByRole('textbox')).toHaveValue(example);
});

test('@critical consulting the reference does not discard a half-typed query', async ({
  authenticatedPage: page,
}) => {
  await page.goto('/');

  const draft = 'Luka last 10 games';
  await page.getByRole('textbox').fill(draft);
  await page.getByRole('link', { name: 'All filters' }).click();

  await expect(page.getByRole('heading', { name: 'Query reference' })).toBeFocused();

  await page.getByRole('link', { name: 'Back to search' }).click();
  await expect(page.getByRole('textbox')).toHaveValue(draft);

  // The browser's own Back button has to restore it too, not just our link.
  await page.getByRole('link', { name: 'All filters' }).click();
  await expect(page.getByRole('heading', { name: 'Query reference' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('textbox')).toHaveValue(draft);
});

test('the landing help and reference stay usable at a narrow viewport', async ({
  authenticatedPage: page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/');

  await page.getByRole('button', { name: /Narrow it down/ }).click();
  await expect(page.getByRole('textbox')).toHaveValue('Jalen Johnson this year without Trae Young');

  const overflowsHorizontally = () =>
    page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);

  expect(await overflowsHorizontally()).toBe(false);

  await page.getByRole('link', { name: 'All filters' }).click();
  await expect(page.getByRole('rowheader', { name: 'P&R Roll-Man Points' })).toBeVisible();
  expect(await overflowsHorizontally()).toBe(false);
});

test('the Log Workspace fits a phone and every control stays tappable', async ({
  authenticatedPage: page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?player_name=LeBron+James&game_filter=10');
  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Per 36 Minutes Comparison' })).toBeVisible();

  // The wide game-logs table scrolls inside its own container rather than
  // widening the page.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

  // Every reading and toggle can be brought wholly on screen by scrolling down
  // the page alone: nothing is clipped past a card's edge or pushed off the
  // left of the page. (Programmatic scrolling would also scroll the clipping
  // containers, which a finger cannot.)
  const readings = [
    page.getByText('Hit rate', { exact: true }),
    page.getByRole('combobox', { name: 'Market' }),
    page.getByText('Spot up', { exact: true }),
    ...['Shooting', 'Misc'].map((name) =>
      page.locator('label').filter({ hasText: new RegExp(`^${name}$`) }),
    ),
  ];
  for (const reading of readings) {
    const box = await reading.boundingBox();
    await page.mouse.wheel(0, box.y - 300);
    await expect(reading).toBeInViewport({ ratio: 1 });
  }
  await page.getByText('Misc', { exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Misc' })).toBeChecked();

  // The floating search toggle does not cover the toolbar.
  await page.evaluate(() => window.scrollTo(0, 0));
  const back = page.getByRole('button', { name: 'Back to search' });
  const backBox = await back.boundingBox();
  const searchBox = await page.getByRole('button', { name: 'Open search' }).boundingBox();
  expect(
    backBox.y + backBox.height <= searchBox.y ||
      searchBox.y + searchBox.height <= backBox.y ||
      backBox.x + backBox.width <= searchBox.x ||
      searchBox.x + searchBox.width <= backBox.x,
  ).toBe(true);
  // Save sits beside Apply in the filter panel and names the set in place.
  await page.getByTestId('filter-panel').getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByLabel('Name this Filter Set')).toBeVisible();
});

test('@critical a rejected natural-language query stays retryable', async ({ page }) => {
  await page.addInitScript((storageKey) => {
    window.localStorage.setItem(storageKey, 'true');
  }, E2E_AUTH_STORAGE_KEY);
  await installApiContract(page, {
    '/api/nl-query': {
      status: 422,
      body: { message: 'Query could not be parsed.' },
    },
  });
  await page.goto('/');

  await page.getByRole('textbox').fill('not a valid basketball query');
  await page.getByRole('textbox').press('Enter');

  await expect(page.getByText('Query could not be parsed.')).toBeVisible();
  await expect(page.getByRole('textbox')).toBeEnabled();
  await expect(page.getByRole('textbox')).toHaveValue('not a valid basketball query');
});

test('@critical structured filters serialize through the game-log request seam', async ({
  authenticatedPage: page,
}) => {
  const gameLogRequests = [];
  page.on('request', (request) => {
    if (isWorkspaceGameLogs(request.url())) {
      gameLogRequests.push(request.url());
    }
  });
  await page.goto('/');
  await page.getByRole('textbox').fill('LeBron James last 10 games');
  await page.getByRole('textbox').press('Enter');
  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();

  if (await page.getByRole('button', { name: 'Done', exact: true }).isVisible())
    await page.getByRole('button', { name: 'Done', exact: true }).click();
  if (!(await page.getByLabel('Last N games', { exact: true }).isVisible()))
    await page.getByTestId('filter-panel').getByRole('button', { name: '+ Last N' }).click();
  await page.getByLabel('Last N games', { exact: true }).fill('5');
  await page.getByRole('button', { name: /^Apply/ }).click();

  await expect.poll(() => gameLogRequests.length).toBeGreaterThan(1);
  const latestRequest = new URL(gameLogRequests.at(-1));
  expect(latestRequest.searchParams.get('game_filter')).toBe('5');
});

test('@critical a manual defensive filter reaches the game-log request seam', async ({
  authenticatedPage: page,
}) => {
  const gameLogRequests = [];
  page.on('request', (request) => {
    if (isWorkspaceGameLogs(request.url())) {
      gameLogRequests.push(request.url());
    }
  });
  await page.goto('/');
  await page.getByRole('textbox').fill('LeBron James last 10 games');
  await page.getByRole('textbox').press('Enter');
  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();

  await page.getByTestId('filter-panel').getByRole('button', { name: '+ Defense rank' }).click();
  const defensiveFilter = page.getByTestId('filter-panel');
  const fromRank = page.getByRole('slider', { name: 'From rank' });
  const toRank = page.getByRole('slider', { name: 'To rank' });
  // Isolation and Transition are both Play type filters, and the category
  // persists across the two selections below, so one pill click covers both.
  // A filter is addable only once one is picked; the range is always within
  // ranks 1-30, so there is no blank or zero rank left to guard against.
  await page.getByRole('tab', { name: 'Play type' }).click();
  await expect(
    defensiveFilter.getByRole('button', { name: /Pick a metric to add|Add:/ }),
  ).toBeDisabled();
  await page.getByLabel('Defensive metric').selectOption('Isolation Points');
  // The default range is ranks 21-30 (the 10 that allow the most); five steps up the lower
  // thumb is 26-30, which the backend knows as positions 1-5.
  for (let step = 0; step < 5; step += 1) await fromRank.press('ArrowRight');
  await expect(fromRank).toHaveAttribute('aria-valuenow', '26');
  await expect(page.getByText('26–30', { exact: true })).toBeVisible();
  await defensiveFilter.getByRole('button', { name: /Pick a metric to add|Add:/ }).click();
  await expect(
    page.getByTestId('filter-panel').getByRole('button', { name: /^Remove versus/ }),
  ).toBeVisible();
  await expect(page.getByText('Isolation Points (ranks 26–30)').first()).toBeVisible();

  await page.getByRole('button', { name: /^Apply/ }).click();

  await expect.poll(() => gameLogRequests.length).toBeGreaterThan(1);
  const latestRequest = new URL(gameLogRequests.at(-1));
  expect(latestRequest.searchParams.getAll('teams_against[]')).toEqual([
    'sheet:play_types:Isolation:PTS',
  ]);
  // A range ending at rank 30 is positions 1-5, sent as the plain count every earlier link used.
  expect(latestRequest.searchParams.getAll('rank_filter[]')).toEqual(['5']);

  // Both ends move: ranks 11-20 is a middle range, sent as low,high, and both
  // filters travel with paired ranks. Applying filters re-renders the panel
  // from appliedFilters and resets the category pill, so it needs clicking again.
  const rankedRequestCount = gameLogRequests.length;
  await page.getByTestId('filter-panel').getByRole('button', { name: '+ Defense rank' }).click();
  await page.getByRole('tab', { name: 'Play type' }).click();
  await page.getByLabel('Defensive metric').selectOption('Transition Points');
  for (let step = 0; step < 10; step += 1) await fromRank.press('ArrowLeft');
  for (let step = 0; step < 10; step += 1) await toRank.press('ArrowLeft');
  await expect(fromRank).toHaveAttribute('aria-valuenow', '11');
  await expect(toRank).toHaveAttribute('aria-valuenow', '20');
  await defensiveFilter.getByRole('button', { name: /Pick a metric to add|Add:/ }).click();
  await expect(
    page
      .getByTestId('filter-panel')
      .getByRole('button', { name: /^Remove versus/ })
      .last(),
  ).toBeVisible();
  await expect(page.getByText('Transition Points (ranks 11–20)').first()).toBeVisible();

  await page.getByRole('button', { name: /^Apply/ }).click();

  await expect.poll(() => gameLogRequests.length).toBeGreaterThan(rankedRequestCount);
  const pairedRequest = new URL(gameLogRequests.at(-1));
  expect(pairedRequest.searchParams.getAll('teams_against[]')).toEqual([
    'sheet:play_types:Isolation:PTS',
    'sheet:play_types:Transition:PTS',
  ]);
  expect(pairedRequest.searchParams.getAll('rank_filter[]')).toEqual(['5', '11,20']);
});

test('a shared link with a retired Play type volume filter still loads and sends it', async ({
  authenticatedPage: page,
}) => {
  const gameLogRequests = [];
  page.on('request', (request) => {
    if (isWorkspaceGameLogs(request.url())) {
      gameLogRequests.push(request.url());
    }
  });
  await page.goto(
    '/?player_name=LeBron+James&teams_against[]=sheet:play_types:Isolation:POSS&rank_filter[]=10',
  );

  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();
  await expect(page.getByText('Isolation Possessions (ranks 21–30)').first()).toBeVisible();
  await expect.poll(() => gameLogRequests.length).toBeGreaterThan(0);
  const request = new URL(gameLogRequests.at(-1));
  expect(request.searchParams.getAll('teams_against[]')).toEqual([
    'sheet:play_types:Isolation:POSS',
  ]);
  expect(request.searchParams.getAll('rank_filter[]')).toEqual(['10']);
  await expect(page.getByText(/sheet:/)).toHaveCount(0);

  await page.getByTestId('filter-panel').getByRole('button', { name: '+ Defense rank' }).click();
  await expect(page.getByRole('tab', { name: 'Play volume' })).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Shot zone' })).toBeVisible();
});

test('a Defense Sheet row filter sends its exact token and survives a reload', async ({
  authenticatedPage: page,
}) => {
  const gameLogRequests = [];
  page.on('request', (request) => {
    if (isWorkspaceGameLogs(request.url())) {
      gameLogRequests.push(request.url());
    }
  });
  await page.goto('/');
  await page.getByRole('textbox').fill('LeBron James last 10 games');
  await page.getByRole('textbox').press('Enter');
  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();

  await page.getByTestId('filter-panel').getByRole('button', { name: '+ Defense rank' }).click();
  await page.getByRole('tab', { name: 'Shot zone' }).click();
  await page.getByLabel('Defensive metric').selectOption({ label: 'Restricted Area Makes' });
  await page
    .getByTestId('filter-panel')
    .getByRole('button', { name: 'Add: Restricted Area Makes, ranks 21–30' })
    .click();
  const appliedCount = gameLogRequests.length;
  await page.getByRole('button', { name: /^Apply/ }).click();

  await expect.poll(() => gameLogRequests.length).toBeGreaterThan(appliedCount);
  const request = new URL(gameLogRequests.at(-1));
  expect(request.searchParams.getAll('teams_against[]')).toEqual([
    'sheet:shot_zones:Restricted Area:FGM',
  ]);
  expect(request.searchParams.getAll('rank_filter[]')).toEqual(['10']);
  await expect
    .poll(() => new URL(page.url()).searchParams.getAll('teams_against[]'))
    .toEqual(['sheet:shot_zones:Restricted Area:FGM']);
  await expect(page.getByText('Restricted Area Makes (ranks 21–30)').first()).toBeVisible();

  const reloadCount = gameLogRequests.length;
  await page.reload();

  await expect(page.getByText('Restricted Area Makes (ranks 21–30)').first()).toBeVisible();
  await expect.poll(() => gameLogRequests.length).toBeGreaterThan(reloadCount);
  const restored = new URL(gameLogRequests.at(-1));
  expect(restored.searchParams.getAll('teams_against[]')).toEqual([
    'sheet:shot_zones:Restricted Area:FGM',
  ]);
  expect(restored.searchParams.getAll('rank_filter[]')).toEqual(['10']);
  await expect(page.getByText(/sheet:/)).toHaveCount(0);
});

test('@critical applying an untouched panel emits only the controls the user moved', async ({
  authenticatedPage: page,
}) => {
  const gameLogRequests = [];
  page.on('request', (request) => {
    if (isWorkspaceGameLogs(request.url())) {
      gameLogRequests.push(request.url());
    }
  });
  await page.goto('/');
  await page.getByRole('textbox').fill('LeBron James last 10 games');
  await page.getByRole('textbox').press('Enter');
  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();

  if (await page.getByRole('button', { name: 'Done', exact: true }).isVisible())
    await page.getByRole('button', { name: 'Done', exact: true }).click();
  if (!(await page.getByLabel('Last N games', { exact: true }).isVisible()))
    await page.getByTestId('filter-panel').getByRole('button', { name: '+ Last N' }).click();
  await page.getByLabel('Last N games', { exact: true }).fill('5');
  await page.getByRole('button', { name: /^Apply/ }).click();

  await expect.poll(() => gameLogRequests.length).toBeGreaterThan(1);
  const latestRequest = new URL(gameLogRequests.at(-1));

  // The one moved control and the player travel; every untouched control stays
  // home so the API applies its own defaults.
  expect([...latestRequest.searchParams.keys()].sort()).toEqual(['game_filter', 'player_name']);
  expect(latestRequest.searchParams.get('game_filter')).toBe('5');
  expect(latestRequest.searchParams.get('player_name')).toBe('LeBron James');

  // Moving a second control keeps the filter the panel was pre-populated with,
  // and still leaves the untouched controls behind.
  const appliedRequestCount = gameLogRequests.length;
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.getByTestId('filter-panel').getByRole('button', { name: '+ Since' }).click();
  await page.getByLabel('Since date').fill('2025-01-09');
  await page.getByRole('button', { name: /^Apply/ }).click();

  await expect.poll(() => gameLogRequests.length).toBeGreaterThan(appliedRequestCount);
  const secondRequest = new URL(gameLogRequests.at(-1));
  expect([...secondRequest.searchParams.keys()].sort()).toEqual([
    'date_filter',
    'game_filter',
    'player_name',
  ]);
  expect(secondRequest.searchParams.get('date_filter')).toBe('2025-01-09');
  expect(secondRequest.searchParams.get('game_filter')).toBe('5');
});

test('@critical a link carrying a Filter Set opens the workspace and survives reload', async ({
  authenticatedPage: page,
}) => {
  const gameLogRequests = [];
  page.on('request', (request) => {
    if (isWorkspaceGameLogs(request.url())) {
      gameLogRequests.push(request.url());
    }
  });

  await page.goto('/?player_name=LeBron+James&game_filter=10&location_filter=Both');

  // No prose was typed and no parser was called, yet the workspace is open.
  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();
  await expect.poll(() => gameLogRequests.length).toBeGreaterThan(0);
  const requested = new URL(gameLogRequests.at(-1));
  expect(requested.searchParams.get('player_name')).toBe('LeBron James');
  expect(requested.searchParams.get('game_filter')).toBe('10');
  expect(requested.searchParams.get('location_filter')).toBe('Both');
  await expect(page.getByText('Location: Both')).toHaveCount(3);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();
  expect(page.url()).toContain('player_name=LeBron+James');
});

test('@critical a link without a player waits for one instead of erroring', async ({
  authenticatedPage: page,
}) => {
  const gameLogRequests = [];
  page.on('request', (request) => {
    if (isWorkspaceGameLogs(request.url())) {
      gameLogRequests.push(request.url());
    }
  });

  await page.goto('/?game_filter=10');

  // A Filter Set without a player is partial, not malformed: the panel holds it.
  if (await page.getByRole('button', { name: 'Done', exact: true }).isVisible())
    await page.getByRole('button', { name: 'Done', exact: true }).click();
  if (!(await page.getByLabel('Last N games', { exact: true }).isVisible()))
    await page.getByTestId('filter-panel').getByRole('button', { name: '+ Last N' }).click();
  await expect(page.getByLabel('Last N games', { exact: true })).toHaveValue('10');
  await expect(page.getByRole('alert')).toBeHidden();
  expect(gameLogRequests).toHaveLength(0);
});

test('a link with an unusable value names it and applies nothing', async ({
  authenticatedPage: page,
}) => {
  const gameLogRequests = [];
  page.on('request', (request) => {
    if (isWorkspaceGameLogs(request.url())) {
      gameLogRequests.push(request.url());
    }
  });

  await page.goto('/?player_name=LeBron+James&game_filter=-3');

  await expect(page.getByRole('alert')).toContainText('game_filter');
  expect(gameLogRequests).toHaveLength(0);
});

test('a link keeps working when it carries an unrecognised parameter', async ({
  authenticatedPage: page,
}) => {
  const gameLogRequests = [];
  page.on('request', (request) => {
    if (isWorkspaceGameLogs(request.url())) {
      gameLogRequests.push(request.url());
    }
  });

  await page.goto('/?player_name=LeBron+James&utm_source=twitter');

  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();
  await expect.poll(() => gameLogRequests.length).toBeGreaterThan(0);
  const requested = new URL(gameLogRequests.at(-1));
  expect(requested.searchParams.get('player_name')).toBe('LeBron James');
  expect(requested.searchParams.has('utm_source')).toBe(false);
});

// crf04/statsplus#381: a signed-out visitor reads the link they followed.
test('@critical a signed-out visitor reads the link they followed', async ({ page }) => {
  const gameLogRequests = [];
  page.on('request', (request) => {
    if (isWorkspaceGameLogs(request.url())) {
      gameLogRequests.push(request.url());
    }
  });
  await installApiContract(page);

  await page.goto('/?player_name=LeBron+James&game_filter=10');

  await expect(
    page.getByRole('status').filter({ hasText: "You're viewing a shared link" }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();
  // The requested URL is honoured, not rewritten.
  expect(page.url()).toContain('player_name=LeBron+James');
  expect(page.url()).toContain('game_filter=10');
  const requested = new URL(
    gameLogRequests.find((url) => new URL(url).searchParams.has('game_filter')),
  );
  expect(requested.searchParams.get('player_name')).toBe('LeBron James');
  expect(requested.searchParams.get('game_filter')).toBe('10');
});

test('a bound the link arrived with survives a later apply', async ({
  authenticatedPage: page,
}) => {
  const gameLogRequests = [];
  page.on('request', (request) => {
    if (isWorkspaceGameLogs(request.url())) {
      gameLogRequests.push(request.url());
    }
  });

  // 0 is the API's own lower playstyle bound, so the panel must be able to hold
  // it. A falsy check here would drop the bound the link arrived with.
  await page.goto('/?player_name=LeBron+James&playstyle_RTG_min=0&playstyle_RTG_max=80');
  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();
  await expect.poll(() => gameLogRequests.length).toBeGreaterThan(0);

  // The label and the thumbs are two separate readings of the same range, and
  // this journey once passed while they disagreed. The playtype control is the
  // first of the two range sliders; both name their thumbs the same way.
  await page
    .getByTestId('filter-panel')
    .getByRole('button', { name: /rating playtype 0–80/ })
    .click();
  await expect(page.getByText('0–80', { exact: true })).toBeVisible();
  const playstyleThumbs = page.getByRole('slider');
  await expect(playstyleThumbs.first()).toHaveAttribute('aria-valuenow', '0');
  await expect(playstyleThumbs.nth(1)).toHaveAttribute('aria-valuenow', '80');

  const arrivedCount = gameLogRequests.length;
  // Touch an unrelated control, so the apply is a real change rather than a
  // rewrite of the Filter Set already in the address bar.
  if (await page.getByRole('button', { name: 'Done', exact: true }).isVisible())
    await page.getByRole('button', { name: 'Done', exact: true }).click();
  if (!(await page.getByLabel('Last N games', { exact: true }).isVisible()))
    await page.getByTestId('filter-panel').getByRole('button', { name: '+ Last N' }).click();
  await page.getByLabel('Last N games', { exact: true }).fill('5');
  await page.getByRole('button', { name: /^Apply/ }).click();
  await expect.poll(() => gameLogRequests.length).toBeGreaterThan(arrivedCount);

  const reapplied = new URL(gameLogRequests.at(-1));
  expect(reapplied.searchParams.get('playstyle_RTG_min')).toBe('0');
  expect(reapplied.searchParams.get('playstyle_RTG_max')).toBe('80');
  await expect(page).toHaveURL(/playstyle_RTG_min=0/);
});

test('applying a playerless link asks for a player instead of sending a placeholder', async ({
  authenticatedPage: page,
}) => {
  const gameLogRequests = [];
  page.on('request', (request) => {
    if (isWorkspaceGameLogs(request.url())) {
      gameLogRequests.push(request.url());
    }
  });

  await page.goto('/?game_filter=10');
  if (await page.getByRole('button', { name: 'Done', exact: true }).isVisible())
    await page.getByRole('button', { name: 'Done', exact: true }).click();
  if (!(await page.getByLabel('Last N games', { exact: true }).isVisible()))
    await page.getByTestId('filter-panel').getByRole('button', { name: '+ Last N' }).click();
  await expect(page.getByLabel('Last N games', { exact: true })).toHaveValue('10');

  await page.getByRole('button', { name: /^Apply/ }).click();

  await expect(page.getByRole('alert')).toContainText('Choose a player');
  expect(gameLogRequests).toHaveLength(0);
});

test('@critical clearing a control clears its parameter', async ({ authenticatedPage: page }) => {
  const gameLogRequests = [];
  page.on('request', (request) => {
    if (isWorkspaceGameLogs(request.url())) {
      gameLogRequests.push(new URL(request.url()));
    }
  });

  // A one-game result must expand when its limit is cleared.
  await page.route('**/api/games/game_logs*', async (route) => {
    const url = new URL(route.request().url());
    await route.fulfill({
      json: {
        game_logs: url.searchParams.get('game_filter') === '1' ? gameLogs.slice(0, 1) : gameLogs,
        averages: [averages],
        season_averages: [averages],
        season_game_count: 2,
        next_game: 'Atlanta Hawks',
      },
    });
  });

  await page.goto('/?player_name=LeBron+James&game_filter=1');
  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: '31', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: '27', exact: true })).toHaveCount(0);
  if (await page.getByRole('button', { name: 'Done', exact: true }).isVisible())
    await page.getByRole('button', { name: 'Done', exact: true }).click();
  if (!(await page.getByLabel('Last N games', { exact: true }).isVisible()))
    await page.getByTestId('filter-panel').getByRole('button', { name: '+ Last N' }).click();
  await expect(page.getByLabel('Last N games', { exact: true })).toHaveValue('1');

  // Emptying a control is a decision, not silence. It has to be able to say so.
  if (await page.getByRole('button', { name: 'Done', exact: true }).isVisible())
    await page.getByRole('button', { name: 'Done', exact: true }).click();
  if (!(await page.getByLabel('Last N games', { exact: true }).isVisible()))
    await page.getByTestId('filter-panel').getByRole('button', { name: '+ Last N' }).click();
  await page.getByLabel('Last N games', { exact: true }).fill('');
  // Observe the initial read before recording Apply traffic.
  await expect.poll(() => gameLogRequests.length).toBe(1);
  const requestsBeforeApply = gameLogRequests.length;
  await page.getByRole('button', { name: /^Apply/ }).click();

  await expect(page).not.toHaveURL(/game_filter/);
  await expect.poll(() => gameLogRequests.length).toBe(requestsBeforeApply + 1);
  const applied = gameLogRequests[requestsBeforeApply].searchParams;
  expect(applied.get('player_name')).toBe('LeBron James');
  expect(applied.has('game_filter')).toBe(false);
  // A stray read cannot stand in for a response applied to the workspace.
  await expect(page.getByRole('cell', { name: '27', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: '31', exact: true })).toBeVisible();
  expect(gameLogRequests).toHaveLength(requestsBeforeApply + 1);
  await expect(page.getByText('GAMES <= 1')).toHaveCount(0);
});

/*
 * A Direct Filter Set can fix one specific opponent, which is how a Target will
 * hand off into the Log Workspace: "this player's games vs ATL" is a link.
 */
test('@critical a link fixing one opponent narrows the read, and the panel can clear it', async ({
  authenticatedPage: page,
}) => {
  const gameLogRequests = [];
  page.on('request', (request) => {
    if (isWorkspaceGameLogs(request.url())) {
      gameLogRequests.push(new URL(request.url()));
    }
  });

  await page.goto('/?player_name=LeBron+James&opponent_tricode=ATL');
  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();

  // The opponent travels on the request, and the panel says which one is fixed.
  await expect.poll(() => gameLogRequests.length).toBeGreaterThan(0);
  expect(gameLogRequests.at(-1).searchParams.get('opponent_tricode')).toBe('ATL');
  await expect(
    page.getByTestId('filter-panel').getByRole('button', { name: /^Remove versus/ }),
  ).toBeVisible();
  await expect(page.getByRole('cell', { name: 'ATL', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'DAL', exact: true })).toHaveCount(0);
  // The sample states itself against the whole season, which no filter changes.
  await expect(page.getByText('1 of 2 games', { exact: true })).toBeVisible();

  // Clearing it removes it from the URL and from the request that follows.
  const fixedRequestCount = gameLogRequests.length;
  await page
    .getByTestId('filter-panel')
    .getByRole('button', { name: /^Remove versus/ })
    .click();
  await page.getByRole('button', { name: /^Apply/ }).click();

  await expect(page).not.toHaveURL(/opponent_tricode/);
  await expect.poll(() => gameLogRequests.length).toBeGreaterThan(fixedRequestCount);
  expect(gameLogRequests.at(-1).searchParams.has('opponent_tricode')).toBe(false);
  await expect(page.getByRole('cell', { name: 'DAL', exact: true })).toBeVisible();
  await expect(page.getByText('2 of 2 games', { exact: true })).toBeVisible();
});

test('@critical a search naming one opponent team applies it as a panel pick would', async ({
  authenticatedPage: page,
}) => {
  const gameLogRequests = [];
  page.on('request', (request) => {
    if (isWorkspaceGameLogs(request.url())) {
      gameLogRequests.push(new URL(request.url()));
    }
  });

  await page.goto('/');
  await page.getByRole('textbox').fill('LeBron James against the Hawks');
  await page.getByRole('textbox').press('Enter');

  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();
  await expect(page).toHaveURL(/opponent_tricode=ATL/);
  await expect.poll(() => gameLogRequests.at(-1)?.searchParams.get('opponent_tricode')).toBe('ATL');
  await expect(page.getByText('vs ATL', { exact: true }).first()).toBeVisible();
  await expect(
    page.getByTestId('filter-panel').getByRole('button', { name: /^Remove versus/ }),
  ).toBeVisible();
  await expect(page.getByRole('cell', { name: 'DAL', exact: true })).toHaveCount(0);
});

test('@critical Back out of the workspace returns to the Query Prompt', async ({
  authenticatedPage: page,
}) => {
  await page.goto('/');
  await page.getByRole('textbox').fill('LeBron James last 10 games');
  await page.getByRole('textbox').press('Enter');
  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();
  await expect(page).toHaveURL(/player_name=/);

  // The browser's own Back button has to leave the workspace, not strand it on
  // a bare route that says something different from what is on screen.
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: 'Ask the box score' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toHaveCount(0);
  await expect(page.getByRole('textbox')).toHaveValue('');
});

test('@critical removing every self filter clears its parameter', async ({
  authenticatedPage: page,
}) => {
  const gameLogRequests = [];
  page.on('request', (request) => {
    if (isWorkspaceGameLogs(request.url())) {
      gameLogRequests.push(new URL(request.url()));
    }
  });

  await page.goto('/?player_name=LeBron+James&self_filters%5BPTS%5D=30%2C60');
  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();
  // The chart line defaults to the season average (27), not the filtered one (29).
  await expect(page.getByLabel('Line Value:')).toHaveValue('27.0');
  await expect(page.getByRole('cell', { name: '31', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: '27', exact: true })).toHaveCount(0);
  await expect(
    page.getByTestId('filter-panel').getByRole('button', { name: /^Remove own/ }),
  ).toBeVisible();

  await page
    .getByTestId('filter-panel')
    .getByRole('button', { name: /^Remove own/ })
    .click();
  const requestsBeforeApply = gameLogRequests.length;
  await page.getByRole('button', { name: /^Apply/ }).click();

  await expect(page).not.toHaveURL(/self_filters/);
  await expect.poll(() => gameLogRequests.length).toBe(requestsBeforeApply + 1);
  const applied = gameLogRequests[requestsBeforeApply].searchParams;
  expect(applied.get('player_name')).toBe('LeBron James');
  expect(applied.has('self_filters[PTS]')).toBe(false);
  // A stray read cannot stand in for a response applied to the workspace.
  await expect(page.getByRole('cell', { name: '27', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: '31', exact: true })).toBeVisible();
  expect(gameLogRequests).toHaveLength(requestsBeforeApply + 1);
});

test('@critical Self Filters ranges are the player unfiltered season', async ({
  authenticatedPage: page,
}) => {
  const gameLogRequests = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname === '/api/games/game_logs') gameLogRequests.push(url);
  });

  // Entered already narrowed. The result set on screen holds only the 31-point
  // game, so ranges taken from it could never be widened back out.
  await page.goto('/?player_name=LeBron+James&self_filters%5BPTS%5D=30%2C60');
  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: '31', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: '27', exact: true })).toHaveCount(0);
  await expect.poll(() => gameLogRequests.length).toBe(1);

  await page.getByTestId('filter-panel').getByRole('button', { name: '+ Own stat line' }).click();

  await expect.poll(() => gameLogRequests.length).toBe(2);
  expect([
    ...gameLogRequests
      .find((url) => [...url.searchParams.keys()].join() === 'player_name')
      .searchParams.entries(),
  ]).toEqual([['player_name', 'LeBron James']]);

  await page.getByRole('combobox', { name: 'Stat', exact: true }).selectOption('PTS');
  await expect(page.getByText('27.0–31.0', { exact: true })).toBeVisible();

  await expect(page.getByRole('slider', { name: 'Minimum PTS' })).toBeVisible();
  await expect(page.getByRole('slider', { name: 'Maximum PTS' })).toBeVisible();

  // The season bounds the slider, so the filter the user arrived with can be
  // widened back out again.
  await page.getByRole('button', { name: 'Add stat filter' }).click();
  await page.getByRole('button', { name: /^Apply/ }).click();

  await expect.poll(() => gameLogRequests.length).toBe(3);
  expect(gameLogRequests.at(-1).searchParams.get('self_filters[PTS]')).toBe('27,31');
  await expect(page.getByRole('cell', { name: '27', exact: true })).toBeVisible();

  await expect(
    page.getByTestId('filter-panel').getByRole('button', { name: /^Remove own/ }),
  ).toBeVisible();
});

// An unfiltered player's own game-log read asks exactly what the season read
// does, so a player change can show up twice in a row.
const distinctRuns = (players) => players.filter((player, i) => player !== players[i - 1]);

test('an open Self Filters control follows a player change to that season', async ({
  authenticatedPage: page,
}) => {
  const seasonRequests = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (
      url.pathname === '/api/games/game_logs' &&
      [...url.searchParams.keys()].join() === 'player_name'
    ) {
      seasonRequests.push(url.searchParams.get('player_name'));
    }
  });

  await page.goto('/?player_name=LeBron+James&game_filter=10');
  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();

  await page.getByTestId('filter-panel').getByRole('button', { name: '+ Own stat line' }).click();
  await expect.poll(() => seasonRequests).toEqual(['LeBron James']);
  await page.getByRole('combobox', { name: 'Stat', exact: true }).selectOption('PTS');
  await expect(page.getByText('27.0–31.0', { exact: true })).toBeVisible();

  await page.getByLabel('Player:').fill('Stephen');
  await page.getByRole('option', { name: 'Stephen Curry' }).click();
  // Wait for the applied player to settle so this test checks request behavior.
  // player-switch-stat.spec.js (#159) owns the immediate-selection stat-reset regression.
  await expect(page.getByText('Player: Stephen Curry', { exact: true }).first()).toBeVisible();

  await expect.poll(() => distinctRuns(seasonRequests)).toEqual(['LeBron James', 'Stephen Curry']);
  // The ranges on offer are this player's, not the one we arrived on.
  await page.getByRole('combobox', { name: 'Stat', exact: true }).selectOption('PTS');
  await expect(page.getByText('18–42', { exact: true })).toBeVisible();
});

test('a superseded season never bounds the player on screen', async ({
  authenticatedPage: page,
}) => {
  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/api/games/game_logs**', async (route) => {
    const url = new URL(route.request().url());
    const player = url.searchParams.get('player_name');
    const isSeason = [...url.searchParams.keys()].join() === 'player_name';
    if (isSeason && player === 'LeBron James') await held;
    try {
      await route.fulfill({
        json: {
          game_logs: player === 'Stephen Curry' ? curryGameLogs : gameLogs,
          averages: [averages],
          season_averages: [averages],
          next_game: 'Atlanta Hawks',
        },
      });
    } catch {
      // The browser gave up on this request while it was held. Nothing to send.
    }
  });

  await page.goto('/?player_name=LeBron+James&game_filter=10');
  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();

  await page.getByTestId('filter-panel').getByRole('button', { name: '+ Own stat line' }).click();
  await page.getByLabel('Player:').fill('Stephen');
  await page.getByRole('option', { name: 'Stephen Curry' }).click();
  // Wait for the applied player to settle so this test checks request behavior.
  // player-switch-stat.spec.js (#159) owns the immediate-selection stat-reset regression.
  await expect(page.getByText('Player: Stephen Curry', { exact: true }).first()).toBeVisible();

  await page.getByRole('combobox', { name: 'Stat', exact: true }).selectOption('PTS');
  await expect(page.getByText('18–42', { exact: true })).toBeVisible();

  // The season asked for before the player changed arrives late. It belongs to
  // nobody on screen, so it must change nothing.
  release();
  await expect(page.getByText('27.0–31.0', { exact: true })).toHaveCount(0);
  await expect(page.getByText('18–42', { exact: true })).toBeVisible();
});

test('a player left and returned to gets a fresh season request', async ({
  authenticatedPage: page,
}) => {
  const seasonRequests = [];
  const cancelledSeasonRequests = [];
  const isSeasonUrl = (url) =>
    url.pathname === '/api/games/game_logs' &&
    [...url.searchParams.keys()].join() === 'player_name';

  page.on('request', (request) => {
    const url = new URL(request.url());
    if (isSeasonUrl(url)) seasonRequests.push(url.searchParams.get('player_name'));
  });
  page.on('requestfailed', (request) => {
    const url = new URL(request.url());
    if (isSeasonUrl(url)) cancelledSeasonRequests.push(url.searchParams.get('player_name'));
  });

  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  let leBronSeasonCount = 0;
  await page.route('**/api/games/game_logs**', async (route) => {
    const url = new URL(route.request().url());
    const player = url.searchParams.get('player_name');
    if (isSeasonUrl(url) && player === 'LeBron James') {
      leBronSeasonCount += 1;
      // Only the first one waits, so the request that answers the return is
      // deterministically the second.
      if (leBronSeasonCount === 1) await held;
    }
    try {
      await route.fulfill({
        json: {
          game_logs: player === 'Stephen Curry' ? curryGameLogs : gameLogs,
          averages: [averages],
          season_averages: [averages],
          next_game: 'Atlanta Hawks',
        },
      });
    } catch {
      // The browser gave up on this request while it was held. Nothing to send.
    }
  });

  await page.goto('/?player_name=LeBron+James&game_filter=10');
  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();

  await page.getByTestId('filter-panel').getByRole('button', { name: '+ Own stat line' }).click();
  await expect.poll(() => seasonRequests).toEqual(['LeBron James']);

  await page.getByLabel('Player:').fill('Stephen');
  await page.getByRole('option', { name: 'Stephen Curry' }).click();
  // Wait for the applied player to settle so this test checks request behavior.
  // player-switch-stat.spec.js (#159) owns the immediate-selection stat-reset regression.
  await expect(page.getByText('Player: Stephen Curry', { exact: true }).first()).toBeVisible();
  await page.getByRole('combobox', { name: 'Stat', exact: true }).selectOption('PTS');
  await expect(page.getByText('18–42', { exact: true })).toBeVisible();

  // Back to the player we started on. The first request for them was abandoned
  // on the way out, so returning has to ask again rather than wait on it.
  await page.getByLabel('Player:').fill('LeBron');
  await page.getByRole('option', { name: 'LeBron James' }).click();
  // Wait for the applied player to settle so this test checks request behavior.
  // player-switch-stat.spec.js (#159) owns the immediate-selection stat-reset regression.
  await expect(page.getByText('Player: LeBron James', { exact: true }).first()).toBeVisible();
  await expect
    .poll(() => distinctRuns(seasonRequests))
    .toEqual(['LeBron James', 'Stephen Curry', 'LeBron James']);
  await page.getByRole('combobox', { name: 'Stat', exact: true }).selectOption('PTS');
  await expect(page.getByText('27.0–31.0', { exact: true })).toBeVisible();

  // The abandoned first request answers at last, for the player now on screen.
  // It is not the request anyone is waiting on, so it changes nothing.
  release();
  await expect(page.getByText('18–42', { exact: true })).toHaveCount(0);
  await expect(page.getByText('27.0–31.0', { exact: true })).toBeVisible();
  expect(cancelledSeasonRequests).toEqual(['LeBron James']);
});

test('leaving the Workspace cancels a season still in flight', async ({
  authenticatedPage: page,
}) => {
  const cancelledSeasonRequests = [];
  page.on('requestfailed', (request) => {
    const url = new URL(request.url());
    if (
      url.pathname === '/api/games/game_logs' &&
      [...url.searchParams.keys()].join() === 'player_name'
    ) {
      cancelledSeasonRequests.push(url.searchParams.get('player_name'));
    }
  });

  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/api/games/game_logs**', async (route) => {
    const url = new URL(route.request().url());
    if ([...url.searchParams.keys()].join() === 'player_name') await held;
    try {
      await route.fulfill({
        json: {
          game_logs: gameLogs,
          averages: [averages],
          season_averages: [averages],
          next_game: 'Atlanta Hawks',
        },
      });
    } catch {
      // The browser gave up on this request while it was held. Nothing to send.
    }
  });

  await page.goto('/?player_name=LeBron+James&game_filter=10');
  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();

  await page.getByTestId('filter-panel').getByRole('button', { name: '+ Own stat line' }).click();
  await page.getByRole('combobox', { name: 'Stat', exact: true }).selectOption('PTS');
  await expect(page.getByText('Loading the season range…').first()).toBeVisible();

  // The slowest endpoint in the application does not keep working for a
  // workspace nobody is in any more.
  await page.getByRole('button', { name: 'Back to search' }).click();
  await expect(page.getByRole('heading', { name: 'Ask the box score', exact: true })).toBeVisible();
  await expect(page.getByRole('textbox')).toBeVisible();
  await expect.poll(() => cancelledSeasonRequests).toEqual(['LeBron James']);
  release();
});

test('a season that fails to load says so, and loads on re-opening', async ({
  authenticatedPage: page,
}) => {
  const seasonRequests = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (
      url.pathname === '/api/games/game_logs' &&
      [...url.searchParams.keys()].join() === 'player_name'
    ) {
      seasonRequests.push(url.searchParams.get('player_name'));
    }
  });
  let seasonAttempts = 0;
  await installApiContract(page, {
    '/api/games/game_logs': (request) => {
      const url = new URL(request.url());
      if ([...url.searchParams.keys()].join() === 'player_name') {
        seasonAttempts += 1;
        // The first attempt fails, the retry succeeds, so the message has to
        // both appear and go away.
        if (seasonAttempts === 1) {
          return { status: 500, body: { error: 'The season could not be loaded.' } };
        }
      }
      return {
        body: {
          game_logs: gameLogs,
          averages: [averages],
          season_averages: [averages],
          next_game: 'Atlanta Hawks',
        },
      };
    },
  });

  await page.goto('/?player_name=LeBron+James&game_filter=10');
  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();

  await page.getByTestId('filter-panel').getByRole('button', { name: '+ Own stat line' }).click();
  await page.getByRole('combobox', { name: 'Stat', exact: true }).selectOption('PTS');
  // The season retry on opening the editor supplies the missing bounds.
  const failure = page.getByRole('status').filter({ hasText: "Couldn't load" });

  await expect.poll(() => seasonRequests).toEqual(['LeBron James', 'LeBron James']);
  await expect(failure).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Stat', exact: true }).selectOption('PTS');
  await expect(page.getByText('27.0–31.0', { exact: true })).toBeVisible();
});

test('the unfiltered season is read only once Own stat line opens', async ({
  authenticatedPage: page,
}) => {
  const gameLogRequests = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname === '/api/games/game_logs') gameLogRequests.push(url);
  });

  await page.goto('/?player_name=LeBron+James&game_filter=10');
  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: '31', exact: true })).toBeVisible();

  if (await page.getByRole('button', { name: 'Done', exact: true }).isVisible())
    await page.getByRole('button', { name: 'Done', exact: true }).click();
  if (!(await page.getByLabel('Last N games', { exact: true }).isVisible()))
    await page.getByTestId('filter-panel').getByRole('button', { name: '+ Last N' }).click();
  await page.getByLabel('Last N games', { exact: true }).fill('5');
  await page.getByRole('button', { name: /^Apply/ }).click();

  await expect.poll(() => gameLogRequests.length).toBe(2);
  // The slowest endpoint in the application is only asked for the season when
  // the control that needs it is opened.
  const seasonReads = () => gameLogRequests.filter((url) => !url.searchParams.has('game_filter'));
  expect(seasonReads()).toHaveLength(0);
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.getByTestId('filter-panel').getByRole('button', { name: '+ Own stat line' }).click();
  await page.getByRole('combobox', { name: 'Stat', exact: true }).selectOption('PTS');
  await expect.poll(() => seasonReads().length).toBe(1);
});

test('@critical the escape hatch reaches a result with no language model', async ({
  authenticatedPage: page,
}) => {
  const parserCalls = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/nl-query') parserCalls.push(request.url());
  });
  await page.goto('/');

  await page.getByRole('button', { name: 'Browse without a query' }).click();
  await expect(page).toHaveURL(/\?browse=1$/);
  await expect(page.getByLabel('Player:')).toBeVisible();

  await page.getByLabel('Player:').fill('LeBron');
  await page.getByRole('option', { name: 'LeBron James' }).click();

  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: '31', exact: true })).toBeVisible();
  expect(parserCalls).toHaveLength(0);
});

test('@critical signed out, Run it signs up and then runs exactly the typed query', async ({
  page,
}) => {
  await installApiContract(page);
  const parserBodies = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/nl-query') {
      parserBodies.push(request.postDataJSON());
    }
  });
  await page.goto('/');

  const box = page.getByRole('textbox');
  await expect(box).toBeEnabled();
  await expect(page.getByText('Free account. Sign up with Google to run it.')).toBeVisible();
  await box.fill('LeBron James last 10 games');
  await page.getByRole('button', { name: 'Run it' }).click();

  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();
  await expect(page.getByText('CourtAI Test User')).toBeVisible();
  await expect(page).toHaveURL(/player_name=LeBron\+James/);
  expect(parserBodies).toEqual([{ query: 'LeBron James last 10 games' }]);
});

test('@critical signed out, Browse without a query signs up and opens the browse workspace', async ({
  page,
}) => {
  await installApiContract(page);
  await page.goto('/');

  const browse = page.getByRole('button', { name: 'Browse without a query' });
  await expect(browse).toBeEnabled();
  await browse.click();

  await expect(page).toHaveURL(/\/\?browse=1$/);
  await expect(page.getByLabel('Player:')).toBeVisible();
  await expect(page.getByText('CourtAI Test User')).toBeVisible();
});

test('an empty workspace is shareable, and the sentinel never reaches a request', async ({
  authenticatedPage: page,
}) => {
  const gameLogRequests = [];
  page.on('request', (request) => {
    if (isWorkspaceGameLogs(request.url())) {
      gameLogRequests.push(new URL(request.url()));
    }
  });

  await page.goto('/?browse=1');
  await expect(page.getByLabel('Player:')).toBeVisible();
  expect(gameLogRequests).toHaveLength(0);

  await page.getByLabel('Player:').fill('LeBron');
  await page.getByRole('option', { name: 'LeBron James' }).click();

  await expect.poll(() => gameLogRequests.length).toBeGreaterThan(0);
  expect(gameLogRequests.at(-1).searchParams.has('browse')).toBe(false);

  // Applying puts real filters in the URL, and the sentinel has stopped being
  // true, so it goes.
  if (await page.getByRole('button', { name: 'Done', exact: true }).isVisible())
    await page.getByRole('button', { name: 'Done', exact: true }).click();
  if (!(await page.getByLabel('Last N games', { exact: true }).isVisible()))
    await page.getByTestId('filter-panel').getByRole('button', { name: '+ Last N' }).click();
  await page.getByLabel('Last N games', { exact: true }).fill('5');
  await page.getByRole('button', { name: /^Apply/ }).click();
  await expect(page).toHaveURL(/game_filter=5/);
  await expect(page).not.toHaveURL(/browse/);
});

test('the sentinel is dropped when it arrives alongside filters', async ({
  authenticatedPage: page,
}) => {
  await page.goto('/?browse=1&player_name=LeBron+James');

  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();
  await expect(page).not.toHaveURL(/browse/);
  await expect(page).toHaveURL(/player_name=LeBron\+James/);
});

test('the sentinel is dropped without destroying a link we must refuse', async ({
  authenticatedPage: page,
}) => {
  await page.goto('/?browse=1&game_filter=0');

  // Dropping the sentinel must not take the offending parameter with it: a
  // refusal that names nothing, on a bare route, is worse than no refusal.
  await expect(page.getByRole('alert')).toContainText('game_filter');
  await expect(page).toHaveURL(/game_filter=0/);
  await expect(page).not.toHaveURL(/browse/);
});

test('@critical changing player clears the Filter Set', async ({ authenticatedPage: page }) => {
  const gameLogRequests = [];
  page.on('request', (request) => {
    if (isWorkspaceGameLogs(request.url())) {
      gameLogRequests.push(new URL(request.url()));
    }
  });

  await page.goto('/?player_name=LeBron+James');
  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();

  if (await page.getByRole('button', { name: 'Done', exact: true }).isVisible())
    await page.getByRole('button', { name: 'Done', exact: true }).click();
  if (!(await page.getByLabel('Last N games', { exact: true }).isVisible()))
    await page.getByTestId('filter-panel').getByRole('button', { name: '+ Last N' }).click();
  await page.getByLabel('Last N games', { exact: true }).fill('5');
  // The page load already sent two requests; wait for the one Apply sends.
  const requestsBeforeApply = gameLogRequests.length;
  await page.getByRole('button', { name: /^Apply/ }).click();
  await expect.poll(() => gameLogRequests.length).toBeGreaterThan(requestsBeforeApply);
  const appliedCount = gameLogRequests.length;

  await page.getByLabel('Player:').fill('Stephen');
  await page.getByRole('option', { name: 'Stephen Curry' }).click();

  // Filters chosen for one player rarely suit another, so the new player
  // starts from a clean Filter Set.
  await expect.poll(() => gameLogRequests.length).toBeGreaterThan(appliedCount);
  await expect
    .poll(() =>
      gameLogRequests.some((url) => url.searchParams.get('player_name') === 'Stephen Curry'),
    )
    .toBe(true);
  const afterChange = gameLogRequests.findLast(
    (url) => url.searchParams.get('player_name') === 'Stephen Curry',
  );
  expect(afterChange.searchParams.has('game_filter')).toBe(false);

  await expect(page).toHaveURL(/player_name=Stephen\+Curry/);
  await expect(page).not.toHaveURL(/game_filter/);
});

test('changing player discards an unapplied filter draft', async ({ authenticatedPage: page }) => {
  await page.goto('/?player_name=LeBron+James&game_filter=5');
  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();
  if (await page.getByRole('button', { name: 'Done', exact: true }).isVisible())
    await page.getByRole('button', { name: 'Done', exact: true }).click();
  if (!(await page.getByLabel('Last N games', { exact: true }).isVisible()))
    await page.getByTestId('filter-panel').getByRole('button', { name: '+ Last N' }).click();
  // Typed but never applied, so it lives only in the panel.
  await page.getByLabel('Last N games', { exact: true }).fill('7');

  await page.getByLabel('Player:').fill('Stephen');
  await page.getByRole('option', { name: 'Stephen Curry' }).click();
  await expect(page.getByText('Player: Stephen Curry', { exact: true }).first()).toBeVisible();
  const switched = page.url();
  expect(new URL(switched).search).toBe('?player_name=Stephen+Curry');
  await expect(page.getByLabel('Last N games', { exact: true })).toHaveValue('');

  // Applying straight away has no draft left to bring back.
  await page.getByRole('button', { name: /^Apply/ }).click();
  await expect(page).toHaveURL(switched);
});

test('the applied-filter badges describe the data after a player change', async ({
  authenticatedPage: page,
}) => {
  // The shared contract answers every player identically, which cannot tell
  // "the new player's rows arrived" from "the old player's rows never left".
  // Registered after the contract, so it wins for this journey only.
  await page.route('**/api/games/game_logs**', async (route) => {
    const requested = new URL(route.request().url()).searchParams.get('player_name');
    const points = requested === 'Stephen Curry' ? 77 : 31;
    await route.fulfill({
      json: {
        game_logs: [{ ...gameLogs[0], PTS: points }, gameLogs[1]],
        averages: [averages],
        season_averages: [averages],
        next_game: 'Atlanta Hawks',
      },
    });
  });

  await page.goto('/?player_name=LeBron+James&game_filter=5');
  await expect(page.getByRole('cell', { name: '31', exact: true })).toBeVisible();
  // The chart section loads lazily after the table, and it renders its badges
  // with its canvas, so count only once every badge place has rendered.
  await expect(page.locator('.chart-container canvas')).toBeVisible();
  const badgePlaces = await page.getByText('GAMES <= 5').count();
  expect(badgePlaces).toBe(3);

  await page.getByLabel('Player:').fill('Stephen');
  await page.getByRole('option', { name: 'Stephen Curry' }).click();

  // The new player's rows are what is on screen, fetched with no filters, so
  // no place the badges render still names the previous player's filter.
  await expect(page.getByRole('cell', { name: '77', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: '31', exact: true })).toBeHidden();
  await expect(page).toHaveURL(/player_name=Stephen\+Curry/);
  await expect(page.getByText('GAMES <= 5')).toHaveCount(0);
});

test('the Log Workspace appears in one piece once every section has answered', async ({
  authenticatedPage: page,
}) => {
  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  // The opposing team's stats answer last; nothing else may appear before them.
  await page.route('**/api/teams/stats**', async (route) => {
    if (new URL(route.request().url()).searchParams.get('category') === 'Traditional') {
      await held;
    }
    await route.fallback();
  });

  const othersAnswered = Promise.all([
    page.waitForResponse('**/api/games/game_logs**'),
    page.waitForResponse('**/api/matchups/unscheduled**'),
    page.waitForResponse('**/api/user/saved-filter-sets'),
  ]);
  await page.goto('/?player_name=LeBron+James');
  await othersAnswered;
  await expect(page.getByText('Loading game logs…')).toBeVisible();
  await expect(page.getByRole('cell', { name: '31', exact: true })).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Player Profile', exact: true })).toBeHidden();

  release();
  await expect(page.getByRole('cell', { name: '31', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Player Profile', exact: true })).toBeVisible();
  await expect(page.getByText('Loading game logs…')).toBeHidden();
});

test("the Log Workspace waits for the filter panel's saved sets", async ({
  authenticatedPage: page,
}) => {
  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/api/user/saved-filter-sets', async (route) => {
    await held;
    await route.fallback();
  });

  // Everything else has answered, so only the held read can be keeping it back.
  const othersAnswered = Promise.all([
    page.waitForResponse('**/api/games/game_logs**'),
    page.waitForResponse('**/api/matchups/unscheduled**'),
    page.waitForResponse((response) => response.url().includes('category=Traditional')),
  ]);
  await page.goto('/?player_name=LeBron+James');
  await othersAnswered;
  await expect(page.getByText('Loading game logs…')).toBeVisible();
  await expect(page.getByRole('cell', { name: '31', exact: true })).toBeHidden();

  release();
  await expect(page.getByRole('cell', { name: '31', exact: true })).toBeVisible();
  await expect(page.getByText('Loading game logs…')).toBeHidden();
});

test('reopening the Log Workspace waits for every section again', async ({
  authenticatedPage: page,
}) => {
  let holdProfile = false;
  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/api/matchups/unscheduled**', async (route) => {
    if (holdProfile) await held;
    await route.fallback();
  });

  await page.goto('/?player_name=LeBron+James');
  await expect(page.getByRole('cell', { name: '31', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Back to search' }).click();
  await expect(page.getByRole('heading', { name: 'Ask the box score' })).toBeVisible();

  holdProfile = true;
  const profileAsked = page.waitForRequest('**/api/matchups/unscheduled**');
  await page.goBack();
  await profileAsked;
  await expect(page.getByText('Loading game logs…')).toBeVisible();
  await expect(page.getByRole('cell', { name: '31', exact: true })).toBeHidden();

  release();
  await expect(page.getByRole('cell', { name: '31', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Player Profile', exact: true })).toBeVisible();
});

test('returning to a player waits for that player again', async ({ authenticatedPage: page }) => {
  let holdProfiles = false;
  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/api/matchups/unscheduled**', async (route) => {
    if (holdProfiles) await held;
    await route.fallback();
  });

  await page.goto('/?player_name=LeBron+James');
  await expect(page.getByRole('cell', { name: '31', exact: true })).toBeVisible();

  holdProfiles = true;
  await page.getByLabel('Player:').fill('Stephen');
  await page.getByRole('option', { name: 'Stephen Curry' }).click();
  await expect(page).toHaveURL(/player_name=Stephen\+Curry/);
  await expect(page.getByText('Loading game logs…')).toBeVisible();

  const profileAsked = page.waitForRequest(
    (request) =>
      request.url().includes('/api/matchups/unscheduled') && request.url().includes('LeBron'),
  );
  await page.goBack();
  await profileAsked;
  await expect(page.getByText('Loading game logs…')).toBeVisible();
  await expect(page.getByRole('cell', { name: '31', exact: true })).toBeHidden();

  release();
  await expect(page.getByRole('cell', { name: '31', exact: true })).toBeVisible();
});

test('reopening a Workspace with no player still waits for every section', async ({
  authenticatedPage: page,
}) => {
  let holdSaved = false;
  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/api/user/saved-filter-sets', async (route) => {
    if (holdSaved) await held;
    await route.fallback();
  });

  await page.goto('/?browse=1');
  await expect(page.getByLabel('Player:')).toBeVisible();
  await page.getByRole('button', { name: 'Back to search' }).click();
  await expect(page.getByRole('heading', { name: 'Ask the box score' })).toBeVisible();

  holdSaved = true;
  const savedRequested = page.waitForRequest('**/api/user/saved-filter-sets');
  await page.goBack();
  await savedRequested;
  await expect(page.getByText('Loading game logs…')).toBeVisible();
  await expect(page.getByLabel('Player:')).toBeHidden();

  release();
  await expect(page.getByLabel('Player:')).toBeVisible();
});

test("a player change never leaves the previous player's rows under the new name", async ({
  authenticatedPage: page,
}) => {
  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/api/games/game_logs**', async (route) => {
    if (new URL(route.request().url()).searchParams.get('player_name') === 'Stephen Curry') {
      await held;
    }
    await route.fulfill({
      json: {
        game_logs: gameLogs,
        averages: [averages],
        season_averages: [averages],
        next_game: 'Atlanta Hawks',
      },
    });
  });

  await page.goto('/?player_name=LeBron+James');
  await expect(page.getByRole('cell', { name: '31', exact: true })).toBeVisible();

  await page.getByLabel('Player:').fill('Stephen');
  await page.getByRole('option', { name: 'Stephen Curry' }).click();

  // The request is still in flight, so there is no data for the player now
  // named on screen. Showing the previous player's is worse than showing none.
  await expect(page.getByRole('cell', { name: '31', exact: true })).toBeHidden();
  await expect(page.getByText('Loading game logs…')).toBeVisible();

  release();
  await expect(page.getByRole('cell', { name: '31', exact: true })).toBeVisible();
});

test('a refused link is not quietly replaced by choosing a player', async ({
  authenticatedPage: page,
}) => {
  const gameLogRequests = [];
  page.on('request', (request) => {
    if (isWorkspaceGameLogs(request.url())) {
      gameLogRequests.push(new URL(request.url()));
    }
  });

  await page.goto('/?player_name=LeBron+James&game_filter=0');
  await expect(page.getByRole('alert')).toContainText('game_filter');

  // The refusal withheld the whole Filter Set, so there is nothing to show, edit,
  // or patch a player into. Offering controls that cannot act on it would invite
  // an apply that drops the parameter the alert is naming and loads unfiltered
  // data the link never asked for.
  await expect(page.getByLabel('Player:')).toBeHidden();
  await expect(page.getByRole('button', { name: /^Apply/ })).toBeHidden();
  await expect(page).toHaveURL(/game_filter=0/);
  expect(gameLogRequests).toHaveLength(0);

  // Leaving is still one action, so the refusal is never a dead end.
  await page.getByRole('button', { name: 'Back to search' }).click();
  await expect(page.getByRole('textbox')).toBeVisible();
});

test('a refused link keeps its explanation when prose names no player', async ({
  authenticatedPage: page,
}) => {
  await installApiContract(page, {
    '/api/nl-query': { body: { game_count: 10, confidence: 0.9 } },
  });
  await page.goto('/?player_name=LeBron+James&game_filter=0');
  await expect(page.getByRole('alert')).toContainText('game_filter');

  // Reached from the keyboard, which stays a way in of its own however the
  // toggle is placed.
  await page.getByRole('button', { name: 'Open search' }).press('Enter');
  await page.getByRole('textbox').fill('last 10 games');
  await page.getByRole('textbox').press('Enter');

  // The advice to choose a player points at a selector a refused link does not
  // render. Replacing the alert that names the real problem with it would leave
  // the user holding neither.
  await expect(page.getByRole('alert')).toContainText('game_filter');
  await expect(page.getByText('Choose a player before applying these filters.')).toBeHidden();
});

test('@critical the workspace search toggle answers a real pointer click', async ({
  authenticatedPage: page,
}) => {
  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 375, height: 667 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/?player_name=LeBron+James');
    await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();

    // A plain click, never `force`. Playwright's own hit test is the assertion:
    // it fails when the header covers the toggle, which is what a pointer hits
    // and the keyboard path hides.
    await page.getByRole('button', { name: 'Open search' }).click();
    await expect(page.getByPlaceholder('Ask about your favorite player')).toBeVisible();
    await page.getByRole('button', { name: 'Close search' }).click();

    // Moving the toggle out of the header cannot cost the header its own links.
    await page.getByRole('link', { name: 'Matchups' }).click();
    await expect(page).toHaveURL(/\/matchups$/);
  }
});

test('a slow request never claims the result was empty', async ({ authenticatedPage: page }) => {
  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/api/games/game_logs**', async (route) => {
    if (new URL(route.request().url()).searchParams.has('game_filter')) {
      await held;
    }
    await route.fulfill({
      json: {
        game_logs: gameLogs,
        averages: [averages],
        season_averages: [averages],
        next_game: 'Atlanta Hawks',
      },
    });
  });

  await page.goto('/?player_name=LeBron+James');
  await expect(page.getByRole('cell', { name: '31', exact: true })).toBeVisible();

  if (await page.getByRole('button', { name: 'Done', exact: true }).isVisible())
    await page.getByRole('button', { name: 'Done', exact: true }).click();
  if (!(await page.getByLabel('Last N games', { exact: true }).isVisible()))
    await page.getByTestId('filter-panel').getByRole('button', { name: '+ Last N' }).click();
  await page.getByLabel('Last N games', { exact: true }).fill('5');
  await page.getByRole('button', { name: /^Apply/ }).click();

  // "No game logs to display" is a finding. A request that has not answered yet
  // has not found anything, and a user who acts on that reads a real result.
  await expect(page.getByText('Loading game logs…')).toBeVisible();
  await expect(page.getByText('No game logs to display')).toBeHidden();

  release();
  await expect(page.getByRole('cell', { name: '31', exact: true })).toBeVisible();
});

test('a link carrying filters but no player applies them to the player chosen', async ({
  authenticatedPage: page,
}) => {
  const gameLogRequests = [];
  page.on('request', (request) => {
    if (isWorkspaceGameLogs(request.url())) {
      gameLogRequests.push(new URL(request.url()));
    }
  });

  await page.goto('/?game_filter=10');
  expect(gameLogRequests).toHaveLength(0);

  await page.getByLabel('Player:').fill('LeBron');
  await page.getByRole('option', { name: 'LeBron James' }).click();

  await expect.poll(() => gameLogRequests.length).toBeGreaterThan(0);
  await expect
    .poll(() => gameLogRequests.some((url) => url.searchParams.get('game_filter') === '10'))
    .toBe(true);
  const requested = gameLogRequests.findLast((url) => url.searchParams.get('game_filter') === '10');
  expect(requested.searchParams.get('player_name')).toBe('LeBron James');
  expect(requested.searchParams.get('game_filter')).toBe('10');
});

test('signed-out readers are offered no saved Filter Sets', async ({ page }) => {
  await installApiContract(page);
  await page.goto('/?player_name=LeBron+James&game_filter=10');

  await expect(page.getByText("You're viewing a shared link", { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save Filter Set' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Saved Filter Sets' })).toHaveCount(0);
});

test('saved Filter Set fixture answers the documented envelopes and rejections', async ({
  authenticatedPage: page,
}) => {
  await page.goto('/');

  const contract = await page.evaluate(async () => {
    const base = '/api/user/saved-filter-sets';
    const send = (path, method, body) =>
      fetch(path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });

    const created = await send(base, 'POST', {
      name: 'Fixture contract',
      query_string: 'player_name=LeBron+James',
    });
    const createdBody = await created.json();
    const renamed = await send(`${base}/${createdBody.saved_filter_set.id}`, 'PATCH', {
      name: 'Fixture contract renamed',
    });
    const renamedBody = await renamed.json();

    return {
      created: { status: created.status, body: createdBody },
      renamed: { status: renamed.status, body: renamedBody },
      rejections: await Promise.all(
        [
          send(base, 'POST', { name: '   ', query_string: 'player_name=LeBron+James' }),
          send(`${base}/${createdBody.saved_filter_set.id}`, 'PATCH', { name: '' }),
          send(`${base}/9999`, 'PATCH', { name: 'No such item' }),
          send(`${base}/9999`, 'DELETE'),
        ].map((response) => response.then((settled) => settled.status)),
      ),
    };
  });

  expect(contract.created.status).toBe(201);
  expect(contract.created.body).toMatchObject({
    success: true,
    saved_filter_set: { name: 'Fixture contract', query_string: 'player_name=LeBron+James' },
  });
  expect(contract.renamed.status).toBe(200);
  expect(contract.renamed.body.saved_filter_set).toMatchObject({
    name: 'Fixture contract renamed',
    // Renaming moves the name and its timestamp; the query string is immutable.
    query_string: 'player_name=LeBron+James',
    created_at: '2026-04-13T00:10:00Z',
    updated_at: '2026-04-13T00:20:00Z',
  });
  expect(contract.rejections).toEqual([400, 400, 404, 404]);
});

test('@critical the Traditional profile splits opponent rebounds into offensive and defensive', async ({
  authenticatedPage: page,
}) => {
  await page.goto('/?player_name=LeBron+James');
  await expect(page.getByRole('heading', { name: 'Opposing Team Profile' })).toBeVisible();

  // The Traditional view is the default, and every stat renders as one bar
  // that carries its value, its rank, and its league-average comparison.
  const readout = (label) =>
    page.getByRole('listitem').filter({ has: page.getByText(label, { exact: true }) });

  const offensive = readout('Off. rebounds');
  await expect(offensive.getByText('10.6', { exact: true })).toBeVisible();
  await expect(offensive.getByTitle('Rank 7 of 30')).toHaveText('7');
  // A negative comparison reads as fewer offensive boards allowed than the
  // league average, which is the whole point of an ascending defensive rank.
  await expect(offensive.getByText('−4.8%', { exact: true })).toBeVisible();

  const defensive = readout('Def. rebounds');
  await expect(defensive.getByText('33.5', { exact: true })).toBeVisible();
  await expect(defensive.getByTitle('Rank 24 of 30')).toHaveText('24');
  await expect(defensive.getByText('+3.9%', { exact: true })).toBeVisible();

  // The split has to agree with the total the profile already published, or the
  // reader is looking at contradictory rebound data.
  await expect(readout('Rebounds').getByText('44.1', { exact: true })).toBeVisible();
});

test('the workspace draws the game-log chart with the registered Chart.js pieces', async ({
  authenticatedPage: page,
}) => {
  // Chart.js registers only the controllers the app uses; an unregistered
  // piece throws while drawing, so a page error here means one is missing.
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto('/?player_name=LeBron+James');
  await expect(page.locator('.chart-container canvas')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Opposing Team Profile' })).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test('a rate-limited game-logs read shows the backend message and is not retried', async ({
  authenticatedPage: page,
}) => {
  await page.clock.install();
  await installApiContract(page, { '/api/games/game_logs': RATE_LIMITED });
  const reads = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname === '/api/games/game_logs') reads.push(url.search);
  });
  await page.goto('/?player_name=LeBron+James&game_filter=10');
  await expect(page.getByText('Too many requests. Try again in 3 seconds.')).toBeVisible();
  await expect(page.getByText('(ref')).toHaveCount(0);
  // Well past the 3 s Retry-After: still nothing repeated.
  await page.clock.fastForward(10000);
  // The page asks once, for the filter, and does not repeat it.
  expect(reads).toEqual(['?player_name=LeBron+James&game_filter=10']);
});

test('the line defaults to his next game posted line, else the season average', async ({
  authenticatedPage: page,
}) => {
  await page.goto('/?player_name=Stephen+Curry');
  await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();
  const lineValue = page.getByLabel('Line Value:');
  await expect(lineValue).toHaveValue('26.5');

  await page.getByLabel('Line Type:').selectOption('FG3M');
  await expect(lineValue).toHaveValue('4.5');
  // No posted REB line: the season average, as before.
  await page.getByLabel('Line Type:').selectOption('REB');
  await expect(lineValue).toHaveValue('7.5');
});

// Opens every posted line's odds table once the lines have settled; an open
// toggle stops matching.
const openOddsTables = async (sources) => {
  const toggles = sources.getByRole('button', { name: /^Odds at / });
  await expect(toggles.first()).toBeVisible();
  const closed = sources.getByRole('button', { name: /^Odds at /, expanded: false });
  while ((await closed.count()) > 0) await closed.first().click();
  await expect(closed).toHaveCount(0);
};

test('choosing a posted line source redraws the line and its over counts', async ({
  authenticatedPage: page,
}) => {
  await page.goto('/?player_name=Stephen+Curry');
  const lineValue = page.getByLabel('Line Value:');
  const sources = page.getByRole('group', { name: 'Posted Lines:' });
  const books = sources.locator('.line-source');
  await expect(lineValue).toHaveValue('26.5');
  await openOddsTables(sources);
  await expect(books.and(page.locator('[aria-pressed="true"]'))).toHaveAccessibleName(
    'Dabble 26.5, Over −122, Under −122',
  );
  await expect(books).toHaveText([/^Dabble/, /^Underdog/, /^DraftKings/, /^FanDuel/, /^BetRivers/]);

  await page.getByLabel('Line Type:').selectOption('FG3M');
  await expect(lineValue).toHaveValue('4.5');
  await expect(page.getByText('0/2', { exact: true })).toBeVisible();

  // The best Over at 3.5 picks a 3.5 source.
  await sources.getByRole('button', { name: /^Best Over 3\.5 / }).click();
  await expect(lineValue).toHaveValue('3.5');
  await expect(page.getByText('1/2', { exact: true })).toBeVisible();

  await openOddsTables(sources);
  await sources.getByRole('button', { name: /^Hard Rock 3\.5/ }).click();
  await expect(lineValue).toHaveValue('3.5');
  await expect(books.and(page.locator('[aria-pressed="true"]'))).toHaveAccessibleName(
    'Hard Rock 3.5, Over −160, no Under price',
  );
  await expect(page.getByText('1/2', { exact: true })).toBeVisible();

  await lineValue.fill('5');
  await expect(sources.getByRole('button', { pressed: true })).toHaveCount(0);
  await expect(page.getByText('0/2', { exact: true })).toBeVisible();

  // A Line Type change closes the odds tables.
  await page.getByLabel('Line Type:').selectOption('PTS');
  await expect(lineValue).toHaveValue('26.5');
  await expect(sources.getByRole('table')).toHaveCount(0);
  await openOddsTables(sources);
  await expect(books.and(page.locator('[aria-pressed="true"]'))).toHaveAccessibleName(/^Dabble/);
});
