import { clearRevisitCaches, readRevisit } from '../revisitCache';
import { apiClient } from '../config';
import { SeasonAfterGameError, SeasonUnavailableError } from '../servingSeason';
import {
  createTarget,
  decodeDietBaselines,
  decodeConditions,
  decodeSeasonMinutes,
  fetchSeasonMinutes,
  fetchDietBaselines,
  decodeBacktest,
  decodeBacktests,
  decodePreview,
  decodeResolvedTargets,
  decodeTargets,
  deleteTarget,
  fetchResolvedTargets,
  fetchTargetBacktest,
  fetchTargetBacktests,
  fetchTargetPreview,
  fetchTargets,
  updateTarget,
} from './targetsApi';

jest.mock('../config', () => ({
  apiClient: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), delete: jest.fn() },
  getApiUrl: (name) =>
    ({
      TARGETS: '/api/user/targets',
      TARGET_PREVIEW: '/api/user/targets/preview',
      TARGET_BACKTESTS: '/api/user/targets/backtests',
      DIET_BASELINES: '/api/diet/baselines',
      TEAM_SEASON_MINUTES: '/api/teams',
    })[name],
}));

const wireTarget = {
  id: 7,
  opponent: 'OKC',
  title: 'OKC vs Corner 3 ≥ 40%',
  note: 'Leaks the corner late.',
  created_at: '2026-04-08T15:12:00Z',
  qualifiers: [
    { base: 'shot_zones', slice_key: 'Corner 3', comparator: 'at_or_above', threshold: 0.4 },
  ],
};

beforeEach(() => {
  jest.clearAllMocks();
});

test('decodes the list to what the UI needs, keeping the backend order', () => {
  expect(
    decodeTargets({
      success: true,
      targets: [wireTarget, { ...wireTarget, id: 8, opponent: 'BOS', note: null }],
    }),
  ).toEqual([
    {
      id: 7,
      opponent: 'OKC',
      title: 'OKC vs Corner 3 ≥ 40%',
      note: 'Leaks the corner late.',
      createdAt: '2026-04-08T15:12:00Z',
      qualifiers: [
        { base: 'shot_zones', sliceKey: 'Corner 3', comparator: 'at_or_above', threshold: 0.4 },
      ],
    },
    {
      id: 8,
      opponent: 'BOS',
      title: 'OKC vs Corner 3 ≥ 40%',
      note: '',
      createdAt: '2026-04-08T15:12:00Z',
      qualifiers: [
        { base: 'shot_zones', sliceKey: 'Corner 3', comparator: 'at_or_above', threshold: 0.4 },
      ],
    },
  ]);
});

test('refuses a response that is not the documented list', () => {
  expect(() => decodeTargets({ success: true })).toThrow(/invalid response/i);
  // Every Target is opened by id, so a record without one cannot be reached.
  expect(() => decodeTargets({ targets: [{ ...wireTarget, id: undefined }] })).toThrow(
    /invalid response/i,
  );
  // The title is the backend's to derive, so a record without one is unusable.
  expect(() => decodeTargets({ targets: [{ ...wireTarget, title: undefined }] })).toThrow(
    /invalid response/i,
  );
  // A player fits by meeting every Qualifier, so no Qualifiers means no filter.
  expect(() => decodeTargets({ targets: [{ ...wireTarget, qualifiers: [] }] })).toThrow(
    /invalid response/i,
  );
  expect(() =>
    decodeTargets({
      targets: [{ ...wireTarget, qualifiers: [{ ...wireTarget.qualifiers[0], threshold: 40 }] }],
    }),
  ).toThrow(/invalid response/i);
  expect(() =>
    decodeTargets({
      targets: [
        { ...wireTarget, qualifiers: [{ ...wireTarget.qualifiers[0], comparator: 'gte' }] },
      ],
    }),
  ).toThrow(/invalid response/i);
});

test('fetches the list from the documented path', async () => {
  apiClient.get.mockResolvedValue({ data: { success: true, targets: [] } });
  const controller = new AbortController();

  await expect(fetchTargets({ signal: controller.signal })).resolves.toEqual([]);
  expect(apiClient.get).toHaveBeenCalledWith('/api/user/targets', {
    signal: controller.signal,
  });
});

/*
 * Create is the one mutation that answers with a record. A surface that
 * confirms a save by name shows the title the backend derived, so the created
 * Target has to come back decoded rather than be inferred from what was sent.
 */
test('creates a Target with the wire shape of its Qualifiers and returns what was stored', async () => {
  apiClient.post.mockResolvedValue({ data: { success: true, target: wireTarget } });

  await expect(
    createTarget({
      opponent: 'OKC',
      note: 'Leaks the corner late.',
      qualifiers: [
        { base: 'shot_zones', sliceKey: 'Corner 3', comparator: 'at_or_above', threshold: 0.4 },
      ],
    }),
  ).resolves.toMatchObject({ id: 7, title: 'OKC vs Corner 3 ≥ 40%' });

  expect(apiClient.post).toHaveBeenCalledWith('/api/user/targets', {
    opponent: 'OKC',
    note: 'Leaks the corner late.',
    qualifiers: [
      { base: 'shot_zones', slice_key: 'Corner 3', comparator: 'at_or_above', threshold: 0.4 },
    ],
  });
});

test('edits only the Qualifiers and the note of one Target', async () => {
  apiClient.patch.mockResolvedValue({ data: { success: true } });

  await updateTarget({
    id: 7,
    note: '',
    qualifiers: [
      { base: 'play_types', sliceKey: 'Transition', comparator: 'at_or_below', threshold: 0.15 },
    ],
  });

  expect(apiClient.patch).toHaveBeenCalledWith('/api/user/targets/7', {
    note: '',
    qualifiers: [
      { base: 'play_types', slice_key: 'Transition', comparator: 'at_or_below', threshold: 0.15 },
    ],
  });
});

test('deletes one Target by id', async () => {
  apiClient.delete.mockResolvedValue({ data: { success: true } });

  await deleteTarget({ id: 7 });

  expect(apiClient.delete).toHaveBeenCalledWith('/api/user/targets/7');
});

const wireResolvedLive = {
  target: wireTarget,
  game: {
    game_id: '0022500584',
    scheduled_at: '2026-01-16T00:30:00Z',
    status: { state: 'scheduled', label: 'Scheduled' },
    away: { team_id: 1610612747, tricode: 'LAL', name: 'Los Angeles Lakers' },
    home: { team_id: 1610612760, tricode: 'OKC', name: 'Oklahoma City Thunder' },
    opponent: { team_id: 1610612760, tricode: 'OKC', name: 'Oklahoma City Thunder' },
    opposing_team: { team_id: 1610612747, tricode: 'LAL', name: 'Los Angeles Lakers' },
  },
  context: [
    {
      base: 'shot_zones',
      slice_key: 'Corner 3',
      label: 'Corner 3',
      availability: {
        season: { status: 'available', unavailable_reason: null },
        last_15: { status: 'available', unavailable_reason: null },
      },
      metrics: [
        {
          key: 'Corner 3:FGA',
          label: 'Corner 3 FGA',
          markets: ['FGA', 'FG3A'],
          opponent: {
            season: {
              allowed_per_48: 9.4,
              percent_vs_league_average: 9.7,
              sigma_deviation: 1.2,
              rank: 27,
            },
            last_15: {
              allowed_per_48: 8.1,
              percent_vs_league_average: -4.2,
              sigma_deviation: -0.6,
              rank: 11,
            },
          },
          league: {
            season: { average_allowed_per_48: 8.6, sigma: 0.7 },
            last_15: { average_allowed_per_48: 8.5, sigma: 0.6 },
          },
        },
      ],
    },
  ],
  availability: {
    status: 'available',
    source: 'player_pool',
    context: 'current',
    unavailable_reason: null,
  },
  players: [
    {
      canonical_id: 2544,
      name: 'LeBron James',
      team_id: 1610612747,
      tricode: 'LAL',
      posted_markets: ['PTS'],
      injury_badge_ref: null,
      season_scoring: 25.4,
      thin: false,
      shares: [
        { base: 'shot_zones', slice_key: 'Corner 3', share: 0.44, league_average_share: 0.2 },
      ],
    },
  ],
};

const wireResolvedIdle = {
  target: { ...wireTarget, id: 8, opponent: 'MIA' },
  game: null,
  context: [],
  availability: {
    status: 'unavailable',
    source: null,
    context: null,
    unavailable_reason: 'opponent_idle',
  },
  players: [],
};

const resolvePayload = (targets) => ({ success: true, slate_date: '2026-01-15', targets });

