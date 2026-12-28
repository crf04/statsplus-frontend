import statCatalogue from '../../src/targets/targetStatCatalogue.json' with { type: 'json' };
import reportFixture from './report.json' with { type: 'json' };
import blockReportFixture from './report-blocks.json' with { type: 'json' };
import unscheduledMatchupFixture from './unscheduled-matchup.json' with { type: 'json' };
import unscheduledMatchup2627Fixture from './unscheduled-matchup-2026-27.json' with { type: 'json' };
import minutesFinishedSlate from './minutes-2026-12-10.json' with { type: 'json' };
import minutesTonightSlate from './minutes-2026-12-14.json' with { type: 'json' };

export const E2E_AUTH_STORAGE_KEY = 'courtai:e2e-authenticated';
export const E2E_ADMIN_STORAGE_KEY = 'courtai:e2e-admin';

export const gameLogs = [
  {
    GAME_DATE: '2025-01-10',
    MATCHUP: 'LAL vs. ATL',
    WL: 'W',
    MIN: 36,
    PTS: 31,
    REB: 8,
    OREB: 2,
    DREB: 6,
    REB_CHANCES: 14,
    OREB_CHANCES: 5,
    DREB_CHANCES: 9,
    TOUCHES: 68,
    PASSES_MADE: 41,
    PASSES_RECEIVED: 52,
    SECONDARY_AST: 2,
    FT_AST: 1,
    AST_PTS_CREATED: 23,
    CONTESTED_FGM: 5,
    CONTESTED_FGA: 9,
    UNCONTESTED_FGM: 6,
    UNCONTESTED_FGA: 11,
    RIM_DFGM: 2,
    RIM_DFGA: 4,
    DIST_MILES: 2.41,
    AVG_SPEED: 4.12,
    POTENTIAL_AST: 17,
    PBP_SHOT_QUALITY: 0.547,
    PBP_AST_POINTS: 21,
    PBP_SELF_FG_PCT: 6 / 11,
    PBP_SHOOTING_FOULS_DRAWN: 2,
    PBP_PUTBACK_PTS: 1,
    PBP_SECOND_CHANCE_PTS: 1,
    PBP_AVG_2PT_DISTANCE: 8.2,
    PBP_AVG_3PT_DISTANCE: 25.4,
    PBP_SELF_OREB: 1,
    PBP_LIVE_TOV: 0,
    PBP_DEAD_TOV: 1,
    PBP_BAD_PASS_TOV: 1,
    PBP_LOST_BALL_TOV: 1,
    PBP_2PT_FOULS_DRAWN: 1,
    PBP_3PT_FOULS_DRAWN: 1,
    PBP_AND_ONE_PCT: 1 / 11,
    PBP_PENALTY_PTS: 1,
    PBP_BAD_PASS_STL: 1,
    PBP_LOST_BALL_STL: 1,
    PBP_RECOVERED_BLK: 1,
    REB_CONV_PCT: 0.571,
    AST_CONV_PCT: 0.529,
    PF: 2,
    AST: 9,
    STL: 1,
    BLK: 1,
    TOV: 3,
    FGM: 11,
    FGA: 20,
    FG_PCT: 0.55,
    USG_PCT: 31.2,
    FG3M: 4,
    FG3A: 8,
    FG3_PCT: 0.5,
    FTM: 5,
    FTA: 6,
  },
  {
    GAME_DATE: '2025-01-08',
    MATCHUP: 'LAL @ DAL',
    WL: 'L',
    MIN: 34,
    PTS: 27,
    REB: 7,
    OREB: 1,
    DREB: 6,
    REB_CHANCES: null,
    OREB_CHANCES: null,
    DREB_CHANCES: null,
    TOUCHES: null,
    PASSES_MADE: null,
    PASSES_RECEIVED: null,
    SECONDARY_AST: null,
    FT_AST: null,
    AST_PTS_CREATED: null,
    CONTESTED_FGM: null,
    CONTESTED_FGA: null,
    UNCONTESTED_FGM: null,
    UNCONTESTED_FGA: null,
    RIM_DFGM: null,
    RIM_DFGA: null,
    DIST_MILES: null,
    AVG_SPEED: null,
    POTENTIAL_AST: null,
    PBP_SHOT_QUALITY: null,
    PBP_AST_POINTS: null,
    PBP_SELF_FG_PCT: null,
    PBP_SHOOTING_FOULS_DRAWN: null,
    REB_CONV_PCT: null,
    AST_CONV_PCT: null,
    PF: 3,
    AST: 8,
    STL: 2,
    BLK: 0,
    TOV: 2,
    FGM: 10,
    FGA: 19,
    FG_PCT: 0.526,
    USG_PCT: 28.6,
    FG3M: 3,
    FG3A: 7,
    FG3_PCT: 0.429,
    FTM: 4,
    FTA: 4,
  },
];

// The game strip's opponent ranks (crf04/statsplus#456): 30 allows the most.
export const opponentRanks = {
  PTS: { label: 'Points Allowed', ranks: { ATL: 27, DAL: 3 } },
  REB: { label: 'Rebounds Allowed', ranks: { ATL: 22, DAL: 11 } },
};

// Only the Atlanta game has play-by-play evidence in this fixture.
const playByPlaySummary = (games) => {
  const tracked = games.filter((game) => game.PBP_SHOT_QUALITY != null);
  const fields = Object.keys(gameLogs[0]).filter((key) => key.startsWith('PBP_'));
  return {
    ...Object.fromEntries(fields.map((key) => [key, tracked[0]?.[key] ?? null])),
    PBP_COVERAGE: {
      TOTAL: games.length,
      ...Object.fromEntries(fields.map((key) => [key, tracked.length])),
    },
  };
};

export const averages = {
  MIN: 35,
  PTS: 29,
  REB: 7.5,
  AST: 8.5,
  STKS: 2,
  FG_PCT: 0.538,
  FD_PTS: 51,
  TOV: 2.5,
  REB_CHANCES: 15.8,
  REB_CONV_PCT: 0.59,
  TOUCHES: 68,
  PASSES_MADE: 41,
  PASSES_RECEIVED: 52,
  SECONDARY_AST: 2,
  FT_AST: 1,
  AST_PTS_CREATED: 23,
  CONTESTED_FGM: 5,
  CONTESTED_FGA: 9,
  UNCONTESTED_FGM: 6,
  UNCONTESTED_FGA: 11,
  RIM_DFGM: 2,
  RIM_DFGA: 4,
  DIST_MILES: 2.41,
  AVG_SPEED: 4.12,
  POTENTIAL_AST: 12.1,
  AST_CONV_PCT: 0.58,
};

export const slateGame = {
  game_id: '0022500584',
  away_team: {
    team_id: 1610612747,
    tricode: 'LAL',
    name: 'Los Angeles Lakers',
    targetable_player_count: 5,
    // The ticker's team columns (crf04/statsplus#565): a count and a populated
    // report beside an unknown count and no report.
    posted_player_count: 8,
    injured: [
      { player_id: 1629029, name: 'Luka Dončić', status: 'Out' },
      { player_id: 1628398, name: 'Rui Hachimura', status: 'Doubtful' },
      { player_id: null, name: 'Marcus Smart', status: 'Questionable' },
    ],
  },
  home_team: {
    team_id: 1610612738,
    tricode: 'BOS',
    name: 'Boston Celtics',
    targetable_player_count: 4,
    posted_player_count: null,
    injured: null,
  },
  scheduled_at: '2026-01-16T00:30:00Z',
  status: { state: 'scheduled', label: 'Scheduled' },
  classification: 'NBA Paris Game',
  preseason: false,
};

export const slateGameWithMissingNameSentinels = {
  ...slateGame,
  away_team: { ...slateGame.away_team, name: 'None' },
  home_team: { ...slateGame.home_team, name: 'None' },
};

const scheduleOnlySlateGame = {
  ...slateGame,
  away_team: { ...slateGame.away_team, targetable_player_count: 0 },
  home_team: { ...slateGame.home_team, targetable_player_count: 0 },
};

export const slatePayload = (
  date,
  games,
  {
    poolFreshnessStatus = 'unavailable',
    poolRetrievedAt = /** @type {string | null} */ (null),
    providers = {},
    previousGameDate = /** @type {string | null} */ (null),
    nextGameDate = /** @type {string | null} */ (null),
    fallback = /** @type {string | null} */ (null),
    trailing = /** @type {{ family: string, serving_season: string, rule: string }[] | undefined} */ (
      undefined
    ),
  } = {},
) => ({
  ...(trailing === undefined ? {} : { trailing }),
  slate_date: date,
  previous_game_date: previousGameDate,
  next_game_date: nextGameDate,
  fallback,
  freshness: {
    schedule: { status: 'fresh', retrieved_at: '2026-01-15T10:00:00Z' },
    pool: { status: poolFreshnessStatus, retrieved_at: poolRetrievedAt, providers },
  },
  games,
});

const defenseValue = (allowed, relative, sigma, rank) => ({
  allowed_per_48: allowed,
  percent_vs_league_average: relative,
  sigma_deviation: sigma,
  rank,
});

const defenseRow = (key, label, markets, season, last15) => ({
  key,
  label,
  markets,
  season,
  last_15: last15,
});

const defensiveColumns = (offset = 0) => ({
  OPP_TOV: {
    season: { per_48: 14.2 + offset, percent_vs_league_average: 8 },
    last_15: { per_48: 12.9 + offset, percent_vs_league_average: -3 },
  },
  OPP_STL: {
    season: { per_48: 7.1 + offset, percent_vs_league_average: -5 },
    last_15: { per_48: 7.8 + offset, percent_vs_league_average: 4 },
  },
  OPP_BLK: {
    season: { per_48: 5.4 + offset, percent_vs_league_average: 11 },
    last_15: { per_48: 4.7 + offset, percent_vs_league_average: -2 },
  },
});

/*
 * Rebound Types is a breakdown of OPP_REB, so a team's six slices add up to its
 * Season OPP_REB (45, plus the team offset, carried by the second slice) and the
 * league averages add up to the league OPP_REB average (46). Last 15 slices add
 * up to the same total, since the fixture withholds Last 15 OPP_REB itself.
 * Relative percent and sigma are derived from the league figures.
 */
const REBOUND_TYPES = [
  { key: 'DefTwoPtRebounds', average: 21, sigma: 1.5, season: 19, last15: 18.6, ranks: [6, 5] },
  { key: 'DefThreePtRebounds', average: 12, sigma: 0.5, season: 12.6, last15: 13, ranks: [24, 26] },
  { key: 'FTDefRebounds', average: 1.3, sigma: 0.08, season: 1.4, last15: 1.3, ranks: [26, 15] },
  { key: 'OffTwoPtRebounds', average: 7.2, sigma: 0.6, season: 8.2, last15: 8.4, ranks: [27, 28] },
  { key: 'OffThreePtRebounds', average: 3.5, sigma: 0.5, season: 2.9, last15: 3, ranks: [5, 7] },
  { key: 'FTOffRebounds', average: 1, sigma: 0.08, season: 0.9, last15: 0.7, ranks: [8, 3] },
];
const reboundValue = (allowed, average, sigma, rank) =>
  defenseValue(
    allowed,
    Math.round(((allowed - average) / average) * 100),
    Math.round(((allowed - average) / sigma) * 10) / 10,
    rank,
  );

const teamSheet = (team, playTypes, offset = 0) => ({
  team_id: team.team_id,
  tricode: team.tricode,
  name: team.name,
  defense_sheet: {
    play_types: playTypes.map((row) => ({ ...row, last_15: null })),
    shot_zones: [
      defenseRow(
        'Restricted Area:FGA',
        'Restricted Area FGA',
        ['FGA', 'FG2A'],
        defenseValue(22 + offset, 10, 1.2, 25),
        defenseValue(20 + offset, -7, -1.1, 7),
      ),
      defenseRow(
        'Above the Break 3:FGA',
        'Above the Break 3 FGA',
        ['FGA', 'FG3A'],
        defenseValue(10.2 + offset, -11, -1.3, 3),
        defenseValue(11 + offset, -6, -0.7, 9),
      ),
    ],
    // Last 15 is still on the previous season, so shot types carry no L15 value.
    shot_types: [
      defenseRow(
        'Catch and Shoot:FG3A',
        'Catch and Shoot FG3A',
        ['FGA', 'FG3A'],
        defenseValue(16 + offset, 9, 1.1, 23),
        defenseValue(15 + offset, 8, 1.2, 22),
      ),
    ].map((row) => ({ ...row, last_15: null })),
    assist_locations: [
      defenseRow(
        'AtRimAssists',
        'AtRimAssists',
        ['AST', 'PA', 'RA', 'PRA'],
        defenseValue(11 + offset, 13, 1.5, 28),
        defenseValue(10 + offset, 9, 1.1, 24),
      ),
      defenseRow(
        'Assists',
        'Assists',
        ['AST', 'PA', 'RA', 'PRA'],
        defenseValue(25 + offset, 4, 0.6, 18),
        defenseValue(24 + offset, 2, 0.4, 16),
      ),
    ],
    traditional: [
      defenseRow(
        'OPP_REB',
        'OPP REB',
        ['REB', 'PR', 'RA', 'PRA'],
        defenseValue(45 + offset, -8, -1.2, 4),
        null,
      ),
      defenseRow(
        'OPP_TOV',
        'OPP TOV',
        ['TOV'],
        defenseValue(14.8 + offset, 10, 1.3, 25),
        defenseValue(13.4 + offset, 5, 1.1, 22),
      ),
      defenseRow(
        'OPP_STL',
        'OPP STL',
        ['STL', 'STKS'],
        defenseValue(6.9 + offset, -8, -1.1, 6),
        defenseValue(7.3 + offset, 3, 1.2, 19),
      ),
      defenseRow(
        'OPP_BLK',
        'OPP BLK',
        ['BLK', 'STKS'],
        defenseValue(5.1 + offset, 9, 1.4, 24),
        defenseValue(4.6 + offset, -4, -1.1, 8),
      ),
      defenseRow(
        'OPP_PF',
        'OPP PF',
        [],
        defenseValue(20 + offset, 3, 0.4, 17),
        defenseValue(19 + offset, -2, -0.3, 13),
      ),
    ],
    rebound_types: REBOUND_TYPES.map(({ key, average, sigma, season, last15, ranks }, index) =>
      defenseRow(
        key,
        key,
        ['REB', 'PR', 'RA', 'PRA'],
        reboundValue(season + (index === 1 ? offset : 0), average, sigma, ranks[0]),
        reboundValue(last15 + (index === 1 ? offset : 0), average, sigma, ranks[1]),
      ),
    ),
  },
  defensive_columns: defensiveColumns(offset),
});

// Deterministic stand-ins for aggregates derived across all 30 NBA teams.
const leagueRow = (key, seasonAverage, seasonSigma, last15Average, last15Sigma) => ({
  key,
  season: { average_allowed_per_48: seasonAverage, sigma: seasonSigma },
  last_15: { average_allowed_per_48: last15Average, sigma: last15Sigma },
});

const league = {
  surface_availability: Object.fromEntries(
    [
      'play_types',
      'shot_zones',
      'shot_types',
      'assist_locations',
      'traditional',
      'rebound_types',
    ].map((base) => [
      base,
      {
        season: { status: 'available', unavailable_reason: null },
        last_15:
          base === 'play_types'
            ? { status: 'unavailable', unavailable_reason: 'provider_unsupported' }
            : base === 'shot_types'
              ? { status: 'missing', unavailable_reason: 'window_not_ready' }
              : { status: 'available', unavailable_reason: null },
      },
    ]),
  ),
  defense_sheet: {
    play_types: [
      leagueRow('Transition:PTS', 16.4, 1.4, 16.2, 1.2),
      leagueRow('Isolation:PTS', 8, 0.5, 8.1, 0.6),
      leagueRow('Postup:PTS', 11, 0.9, 11.4, 1.1),
      leagueRow('Handoff:PTS', 7.2, 0.7, 7.4, 0.8),
      leagueRow('Backcourt:PTS', 1.2, 0.2, 1.1, 0.2),
    ].map((row) => ({ ...row, last_15: null })),
    shot_zones: [
      leagueRow('Restricted Area:FGA', 21, 1.7, 21.2, 1.5),
      leagueRow('Above the Break 3:FGA', 11.5, 1, 11.7, 1),
    ],
    shot_types: [leagueRow('Catch and Shoot:FG3A', 15.5, 1.2, 15.3, 1.1)].map((row) => ({
      ...row,
      last_15: null,
    })),
    assist_locations: [
      leagueRow('AtRimAssists', 10, 0.8, 10.1, 0.9),
      leagueRow('Assists', 24, 1.4, 23.8, 1.3),
    ],
    traditional: [
      { ...leagueRow('OPP_REB', 46, 1.5, 46.2, 1.4), last_15: null },
      leagueRow('OPP_TOV', 13.8, 1.1, 13.5, 1),
      leagueRow('OPP_STL', 7.5, 0.8, 7.6, 0.7),
      leagueRow('OPP_BLK', 4.9, 0.6, 4.8, 0.5),
      leagueRow('OPP_PF', 19.5, 1.2, 19.2, 1.1),
    ],
    rebound_types: REBOUND_TYPES.map(({ key, average, sigma }) =>
      leagueRow(key, average, sigma, average, sigma),
    ),
  },
  defensive_columns: Object.fromEntries(
    [
      ['OPP_TOV', 13.1, 1.1, 13, 1],
      ['OPP_STL', 7.5, 0.8, 7.6, 0.7],
      ['OPP_BLK', 4.9, 0.6, 4.8, 0.5],
    ].map(([key, seasonAverage, seasonSigma, last15Average, last15Sigma]) => [
      key,
      {
        season: { average_per_48: seasonAverage, sigma: seasonSigma },
        last_15: { average_per_48: last15Average, sigma: last15Sigma },
      },
    ]),
  ),
};

// sigma_deviation is derived, never hand-picked: the boundary contract defines
// it as (share - leagueAverageShare) / populationSigma over ONE population per
// season/Base/slice, so every player sharing a (leagueAverageShare,
// populationSigma) pair here must be mathematically consistent with the others.
const dietShare = (
  key,
  seasonShare,
  leagueAverageShare,
  populationSigma,
  volumePerGame = 5.1,
  volumeUnit = 'possessions',
) => ({
  key,
  season: {
    share: seasonShare,
    volume: volumePerGame * 20,
    games_played: 20,
    volume_unit: volumeUnit,
    league_average_share: leagueAverageShare,
    sigma_deviation:
      Math.round(((seasonShare - leagueAverageShare) / populationSigma) * 1000) / 1000,
  },
});

// A shot type's twos and threes, each [share, league average, population
// sigma, attempts per game], as the backend's season.shot_values carries them.
const withShotValues = (fact, twos, threes) => {
  const value = ([share, leagueAverageShare, populationSigma, volumePerGame]) =>
    dietShare(
      fact.key,
      share,
      leagueAverageShare,
      populationSigma,
      volumePerGame,
      'field_goal_attempts',
    ).season;
  return { ...fact, season: { ...fact.season, shot_values: { 2: value(twos), 3: value(threes) } } };
};

const DEFENSIVE_MARKETS = ['TOV', 'STL', 'BLK', 'STKS'];
const COMPLETE_MARKETS = [
  'PTS',
  'REB',
  'AST',
  '3PM',
  'FGA',
  'FG2A',
  'FG3A',
  'PRA',
  'PA',
  'PR',
  'RA',
  'TOV',
  'STL',
  'BLK',
  'STKS',
];

const scoreWindow = (value, market, window, zeroComponents = false) => {
  if (DEFENSIVE_MARKETS.includes(market)) {
    return { components: { traditional: { value, thin: false } } };
  }
  if (zeroComponents) {
    return { components: {}, blend: null };
  }
  return {
    components:
      window === 'season'
        ? {
            play_types: { value: value - 0.01, thin: market === 'AST' },
            shot_zones: { value, thin: false },
          }
        : { shot_zones: { value, thin: market === 'AST' } },
    blend: { value, thin: market === 'AST' && window === 'last_15' },
  };
};

const scores = (markets, seasonValue, last15Value, { zeroMarkets = [] } = {}) =>
  Object.fromEntries(
    markets.map((market, index) => [
      market,
      {
        season: scoreWindow(
          seasonValue + index / 100,
          market,
          'season',
          zeroMarkets.includes(market),
        ),
        last_15: scoreWindow(
          last15Value + index / 100,
          market,
          'last_15',
          zeroMarkets.includes(market),
        ),
      },
    ]),
  );

// A box line in every market a row can carry, from his points, rebounds and
// assists. Recent games round it; a season average keeps its decimals.
const marketBox = ({ PTS, REB, AST }, round = (value) => value) => ({
  PTS,
  REB,
  AST,
  '3PM': round(PTS / 9),
  FGA: round(PTS * 0.75),
  FG2A: round(PTS * 0.45),
  FG3A: round(PTS * 0.3),
  PRA: PTS + REB + AST,
  PA: PTS + AST,
  PR: PTS + REB,
  RA: REB + AST,
  TOV: 3,
  STL: 1,
  BLK: 1,
  STKS: 2,
});
const marketValues = (box, markets) =>
  Object.fromEntries(markets.map((market) => [market, box[market]]));
