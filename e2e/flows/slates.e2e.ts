// Flow: Slates (/matchups). A signed-in reader opens a dated slate, steps
// between dates, reaches an empty slate, and recovers from a rejected one;
// the chosen game's preview opens the game page in the state each link names.
import { expect } from 'e2e';
import { historicalMatchupPayload, slateGame, slatePayload } from '../fixtures/courtai.js';
import { freezeClock, overflowsHorizontally, signedInTest } from './support/courtai.ts';

signedInTest(
  'a dated slate lists its game and the date controls step through the calendar',
  { tags: ['critical'] },
  async ({ app, screen, browser, api }) => {
    await freezeClock(browser, '2026-04-01T02:00:00Z'); // March 31 in New York.
    await app.open('/matchups?date=2026-01-15');

    await expect(screen.getByRole('heading', 'Thu, Jan 15')).toBeVisible();
    await expect(screen.getByRole('button', { name: /^LAL @ BOS, / })).toBeVisible();
    await expect(screen.getByLabel('Slate date')).toHaveValue('2026-01-15');
    await expect(screen.getByRole('region', 'Lakers @ Celtics')).toBeVisible();
    expect(api.sent('/api/games/slate')[0].search.get('date')).toBe('2026-01-15');
    expect(await overflowsHorizontally(browser)).toBe(false);

    await screen.getByRole('button', 'Next date').tap();
    await expect(browser).toHaveURL('/matchups?date=2026-01-16');
    await expect(screen.getByRole('heading', 'Fri, Jan 16')).toBeVisible();

    await expect(screen.getByLabel('Slate date')).toHaveValue('2026-01-16');
    await screen.getByRole('button', 'Previous date').tap();
    await expect(browser).toHaveURL('/matchups?date=2026-01-15');
    await expect(screen.getByLabel('Slate date')).toHaveValue('2026-01-15');

    await screen.getByLabel('Slate date').fill('2026-03-29');
    await expect(browser).toHaveURL('/matchups?date=2026-03-29');
    await expect(screen.getByRole('button', { name: /^LAC @ MIL, / })).toBeVisible();
    await expect(screen.getByLabel('Slate date')).toHaveValue('2026-03-29');

    const today = '2026-03-31';
    await screen.getByRole('button', 'Today').tap();
    await expect(browser).toHaveURL(`/matchups?date=${today}`);
    await expect(screen.getByLabel('Slate date')).toHaveValue(today);
    await expect(screen.getByRole('button', 'Today')).toHaveCount(0);
  },
);

signedInTest(
  'no date and no games today opens the next game day and shows it in the URL',
  async ({ app, screen, browser, api }) => {
    await api.override({
      '/api/games/slate': (request) => {
        const search = new URL(request.url()).searchParams;
        // The open request names no date; the URL only follows the answer.
        return {
          body: slatePayload('2026-10-20', [slateGame], {
            previousGameDate: '2026-04-12',
            fallback: search.has('date') ? null : 'next_game_day',
          }),
        };
      },
    });
    await app.open('/matchups');

    await expect(browser).toHaveURL('/matchups?date=2026-10-20');
    await expect(screen.getByRole('heading', 'Tue, Oct 20')).toBeVisible();
    await expect(screen.getByLabel('Slate date')).toHaveValue('2026-10-20');
    await expect(screen.getByText('No games on this slate.')).toHaveCount(0);
    await expect(screen.getByRole('button', { name: /^LAL @ BOS, / })).toBeVisible();
    const [first, ...rest] = api.sent('/api/games/slate', 'GET');
    expect([first.search.get('fallback'), first.search.has('date'), rest]).toEqual([
      'next_game_day',
      false,
      [],
    ]);
    // Targets are read for the resolved day, not for today.
    const reads = api.sent('/api/user/targets/resolve', 'GET');
    expect(reads.map((read) => read.search.get('date'))).toEqual(['2026-10-20']);
  },
);