test('decodes a live Target into the readings and fits the day-scoped surfaces render', () => {
  expect(decodeResolvedTargets(resolvePayload([wireResolvedLive]))).toEqual({
    slateDate: '2026-01-15',
    entries: [
      {
        target: expect.objectContaining({ id: 7, opponent: 'OKC' }),
        game: {
          gameId: '0022500584',
          scheduledAt: '2026-01-16T00:30:00.000Z',
          status: { state: 'scheduled', label: 'Scheduled' },
          // Which side is at home, so a Target can name the game the way the
          // Slate row does; and which side it is about, so it can name the
          // pool it filtered.
          away: { tricode: 'LAL' },
          home: { tricode: 'OKC' },
          opponent: { tricode: 'OKC' },
          opposingTeam: { tricode: 'LAL' },
        },
        availability: { status: 'available', source: 'player_pool', unavailableReason: null },
        context: [
          {
            label: 'Corner 3',
            metrics: [
              {
                key: 'Corner 3:FGA',
                label: 'Corner 3 FGA',
                season: {
                  allowedPer48: 9.4,
                  percentVsLeagueAverage: 9.7,
                  sigmaDeviation: 1.2,
                  rank: 27,
                },
                last15: {
                  allowedPer48: 8.1,
                  percentVsLeagueAverage: -4.2,
                  sigmaDeviation: -0.6,
                  rank: 11,
                },
              },
            ],
          },
        ],
        players: [
          {
            canonicalId: 2544,
            name: 'LeBron James',
            tricode: 'LAL',
            seasonScoring: 25.4,
            thin: false,
            shares: [{ share: 0.44, leagueAverageShare: 0.2 }],
          },
        ],
      },
    ],
  });
});

// The fit fields crf04/statsplus#423 adds: lines and per-pick prices in the
// graded stat, in the Matchup row's shapes, and the last five, newest first.
const withFitLines = (fields) => ({
  ...wireResolvedLive,
  players: [{ ...wireResolvedLive.players[0], ...fields }],
});

test("decodes a fit's lines, per-pick prices and last five, skipping unknown priced providers", () => {
  const [fit] = decodeResolvedTargets(
    resolvePayload([
      withFitLines({
        lines: { prizepicks: { REB: 5.5 }, underdog: { REB: 5.5 }, fliff: { REB: 6.5 } },
        line_prices: {
          underdog: { REB: { over: 124, under: -152 } },
          fliff: { REB: { over: -140, under: 110 } },
        },
        last_five_games: [
          { game_id: '0022600061', game_date: '2026-11-02', value: 7 },
          { game_id: '0022600047', game_date: '2026-10-31', value: null },
          { game_id: '0022600030', game_date: '2026-10-29', value: 10.5 },
        ],
      }),
    ]),
  ).entries[0].players;
  expect(fit.lines).toEqual({
    prizepicks: { REB: 5.5 },
    underdog: { REB: 5.5 },
    fliff: { REB: 6.5 },
  });
  expect(fit.linePrices).toEqual({ underdog: { REB: { over: 124, under: -152 } } });
  expect(fit.lastFiveGames).toEqual([
    { gameId: '0022600061', gameDate: '2026-11-02', value: 7 },
    { gameId: '0022600047', gameDate: '2026-10-31', value: null },
    { gameId: '0022600030', gameDate: '2026-10-29', value: 10.5 },
  ]);
});

test('a posted line priced on neither side decodes as two null prices', () => {
  const [fit] = decodeResolvedTargets(
    resolvePayload([
      withFitLines({
        lines: { underdog: { REB: 5.5 } },
        line_prices: { underdog: { REB: { over: null, under: null } } },
      }),
    ]),
  ).entries[0].players;
  expect(fit.linePrices).toEqual({ underdog: { REB: { over: null, under: null } } });
});

test('a backend without the fit line fields decodes them as absent, not empty', () => {
  const [fit] = decodeResolvedTargets(resolvePayload([wireResolvedLive])).entries[0].players;
  expect(Object.keys(fit)).toEqual([
    'canonicalId',
    'name',
    'tricode',
    'seasonScoring',
    'thin',
    'shares',
  ]);
  const [empty] = decodeResolvedTargets(
    resolvePayload([withFitLines({ lines: {}, line_prices: {}, last_five_games: [] })]),
  ).entries[0].players;
  expect([empty.lines, empty.linePrices, empty.lastFiveGames]).toEqual([{}, {}, []]);
});

test.each([
  [
    'a price with no line beside it',
    { lines: {}, line_prices: { underdog: { REB: { over: 100, under: -120 } } } },
  ],
  ['a negative line', { lines: { underdog: { REB: -1 } } }],
  [
    'six games in the last five',
    {
      last_five_games: Array.from({ length: 6 }, () => ({
        game_id: '0022600061',
        game_date: '2026-11-02',
        value: 7,
      })),
    },
  ],
  ['a bare number for a game', { last_five_games: [7] }],
  [
    'a game value that is not a number',
    { last_five_games: [{ game_id: '0022600061', game_date: '2026-11-02', value: '7' }] },
  ],
  [
    'games oldest first',
    {
      last_five_games: [
        { game_id: '0022600030', game_date: '2026-10-29', value: 7 },
        { game_id: '0022600061', game_date: '2026-11-02', value: 7 },
      ],
    },
  ],
])('refuses %s', (_, fields) => {
  expect(() => decodeResolvedTargets(resolvePayload([withFitLines(fields)]))).toThrow(
    /invalid response/i,
  );
});

test('an idle Target keeps its record and states that nothing named a pool', () => {
  const { entries } = decodeResolvedTargets(resolvePayload([wireResolvedLive, wireResolvedIdle]));

  // Live first, then idle: the order is the backend's and is not re-sorted.
  expect(entries.map((entry) => entry.target.opponent)).toEqual(['OKC', 'MIA']);
  expect(entries[1]).toMatchObject({
    game: null,
    context: [],
    players: [],
    availability: { status: 'unavailable', source: null, unavailableReason: 'opponent_idle' },
  });
});

test('an unavailable window carries no reading, and a reading under one is refused', () => {
  const playTypesLast15Unavailable = {
    ...wireResolvedLive,
    context: [
      {
        ...wireResolvedLive.context[0],
        availability: {
          season: { status: 'available', unavailable_reason: null },
          last_15: { status: 'unavailable', unavailable_reason: 'provider_unsupported' },
        },
        metrics: [{ ...wireResolvedLive.context[0].metrics[0], opponent: { season: null } }],
      },
    ],
  };

  expect(() => decodeResolvedTargets(resolvePayload([playTypesLast15Unavailable]))).toThrow(
    /invalid response/i,
  );

  const readings = decodeResolvedTargets(
    resolvePayload([
      {
        ...playTypesLast15Unavailable,
        context: [
          {
            ...playTypesLast15Unavailable.context[0],
            metrics: [
              {
                ...wireResolvedLive.context[0].metrics[0],
                opponent: {
                  season: wireResolvedLive.context[0].metrics[0].opponent.season,
                  last_15: null,
                },
              },
            ],
          },
        ],
      },
    ]),
  ).entries[0].context[0].metrics[0];
  expect(readings.season).toEqual({
    allowedPer48: 9.4,
    percentVsLeagueAverage: 9.7,
    sigmaDeviation: 1.2,
    rank: 27,
  });
  expect(readings.last15).toBeNull();

  expect(() =>
    decodeResolvedTargets(
      resolvePayload([
        {
          ...playTypesLast15Unavailable,
          context: [
            {
              ...playTypesLast15Unavailable.context[0],
              metrics: wireResolvedLive.context[0].metrics,
            },
          ],
        },
      ]),
    ),
  ).toThrow(/invalid response/i);
});