// His last games in the Evidence season, oldest first, in the focal_game_line
// shape (crf04/statsplus#395).
const lastFiveGames = (tricode, markets, games) =>
  games.map(([gameId, gameDate, opponent, line]) => ({
    game_id: gameId,
    game_date: gameDate,
    matchup: `${tricode} vs. ${opponent}`,
    minutes: 35,
    stats: marketValues(marketBox(line, Math.round), markets),
  }));

export const matchupPayload = {
  game: {
    ...slateGame,
    away_team: { ...slateGame.away_team, targetable_player_count: 2 },
    home_team: { ...slateGame.home_team, targetable_player_count: 1 },
  },
  league,
  teams: [
    teamSheet(slateGame.away_team, [
      defenseRow(
        'Transition:PTS',
        'Transition PTS',
        ['PTS', 'PA', 'PR', 'PRA'],
        defenseValue(17.1, 9, 1.2, 24),
        defenseValue(14.8, -9, -1.1, 6),
      ),
      defenseRow(
        'Isolation:PTS',
        'Isolation PTS',
        ['PTS', 'PA', 'PR', 'PRA'],
        defenseValue(8.2, 2, 0.3, 16),
        defenseValue(9, 5, 0.6, 19),
      ),
      defenseRow(
        'Backcourt:PTS',
        'Backcourt PTS',
        ['PTS', 'PA', 'PR', 'PRA'],
        defenseValue(1.4, 4, 0.4, 18),
        defenseValue(1.3, 3, 0.3, 17),
      ),
    ]),
    teamSheet(
      slateGame.home_team,
      [
        defenseRow(
          'Transition:PTS',
          'Transition PTS',
          ['PTS', 'PA', 'PR', 'PRA'],
          defenseValue(18.4, 12, 1.4, 27),
          defenseValue(15.2, -8, -1.1, 5),
        ),
        defenseRow(
          'Isolation:PTS',
          'Isolation PTS',
          ['PTS', 'PA', 'PR', 'PRA'],
          defenseValue(8.1, 2, 0.4, 16),
          defenseValue(8.4, 4, 0.5, 18),
        ),
        defenseRow(
          'Postup:PTS',
          'Postup PTS',
          ['PTS', 'PA', 'PR', 'PRA'],
          defenseValue(12.1, 10, 1.2, 25),
          defenseValue(12.8, 11, 1.3, 26),
        ),
        defenseRow(
          'Backcourt:PTS',
          'Backcourt PTS',
          ['PTS', 'PA', 'PR', 'PRA'],
          defenseValue(1.6, 5, 0.5, 19),
          defenseValue(1.5, 4, 0.4, 18),
        ),
      ],
      1,
    ),
  ],
  // The backend owns the Out override. Maxi Kleber represents a board-posted
  // player removed from the returned Player Pool while remaining in injuries;
  // the frontend renders this authoritative result and does not reimplement it.
  players: [
    {
      canonical_id: 2544,
      name: 'LeBron James',
      team_id: slateGame.away_team.team_id,
      tricode: 'LAL',
      posted_markets: COMPLETE_MARKETS,
      provenance: {
        prizepicks: COMPLETE_MARKETS,
        underdog: ['PTS', 'TOV'],
        polymarket: ['PTS'],
        dabble: ['PTS'],
      },
      // Underdog posts his points a point under PrizePicks and Polymarket, whose
      // line leads; only PrizePicks numbers his rebounds.
      lines: {
        prizepicks: { PTS: 27.5, REB: 7.5 },
        underdog: { PTS: 26.5 },
        polymarket: { PTS: 27.5 },
        dabble: { PTS: 27.5 },
      },
      // Sportsbook quotes (parent statsplus#185 section 4). PTS: DraftKings and
      // BetMGM tie for the best Over at the shared 27.5 line, FanDuel's 26.5
      // is not compared with them. Five books, so the +1 expander shows.
      book_lines: {
        PTS: {
          as_of: '2026-10-21T21:04:11Z',
          closing: false,
          books: [
            {
              book: 'fanduel',
              line: 26.5,
              over: -135,
              under: 110,
              updated_at: '2026-10-21T21:03:02Z',
              best_over: false,
              best_under: false,
            },
            {
              book: 'betmgm',
              line: 27.5,
              over: -110,
              under: -120,
              updated_at: '2026-10-21T21:01:15Z',
              best_over: true,
              best_under: false,
            },
            {
              book: 'betrivers',
              line: 27.5,
              over: -115,
              under: -105,
              updated_at: '2026-10-21T21:00:40Z',
              best_over: false,
              best_under: true,
            },
            {
              book: 'draftkings',
              line: 27.5,
              over: -110,
              under: -115,
              updated_at: '2026-10-21T21:02:40Z',
              best_over: true,
              best_under: false,
            },
            {
              book: 'williamhill_us',
              line: 28.5,
              over: 105,
              under: -125,
              updated_at: '2026-10-21T21:04:11Z',
              best_over: false,
              best_under: false,
            },
          ],
        },
      },
      // Per-pick prices (parent statsplus#247). Polymarket prices the 27.5 headline:
      // its Over ties BetMGM and DraftKings, which win as sportsbooks, and its
      // Under beats every book. Underdog prices 26.5, a line no sportsbook or
      // headline shares with it, so its price is not compared. PrizePicks
      // never carries a price. Dabble's even line is −122 (statsplus#263),
      // which no book or market beats. Fliff stands for a provider the backend
      // adds before this build knows it: the decoder skips its prices.
      line_prices: {
        underdog: { PTS: { over: -112, under: -112 } },
        polymarket: { PTS: { over: -110, under: -102 } },
        dabble: { PTS: { over: -122, under: -122 } },
        fliff: { PTS: { over: -140, under: 110 } },
      },
      season_scoring: 25.4,
      // Five games against his 27.5 points line: over, under, over, under, over.
      last_five_games: lastFiveGames('LAL', COMPLETE_MARKETS, [
        ['0022500541', '2026-01-05', 'PHX', { PTS: 31, REB: 8, AST: 9 }],
        ['0022500553', '2026-01-07', 'DEN', { PTS: 22, REB: 6, AST: 7 }],
        ['0022500562', '2026-01-09', 'SAC', { PTS: 29, REB: 9, AST: 10 }],
        ['0022500570', '2026-01-11', 'POR', { PTS: 18, REB: 5, AST: 6 }],
        ['0022500577', '2026-01-13', 'UTA', { PTS: 33, REB: 7, AST: 8 }],
      ]),
      season_averages: marketValues(marketBox({ PTS: 25.4, REB: 7.2, AST: 8.1 }), COMPLETE_MARKETS),
      last_10_minutes: [35, 36, 38, 34, 37, 36, 35, 39, 36, 37],
      diet_shares: {
        play_types: [
          // Current-matchup Transition population: mean .09, pstdev .075.
          // Above the sigma and volume floor: chip must render.
          dietShare('Transition', 0.19, 0.0925, 0.075),
          // Current-matchup Postup population: mean .05, pstdev .1.
          // Only -0.3 sigma from league average: chip stays hidden by sigma.
          dietShare('Postup', 0.02, 0.05, 0.1),
        ],
        // Current-matchup shot_zones Restricted Area population: mean .20, pstdev .06,
        // shared with Austin's and Tatum's facts below.
        shot_zones: [dietShare('Restricted Area', 0.27, 0.2, 0.06, 5.1, 'field_goal_attempts')],
        // Current-matchup shot_types Catch and Shoot population: mean .24, pstdev .10,
        // shared with Tatum's fact below.
        shot_types: [
          withShotValues(
            dietShare('Catch and Shoot', 0.36, 0.24, 0.1, 4.2, 'field_goal_attempts'),
            [0.03, 0.04, 0.02, 0.2],
            [0.33, 0.21, 0.08, 4],
          ),
        ],
        // Current-matchup assist_locations AtRimAssists population: mean .14, pstdev .12,
        // shared with Austin's and Tatum's facts below.
        assist_locations: [dietShare('AtRimAssists', 0.31, 0.14, 0.12, 1.1, 'assists')],
        // Rebound Types OffTwoPtRebounds population: mean .05, pstdev .04.
        // 1.75 sigma above league and 2.4 rebounds a game: the lean renders.
        rebound_types: [dietShare('OffTwoPtRebounds', 0.12, 0.05, 0.04, 2.4, 'rebounds')],
      },
      injury_badge_ref: null,
      scores: scores(COMPLETE_MARKETS, 0.12, -0.02),
    },
    {
      canonical_id: 1630559,
      name: 'Austin Reaves',
      team_id: slateGame.away_team.team_id,
      tricode: 'LAL',
      posted_markets: ['PTS', 'FG3A', 'STL', 'REB'],
      provenance: { prizepicks: ['PTS', 'FG3A', 'REB'], underdog: ['STL'] },
      // No book has numbered him yet, so the rail leads with his season average.
      lines: {},
      book_lines: {},
      line_prices: {},
      season_scoring: 20.1,
      // Three games this season, so two stubs; no line, so they read against
      // his 20.1 points average.
      last_five_games: lastFiveGames(
        'LAL',
        ['PTS', 'FG3A', 'STL', 'REB'],
        [
          ['0022500562', '2026-01-09', 'SAC', { PTS: 24, REB: 4, AST: 5 }],
          ['0022500570', '2026-01-11', 'POR', { PTS: 17, REB: 5, AST: 4 }],
          ['0022500577', '2026-01-13', 'UTA', { PTS: 21, REB: 3, AST: 6 }],
        ],
      ),
      season_averages: marketValues(marketBox({ PTS: 20.1, REB: 4.3, AST: 5.2 }), [
        'PTS',
        'FG3A',
        'STL',
        'REB',
      ]),
      last_10_minutes: [32, 35, 34, 33, 31, 35, 36, 34, 35, 33],
      diet_shares: {
        // Above the display gate but intentionally posted for PTS, not FGA,
        // so market-tab chip scoping remains observable at the browser seam.
        play_types: [dietShare('Transition', 0.18, 0.0925, 0.075)],
        // Restricted Area is not an FG3A-compatible slice, and no shot-type
        // Diet fact exists, so FG3A has no contributing player evidence.
        // At +0.83 sigma against the same (mean .20, pstdev .06) population
        // LeBron and Tatum use, this chip clears the half-sigma display floor.
        shot_zones: [dietShare('Restricted Area', 0.25, 0.2, 0.06, 5.1, 'field_goal_attempts')],
        shot_types: [],
        // Above the sigma floor (against the shared mean .14, pstdev .12
        // assist_locations population), but under the assist-locations volume
        // floor (1/g): hidden by volume, not sigma.
        assist_locations: [dietShare('AtRimAssists', 0.35, 0.14, 0.12, 0.8, 'assists')],
        // 1.75 sigma above the same OffTwoPtRebounds population, but 0.6
        // rebounds a game is under the 1/g floor: the lean renders thin.
        rebound_types: [dietShare('OffTwoPtRebounds', 0.12, 0.05, 0.04, 0.6, 'rebounds')],
      },
      injury_badge_ref: 'injury-austin',
      scores: scores(['PTS', 'FG3A', 'STL', 'REB'], 0.24, 0.08, {
        zeroMarkets: ['FG3A'],
      }),
    },
    {
      canonical_id: 1628369,
      name: 'Jayson Tatum',
      team_id: slateGame.home_team.team_id,
      tricode: 'BOS',
      posted_markets: ['PTS', 'FGA', 'FG3A', 'REB', 'BLK'],
      provenance: { prizepicks: ['PTS', 'FGA', 'FG3A', 'REB'], underdog: ['BLK'] },
      lines: { prizepicks: { REB: 9.5 } },
      line_prices: {},
      // One side only (null Under) at a different line, from the closing snapshot.
      book_lines: {
        REB: {
          as_of: '2026-10-21T20:55:00Z',
          closing: true,
          books: [
            {
              book: 'draftkings',
              line: 8.5,
              over: -120,
              under: 100,
              updated_at: '2026-10-21T20:55:00Z',
              best_over: false,
              best_under: false,
            },
            {
              book: 'fanduel',
              line: 9.5,
              over: 135,
              under: null,
              updated_at: '2026-10-21T20:54:10Z',
              best_over: false,
              best_under: false,
            },
          ],
        },
      },
      season_scoring: 27.2,
      last_10_minutes: [36, 37, 35, 38, 34, 36, 39, 37, 36, 38],
      diet_shares: {
        play_types: [dietShare('Transition', 0.21, 0.0925, 0.075)],
        shot_zones: [dietShare('Restricted Area', 0.29, 0.2, 0.06, 5.1, 'field_goal_attempts')],
        // No stored twos/threes split: no chip on a shot type row.
        shot_types: [dietShare('Catch and Shoot', 0.39, 0.24, 0.1, 4.8, 'field_goal_attempts')],
        assist_locations: [dietShare('AtRimAssists', 0.33, 0.14, 0.12, 1.2, 'assists')],
      },
      injury_badge_ref: null,
      scores: scores(['PTS', 'FGA', 'FG3A', 'REB', 'BLK'], 0.15, 0.11),
    },
  ],
  injuries: {
    status: 'fresh',
    unavailable_reason: null,
    retrieved_at: '2026-01-15T11:55:00Z',
    source: 'rotowire',
    source_url: 'https://www.rotowire.com/basketball/injury-report.php',
    teams: [
      {
        team_id: slateGame.away_team.team_id,
        tricode: 'LAL',
        submission_state: 'unknown',
        entries: [
          {
            entry_id: 'injury-austin',
            source_player_id: '5440',
            canonical_player_id: 1630559,
            source_player_name: 'Austin Reaves',
            team_id: slateGame.away_team.team_id,
            tricode: 'LAL',
            canonical_status: null,
            raw_status: 'Game-time decision',
            reason: 'Left calf soreness',
            source_url: 'https://www.rotowire.com/basketball/player/austin-reaves-5440',
          },
          {
            entry_id: 'injury-non-pool',
            source_player_id: '3929',
            canonical_player_id: 203114,
            source_player_name: 'Maxi Kleber',
            team_id: slateGame.away_team.team_id,
            tricode: 'LAL',
            canonical_status: 'Out',
            raw_status: 'Out',
            reason: 'Right foot recovery',
            source_url: 'https://www.rotowire.com/basketball/player/maxi-kleber-3929',
          },
          ...['Probable', 'Questionable', 'Doubtful'].map((status, index) => ({
            entry_id: `injury-${status.toLowerCase()}`,
            source_player_id: index === 2 ? null : `source-${index + 1}`,
            canonical_player_id: null,
            source_player_name: ['Gabe Vincent', 'Jarred Vanderbilt', 'Jordan Goodwin'][index],
            team_id: slateGame.away_team.team_id,
            tricode: 'LAL',
            canonical_status: status,
            raw_status: status,
            reason: ['Left knee soreness', 'Right shoulder soreness', 'Illness'][index],
            source_url: 'https://www.rotowire.com/basketball/injury-report.php',
          })),
        ],
      },
      {
        team_id: slateGame.home_team.team_id,
        tricode: 'BOS',
        submission_state: 'unknown',
        entries: [],
      },
    ],
  },
  freshness: {
    schedule: { status: 'fresh', retrieved_at: '2026-01-15T10:00:00Z' },
    pool: {
      status: 'fresh',
      retrieved_at: '2026-01-15T11:50:00Z',
      providers: {
        prizepicks: { status: 'fresh', retrieved_at: '2026-01-15T11:50:00Z' },
      },
    },
    stats: { status: 'fresh', retrieved_at: '2026-01-15T10:00:00Z' },
    injuries: { status: 'fresh', retrieved_at: '2026-01-15T11:55:00Z' },
  },
  as_of: {
    season: '2025-26',
    season_defense: '2026-01-14',
    last_15_defense: '2026-01-14',
    player_diets: '2026-01-15',
  },
};

// The live game after a Season Cutover to 2026-27 (crf04/statsplus#304): play
// types still serve 2025-26 while Synergy trails, and every open Last 15
// window covers the 6 games each team has played.
export const SYNERGY_TRAILING = {
  family: 'synergy',
  serving_season: '2025-26',
  rule: 'NBA has published 2026-27 and every team has played 10 games',
};
export const servingSeasonMatchupPayload = (() => {
  const candidate = JSON.parse(JSON.stringify(matchupPayload));
  candidate.as_of.season = '2026-27';
  Object.entries(candidate.league.surface_availability).forEach(([base, windows]) => {
    windows.season.season = base === 'play_types' ? '2025-26' : '2026-27';
    if (windows.last_15.status === 'available') {
      windows.last_15.season = '2026-27';
      windows.last_15.window_games = 6;
    }
  });
  candidate.trailing = [SYNERGY_TRAILING];
  return candidate;
})();

// The live game with Novig and Kalshi pricing LeBron's 27.5 points, the line
// their bet-slip links name (crf04/statsplus#613).
export const exchangeLinesMatchupPayload = (() => {
  const candidate = JSON.parse(JSON.stringify(matchupPayload));
  const lebron = candidate.players.find((player) => player.canonical_id === 2544);
  Object.assign(lebron.provenance, { novig: ['PTS'], kalshi: ['PTS'] });
  Object.assign(lebron.lines, { novig: { PTS: 27.5 }, kalshi: { PTS: 27.5 } });
  Object.assign(lebron.line_prices, {
    novig: { PTS: { over: -108, under: -112 } },
    kalshi: { PTS: { over: -104, under: -118 } },
  });
  return candidate;
})();

// The live game once the backend scores every posted market (crf04/statsplus#407).
// LeBron's defensive markets restate their one component as a Blend, PTS gains a
// Traditional cell, FTA and FGM score, and FTM keeps the empty windows of a
// market with no computable input. Austin's STL and Tatum's BLK keep today's
// shape, with no Blend, so one response carries both.
export const SCORE_COVERAGE_TRADITIONAL_ROWS = [
  ['OPP_PTS', 'Points', ['PTS', 'PA', 'PR', 'PRA'], 118.2, 114.6, 1.4, 26],
  ['OPP_AST', 'Assists', ['AST', 'PA', 'RA', 'PRA'], 27.1, 26.4, 0.6, 19],
  ['OPP_FGM', 'FG made', ['FGM'], 43.5, 42.1, 1.1, 24],
  ['OPP_FGA', 'FG attempts', ['FGA'], 89, 88.4, 0.3, 17],
  ['OPP_FG3M', '3s made', ['3PM'], 12.2, 13.1, -1, 7],
  ['OPP_FG3A', '3PT attempts', ['FG3A'], 35.9, 36.8, -0.6, 11],
  ['OPP_FTM', 'FT made', ['FTM'], 15.6, 17.4, -1.3, 4],
  ['OPP_FTA', 'FT attempts', ['FTA'], 20.1, 22.6, -1.5, 3],
];
// Its shot make rows list FGM, and two-point ones FG2M, as those scores read them.
export const SCORE_COVERAGE_SHOT_MAKE_ROWS = {
  shot_zones: [
    [
      'Restricted Area:FGM',
      'Restricted Area FGM',
      ['PTS', 'FGM', 'FG2M', 'PA', 'PR', 'PRA'],
      13.4,
      12.6,
      1.3,
      21,
    ],
    [
      'Above the Break 3:FGM',
      'Above the Break 3 FGM',
      ['PTS', '3PM', 'FGM', 'PA', 'PR', 'PRA'],
      3.6,
      4,
      -0.7,
      9,
    ],
  ],
  shot_types: [
    ['Pullups:FG2M', 'Pullups FG2M', ['PTS', 'FGM', 'FG2M', 'PA', 'PR', 'PRA'], 4.4, 4.1, 0.5, 19],
    [
      'Catch and Shoot:FG3M',
      'Catch and Shoot FG3M',
      ['3PM', 'PTS', 'FGM', 'PA', 'PR', 'PRA'],
      5.9,
      5.5,
      0.6,
      20,
    ],
  ],
};
export const scoreCoverageMatchupPayload = (() => {
  const candidate = JSON.parse(JSON.stringify(matchupPayload));
  candidate.league.defense_sheet.traditional.push(
    ...SCORE_COVERAGE_TRADITIONAL_ROWS.map(([key, , , , average]) =>
      leagueRow(key, average, 2, average, 2),
    ),
  );
  Object.entries(SCORE_COVERAGE_SHOT_MAKE_ROWS).forEach(([base, rows]) => {
    // Shot types carry no Last 15 value here, as in the base payload.
    const window = (row) => (base === 'shot_types' ? { ...row, last_15: null } : row);
    candidate.league.defense_sheet[base].push(
      ...rows.map(([key, , , , average]) => window(leagueRow(key, average, 1, average, 1))),
    );
    candidate.teams.forEach((team) => {
      team.defense_sheet[base].push(
        ...rows.map(([key, label, markets, allowed, average, sigma, rank]) => {
          const value = defenseValue(
            allowed,
            Math.round((allowed / average - 1) * 100),
            sigma,
            rank,
          );
          return window(defenseRow(key, label, markets, value, value));
        }),
      );
    });
  });
  candidate.teams.forEach((team) => {
    team.defense_sheet.traditional.push(
      ...SCORE_COVERAGE_TRADITIONAL_ROWS.map(
        ([key, label, markets, allowed, average, sigma, rank]) =>
          defenseRow(
            key,
            label,
            markets,
            defenseValue(allowed, Math.round((allowed / average - 1) * 100), sigma, rank),
            defenseValue(allowed, Math.round((allowed / average - 1) * 100), sigma, rank),
          ),
      ),
    );
  });
  const lebron = candidate.players.find((player) => player.canonical_id === 2544);
  const shooting = ['FGM', 'FTA', 'FTM'];
  lebron.posted_markets = [...lebron.posted_markets, ...shooting];
  lebron.provenance.dabble = ['PTS', ...shooting];
  lebron.lines.dabble = { PTS: 27.5, FGM: 9.5, FTA: 6.5, FTM: 4.5 };
  lebron.last_five_games.forEach((game) => {
    Object.assign(game.stats, { FGM: 10, FTA: 6, FTM: 5 });
  });
  const cell = (value) => ({ value, thin: false });
  const traditional = { season: 0.03, last_15: -0.01 };
  ['season', 'last_15'].forEach((window) => {
    const scores = lebron.scores;
    scores.PTS[window].components.traditional = cell(traditional[window]);
    DEFENSIVE_MARKETS.forEach((market) => {
      scores[market][window].blend = scores[market][window].components.traditional;
    });
  });
  lebron.scores.FTA = {
    season: { components: { traditional: cell(-0.11) }, blend: cell(-0.11) },
    last_15: { components: { traditional: cell(-0.08) }, blend: cell(-0.08) },
  };
  lebron.scores.FGM = {
    season: {
      components: {
        shot_zones: cell(0.06),
        shot_types: cell(0.04),
        traditional: cell(0.03),
      },
      blend: cell(0.04),
    },
    last_15: {
      components: { shot_zones: cell(0.02), traditional: cell(0.01) },
      blend: cell(0.02),
    },
  };
  const empty = { components: {}, blend: null };
  lebron.scores.FTM = { season: empty, last_15: empty };
  return candidate;
})();