signedInTest('a date with no games says so', async ({ app, screen, api }) => {
  await api.override({ '/api/games/slate': { body: slatePayload('2026-01-14', []) } });
  await app.open('/matchups?date=2026-01-14');

  await expect(screen.getByRole('heading', 'Wed, Jan 14')).toBeVisible();
  await expect(screen.getByText('No games on this slate.')).toBeVisible();
});

signedInTest(
  'a rejected slate shows the reason and leaves date navigation usable',
  async ({ app, screen, api }) => {
    await api.override({
      '/api/games/slate': {
        status: 503,
        body: { error: { code: 'provider_unavailable', message: 'Schedule is unavailable.' } },
      },
    });
    await app.open('/matchups?date=2026-01-15');

    await expect(screen.getByRole('alert')).toContainText('Schedule is unavailable.');
    await expect(screen.getByRole('button', 'Next date')).toBeEnabled();
    await expect(screen.getByLabel('Slate date')).toBeEnabled();
    await api.override({});
    await screen.getByLabel('Slate date').fill('2026-03-29');
    await expect(screen.getByRole('button', { name: /^LAC @ MIL, / })).toBeVisible();
  },
);

signedInTest(
  'the agent moves the slate to another date',
  { tags: ['agent'] },
  async ({ app, agent, screen, browser }) => {
    await app.open('/matchups?date=2026-01-15');
    await expect(screen.getByRole('button', { name: /^LAL @ BOS, / })).toBeVisible();

    await agent.act('show the slate for {date}', { params: { date: 'March 29, 2026' } });
    await expect(browser).toHaveURL('/matchups?date=2026-03-29');
    await expect(screen.getByRole('button', { name: /^LAC @ MIL, / })).toBeVisible();
  },
);

signedInTest(
  'a Slate with no date shows the day the backend answers for, today in New York',
  async ({ app, screen, browser, api }) => {
    // The backend names the day (crf04/statsplus#242); today having games, it
    // answers today's with no fallback and the URL is left alone.
    await api.override({
      '/api/games/slate': { body: slatePayload('2026-03-31', [slateGame]) },
    });
    await freezeClock(browser, '2026-04-01T02:00:00Z'); // March 31 in New York.
    await app.open('/matchups');

    await expect(screen.getByRole('heading', 'Tue, Mar 31')).toBeVisible();
    await expect(screen.getByLabel('Slate date')).toHaveValue('2026-03-31');
    await expect(screen.getByRole('button', 'Today')).toHaveCount(0);
    const [request] = api.sent('/api/games/slate');
    expect([request.search.has('date'), request.search.get('fallback')]).toEqual([
      false,
      'next_game_day',
    ]);
    await expect(browser).toHaveURL('/matchups');
  },
);

signedInTest(
  'an empty Slate jumps to the neighbouring game days',
  async ({ app, screen, browser, api }) => {
    await api.override({
      '/api/games/slate': {
        body: slatePayload('2026-02-10', [], {
          previousGameDate: '2026-02-09',
          nextGameDate: '2026-02-11',
        }),
      },
    });
    await app.open('/matchups?date=2026-02-10');

    await expect(screen.getByText('No games on this slate.')).toBeVisible();
    await expect(
      screen.getByRole('button', 'Previous game day Monday, February 9, 2026'),
    ).toBeVisible();
    await api.override({});
    await screen.getByRole('button', 'Next game day Wednesday, February 11, 2026').tap();

    await expect(browser).toHaveURL('/matchups?date=2026-02-11');
    await expect(screen.getByRole('heading', 'Wed, Feb 11')).toBeVisible();
    await expect(screen.getByRole('button', { name: /^LAL @ BOS, / })).toBeVisible();
    expect(api.sent('/api/games/slate').at(-1)?.search.get('date')).toBe('2026-02-11');
  },
);