test('refuses a resolution the day-scoped surfaces could not render honestly', () => {
  expect(() => decodeResolvedTargets({ success: true, targets: [] })).toThrow(/invalid response/i);
  expect(() =>
    decodeResolvedTargets(resolvePayload([{ ...wireResolvedLive, game: undefined }])),
  ).toThrow(/invalid response/i);

  // The game chip names the sides; a game that does not say which is at home
  // cannot be named the way the Slate row names it.
  expect(() =>
    decodeResolvedTargets(
      resolvePayload([
        { ...wireResolvedLive, game: { ...wireResolvedLive.game, home: undefined } },
      ]),
    ),
  ).toThrow(/invalid response/i);

  // The allowed figure leads every reading, so a row without one is unusable.
  expect(() =>
    decodeResolvedTargets(
      resolvePayload([
        {
          ...wireResolvedLive,
          context: [
            {
              ...wireResolvedLive.context[0],
              metrics: [
                {
                  ...wireResolvedLive.context[0].metrics[0],
                  opponent: {
                    season: {
                      percent_vs_league_average: 9.7,
                      sigma_deviation: 1.2,
                      rank: 27,
                    },
                    last_15: null,
                  },
                },
              ],
              availability: {
                season: { status: 'available', unavailable_reason: null },
                last_15: { status: 'unavailable', unavailable_reason: 'provider_unsupported' },
              },
            },
          ],
        },
      ]),
    ),
  ).toThrow(/invalid response/i);

  // Context is index-parallel with the Qualifiers, so a shorter list would
  // show one Qualifier's readings under another.
  expect(() =>
    decodeResolvedTargets(resolvePayload([{ ...wireResolvedLive, context: [] }])),
  ).toThrow(/invalid response/i);

  // So are a fit's shares, which is what puts one column per Qualifier.
  expect(() =>
    decodeResolvedTargets(
      resolvePayload([
        {
          ...wireResolvedLive,
          players: [{ ...wireResolvedLive.players[0], shares: [] }],
        },
      ]),
    ),
  ).toThrow(/invalid response/i);

  // An unavailable pool listing players would make the explicit unavailable
  // line a lie about the list beside it.
  expect(() =>
    decodeResolvedTargets(
      resolvePayload([
        {
          ...wireResolvedLive,
          availability: {
            status: 'unavailable',
            source: 'player_pool',
            context: 'current',
            unavailable_reason: 'player_pool_unavailable',
          },
        },
      ]),
    ),
  ).toThrow(/invalid response/i);

  expect(() =>
    decodeResolvedTargets(
      resolvePayload([
        {
          ...wireResolvedLive,
          availability: { ...wireResolvedLive.availability, source: 'rotowire' },
        },
      ]),
    ),
  ).toThrow(/invalid response/i);

  // A date the calendar does not have cannot be the day being shown.
  expect(() => decodeResolvedTargets({ slate_date: '2026-02-30', targets: [] })).toThrow(
    /invalid response/i,
  );
});

test('resolves against the Slate date the caller is showing, or the current one', async () => {
  apiClient.get.mockResolvedValue({ data: resolvePayload([]) });

  await expect(fetchResolvedTargets({ date: '2026-01-15' })).resolves.toEqual({
    slateDate: '2026-01-15',
    entries: [],
  });
  expect(apiClient.get).toHaveBeenCalledWith('/api/user/targets/resolve', {
    params: { date: '2026-01-15' },
    signal: undefined,
  });

  await fetchResolvedTargets();
  expect(apiClient.get).toHaveBeenLastCalledWith('/api/user/targets/resolve', {
    params: {},
    signal: undefined,
  });
});

test('resolves in the Evidence season the Slate reads, and names it back', async () => {
  apiClient.get.mockResolvedValue({
    data: {
      ...resolvePayload([]),
      season_context: { selected_season: '2026-27', published_season: '2025-26' },
    },
  });

  await expect(fetchResolvedTargets({ date: '2026-11-04', season: '2026-27' })).resolves.toEqual({
    slateDate: '2026-01-15',
    seasonContext: { selectedSeason: '2026-27', publishedSeason: '2025-26' },
    entries: [],
  });
  expect(apiClient.get).toHaveBeenCalledWith('/api/user/targets/resolve', {
    params: { date: '2026-11-04', season: '2026-27' },
    signal: undefined,
  });
});

test.each([
  [503, 'season_unavailable', SeasonUnavailableError],
  [400, 'season_after_game', SeasonAfterGameError],
])('a %s %s resolve is the season refusal the Slate reads', async (status, code, Refusal) => {
  apiClient.get.mockRejectedValue({
    response: { status, data: { error: { code, message: 'Refused.', details: {} } } },
  });
  await expect(fetchResolvedTargets({ season: '2026-27' })).rejects.toBeInstanceOf(Refusal);
});

/*
 * The season-to-date backtest: the league-wide players who meet the Qualifiers
 * and have faced the opponent, and their games in the outcome markets the
 * Qualifiers' slices map to.
 */
const wireBacktest = {
  success: true,
  target: wireTarget,
  season: '2025-26',
  proxy: 'Outcomes are box-score proxies; there are no per-game slice splits.',
  stat_columns: ['PTS', '3PM'],
  // The summary is the backend's arithmetic over every listed game, so the
  // saved detail and the Lab read the same numbers: +5.6 and -3.2 in points
  // average +1.2, and one of the two games was over.
  summary: {
    players: 2,
    games: 2,
    columns: {
      PTS: { mean_difference: 1.2, over_average_share: 0.5 },
      '3PM': { mean_difference: 0.5, over_average_share: 0.5 },
    },
  },
  players: [
    {
      canonical_id: 2544,
      name: 'LeBron James',
      team_id: 1610612747,
      tricode: 'LAL',
      season_scoring: 25.4,
      shares: [
        { base: 'shot_zones', slice_key: 'Corner 3', share: 0.44, league_average_share: 0.2 },
      ],
      season_averages: { PTS: 25.4, '3PM': 2 },
      games: [
        {
          game_id: '0022500584',
          game_date: '2026-01-12',
          matchup: 'LAL vs. OKC',
          minutes: 36,
          stats: { PTS: 31, '3PM': 4 },
        },
      ],
    },
    {
      canonical_id: 1628369,
      name: 'Jayson Tatum',
      team_id: 1610612738,
      tricode: 'BOS',
      season_scoring: 27.2,
      shares: [
        { base: 'shot_zones', slice_key: 'Corner 3', share: 0.41, league_average_share: 0.2 },
      ],
      season_averages: { PTS: 27.2, '3PM': 3 },
      games: [
        {
          game_id: '0022500612',
          game_date: '2025-12-19',
          matchup: 'BOS @ OKC',
          minutes: 38,
          stats: { PTS: 24, '3PM': 2 },
        },
      ],
    },
  ],
};

test('decodes the backtest to the rows the table reads, in the backend order', () => {
  expect(decodeBacktest(wireBacktest)).toEqual({
    target: {
      id: 7,
      opponent: 'OKC',
      title: 'OKC vs Corner 3 ≥ 40%',
      note: 'Leaks the corner late.',
      createdAt: '2026-04-08T15:12:00Z',
      qualifiers: [
        { base: 'shot_zones', sliceKey: 'Corner 3', comparator: 'at_or_above', threshold: 0.4 },
      ],
    },
    season: '2025-26',
    proxy: 'Outcomes are box-score proxies; there are no per-game slice splits.',
    statColumns: ['PTS', '3PM'],
    summary: {
      players: 2,
      games: 2,
      columns: {
        PTS: { meanDifference: 1.2, overAverageShare: 0.5 },
        '3PM': { meanDifference: 0.5, overAverageShare: 0.5 },
      },
    },
    // The backend orders the players by season scoring; a decoder that sorted
    // or grouped them would put the table in an order nobody chose.
    players: [
      {
        canonicalId: 2544,
        name: 'LeBron James',
        tricode: 'LAL',
        shares: [{ share: 0.44, leagueAverageShare: 0.2 }],
        seasonAverages: { PTS: 25.4, '3PM': 2 },
        games: [{ gameDate: '2026-01-12', stats: { PTS: 31, '3PM': 4 } }],
      },
      {
        canonicalId: 1628369,
        name: 'Jayson Tatum',
        tricode: 'BOS',
        shares: [{ share: 0.41, leagueAverageShare: 0.2 }],
        seasonAverages: { PTS: 27.2, '3PM': 3 },
        games: [{ gameDate: '2025-12-19', stats: { PTS: 24, '3PM': 2 } }],
      },
    ],
  });
  expect(decodeBacktest(wireBacktest).players.map((player) => player.name)).toEqual([
    'LeBron James',
    'Jayson Tatum',
  ]);

  // Nobody qualifying, or nobody having faced the opponent, is a backtest with
  // no players rather than a refusal.
  expect(decodeBacktest({ ...wireBacktest, players: [] }).players).toEqual([]);
});