// The same game once the Matchup scores every market (crf04/statsplus#457):
// no source in CourtAI's data posts LeBron's blocks, yet he keeps his BLK score.
export const everyMarketMatchupPayload = (() => {
  const candidate = JSON.parse(JSON.stringify(scoreCoverageMatchupPayload));
  const lebron = candidate.players.find((player) => player.canonical_id === 2544);
  const posted = (market) => market !== 'BLK';
  lebron.posted_markets = lebron.posted_markets.filter(posted);
  lebron.provenance.prizepicks = lebron.provenance.prizepicks.filter(posted);
  delete lebron.season_averages.BLK;
  lebron.last_five_games.forEach((game) => delete game.stats.BLK);
  return candidate;
})();

// The same game once the backend scores TOV, FTA and FTM from play types too
// (crf04/statsplus#416). Each team lists play-type turnovers forced and
// free-throw trips allowed, Misc included, which this build does not show. Play
// types publish no Last 15 here, so LeBron's Last 15 TOV and FTA read
// Traditional alone.
export const PLAY_TYPE_TURNOVER_ROWS = [
  ['Transition:TOV', 'Transition turnovers forced', ['TOV'], 3.1, 2.6, 1.4, 27],
  ['PRBallHandler:TOV', 'PRBallHandler turnovers forced', ['TOV'], 2.4, 2, 1.1, 24],
  ['Isolation:TOV', 'Isolation turnovers forced', ['TOV'], 0.9, 1.1, -1.2, 8],
  ['Misc:TOV', 'Misc turnovers forced', ['TOV'], 0.6, 0.5, 0.4, 18],
  ['PRBallHandler:FTT', 'PRBallHandler FT trips allowed', ['FTA', 'FTM'], 2.1, 2.4, -0.9, 7],
  ['Postup:FTT', 'Postup FT trips allowed', ['FTA', 'FTM'], 1.5, 1.1, 1.6, 29],
  ['Isolation:FTT', 'Isolation FT trips allowed', ['FTA', 'FTM'], 1.7, 1.5, 0.8, 21],
  ['Misc:FTT', 'Misc FT trips allowed', ['FTA', 'FTM'], 0.4, 0.4, 0, 15],
];
export const playTypeTurnoverMatchupPayload = (() => {
  const candidate = JSON.parse(JSON.stringify(scoreCoverageMatchupPayload));
  candidate.league.defense_sheet.play_types.push(
    ...PLAY_TYPE_TURNOVER_ROWS.map(([key, , , , average]) => ({
      ...leagueRow(key, average, 0.3, average, 0.3),
      last_15: null,
    })),
  );
  candidate.teams.forEach((team) => {
    team.defense_sheet.play_types.push(
      ...PLAY_TYPE_TURNOVER_ROWS.map(([key, label, markets, allowed, average, sigma, rank]) =>
        defenseRow(
          key,
          label,
          markets,
          defenseValue(allowed, Math.round((allowed / average - 1) * 100), sigma, rank),
          null,
        ),
      ),
    );
  });
  const lebron = candidate.players.find((player) => player.canonical_id === 2544);
  const cell = (value) => ({ value, thin: false });
  const tov = lebron.scores.TOV.season;
  tov.components.play_types = cell(0.09);
  tov.blend = cell(0.16);
  lebron.scores.FTA.season = {
    components: { traditional: cell(-0.11), play_types: { value: 0.05, thin: true } },
    blend: cell(-0.03),
  };
  return candidate;
})();

// Production LAC @ MIL 0022501082: every Season defense Surface published, no
// point-in-time Last 15, no archived DFS markets, canonical game-log players.
export const HISTORICAL_GAME_ID = '0022501082';
const HISTORICAL_CATEGORIES = ['PTS', 'REB', 'AST', 'FGA', 'FG3A', 'TOV'];
const HISTORICAL_LAST_15_MISSING = [
  'team_defense:play_types',
  'team_defense:shot_zones',
  'team_defense:shot_types',
  'team_defense:assist_locations',
  'team_defense:traditional',
];

/*
 * Slate Edges (crf04/statsplus#204), derived from the scheduled game's own
 * Matchup fixture by the contract's rules, so the home page and the Matchup
 * page read the same numbers: season PTS Blend (or the single component when
 * nothing is missing), effects at 8+ PPG by size, the spotlight from non-thin
 * Blends at 12+ PPG, and the play-type slice whose opponent reading pushes
 * hardest in the score's direction.
 */
const seasonCell = (player, market) => {
  const season = player.scores?.[market]?.season;
  if (!season) return null;
  if (season.blend) return { value: season.blend.value, thin: season.blend.thin, blend: true };
  const components = Object.values(season.components || {});
  if ((season.missing_inputs || []).length > 0 || components.length !== 1) return null;
  return { value: components[0].value, thin: components[0].thin, blend: false };
};
const seasonPoints = (player) => seasonCell(player, 'PTS');

// Leaders (crf04/statsplus#470): each 8+ PPG player's largest cell across
// the player-level markets (ties in this order), the five largest by size, then by
// scoring, then by canonical id.
const LEADER_MARKETS = [
  'PTS',
  'REB',
  'AST',
  '3PM',
  'PRA',
  'PR',
  'PA',
  'RA',
  'FGA',
  'FGM',
  'FG2A',
  'FG2M',
  'FG3A',
];
const leadersFromMatchup = (matchup) =>
  matchup.players
    .filter((player) => player.season_scoring >= 8)
    .flatMap((player) => {
      const [best] = LEADER_MARKETS.map((market) => ({ market, cell: seasonCell(player, market) }))
        .filter(({ cell }) => cell !== null)
        .sort((a, b) => Math.abs(b.cell.value) - Math.abs(a.cell.value));
      return best ? [{ player, ...best }] : [];
    })
    .sort(
      (a, b) =>
        Math.abs(b.cell.value) - Math.abs(a.cell.value) ||
        b.player.season_scoring - a.player.season_scoring ||
        a.player.canonical_id - b.player.canonical_id,
    )
    .slice(0, 5)
    .map(({ player, market, cell }) => ({
      canonical_id: player.canonical_id,
      name: player.name,
      tricode: player.tricode,
      season_scoring: player.season_scoring,
      market,
      value: cell.value,
      thin: cell.thin,
    }));

const edgesFromMatchup = (matchup) => {
  const tricodeOf = (teamId) => matchup.teams.find((team) => team.team_id === teamId)?.tricode;
  const scored = matchup.players
    .map((player) => ({ player, points: seasonPoints(player) }))
    .filter(({ points }) => points !== null);
  const effects = scored
    .filter(({ player }) => player.season_scoring >= 8)
    .sort((a, b) => Math.abs(b.points.value) - Math.abs(a.points.value))
    .slice(0, 3)
    .map(({ player, points }) => ({
      canonical_id: player.canonical_id,
      name: player.name,
      tricode: player.tricode,
      season_scoring: player.season_scoring,
      value: points.value,
      thin: points.thin,
    }));
  const pick = (direction) => {
    const candidate = scored
      .filter(
        ({ player, points }) =>
          points.blend &&
          !points.thin &&
          player.season_scoring >= 12 &&
          points.value * direction > 0,
      )
      .sort((a, b) => (b.points.value - a.points.value) * direction)[0];
    if (!candidate) return null;
    const { player, points } = candidate;
    const opponent = matchup.teams.find((team) => team.team_id !== player.team_id);
    const readings = Object.fromEntries(
      (opponent.defense_sheet.play_types || []).map((row) => [row.key, row.season]),
    );
    const reason = [...(player.diet_shares.play_types || [])]
      .sort((a, b) => b.season.share - a.season.share)
      .slice(0, 2)
      .filter((row) => readings[`${row.key}:PTS`])
      .sort(
        (a, b) =>
          (readings[`${b.key}:PTS`].percent_vs_league_average -
            readings[`${a.key}:PTS`].percent_vs_league_average) *
          direction,
      )[0];
    const reading = readings[`${reason.key}:PTS`];
    return {
      game_id: matchup.game.game_id,
      canonical_id: player.canonical_id,
      name: player.name,
      tricode: player.tricode,
      opponent: tricodeOf(opponent.team_id),
      season_scoring: player.season_scoring,
      value: points.value,
      reason: {
        base: 'play_types',
        slice_key: reason.key,
        share: reason.season.share,
        league_average_share: reason.season.league_average_share,
        opponent_rank: reading.rank,
        opponent_percent_vs_league: reading.percent_vs_league_average,
      },
    };
  };
  return {
    effects,
    leaders: leadersFromMatchup(matchup),
    scores: scored.map(({ player, points }) => ({
      canonical_id: player.canonical_id,
      value: points.value,
    })),
    best: pick(1),
    toughest: pick(-1),
  };
};

export const slateEdgesPayload = (date, games) => {
  const scheduled = games.some((game) => game.game_id === matchupPayload.game.game_id)
    ? edgesFromMatchup(matchupPayload)
    : null;
  return {
    slate_date: date,
    games: games.map((game) => ({
      game_id: game.game_id,
      effects: game.game_id === matchupPayload.game.game_id ? scheduled.effects : [],
      leaders: game.game_id === matchupPayload.game.game_id ? scheduled.leaders : [],
      scores: game.game_id === matchupPayload.game.game_id ? scheduled.scores : [],
    })),
    spotlight: { best: scheduled?.best ?? null, toughest: scheduled?.toughest ?? null },
  };
};

const historicalGame = {
  game_id: HISTORICAL_GAME_ID,
  away_team: {
    team_id: 1610612746,
    tricode: 'LAC',
    name: 'LA Clippers',
    targetable_player_count: 0,
  },
  home_team: {
    team_id: 1610612749,
    tricode: 'MIL',
    name: 'Milwaukee Bucks',
    targetable_player_count: 0,
  },
  scheduled_at: '2026-03-29T23:00:00Z',
  status: { state: 'final', label: 'Final' },
  classification: null,
  preseason: false,
};

const withoutPointInTimeWindow = (sheet) => {
  Object.values(sheet.defense_sheet).forEach((rows) =>
    rows.forEach((row) => {
      row.last_15 = null;
    }),
  );
  Object.values(sheet.defensive_columns).forEach((column) => {
    column.last_15 = null;
  });
  return sheet;
};

const historicalPlayTypes = (offset) => [
  defenseRow(
    'Transition:PTS',
    'Transition PTS',
    ['PTS', 'PA', 'PR', 'PRA'],
    defenseValue(17.9 + offset, 9, 1.2, 24),
    null,
  ),
  defenseRow(
    'Isolation:PTS',
    'Isolation PTS',
    ['PTS', 'PA', 'PR', 'PRA'],
    defenseValue(8.3 + offset, 3, 0.4, 17),
    null,
  ),
  defenseRow(
    'Postup:PTS',
    'Postup PTS',
    ['PTS', 'PA', 'PR', 'PRA'],
    defenseValue(12.4 + offset, 11, 1.3, 26),
    null,
  ),
];

const historicalLeague = () => {
  const scoped = JSON.parse(JSON.stringify(league));
  scoped.surface_availability = Object.fromEntries(
    Object.keys(scoped.surface_availability).map((base) => [
      base,
      {
        season: { status: 'available', unavailable_reason: null },
        last_15: { status: 'unavailable', unavailable_reason: 'no_point_in_time_snapshot' },
      },
    ]),
  );
  return withoutPointInTimeWindow(scoped);
};

const historicalScoreWindow = (value, category, available, missingInputs) => {
  if (DEFENSIVE_MARKETS.includes(category)) {
    // A withheld defensive score can still ship its component evidence, so the
    // component must not stand in for the score the contract did not complete.
    return available
      ? { components: { traditional: { value, thin: false } }, missing_inputs: [] }
      : { components: { traditional: { value: 0.91, thin: true } }, missing_inputs: missingInputs };
  }
  // A withheld offensive Blend still ships the components that were computable
  // and names the inputs the score contract did not get.
  return available
    ? {
        components: { shot_zones: { value, thin: false } },
        blend: { value, thin: false },
        missing_inputs: [],
      }
    : {
        components: { shot_zones: { value: 0.88, thin: true } },
        blend: null,
        missing_inputs: missingInputs,
      };
};

const historicalScores = (base, unavailable = []) =>
  Object.fromEntries(
    HISTORICAL_CATEGORIES.map((category, index) => [
      category,
      {
        season: historicalScoreWindow(
          base + index / 100,
          category,
          !unavailable.includes(category),
          // A category can only be missing inputs its own score contract needs.
          DEFENSIVE_MARKETS.includes(category)
            ? ['team_defense:traditional']
            : ['team_defense:play_types', 'player_diet:shot_zones'],
        ),
        last_15: historicalScoreWindow(0, category, false, HISTORICAL_LAST_15_MISSING),
      },
    ]),
  );

const historicalFocalLine = (team, minutes, stats) => {
  const away = historicalGame.away_team;
  const home = historicalGame.home_team;
  const isHome = team.team_id === home.team_id;
  return {
    game_id: HISTORICAL_GAME_ID,
    game_date: '2026-03-29',
    matchup: isHome ? `${home.tricode} vs. ${away.tricode}` : `${away.tricode} @ ${home.tricode}`,
    minutes,
    stats: Object.fromEntries(HISTORICAL_CATEGORIES.map((category) => [category, stats[category]])),
  };
};

const historicalParticipant = ({
  id,
  name,
  team,
  seasonScoring,
  minutes,
  focalStats,
  scoreBase,
  unavailable = [],
  dietShares = { play_types: [], shot_zones: [], shot_types: [], assist_locations: [] },
}) => ({
  canonical_id: id,
  name,
  team_id: team.team_id,
  tricode: team.tricode,
  player_source: 'game_logs',
  posted_markets: [],
  provenance: {},
  lines: {},
  book_lines: {},
  line_prices: {},
  stat_categories: HISTORICAL_CATEGORIES,
  focal_game_line: historicalFocalLine(team, minutes, focalStats),
  season_scoring: seasonScoring,
  last_10_minutes: [34, 33, 36, 32, 35, 34, 33, 36, 35, 34],
  diet_shares: dietShares,
  injury_badge_ref: null,
  scores: historicalScores(scoreBase, unavailable),
});

export const historicalMatchupPayload = {
  game: historicalGame,
  experience: {
    mode: 'historical',
    player_source: 'game_logs',
    sections: {
      schedule: {
        status: 'available',
        source: 'event_catalog',
        context: 'completed_season_catalog',
        unavailable_reason: null,
        // Immutable completed-season provenance, never a staleness signal.
        collected_at: '2026-03-30T04:10:00Z',
      },
      participants: {
        status: 'available',
        source: 'player_game_logs',
        context: 'completed_season',
        unavailable_reason: null,
      },
      season_defense: {
        status: 'available',
        source: 'team_matchup_publication',
        context: 'completed_season',
        unavailable_reason: null,
      },
      last_15_defense: {
        status: 'unavailable',
        source: null,
        context: null,
        unavailable_reason: 'no_point_in_time_snapshot',
      },
      injuries: {
        status: 'unavailable',
        source: null,
        context: null,
        unavailable_reason: 'no_pregame_snapshot',
      },
    },
  },
  league: historicalLeague(),
  teams: [
    withoutPointInTimeWindow(teamSheet(historicalGame.away_team, historicalPlayTypes(0))),
    withoutPointInTimeWindow(teamSheet(historicalGame.home_team, historicalPlayTypes(0.4), 1)),
  ],
  players: [
    historicalParticipant({
      id: 202695,
      name: 'Kawhi Leonard',
      team: historicalGame.away_team,
      seasonScoring: 21.4,
      minutes: 34.5,
      focalStats: { PTS: 24, REB: 5, AST: 7, FGA: 18, FG3A: 6, TOV: 2 },
      scoreBase: 0.18,
      dietShares: {
        play_types: [
          // Historical Transition population: mean .09, pstdev .10, shared
          // with Giannis's fact below. Above the sigma and volume floor:
          // chip must render.
          dietShare('Transition', 0.22, 0.09, 0.1),
          // Historical Postup population: mean .05, pstdev .15. At +0.6 sigma,
          // this chip clears the half-sigma display floor.
          dietShare('Postup', 0.14, 0.05, 0.15),
        ],
        // Historical shot_zones Restricted Area population: mean .21, pstdev
        // .06, shared with Giannis's fact below.
        shot_zones: [dietShare('Restricted Area', 0.28, 0.21, 0.06, 5.4, 'field_goal_attempts')],
        // Catch-and-shoot threes: +1.4 sigma at 4.1 a game, so its chip reads 32%,
        // not the whole shot type's 34%.
        shot_types: [
          withShotValues(
            dietShare('Catch and Shoot', 0.34, 0.24, 0.09, 4.4, 'field_goal_attempts'),
            [0.02, 0.03, 0.02, 0.3],
            [0.32, 0.21, 0.08, 4.1],
          ),
        ],
        // Historical assist_locations AtRimAssists population: mean .14,
        // pstdev .12, shared with Harden's and Giannis's facts below.
        assist_locations: [dietShare('AtRimAssists', 0.3, 0.14, 0.12, 1.2, 'assists')],
      },
    }),
    historicalParticipant({
      id: 201935,
      name: 'James Harden',
      team: historicalGame.away_team,
      seasonScoring: 19.8,
      minutes: 36.2,
      focalStats: { PTS: 19, REB: 4, AST: 11, FGA: 15, FG3A: 9, TOV: 4 },
      scoreBase: 0.26,
      dietShares: {
        play_types: [dietShare('Isolation', 0.24, 0.09, 0.125)],
        shot_zones: [dietShare('Above the Break 3', 0.31, 0.21, 0.08, 6.2, 'field_goal_attempts')],
        shot_types: [],
        assist_locations: [dietShare('AtRimAssists', 0.38, 0.14, 0.12, 1.9, 'assists')],
      },
    }),
    historicalParticipant({
      id: 1627826,
      name: 'Ivica Zubac',
      team: historicalGame.away_team,
      seasonScoring: 12.1,
      minutes: 27.8,
      focalStats: { PTS: 10, REB: 12, AST: 1, FGA: 8, FG3A: 0, TOV: 1 },
      scoreBase: 0.05,
      unavailable: ['PTS', 'TOV'],
    }),
    historicalParticipant({
      id: 203507,
      name: 'Giannis Antetokounmpo',
      team: historicalGame.home_team,
      seasonScoring: 30.2,
      minutes: 35.1,
      focalStats: { PTS: 33, REB: 14, AST: 6, FGA: 22, FG3A: 2, TOV: 3 },
      scoreBase: 0.21,
      dietShares: {
        play_types: [dietShare('Transition', 0.26, 0.09, 0.1)],
        shot_zones: [dietShare('Restricted Area', 0.41, 0.21, 0.06, 8.1, 'field_goal_attempts')],
        shot_types: [],
        assist_locations: [dietShare('AtRimAssists', 0.29, 0.14, 0.12, 1.4, 'assists')],
      },
    }),
    historicalParticipant({
      id: 203081,
      name: 'Damian Lillard',
      team: historicalGame.home_team,
      seasonScoring: 24.6,
      minutes: 33.4,
      focalStats: { PTS: 22, REB: 3, AST: 8, FGA: 17, FG3A: 11, TOV: 2 },
      scoreBase: 0.13,
    }),
  ],
  injuries: {
    status: 'unavailable',
    unavailable_reason: 'fetch_failed',
    retrieved_at: null,
    source: 'rotowire',
    source_url: 'https://www.rotowire.com/basketball/injury-report.php',
    teams: [],
  },
  freshness: {
    schedule: { status: 'fresh', retrieved_at: '2026-03-29T10:00:00Z' },
    pool: { status: 'unavailable', retrieved_at: null, providers: {} },
    // The reported production failure: no stats_tables publication marker.
    stats: { status: 'missing', retrieved_at: null },
    injuries: { status: 'unavailable', retrieved_at: null },
  },
};