signedInTest(
  'a slate scored from an earlier season says so once under the board',
  async ({ app, screen, browser, api }) => {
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
    });
    await app.open('/matchups?date=2026-01-15');
    await expect(screen.getByRole('button', { name: /^LAL @ BOS, / })).toBeVisible();
    await expect(
      screen.getByText(
        'Scores use 2025-26 team defense and Diets until every team has played 10 games.',
      ),
    ).toBeVisible();
    expect(await overflowsHorizontally(browser)).toBe(false);
    await app.screenshot('slate-trailing-note');
  },
);

signedInTest(
  "the chosen game's preview reads its funnels and Points lines and links into the game",
  { tags: ['critical'] },
  async ({ app, screen, browser, api }) => {
    await api.override({
      '/api/games/slate': {
        body: slatePayload('2026-01-15', [historicalMatchupPayload.game, slateGame]),
      },
    });
    await app.open('/matchups?date=2026-01-15');

    // The earliest tip is chosen, and its matchup is read before any other.
    const card = screen.getByRole('button', { name: /^LAL @ BOS, / });
    await expect(card).toHaveAttribute('aria-current', 'true');
    const lal = screen.getByRole('region', 'What LAL allows');
    await expect(lal.getByText('13 at ≥1σ')).toBeVisible();
    // Four it allows more of, then four it allows less of.
    await expect(lal.getByRole('link', /above league/)).toHaveCount(4);
    await expect(lal.getByRole('link', /below league/)).toHaveCount(4);
    const reads = api.sent('/api/games/matchup').map((request) => request.search.get('game_id'));
    expect(reads[0]).toBe('0022500584');
    expect(await overflowsHorizontally(browser)).toBe(false);
    await app.screenshot('slate-preview');

    await lal.getByRole('button', 'Show all 13').tap();
    await expect(lal.getByRole('link')).toHaveCount(13);
    await expect(
      lal.getByRole('link', 'LAL allows OREB off 2PT misses 14% above league, rank 27 of 30'),
    ).toHaveAttribute('href', '/matchups/0022500584?team=1610612747&deviation=1');

    // ≥2σ narrows both defenses; LAL has nothing there and offers ≥1σ back.
    await screen.getByRole('group', 'Deviation').getByRole('button', '≥2σ').tap();
    await expect(lal.getByText(/^Nothing 2σ from league\./)).toBeVisible();
    const bos = screen.getByRole('region', 'What BOS allows');
    await expect(bos.getByText('1 at ≥2σ')).toBeVisible();
    await expect(bos.getByRole('link', /above league/)).toHaveAttribute(
      'href',
      '/matchups/0022500584?team=1610612738&deviation=2',
    );
    await lal.getByRole('button', 'Show ≥1σ').tap();
    await expect(lal.getByText('13 at ≥1σ')).toBeVisible();

    const lebron = screen.getByRole('region', 'LAL lines').getByRole('link', /^LeBron James/);
    await expect(lebron).toContainText('27.5');
    await expect(lebron).toHaveAttribute('href', '/matchups/0022500584?player=2544');
    await expect(screen.getByRole('link', { name: /^Open game/ })).toHaveAttribute(
      'href',
      '/matchups/0022500584',
    );

    // Another card chooses its game; coming back is instant.
    await screen.getByRole('button', { name: /^LAC @ MIL, / }).tap();
    await expect(screen.getByRole('region', 'Clippers @ Bucks')).toBeVisible();
    await expect(screen.getByRole('link', { name: /^Open game/ })).toHaveAttribute(
      'href',
      `/matchups/${historicalMatchupPayload.game.game_id}`,
    );
    await card.tap();
    await expect(lal.getByText('13 at ≥1σ')).toBeVisible();

    // Above its funnels, each defense's biggest soft spot by position opens
    // its Defense Sheet; LAL's figures are all below players' own averages.
    await expect(lal.getByRole('link', /vs their own averages/)).toHaveCount(0);
    const softSpot = bos.getByRole('link', /vs their own averages/);
    await expect(softSpot).toHaveAccessibleName(
      'BOS allows Bigs PTS +15% vs their own averages, rank 24 of 30',
    );
    await softSpot.tap();
    await expect(browser).toHaveURL('/matchups/0022500584?team=1610612738');
  },
);