test('refuses a backtest whose rows would be read under the wrong heading', () => {
  // The columns name every stat a row shows, so a game missing one would put a
  // blank where an outcome belongs.
  expect(() =>
    decodeBacktest({
      ...wireBacktest,
      players: [
        {
          ...wireBacktest.players[0],
          games: [{ ...wireBacktest.players[0].games[0], stats: { PTS: 31 } }],
        },
      ],
    }),
  ).toThrow(/invalid response/i);

  // And the season average every game is read against is in the same columns.
  expect(() =>
    decodeBacktest({
      ...wireBacktest,
      players: [{ ...wireBacktest.players[0], season_averages: { PTS: 25.4 } }],
    }),
  ).toThrow(/invalid response/i);

  // The shares are index-parallel with the Qualifiers, as a fit's are.
  expect(() =>
    decodeBacktest({
      ...wireBacktest,
      players: [{ ...wireBacktest.players[0], shares: [] }],
    }),
  ).toThrow(/invalid response/i);

  // A player is in the backtest because they have faced the opponent, so one
  // with no game is a row the table would silently drop.
  expect(() =>
    decodeBacktest({ ...wireBacktest, players: [{ ...wireBacktest.players[0], games: [] }] }),
  ).toThrow(/invalid response/i);

  // A backtest with no columns has no outcome to report.
  expect(() => decodeBacktest({ ...wireBacktest, stat_columns: [] })).toThrow(/invalid response/i);

  // The note that outcomes are proxies is the response's, never this page's.
  expect(() => decodeBacktest({ ...wireBacktest, proxy: undefined })).toThrow(/invalid response/i);

  // A date the calendar does not have cannot name a game that was played.
  expect(() =>
    decodeBacktest({
      ...wireBacktest,
      players: [
        {
          ...wireBacktest.players[0],
          games: [{ ...wireBacktest.players[0].games[0], game_date: '2026-02-30' }],
        },
      ],
    }),
  ).toThrow(/invalid response/i);

  // The summary is computed by the backend so that the Lab and the saved
  // detail agree; a backtest without one, or one that skips a column the
  // table shows, would leave the strip to guess.
  expect(() => decodeBacktest({ ...wireBacktest, summary: undefined })).toThrow(
    /invalid response/i,
  );
  expect(() =>
    decodeBacktest({
      ...wireBacktest,
      summary: { ...wireBacktest.summary, columns: { PTS: wireBacktest.summary.columns.PTS } },
    }),
  ).toThrow(/invalid response/i);
  // A share of games is a share.
  expect(() =>
    decodeBacktest({
      ...wireBacktest,
      summary: {
        ...wireBacktest.summary,
        columns: {
          ...wireBacktest.summary.columns,
          PTS: { mean_difference: 1.2, over_average_share: 50 },
        },
      },
    }),
  ).toThrow(/invalid response/i);
});

test('accepts unavailable derived and per36 values while keeping ordinary stats strict', () => {
  const nullable = {
    ...wireBacktest,
    stat_columns: ['PTS', 'FG2A', 'FG2M', 'PTS/36'],
    summary: {
      ...wireBacktest.summary,
      columns: {
        PTS: { mean_difference: 0, over_average_share: 0 },
        FG2A: { mean_difference: null, over_average_share: null },
        FG2M: { mean_difference: null, over_average_share: null },
        'PTS/36': { mean_difference: null, over_average_share: null },
      },
    },
    players: wireBacktest.players.map((player) => ({
      ...player,
      season_averages: { PTS: 25.4, FG2A: null, FG2M: null, 'PTS/36': null },
      games: player.games.map((game) => ({
        ...game,
        stats: { PTS: 31, FG2A: null, FG2M: null, 'PTS/36': null },
      })),
    })),
  };

  expect(decodeBacktest(nullable).players[0]).toEqual(
    expect.objectContaining({
      seasonAverages: { PTS: 25.4, FG2A: null, FG2M: null, 'PTS/36': null },
      games: [
        expect.objectContaining({ stats: { PTS: 31, FG2A: null, FG2M: null, 'PTS/36': null } }),
      ],
    }),
  );
  expect(() =>
    decodeBacktest({
      ...nullable,
      players: nullable.players.map((player) => ({
        ...player,
        season_averages: { PTS: null, FG2A: null, FG2M: null, 'PTS/36': null },
        games: player.games.map((game) => ({
          ...game,
          stats: { PTS: null, FG2A: null, FG2M: null, 'PTS/36': null },
        })),
      })),
    }),
  ).toThrow(/invalid response/i);
});

/*
 * A Draft Target is evaluated exactly as a saved one would be, so its preview
 * is the backtest shape with two differences: the Target echoed back is the
 * validated draft with its derived title and no id, and `today` says whether
 * the draft fires on the current Slate date.
 */
const wireDraft = {
  opponent: 'OKC',
  title: 'OKC vs Corner 3 ≥ 40%',
  note: '',
  qualifiers: wireTarget.qualifiers,
};

const wirePreview = {
  ...wireBacktest,
  target: wireDraft,
  today: { game: wireResolvedLive.game, fit_count: 2 },
};

test('decodes a preview to the backtest the Lab reads, plus whether it fires tonight', () => {
  const preview = decodePreview(wirePreview);
  expect(preview.target).toEqual({
    opponent: 'OKC',
    title: 'OKC vs Corner 3 ≥ 40%',
    note: '',
    qualifiers: [
      { base: 'shot_zones', sliceKey: 'Corner 3', comparator: 'at_or_above', threshold: 0.4 },
    ],
  });
  expect(preview.summary).toEqual(decodeBacktest(wireBacktest).summary);
  expect(preview.players).toEqual(decodeBacktest(wireBacktest).players);
  expect(preview.today).toEqual({
    game: {
      gameId: '0022500584',
      scheduledAt: '2026-01-16T00:30:00.000Z',
      status: { state: 'scheduled', label: 'Scheduled' },
      away: { tricode: 'LAL' },
      home: { tricode: 'OKC' },
      opponent: { tricode: 'OKC' },
      opposingTeam: { tricode: 'LAL' },
    },
    fitCount: 2,
  });

  // An opponent with no game on the Slate date has no tonight to speak of.
  expect(decodePreview({ ...wirePreview, today: null }).today).toBeNull();
});

test('refuses a preview that could not honestly say whether the draft fires', () => {
  // A game without a count, or a count without a game, is half an answer.
  expect(() => decodePreview({ ...wirePreview, today: { game: wireResolvedLive.game } })).toThrow(
    /invalid response/i,
  );
  expect(() => decodePreview({ ...wirePreview, today: { game: null, fit_count: 2 } })).toThrow(
    /invalid response/i,
  );
  expect(() => decodePreview({ ...wirePreview, today: undefined })).toThrow(/invalid response/i);
  // The draft's title is the backend's to derive, as a saved Target's is.
  expect(() =>
    decodePreview({ ...wirePreview, target: { ...wireDraft, title: undefined } }),
  ).toThrow(/invalid response/i);
});

test('previews a draft at the documented path with the create body', async () => {
  apiClient.post.mockResolvedValue({ data: wirePreview });
  const controller = new AbortController();

  await expect(
    fetchTargetPreview({
      opponent: 'OKC',
      note: '',
      qualifiers: [
        { base: 'shot_zones', sliceKey: 'Corner 3', comparator: 'at_or_above', threshold: 0.4 },
      ],
      signal: controller.signal,
    }),
  ).resolves.toEqual(expect.objectContaining({ today: expect.objectContaining({ fitCount: 2 }) }));
  // A league-wide scan is slower than the default request budget even on a
  // warm backend, so it gets a longer, explicit timeout.
  expect(apiClient.post).toHaveBeenCalledWith(
    '/api/user/targets/preview',
    {
      opponent: 'OKC',
      note: '',
      qualifiers: [
        { base: 'shot_zones', slice_key: 'Corner 3', comparator: 'at_or_above', threshold: 0.4 },
      ],
    },
    { signal: controller.signal, timeout: 20000 },
  );
});

/*
 * A Backtest says which season it read and why: the default, or the one the
 * request named. A backend deployed earlier says `published` or
 * `fallback_no_games`, or echoes the season alone, and those reads stay
 * readable.
 */
test('decodes the season a Backtest read and why, and tolerates a body without the reason', () => {
  expect(decodeBacktest({ ...wireBacktest, season_reason: 'default' })).toEqual(
    expect.objectContaining({ season: '2025-26', seasonReason: 'default' }),
  );
  expect(decodeBacktest({ ...wireBacktest, season_reason: 'published' })).toEqual(
    expect.objectContaining({ season: '2025-26', seasonReason: 'published' }),
  );
  expect(
    decodePreview({ ...wirePreview, season: '2026-27', season_reason: 'requested', today: null }),
  ).toEqual(expect.objectContaining({ season: '2026-27', seasonReason: 'requested', today: null }));
  expect(
    decodePreview({
      ...wirePreview,
      season: '2025-26',
      season_reason: 'fallback_no_games',
      today: null,
    }),
  ).toEqual(expect.objectContaining({ season: '2025-26', seasonReason: 'fallback_no_games' }));
  const legacy = decodeBacktest(wireBacktest);
  expect(legacy.season).toBe('2025-26');
  expect(legacy).not.toHaveProperty('seasonReason');
});

test('decodes the published season a Backtest names, and tolerates its absence', () => {
  expect(
    decodePreview({
      ...wirePreview,
      season: '2025-26',
      season_reason: 'default',
      published_season: '2026-27',
      today: null,
    }),
  ).toEqual(
    expect.objectContaining({
      season: '2025-26',
      seasonReason: 'default',
      publishedSeason: '2026-27',
    }),
  );
  expect(decodeBacktest(wireBacktest)).not.toHaveProperty('publishedSeason');
  expect(() => decodeBacktest({ ...wireBacktest, published_season: '2026' })).toThrow(
    /invalid response/i,
  );
});

