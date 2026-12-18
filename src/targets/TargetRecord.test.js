import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import TargetRecord, { TargetGameRows } from './TargetRecord';
import * as statValues from './statValues';
const backtest = {
  target: { opponent: 'OKC' },
  statColumns: ['PTS'],
  proxy: 'Box-score proxies',
  players: [
    {
      canonicalId: 1,
      name: 'Player One',
      tricode: 'LAL',
      seasonAverages: { PTS: 20 },
      games: [
        { gameDate: '2026-03-01', stats: { PTS: 28 } },
        { gameDate: '2026-01-01', stats: { PTS: 18 } },
        { gameDate: '2026-02-01', stats: { PTS: 20 } },
      ],
    },
  ],
};
test('the record grades all games oldest first and states the aggregate, hit rate and margin', () => {
  render(<TargetRecord backtest={backtest} />);
  const summary = screen.getByRole('list', { name: 'Backtest summary' });
  expect(within(summary).getByRole('listitem', { name: 'Player-games' })).toHaveTextContent('3');
  expect(within(summary).getByRole('listitem', { name: 'PTS' })).toHaveTextContent('33%');
  expect(within(summary).getByRole('listitem', { name: 'PTS' })).toHaveTextContent('+2.0');
  // The aggregate headline is positive, even when fewer than half the games hit.
  expect(
    within(summary).getByText(
      (_, element) => element.tagName === 'B' && element.textContent === '+2.0 PTS/game',
    ),
  ).toHaveClass('is-hit');
  expect(within(summary).queryByRole('listitem', { name: 'Players' })).not.toBeInTheDocument();
  const cells = within(screen.getByRole('list', { name: /oldest to newest/ })).getAllByRole(
    'listitem',
  );
  expect(cells[0]).toHaveAttribute('title', expect.stringContaining('2026-01-01'));
  expect(cells[0]).toHaveClass('grade-miss-1');
  expect(cells[1]).toHaveClass('grade-neutral');
  expect(cells[2]).toHaveClass('grade-hit-4');
  expect(cells[2]).toHaveAttribute('title', expect.stringContaining('Player One'));
  expect(screen.getByText(/PTS vs the player/)).toBeVisible();
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
});

/*
 * The full arithmetic over every player-game used to run on every render, not
 * just the ones that changed the backtest, columns or graded column. A render
 * caused by anything else — a sibling prop, a parent re-render — should reuse
 * the memoized games and per-column aggregates rather than redo them.
 * aggregateEvidence is only ever called from that aggregate arithmetic (never
 * from the per-row grid labels), so its call count isolates the memoization.
 */
test('a re-render that changes nothing the record reads from does not recompute the aggregates', () => {
  const aggregateSpy = jest.spyOn(statValues, 'aggregateEvidence');
  const { rerender } = render(<TargetRecord backtest={backtest} />);
  const callsAfterFirstRender = aggregateSpy.mock.calls.length;
  expect(callsAfterFirstRender).toBeGreaterThan(0);

  rerender(<TargetRecord backtest={backtest}>{'an unrelated child'}</TargetRecord>);
  expect(aggregateSpy).toHaveBeenCalledTimes(callsAfterFirstRender);
  aggregateSpy.mockRestore();
});

test('the stats picker does not offer the Qualifier-only play-by-play stats', () => {
  render(<TargetRecord backtest={backtest} onPreferencesChange={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: 'stats ▾' }));
  const picker = screen.getByRole('group', { name: 'Stats picker' });
  expect(within(picker).getByRole('checkbox', { name: 'PTS/FGA' })).toBeInTheDocument();
  expect(within(picker).queryByText('Play-by-play')).not.toBeInTheDocument();
  expect(within(picker).queryByRole('checkbox', { name: 'SFD' })).not.toBeInTheDocument();
  expect(within(picker).queryByRole('checkbox', { name: 'xEFG%' })).not.toBeInTheDocument();
  expect(within(picker).queryByRole('checkbox', { name: '2PT_DIST' })).not.toBeInTheDocument();
});