// The same 2025-26 game served after a Season Cutover to 2026-27: its sections
// read the game's own season and nothing is trailing.
export const postCutoverHistoricalMatchupPayload = (() => {
  const candidate = JSON.parse(JSON.stringify(historicalMatchupPayload));
  candidate.as_of = { season: '2026-27' };
  Object.values(candidate.league.surface_availability).forEach((windows) => {
    windows.season.season = '2025-26';
  });
  candidate.experience.sections.season_defense.season = '2025-26';
  candidate.trailing = [];
  return candidate;
})();

const selectionLine = (date, matchup, minutes, values, deltas) => ({
  row_type: date === null ? 'average' : 'game',
  game_date: date,
  matchup: date === null ? null : matchup,
  minutes,
  stats: values,
  deltas,
});

const completeSelectionStats = {
  PTS: 31,
  REB: 8,
  AST: 9,
  '3PM': 4,
  FGA: 19,
  FG2A: 11,
  FG3A: 8,
  PRA: 48,
  PA: 40,
  PR: 39,
  RA: 17,
  TOV: 3,
  STL: 1,
  BLK: 1,
  STKS: 2,
};
const completeSelectionDeltas = {
  PTS: 0.083,
  REB: -0.012,
  AST: 0.031,
  '3PM': 0.011,
  FGA: 0.018,
  FG2A: 0.007,
  FG3A: 0.011,
  PRA: 0.102,
  PA: 0.114,
  PR: 0.071,
  RA: 0.019,
  TOV: 0.006,
  STL: -0.004,
  BLK: 0.003,
  STKS: -0.001,
};

export const selectionPayload = {
  player_id: 2544,
  h2h: {
    thin: false,
    rows: [
      selectionLine(
        '2025-12-25',
        'LAL vs. BOS',
        36,
        completeSelectionStats,
        completeSelectionDeltas,
      ),
      selectionLine(null, 'AVG', 36, completeSelectionStats, completeSelectionDeltas),
    ],
  },
  archetype: {
    thin: true,
    rows: [
      selectionLine(
        '2025-12-20',
        'DAL @ BOS',
        34,
        { ...completeSelectionStats, PTS: 28, FGA: 18, AST: 7, PRA: 43, PA: 35, PR: 36 },
        { ...completeSelectionDeltas, PTS: 0.041, FGA: 0.015, AST: -0.009, PRA: 0.02 },
      ),
      selectionLine(
        null,
        'AVG',
        34,
        { ...completeSelectionStats, PTS: 28, FGA: 18, AST: 7, PRA: 43, PA: 35, PR: 36 },
        { ...completeSelectionDeltas, PTS: 0.041, FGA: 0.015, AST: -0.009, PRA: 0.02 },
      ),
    ],
  },
};

// LeBron's selection logs once he posts the shooting markets above.
export const scoreCoverageSelectionPayload = (() => {
  const candidate = JSON.parse(JSON.stringify(selectionPayload));
  [...candidate.h2h.rows, ...candidate.archetype.rows].forEach((row) => {
    Object.assign(row.stats, { FGM: 11, FTA: 7, FTM: 6 });
    Object.assign(row.deltas, { FGM: 0.012, FTA: -0.021, FTM: -0.015 });
  });
  return candidate;
})();

export const everyMarketSelectionPayload = (() => {
  const candidate = JSON.parse(JSON.stringify(scoreCoverageSelectionPayload));
  [...candidate.h2h.rows, ...candidate.archetype.rows].forEach((row) => {
    delete row.stats.BLK;
    delete row.deltas.BLK;
  });
  return candidate;
})();

export const austinSelectionPayload = {
  player_id: 1630559,
  h2h: { thin: false, rows: [] },
  archetype: {
    thin: true,
    rows: [
      selectionLine(
        '2025-12-18',
        'MIA @ BOS',
        33,
        { PTS: 22, FG3A: 7, STL: 1, REB: 4 },
        { PTS: 0.022, FG3A: 0.013, STL: -0.004, REB: 0.01 },
      ),
      selectionLine(
        null,
        'AVG',
        33,
        { PTS: 22, FG3A: 7, STL: 1, REB: 4 },
        { PTS: 0.022, FG3A: 0.013, STL: -0.004, REB: 0.01 },
      ),
    ],
  },
};

const historicalSelectionStats = { PTS: 21, REB: 6, AST: 5, FGA: 17, FG3A: 5, TOV: 2 };
const historicalSelectionDeltas = {
  PTS: 0.061,
  REB: 0.014,
  AST: -0.008,
  FGA: 0.012,
  FG3A: 0.009,
  TOV: -0.003,
};

// Pregame samples use games strictly before 2026-03-29; the focal game never
// appears in either table.
export const historicalSelectionPayload = {
  player_id: 202695,
  experience: {
    mode: 'historical',
    player_source: 'game_logs',
    focal_game: {
      game_id: HISTORICAL_GAME_ID,
      game_date: '2026-03-29',
      matchup: 'LAC @ MIL',
      minutes: 34.5,
      stats: { PTS: 24, REB: 5, AST: 7, FGA: 18, FG3A: 6, TOV: 2 },
    },
    samples: { context: 'pregame', excludes_focal_game: true },
    baseline: { context: 'completed_season', hindsight: true },
  },
  h2h: {
    thin: true,
    rows: [
      selectionLine(
        '2026-01-12',
        'LAC vs. MIL',
        33,
        historicalSelectionStats,
        historicalSelectionDeltas,
      ),
      selectionLine(null, 'AVG', 33, historicalSelectionStats, historicalSelectionDeltas),
    ],
  },
  archetype: {
    thin: false,
    rows: [
      selectionLine(
        '2026-02-08',
        'LAC @ BOS',
        35,
        historicalSelectionStats,
        historicalSelectionDeltas,
      ),
      selectionLine(null, 'AVG', 35, historicalSelectionStats, historicalSelectionDeltas),
    ],
  },
};

export const operationsPayload = {
  cycles: [
    {
      cycle_id: 'cycle-e2e-1',
      season: '2025-26',
      status: 'attention',
      cutoff: '2026-04-13T00:00:00Z',
    },
  ],
  streams: [
    {
      stream_key: 'traditional_opponent',
      provider: 'pbp',
      owner: 'railway',
      enabled: true,
      available: true,
      activation_status: 'active',
      freshness_rule: 'cutoff_current',
      publication_id: 'publication-e2e-1',
      coverage_cutoff: '2026-04-13T00:00:00Z',
      fence: 3,
      freshness_status: 'stale',
      age_seconds: 7200,
    },
    {
      stream_key: 'synergy:l15',
      provider: 'nba',
      owner: 'residential_collector',
      enabled: false,
      available: false,
      activation_status: 'unavailable',
      freshness_rule: 'unavailable',
      publication_id: null,
      coverage_cutoff: null,
      fence: null,
      freshness_status: 'unavailable',
      age_seconds: null,
    },
    {
      stream_key: 'play_types',
      provider: 'nba',
      owner: 'residential_collector',
      enabled: false,
      available: true,
      activation_status: 'inactive',
      freshness_rule: 'cutoff_current',
      publication_id: null,
      coverage_cutoff: null,
      fence: null,
      freshness_status: 'missing',
      age_seconds: null,
    },
  ],
  collectors: [
    {
      identity_id: 'collector-e2e-1',
      environment: 'production',
      revoked: false,
      last_seen_at: '2026-04-13T00:05:00Z',
      release_version: 'collector-1.2.3',
      release_checksum: 'a'.repeat(64),
    },
    {
      identity_id: 'collector-e2e-2',
      environment: 'production',
      revoked: false,
      last_seen_at: '2026-04-13T00:04:00Z',
      release_version: 'collector-1.1.0',
      release_checksum: 'b'.repeat(64),
    },
  ],
  alerts: [
    {
      alert_id: 'alert-e2e-1',
      severity: 'critical',
      code: 'cycle_attention',
      status: 'open',
    },
  ],
  reconciliation: [
    {
      item_id: 'reconciliation-e2e-1',
      season: '2025-26',
      kind: 'identity',
      reason: 'identity_unresolved',
      status: 'open',
    },
  ],
  validation: [
    {
      summary_id: 'validation-e2e-1',
      cycle_id: 'cycle-e2e-1',
      status: 'attention',
    },
  ],
  usage: [
    {
      collector_id: 'collector-e2e-1',
      poll_count: 85,
      envelope_count: 7,
      byte_count: 4096,
      concurrency_count: 1,
      limits: {
        poll_count: 100,
        envelope_count: 1000,
        byte_count: 52428800,
        concurrency_count: 1,
      },
      window_started_at: '2026-04-13T00:00:00Z',
      window_resets_at: '2026-04-14T00:00:00Z',
      retry_after_seconds: 3600,
      concurrency_retry_after_seconds: 30,
    },
  ],
  projections: {
    providers: [
      {
        provider: 'dabble',
        last_poll_at: '2026-04-13T00:00:00Z',
        last_changed_snapshot_at: '2026-04-13T00:00:00Z',
        freshness_seconds: 30,
        failure: { last_at: null, reason: null, consecutive: 0 },
        backoff: { active: false, until: null },
        active_count: 18,
        unresolved_count: 0,
      },
    ],
    active_count: 18,
    unresolved_count: 0,
    lease: { active: false, fence: 4, expires_at: null },
  },
  jobs: [
    {
      job_id: 'job-e2e-catalog-bootstrap',
      action: 'catalog.bootstrap',
      resource: '2025-26:athlete',
      status: 'succeeded',
      created_at: '2026-04-13T00:05:00Z',
      completed_at: '2026-04-13T00:06:00Z',
      error_code: null,
    },
    {
      job_id: 'job-e2e-1',
      action: 'composition.retry',
      resource: 'composition-e2e-1',
      status: 'failed',
      created_at: '2026-04-13T00:00:00Z',
      completed_at: '2026-04-13T00:02:00Z',
      error_code: 'provider_unavailable',
    },
    {
      job_id: 'job-e2e-collector-create',
      action: 'collector.create',
      resource: 'collector-e2e-2',
      status: 'succeeded',
      created_at: '2026-04-13T00:01:00Z',
      completed_at: '2026-04-13T00:01:30Z',
      error_code: null,
    },
  ],
};

const hasExactKeys = (body, required, optional = []) => {
  const keys = Object.keys(body).sort();
  const allowed = [...required, ...optional];
  return (
    required.every((key) => Object.hasOwn(body, key)) && keys.every((key) => allowed.includes(key))
  );
};
const validReason = (value) => typeof value === 'string' && value.trim().length >= 3;
const validId = (value) => typeof value === 'string' && /^[A-Za-z0-9._:/-]{1,160}$/.test(value);
const validSeason = (value) => typeof value === 'string' && /^\d{4}-\d{2}$/.test(value);
const validTimestamp = (value) =>
  typeof value === 'string' && value.includes('T') && !Number.isNaN(Date.parse(value));

const mutationContract = [
  {
    match: /^\/api\/admin\/collection\/streams\/([^/]+)\/rollback$/,
    action: 'publication.rollback',
    valid: (body) =>
      hasExactKeys(body, ['reason'], ['expected_fence']) &&
      validReason(body.reason) &&
      (body.expected_fence === undefined ||
        (Number.isSafeInteger(body.expected_fence) && body.expected_fence >= 0)),
    response: (jobId, [, streamKey]) => ({
      job_id: jobId,
      publication_id: 'publication-e2e-rollback',
      stream_key: decodeURIComponent(streamKey),
      status: 'rollback',
    }),
  },
  {
    match: /^\/api\/admin\/collection\/streams\/([^/]+)\/activate$/,
    action: 'stream.activate',
    valid: (body) => hasExactKeys(body, ['reason']) && validReason(body.reason),
    response: (jobId, [, streamKey]) => ({
      job_id: jobId,
      stream_key: decodeURIComponent(streamKey),
      enabled: true,
    }),
  },
  {
    match: /^\/api\/admin\/collection\/compositions\/([^/]+)\/retry$/,
    action: 'composition.retry',
    valid: (body) => hasExactKeys(body, ['reason']) && validReason(body.reason),
    response: (jobId, [, compositionId]) => ({
      job_id: jobId,
      composition_job_id: decodeURIComponent(compositionId),
      status: 'queued',
      attempts: 2,
    }),
  },
  {
    match: /^\/api\/admin\/collection\/cycles\/start$/,
    action: 'cycle.start',
    valid: (body) =>
      hasExactKeys(body, ['manifest_id', 'reason']) &&
      validId(body.manifest_id) &&
      validReason(body.reason),
    response: (jobId) => ({ job_id: jobId, cycle_id: 'cycle-e2e-2', status: 'collecting' }),
  },
  {
    match: /^\/api\/admin\/collection\/repair$/,
    action: 'scoped_repair.start',
    valid: (body) =>
      hasExactKeys(body, ['stream_key', 'season', 'cutoff', 'reason']) &&
      validId(body.stream_key) &&
      validSeason(body.season) &&
      validTimestamp(body.cutoff) &&
      validReason(body.reason),
    response: (jobId) => ({
      job_id: jobId,
      composition_job_id: 'composition-e2e-repair',
      status: 'queued',
    }),
  },
  {
    match: /^\/api\/admin\/collection\/cycles\/([^/]+)\/finish$/,
    action: 'cycle.finish',
    valid: (body) =>
      hasExactKeys(body, ['status', 'reason']) &&
      ['complete', 'no_game', 'failed'].includes(body.status) &&
      validReason(body.reason),
    response: (jobId, [, cycleId]) => ({
      job_id: jobId,
      cycle_id: decodeURIComponent(cycleId),
      status: 'complete',
    }),
  },
  {
    match: /^\/api\/admin\/collection\/collectors\/([^/]+)\/revoke$/,
    action: 'collector.revoke',
    valid: (body) => hasExactKeys(body, ['reason']) && validReason(body.reason),
    response: (jobId, [, identityId]) => ({
      job_id: jobId,
      identity_id: decodeURIComponent(identityId),
      status: 'revoked',
    }),
  },
  {
    match: /^\/api\/admin\/collection\/collectors\/([^/]+)\/rotate$/,
    action: 'collector.rotate',
    valid: (body) =>
      hasExactKeys(body, ['reason'], ['overlap_seconds']) &&
      validReason(body.reason) &&
      (body.overlap_seconds === undefined ||
        (Number.isSafeInteger(body.overlap_seconds) && body.overlap_seconds >= 0)),
    response: (jobId, [, identityId]) => ({
      job_id: jobId,
      identity_id: decodeURIComponent(identityId),
      status: 'rotated',
    }),
  },
  {
    match: /^\/api\/admin\/collection\/reconciliation\/([^/]+)\/resolve$/,
    action: 'reconciliation.resolve',
    valid: (body) => hasExactKeys(body, ['reason']) && validReason(body.reason),
    response: (jobId, [, itemId]) => ({
      job_id: jobId,
      item_id: decodeURIComponent(itemId),
      status: 'resolved',
    }),
  },
];

// Two players whose seasons cannot be confused for one another: ranges taken
// from the wrong player's season are only detectable if the seasons differ.
export const curryGameLogs = gameLogs.map((log, index) => ({
  ...log,
  MATCHUP: log.MATCHUP.replace('LAL', 'GSW'),
  PTS: index === 0 ? 42 : 18,
}));

/*
 * Every player either Matchup publishes, which is this contract's whole
 * league. A Target's backtest reads league-wide rather than from the day's
 * opposing pool, so it needs a league to read.
 */
const leaguePlayers = [...matchupPayload.players, ...historicalMatchupPayload.players].filter(
  (player, index, all) =>
    all.findIndex((other) => other.canonical_id === player.canonical_id) === index,
);

/*
 * NBA.com's listed position, as the Target Position groups. Kawhi Leonard has
 * none, so a Position Qualifier leaves him out and the Backtest counts him.
 */
const PLAYER_POSITIONS = {
  2544: 'Wing',
  1630559: 'Guard',
  1628369: 'Wing',
  202695: null,
  201935: 'Guard',
  1627826: 'Big',
  203507: 'Big',
  203081: 'Guard',
};
const playerPosition = (player) => PLAYER_POSITIONS[player.canonical_id] ?? null;

/*
 * Each of them has a season in the game-log route too, because a backtest row
 * and the Log Workspace that row hands off to have to be reading the same
 * games. It is the shared season rewritten as that player's: their team, and
 * their own scoring, so two rows of one backtest table can never be confused.
 *
 * The shared season is LeBron's, and every other player's is shifted from it
 * by the whole points their season scoring differs by. Keep his own scoring
 * rounding to this number: the Log Workspace journeys read his logs unshifted
 * and assert the points cell they arrive with.
 */
const SHARED_SEASON_SCORING = 25;

const leagueSeason = (player) =>
  gameLogs.map((log) => ({
    ...log,
    MATCHUP: log.MATCHUP.replace('LAL', player.tricode),
    PTS: log.PTS + Math.round(player.season_scoring) - SHARED_SEASON_SCORING,
  }));

const seasonsByPlayer = {
  'Stephen Curry': curryGameLogs,
  ...Object.fromEntries(leaguePlayers.map((player) => [player.name, leagueSeason(player)])),
};

// The game-log route names each player by NBA person id, for their headshot.
const playerIdsByName = {
  'Stephen Curry': 201939,
  ...Object.fromEntries(leaguePlayers.map((player) => [player.name, player.canonical_id])),
};

/*
 * Bet-slip links (crf04/statsplus#613) by game and player, expiring at tip.
 * LeBron's live game names 27.5 points at Novig and Kalshi, which only
 * exchangeLinesMatchupPayload prices, and a 26.5 Kalshi line no source posts.
 * Curry's next game names Novig's 4.5 threes.
 */
const slip = (
  market,
  source,
  line,
  host = source === 'kalshi' ? 'kalshi.com' : 'novig.onelink.me',
) => ({
  market,
  source,
  line,
  over: `https://${host}/e2e/${market}-${line}?side=over`,
  under: `https://${host}/e2e/${market}-${line}?side=under`,
});
const betLinks = {
  '0022500584': {
    expires_at: '2026-01-16T00:30:00Z',
    players: {
      2544: [slip('PTS', 'kalshi', 26.5), slip('PTS', 'kalshi', 27.5), slip('PTS', 'novig', 27.5)],
    },
  },
  [HISTORICAL_GAME_ID]: { expires_at: null, players: {} },
  '0022600012': {
    expires_at: '2026-10-22T02:00:00Z',
    players: { 201939: [slip('3PM', 'novig', 4.5)] },
  },
};

const curryBook = (book, line, over, under) => ({
  book,
  line,
  over,
  under,
  updated_at: '2026-10-21T15:00:00Z',
  best_over: false,
  best_under: false,
});

/*
 * His next game's posted lines (crf04/statsplus#238); null for everyone else.
 * Its sources disagree (crf04/statsplus#274): most post 26.5 points and 4.5
 * threes, the line `lines` names, while BetRivers posts 27.5 points and two
 * books post 3.5 threes, which one of his two logged games clears. Hard Rock
 * is a book the app has no name for.
 */
const postedLinesByName = {
  'Stephen Curry': {
    game_id: '0022600012',
    game_date: '2026-10-21',
    matchup: 'GSW vs LAL',
    lines: {
      PTS: { value: 26.5, provider: 'dabble' },
      '3PM': { value: 4.5, provider: 'novig' },
    },
    provider_lines: {
      dabble: { PTS: 26.5 },
      novig: { '3PM': 4.5 },
      underdog: { PTS: 26.5, '3PM': 4.5 },
    },
    line_prices: {
      dabble: { PTS: { over: -122, under: -122 } },
      novig: { '3PM': { over: -105, under: -115 } },
      underdog: { PTS: { over: -112, under: -112 } },
    },
    book_lines: {
      PTS: {
        as_of: '2026-10-21T15:00:00Z',
        closing: false,
        books: [
          curryBook('draftkings', 26.5, -110, -115),
          curryBook('fanduel', 26.5, -114, -106),
          curryBook('betrivers', 27.5, 102, -128),
        ],
      },
      '3PM': {
        as_of: '2026-10-21T15:00:00Z',
        closing: false,
        books: [
          curryBook('draftkings', 3.5, -165, 130),
          curryBook('fanduel', 4.5, 110, -140),
          curryBook('hardrockbet', 3.5, -160, null),
        ],
      },
    },
  },
};