test('refuses a season or reason it could not label honestly', () => {
  expect(() => decodeBacktest({ ...wireBacktest, season_reason: 'latest' })).toThrow(
    /invalid response/i,
  );
  expect(() =>
    decodeBacktest({ ...wireBacktest, season: '2025', season_reason: 'published' }),
  ).toThrow(/invalid response/i);
  const { season: _season, ...seasonless } = wireBacktest;
  expect(() => decodeBacktest({ ...seasonless, season_reason: 'fallback_no_games' })).toThrow(
    /invalid response/i,
  );
});

test('previews a named season in the body and leaves it out for the default', async () => {
  apiClient.post.mockResolvedValue({
    data: { ...wirePreview, season: '2026-27', season_reason: 'requested', today: null },
  });
  const draft = {
    opponent: 'OKC',
    qualifiers: [
      { base: 'shot_zones', sliceKey: 'Corner 3', comparator: 'at_or_above', threshold: 0.4 },
    ],
  };
  await fetchTargetPreview({ ...draft, season: '2026-27' });
  expect(apiClient.post.mock.calls.at(-1)[1]).toEqual(
    expect.objectContaining({ opponent: 'OKC', season: '2026-27' }),
  );
  await fetchTargetPreview(draft);
  expect(apiClient.post.mock.calls.at(-1)[1]).not.toHaveProperty('season');
});

test("reads one Target's backtest from the documented path with a cold-start-safe timeout", async () => {
  apiClient.get.mockResolvedValue({ data: wireBacktest });
  const controller = new AbortController();

  await expect(fetchTargetBacktest({ id: 7, signal: controller.signal })).resolves.toEqual(
    expect.objectContaining({ statColumns: ['PTS', '3PM'] }),
  );
  expect(apiClient.get).toHaveBeenCalledWith('/api/user/targets/7/backtest', {
    signal: controller.signal,
    timeout: 20000,
  });
});

// A saved Target's Backtest reads the Targets page's season, refused as the resolve is.
test.each([
  ['the single read', () => fetchTargetBacktest({ id: 7, season: '2026-27' }), wireBacktest],
  ['the batch read', () => fetchTargetBacktests({ season: '2026-27' }), { backtests: [] }],
])('%s names a chosen season and types its refusal', async (_label, read, data) => {
  apiClient.get.mockResolvedValueOnce({ data });
  await read();
  expect(apiClient.get.mock.calls.at(-1)[1].params).toEqual({ season: '2026-27' });

  apiClient.get.mockRejectedValueOnce({
    response: {
      status: 503,
      data: { error: { code: 'season_unavailable', message: 'Refused.', details: {} } },
    },
  });
  await expect(read()).rejects.toBeInstanceOf(SeasonUnavailableError);
});

/*
 * The batch read carries every Target's Backtest in list order. An ok item is
 * the single route's body without `success`, decoded by the same decoder; an
 * error item is that Target's own failure, read the way a card reads one.
 */
const { success: _success, ...wireBacktestBody } = wireBacktest;
const wireBatch = {
  success: true,
  season: '2025-26',
  backtests: [
    { target_id: 7, status: 'ok', backtest: wireBacktestBody },
    {
      target_id: 9,
      status: 'error',
      error: { code: 'backtest_unavailable', message: 'This Backtest is unavailable.' },
    },
  ],
};

test('decodes each ok batch item with the single Backtest decoder and each error to its message', () => {
  expect(decodeBacktests(wireBatch)).toEqual([
    { targetId: 7, status: 'ready', backtest: decodeBacktest(wireBacktest) },
    { targetId: 9, status: 'error', error: 'This Backtest is unavailable.' },
  ]);
  expect(decodeBacktests({ success: true, season: '2025-26', backtests: [] })).toEqual([]);
});

test('a batch item whose season is not retained reads as unavailable data, naming the stream', () => {
  expect(
    decodeBacktests({
      ...wireBatch,
      backtests: [
        {
          target_id: 7,
          status: 'error',
          error: {
            code: 'season_unavailable',
            message: 'No retained player_game_logs Publication for 2026-27.',
          },
        },
      ],
    }),
  ).toEqual([
    {
      targetId: 7,
      status: 'error',
      error:
        'That season’s data is unavailable. No retained player_game_logs Publication for 2026-27.',
    },
  ]);
});

test('an uncached batch item asks for the single route rather than failing the card', () => {
  expect(
    decodeBacktests({ ...wireBatch, backtests: [{ target_id: 8, status: 'uncached' }] }),
  ).toEqual([{ targetId: 8, status: 'uncached' }]);
});

test('an undecodable ok item fails only its own card', () => {
  const [broken, error] = decodeBacktests({
    ...wireBatch,
    backtests: [
      { target_id: 7, status: 'ok', backtest: { ...wireBacktestBody, stat_columns: [] } },
      wireBatch.backtests[1],
    ],
  });
  expect(broken).toEqual({
    targetId: 7,
    status: 'error',
    error: 'The Targets API returned an invalid response.',
  });
  expect(error.status).toBe('error');
  // A Backtest filed under another Target's id would show on the wrong card.
  expect(
    decodeBacktests({
      ...wireBatch,
      backtests: [{ target_id: 8, status: 'ok', backtest: wireBacktestBody }],
    })[0],
  ).toEqual({
    targetId: 8,
    status: 'error',
    error: 'The Targets API returned an invalid response.',
  });
});

test.each([
  ['a missing envelope', null],
  ['no backtests list', { success: true, season: '2025-26' }],
  ['an item that is not a record', { backtests: [7] }],
  ['an item without a Target id', { backtests: [{ status: 'ok', backtest: wireBacktestBody }] }],
  ['an unknown status', { backtests: [{ target_id: 7, status: 'pending' }] }],
  ['no status', { backtests: [{ target_id: 7 }] }],
  ['an ok item without a body', { backtests: [{ target_id: 7, status: 'ok' }] }],
  ['an error item without an error', { backtests: [{ target_id: 7, status: 'error' }] }],
  [
    'an error item without a message',
    { backtests: [{ target_id: 7, status: 'error', error: { code: 'x' } }] },
  ],
  ['a Target listed twice', { backtests: [wireBatch.backtests[1], wireBatch.backtests[1]] }],
])('refuses a batch envelope with %s', (_label, payload) => {
  expect(() => decodeBacktests(payload)).toThrow(/invalid response/i);
});

test('the batch read is one authenticated, abortable request on the slow-read budget', async () => {
  const controller = new AbortController();
  apiClient.get.mockResolvedValueOnce({ data: wireBatch });
  await expect(fetchTargetBacktests({ signal: controller.signal })).resolves.toHaveLength(2);
  expect(apiClient.get).toHaveBeenCalledWith('/api/user/targets/backtests', {
    signal: controller.signal,
    timeout: 20000,
  });
});

test('league baselines decode shares, preserve absent slices and use authenticated transport', async () => {
  const payload = {
    season: '2025-26',
    captured_at: '2026-04-09T00:00:00Z',
    shares: { shot_zones: { 'Corner 3': 0.23, Unknown: null } },
  };
  expect(decodeDietBaselines(payload).shares).toEqual(payload.shares);
  for (const value of [-1, 1.1, '0.2', Infinity])
    expect(() =>
      decodeDietBaselines({ ...payload, shares: { shot_zones: { bad: value } } }),
    ).toThrow(/invalid response/);
  expect(() => decodeDietBaselines({ shares: [] })).toThrow(/invalid response/);
  apiClient.get.mockResolvedValue({ data: payload });
  await fetchDietBaselines();
  expect(apiClient.get).toHaveBeenCalledWith('/api/diet/baselines', { signal: undefined });
});