test('the stats picker closes on Escape', () => {
  render(<TargetRecord backtest={backtest} onPreferencesChange={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: 'stats ▾' }));
  expect(screen.getByRole('group', { name: 'Stats picker' })).toBeInTheDocument();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('group', { name: 'Stats picker' })).not.toBeInTheDocument();
});

test('an empty player-minutes result explains that appearances were filtered', () => {
  render(
    <TargetRecord
      backtest={{
        ...backtest,
        target: { ...backtest.target, conditions: { playerMinutes: 36 } },
        players: [],
      }}
    />,
  );
  expect(
    screen.getByText('No qualifying appearances match these backtest conditions.'),
  ).toBeVisible();
});

test('grades intermediate margins against the record’s p90, without letting an outlier flatten them', () => {
  // Eleven absolute margins: 0,1,2,3,3,4,5,6,7,8,40. P90 is 8,
  // so +3 and -3 occupy step 2 (not floor's step 1); max scaling
  // would also incorrectly flatten both to step 1.
  const points = [20, 21, 22, 23, 17, 24, 25, 26, 27, 28, 60];
  render(
    <TargetRecord
      backtest={{
        ...backtest,
        players: [
          {
            ...backtest.players[0],
            games: points.map((PTS, index) => ({
              gameDate: `2026-01-${String(index + 1).padStart(2, '0')}`,
              stats: { PTS },
            })),
          },
        ],
      }}
    />,
  );
  expect(screen.getByRole('listitem', { name: /2026-01-04/ })).toHaveClass('grade-hit-2');
  expect(screen.getByRole('listitem', { name: /2026-01-05/ })).toHaveClass('grade-miss-2');
  expect(screen.getByRole('listitem', { name: /2026-01-07/ })).toHaveClass('grade-hit-3');
  expect(screen.getByRole('listitem', { name: /2026-01-11/ })).toHaveClass('grade-hit-4');
});

test('a zero-minute game is absent from per36 arithmetic and never graded as zero production', () => {
  render(
    <TargetRecord
      columns={['PTS/36']}
      gradedBy="PTS/36"
      backtest={{
        ...backtest,
        players: [
          {
            ...backtest.players[0],
            seasonTotals: { points: 30, minutes: 60 },
            seasonGames: 2,
            games: [
              { gameDate: '2026-01-01', line: { points: 12, minutes: 24 } },
              { gameDate: '2026-01-02', line: { points: 0, minutes: 0 } },
            ],
          },
        ],
      }}
    />,
  );
  const summary = screen.getByRole('listitem', { name: 'PTS/36' });
  expect(summary).toHaveTextContent('0%');
  expect(summary).toHaveTextContent('0.0 PTS/36');
  expect(summary).not.toHaveTextContent('player-games used');
  const absent = screen.getByRole('listitem', { name: /2026-01-02/ });
  expect(absent).toHaveClass('grade-unavailable');
  expect(absent).toHaveAttribute('title', expect.stringContaining('— PTS/36'));
});

const line = ({
  points,
  minutes,
  fieldGoalsMade = 0,
  fieldGoalsAttempted = 0,
  threesMade = 0,
  threesAttempted = 0,
  freeThrowsAttempted = 0,
}) => ({
  points,
  minutes,
  field_goals_made: fieldGoalsMade,
  field_goals_attempted: fieldGoalsAttempted,
  threes_made: threesMade,
  threes_attempted: threesAttempted,
  free_throws_attempted: freeThrowsAttempted,
});

const player = ({ name, seasonPoints, seasonMinutes = 30, gamePoints, gameMinutes = 30 }) => ({
  canonicalId: name,
  name,
  tricode: 'LAL',
  seasonTotals: line({ points: seasonPoints, minutes: seasonMinutes }),
  seasonGames: 1,
  games: [{ gameDate: '2026-01-01', line: line({ points: gamePoints, minutes: gameMinutes }) }],
});

const renderPointsRecord = (players, columns = ['PTS']) =>
  render(
    <TargetRecord
      backtest={{ ...backtest, statColumns: columns, players }}
      columns={columns}
      gradedBy={columns[0]}
    />,
  );