// The real endpoint narrows the season by the self filters it is sent. The
// contract has to narrow too, or a test cannot tell a filtered result set from
// the unfiltered season the Self Filters ranges are supposed to come from.
const applySelfFilters = (logs, url) =>
  [...url.searchParams].reduce((remaining, [key, value]) => {
    const stat = key.match(/^self_filters\[(.+)\]$/)?.[1];
    if (!stat) return remaining;
    const [min, max] = value.split(',').map(Number);
    // A game without the stat fails any range, as the real endpoint does.
    return remaining.filter((log) => log[stat] != null && log[stat] >= min && log[stat] <= max);
  }, logs);

// The real endpoint reads date_filter and date_to as an inclusive calendar range
// (YYYY-MM-DD strings order as dates), so a Filter Set's end date has to cut
// the games here too or a journey cannot tell a range from a start date.
const applyDateRange = (logs, url) => {
  const from = url.searchParams.get('date_filter');
  const to = url.searchParams.get('date_to');
  return logs.filter((log) => (!from || log.GAME_DATE >= from) && (!to || log.GAME_DATE <= to));
};

// The real endpoint restricts the read to games against one specific opponent
// when it is sent a tricode. The contract has to restrict too, or a journey
// cannot tell a Filter Set fixed to one opponent from the whole season.
const applyOpponentTricode = (logs, url) => {
  const tricode = url.searchParams.get('opponent_tricode');
  if (!tricode) return logs;
  return logs.filter((log) => log.MATCHUP.endsWith(` ${tricode}`));
};

/**
 * The Traditional Opposing Team Profile, per-48 and ranked ascending so that
 * rank 1 means the fewest allowed.
 *
 * The rebound split is canonical: the offensive and defensive values sum to the
 * total the profile already published, so the three rows can never contradict
 * each other on screen. The two splits sit on opposite sides of the league
 * average, which keeps the comparison column honest in both directions.
 */
const traditionalTeamStats = {
  OPP_PTS: 112,
  OPP_PTS_RANK: 18,
  DRTG: 114.2,
  DRTG_RANK: 17,
  DRTG_vs_avg_pct: 0.6,
  OPP_OREB: 10.62,
  OPP_OREB_RANK: 7,
  OPP_OREB_vs_avg_pct: -4.75,
  OPP_DREB: 33.48,
  OPP_DREB_RANK: 24,
  OPP_DREB_vs_avg_pct: 3.86,
  OPP_REB: 44.1,
  OPP_REB_RANK: 19,
  OPP_REB_vs_avg_pct: 1.72,
};

// A Target is unique within an account by opponent plus its Qualifier set, so
// the canonical form ignores the order the Qualifiers were typed in.
const canonicalQualifiers = (qualifiers) =>
  qualifiers
    .map((q) =>
      q.base === 'position'
        ? `position:${[...q.groups].sort().join('+')}`
        : q.base === 'season_average'
          ? `season_average:${q.stat}:${q.comparator}:${Number(q.threshold).toFixed(2)}`
          : `${q.base}:${q.slice_key}:${q.comparator}:${q.threshold}`,
    )
    .sort()
    .join('|');

/*
 * The backend derives and stores the Target title; the frontend only ever
 * displays it. So this stands in for the backend's derivation and deliberately
 * keeps its own copy of the slice wording and the share format: if the page's
 * title preview ever drifts from the backend's, a journey has to be able to
 * see it. See crf04/statsplus
 * docs/adr/0001-targets-store-player-criteria-not-team-readings.md.
 */
const BACKEND_BASE_SLICE_LABELS = {
  shot_zones: {
    'Restricted Area': 'Restricted area',
    'In The Paint (Non-RA)': 'Paint (non-RA)',
    'Mid-Range': 'Mid-range',
    'Corner 3': 'Corner 3',
    'Above the Break 3': 'Above-break 3',
  },
  play_types: {
    // Deliberately not the page's wording for this slice. The title is the
    // backend's to derive, so a surface that showed its own preview where it
    // promised the stored title would read 'Transition' here and be wrong.
    Transition: 'Transition offense',
    Isolation: 'Isolation',
    PRBallHandler: 'P&R ball handler',
    PRRollMan: 'P&R roll man',
    Spotup: 'Spot up',
    Cut: 'Cut',
    Handoff: 'Handoff',
    OffScreen: 'Off screen',
    Postup: 'Post up',
    OffRebound: 'Putback',
  },
  shot_types: {
    'Catch and Shoot': 'Catch & shoot',
    Pullups: 'Pull-up',
    'Less Than 10 ft': 'Inside 10 ft',
  },
  assist_locations: {
    Arc3Assists: 'Arc 3 assists',
    Corner3Assists: 'Corner 3 assists',
    AtRimAssists: 'At-rim assists',
    ShortMidRangeAssists: 'Short mid assists',
    LongMidRangeAssists: 'Long mid assists',
  },
};

const BACKEND_SLICE_LABELS = Object.assign({}, ...Object.values(BACKEND_BASE_SLICE_LABELS));

// A slice is a slice of one base: 'Transition' is a play type and nothing
// else, and an inherited key like `toString` is a slice of nothing.
const knownSlice = (base, sliceKey) =>
  Object.hasOwn(BACKEND_BASE_SLICE_LABELS, base) &&
  Object.hasOwn(BACKEND_BASE_SLICE_LABELS[base], sliceKey);

const backendShare = (share) => {
  const percent = (share * 100).toFixed(1);
  return `${percent.endsWith('.0') ? percent.slice(0, -2) : percent}%`;
};

const POSITION_ORDER = ['Guard', 'Wing', 'Big'];
const backendQualifierClause = (qualifier) => {
  if (qualifier.base === 'position')
    return POSITION_ORDER.filter((group) => qualifier.groups.includes(group)).join('/');
  const comparator = qualifier.comparator === 'at_or_below' ? '≤' : '≥';
  if (qualifier.base === 'season_average')
    return `${qualifier.stat} avg ${comparator} ${qualifier.threshold}`;
  return `${BACKEND_SLICE_LABELS[qualifier.slice_key] || qualifier.slice_key} ${comparator} ${backendShare(
    qualifier.threshold,
  )}`;
};

// The Position leads, then the Qualifiers as they were entered.
const backendTargetTitle = ({ opponent, qualifiers }) =>
  `${opponent} vs ${[
    ...qualifiers.filter(({ base }) => base === 'position'),
    ...qualifiers.filter(({ base }) => base !== 'position'),
  ]
    .map(backendQualifierClause)
    .join(', ')}`;

const TARGET_LIMIT = 50;

/*
 * Resolution composes the Slate for a date with the Matchup for each game a
 * Target's opponent plays, so this contract resolves the account's Targets
 * against its own two Matchups rather than replaying a canned answer. A
 * journey then sees the shares, thin flags and Defense Sheet readings the
 * Matchup page shows for the same game, which is the agreement the backend
 * composes for. The scheduled game resolves against the stored Player Pool
 * and the completed one against canonical game-log participants.
 */
const HISTORICAL_SLATE_DATE = '2026-03-29';
const DEFAULT_SLATE_DATE = '2026-01-15';

// The Slate Date the backend assumes when a request names none: today in US Eastern.
const todaySlateDate = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

// Seasons whose game logs can be read. The default one is what the real endpoint reads when
// season_filter is omitted; the other is a single-game season so a switch is visible in results.
// /seasons from a backend serving 2026-27 before its cutover (crf04/statsplus#330),
// beside the published 2025-26 and, when `retained`, 2024-25.
export const unpublishedSeasons = ({ retained = false } = {}) => {
  const choice = (season, mode) => ({
    season,
    mode,
    families: { game_logs: { served_season: season, state: 'serving' } },
  });
  return {
    seasons: ['2025-26', ...(retained ? ['2024-25'] : [])],
    default_season: '2025-26',
    choices: [
      { ...choice('2026-27', 'unpublished'), team_games: { min: 2, max: 4 } },
      choice('2025-26', 'published'),
      ...(retained ? [choice('2024-25', 'retained')] : []),
    ],
  };
};

export const SEASONS = { seasons: ['2026-27', '2025-26'], default_season: '2025-26' };
// 2026-27 holds one game per player: that player's latest row, 13 points higher (LeBron: 44).
const applySeason = (logs, url) =>
  url.searchParams.get('season_filter') === '2026-27'
    ? [{ ...logs[0], GAME_DATE: '2026-10-20', PTS: logs[0].PTS + 13 }]
    : logs;

const RESOLVABLE_SLATES = {
  [DEFAULT_SLATE_DATE]: {
    matchup: matchupPayload,
    availability: {
      status: 'available',
      source: 'player_pool',
      context: 'current',
      unavailable_reason: null,
    },
  },
  [HISTORICAL_SLATE_DATE]: {
    matchup: historicalMatchupPayload,
    availability: {
      status: 'available',
      source: 'game_logs',
      context: 'completed_season',
      unavailable_reason: null,
    },
  },
};

const IDLE_AVAILABILITY = {
  status: 'unavailable',
  source: null,
  context: null,
  unavailable_reason: 'opponent_idle',
};

// A row key is the slice on its own when the slice and the statistic share a
// name, and `slice:stat` otherwise.
const namesSlice = (rowKey, sliceKey) => rowKey === sliceKey || rowKey.startsWith(`${sliceKey}:`);

const resolvedContext = (qualifier, sheet, sheetLeague) => {
  // A Position or Average Qualifier reads no Defense Sheet row.
  if (!isDietQualifier(qualifier))
    return {
      base: qualifier.base,
      slice_key: null,
      label: null,
      availability: null,
      metrics: [],
    };
  const leagueRows = Object.fromEntries(
    (sheetLeague.defense_sheet[qualifier.base] || []).map((row) => [row.key, row]),
  );
  return {
    base: qualifier.base,
    slice_key: qualifier.slice_key,
    label: BACKEND_SLICE_LABELS[qualifier.slice_key] || qualifier.slice_key,
    // The window availability is the Matchup's own, so a Base that publishes
    // no Last 15 carries no Last 15 value here either.
    availability: sheetLeague.surface_availability[qualifier.base],
    metrics: (sheet[qualifier.base] || [])
      .filter((row) => namesSlice(row.key, qualifier.slice_key))
      .map((row) => ({
        key: row.key,
        label: row.label,
        markets: row.markets,
        opponent: { season: row.season, last_15: row.last_15 },
        league: {
          season: leagueRows[row.key]?.season || null,
          last_15: leagueRows[row.key]?.last_15 || null,
        },
      })),
  };
};

const isDietQualifier = (qualifier) =>
  qualifier.base !== 'position' && qualifier.base !== 'season_average';

/*
 * The season-eligibility rule for an Average Qualifier: a player below the
 * Diet thin rule's games floor (THIN_MIN_GAMES) is thin. The fits flag him and
 * the Backtest leaves him out. The rule applies only to a Target with an
 * Average Qualifier. Every player has played 20 games, as his Diet facts say,
 * except Damian Lillard, who has played 3.
 */
const SEASON_GAMES_PLAYED = { 'Damian Lillard': 3 };
const seasonGamesPlayed = (player) => SEASON_GAMES_PLAYED[player.name] ?? 20;

/*
 * Every Target stat column an Average Qualifier can name, with its own
 * evaluator over a season's game logs (this fixture's copy of the catalogue).
 * Counting stats average per game, /36 stats per 36 minutes played, and the
 * shooting rates are percentages of the season's totals (PTS/FGA is points
 * per attempt).
 */
const COUNTING_STATS = {
  PTS: (log) => log.PTS,
  REB: (log) => log.REB,
  AST: (log) => log.AST,
  '3PM': (log) => log.FG3M,
  FG2A: (log) => log.FGA - log.FG3A,
  FG2M: (log) => log.FGM - log.FG3M,
  '3PA': (log) => log.FG3A,
  FGM: (log) => log.FGM,
  FGA: (log) => log.FGA,
  FTM: (log) => log.FTM,
  FTA: (log) => log.FTA,
  STL: (log) => log.STL,
  BLK: (log) => log.BLK,
  TOV: (log) => log.TOV,
  OREB: (log) => log.OREB,
  DREB: (log) => log.DREB,
  PF: (log) => log.PF,
  MIN: (log) => log.MIN,
  PA: (log) => log.PTS + log.AST,
  PR: (log) => log.PTS + log.REB,
  RA: (log) => log.REB + log.AST,
  PRA: (log) => log.PTS + log.REB + log.AST,
  SB: (log) => log.STL + log.BLK,
};
const seasonTotal = (season, column) =>
  season.reduce((total, log) => total + COUNTING_STATS[column](log), 0);
const ratioOrNull = (numerator, denominator) =>
  Number.isFinite(numerator / denominator) ? numerator / denominator : null;
const RATE_STATS = {
  'FG%': (season) => ratioOrNull(seasonTotal(season, 'FGM') * 100, seasonTotal(season, 'FGA')),
  '3P%': (season) => ratioOrNull(seasonTotal(season, '3PM') * 100, seasonTotal(season, '3PA')),
  'TS%': (season) =>
    ratioOrNull(
      seasonTotal(season, 'PTS') * 100,
      2 * (seasonTotal(season, 'FGA') + 0.44 * seasonTotal(season, 'FTA')),
    ),
  'PTS/FGA': (season) => ratioOrNull(seasonTotal(season, 'PTS'), seasonTotal(season, 'FGA')),
};
// Qualifier-only play-by-play stats (crf04/statsplus#563). The fixture holds no
// play-by-play game, so no player has a value and none fits their Qualifier.
const PLAY_BY_PLAY_STATS = new Set([
  'xEFG%',
  'UAST_FG%',
  'AND1%',
  '2PT_DIST',
  '3PT_DIST',
  'SFD',
  '2PT_SFD',
  '3PT_SFD',
  'AST_PTS',
  'PUTBACK_PTS',
  '2ND_CH_PTS',
  'PEN_PTS',
  'SELF_OREB',
  'LIVE_TOV',
  'DEAD_TOV',
  'BP_TOV',
  'LB_TOV',
  'BP_STL',
  'LB_STL',
  'REC_BLK',
]);
const targetStatAverage = (season, column) => {
  if (season.length === 0 || PLAY_BY_PLAY_STATS.has(column)) return null;
  if (RATE_STATS[column]) return RATE_STATS[column](season);
  if (column.endsWith('/36'))
    return ratioOrNull(seasonTotal(season, column.slice(0, -3)) * 36, seasonTotal(season, 'MIN'));
  return seasonTotal(season, column) / season.length;
};

// The Matchup Score's own thin floors: every fact in the Base needs the games,
// and the Base's volume per game has to clear its floor.
const THIN_MIN_GAMES = 5;
const THIN_MIN_VOLUME_PER_GAME = {
  play_types: 1,
  shot_zones: 1,
  shot_types: 4,
  assist_locations: 1,
};

const thinBase = (base, facts) =>
  facts.some((fact) => fact.season.games_played < THIN_MIN_GAMES) ||
  facts.reduce((total, fact) => total + fact.season.volume / fact.season.games_played, 0) <
    THIN_MIN_VOLUME_PER_GAME[base];

const ruleShare = (qualifier) => ({
  base: qualifier.base,
  slice_key: null,
  share: null,
  league_average_share: null,
});

const resolvedFit = (qualifiers, player) => {
  const shares = [];
  let thin = false;
  for (const qualifier of qualifiers) {
    if (qualifier.base === 'position') {
      // A player with no listed Position never fits a Position Qualifier.
      if (!qualifier.groups.includes(playerPosition(player))) return null;
      shares.push(ruleShare(qualifier));
      continue;
    }
    if (qualifier.base === 'season_average') {
      const average = targetStatAverage(seasonsByPlayer[player.name] || [], qualifier.stat);
      if (!Number.isFinite(average)) return null;
      const meets =
        qualifier.comparator === 'at_or_below'
          ? average <= qualifier.threshold
          : average >= qualifier.threshold;
      if (!meets) return null;
      thin = thin || seasonGamesPlayed(player) < THIN_MIN_GAMES;
      shares.push(ruleShare(qualifier));
      continue;
    }
    const facts = player.diet_shares[qualifier.base] || [];
    const fact = facts.find((item) => item.key === qualifier.slice_key);
    // No stored share for the slice is not a share of zero, so the player is
    // unjudged rather than judged to fit.
    if (!fact) return null;
    const meets =
      qualifier.comparator === 'at_or_below'
        ? fact.season.share <= qualifier.threshold
        : fact.season.share >= qualifier.threshold;
    if (!meets) return null;
    shares.push({
      base: qualifier.base,
      slice_key: qualifier.slice_key,
      share: fact.season.share,
      league_average_share: fact.season.league_average_share,
    });
    thin = thin || thinBase(qualifier.base, facts);
  }
  return {
    canonical_id: player.canonical_id,
    name: player.name,
    team_id: player.team_id,
    tricode: player.tricode,
    posted_markets: player.posted_markets,
    injury_badge_ref: player.injury_badge_ref,
    position: playerPosition(player),
    season_scoring: player.season_scoring,
    season_averages: Object.fromEntries(
      statCatalogue.map((column) => [
        column,
        targetStatAverage(seasonsByPlayer[player.name] || [], column),
      ]),
    ),
    thin,
    shares,
  };
};

// The saved columns, else the backend's default union: a Diet slice names its
// markets, an Average its own stat where readable per game, a Position none.
const AVERAGE_DISPLAYABLE_STATS = new Set([
  'PTS',
  'REB',
  'AST',
  '3PM',
  '3PA',
  'FG2A',
  'FG2M',
  'FGA',
  'FGM',
  'FTA',
  'FTM',
  'STL',
  'BLK',
  'TOV',
  'PA',
  'PR',
  'RA',
  'PRA',
]);
const qualifierStatColumns = (qualifier) => {
  if (qualifier.base === 'position') return [];
  if (qualifier.base === 'season_average')
    return AVERAGE_DISPLAYABLE_STATS.has(qualifier.stat.replace(/\/36$/, ''))
      ? [qualifier.stat]
      : [];
  return sliceMarkets(qualifier);
};
const resolvedStatColumns = (target) => {
  if (target.stat_preferences?.columns) return target.stat_preferences.columns;
  const columns = [...new Set(target.qualifiers.flatMap(qualifierStatColumns))];
  return columns.length > 0 ? columns : ['PTS', 'PTS/36'];
};

const teamReference = (side) => ({
  team_id: side.team_id,
  tricode: side.tricode,
  name: side.name,
});

// Opponent season logs are shared by roster, Conditions and games-considered.
// An omitted defender line means he sat out that team game: zero minutes.
const CONDITION_ROSTERS = {
  ATL: [{ player_id: 203991, name: 'Clint Capela', games_played: 3, average_minutes: 28 }],
  BOS: [{ player_id: 204001, name: 'Kristaps Porzingis', games_played: 2, average_minutes: 30 }],
};
const CONDITION_GAMES = {
  ATL: ['LAL', 'BOS', 'LAC', 'MIL'].map((against, index) => ({
    date: '2025-01-10',
    against,
    minutes: index === 1 ? {} : { 203991: 28 },
  })),
  BOS: [{ date: DEFAULT_SLATE_DATE, against: 'LAL', minutes: {} }],
};
const conditionCounts = (target, game) => {
  const condition = target.conditions;
  if (!condition) return true;
  if ((condition.from && game.date < condition.from) || (condition.to && game.date > condition.to))
    return false;
  if (!condition.defender) return true;
  const minutes = game.minutes[condition.defender.player_id] || 0;
  return condition.defender.comparator === 'under'
    ? minutes < condition.defender.minutes
    : minutes >= condition.defender.minutes;
};
const opponentGames = (opponent) =>
  CONDITION_GAMES[opponent] || [
    ...new Map(
      leaguePlayers.flatMap((player) =>
        (seasonsByPlayer[player.name] || [])
          .filter((log) => log.MATCHUP.endsWith(` ${opponent}`))
          .map((log) => [
            `${player.tricode}-${log.GAME_DATE}`,
            { date: log.GAME_DATE, against: player.tricode, minutes: {} },
          ]),
      ),
    ).values(),
  ];
const countsSeasonLog = (target, log, player) => {
  const game = opponentGames(target.opponent).find(
    (item) => item.date === log.GAME_DATE && item.against === player.tricode,
  );
  if (!conditionCounts(target, game || { date: log.GAME_DATE, minutes: {} })) return false;
  const threshold = target.conditions?.player_minutes;
  return (
    threshold === null ||
    threshold === undefined ||
    (typeof log.MIN === 'number' && Number.isFinite(log.MIN) && log.MIN > threshold)
  );
};
const validSlateDate = (value) =>
  typeof value === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 10) === value;
// A Defender is validated against the Backtest's season, which is always one
// with games here: the other is refused before validation.
const validFixtureConditions = (conditions, opponent) => {
  if (conditions === undefined || conditions === null) return true;
  if (typeof conditions !== 'object' || Array.isArray(conditions)) return false;
  const { from, to, defender, player_minutes: playerMinutes } = conditions;
  if (
    (from !== null && !validSlateDate(from)) ||
    (to !== null && !validSlateDate(to)) ||
    (from && to && from > to)
  )
    return false;
  const validDefender =
    defender === null ||
    (defender &&
      (CONDITION_ROSTERS[opponent] || []).some(
        (player) => player.player_id === defender.player_id,
      ) &&
      ['under', 'at_least'].includes(defender.comparator) &&
      typeof defender.minutes === 'number' &&
      Number.isFinite(defender.minutes) &&
      defender.minutes >= 0 &&
      defender.minutes <= 48);
  const validPlayerMinutes =
    playerMinutes === null ||
    playerMinutes === undefined ||
    (Number.isInteger(playerMinutes) && playerMinutes >= 0 && playerMinutes <= 48);
  return validDefender && validPlayerMinutes;
};
const canonicalFixtureConditions = (conditions) =>
  conditions === undefined || conditions === null
    ? null
    : { ...conditions, player_minutes: conditions.player_minutes ?? null };