const wireConditions = {
  defender: { player_id: 27, comparator: 'under', minutes: 8 },
  from: '2026-01-01',
  to: null,
  player_minutes: 10,
};
test('Conditions and games considered survive every Target read without fabricating legacy counts', () => {
  const conditions = {
    from: wireConditions.from,
    to: wireConditions.to,
    defender: { playerId: 27, comparator: 'under', minutes: 8 },
    playerMinutes: 10,
  };
  expect(
    decodeTargets({ targets: [{ ...wireTarget, conditions: wireConditions }] })[0].conditions,
  ).toEqual(conditions);
  expect(
    decodeBacktest({
      ...wireBacktest,
      target: { ...wireTarget, conditions: wireConditions },
      games_considered: { kept: 3, played: 10 },
    }).gamesConsidered,
  ).toEqual({ kept: 3, played: 10 });
  expect(
    decodePreview({
      ...wirePreview,
      target: { ...wirePreview.target, conditions: wireConditions },
      games_considered: { kept: 3, played: 10 },
    }).target.conditions,
  ).toEqual(conditions);
  expect(
    decodeResolvedTargets(
      resolvePayload([
        { ...wireResolvedLive, target: { ...wireTarget, conditions: wireConditions } },
      ]),
    ).entries[0].target.conditions,
  ).toEqual(conditions);
  expect(decodeBacktest(wireBacktest).gamesConsidered).toBeUndefined();
  expect(() =>
    decodeBacktest({ ...wireBacktest, target: { ...wireTarget, conditions: wireConditions } }),
  ).toThrow(/invalid response/);
  for (const games_considered of [
    { kept: 11, played: 10 },
    { kept: -1, played: 10 },
    { kept: 1.2, played: 10 },
    null,
  ])
    expect(() => decodeBacktest({ ...wireBacktest, games_considered })).toThrow(/invalid response/);
  for (const condition of [
    { ...wireConditions, from: '2026-02-30' },
    { ...wireConditions, to: '2025-01-01' },
    { ...wireConditions, defender: { ...wireConditions.defender, minutes: 49 } },
    { ...wireConditions, defender: { ...wireConditions.defender, player_id: '27' } },
    { ...wireConditions, player_minutes: -1 },
    { ...wireConditions, player_minutes: 49 },
    { ...wireConditions, player_minutes: 10.5 },
    { ...wireConditions, player_minutes: '10' },
  ])
    expect(() => decodeConditions(condition)).toThrow(/invalid response/);
  expect(decodeConditions({ defender: null, from: null, to: null })).toEqual({
    defender: null,
    from: null,
    to: null,
    playerMinutes: null,
  });
});
test('Conditions patch independently and explicit null clears without touching criteria', async () => {
  apiClient.patch.mockResolvedValue({ data: { success: true } });
  await updateTarget({ id: 7, conditions: null });
  expect(apiClient.patch).toHaveBeenLastCalledWith('/api/user/targets/7', { conditions: null });
  const conditions = {
    from: wireConditions.from,
    to: wireConditions.to,
    defender: { playerId: 27, comparator: 'under', minutes: 8 },
    playerMinutes: 10,
  };
  await updateTarget({ id: 7, conditions });
  expect(apiClient.patch).toHaveBeenLastCalledWith('/api/user/targets/7', {
    conditions: wireConditions,
  });
  apiClient.post.mockResolvedValue({ data: wirePreview });
  await fetchTargetPreview({
    opponent: 'OKC',
    qualifiers: [
      { base: 'shot_zones', sliceKey: 'Corner 3', comparator: 'at_or_above', threshold: 0.4 },
    ],
    conditions,
  });
  expect(apiClient.post.mock.calls.at(-1)[1].conditions).toEqual(wireConditions);
  await updateTarget({
    id: 7,
    conditions: { defender: null, from: '2026-01-01', to: null, playerMinutes: null },
  });
  expect(apiClient.patch).toHaveBeenLastCalledWith('/api/user/targets/7', {
    conditions: { defender: null, from: '2026-01-01', to: null, player_minutes: null },
  });
  apiClient.post.mockResolvedValue({ data: { target: wireTarget } });
  await createTarget({
    opponent: 'OKC',
    qualifiers: [
      { base: 'shot_zones', sliceKey: 'Corner 3', comparator: 'at_or_above', threshold: 0.4 },
    ],
    note: '',
    conditions,
  });
  expect(apiClient.post.mock.calls.at(-1)[1].conditions).toEqual(wireConditions);
});
test('the authenticated roster read preserves minutes order and refuses malformed rows', async () => {
  const payload = {
    season: '2025-26',
    players: [{ player_id: 27, name: 'Rudy Gobert', games_played: 60, average_minutes: 32 }],
  };
  expect(decodeSeasonMinutes(payload)).toEqual({
    season: '2025-26',
    players: [{ playerId: 27, name: 'Rudy Gobert', gamesPlayed: 60, averageMinutes: 32 }],
  });
  for (const average_minutes of [-1, '32', NaN])
    expect(() =>
      decodeSeasonMinutes({ ...payload, players: [{ ...payload.players[0], average_minutes }] }),
    ).toThrow(/invalid response/);
  apiClient.get.mockResolvedValue({ data: payload });
  const controller = new AbortController();
  await fetchSeasonMinutes({ opponent: 'MIN', signal: controller.signal });
  expect(apiClient.get).toHaveBeenCalledWith('/api/teams/MIN/season-minutes', {
    signal: controller.signal,
  });
});

test('a roster read names its season, why, and the published season, and reads a named one', async () => {
  const payload = {
    season: '2025-26',
    season_reason: 'fallback_no_games',
    published_season: '2026-27',
    players: [{ player_id: 27, name: 'Rudy Gobert', games_played: 60, average_minutes: 32 }],
  };
  expect(decodeSeasonMinutes(payload)).toEqual({
    season: '2025-26',
    seasonReason: 'fallback_no_games',
    publishedSeason: '2026-27',
    players: [{ playerId: 27, name: 'Rudy Gobert', gamesPlayed: 60, averageMinutes: 32 }],
  });
  expect(() => decodeSeasonMinutes({ ...payload, season_reason: 'latest' })).toThrow(
    /invalid response/,
  );
  expect(() => decodeSeasonMinutes({ ...payload, published_season: 2026 })).toThrow(
    /invalid response/,
  );
  apiClient.get.mockResolvedValue({ data: payload });
  const controller = new AbortController();
  expect(decodeSeasonMinutes({ ...payload, season_reason: 'default' })).toEqual(
    expect.objectContaining({ season: '2025-26', seasonReason: 'default' }),
  );
  await fetchSeasonMinutes({ opponent: 'MIN', season: '2026-27', signal: controller.signal });
  expect(apiClient.get).toHaveBeenLastCalledWith('/api/teams/MIN/season-minutes', {
    params: { season: '2026-27' },
    signal: controller.signal,
  });
});

test('stat-only PATCH preserves omitted criteria and encodes the preference independently', async () => {
  await updateTarget({ id: 7, statPreferences: { columns: ['PTS/36'], gradedBy: 'PTS/36' } });
  expect(apiClient.patch).toHaveBeenCalledWith('/api/user/targets/7', {
    stat_preferences: { columns: ['PTS/36'], graded_by: 'PTS/36' },
  });
  await updateTarget({ id: 7, statPreferences: null });
  expect(apiClient.patch).toHaveBeenLastCalledWith('/api/user/targets/7', {
    stat_preferences: null,
  });
});

const fullLine = {
  points: 20,
  rebounds: 7,
  assists: 5,
  field_goals_made: 7,
  field_goals_attempted: 14,
  threes_made: 2,
  threes_attempted: 5,
  free_throws_made: 4,
  free_throws_attempted: 4,
  steals: 1,
  blocks: 1,
  turnovers: 2,
  offensive_rebounds: 1,
  defensive_rebounds: 6,
  fouls: 3,
  minutes: 30,
};
test('decodes the full line, season totals and stat preference in saved and preview responses', () => {
  const extended = {
    ...wireBacktest,
    target: {
      ...wireBacktest.target,
      stat_preferences: { columns: ['PTS/36', 'FG%'], graded_by: 'PTS/36' },
    },
    players: [
      {
        ...wireBacktest.players[0],
        season_totals: fullLine,
        season_games: 1,
        games: [{ ...wireBacktest.players[0].games[0], line: fullLine }],
      },
    ],
  };
  const decoded = decodeBacktest(extended);
  expect(decoded.target.statPreferences).toEqual({
    columns: ['PTS/36', 'FG%'],
    gradedBy: 'PTS/36',
  });
  expect(decoded.players[0]).toEqual(
    expect.objectContaining({ seasonTotals: fullLine, seasonGames: 1 }),
  );
  expect(decoded.players[0].games[0].line).toEqual(fullLine);
  expect(decodePreview({ ...extended, today: null }).target.statPreferences).toEqual(
    decoded.target.statPreferences,
  );
  expect(
    decodeTargets({ targets: [{ ...wireTarget, stat_preferences: null }] })[0].statPreferences,
  ).toBeNull();
  expect(() =>
    decodeBacktest({
      ...extended,
      players: [{ ...extended.players[0], season_totals: { ...fullLine, points: '20' } }],
    }),
  ).toThrow(/invalid response/);
  expect(() =>
    decodeBacktest({
      ...extended,
      players: [
        {
          ...extended.players[0],
          games: [{ ...extended.players[0].games[0], line: { ...fullLine, minutes: undefined } }],
        },
      ],
    }),
  ).toThrow(/invalid response/);
});
test.each([
  { columns: [], graded_by: 'PTS' },
  { columns: ['invented'], graded_by: 'invented' },
  { columns: ['PTS'], graded_by: 'AST' },
  { columns: ['PTS', 'PTS'], graded_by: 'PTS' },
])('refuses malformed stat preferences %j', (stat_preferences) => {
  expect(() => decodeTargets({ targets: [{ ...wireTarget, stat_preferences }] })).toThrow(
    /invalid response/,
  );
});