test.each([
  {
    name: 'same point gain at different starting levels',
    players: [
      player({ name: 'A', seasonPoints: 10, gamePoints: 15 }),
      player({ name: 'B', seasonPoints: 25, gamePoints: 30 }),
    ],
    headline: '+5.0 PTS/game',
    relative: '+28.6% vs baseline',
  },
  {
    name: 'a small baseline does not dominate the aggregate percentage',
    players: [
      player({ name: 'A', seasonPoints: 1, gamePoints: 3 }),
      player({ name: 'B', seasonPoints: 25, gamePoints: 30 }),
    ],
    headline: '+3.5 PTS/game',
    relative: '+26.9% vs baseline',
  },
])('$name', ({ players, headline, relative }) => {
  renderPointsRecord(players);
  const summary = screen.getByRole('listitem', { name: 'PTS' });
  expect(summary).toHaveTextContent(headline);
  expect(summary).toHaveTextContent(relative);
  expect(summary).toHaveTextContent('Hit rate 100%');
  expect(screen.getByRole('listitem', { name: 'Player-games' })).toHaveTextContent(
    '2 player-games',
  );
});

test('the raw and minutes-adjusted views keep the same reduced-minute game distinct', () => {
  const reducedMinutes = player({
    name: 'A',
    seasonPoints: 20,
    seasonMinutes: 30,
    gamePoints: 10,
    gameMinutes: 15,
  });
  const { rerender } = renderPointsRecord([reducedMinutes]);
  let summary = screen.getByRole('listitem', { name: 'PTS' });
  expect(summary).toHaveTextContent('-10.0 PTS/game');
  expect(
    within(summary).getByText(
      (_, element) => element.tagName === 'B' && element.textContent === '-10.0 PTS/game',
    ),
  ).toHaveClass('is-miss');
  expect(summary).toHaveTextContent('-50% vs baseline');

  rerender(
    <TargetRecord
      backtest={{ ...backtest, statColumns: ['PTS/36'], players: [reducedMinutes] }}
      columns={['PTS/36']}
      gradedBy="PTS/36"
    />,
  );
  summary = screen.getByRole('listitem', { name: 'PTS/36' });
  expect(summary).toHaveTextContent('0.0 PTS/36');
  expect(summary).toHaveTextContent('0% vs baseline');
});

test('minutes weighting keeps a short hot cameo from dominating a full appearance', () => {
  renderPointsRecord(
    [
      player({ name: 'A', seasonPoints: 18, seasonMinutes: 36, gamePoints: 3, gameMinutes: 2 }),
      player({ name: 'B', seasonPoints: 18, seasonMinutes: 36, gamePoints: 18, gameMinutes: 36 }),
    ],
    ['PTS/36'],
  );
  const summary = screen.getByRole('listitem', { name: 'PTS/36' });
  expect(summary).toHaveTextContent('+1.9 PTS/36');
  expect(summary).toHaveTextContent('+10.5% vs baseline');
});