const gradedStat = (target) => target.stat_preferences?.graded_by ?? resolvedStatColumns(target)[0];

// A fit's posted lines and per-pick prices in the graded stat, and that stat
// in his last five games, newest first: the Matchup row's own, passed through
// (crf04/statsplus#423).
const onlyStat = (byProvider, stat, keep = () => true) =>
  Object.fromEntries(
    Object.entries(byProvider ?? {})
      .filter(([provider, markets]) => markets[stat] !== undefined && keep(provider))
      .map(([provider, markets]) => [provider, { [stat]: markets[stat] }]),
  );

// 3PA is posted under the FG3A market (backend `target_stat_market`).
const targetStatMarket = (stat) => (stat === '3PA' ? 'FG3A' : stat);
const fitLineFields = (player, stat) => {
  const market = targetStatMarket(stat);
  const lines = onlyStat(player.lines, market);
  return {
    lines,
    line_prices: onlyStat(player.line_prices, market, (provider) => provider in lines),
    last_five_games: (player.last_five_games ?? [])
      .map((game) => ({
        game_id: game.game_id,
        game_date: game.game_date,
        value: game.stats[market] ?? null,
      }))
      .reverse(),
  };
};

const resolveTargets = (date, targets) => {
  const slate = RESOLVABLE_SLATES[date];
  const live = [];
  const idle = [];
  targets.forEach((target) => {
    const game = slate?.matchup.game;
    const sides =
      game?.away_team.tricode === target.opponent
        ? [game.away_team, game.home_team]
        : game?.home_team.tricode === target.opponent
          ? [game.home_team, game.away_team]
          : null;
    if (!sides) {
      idle.push({
        target,
        game: null,
        stat_columns: resolvedStatColumns(target),
        context: [],
        availability: IDLE_AVAILABILITY,
        players: [],
      });
      return;
    }
    const [opponent, opposing] = sides;
    const sheet = slate.matchup.teams.find(
      (team) => team.team_id === opponent.team_id,
    ).defense_sheet;
    live.push({
      target,
      game: {
        game_id: game.game_id,
        scheduled_at: game.scheduled_at,
        status: game.status,
        // Which side is at home is the game's; which one the Target is about
        // is the Target's.
        away: teamReference(game.away_team),
        home: teamReference(game.home_team),
        opponent: teamReference(opponent),
        opposing_team: teamReference(opposing),
      },
      stat_columns: resolvedStatColumns(target),
      context: target.qualifiers.map((qualifier) =>
        resolvedContext(qualifier, sheet, slate.matchup.league),
      ),
      availability: slate.availability,
      // The Matchup orders its players by season scoring descending, so
      // keeping its order is that ordering.
      players: slate.matchup.players
        .filter((player) => player.team_id !== opponent.team_id)
        .filter(() =>
          conditionCounts(
            target,
            opponentGames(target.opponent).find((item) => item.date === date) || {
              date,
              minutes: {},
            },
          ),
        )
        .map((player) => {
          const fit = resolvedFit(target.qualifiers, player);
          return fit && { ...fit, ...fitLineFields(player, gradedStat(target)) };
        })
        .filter(Boolean),
    });
  });
  // Live Targets first, then idle, each keeping the list's newest-first order.
  return { slate_date: date, targets: [...live, ...idle] };
};

/*
 * The backtest is season-to-date and league-wide rather than day-scoped: every
 * player the league publishes whose Diet meets every Qualifier and is not
 * thin, and the games in their season played against the Target's opponent. A
 * Target whose opponent is idle today still has one.
 *
 * The columns are the Target defaults for each Qualifier, deduped in Qualifier
 * order. Every figure is read off the same game log the Log Workspace serves,
 * so a row and the handoff it links to cannot disagree.
 */
const SLICE_MARKETS = {
  play_types: ['PTS', 'FGA', 'PTS/36', 'FGA/36'],
  assist_locations: ['AST', 'AST/36'],
  shot_types: ['FGA', 'FGA/36', 'PTS', 'PTS/36'],
};

const THREE_POINT_SLICES = ['Corner 3', 'Above the Break 3'];
const TWO_POINT_SHOT_ZONE_STATS = ['FG2A', 'FG2A/36', 'PTS', 'PTS/36'];
const THREE_POINT_SHOT_ZONE_STATS = ['3PA', '3PA/36', 'PTS', 'PTS/36'];

const sliceMarkets = (qualifier) =>
  qualifier.base === 'shot_zones'
    ? THREE_POINT_SLICES.includes(qualifier.slice_key)
      ? THREE_POINT_SHOT_ZONE_STATS
      : TWO_POINT_SHOT_ZONE_STATS
    : SLICE_MARKETS[qualifier.base] || ['PTS'];

// Box-score proxies: what a game log holds is the closest thing to a slice.
const marketValue = (log, market) =>
  market.endsWith('/36')
    ? (COUNTING_STATS[market.slice(0, -3)](log) / log.MIN) * 36
    : COUNTING_STATS[market](log);

// Per-game averages are served to one decimal.
const seasonAverage = (season, market) => {
  const average = targetStatAverage(season, market);
  return average === null || market.endsWith('/36') ? average : Math.round(average * 10) / 10;
};

const boxLine = (log) => ({
  points: log.PTS,
  rebounds: log.REB,
  assists: log.AST,
  minutes: log.MIN,
  field_goals_made: log.FGM,
  field_goals_attempted: log.FGA,
  threes_made: log.FG3M,
  threes_attempted: log.FG3A,
  free_throws_made: log.FTM,
  free_throws_attempted: log.FTA,
  steals: log.STL,
  blocks: log.BLK,
  turnovers: log.TOV,
  offensive_rebounds: log.OREB,
  defensive_rebounds: log.DREB,
  fouls: log.PF,
});
const seasonTotals = (season) =>
  season
    .map(boxLine)
    .reduce(
      (totals, line) =>
        Object.fromEntries(
          Object.entries(line).map(([field, value]) => [field, (totals[field] || 0) + value]),
        ),
      {},
    );

const backtestPlayer = (target, statColumns, player, backtestSeason) => {
  const fit = resolvedFit(target.qualifiers, player);
  // A thin Diet is excluded from the longer view rather than flagged in it, so
  // the sample is not polluted by a diet nobody should lean on.
  if (!fit || fit.thin) return null;
  const season = seasonsByPlayer[player.name] || [];
  const games = season.filter(
    (log) => log.MATCHUP.endsWith(` ${target.opponent}`) && countsSeasonLog(target, log, player),
  );
  if (games.length === 0) return null;
  return {
    canonical_id: player.canonical_id,
    name: player.name,
    team_id: player.team_id,
    tricode: player.tricode,
    position: playerPosition(player),
    season_scoring: player.season_scoring,
    // The fixture keeps one season of Diet, so every Diet share is read from
    // the Backtest season and a Position or Average entry names none.
    shares: fit.shares.map((share) => ({
      ...share,
      diet_season: share.slice_key === null ? null : backtestSeason,
    })),
    season_totals: seasonTotals(season),
    season_games: season.length,
    season_averages: Object.fromEntries(
      statColumns.map((market) => [market, seasonAverage(season, market)]),
    ),
    games: games.map((log) => ({
      // The contract's game logs carry no game id of their own, so one is
      // composed from the player and the day they played.
      game_id: `${player.canonical_id}-${log.GAME_DATE}`,
      game_date: log.GAME_DATE,
      matchup: log.MATCHUP,
      minutes: log.MIN,
      line: boxLine(log),
      stats: Object.fromEntries(statColumns.map((market) => [market, marketValue(log, market)])),
    })),
  };
};

/*
 * The backend's arithmetic over every listed game, so the Lab and the saved
 * detail read the same figures: per market, the mean signed distance from
 * each player's own season average and the share of games at or above it. A
 * market with no game to average has no figure.
 */
export const backtestSummary = (players, statColumns, playersWithoutPosition) => {
  const games = players.flatMap((player) => player.games.map((game) => ({ player, game })));
  return {
    ...(playersWithoutPosition !== undefined
      ? { players_without_position: playersWithoutPosition }
      : {}),
    players: players.length,
    games: games.length,
    columns: Object.fromEntries(
      statColumns.map((market) => {
        const differences = games
          .filter(
            ({ player, game }) =>
              Number.isFinite(game.stats[market]) &&
              Number.isFinite(player.season_averages[market]),
          )
          .map(({ player, game }) => game.stats[market] - player.season_averages[market]);
        if (differences.length === 0) {
          return [market, { mean_difference: null, over_average_share: null }];
        }
        return [
          market,
          {
            mean_difference:
              Math.round(
                (differences.reduce((total, value) => total + value, 0) / differences.length) * 100,
              ) / 100,
            over_average_share:
              Math.round(
                (differences.filter((value) => value >= 0).length / differences.length) * 1000,
              ) / 1000,
          },
        ];
      }),
    ),
  };
};

/*
 * A Backtest reads 2025-26 or 2026-27. With no season named it reads the
 * 2025-26 default, whatever is published, so the reason is `default`; a named
 * season is `requested`. The published season here is 2025-26, and nothing is
 * published for 2026-27, so naming it is refused as `season_unavailable`
 * rather than read as an empty Backtest. Anything else is `400`.
 */
const PUBLISHED_SEASON = '2025-26';
const DEFAULT_SEASON = '2025-26';
const UNPUBLISHED_SEASON = '2026-27';
const invalidSeason = (season) =>
  season !== undefined && season !== DEFAULT_SEASON && season !== UNPUBLISHED_SEASON;
const invalidSeasonResponse = {
  status: 400,
  json: {
    error: {
      code: 'invalid_input',
      message: `season must be ${DEFAULT_SEASON} or ${UNPUBLISHED_SEASON}.`,
    },
  },
};
const seasonUnavailableResponse = {
  status: 503,
  // The API is a different origin, so the browser shows the reference only
  // when the backend exposes the header, as it does in production.
  headers: {
    'X-Request-ID': '77070cec-3f5e-4b7a-9d0e-5a1c2b3d4e5f',
    'Access-Control-Expose-Headers': 'X-Request-ID',
  },
  json: {
    error: {
      code: 'season_unavailable',
      message: `The ${UNPUBLISHED_SEASON} season is unavailable: no retained player_game_logs Publication can be read.`,
      details: {
        season: UNPUBLISHED_SEASON,
        published_season: PUBLISHED_SEASON,
        stream: 'player_game_logs',
      },
    },
  },
};
// The response for a season no route can read, or null for a readable one.
const seasonRefusal = (season) =>
  invalidSeason(season)
    ? invalidSeasonResponse
    : season === UNPUBLISHED_SEASON
      ? seasonUnavailableResponse
      : null;
const seasonMetadata = (season) => ({
  season: season ?? DEFAULT_SEASON,
  season_reason: season === undefined ? 'default' : 'requested',
  published_season: PUBLISHED_SEASON,
});

const backtestTarget = (target, season) => {
  const statColumns = [...new Set(target.qualifiers.flatMap(sliceMarkets))];
  const players = leaguePlayers
    .map((player) => backtestPlayer(target, statColumns, player, season ?? DEFAULT_SEASON))
    .filter(Boolean)
    // Season scoring descending, as every player list the product shows is.
    .sort((first, second) => second.season_scoring - first.season_scoring);
  const games = opponentGames(target.opponent);
  return {
    target,
    ...seasonMetadata(season),
    games_considered: {
      kept: games.filter((game) => conditionCounts(target, game)).length,
      played: games.length,
    },
    proxy: 'Outcomes are box-score proxies; there are no per-game slice splits.',
    stat_columns: statColumns,
    summary: backtestSummary(
      players,
      statColumns,
      target.qualifiers.some(({ base }) => base === 'position')
        ? leaguePlayers.filter((player) => playerPosition(player) === null).length
        : undefined,
    ),
    players,
  };
};

/*
 * The preview is the backtest of a Draft Target, which is stored nowhere: the
 * same composition over the same league, with the draft echoed back under its
 * derived title and no id, plus whether it fires on the current Slate date.
 * The body is validated as create would validate it; the account cap and the
 * duplicate rule do not apply.
 */
const TARGET_QUALIFIER_LIMIT = 10;

const invalidQualifier = (qualifier) => {
  if (qualifier.base === 'position')
    return (
      !Array.isArray(qualifier.groups) ||
      qualifier.groups.length === 0 ||
      qualifier.groups.some((group) => !POSITION_ORDER.includes(group))
    );
  if (qualifier.base === 'season_average')
    return (
      !statCatalogue.includes(qualifier.stat) ||
      !['at_or_above', 'at_or_below'].includes(qualifier.comparator) ||
      typeof qualifier.threshold !== 'number' ||
      !Number.isFinite(qualifier.threshold) ||
      qualifier.threshold < 0 ||
      qualifier.threshold > 1000
    );
  return (
    !knownSlice(qualifier.base, qualifier.slice_key) ||
    !['at_or_above', 'at_or_below'].includes(qualifier.comparator) ||
    typeof qualifier.threshold !== 'number' ||
    qualifier.threshold < 0 ||
    qualifier.threshold > 1
  );
};

const invalidTargetBody = (body) =>
  !body ||
  typeof body.opponent !== 'string' ||
  !Array.isArray(body.qualifiers) ||
  body.qualifiers.length === 0 ||
  body.qualifiers.length > TARGET_QUALIFIER_LIMIT ||
  body.qualifiers.some((qualifier) => invalidQualifier(qualifier)) ||
  body.qualifiers.filter(({ base }) => base === 'position').length > 1;

const previewTarget = (draft, season) => {
  const target = { ...draft, title: backendTargetTitle(draft) };
  const [entry] = resolveTargets(DEFAULT_SLATE_DATE, [target]).targets;
  return {
    ...backtestTarget(target, season),
    today: entry.game ? { game: entry.game, fit_count: entry.players.length } : null,
  };
};

// The routes the backend serves without authentication.
// `fallback=previous_game_day` or `next_game_day` is only valid on its own
// (crf04/statsplus#217, #242).
// Every day in this contract but the completed one lists a game, so the
// current day never has to fall back and the parameter answers as if absent.
const invalidFallback = (url) => {
  const fallback = url.searchParams.get('fallback');
  return (
    fallback !== null &&
    (!['previous_game_day', 'next_game_day'].includes(fallback) || url.searchParams.has('date'))
  );
};
const refuseFallback = (route) =>
  route.fulfill({
    status: 400,
    json: {
      error: {
        code: 'invalid_input',
        message:
          'fallback must be previous_game_day or next_game_day and cannot be combined with date.',
      },
    },
  });

/*
 * Minutes Slates (crf04/statsplus#534): the 2026-12-10 (finished) and
 * 2026-12-14 (before tip) documents, trimmed to three games each. The index is
 * derived from the stored documents as the backend derives it, so its counts
 * and record cannot drift from the documents it lists.
 */
export const minutesSlates = [minutesTonightSlate, minutesFinishedSlate];
const weightedMiss = (scores, key, players) =>
  players === 0
    ? null
    : Math.round((scores.reduce((sum, s) => sum + s[key] * s.players, 0) / players) * 100) / 100;
export const minutesIndexPayload = (slates = minutesSlates) => {
  const scores = slates.map((slate) => slate.score).filter(Boolean);
  const players = scores.reduce((sum, score) => sum + score.players, 0);
  return {
    dates: [...slates]
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((slate) => ({
        date: slate.date,
        games: slate.games.length,
        flags: slate.flags.length,
        score: slate.score,
      })),
    record: {
      players,
      read: weightedMiss(scores, 'read', players),
      l5: weightedMiss(scores, 'l5', players),
      flags: scores.reduce((sum, score) => sum + score.flags, 0),
      flag_hits: scores.reduce((sum, score) => sum + score.flag_hits, 0),
    },
  };
};

/*
 * The signed-out preview (crf04/statsplus#639) cut from the same stored
 * documents as the backend cuts it: tonight is the newest document while it is
 * unfinished, reduced to the game `game` names (else the largest flag's game,
 * else the first), each team on its everyone-plays case alone.
 */
export const minutesPreviewPayload = (game, slates = minutesSlates) => {
  const stored = [...slates].sort((a, b) => b.date.localeCompare(a.date));
  const newest = stored[0];
  const lastFinished = stored.slice(0, 7).find((slate) => slate.finished) ?? null;
  if (!newest || newest.finished || newest.games.length === 0) {
    return { tonight: null, last_finished: lastFinished };
  }
  const biggest = newest.flags.reduce(
    (top, flag) => (top && Math.abs(top.gap) >= Math.abs(flag.gap) ? top : flag),
    null,
  );
  const chosen =
    newest.games.find(({ away, home }) => `${away}-${home}` === game) ??
    newest.games.find(({ away, home }) => [away, home].includes(biggest?.team)) ??
    newest.games[0];
  const codes = [chosen.away, chosen.home].filter((code) => newest.teams[code]);
  const cut = (team) => ({
    questionable: [],
    happened: null,
    scenarios: [{ if: {}, players: team.scenarios[0].players }],
    ...(team.out && { out: team.out }),
  });
  return {
    tonight: {
      slate: {
        ...newest,
        games: [chosen],
        teams: Object.fromEntries(codes.map((code) => [code, cut(newest.teams[code])])),
        flags: newest.flags.filter((flag) => codes.includes(flag.team)),
        swings: [],
        score: null,
      },
      questionable: Object.fromEntries(
        codes.map((code) => [code, newest.teams[code].questionable]),
      ),
      games: newest.games.length,
    },
    last_finished: lastFinished,
  };
};

const PUBLIC_ROUTES = new Set([
  '/api/games/slate',
  '/api/games/slate/edges',
  '/api/games/ladder',
  '/api/games/game_logs',
  '/api/minutes/preview',
]);

// A signed-out or waitlisted game-log read keeps every posted line and its
// source but no price (crf04/statsplus#381): no `line_prices`, and each book
// entry without `over` and `under`.
const withoutPrices = (posted) => {
  const unpriced = { ...posted };
  delete unpriced.line_prices;
  unpriced.book_lines = Object.fromEntries(
    Object.entries(posted.book_lines ?? {}).map(([market, quote]) => [
      market,
      { ...quote, books: quote.books.map(({ book, line }) => ({ book, line })) },
    ]),
  );
  return unpriced;
};

// One published report (crf04/statsplus#342), trimmed from the 2026-10-25 injury brief:
// two games, two spots, two set-aside players and two real cards (game logs, on/off).
export const REPORT_ID = 'k3x9q2mtzr';
export const reportPayload = () => structuredClone(reportFixture);

// The same kind of report as a block document (crf04/statsplus#380): the Reaves
// assists report, its paragraphs, spot, table and callouts around four real cards.
export const BLOCK_REPORT_ID = 'r7b10cks28';
export const blockReportPayload = () => structuredClone(blockReportFixture);

// One page of Research (crf04/statsplus#372): Featured, then listed reports newest first.
export const researchPayload = ({
  featured = /** @type {object[]} */ ([]),
  reports = /** @type {object[]} */ ([]),
  nextCursor = /** @type {string | null} */ (null),
} = {}) => ({
  featured,
  reports,
  next_cursor: nextCursor,
});
// The fixture report as a listed Research entry.
export const researchEntry = (overrides = {}) => ({
  id: REPORT_ID,
  title: 'Injury brief · Sunday, October 25',
  listed_at: '2026-10-25T23:00:00Z',
  created_at: '2026-10-25T22:30:00Z',
  date: '2026-10-25',
  author: { handle: 'bighatprops' },
  covers: { games: ['ORL @ NYK', 'DET @ CHA'], players: ['Desmond Bane', 'Paolo Banchero'] },
  preview_url: `/api/reports/${REPORT_ID}/preview.png`,
  ...overrides,
});

// The ladder's three Filter Sets, as the backend owns them, each answered from
// the same game-log composition `/api/games/game_logs` serves for them.
const LADDER_FILTER_SETS = [
  ['start', 'player_name=Jalen+Johnson'],
  ['narrow', 'player_name=Jalen+Johnson&players_off[]=Trae+Young'],
  [
    'stack',
    'player_name=Jalen+Johnson&players_off[]=Trae+Young&teams_against[]=OPP_PTS&rank_filter[]=10&minutes_filter=25,48',
  ],
];

const ladderPayload = () => ({
  rungs: LADDER_FILTER_SETS.map(([id, query]) => {
    const url = new URL(`http://fixture.invalid/api/games/game_logs?${query}`);
    const name = url.searchParams.get('player_name');
    const kept = applyOpponentTricode(
      applySelfFilters(applySeason(seasonsByPlayer[name] || gameLogs, url), url),
      url,
    );
    return {
      id,
      points: kept.length > 0 ? averages.PTS : null,
      games: kept.length,
      series: kept.map((log) => log.PTS),
    };
  }),
});