test.each(['create', 'update', 'preferences', 'delete'])(
  'successful %s invalidates resolution revisits and late reads',
  async (mutation) => {
    clearRevisitCaches();
    const load = jest.fn().mockResolvedValue('fresh');
    await readRevisit('resolution', 'alice', 'cached', load);
    let finish;
    const pending = readRevisit(
      'resolution',
      'alice',
      'pending',
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    apiClient.post.mockResolvedValue({ data: { target: wireTarget } });
    apiClient.patch.mockResolvedValue({});
    apiClient.delete.mockResolvedValue({});
    if (mutation === 'create') await createTarget({ opponent: 'OKC', qualifiers: [] });
    else if (mutation === 'delete') await deleteTarget({ id: 7 });
    else
      await updateTarget({
        id: 7,
        ...(mutation === 'preferences' ? { statPreferences: null } : { note: 'new' }),
      });
    finish('stale');
    await pending;
    await readRevisit('resolution', 'alice', 'cached', load);
    await readRevisit('resolution', 'alice', 'pending', load);
    expect(load).toHaveBeenCalledTimes(3);
  },
);

test.each(['create', 'update', 'preferences', 'delete'])(
  'successful %s also invalidates cached Backtests',
  async (mutation) => {
    clearRevisitCaches();
    const load = jest.fn().mockResolvedValue('fresh');
    await readRevisit('backtest', 'alice', 7, load);
    apiClient.post.mockResolvedValue({ data: { target: wireTarget } });
    apiClient.patch.mockResolvedValue({});
    apiClient.delete.mockResolvedValue({});
    if (mutation === 'create') await createTarget({ opponent: 'OKC', qualifiers: [] });
    else if (mutation === 'delete') await deleteTarget({ id: 7 });
    else
      await updateTarget({
        id: 7,
        ...(mutation === 'preferences' ? { statPreferences: null } : { note: 'new' }),
      });
    await readRevisit('backtest', 'alice', 7, load);
    expect(load).toHaveBeenCalledTimes(2);
  },
);

test('resolves with the fallback parameter when the caller asks for the previous game day', async () => {
  apiClient.get.mockResolvedValue({ data: resolvePayload([]) });

  await fetchResolvedTargets({ fallback: 'previous_game_day' });

  expect(apiClient.get).toHaveBeenLastCalledWith('/api/user/targets/resolve', {
    params: { fallback: 'previous_game_day' },
    signal: undefined,
  });
});

/*
 * crf04/statsplus#351: a Qualifier is a union keyed by `base`. These tests
 * decode wire bodies and assert the literal values the UI reads.
 */
const wirePositionQualifier = { base: 'position', groups: ['Big', 'Wing'] };
const wireAverageQualifier = {
  base: 'season_average',
  stat: '3PA',
  comparator: 'at_or_above',
  threshold: 0.3,
};
const wireDietQualifier = wireTarget.qualifiers[0];
const wireMixedTarget = {
  ...wireTarget,
  title: 'OKC vs Wing/Big, Corner 3 ≥ 40%, 3PA avg ≥ 0.3',
  qualifiers: [wirePositionQualifier, wireDietQualifier, wireAverageQualifier],
};

test('decodes Position, Diet and Average Qualifiers, keeping their order', () => {
  const [target] = decodeTargets({ targets: [wireMixedTarget] });

  expect(target.qualifiers).toEqual([
    // The groups come back in Guard, Wing, Big order whatever the wire sent.
    { base: 'position', groups: ['Wing', 'Big'] },
    { base: 'shot_zones', sliceKey: 'Corner 3', comparator: 'at_or_above', threshold: 0.4 },
    { base: 'season_average', stat: '3PA', comparator: 'at_or_above', threshold: 0.3 },
  ]);
});

test('an Average threshold is a plain number, not a share', () => {
  const [target] = decodeTargets({
    targets: [
      {
        ...wireTarget,
        qualifiers: [{ ...wireAverageQualifier, stat: 'PTS/36', threshold: 17.5 }],
      },
    ],
  });
  expect(target.qualifiers).toEqual([
    { base: 'season_average', stat: 'PTS/36', comparator: 'at_or_above', threshold: 17.5 },
  ]);
  // The 0–1 limit still holds for a Diet share.
  expect(() =>
    decodeTargets({
      targets: [{ ...wireTarget, qualifiers: [{ ...wireDietQualifier, threshold: 17.5 }] }],
    }),
  ).toThrow(/invalid response/i);
});

test.each([
  ['an infinite threshold', { ...wireAverageQualifier, threshold: Infinity }],
  ['a threshold that is not a number', { ...wireAverageQualifier, threshold: NaN }],
])('refuses an Average Qualifier with %s', (_, qualifier) => {
  expect(() => decodeTargets({ targets: [{ ...wireTarget, qualifiers: [qualifier] }] })).toThrow(
    /invalid response/i,
  );
});

test.each([
  ['no groups', { base: 'position', groups: [] }],
  ['an unknown group', { base: 'position', groups: ['Center'] }],
  ['a repeated group', { base: 'position', groups: ['Big', 'Big'] }],
  ['groups that are not a list', { base: 'position', groups: 'Big' }],
  ['an unknown stat', { ...wireAverageQualifier, stat: 'XYZ' }],
  ['a negative threshold', { ...wireAverageQualifier, threshold: -1 }],
  ['a threshold that is not a number', { ...wireAverageQualifier, threshold: '0.3' }],
  ['an unknown comparator', { ...wireAverageQualifier, comparator: 'equal' }],
])('refuses a Qualifier with %s', (_, qualifier) => {
  expect(() => decodeTargets({ targets: [{ ...wireTarget, qualifiers: [qualifier] }] })).toThrow(
    /invalid response/i,
  );
});

test('encodes each Qualifier kind to its wire shape when creating a Target', async () => {
  apiClient.post.mockResolvedValue({ data: { success: true, target: wireMixedTarget } });

  await createTarget({
    opponent: 'OKC',
    note: '',
    qualifiers: [
      { base: 'position', groups: ['Wing', 'Big'] },
      { base: 'shot_zones', sliceKey: 'Corner 3', comparator: 'at_or_above', threshold: 0.4 },
      { base: 'season_average', stat: '3PA/36', comparator: 'at_or_below', threshold: 0.004 },
    ],
  });

  expect(apiClient.post).toHaveBeenCalledWith('/api/user/targets', {
    opponent: 'OKC',
    note: '',
    qualifiers: [
      { base: 'position', groups: ['Wing', 'Big'] },
      { base: 'shot_zones', slice_key: 'Corner 3', comparator: 'at_or_above', threshold: 0.4 },
      { base: 'season_average', stat: '3PA/36', comparator: 'at_or_below', threshold: 0.004 },
    ],
  });
});

// One entry per Qualifier of every kind: all nulls for Position and Average.
const ruleShare = (base) => ({
  base,
  slice_key: null,
  share: null,
  league_average_share: null,
});
const mixedShares = (dietShares) => [
  ruleShare('position'),
  ...dietShares,
  ruleShare('season_average'),
];
const positionedBacktest = (players, summary = {}) => ({
  ...wireBacktest,
  target: wireMixedTarget,
  summary: { ...wireBacktest.summary, ...summary },
  players: players.map((player) => ({ ...player, shares: mixedShares(player.shares) })),
});
const [wireLeBron, wireTatum] = wireBacktest.players;
// Shares exist only for diet slices: one entry here for three Qualifiers.
const withPosition = (player, position) => ({ ...player, position });

test('decodes each backtest player Position, null, and none sent, and the count left out', () => {
  const backtest = decodeBacktest(
    positionedBacktest(
      [
        withPosition(wireLeBron, 'Wing'),
        withPosition(wireTatum, null),
        { ...wireTatum, name: 'No Field' },
      ],
      { players_without_position: 4 },
    ),
  );

  expect(backtest.players.map(({ name, position }) => [name, position])).toEqual([
    ['LeBron James', 'Wing'],
    ['Jayson Tatum', null],
    // A backend that predates Position sends no field, and none is invented.
    ['No Field', undefined],
  ]);
  expect(backtest.summary.playersWithoutPosition).toBe(4);
  expect(backtest.players[0].shares).toEqual([{ share: 0.44, leagueAverageShare: 0.2 }]);
});

test('a summary without the count carries none, and a bad count is refused', () => {
  expect(decodeBacktest(positionedBacktest([wireLeBron])).summary).toEqual({
    players: 2,
    games: 2,
    columns: {
      PTS: { meanDifference: 1.2, overAverageShare: 0.5 },
      '3PM': { meanDifference: 0.5, overAverageShare: 0.5 },
    },
  });
  for (const count of [-1, 1.5, '4'])
    expect(() =>
      decodeBacktest(positionedBacktest([wireLeBron], { players_without_position: count })),
    ).toThrow(/invalid response/i);
  expect(() => decodeBacktest(positionedBacktest([withPosition(wireLeBron, 'Center')]))).toThrow(
    /invalid response/i,
  );
});

test('shares are one entry per Qualifier of every kind, and the Diet ones are what decode', () => {
  const entries = (shares) => ({
    ...wireBacktest,
    target: wireMixedTarget,
    players: [{ ...wireLeBron, shares }],
  });
  expect(decodeBacktest(entries(mixedShares(wireLeBron.shares))).players[0].shares).toEqual([
    { share: 0.44, leagueAverageShare: 0.2 },
  ]);
  // Diet shares alone, or any other length, would misattribute a share.
  for (const shares of [
    wireLeBron.shares,
    [...mixedShares(wireLeBron.shares), ...wireLeBron.shares],
    // The entries of the other kinds must be the all-null ones, in place.
    [ruleShare('season_average'), ...wireLeBron.shares, ruleShare('position')],
    [{ ...ruleShare('position'), share: 0.3 }, ...wireLeBron.shares, ruleShare('season_average')],
  ])
    expect(() => decodeBacktest(entries(shares))).toThrow(/invalid response/i);
});

test('each backtest share carries the season its Diet was read from, or none when not sent', () => {
  const twoDietTarget = {
    ...wireMixedTarget,
    qualifiers: [
      wirePositionQualifier,
      wireDietQualifier,
      { ...wireDietQualifier, base: 'play_types', slice_key: 'Spotup' },
      wireAverageQualifier,
    ],
  };
  const seasoned = (base, dietSeason) => ({ ...ruleShare(base), diet_season: dietSeason });
  const backtest = (shares) =>
    decodeBacktest({
      ...wireBacktest,
      season: '2026-27',
      target: twoDietTarget,
      players: [{ ...wireLeBron, shares }],
    });
  const mixedSeason = [
    seasoned('position', null),
    { ...wireLeBron.shares[0], diet_season: '2026-27' },
    {
      base: 'play_types',
      slice_key: 'Spotup',
      share: 0.31,
      league_average_share: 0.22,
      diet_season: '2025-26',
    },
    seasoned('season_average', null),
  ];
  expect(backtest(mixedSeason).players[0].shares).toEqual([
    { share: 0.44, leagueAverageShare: 0.2, dietSeason: '2026-27' },
    { share: 0.31, leagueAverageShare: 0.22, dietSeason: '2025-26' },
  ]);
  // A backend deployed before the field sends none, and none is invented.
  expect(
    backtest([
      ruleShare('position'),
      wireLeBron.shares[0],
      { base: 'play_types', slice_key: 'Spotup', share: 0.31, league_average_share: 0.22 },
      ruleShare('season_average'),
    ]).players[0].shares,
  ).toEqual([
    { share: 0.44, leagueAverageShare: 0.2 },
    { share: 0.31, leagueAverageShare: 0.22 },
  ]);
  // A Diet share names a season; a Position or Average entry names none.
  for (const shares of [
    mixedSeason.with(1, { ...mixedSeason[1], diet_season: null }),
    mixedSeason.with(1, { ...mixedSeason[1], diet_season: '2026' }),
    mixedSeason.with(0, seasoned('position', '2025-26')),
  ])
    expect(() => backtest(shares)).toThrow(/invalid response/i);
});

test('a resolved Target with a Position and an Average decodes Position on each fit', () => {
  const live = {
    ...wireResolvedLive,
    target: wireMixedTarget,
    players: [
      {
        ...wireResolvedLive.players[0],
        shares: mixedShares(wireResolvedLive.players[0].shares),
        position: 'Big',
      },
      {
        ...wireResolvedLive.players[0],
        shares: mixedShares(wireResolvedLive.players[0].shares),
        canonical_id: 9,
        name: 'Unlisted',
        position: null,
      },
    ],
    context: [
      { base: 'position', slice_key: null, label: null, availability: null, metrics: [] },
      ...wireResolvedLive.context,
      { base: 'season_average', slice_key: null, label: null, availability: null, metrics: [] },
    ],
  };
  const { entries } = decodeResolvedTargets(resolvePayload([live]));
  expect(entries[0].players.map(({ name, position, shares }) => [name, position, shares])).toEqual([
    ['LeBron James', 'Big', [{ share: 0.44, leagueAverageShare: 0.2 }]],
    ['Unlisted', null, [{ share: 0.44, leagueAverageShare: 0.2 }]],
  ]);
  expect(entries[0].context.map(({ label }) => label)).toEqual(['Corner 3']);
});

test('a preview echoes Position and Average Qualifiers with the Position of each player', () => {
  const preview = decodePreview({
    ...positionedBacktest([withPosition(wireLeBron, 'Guard')], { players_without_position: 0 }),
    target: {
      opponent: 'OKC',
      title: wireMixedTarget.title,
      note: null,
      qualifiers: wireMixedTarget.qualifiers,
    },
    today: null,
  });
  expect(preview.target.qualifiers.map(({ base }) => base)).toEqual([
    'position',
    'shot_zones',
    'season_average',
  ]);
  expect(preview.players[0].position).toBe('Guard');
  expect(preview.summary.playersWithoutPosition).toBe(0);
});

test('an Average threshold of 1000 is accepted and one above it is refused', () => {
  const withThreshold = (threshold) => ({
    targets: [{ ...wireTarget, qualifiers: [{ ...wireAverageQualifier, threshold }] }],
  });
  expect(decodeTargets(withThreshold(1000))[0].qualifiers).toEqual([
    { base: 'season_average', stat: '3PA', comparator: 'at_or_above', threshold: 1000 },
  ]);
  expect(() => decodeTargets(withThreshold(1000.01))).toThrow(/invalid response/i);
});

test('a resolved Target carries its stat columns and each fit its season averages', () => {
  const { entries } = decodeResolvedTargets(
    resolvePayload([
      {
        ...wireResolvedLive,
        stat_columns: ['PTS', '3PA'],
        players: [
          {
            ...wireResolvedLive.players[0],
            season_averages: { PTS: 25.4, '3PA': null, REB: 7.1, NEW_STAT: 1 },
          },
        ],
      },
    ]),
  );
  expect(entries[0].statColumns).toEqual(['PTS', '3PA']);
  // Every catalogue stat the backend sends is kept; one this build does not know is dropped.
  expect(entries[0].players[0].seasonAverages).toEqual({ PTS: 25.4, '3PA': null, REB: 7.1 });
});

/*
 * crf04/statsplus#563: a play-by-play Average Qualifier is saved by the
 * backend, so a list holding one must decode rather than fail as a whole.
 */
test('decodes a saved play-by-play Average Qualifier and its fit averages', () => {
  const [target] = decodeTargets({
    targets: [
      {
        ...wireTarget,
        title: 'OKC vs SFD avg ≥ 5, xEFG% avg ≥ 55',
        qualifiers: [
          { ...wireAverageQualifier, stat: 'SFD', threshold: 5 },
          { ...wireAverageQualifier, stat: 'xEFG%', threshold: 55 },
        ],
      },
    ],
  });
  expect(target.qualifiers).toEqual([
    { base: 'season_average', stat: 'SFD', comparator: 'at_or_above', threshold: 5 },
    { base: 'season_average', stat: 'xEFG%', comparator: 'at_or_above', threshold: 55 },
  ]);

  const { entries } = decodeResolvedTargets(
    resolvePayload([
      {
        ...wireResolvedLive,
        stat_columns: ['PTS'],
        players: [
          {
            ...wireResolvedLive.players[0],
            season_averages: { PTS: 25.4, SFD: 5.2, 'UAST_FG%': null, REC_BLK: 0.4 },
          },
        ],
      },
    ]),
  );
  expect(entries[0].players[0].seasonAverages).toEqual({
    PTS: 25.4,
    SFD: 5.2,
    'UAST_FG%': null,
    REC_BLK: 0.4,
  });
});

test('a stat column outside the catalogue is refused', () => {
  expect(() =>
    decodeResolvedTargets(resolvePayload([{ ...wireResolvedLive, stat_columns: ['PPG'] }])),
  ).toThrow();
});