test('efficiency aggregates use each column’s exposure and identify percentage-point units', () => {
  const season = line({
    points: 60,
    minutes: 90,
    fieldGoalsMade: 27,
    fieldGoalsAttempted: 60,
    threesMade: 18,
    threesAttempted: 30,
    freeThrowsAttempted: 20,
  });
  const games = [
    {
      gameDate: '2026-01-01',
      line: line({
        points: 30,
        minutes: 30,
        fieldGoalsMade: 12,
        fieldGoalsAttempted: 30,
        threesMade: 9,
        threesAttempted: 15,
        freeThrowsAttempted: 0,
      }),
    },
    {
      gameDate: '2026-01-02',
      line: line({
        points: 10,
        minutes: 30,
        fieldGoalsMade: 2,
        fieldGoalsAttempted: 4,
        threesMade: 1,
        threesAttempted: 2,
        freeThrowsAttempted: 10,
      }),
    },
  ];
  render(
    <TargetRecord
      backtest={{
        ...backtest,
        statColumns: ['FG%', '3P%', 'TS%', 'PTS/FGA'],
        players: [
          {
            ...player({ name: 'A', seasonPoints: 60, gamePoints: 30 }),
            seasonTotals: season,
            seasonGames: 2,
            games,
          },
        ],
      }}
      columns={['FG%', '3P%', 'TS%', 'PTS/FGA']}
      gradedBy="FG%"
    />,
  );
  expect(screen.getByRole('listitem', { name: 'FG%' })).toHaveTextContent('-3.8 pp');
  expect(screen.getByRole('listitem', { name: 'FG%' })).toHaveTextContent('-8.5% vs baseline');
  expect(screen.getByRole('listitem', { name: '3P%' })).toHaveTextContent('-1.2 pp');
  expect(screen.getByRole('listitem', { name: '3P%' })).toHaveTextContent('-2% vs baseline');
  expect(screen.getByRole('listitem', { name: 'TS%' })).toHaveTextContent('+8.5 pp');
  expect(screen.getByRole('listitem', { name: 'TS%' })).toHaveTextContent('+19.4% vs baseline');
  expect(
    within(screen.getByRole('listitem', { name: 'PTS/FGA' })).getByText(
      (_, element) => element.tagName === 'B' && element.textContent === '+0.2 PTS/FGA',
    ),
  ).toBeInTheDocument();
  expect(screen.getByRole('listitem', { name: 'PTS/FGA' })).toHaveTextContent('+17.6% vs baseline');
});

test('distinct player baselines remain distinct across multiple games', () => {
  render(
    <TargetRecord
      backtest={{
        ...backtest,
        players: [
          {
            ...player({ name: 'A', seasonPoints: 10, gamePoints: 15 }),
            games: [
              { gameDate: '2026-01-01', stats: { PTS: 15 } },
              { gameDate: '2026-01-02', stats: { PTS: 5 } },
            ],
          },
          {
            ...player({ name: 'B', seasonPoints: 30, gamePoints: 40 }),
            games: [{ gameDate: '2026-01-01', stats: { PTS: 40 } }],
          },
        ],
      }}
    />,
  );
  const summary = screen.getByRole('listitem', { name: 'PTS' });
  expect(summary).toHaveTextContent('+3.3 PTS/game');
  expect(summary).toHaveTextContent('+20% vs baseline');
  expect(summary).toHaveTextContent('Hit rate 67%');
});

test('per36 weighting keeps distinct player rates and unequal appearances separate', () => {
  const playerA = {
    ...player({ name: 'A', seasonPoints: 18, seasonMinutes: 36, gamePoints: 3, gameMinutes: 2 }),
    games: [{ gameDate: '2026-01-01', line: line({ points: 3, minutes: 2 }) }],
  };
  const playerB = {
    ...player({ name: 'B', seasonPoints: 48, seasonMinutes: 72, gamePoints: 24, gameMinutes: 36 }),
    games: [
      { gameDate: '2026-01-02', line: line({ points: 24, minutes: 36 }) },
      { gameDate: '2026-01-03', line: line({ points: 24, minutes: 36 }) },
    ],
  };
  renderPointsRecord([playerA, playerB], ['PTS/36']);
  const summary = screen.getByRole('listitem', { name: 'PTS/36' });
  expect(summary).toHaveTextContent('+1.0 PTS/36');
  expect(summary).toHaveTextContent('+4.1% vs baseline');
  expect(screen.getByRole('listitem', { name: 'Player-games' })).toHaveTextContent(
    '3 player-games',
  );
});

test('rounds aggregate values before choosing a sign, so a tiny negative is not negative zero', () => {
  render(
    <TargetRecord
      backtest={{
        ...backtest,
        players: [
          {
            ...backtest.players[0],
            seasonAverages: { PTS: 10 },
            games: [{ gameDate: '2026-01-01', stats: { PTS: 9.96 } }],
          },
        ],
      }}
    />,
  );
  const summary = screen.getByRole('listitem', { name: 'PTS' });
  expect(summary).toHaveTextContent('0.0 PTS/game');
  expect(summary).not.toHaveTextContent('-0.0');
});