// The backend's refusal of every authenticated route for a waitlisted account
// (crf04/statsplus#157, Boundary contract).
export const waitlistedResponse = {
  status: 403,
  json: {
    error: {
      code: 'waitlisted',
      message: "The beta is full right now. You're on the waitlist and we'll let you in soon.",
    },
  },
};

/*
 * The backend's refusal when a user is over a rate limit (crf04/statsplus#157):
 * 429, Retry-After, and the standard error shape. Pass it as the override of
 * one route to make only that route rate limited:
 *   installApiContract(page, { '/api/games/game_logs': RATE_LIMITED });
 * A Target's own backtest route is keyed '/api/user/targets/:id/backtest'.
 */
export const RATE_LIMITED = {
  status: 429,
  headers: { 'Retry-After': '3' },
  body: {
    error: { code: 'rate_limited', message: 'Too many requests. Try again in 3 seconds.' },
  },
};

const fulfillOverride = async (route, override) => {
  const response = typeof override === 'function' ? await override(route.request()) : override;
  await route.fulfill({
    status: response.status || 200,
    headers: response.headers,
    json: response.body ?? response,
  });
};

const hasBearer = (request) => request.headers().authorization === 'Bearer courtai-e2e-token';
const refuseMissingBearer = (route) =>
  route.fulfill({
    status: 401,
    json: { error: { code: 'unauthorized', message: 'Missing E2E bearer token.' } },
  });

const jsonBody = (request) => {
  try {
    return request.postDataJSON();
  } catch {
    return null;
  }
};

// An Unscheduled Matchup as production served it (Toumani Camara vs DEN, 2026-11-06, trimmed
// to what the Player Profile card reads), answered for the player and opponent asked.
// With `season=2026-27` it answers that season's read (captured the same day).
const unscheduledMatchupPayload = (playerName, opponent, season) => {
  const fixture = season === '2026-27' ? unscheduledMatchup2627Fixture : unscheduledMatchupFixture;
  return {
    ...fixture,
    players: fixture.players.map((player) => ({ ...player, name: playerName })),
    teams: fixture.teams.map((team) => ({ ...team, tricode: opponent })),
  };
};

// The MCP server's Report Builder routes (crf04/statsplus#382, the coordination repository's
// docs/contracts/report-builder-cards.md). The browser calls them cross-origin with the bearer.
const CARD_TOOLS = ['query_game_logs', 'get_matchup', 'get_rotation', 'get_on_off', 'get_injuries'];
const CARD_OF = {
  query_game_logs: 'game-logs',
  get_matchup: 'matchup',
  get_rotation: 'rotation',
  get_on_off: 'on-off',
  get_injuries: 'injuries',
};
const CALL_ID = /^[a-z0-9-]{1,40}$/;
const isRecordValue = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/* Why a /web/reports body breaks the contract, or null when it keeps it. */
const cardPublishProblem = (body) => {
  if (!isRecordValue(body) || !isRecordValue(body.report) || !Array.isArray(body.report.blocks))
    return 'report.blocks is required';
  if (typeof body.show_author !== 'boolean' || typeof body.listed !== 'boolean')
    return 'show_author and listed are booleans';
  if (!Array.isArray(body.calls) || body.calls.length > 48) return 'calls holds at most 48';
  const ids = body.calls.map((call) => call?.id);
  if (
    new Set(ids).size !== ids.length ||
    body.calls.some(
      (call) => !CALL_ID.test(call.id) || !CARD_TOOLS.includes(call.tool) || !isRecordValue(call.args),
    )
  )
    return 'each call has a unique id, a card tool and args';
  const named = body.report.blocks.flatMap((block) =>
    block.type === 'card' ? [block.card] : block.type === 'cards' ? block.cards : [],
  );
  if (body.report.blocks.some((block) => block.type === 'cards' && !(block.cards.length >= 2 && block.cards.length <= 3)))
    return 'a cards row holds 2-3 calls';
  if (named.some((id) => !ids.includes(id))) return 'every card names a call';
  return null;
}; // prettier-ignore

const installCardRoutes = async (page) => {
  await page.route(/^https?:\/\/[^/]+\/web\/(cards\/preview|reports)$/, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const cors = {
      'access-control-allow-origin': request.headers().origin || '*',
      'access-control-allow-headers': 'Authorization, Content-Type',
      'access-control-expose-headers': 'Retry-After',
    };
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: cors });
      return;
    }
    const refuse = (status, code, message) =>
      route.fulfill({ status, headers: cors, json: { error: { code, message } } });
    if (request.headers().authorization !== 'Bearer courtai-e2e-token') {
      await refuse(401, 'unauthorized', 'Missing E2E bearer token.');
      return;
    }
    const body = request.postDataJSON();
    if (url.pathname === '/web/reports') {
      const problem = cardPublishProblem(body);
      if (problem) await refuse(400, 'invalid_input', problem);
      else {
        await route.fulfill({
          status: 201,
          headers: cors,
          json: {
            report: {
              id: BLOCK_REPORT_ID,
              url: `https://courtai.app/reports/${BLOCK_REPORT_ID}`,
            },
          },
        });
      }
      return;
    }
    if (!CARD_TOOLS.includes(body?.tool) || !isRecordValue(body.args ?? body.filter_set)) {
      await refuse(400, 'invalid_input', 'A card request names a card tool and its args.');
      return;
    }
    // A Filter Set comes back as the args the server would convert it to; this
    // contract converts only the player and the market.
    const args = body.args ?? {
      player: body.filter_set.player_name,
      market: body.filter_set.line_type === 'FG3M' ? '3PM' : body.filter_set.line_type,
    };
    const card = CARD_OF[body.tool];
    await route.fulfill({
      headers: cors,
      json: {
        call: { tool: body.tool, args },
        structured: {},
        meta: null,
        card,
        html: `<!doctype html><p>CourtAI ${card} card</p>`,
      },
    });
  });
};