test('zero expected production keeps the absolute result and drops relative change', () => {
  renderPointsRecord([player({ name: 'A', seasonPoints: 0, gamePoints: 3 })]);
  const summary = screen.getByRole('listitem', { name: 'PTS' });
  expect(summary).toHaveTextContent('+3.0 PTS/game');
  expect(summary).toHaveTextContent('— vs baseline');
});

test('missing game values reduce aggregate evidence without changing the valid hit-rate sample', () => {
  render(
    <TargetRecord
      backtest={{
        ...backtest,
        players: [
          {
            ...backtest.players[0],
            seasonAverages: { PTS: 10 },
            games: [
              { gameDate: '2026-01-01', stats: { PTS: 15 } },
              { gameDate: '2026-01-02', stats: {} },
            ],
          },
        ],
      }}
    />,
  );
  const summary = screen.getByRole('listitem', { name: 'PTS' });
  expect(summary).toHaveTextContent('+5.0 PTS/game');
  expect(summary).toHaveTextContent('+50% vs baseline');
  expect(summary).toHaveTextContent('Hit rate 100%');
  expect(summary).not.toHaveTextContent('player-games used');
  expect(screen.getByRole('listitem', { name: /2026-01-02/ })).toHaveClass('grade-unavailable');
});

test('an efficiency denominator of zero excludes that game from the aggregate', () => {
  const season = line({
    points: 20,
    minutes: 60,
    fieldGoalsMade: 10,
    fieldGoalsAttempted: 20,
  });
  render(
    <TargetRecord
      backtest={{
        ...backtest,
        statColumns: ['FG%'],
        players: [
          {
            ...player({ name: 'A', seasonPoints: 20, gamePoints: 10 }),
            seasonTotals: season,
            games: [
              {
                gameDate: '2026-01-01',
                line: line({ points: 10, minutes: 30, fieldGoalsMade: 5, fieldGoalsAttempted: 10 }),
              },
              {
                gameDate: '2026-01-02',
                line: line({ points: 0, minutes: 30, fieldGoalsMade: 0, fieldGoalsAttempted: 0 }),
              },
            ],
          },
        ],
      }}
      columns={['FG%']}
      gradedBy="FG%"
    />,
  );
  const summary = screen.getByRole('listitem', { name: 'FG%' });
  expect(summary).toHaveTextContent('0.0 pp');
  expect(summary).not.toHaveTextContent('player-games used');
  expect(screen.getByRole('listitem', { name: /2026-01-02/ })).toHaveClass('grade-unavailable');
});

test('missing minutes and legacy rates remain visible individually but leave aggregates unavailable', () => {
  const { rerender } = render(
    <TargetRecord
      backtest={{
        ...backtest,
        players: [
          {
            ...backtest.players[0],
            seasonAverages: { PTS: 20 },
            games: [{ gameDate: '2026-01-01', stats: { PTS: 25 } }],
          },
        ],
      }}
    />,
  );
  let summary = screen.getByRole('listitem', { name: 'PTS' });
  expect(summary).toHaveTextContent('+5.0 PTS/game');

  rerender(
    <TargetRecord
      backtest={{
        ...backtest,
        statColumns: ['FG%'],
        players: [
          {
            ...backtest.players[0],
            seasonAverages: { 'FG%': 50 },
            games: [{ gameDate: '2026-01-01', stats: { 'FG%': 60 } }],
          },
        ],
      }}
      columns={['FG%']}
      gradedBy="FG%"
    />,
  );
  summary = screen.getByRole('listitem', { name: 'FG%' });
  expect(summary).toHaveTextContent('— pp');
  expect(summary).toHaveTextContent('Hit rate 100% · 1 player-games');
  expect(summary).not.toHaveTextContent('player-games used');
  expect(screen.getByRole('listitem', { name: /2026-01-01/ })).toHaveAttribute(
    'title',
    expect.stringContaining('+10.0 margin'),
  );
});

test('an empty record has no aggregate evidence', () => {
  render(<TargetRecord backtest={{ ...backtest, players: [] }} />);
  expect(screen.getByRole('listitem', { name: 'Player-games' })).toHaveTextContent('0');
  expect(screen.getByRole('listitem', { name: 'PTS' })).toHaveTextContent('— PTS/game');
  expect(screen.getByRole('listitem', { name: 'PTS' })).toHaveTextContent('— vs baseline');
});

/*
 * A row hands off to the Log Workspace on that player's games against the
 * opponent, in the Backtest's season: the log's own default is the newest
 * offered season, which may not be the one this row was read from.
 */
const handoff = (season) => {
  const { unmount } = render(
    <MemoryRouter>
      <TargetGameRows backtest={{ ...backtest, ...season }} columns={['PTS']} gradedBy="PTS" />
    </MemoryRouter>,
  );
  const href = screen
    .getAllByRole('link', { name: 'Player One games vs OKC' })[0]
    .getAttribute('href');
  unmount();
  return href;
};

test.each([
  [{ season: '2026-27', seasonReason: 'requested', publishedSeason: '2025-26' }, '2026-27'],
  [{ season: '2025-26', seasonReason: 'default', publishedSeason: '2026-27' }, '2025-26'],
  [{ season: '2025-26', seasonReason: 'default', publishedSeason: '2025-26' }, '2025-26'],
  [{ season: '2025-26', seasonReason: 'published' }, '2025-26'],
  [{ season: '2025-26', seasonReason: 'fallback_no_games' }, '2025-26'],
  [{ season: '2024-25' }, '2024-25'],
])('a Backtest read of %o opens the log on %s', (season, expected) => {
  expect(handoff(season)).toBe(
    `/?player_name=Player+One&season_filter=${expected}&opponent_tricode=OKC`,
  );
});

test('a Backtest that names no season opens the log on its default', () => {
  expect(handoff({})).toBe('/?player_name=Player+One&opponent_tricode=OKC');
});

test('the Backtest says how many players the Position left out, and shows each Position beside the name', () => {
  const withPositions = {
    ...backtest,
    summary: { players: 1, games: 3, playersWithoutPosition: 2 },
    players: [{ ...backtest.players[0], position: 'Big' }],
  };
  const { rerender } = render(
    <MemoryRouter>
      <TargetRecord backtest={withPositions} />
      <TargetGameRows backtest={withPositions} />
    </MemoryRouter>,
  );
  expect(screen.getByText('2 players left out: no listed position.')).toBeVisible();
  expect(
    within(screen.getByRole('region', { name: 'Backtest games' })).getAllByText('Big'),
  ).toHaveLength(3);

  const one = {
    ...withPositions,
    summary: { ...withPositions.summary, playersWithoutPosition: 1 },
  };
  rerender(
    <MemoryRouter>
      <TargetRecord backtest={one} />
    </MemoryRouter>,
  );
  expect(screen.getByText('1 player left out: no listed position.')).toBeVisible();

  // Nothing was left out, or no Position Qualifier was asked: no line at all.
  const none = {
    ...withPositions,
    summary: { ...withPositions.summary, playersWithoutPosition: 0 },
  };
  rerender(
    <MemoryRouter>
      <TargetRecord backtest={none} />
    </MemoryRouter>,
  );
  expect(screen.queryByText(/left out/)).not.toBeInTheDocument();
});

const cornerThree = { base: 'shot_zones', sliceKey: 'Corner 3', comparator: 'at_or_above' };
const spotUp = { base: 'play_types', sliceKey: 'Spotup', comparator: 'at_or_above' };
const seasonedBacktest = (qualifiers, dietSeasons, season = '2026-27') => ({
  ...backtest,
  season,
  target: { opponent: 'MIN', qualifiers: [{ base: 'position', groups: ['Wing'] }, ...qualifiers] },
  players: [
    {
      ...backtest.players[0],
      shares: dietSeasons.map((dietSeason) => ({
        share: 0.4,
        leagueAverageShare: 0.2,
        dietSeason,
      })),
    },
    {
      ...backtest.players[0],
      canonicalId: 2,
      name: 'Player Two',
      games: [{ gameDate: '2026-01-02', stats: { PTS: 22 } }],
      shares: qualifiers.map(() => ({
        share: 0.4,
        leagueAverageShare: 0.2,
        dietSeason: season,
      })),
    },
  ],
});