export const installApiContract = async (page, overrides = {}, { waitlisted = false } = {}) => {
  await installCardRoutes(page);
  const operationsJobs = [...operationsPayload.jobs];
  // Saved Filter Sets are account state rather than reference data, so the
  // contract remembers what this page saved: a list that never changes cannot
  // show that saving, renaming, and deleting reach the same list.
  const savedFilterSets = [];
  let nextSavedFilterSetId = 0;
  // Targets are account state too: the contract remembers what this page saved
  // so that creating, editing, and deleting reach the same list.
  const targets = [];
  let nextTargetId = 0;
  // The backend's per-Target Backtest result cache: the single route fills it,
  // and the batch route only reads it. The key is what the Backtest depends
  // on, so an edited Target misses until it is read again.
  const cachedBacktests = new Set();
  const backtestCacheKey = (target, season) =>
    JSON.stringify([
      target.id,
      season ?? DEFAULT_SEASON,
      target.opponent,
      target.qualifiers,
      target.conditions ?? null,
    ]);
  let attributionRecorded = false;
  let publicHandle = null;
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const override =
      overrides[url.pathname] ??
      overrides[url.pathname.replace(/^(\/api\/user\/targets\/)[^/]+(\/backtest)$/, '$1:id$2')];

    // Accepted even for a waitlisted account, as the backend does.
    if (url.pathname === '/api/user/attribution' && request.method() === 'POST' && !override) {
      if (!hasBearer(request)) return refuseMissingBearer(route);
      const body = jsonBody(request);
      const isObject = body !== null && typeof body === 'object' && !Array.isArray(body);
      const known = [
        'utm_source',
        'utm_medium',
        'utm_campaign',
        'utm_content',
        'utm_term',
        'ref',
        'referrer',
        'landing_path',
        'landed_at',
      ];
      if (!isObject || known.some((k) => body[k] != null && typeof body[k] !== 'string')) {
        await route.fulfill({
          status: 400,
          json: { error: { code: 'invalid_attribution', message: 'Invalid attribution body.' } },
        });
        return;
      }
      // Write-once per account; the E2E user is the only account.
      const recorded = attributionRecorded;
      attributionRecorded = true;
      await route.fulfill({ status: recorded ? 200 : 201, json: { recorded: !recorded } });
      return;
    }

    // Feedback is accepted for a waitlisted account too (crf04/statsplus#258).
    if (url.pathname === '/api/user/feedback' && request.method() === 'POST' && !override) {
      if (!hasBearer(request)) return refuseMissingBearer(route);
      const body = jsonBody(request);
      const message = typeof body?.message === 'string' ? body.message.trim() : '';
      const handle = typeof body?.x_handle === 'string' ? body.x_handle.replace(/^@/, '') : null;
      const valid =
        message.length >= 1 &&
        message.length <= 4000 &&
        (handle === null || /^[A-Za-z0-9_]{1,15}$/.test(handle)) &&
        (body.error_ref == null || /^[0-9a-f]{8}$/.test(body.error_ref)) &&
        (body.viewport == null || /^\d{2,5}x\d{2,5}$/.test(body.viewport));
      await route.fulfill(
        valid
          ? { status: 201, json: { sent: true } }
          : {
              status: 400,
              json: { error: { code: 'invalid_feedback', message: 'Invalid feedback body.' } },
            },
      );
      return;
    }

    // The account chooses its public handle once (crf04/statsplus#372), as the backend
    // normalizes it: one leading @ and capitals dropped, then 3-20 of a-z, 0-9 and _.
    if (url.pathname === '/api/user/public-handle' && request.method() === 'PUT' && !override) {
      if (!hasBearer(request)) return refuseMissingBearer(route);
      const body = jsonBody(request);
      const raw = typeof body?.handle === 'string' ? body.handle.trim() : '';
      const handle = (raw.startsWith('@') ? raw.slice(1) : raw).toLowerCase();
      if (!/^[a-z0-9_]{3,20}$/.test(handle)) {
        await route.fulfill({
          status: 400,
          json: {
            error: 'invalid_handle',
            message: 'A handle is 3-20 characters of a-z, 0-9 and _.',
          },
        });
      } else if (publicHandle !== null) {
        await route.fulfill({
          status: 409,
          json: {
            error: 'handle_already_set',
            message: 'Your handle is already set. Ask CourtAI support to change it.',
          },
        });
      } else {
        publicHandle = handle;
        await route.fulfill({ json: { handle } });
      }
      return;
    }

    // Research is an anonymous read (crf04/statsplus#372). Nothing is listed by
    // default, so the nav and the public home stay as they were; a test lists
    // reports with an override for '/api/research' or '/api/research/authors/<handle>'.
    if (
      request.method() === 'GET' &&
      (url.pathname === '/api/research' || url.pathname.startsWith('/api/research/authors/'))
    ) {
      if (override) {
        await fulfillOverride(route, override);
      } else {
        await route.fulfill({ json: researchPayload() });
      }
      return;
    }

    // A published report is an anonymous read (crf04/statsplus#342): the stored
    // document, its card calls' results and the card HTML, or 404 for any other id.
    const reportPath = url.pathname.startsWith('/api/reports/') && url.pathname.split('/');
    if (reportPath && reportPath.length === 4 && request.method() === 'GET') {
      if (override) {
        await fulfillOverride(route, override);
      } else if (reportPath[3] === REPORT_ID) {
        await route.fulfill({ json: reportPayload() });
      } else if (reportPath[3] === BLOCK_REPORT_ID) {
        await route.fulfill({ json: blockReportPayload() });
      } else {
        await route.fulfill({
          status: 404,
          json: { error: { code: 'resource_not_found', message: 'Report not found.' } },
        });
      }
      return;
    }

    // The author deletes their own report; any other id is not theirs (404, as the backend answers).
    if (url.pathname.startsWith('/api/user/reports/') && request.method() === 'DELETE') {
      const id = url.pathname.split('/')[4];
      if (!hasBearer(request)) return refuseMissingBearer(route);
      await route.fulfill(
        id === REPORT_ID
          ? { json: { success: true, message: 'Report deleted.' } }
          : {
              status: 404,
              json: {
                error: { code: 'resource_not_found', message: "This report isn't available." },
              },
            },
      );
      return;
    }

    // The Slate, its Edges and the ladder are anonymous reads (crf04/statsplus#211),
    // and so are game logs (crf04/statsplus#381): answered whoever asks, a
    // waitlisted account included, and whatever Authorization header comes with them.
    if (override && PUBLIC_ROUTES.has(url.pathname)) {
      await fulfillOverride(route, override);
      return;
    }

    if (
      ['/api/games/slate/edges', '/api/games/slate'].includes(url.pathname) &&
      invalidFallback(url)
    ) {
      await refuseFallback(route);
      return;
    }

    if (url.pathname === '/api/games/slate/edges') {
      const date = url.searchParams.get('date') || todaySlateDate();
      await route.fulfill({
        json: slateEdgesPayload(
          date,
          date === HISTORICAL_SLATE_DATE ? [historicalGame] : [scheduleOnlySlateGame],
        ),
      });
      return;
    }

    if (url.pathname === '/api/games/slate') {
      const date = url.searchParams.get('date') || todaySlateDate();
      // Every date but the completed one lists a game, so the nearest game day
      // on either side is the adjacent date.
      const adjacent = (days) => {
        const moved = new Date(`${date}T12:00:00Z`);
        moved.setUTCDate(moved.getUTCDate() + days);
        return moved.toISOString().slice(0, 10);
      };
      const neighbours = { previousGameDate: adjacent(-1), nextGameDate: adjacent(1) };
      // The completed LAC @ MIL game is on its own date, so a Target aimed at
      // either side of it resolves against game-log participants there. The
      // pool freshness matches the evidence resolution reports for the same
      // date: a stored Player Pool on the scheduled date, none on the
      // completed one, where the participants are the game's own logs.
      await route.fulfill({
        json:
          date === HISTORICAL_SLATE_DATE
            ? slatePayload(date, [historicalGame], neighbours)
            : slatePayload(date, [scheduleOnlySlateGame], {
                ...neighbours,
                poolFreshnessStatus: 'fresh',
                poolRetrievedAt: '2026-01-15T11:50:00Z',
              }),
      });
      return;
    }

    if (url.pathname === '/api/games/ladder') {
      // The backend refuses any query parameter rather than ignoring it.
      if ([...url.searchParams.keys()].length > 0) {
        await route.fulfill({
          status: 400,
          json: {
            error: { code: 'invalid_input', message: 'The ladder takes no query parameters.' },
          },
        });
        return;
      }
      await route.fulfill({ json: ladderPayload() });
      return;
    }

    if (url.pathname === '/api/games/game_logs') {
      const playerName = url.searchParams.get('player_name');
      const season = applySeason(seasonsByPlayer[playerName] || gameLogs, url);
      const posted = postedLinesByName[playerName] ?? null;
      const priced = !waitlisted && request.headers().authorization === 'Bearer courtai-e2e-token';
      // Only an admitted account reads a season after the Published Season,
      // which stays held until its cutover (crf04/statsplus-backend#648).
      const selectedSeason = url.searchParams.get('season_filter');
      if (!priced && selectedSeason !== null && selectedSeason > PUBLISHED_SEASON) {
        await route.fulfill({
          status: 503,
          json: {
            error: {
              code: 'season_unavailable',
              message: 'The selected season is not available yet.',
              details: { selected_season: selectedSeason, published_season: PUBLISHED_SEASON },
            },
          },
        });
        return;
      }
      const filtered = applyDateRange(
        applyOpponentTricode(applySelfFilters(season, url), url),
        url,
      );
      await route.fulfill({
        json: {
          game_logs: filtered,
          averages: [{ ...averages, ...playByPlaySummary(filtered) }],
          season_averages: [{ ...averages, ...playByPlaySummary(season), PTS: 27, AST: 8 }],
          // Like the real endpoint, the season total ignores every filter.
          season_game_count: season.length,
          next_game: 'Atlanta Hawks',
          player_id: playerIdsByName[playerName] ?? null,
          posted_line: posted && !priced ? withoutPrices(posted) : posted,
          opponent_ranks: opponentRanks,
        },
      });
      return;
    }

    // Anonymous, whatever Authorization header comes with it (crf04/statsplus#639).
    if (url.pathname === '/api/minutes/preview' && request.method() === 'GET') {
      await route.fulfill({ json: minutesPreviewPayload(url.searchParams.get('game')) });
      return;
    }

    if (waitlisted) {
      await route.fulfill(waitlistedResponse);
      return;
    }

    if (url.pathname === '/api/admin/collection/diagnostics' && request.method() === 'GET') {
      await route.fulfill({ json: { ...operationsPayload, jobs: operationsJobs } });
      return;
    }

    if (url.pathname.startsWith('/api/admin/collection/') && request.method() === 'POST') {
      const matchedContract = mutationContract
        .map((contract) => ({ contract, match: url.pathname.match(contract.match) }))
        .find(({ match }) => match);
      if (!matchedContract) {
        await route.fulfill({ status: 501, json: { error: 'Undocumented operator mutation.' } });
        return;
      }
      if (!hasBearer(request)) {
        await route.fulfill({ status: 401, json: { error: 'Missing E2E bearer token.' } });
        return;
      }
      const body = jsonBody(request);
      if (!body || !matchedContract.contract.valid(body)) {
        await route.fulfill({ status: 400, json: { error: 'Invalid operator mutation body.' } });
        return;
      }

      if (override) {
        await fulfillOverride(route, override);
        return;
      }

      const job = {
        job_id: `job-e2e-${operationsJobs.length + 1}`,
        action: matchedContract.contract.action,
        resource: decodeURIComponent(matchedContract.match[1] || 'e2e-resource'),
        status: 'queued',
        created_at: '2026-04-13T00:10:00Z',
        completed_at: null,
        error_code: null,
      };
      operationsJobs.unshift(job);
      await route.fulfill({
        status: 202,
        json: matchedContract.contract.response(job.job_id, matchedContract.match, body),
      });
      return;
    }

    if (override) {
      await fulfillOverride(route, override);
      return;
    }

    if (url.pathname === '/api/games/bet_links') {
      if (!hasBearer(request)) return refuseMissingBearer(route);
      const gameId = url.searchParams.get('game_id');
      const playerId = Number(url.searchParams.get('player_id'));
      if (!gameId || !Number.isInteger(playerId) || playerId <= 0) {
        await route.fulfill({
          status: 400,
          json: {
            error: { code: 'invalid_input', message: 'game_id and player_id are required.' },
          },
        });
        return;
      }
      const game = betLinks[gameId];
      if (!game) {
        await route.fulfill({
          status: 404,
          json: { error: { code: 'not_found', message: 'Unknown game.' } },
        });
        return;
      }
      const links = game.players[playerId] ?? [];
      await route.fulfill({
        headers: { 'Cache-Control': 'no-store' },
        json: {
          game_id: gameId,
          player_id: playerId,
          expires_at: links.length ? game.expires_at : null,
          links,
        },
      });
      return;
    }

    if (url.pathname === '/api/minutes/slates' && request.method() === 'GET') {
      await route.fulfill({ json: minutesIndexPayload() });
      return;
    }

    if (url.pathname.startsWith('/api/minutes/slates/') && request.method() === 'GET') {
      const date = url.pathname.slice('/api/minutes/slates/'.length);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        await route.fulfill({
          status: 400,
          json: { error: { code: 'invalid_input', message: 'date must be YYYY-MM-DD.' } },
        });
        return;
      }
      const slate = minutesSlates.find((stored) => stored.date === date);
      await route.fulfill(
        slate
          ? { json: slate }
          : {
              status: 404,
              json: { error: { code: 'not_found', message: 'No minutes slate for this date.' } },
            },
      );
      return;
    }

    if (url.pathname === '/api/usage/connect-viewed' && request.method() === 'POST') {
      await route.fulfill({ status: 204 });
      return;
    }

    if (url.pathname === '/api/usage/mcp-status' && request.method() === 'GET') {
      await route.fulfill({
        json: { last_success_at: '2026-10-15T01:30:00+00:00', connected: true, month_calls: 640 },
      });
      return;
    }

    if (url.pathname === '/api/user/profile' && request.method() === 'GET') {
      await route.fulfill({
        json: {
          success: true,
          user: {
            firebase_uid: 'courtai-e2e-user',
            email: 'e2e@courtai.test',
            display_name: 'CourtAI Test User',
            photo_url: null,
            created_at: '2026-10-01T00:00:00',
            last_login: '2026-10-28T00:00:00',
            is_active: true,
          },
        },
      });
      return;
    }

    const savedFilterSetPath =
      url.pathname === '/api/user/saved-filter-sets'
        ? [url.pathname, undefined]
        : url.pathname.match(/^\/api\/user\/saved-filter-sets\/(.+)$/);
    if (savedFilterSetPath) {
      const [, savedFilterSetId] = savedFilterSetPath;
      const method = request.method();
      const body = ['POST', 'PATCH'].includes(method) ? request.postDataJSON() : null;
      const duplicateName = (name, ignoredId) =>
        savedFilterSets.some(
          (item) => item.id !== ignoredId && item.name.toLowerCase() === String(name).toLowerCase(),
        );
      const conflict = (message) =>
        route.fulfill({ status: 409, json: { error: { code: 'conflict', message } } });
      const invalidName = () =>
        route.fulfill({
          status: 400,
          json: { error: { code: 'invalid_request', message: 'Invalid saved filter set.' } },
        });
      const index = savedFilterSets.findIndex((item) => String(item.id) === savedFilterSetId);

      if (method === 'GET') {
        await route.fulfill({ json: { success: true, saved_filter_sets: savedFilterSets } });
        return;
      }

      if (method === 'POST') {
        if (!body?.name?.trim() || typeof body.query_string !== 'string') {
          await invalidName();
          return;
        }
        if (duplicateName(body.name)) {
          await conflict('You already have a saved Filter Set with that name.');
          return;
        }
        nextSavedFilterSetId += 1;
        // Newest-first is the list's contract, so the store keeps that order.
        savedFilterSets.unshift({
          id: nextSavedFilterSetId,
          name: body.name.trim(),
          query_string: body.query_string,
          created_at: '2026-04-13T00:10:00Z',
          updated_at: '2026-04-13T00:10:00Z',
        });
        // A single item travels in its own envelope, as the backend sends it.
        await route.fulfill({
          status: 201,
          json: { success: true, saved_filter_set: savedFilterSets[0] },
        });
        return;
      }

      if (index === -1) {
        await route.fulfill({
          status: 404,
          json: { error: { code: 'resource_not_found', message: 'Saved filter set not found.' } },
        });
        return;
      }

      if (method === 'PATCH') {
        if (!body?.name?.trim()) {
          await invalidName();
          return;
        }
        if (duplicateName(body.name, savedFilterSets[index].id)) {
          await conflict('You already have a saved Filter Set with that name.');
          return;
        }
        savedFilterSets[index] = {
          ...savedFilterSets[index],
          name: body.name.trim(),
          // The query string is immutable; only the name and its timestamp move.
          updated_at: '2026-04-13T00:20:00Z',
        };
        await route.fulfill({ json: { success: true, saved_filter_set: savedFilterSets[index] } });
        return;
      }

      if (method === 'DELETE') {
        savedFilterSets.splice(index, 1);
        await route.fulfill({ json: { success: true } });
        return;
      }
    }

    const rosterMatch = url.pathname.match(/^\/api\/teams\/([A-Z]{3})\/season-minutes$/);
    if (rosterMatch) {
      if (request.headers().authorization !== 'Bearer courtai-e2e-token') {
        await route.fulfill({
          status: 401,
          json: { error: { code: 'authentication_required', message: 'Authentication required.' } },
        });
        return;
      }
      // The roster follows the Backtest's season rule.
      const season = url.searchParams.get('season') ?? undefined;
      const refusal = seasonRefusal(season);
      if (refusal) {
        await route.fulfill(refusal);
        return;
      }
      await route.fulfill({
        json: { ...seasonMetadata(season), players: CONDITION_ROSTERS[rosterMatch[1]] || [] },
      });
      return;
    }

    if (url.pathname === '/api/diet/baselines') {
      if (request.headers().authorization !== 'Bearer courtai-e2e-token') {
        await route.fulfill({
          status: 401,
          json: { error: { code: 'authentication_required', message: 'Authentication required.' } },
        });
        return;
      }
      await route.fulfill({
        json: {
          season: '2025-26',
          captured_at: '2026-01-15T00:00:00Z',
          shares: {
            shot_zones: {
              'Restricted Area': 0.3,
              'In The Paint (Non-RA)': 0.16,
              'Mid-Range': 0.12,
              'Corner 3': 0.1,
              'Above the Break 3': 0.32,
            },
            play_types: {
              Isolation: 0.08,
              Transition: 0.0925,
              PRBallHandler: 0.2,
              PRRollMan: 0.07,
              Spotup: 0.2,
              Cut: 0.05,
              Handoff: 0.05,
              OffScreen: 0.05,
              Postup: 0.05,
              OffRebound: null,
            },
            shot_types: { 'Catch and Shoot': 0.35, Pullups: 0.25, 'Less Than 10 ft': 0.4 },
            assist_locations: {
              AtRimAssists: 0.14,
              Arc3Assists: 0.35,
              Corner3Assists: 0.2,
              ShortMidRangeAssists: 0.2,
              LongMidRangeAssists: 0.11,
            },
          },
        },
      });
      return;
    }
    const targetsMatch = url.pathname.match(/^\/api\/user\/targets(?:\/(.+))?$/);
    if (targetsMatch) {
      const [, targetId] = targetsMatch;
      const method = request.method();
      const body = ['POST', 'PATCH'].includes(method) ? request.postDataJSON() : null;
      if (body && body.stat_preferences != null) {
        const prefs = body.stat_preferences;
        if (
          !Array.isArray(prefs.columns) ||
          !prefs.columns.length ||
          new Set(prefs.columns).size !== prefs.columns.length ||
          prefs.columns.some(
            (key) => !statCatalogue.includes(key) || PLAY_BY_PLAY_STATS.has(key),
          ) ||
          !prefs.columns.includes(prefs.graded_by)
        ) {
          await route.fulfill({
            status: 400,
            json: { error: { code: 'invalid_input', message: 'Invalid stat preferences.' } },
          });
          return;
        }
      }
      const index = targets.findIndex((item) => String(item.id) === targetId);
      const toStored = (qualifier) =>
        qualifier.base === 'position'
          ? { base: 'position', groups: qualifier.groups }
          : qualifier.base === 'season_average'
            ? {
                base: 'season_average',
                stat: qualifier.stat,
                comparator: qualifier.comparator,
                threshold: qualifier.threshold,
              }
            : {
                base: qualifier.base,
                slice_key: qualifier.slice_key,
                comparator: qualifier.comparator,
                threshold: qualifier.threshold,
              };
      const conflict = (message) =>
        route.fulfill({ status: 409, json: { error: { code: 'operation_conflict', message } } });

      // Day-scoped resolution, not a Target with the id "resolve".
      if (targetId === 'resolve') {
        if (invalidFallback(url)) {
          await refuseFallback(route);
          return;
        }
        const date = url.searchParams.get('date');
        if (date !== null && !validSlateDate(date)) {
          await route.fulfill({
            status: 400,
            json: { error: { code: 'invalid_input', message: 'Enter a valid date.' } },
          });
          return;
        }
        // The Evidence season the Slate reads (crf04/statsplus#423): an
        // unoffered one is refused, an offered one is named back.
        const season = url.searchParams.get('season') ?? undefined;
        if (season !== undefined && !/^\d{4}-\d{2}$/.test(season)) {
          await route.fulfill(invalidSeasonResponse);
          return;
        }
        if (season !== undefined && !SEASONS.seasons.includes(season)) {
          await route.fulfill(seasonUnavailableResponse);
          return;
        }
        await route.fulfill({
          json: {
            success: true,
            ...(season && {
              season_context: { selected_season: season, published_season: PUBLISHED_SEASON },
            }),
            // The fallback form names no date: it answers for the current
            // Slate Date, the day the Slate itself answers for.
            ...resolveTargets(
              date || (url.searchParams.has('fallback') ? todaySlateDate() : DEFAULT_SLATE_DATE),
              targets,
            ),
          },
        });
        return;
      }

      // The backtest of a Draft Target, not a Target with the id "preview".
      // A league-wide scan is not an open resource, so it refuses a missing
      // bearer before it reads the body.
      if (url.pathname === '/api/user/targets/preview' && method === 'POST') {
        if (request.headers().authorization !== 'Bearer courtai-e2e-token') {
          await route.fulfill({
            status: 401,
            json: {
              error: { code: 'authentication_required', message: 'Sign in to preview a Target.' },
            },
          });
          return;
        }
        // Only an omitted season is the default; a present one must be a
        // season string, so an explicit null is refused.
        const season = body?.season;
        if (body && 'season' in body && typeof season !== 'string') {
          await route.fulfill(invalidSeasonResponse);
          return;
        }
        const refusal = seasonRefusal(season);
        if (refusal) {
          await route.fulfill(refusal);
          return;
        }
        if (invalidTargetBody(body) || !validFixtureConditions(body.conditions, body.opponent)) {
          await route.fulfill({
            status: 400,
            json: {
              error: {
                code: 'invalid_input',
                message: `Each of at most ${TARGET_QUALIFIER_LIMIT} Qualifiers needs a known base and slice, a comparator, and a threshold between 0 and 1.`,
              },
            },
          });
          return;
        }
        await route.fulfill({
          json: {
            success: true,
            ...previewTarget(
              {
                opponent: body.opponent,
                qualifiers: body.qualifiers.map(toStored),
                note: body.note || '',
                conditions: canonicalFixtureConditions(body.conditions),
                stat_preferences: body.stat_preferences ?? null,
              },
              season,
            ),
          },
        });
        return;
      }

      // Every cached Target backtest in one read, in list order, from the same
      // composition the single route serves; a Target the single route has not
      // read yet is uncached. Not a Target with the id "backtests". Like every
      // account route it refuses a missing bearer.
      if (url.pathname === '/api/user/targets/backtests' && method === 'GET') {
        if (request.headers().authorization !== 'Bearer courtai-e2e-token') {
          await route.fulfill({
            status: 401,
            json: {
              error: { code: 'authentication_required', message: 'Authentication required.' },
            },
          });
          return;
        }
        const season = url.searchParams.get('season') ?? undefined;
        const refusal = seasonRefusal(season);
        if (refusal) {
          await route.fulfill(refusal);
          return;
        }
        await route.fulfill({
          json: {
            success: true,
            ...seasonMetadata(season),
            backtests: targets.map((target) =>
              cachedBacktests.has(backtestCacheKey(target, season))
                ? { target_id: target.id, status: 'ok', backtest: backtestTarget(target, season) }
                : { target_id: target.id, status: 'uncached' },
            ),
          },
        });
        return;
      }

      // The season-to-date backtest of one Target, not a Target whose id ends
      // in "/backtest".
      const backtestId = targetId?.match(/^(.+)\/backtest$/)?.[1];
      if (backtestId !== undefined && method === 'GET') {
        const target = targets.find((item) => String(item.id) === backtestId);
        if (!target) {
          await route.fulfill({
            status: 404,
            json: { error: { code: 'resource_not_found', message: 'Target not found.' } },
          });
          return;
        }
        const season = url.searchParams.get('season') ?? undefined;
        const refusal = seasonRefusal(season);
        if (refusal) {
          await route.fulfill(refusal);
          return;
        }
        cachedBacktests.add(backtestCacheKey(target, season));
        await route.fulfill({ json: { success: true, ...backtestTarget(target, season) } });
        return;
      }

      if (url.pathname === '/api/user/targets' && method === 'GET') {
        await route.fulfill({ json: { success: true, targets } });
        return;
      }

      if (
        (method === 'POST' || method === 'PATCH') &&
        !validFixtureConditions(body.conditions, body.opponent || targets[index]?.opponent)
      ) {
        await route.fulfill({
          status: 400,
          json: { error: { code: 'invalid_input', message: 'Invalid Conditions.' } },
        });
        return;
      }

      if (method === 'POST') {
        const qualifiers = body.qualifiers.map(toStored);
        if (
          targets.some(
            (item) =>
              item.opponent === body.opponent &&
              canonicalQualifiers(item.qualifiers) === canonicalQualifiers(qualifiers),
          )
        ) {
          await conflict(`You already have that Target for ${body.opponent}.`);
          return;
        }
        if (targets.length >= TARGET_LIMIT) {
          await conflict(`You have reached the limit of ${TARGET_LIMIT} Targets.`);
          return;
        }
        nextTargetId += 1;
        const created = {
          id: nextTargetId,
          opponent: body.opponent,
          qualifiers,
          note: body.note || '',
          conditions: canonicalFixtureConditions(body.conditions),
          stat_preferences: body.stat_preferences ?? null,
          created_at: '2026-04-13T00:10:00Z',
        };
        // Newest-first is the list's contract, as it is for Saved Filter Sets.
        targets.unshift({ ...created, title: backendTargetTitle(created) });
        await route.fulfill({ status: 201, json: { success: true, target: targets[0] } });
        return;
      }

      // A Target another session already deleted is gone for this one too, and
      // splicing at -1 would quietly remove the oldest Target instead.
      if (index === -1) {
        await route.fulfill({
          status: 404,
          json: { error: { code: 'resource_not_found', message: 'Target not found.' } },
        });
        return;
      }

      if (method === 'PATCH') {
        // Only the Qualifiers and the note move; the title follows the
        // Qualifiers because it is derived from them.
        const updated = {
          ...targets[index],
          ...(body.qualifiers !== undefined ? { qualifiers: body.qualifiers.map(toStored) } : {}),
          ...(body.note !== undefined ? { note: body.note || '' } : {}),
          ...(body.conditions !== undefined
            ? { conditions: canonicalFixtureConditions(body.conditions) }
            : {}),
          ...(body.stat_preferences !== undefined
            ? { stat_preferences: body.stat_preferences }
            : {}),
        };
        targets[index] = { ...updated, title: backendTargetTitle(updated) };
        await route.fulfill({ json: { success: true, target: targets[index] } });
        return;
      }

      if (method === 'DELETE') {
        targets.splice(index, 1);
        await route.fulfill({ json: { success: true, message: 'Target deleted' } });
        return;
      }
    }

    if (url.pathname === '/api/players/next-opponent') {
      const season = url.searchParams.get('season') ?? undefined;
      // Any offered season reads; the backend refuses only an unoffered one.
      if (season !== undefined && !/^\d{4}-\d{2}$/.test(season)) {
        await route.fulfill(invalidSeasonResponse);
        return;
      }
      if (season !== undefined && !SEASONS.seasons.includes(season)) {
        const { error } = seasonUnavailableResponse.json;
        await route.fulfill({
          ...seasonUnavailableResponse,
          json: {
            error: {
              ...error,
              message: `The ${season} season is unavailable.`,
              details: { ...error.details, season },
            },
          },
        });
        return;
      }
      await route.fulfill({
        json: {
          next_game: null,
          opponent_ranks: [],
          ...(season && {
            season_context: { selected_season: season, published_season: PUBLISHED_SEASON },
          }),
        },
      });
      return;
    }

    if (url.pathname === '/api/players') {
      await route.fulfill({ json: ['LeBron James', 'Stephen Curry', 'Kevin Durant'] });
      return;
    }

    if (url.pathname === '/api/teams') {
      await route.fulfill({ json: ['Atlanta Hawks', 'Dallas Mavericks'] });
      return;
    }

    if (url.pathname === '/api/nl-query') {
      // "Ball" names two players, so the parser asks instead of choosing; the
      // main player is left null and the Filter Set holds back (statsplus#264).
      // "Williams" is long enough to overflow a phone: 14 Williamses, plus a
      // with and a without reference.
      if (/\bwilliams\b/i.test(request.postDataJSON()?.query ?? '')) {
        const pair = (text, role, names) => ({
          role,
          text,
          candidates: names.map((name, i) => ({ name, team: i ? 'CLE' : 'CHA' })),
        });
        await route.fulfill({
          json: {
            player_name: null,
            confidence: 0.9,
            player_choices: [
              pair(
                'Williams',
                'main',
                Array.from({ length: 14 }, (_, i) => `Player ${i + 1} Williams`),
              ),
              pair('Ball', 'with', ['LaMelo Ball', 'Lonzo Ball']),
              pair('Davis', 'without', ['Anthony Davis', 'Terence Davis']),
            ],
          },
        });
        return;
      }
      if (/\bball\b/i.test(request.postDataJSON()?.query ?? '')) {
        await route.fulfill({
          json: {
            player_name: null,
            game_count: 10,
            confidence: 0.9,
            player_choices: [
              {
                role: 'main',
                text: 'Ball',
                candidates: [
                  { name: 'LaMelo Ball', team: 'CHA' },
                  { name: 'Lonzo Ball', team: 'CLE' },
                ],
              },
            ],
          },
        });
        return;
      }
      if (/\bagainst the hawks\b/i.test(request.postDataJSON()?.query ?? '')) {
        await route.fulfill({
          json: { player_name: 'LeBron James', opponent_tricode: 'ATL', confidence: 0.96 },
        });
        return;
      }
      await route.fulfill({
        json: {
          player_name: 'LeBron James',
          game_count: 10,
          opponent_tricode: null,
          confidence: 0.96,
        },
      });
      return;
    }

    // Defense by position (crf04/statsplus#638) as the Published Season
    // answers it: three groups, and no depth labels before 2026-27.
    if (url.pathname === '/api/teams/position-defense') {
      const split = url.searchParams.get('split') ?? 'group';
      const season = url.searchParams.get('season') ?? PUBLISHED_SEASON;
      const answer = { season, split, as_of: '2026-01-14', provenance: {} };
      if (split !== 'group') {
        await route.fulfill({
          json: {
            ...answer,
            status: 'unavailable',
            reason: 'labels_not_collected',
            rows: [],
            players: {},
          },
        });
        return;
      }
      const vsExpected = { Guard: 0.06, Wing: -0.04, Big: 0.15, All: 0.03 };
      await route.fulfill({
        json: {
          ...answer,
          status: 'ok',
          reason: null,
          players: { 2544: 'Wing' },
          rows: Object.entries(vsExpected).flatMap(([position, value]) =>
            ['PTS', 'REB', 'AST', '3PM'].map((stat) => ({
              position,
              stat,
              teams: ['BOS', 'LAL'].map((tricode, index) => ({
                tricode,
                games: 40,
                allowed_per_game: 12.5,
                vs_expected: index ? -value : value,
                rank: index ? 8 : 24,
              })),
            })),
          ),
        },
      });
      return;
    }

    if (url.pathname === '/api/games/seasons') {
      await route.fulfill({ json: SEASONS });
      return;
    }

    if (url.pathname === '/api/games/matchup') {
      const gameId = url.searchParams.get('game_id');
      await route.fulfill({
        json: gameId === HISTORICAL_GAME_ID ? historicalMatchupPayload : matchupPayload,
      });
      return;
    }

    if (url.pathname === '/api/games/matchup/selection') {
      const gameId = url.searchParams.get('game_id');
      const playerId = url.searchParams.get('player_id');
      const payloadsByGame = {
        [matchupPayload.game.game_id]: {
          2544: selectionPayload,
          1630559: austinSelectionPayload,
        },
        // A canonical game-log participant is selectable with no Player Pool.
        [HISTORICAL_GAME_ID]: { 202695: historicalSelectionPayload },
      };
      const payloads = payloadsByGame[gameId];
      if (!payloads || !payloads[playerId]) {
        await route.fulfill({ status: 404, json: { error: { code: 'resource_not_found' } } });
        return;
      }
      await route.fulfill({ json: payloads[playerId] });
      return;
    }

    if (url.pathname === '/api/matchups/unscheduled') {
      const opponent = url.searchParams.get('opponent');
      if (!/^[A-Z]{3}$/.test(opponent || '') || !url.searchParams.get('player_name')) {
        await route.fulfill({ status: 400, json: { error: { code: 'invalid_input' } } });
        return;
      }
      await route.fulfill({
        json: unscheduledMatchupPayload(
          url.searchParams.get('player_name'),
          opponent,
          url.searchParams.get('season'),
        ),
      });
      return;
    }

    if (url.pathname === '/api/teams/stats') {
      const category = url.searchParams.get('category');
      if (category === 'Shooting Type') {
        await route.fulfill({
          json: ['Catch and Shoot', 'Pullups', 'Less Than 10 ft'].map((ShootingType) => ({
            ShootingType,
            FGA: 10,
            FGA_RANK: 30,
            FGA_vs_avg_pct: 60,
            FG2A: 2,
            FG2A_RANK: 1,
            FG3A: 8,
            FG3A_RANK: 30,
            PTS: 20,
            PTS_RANK: 10,
            PTS_vs_avg_pct: -10,
          })),
        });
        return;
      }
      if (category === 'Zone Shooting') {
        await route.fulfill({
          json: Object.fromEntries(
            [
              'Restricted Area',
              'In The Paint (Non-RA)',
              'Mid-Range',
              'Corner 3',
              'Above the Break 3',
            ].flatMap((zone) => [
              [`${zone}_OPP_FGA`, 20],
              [`${zone}_OPP_FGA_RANK`, 8],
              [`${zone}_OPP_FGA_vs_avg_pct`, -12],
            ]),
          ),
        });
        return;
      }
      if (category === 'Assists') {
        await route.fulfill({
          json: Object.fromEntries(
            [
              'Arc3Assists',
              'Corner3Assists',
              'AtRimAssists',
              'ShortMidRangeAssists',
              'LongMidRangeAssists',
            ].flatMap((key) => [
              [key, 1.2],
              [`${key}_RANK`, 25],
            ]),
          ),
        });
        return;
      }
      if (url.searchParams.get('category') === 'Playtype Points') {
        await route.fulfill({
          json: Object.fromEntries(
            [
              'Transition',
              'Isolation',
              'PRBallHandler',
              'PRRollMan',
              'Spotup',
              'Cut',
              'Handoff',
              'OffScreen',
              'Postup',
              'OffRebound',
              'Misc',
            ].flatMap((key) => [
              [key, 28],
              [`${key}_RANK`, 12],
              [`${key}_vs_avg_pct`, -5.1],
            ]),
          ),
        });
        return;
      }
      await route.fulfill({ json: traditionalTeamStats });
      return;
    }

    await route.fulfill({ status: 501, json: { error: `Unhandled E2E route: ${url.pathname}` } });
  });
};