const renderSeasoned = (Component, qualifiers, dietSeasons, season) =>
  render(
    <MemoryRouter>
      <Component backtest={seasonedBacktest(qualifiers, dietSeasons, season)} />
    </MemoryRouter>,
  );

test('a game row tags a player whose share comes from last season’s Diet, and only that player', () => {
  renderSeasoned(TargetGameRows, [cornerThree], ['2025-26']);
  const rowsOf = (name) =>
    screen.getAllByRole('link', { name: `${name} games vs MIN` }).map((link) => link.closest('li'));
  expect(rowsOf('Player One')).toHaveLength(3);
  for (const row of rowsOf('Player One')) {
    expect(row).toHaveTextContent('Player One LAL2025-26 Diet');
    expect(within(row).getByText('2025-26 Diet')).toBeVisible();
  }
  expect(rowsOf('Player Two')[0]).not.toHaveTextContent('Diet');
});

test('with several Diet Qualifiers, the tag names which share fell back', () => {
  renderSeasoned(TargetGameRows, [cornerThree, spotUp], ['2026-27', '2025-26']);
  const row = screen.getAllByRole('link', { name: 'Player One games vs MIN' })[0].closest('li');
  expect(within(row).getByText('Spot up 2025-26 Diet')).toBeVisible();
  expect(row).not.toHaveTextContent('Corner 3');
  cleanup();
  renderSeasoned(TargetGameRows, [cornerThree, spotUp], ['2025-26', '2025-26']);
  const both = screen.getAllByRole('link', { name: 'Player One games vs MIN' })[0].closest('li');
  expect(within(both).getByText('Corner 3 2025-26 Diet')).toBeVisible();
  expect(within(both).getByText('Spot up 2025-26 Diet')).toBeVisible();
});

test.each(['2026-27', '2025-26'])(
  'a share read from a %s Backtest’s own season carries no tag',
  (season) => {
    renderSeasoned(TargetGameRows, [cornerThree], [season], season);
    expect(screen.getAllByRole('link', { name: 'Player One games vs MIN' })).toHaveLength(3);
    expect(screen.queryByText(/Diet/)).not.toBeInTheDocument();
  },
);

test('a 2025-26 Backtest tags a share read from 2024-25', () => {
  renderSeasoned(TargetGameRows, [cornerThree], ['2024-25'], '2025-26');
  const row = screen.getAllByRole('link', { name: 'Player One games vs MIN' })[0].closest('li');
  expect(within(row).getByText('2024-25 Diet')).toBeVisible();
});

test('a share with no season sent carries no tag', () => {
  renderSeasoned(TargetGameRows, [cornerThree], [undefined]);
  expect(screen.getAllByRole('link', { name: 'Player One games vs MIN' })).toHaveLength(3);
  expect(screen.queryByText(/Diet/)).not.toBeInTheDocument();
});

test('the card says how many players qualify on last season’s Diet and labels their games', () => {
  renderSeasoned(TargetRecord, [cornerThree], ['2025-26']);
  expect(screen.getByText('1 player qualifies on 2025-26 Diet shares.')).toBeVisible();
  expect(screen.getByRole('listitem', { name: /2026-03-01 · Player One/ })).toHaveAttribute(
    'title',
    expect.stringMatching(/ · 2025-26 Diet$/),
  );
  expect(screen.getByRole('listitem', { name: /Player Two/ })).not.toHaveAttribute(
    'title',
    expect.stringContaining('Diet'),
  );
  cleanup();
  renderSeasoned(TargetRecord, [cornerThree], ['2026-27']);
  expect(screen.queryByText(/Diet shares/)).not.toBeInTheDocument();
});
