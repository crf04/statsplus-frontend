import { apiClient } from '../config';
import { closingPoolSlatePayload } from '../slateClosingPoolFixture';
import { payload } from './matchupPayloadFixture';
import backendMixedTraditional from './backendMixedTraditionalPayload.json';
import shotTypeOverallRows from './shotTypeOverallRowsPayload.json';
import { decodeMatchup, decodeMatchupSelection, fetchMatchupSelection } from './matchupApi';

jest.mock('../config', () => ({
  apiClient: { get: jest.fn() },
  getApiUrl: jest.fn(() => '/api/games/matchup/selection'),
}));

test('decodes both delivered windows and preserves relative values', () => {
  const matchup = decodeMatchup(payload);

  expect(matchup.teams[0].defenseSheet.playTypes[0]).toEqual(
    expect.objectContaining({
      markets: ['PTS', 'PA', 'PR', 'PRA'],
      season: expect.objectContaining({ allowedPer48: 18.4, sigmaDeviation: 1.4 }),
      last15: expect.objectContaining({ percentVsLeagueAverage: -8 }),
    }),
  );
  expect(matchup.players[0]).toEqual(
    expect.objectContaining({
      id: 2544,
      postedMarkets: ['PTS', 'FGA'],
      provenance: { prizepicks: ['PTS', 'FGA'], underdog: ['PTS'] },
      scores: expect.objectContaining({
        PTS: expect.objectContaining({
          season: expect.objectContaining({ blend: { value: 0.12, thin: false } }),
        }),
      }),
    }),
  );
  expect(matchup.players[0].dietShares.playTypes[0]).toEqual({
    key: 'Transition',
    season: {
      share: 0.19,
      volume: 102,
      gamesPlayed: 20,
      volumeUnit: 'possessions',
      volumePerGame: 5.1,
      leagueAverageShare: 0.09,
      sigmaDeviation: 1.3,
    },
  });
  expect(matchup.game).toEqual(
    expect.objectContaining({
      gameId: '0022500584',
      away: expect.objectContaining({ tricode: 'LAL' }),
    }),
  );
  expect(matchup.teams[0].defensiveColumns.OPP_TOV.season).toEqual({
    per48: 14.2,
    percentVsLeagueAverage: 8,
  });
  expect(matchup.league.defenseSheet.playTypes[0]).toEqual({
    key: 'Transition:PTS',
    sliceKey: 'Transition',
    season: { averageAllowedPer48: 16.4, sigma: 1.4 },
    last15: { averageAllowedPer48: 16.2, sigma: 1.2 },
  });
});

test('accepts clarified freshness with derived schedule and provider-only pool timestamps', () => {
  const candidate = {
    ...payload,
    freshness: {
      ...payload.freshness,
      schedule: { retrieved_at: '2026-01-15T10:00:00Z' },
      pool: {
        providers: {
          prizepicks: { status: 'fresh', retrieved_at: '2026-01-15T11:50:00Z' },
          underdog: { status: 'missing', retrieved_at: null },
        },
      },
    },
  };

  expect(decodeMatchup(candidate).freshness).toEqual(
    expect.objectContaining({
      schedule: expect.objectContaining({ status: expect.stringMatching(/fresh|stale/) }),
      pool: expect.objectContaining({ status: 'partial', retrievedAt: '2026-01-15T11:50:00.000Z' }),
    }),
  );
});

test('decodes a partial pool the backend reports for the slate', () => {
  const candidate = {
    ...payload,
    freshness: {
      ...payload.freshness,
      pool: {
        status: 'partial',
        retrieved_at: '2026-10-20T20:43:59Z',
        providers: {
          underdog: { status: 'fresh', retrieved_at: '2026-10-20T20:44:01Z' },
          dabble: { status: 'fresh', retrieved_at: '2026-10-20T20:43:59Z' },
        },
      },
    },
  };

  expect(decodeMatchup(candidate).freshness.pool).toEqual({
    status: 'partial',
    retrievedAt: '2026-10-20T20:43:59.000Z',
    providers: [
      { name: 'underdog', status: 'fresh', retrievedAt: '2026-10-20T20:44:01.000Z' },
      { name: 'dabble', status: 'fresh', retrievedAt: '2026-10-20T20:43:59.000Z' },
    ],
  });
});

test('decodes the closing pool the backend reports once every game has tipped', () => {
  const candidate = {
    ...payload,
    freshness: {
      ...payload.freshness,
      pool: closingPoolSlatePayload.freshness.pool,
    },
  };

  expect(decodeMatchup(candidate).freshness.pool).toEqual({
    status: 'closing',
    retrievedAt: '2026-10-16T04:05:12.213Z',
    providers: [
      { name: 'dabble', status: 'closing', retrievedAt: '2026-10-16T04:05:12.213Z' },
      { name: 'kalshi', status: 'missing', retrievedAt: null },
      { name: 'novig', status: 'closing', retrievedAt: '2026-10-19T10:22:27.107Z' },
      { name: 'polymarket', status: 'closing', retrievedAt: '2026-10-20T18:54:24.833Z' },
      { name: 'prizepicks', status: 'missing', retrievedAt: null },
      { name: 'underdog', status: 'closing', retrievedAt: '2026-10-20T18:54:26.472Z' },
    ],
  });
});

test('decodes a pool whose providers are closing, live and missing as partial', () => {
  const candidate = {
    ...payload,
    freshness: {
      ...payload.freshness,
      pool: {
        state: 'live',
        retrieved_at: '2026-10-20T22:40:00Z',
        providers: {
          dabble: { status: 'closing', retrieved_at: '2026-10-20T18:50:00Z' },
          underdog: { status: 'fresh', retrieved_at: '2026-10-20T22:40:00Z' },
          kalshi: { status: 'missing', retrieved_at: null },
        },
      },
    },
  };

  expect(decodeMatchup(candidate).freshness.pool).toEqual(
    expect.objectContaining({ status: 'partial', retrievedAt: '2026-10-20T22:40:00.000Z' }),
  );
});

test('strictly decodes injury identities and enforces the v1 team envelope', () => {
  const injuryPayload = JSON.parse(JSON.stringify(payload));
  injuryPayload.injuries = {
    ...injuryPayload.injuries,
    status: 'fresh',
    unavailable_reason: null,
    retrieved_at: '2026-01-15T11:55:00Z',
    teams: [
      {
        team_id: 1,
        tricode: 'LAL',
        submission_state: 'unknown',
        entries: [
          {
            entry_id: 'injury-1',
            source_player_id: 'source-1',
            canonical_player_id: 2544,
            source_player_name: 'LeBron James',
            team_id: 1,
            tricode: 'LAL',
            canonical_status: 'Questionable',
            raw_status: 'Questionable',
            reason: 'Left ankle soreness',
            source_url: 'https://example.com/injury-1',
          },
        ],
      },
      { team_id: 2, tricode: 'BOS', submission_state: 'unknown', entries: [] },
    ],
  };
  injuryPayload.freshness.injuries = {
    status: 'fresh',
    retrieved_at: '2026-01-15T11:55:00Z',
  };
  expect(decodeMatchup(injuryPayload).injuries.teams[0].entries[0]).toEqual(
    expect.objectContaining({ sourcePlayerId: 'source-1', playerId: 2544, teamId: 1 }),
  );

  const wrongTeam = JSON.parse(JSON.stringify(injuryPayload));
  wrongTeam.injuries.teams[0].entries[0].team_id = 2;
  expect(() => decodeMatchup(wrongTeam)).toThrow('invalid response');
  const inventedSubmission = JSON.parse(JSON.stringify(injuryPayload));
  inventedSubmission.injuries.teams[0].submission_state = 'submitted';
  expect(() => decodeMatchup(inventedSubmission)).toThrow('invalid response');
  const missingSourceId = JSON.parse(JSON.stringify(injuryPayload));
  delete missingSourceId.injuries.teams[0].entries[0].source_player_id;
  expect(() => decodeMatchup(missingSourceId)).toThrow('invalid response');
});

test('accepts unavailable injuries with an honest empty team envelope', () => {
  const unavailable = {
    ...payload,
    injuries: { ...payload.injuries, teams: [] },
  };
  expect(decodeMatchup(unavailable).injuries).toEqual(
    expect.objectContaining({
      status: 'unavailable',
      unavailableReason: 'permission_required',
      teams: [],
    }),
  );

  const staleWithoutTeams = {
    ...payload,
    injuries: {
      ...payload.injuries,
      status: 'stale',
      unavailable_reason: null,
      retrieved_at: '2026-01-15T11:00:00Z',
      teams: [],
    },
  };
  expect(() => decodeMatchup(staleWithoutTeams)).toThrow('invalid response');

  const missingReason = JSON.parse(JSON.stringify(unavailable));
  delete missingReason.injuries.unavailable_reason;
  expect(() => decodeMatchup(missingReason)).toThrow('invalid response');
  const unavailableWithoutReason = JSON.parse(JSON.stringify(unavailable));
  unavailableWithoutReason.injuries.unavailable_reason = null;
  expect(() => decodeMatchup(unavailableWithoutReason)).toThrow('invalid response');
});

test('accepts league taxonomy rows that neither matchup team happens to use', () => {
  const extraLeagueRow = {
    ...payload,
    league: {
      ...payload.league,
      defense_sheet: {
        ...payload.league.defense_sheet,
        play_types: [
          ...payload.league.defense_sheet.play_types,
          {
            key: 'Handoff:PTS',
            season: { average_allowed_per_48: 7.2, sigma: 0.7 },
            last_15: { average_allowed_per_48: 7.4, sigma: 0.8 },
          },
        ],
      },
    },
  };
  expect(decodeMatchup(extraLeagueRow).league.defenseSheet.playTypes).toEqual(
    expect.arrayContaining([expect.objectContaining({ key: 'Handoff:PTS', sliceKey: 'Handoff' })]),
  );
});

test('ignores undisplayed additive rows from backend-projected Bases', () => {
  const candidate = JSON.parse(JSON.stringify(payload));
  const leagueWindow = { average_allowed_per_48: 7.2, sigma: 0.7 };
  const teamWindow = {
    allowed_per_48: 7.8,
    percent_vs_league_average: 8,
    sigma_deviation: 0.8,
    rank: 22,
  };
  const extras = [
    {
      base: 'traditional',
      league: { key: 'OPP_PF', season: leagueWindow, last_15: leagueWindow },
      team: {
        key: 'OPP_PF',
        label: 'Opponent fouls',
        markets: [],
        season: teamWindow,
        last_15: teamWindow,
      },
    },
    {
      base: 'assist_locations',
      league: { key: 'Assists', season: leagueWindow, last_15: leagueWindow },
      team: {
        key: 'Assists',
        label: 'Assists',
        markets: ['AST'],
        season: teamWindow,
        last_15: teamWindow,
      },
    },
    {
      base: 'play_types',
      league: { key: 'Backcourt:PTS', season: leagueWindow, last_15: leagueWindow },
      team: {
        key: 'Backcourt:PTS',
        label: 'Backcourt PTS',
        markets: ['PTS'],
        season: teamWindow,
        last_15: teamWindow,
      },
    },
    {
      base: 'play_types',
      league: { key: 'Misc:PTS', season: leagueWindow, last_15: leagueWindow },
      team: {
        key: 'Misc:PTS',
        label: 'Misc PTS',
        markets: ['PTS', 'PA', 'PR', 'PRA'],
        season: teamWindow,
        last_15: teamWindow,
      },
    },
  ];
  extras.forEach(({ base, league, team }) => {
    candidate.league.defense_sheet[base].push(league);
    candidate.teams[0].defense_sheet[base].push(team);
  });

  const decoded = decodeMatchup(candidate);
  expect(decoded.league.defenseSheet.traditional.map((row) => row.key)).not.toContain('OPP_PF');
  expect(decoded.league.defenseSheet.assistLocations.map((row) => row.key)).not.toContain(
    'Assists',
  );
  expect(decoded.league.defenseSheet.playTypes.map((row) => row.key)).not.toContain(
    'Backcourt:PTS',
  );
  expect(decoded.league.defenseSheet.playTypes.map((row) => row.key)).not.toContain('Misc:PTS');
  expect(decoded.teams[0].defenseSheet.traditional.map((row) => row.key)).not.toContain('OPP_PF');
  expect(decoded.teams[0].defenseSheet.assistLocations.map((row) => row.key)).not.toContain(
    'Assists',
  );
  expect(decoded.teams[0].defenseSheet.playTypes.map((row) => row.key)).not.toContain(
    'Backcourt:PTS',
  );
  expect(decoded.teams[0].defenseSheet.playTypes.map((row) => row.key)).not.toContain('Misc:PTS');
});

test.each([
  ['a malformed suffix on a recognized play type', 'play_types', 'Transition:PPP'],
  ['an undisplayed shot zone', 'shot_zones', 'Backcourt:FGA'],
  ['an undisplayed shot type', 'shot_types', 'Floaters:FG2A'],
])('rejects %s', (_label, base, key) => {
  const candidate = JSON.parse(JSON.stringify(payload));
  candidate.league.defense_sheet[base] = [
    {
      key,
      season: { average_allowed_per_48: 10, sigma: 1 },
      last_15: { average_allowed_per_48: 10, sigma: 1 },
    },
  ];
  expect(() => decodeMatchup(candidate)).toThrow('invalid response');
});

test('rejects malformed markets on a recognized additive-Base row', () => {
  const candidate = JSON.parse(JSON.stringify(payload));
  candidate.teams[0].defense_sheet.play_types[0].markets = ['PTS'];
  expect(() => decodeMatchup(candidate)).toThrow('invalid response');
});

// [base, key, retired points-only list, today's list, the statsplus#407 list]
const SHOT_MAKE_MARKETS = [
  [
    'shot_zones',
    'Restricted Area:FGM',
    ['PTS'],
    ['PTS', 'PA', 'PR', 'PRA'],
    ['PTS', 'FGM', 'FG2M', 'PA', 'PR', 'PRA'],
  ],
  [
    'shot_zones',
    'Mid-Range:FGM',
    ['PTS'],
    ['PTS', 'PA', 'PR', 'PRA'],
    ['PTS', 'FGM', 'FG2M', 'PA', 'PR', 'PRA'],
  ],
  [
    'shot_zones',
    'Corner 3:FGM',
    ['PTS', '3PM'],
    ['PTS', '3PM', 'PA', 'PR', 'PRA'],
    ['PTS', '3PM', 'FGM', 'PA', 'PR', 'PRA'],
  ],
  [
    'shot_types',
    'Pullups:FG2M',
    ['PTS'],
    ['PTS', 'PA', 'PR', 'PRA'],
    ['PTS', 'FGM', 'FG2M', 'PA', 'PR', 'PRA'],
  ],
  [
    'shot_types',
    'Catch and Shoot:FG3M',
    ['3PM', 'PTS'],
    ['3PM', 'PTS', 'PA', 'PR', 'PRA'],
    ['3PM', 'PTS', 'FGM', 'PA', 'PR', 'PRA'],
  ],
];

const withShotRow = (base, key, markets) => {
  const candidate = JSON.parse(JSON.stringify(payload));
  candidate.league.defense_sheet[base] = [
    {
      key,
      season: { average_allowed_per_48: 30, sigma: 2 },
      last_15: { average_allowed_per_48: 29, sigma: 1.8 },
    },
  ];
  candidate.teams[0].defense_sheet[base] = [
    {
      key,
      label: key,
      markets,
      season: { allowed_per_48: 32, percent_vs_league_average: 7, sigma_deviation: 1.2, rank: 24 },
      last_15: { allowed_per_48: 31, percent_vs_league_average: 6, sigma_deviation: 1.1, rank: 22 },
    },
  ];
  return candidate;
};

describe.each(SHOT_MAKE_MARKETS)(
  'shot make row %s %s',
  (base, key, retired, today, scoreCoverage) => {
    const decodedMarkets = (markets) => {
      const camel = base === 'shot_zones' ? 'shotZones' : 'shotTypes';
      return decodeMatchup(withShotRow(base, key, markets)).teams[0].defenseSheet[camel][0].markets;
    };

    test('decodes today’s list and the statsplus#407 list, and rejects the points-only list', () => {
      expect(decodedMarkets(today)).toEqual(today);
      expect(decodedMarkets(scoreCoverage)).toEqual(scoreCoverage);
      expect(() => decodeMatchup(withShotRow(base, key, retired))).toThrow('invalid response');
    });

    test('rejects a list whose elements only join to an accepted one', () => {
      for (const accepted of [today, scoreCoverage]) {
        const merged = [`${accepted[0]},${accepted[1]}`, ...accepted.slice(2)];
        expect(() => decodeMatchup(withShotRow(base, key, merged))).toThrow('invalid response');
        expect(() => decodeMatchup(withShotRow(base, key, [accepted.join()]))).toThrow(
          'invalid response',
        );
      }
    });

    test('rejects any third list', () => {
      for (const accepted of [today, scoreCoverage]) {
        const reordered = [...accepted].reverse();
        const withoutPra = accepted.filter((market) => market !== 'PRA');
        const withExtra = [...accepted, 'REB'];
        for (const markets of [reordered, withoutPra, withExtra, []]) {
          expect(() => decodeMatchup(withShotRow(base, key, markets))).toThrow('invalid response');
        }
      }
    });
  },
);

test('accepts FG2M only on two-point make rows', () => {
  for (const [base, key] of [
    ['shot_zones', 'Corner 3:FGM'],
    ['shot_types', 'Catch and Shoot:FG3M'],
  ]) {
    expect(() =>
      decodeMatchup(withShotRow(base, key, ['PTS', 'FGM', 'FG2M', 'PA', 'PR', 'PRA'])),
    ).toThrow('invalid response');
  }
});

test('keeps attempt rows exact: a combo list on an FGA row is rejected', () => {
  expect(() =>
    decodeMatchup(withShotRow('shot_zones', 'Restricted Area:FGA', ['FGA', 'FG2A', 'PRA'])),
  ).toThrow('invalid response');
  for (const markets of [
    ['FGA', 'FG2A', 'PRA'],
    ['FGA', 'FG2A', 'PA', 'PR', 'PRA'],
  ]) {
    expect(() => decodeMatchup(withShotRow('shot_types', 'Pullups:FG2A', markets))).toThrow(
      'invalid response',
    );
  }
});

test('derives canonical governed Diet slice identities from backend sheet row keys', () => {
  const candidate = JSON.parse(JSON.stringify(payload));
  candidate.league.defense_sheet.play_types[0].key = 'Transition:PTS';
  candidate.teams[0].defense_sheet.play_types[0].key = 'Transition:PTS';
  candidate.teams[0].defense_sheet.play_types[0].label = 'Transition PTS';
  candidate.teams[0].defense_sheet.play_types[0].markets = ['PTS', 'PA', 'PR', 'PRA'];
  candidate.league.defense_sheet.shot_zones = [
    {
      key: 'Restricted Area:FGA',
      season: { average_allowed_per_48: 30, sigma: 2 },
      last_15: { average_allowed_per_48: 29, sigma: 1.8 },
    },
  ];
  candidate.teams[0].defense_sheet.shot_zones = [
    {
      key: 'Restricted Area:FGA',
      label: 'Restricted Area FGA',
      markets: ['FGA', 'FG2A'],
      season: {
        allowed_per_48: 32,
        percent_vs_league_average: 7,
        sigma_deviation: 1.2,
        rank: 24,
      },
      last_15: {
        allowed_per_48: 31,
        percent_vs_league_average: 6,
        sigma_deviation: 1.1,
        rank: 22,
      },
    },
  ];
  candidate.league.defense_sheet.shot_types = [
    {
      key: 'Catch and Shoot:FG3A',
      season: { average_allowed_per_48: 7, sigma: 1 },
      last_15: { average_allowed_per_48: 6.8, sigma: 0.9 },
    },
  ];
  candidate.teams[0].defense_sheet.shot_types = [
    {
      key: 'Catch and Shoot:FG3A',
      label: 'Catch and Shoot FG3A',
      markets: ['FGA', 'FG3A'],
      season: {
        allowed_per_48: 8,
        percent_vs_league_average: 14,
        sigma_deviation: 1.4,
        rank: 27,
      },
      last_15: {
        allowed_per_48: 7.7,
        percent_vs_league_average: 13,
        sigma_deviation: 1.3,
        rank: 26,
      },
    },
  ];
  candidate.league.defense_sheet.assist_locations = [
    {
      key: 'AtRimAssists',
      season: { average_allowed_per_48: 10, sigma: 0.8 },
      last_15: { average_allowed_per_48: 9.8, sigma: 0.7 },
    },
  ];
  candidate.teams[0].defense_sheet.assist_locations = [
    {
      key: 'AtRimAssists',
      label: 'AtRimAssists',
      markets: ['AST', 'PA', 'RA', 'PRA'],
      season: {
        allowed_per_48: 12,
        percent_vs_league_average: 13,
        sigma_deviation: 1.5,
        rank: 28,
      },
      last_15: {
        allowed_per_48: 11,
        percent_vs_league_average: 9,
        sigma_deviation: 1.1,
        rank: 24,
      },
    },
  ];

  const decoded = decodeMatchup(candidate);
  expect(decoded.teams[0].defenseSheet.playTypes[0].sliceKey).toBe('Transition');
  expect(decoded.teams[0].defenseSheet.shotZones[0].sliceKey).toBe('Restricted Area');
  expect(decoded.teams[0].defenseSheet.shotTypes[0].sliceKey).toBe('Catch and Shoot');
  expect(decoded.teams[0].defenseSheet.assistLocations[0].sliceKey).toBe('AtRimAssists');
  expect(decoded.league.defenseSheet.shotZones[0].sliceKey).toBe('Restricted Area');
  expect(decoded.league.defenseSheet.shotTypes[0].sliceKey).toBe('Catch and Shoot');
});

test.each([
  ['an ungoverned slice', 'Paint:FGA'],
  ['a missing stat suffix', 'Restricted Area'],
  ['a stat outside the Base taxonomy', 'Restricted Area:FG3A'],
])('rejects %s instead of guessing a sheet slice identity', (_label, key) => {
  const candidate = JSON.parse(JSON.stringify(payload));
  candidate.league.defense_sheet.shot_zones = [
    {
      key,
      season: { average_allowed_per_48: 30, sigma: 2 },
      last_15: { average_allowed_per_48: 29, sigma: 1.8 },
    },
  ];
  candidate.teams[0].defense_sheet.shot_zones = [
    {
      key,
      label: key,
      markets: ['FGA', 'FG2A'],
      season: {
        allowed_per_48: 32,
        percent_vs_league_average: 7,
        sigma_deviation: 1.2,
        rank: 24,
      },
      last_15: {
        allowed_per_48: 31,
        percent_vs_league_average: 6,
        sigma_deviation: 1.1,
        rank: 22,
      },
    },
  ];
  expect(() => decodeMatchup(candidate)).toThrow('invalid response');
});

test('rejects a sheet row whose markets do not match its governed slice and stat', () => {
  const candidate = JSON.parse(JSON.stringify(payload));
  candidate.league.defense_sheet.shot_zones = [
    {
      key: 'Restricted Area:FGA',
      season: { average_allowed_per_48: 30, sigma: 2 },
      last_15: { average_allowed_per_48: 29, sigma: 1.8 },
    },
  ];
  candidate.teams[0].defense_sheet.shot_zones = [
    {
      key: 'Restricted Area:FGA',
      label: 'Restricted Area FGA',
      markets: ['FGA', 'FG3A'],
      season: {
        allowed_per_48: 32,
        percent_vs_league_average: 7,
        sigma_deviation: 1.2,
        rank: 24,
      },
      last_15: {
        allowed_per_48: 31,
        percent_vs_league_average: 6,
        sigma_deviation: 1.1,
        rank: 22,
      },
    },
  ];
  expect(() => decodeMatchup(candidate)).toThrow('invalid response');
});

test('decodes Season-only Diet Shares and an unavailable team window without substitution', () => {
  const candidate = JSON.parse(JSON.stringify(payload));
  candidate.league.surface_availability = Object.fromEntries(
    ['play_types', 'shot_zones', 'shot_types', 'assist_locations', 'traditional'].map((base) => [
      base,
      {
        season: { status: 'available', unavailable_reason: null },
        last_15:
          base === 'play_types'
            ? { status: 'unavailable', unavailable_reason: 'provider_unsupported' }
            : { status: 'available', unavailable_reason: null },
      },
    ]),
  );
  candidate.league.defense_sheet.play_types[0].last_15 = null;
  candidate.teams[0].defense_sheet.play_types[0].last_15 = null;
  candidate.players[0].season_scoring = null;
  candidate.players[0].diet_shares = {
    play_types: [
      {
        key: 'Transition',
        season: {
          share: 0.19,
          volume: 95,
          games_played: 20,
          volume_unit: 'possessions',
          // Baseline population smaller than 2 players reports nulls.
          league_average_share: null,
          sigma_deviation: null,
        },
      },
    ],
    shot_zones: [],
    shot_types: [],
    assist_locations: [],
  };

  const decoded = decodeMatchup(candidate);
  expect(decoded.league.surfaceAvailability.playTypes.last15).toEqual({
    status: 'unavailable',
    unavailableReason: 'provider_unsupported',
  });
  expect(decoded.league.defenseSheet.playTypes[0].last15).toBeNull();
  expect(decoded.teams[0].defenseSheet.playTypes[0].last15).toBeNull();
  expect(decoded.players[0].seasonScoring).toBeNull();
  expect(decoded.players[0].dietShares.playTypes[0]).toEqual({
    key: 'Transition',
    season: {
      share: 0.19,
      volume: 95,
      gamesPlayed: 20,
      volumeUnit: 'possessions',
      volumePerGame: 4.75,
      leagueAverageShare: null,
      sigmaDeviation: null,
    },
  });
});

test('decodes a shot type Diet Share with its twos and threes, and a missing split as none', () => {
  const candidate = JSON.parse(JSON.stringify(payload));
  const season = (share, volume, leagueAverageShare, sigmaDeviation) => ({
    share,
    volume,
    games_played: 20,
    volume_unit: 'field_goal_attempts',
    league_average_share: leagueAverageShare,
    sigma_deviation: sigmaDeviation,
  });
  candidate.players[0].diet_shares = {
    play_types: [],
    shot_zones: [],
    shot_types: [
      {
        key: 'Pullups',
        season: {
          ...season(0.4, 160, 0.3, 1),
          shot_values: { 2: season(0.25, 100, 0.15, 2), 3: season(0.15, 60, 0.2, -0.5) },
        },
      },
      { key: 'Catch and Shoot', season: { ...season(0.2, 80, 0.2, 0), shot_values: null } },
      { key: 'Less Than 10 ft', season: season(0.3, 120, 0.3, 0) },
    ],
    assist_locations: [],
  };

  const [pullUps, catchAndShoot, underTen] =
    decodeMatchup(candidate).players[0].dietShares.shotTypes;
  expect(pullUps.season).toEqual({
    share: 0.4,
    volume: 160,
    gamesPlayed: 20,
    volumeUnit: 'field_goal_attempts',
    volumePerGame: 8,
    leagueAverageShare: 0.3,
    sigmaDeviation: 1,
    shotValues: {
      2: {
        share: 0.25,
        volume: 100,
        gamesPlayed: 20,
        volumeUnit: 'field_goal_attempts',
        volumePerGame: 5,
        leagueAverageShare: 0.15,
        sigmaDeviation: 2,
      },
      3: {
        share: 0.15,
        volume: 60,
        gamesPlayed: 20,
        volumeUnit: 'field_goal_attempts',
        volumePerGame: 3,
        leagueAverageShare: 0.2,
        sigmaDeviation: -0.5,
      },
    },
  });
  expect(catchAndShoot.season.shotValues).toBeNull();
  expect(underTen.season.shotValues).toBeNull();

  candidate.players[0].diet_shares.shot_types[0].season.shot_values = {
    2: season(0.25, 100, 0.15, 2),
  };
  expect(() => decodeMatchup(candidate)).toThrow();
});

const OPTIONAL_TRADITIONAL_ROWS = [
  ['OPP_REB', ['REB', 'PR', 'RA', 'PRA']],
  ['OPP_PTS', ['PTS', 'PA', 'PR', 'PRA']],
  ['OPP_AST', ['AST', 'PA', 'RA', 'PRA']],
  ['OPP_FGM', ['FGM']],
  ['OPP_FGA', ['FGA']],
  ['OPP_FG3M', ['3PM']],
  ['OPP_FG3A', ['FG3A']],
  ['OPP_FTM', ['FTM']],
  ['OPP_FTA', ['FTA']],
];
const withOptionalTraditionalRow = (key, markets, nullWindow, valueWindow) => {
  const candidate = JSON.parse(JSON.stringify(payload));
  candidate.league.defense_sheet.traditional = [
    { key, [nullWindow]: null, [valueWindow]: { average_allowed_per_48: 46, sigma: 1.4 } },
  ];
  candidate.teams.forEach((team) => {
    team.defense_sheet.traditional = [
      {
        key,
        label: key,
        markets,
        [nullWindow]: null,
        [valueWindow]: {
          allowed_per_48: 45,
          percent_vs_league_average: -8,
          sigma_deviation: -1.2,
          rank: 4,
        },
      },
    ];
  });
  return candidate;
};

test.each(
  OPTIONAL_TRADITIONAL_ROWS.flatMap(([key, markets]) => [
    [key, markets, 'season', 'last_15'],
    [key, markets, 'last_15', 'season'],
  ]),
)(
  'accepts an asymmetric null %s %s cell under available traditional data',
  (key, markets, nullWindow, valueWindow) => {
    const decoded = decodeMatchup(
      withOptionalTraditionalRow(key, markets, nullWindow, valueWindow),
    );
    const [nullKey, valueKey] =
      nullWindow === 'season' ? ['season', 'last15'] : ['last15', 'season'];

    expect(decoded.league.defenseSheet.traditional).toEqual([
      { key, sliceKey: key, [nullKey]: null, [valueKey]: { averageAllowedPer48: 46, sigma: 1.4 } },
    ]);
    expect(decoded.teams.map((team) => team.defenseSheet.traditional)).toEqual(
      decoded.teams.map(() => [
        {
          key,
          sliceKey: key,
          label: key,
          markets,
          [nullKey]: null,
          [valueKey]: {
            allowedPer48: 45,
            percentVsLeagueAverage: -8,
            sigmaDeviation: -1.2,
            rank: 4,
          },
        },
      ]),
    );
  },
);

test.each([
  ['OPP_TOV', ['TOV']],
  ['OPP_STL', ['STL', 'STKS']],
  ['OPP_BLK', ['BLK', 'STKS']],
])('rejects a null %s cell under available traditional data', (key, markets) => {
  expect(() =>
    decodeMatchup(withOptionalTraditionalRow(key, markets, 'last_15', 'season')),
  ).toThrow('invalid response');
});

test('decodes a backend Matchup whose Last 15 holds only the stored Traditional rows', () => {
  const decoded = decodeMatchup(backendMixedTraditional);
  const lakers = decoded.teams.find((team) => team.tricode === 'LAL');
  const seasonOnly = [
    'OPP_AST',
    'OPP_FG3A',
    'OPP_FG3M',
    'OPP_FGA',
    'OPP_FGM',
    'OPP_FTA',
    'OPP_FTM',
    'OPP_PTS',
  ];

  expect(
    lakers.defenseSheet.traditional.filter((row) => row.last15 === null).map((row) => row.key),
  ).toEqual(seasonOnly);
  expect(
    decoded.league.defenseSheet.traditional
      .filter((row) => row.last15 === null)
      .map((row) => row.key),
  ).toEqual(seasonOnly);
  expect(lakers.defenseSheet.traditional.find((row) => row.key === 'OPP_AST')).toEqual({
    key: 'OPP_AST',
    sliceKey: 'OPP_AST',
    label: 'OPP AST',
    markets: ['AST', 'PA', 'RA', 'PRA'],
    season: { allowedPer48: 25, percentVsLeagueAverage: 0, sigmaDeviation: 0, rank: 15 },
    last15: null,
  });
  expect(lakers.defenseSheet.traditional.find((row) => row.key === 'OPP_REB').last15).toEqual({
    allowedPer48: 40,
    percentVsLeagueAverage: 0,
    sigmaDeviation: 0,
    rank: 15,
  });
  expect(decoded.players[0].scores.FTM).toEqual({
    season: {
      components: { traditional: { value: 0.25, thin: false } },
      blend: { value: 0.25, thin: false },
      missingInputs: [],
    },
    last15: { components: {}, blend: null, missingInputs: ['team_defense:traditional'] },
  });
});

test.each([
  {
    label: 'the delivered team value is zero',
    leagueSheetAverage: 16.4,
    teamSheetValue: 0,
    leagueColumnAverage: 4.9,
    teamColumnValue: 0,
  },
  {
    label: 'the matching league average is zero',
    leagueSheetAverage: 0,
    teamSheetValue: 7.5,
    leagueColumnAverage: 0,
    teamColumnValue: 2.5,
  },
])(
  'accepts a null relative percentage when $label',
  ({ leagueSheetAverage, teamSheetValue, leagueColumnAverage, teamColumnValue }) => {
    const candidate = JSON.parse(JSON.stringify(payload));
    candidate.league.defense_sheet.play_types[0].season.average_allowed_per_48 = leagueSheetAverage;
    candidate.league.defensive_columns.OPP_BLK.season.average_per_48 = leagueColumnAverage;
    candidate.teams[0].defense_sheet.play_types[0].season = {
      allowed_per_48: teamSheetValue,
      percent_vs_league_average: null,
      sigma_deviation: 1.4,
      rank: 1,
    };
    candidate.teams[0].defensive_columns.OPP_BLK.season = {
      per_48: teamColumnValue,
      percent_vs_league_average: null,
    };

    const decoded = decodeMatchup(candidate);
    expect(decoded.teams[0].defenseSheet.playTypes[0].season).toEqual({
      allowedPer48: teamSheetValue,
      percentVsLeagueAverage: null,
      sigmaDeviation: 1.4,
      rank: 1,
    });
    expect(decoded.teams[0].defensiveColumns.OPP_BLK.season).toEqual({
      per48: teamColumnValue,
      percentVsLeagueAverage: null,
    });
  },
);

test.each([
  [
    'sheet window',
    (candidate) =>
      (candidate.teams[0].defense_sheet.play_types[0].season.percent_vs_league_average = null),
  ],
  [
    'defensive-column window',
    (candidate) =>
      (candidate.teams[0].defensive_columns.OPP_BLK.season.percent_vs_league_average = null),
  ],
])('rejects a null relative percentage on a nonzero %s', (_label, mutate) => {
  const candidate = JSON.parse(JSON.stringify(payload));
  mutate(candidate);
  expect(() => decodeMatchup(candidate)).toThrow('invalid response');
});

test.each(['allowed_per_48', 'sigma_deviation', 'rank'])(
  'keeps structural-zero sheet field %s numeric',
  (field) => {
    const candidate = JSON.parse(JSON.stringify(payload));
    candidate.league.defense_sheet.play_types[0].season.average_allowed_per_48 = 0;
    candidate.teams[0].defense_sheet.play_types[0].season = {
      allowed_per_48: 0,
      percent_vs_league_average: null,
      sigma_deviation: 0,
      rank: 1,
      [field]: null,
    };
    expect(() => decodeMatchup(candidate)).toThrow('invalid response');
  },
);

test('keeps structural-zero defensive-column per_48 numeric', () => {
  const candidate = JSON.parse(JSON.stringify(payload));
  candidate.league.defensive_columns.OPP_BLK.season.average_per_48 = 0;
  candidate.teams[0].defensive_columns.OPP_BLK.season = {
    per_48: null,
    percent_vs_league_average: null,
  };
  expect(() => decodeMatchup(candidate)).toThrow('invalid response');
});

test.each([
  ['another traditional row', 'traditional', 'OPP_TOV'],
  ['another Base row', 'play_types', 'Transition:PTS'],
])('rejects a null available window on %s', (_label, base, key) => {
  const candidate = JSON.parse(JSON.stringify(payload));
  candidate.league.defense_sheet[base] = [
    { key, season: null, last_15: { average_allowed_per_48: 10, sigma: 1 } },
  ];
  candidate.teams.forEach((team) => {
    team.defense_sheet[base] = [
      {
        key,
        label: key,
        markets: base === 'traditional' ? ['TOV'] : ['PTS', 'PA', 'PR', 'PRA'],
        season: null,
        last_15: {
          allowed_per_48: 10,
          percent_vs_league_average: 0,
          sigma_deviation: 0,
          rank: 15,
        },
      },
    ];
  });

  expect(() => decodeMatchup(candidate)).toThrow('invalid response');
});

test('decodes the backend canonical injury status and preserves unmatched entries', () => {
  const candidate = JSON.parse(JSON.stringify(payload));
  candidate.injuries = {
    status: 'stale',
    unavailable_reason: null,
    retrieved_at: '2026-01-15T11:30:00Z',
    source: 'rotowire',
    source_url: 'https://www.rotowire.com/basketball/injury-report.php',
    teams: [
      {
        team_id: 1,
        tricode: 'LAL',
        submission_state: 'unknown',
        entries: [
          {
            entry_id: 'rotowire:unmatched',
            source_player_id: null,
            source_player_name: 'Unmatched Player',
            canonical_player_id: null,
            team_id: 1,
            tricode: 'LAL',
            canonical_status: 'Questionable',
            raw_status: 'Questionable',
            reason: 'Ankle soreness',
            source_url: 'https://www.rotowire.com/basketball/injury-report.php',
          },
        ],
      },
      { team_id: 2, tricode: 'BOS', submission_state: 'unknown', entries: [] },
    ],
  };
  candidate.freshness.injuries = {
    status: 'stale',
    retrieved_at: '2026-01-15T11:30:00Z',
  };

  expect(decodeMatchup(candidate).injuries.teams[0].entries[0]).toEqual(
    expect.objectContaining({
      playerId: null,
      sourcePlayerId: null,
      status: 'Questionable',
      rawStatus: 'Questionable',
    }),
  );
});

test.each([
  [
    'a null metric whose surface is available',
    (candidate) => {
      candidate.league.defense_sheet.play_types[0].season = null;
    },
  ],
  [
    'a metric whose surface is unavailable',
    (candidate) => {
      candidate.league.surface_availability.play_types.last_15 = {
        status: 'unavailable',
        unavailable_reason: 'provider_unsupported',
      };
    },
  ],
  [
    'an available surface with an unavailable reason',
    (candidate) => {
      candidate.league.surface_availability.play_types.season.unavailable_reason = 'not_stored';
    },
  ],
  [
    'an unavailable surface without a reason',
    (candidate) => {
      candidate.league.surface_availability.play_types.last_15 = {
        status: 'unavailable',
        unavailable_reason: null,
      };
      candidate.league.defense_sheet.play_types[0].last_15 = null;
      candidate.teams[0].defense_sheet.play_types[0].last_15 = null;
    },
  ],
  [
    'an invented Diet Share Last-15 window',
    (candidate) => {
      candidate.players[0].diet_shares.play_types[0].last_15 = {
        share: 0.2,
        volume: 100,
        games_played: 15,
        volume_unit: 'possessions',
      };
    },
  ],
  [
    'a Diet Share without its volume unit',
    (candidate) => {
      delete candidate.players[0].diet_shares.play_types[0].season.volume_unit;
    },
  ],
  [
    'a Diet Share missing league_average_share',
    (candidate) => {
      delete candidate.players[0].diet_shares.play_types[0].season.league_average_share;
    },
  ],
  [
    'a Diet Share missing sigma_deviation',
    (candidate) => {
      delete candidate.players[0].diet_shares.play_types[0].season.sigma_deviation;
    },
  ],
  [
    'a Diet Share with a non-numeric league_average_share',
    (candidate) => {
      candidate.players[0].diet_shares.play_types[0].season.league_average_share = '0.09';
    },
  ],
  [
    'a Diet Share with a non-numeric sigma_deviation',
    (candidate) => {
      candidate.players[0].diet_shares.play_types[0].season.sigma_deviation = '1.3';
    },
  ],
])('rejects %s', (_name, mutate) => {
  const candidate = JSON.parse(JSON.stringify(payload));
  mutate(candidate);
  expect(() => decodeMatchup(candidate)).toThrow('invalid response');
});

test('accepts both backend unavailable-injury envelopes and rejects partial team envelopes', () => {
  const candidate = JSON.parse(JSON.stringify(payload));
  candidate.injuries.teams = [
    { team_id: 1, tricode: 'LAL', submission_state: 'unknown', entries: [] },
    { team_id: 2, tricode: 'BOS', submission_state: 'unknown', entries: [] },
  ];
  expect(decodeMatchup(candidate).injuries.teams).toHaveLength(2);

  const partial = JSON.parse(JSON.stringify(candidate));
  partial.injuries.teams.pop();
  expect(() => decodeMatchup(partial)).toThrow('invalid response');

  const wrongTeam = JSON.parse(JSON.stringify(candidate));
  wrongTeam.injuries.teams[1].team_id = 3;
  expect(() => decodeMatchup(wrongTeam)).toThrow('invalid response');
});

test('requires injury block and injury freshness status to agree', () => {
  const candidate = JSON.parse(JSON.stringify(payload));
  candidate.freshness.injuries = { status: 'missing', retrieved_at: null };
  expect(() => decodeMatchup(candidate)).toThrow('invalid response');
});

test('requires Blend for offensive scores and accepts omitted, null or restated Blend for defensive scores', () => {
  const defensive = JSON.parse(JSON.stringify(payload));
  defensive.players[0].posted_markets = ['TOV'];
  defensive.players[0].provenance = { prizepicks: ['TOV'] };
  defensive.players[0].scores = {
    TOV: {
      season: { components: { traditional: { value: 0.08, thin: false } } },
      last_15: { components: { traditional: { value: -0.02, thin: false } }, blend: null },
    },
  };
  expect(decodeMatchup(defensive).players[0].scores.TOV).toEqual(
    expect.objectContaining({
      season: expect.objectContaining({ blend: null }),
      last15: expect.objectContaining({ blend: null }),
    }),
  );

  const missingOffensiveBlend = JSON.parse(JSON.stringify(payload));
  delete missingOffensiveBlend.players[0].scores.PTS.season.blend;
  expect(() => decodeMatchup(missingOffensiveBlend)).toThrow('invalid response');

  const restatedDefensiveBlend = JSON.parse(JSON.stringify(defensive));
  restatedDefensiveBlend.players[0].scores.TOV.season.blend = { value: 0.08, thin: false };
  restatedDefensiveBlend.players[0].scores.TOV.last_15.blend = { value: -0.02, thin: false };
  expect(decodeMatchup(restatedDefensiveBlend).players[0].scores.TOV).toEqual({
    season: {
      components: { traditional: { value: 0.08, thin: false } },
      blend: { value: 0.08, thin: false },
      missingInputs: [],
    },
    last15: {
      components: { traditional: { value: -0.02, thin: false } },
      blend: { value: -0.02, thin: false },
      missingInputs: [],
    },
  });

  const inventedDefensiveBlend = JSON.parse(JSON.stringify(defensive));
  inventedDefensiveBlend.players[0].scores.TOV.season = {
    components: {},
    blend: { value: 0.08, thin: false },
  };
  expect(() => decodeMatchup(inventedDefensiveBlend)).toThrow('invalid response');
});

test('accepts a null offensive Blend only when zero components are computable', () => {
  const zeroComponents = JSON.parse(JSON.stringify(payload));
  zeroComponents.players[0].scores.FGA.last_15 = { components: {}, blend: null };
  expect(decodeMatchup(zeroComponents).players[0].scores.FGA.last15).toEqual({
    components: {},
    blend: null,
    missingInputs: [],
  });

  const componentWithoutBlend = JSON.parse(JSON.stringify(zeroComponents));
  componentWithoutBlend.players[0].scores.FGA.last_15.components = {
    shot_zones: { value: 0.08, thin: false },
  };
  expect(() => decodeMatchup(componentWithoutBlend)).toThrow('invalid response');

  const inventedBlend = JSON.parse(JSON.stringify(zeroComponents));
  inventedBlend.players[0].scores.FGA.last_15.blend = { value: 0, thin: true };
  expect(() => decodeMatchup(inventedBlend)).toThrow('invalid response');
});

test.each([
  ['null component', { play_types: null }],
  ['component without value', { play_types: { thin: false } }],
  ['component without thin', { play_types: { value: 0.08 } }],
  ['component with nonnumeric value', { play_types: { value: '0.08', thin: false } }],
  ['component with nonboolean thin', { play_types: { value: 0.08, thin: 'false' } }],
])('rejects a %s score-cell shape', (_name, components) => {
  const candidate = JSON.parse(JSON.stringify(payload));
  candidate.players[0].scores.PTS.season.components = components;
  expect(() => decodeMatchup(candidate)).toThrow('invalid response');
});

test.each([
  ['Blend without value', { thin: false }],
  ['Blend without thin', { value: 0.08 }],
  ['Blend with nonnumeric value', { value: '0.08', thin: false }],
  ['Blend with nonboolean thin', { value: 0.08, thin: 0 }],
])('rejects a %s score-cell shape', (_name, blend) => {
  const candidate = JSON.parse(JSON.stringify(payload));
  candidate.players[0].scores.PTS.season.blend = blend;
  expect(() => decodeMatchup(candidate)).toThrow('invalid response');
});

test('tolerates additive fields on forward-compatible low-level contract objects', () => {
  const candidate = JSON.parse(JSON.stringify(payload));
  candidate.league.surface_availability.play_types.season.observed_at = '2026-01-15T10:00:00Z';
  candidate.players[0].diet_shares.play_types[0].provider = 'nba_stats';
  candidate.players[0].diet_shares.play_types[0].season.sample_note = 'complete';
  candidate.players[0].scores.PTS.season.components.play_types.provider = 'nba_stats';
  candidate.players[0].scores.PTS.season.blend.formula_version = 2;
  candidate.players[0].scores.PTS.season.explanation = 'additive metadata';

  expect(decodeMatchup(candidate)).toEqual(
    expect.objectContaining({
      players: expect.arrayContaining([
        expect.objectContaining({
          scores: expect.objectContaining({
            PTS: expect.objectContaining({
              season: expect.objectContaining({ blend: { value: 0.12, thin: false } }),
            }),
          }),
        }),
      ]),
    }),
  );
});

test('decodes the complete governed backend market set and both score encodings', () => {
  const markets = [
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
  const candidate = JSON.parse(JSON.stringify(payload));
  candidate.players[0].posted_markets = markets;
  candidate.players[0].provenance = { prizepicks: markets };
  candidate.players[0].scores = Object.fromEntries(
    markets.map((market) => {
      const defensive = ['TOV', 'STL', 'BLK', 'STKS'].includes(market);
      const window = defensive
        ? { components: { traditional: { value: 0.03, thin: false } } }
        : {
            components: { play_types: { value: 0.03, thin: market === 'PRA' } },
            blend: { value: 0.03, thin: market === 'PRA' },
          };
      return [market, { season: window, last_15: window }];
    }),
  );
  candidate.players[0].scores.FG3A.last_15 = { components: {}, blend: null };

  expect(Object.keys(decodeMatchup(candidate).players[0].scores)).toEqual(markets);
});

// The Matchup scores every market, while CourtAI holds lines in only some
// (statsplus#457).
const blockScore = (season, last15) => ({
  season: { components: { traditional: { value: season, thin: false } } },
  last_15: { components: { traditional: { value: last15, thin: false } } },
});

test('decodes scores for markets with no posted line beside the posted ones', () => {
  const candidate = JSON.parse(JSON.stringify(payload));
  candidate.players[0].scores.BLK = blockScore(0.07, 0.05);
  candidate.players[0].scores.REB = candidate.players[0].scores.FGA;

  const player = decodeMatchup(candidate).players[0];

  expect(player.statCategories).toEqual(['PTS', 'FGA']);
  expect(player.postedMarkets).toEqual(['PTS', 'FGA']);
  expect(Object.keys(player.scores)).toEqual(['PTS', 'FGA', 'BLK', 'REB']);
  expect(player.scores.BLK.season).toEqual({
    components: { traditional: { value: 0.07, thin: false } },
    blend: null,
    missingInputs: [],
  });
});

test('still decodes scores that cover exactly the posted markets', () => {
  const player = decodeMatchup(payload).players[0];

  expect(Object.keys(player.scores)).toEqual(['PTS', 'FGA']);
  expect(player.scores.FGA.season.blend).toEqual({ value: 0.04, thin: false });
});

// The backend's window for a category the Matchup does not score (statsplus#370).
const unscoredWindow = { components: {}, blend: null, missing_inputs: [] };
const withShootingLines = () => {
  const candidate = JSON.parse(JSON.stringify(payload));
  const player = candidate.players[0];
  const markets = ['FG2M', 'FGM', 'FTA', 'FTM', 'PTS'];
  player.posted_markets = markets;
  player.stat_categories = markets;
  player.provenance = { dabble: markets };
  player.lines = { dabble: { FG2M: 4.5, FGM: 7.5, FTA: 6.5, FTM: 5.5, PTS: 25.5 } };
  player.line_prices = {
    dabble: {
      FTA: { over: -118, under: -104 },
      FG2M: { over: 102, under: -125 },
      PTS: { over: -122, under: -122 },
    },
  };
  player.book_lines = {
    FTA: {
      as_of: '2026-01-15T22:00:00Z',
      closing: false,
      books: [
        {
          book: 'fanduel',
          line: 6.5,
          over: -120,
          under: -110,
          updated_at: '2026-01-15T21:55:00Z',
          best_over: true,
          best_under: true,
        },
      ],
    },
  };
  player.scores = {
    PTS: player.scores.PTS,
    FG2M: { season: unscoredWindow, last_15: unscoredWindow },
    FGM: { season: unscoredWindow, last_15: unscoredWindow },
    FTA: { season: unscoredWindow, last_15: unscoredWindow },
    FTM: { season: unscoredWindow, last_15: unscoredWindow },
  };
  return candidate;
};

test('decodes Dabble free-throw and made-field-goal lines beside a scored market', () => {
  const player = decodeMatchup(withShootingLines()).players[0];

  expect(player.postedMarkets).toEqual(['FG2M', 'FGM', 'FTA', 'FTM', 'PTS']);
  expect(player.statCategories).toEqual(['FG2M', 'FGM', 'FTA', 'FTM', 'PTS']);
  expect(player.provenance).toEqual({ dabble: ['FG2M', 'FGM', 'FTA', 'FTM', 'PTS'] });
  expect(player.lines).toEqual({
    dabble: { FG2M: 4.5, FGM: 7.5, FTA: 6.5, FTM: 5.5, PTS: 25.5 },
  });
  expect(player.linePrices).toEqual({
    dabble: {
      FTA: { over: -118, under: -104 },
      FG2M: { over: 102, under: -125 },
      PTS: { over: -122, under: -122 },
    },
  });
  expect(player.bookLines.FTA.books).toEqual([
    {
      book: 'fanduel',
      line: 6.5,
      over: -120,
      under: -110,
      updatedAt: '2026-01-15T21:55:00Z',
      stale: false,
      bestOver: true,
      bestUnder: true,
    },
  ]);
  // The four have no Matchup Score, so only PTS carries one.
  expect(player.scores).toEqual({
    PTS: {
      season: {
        components: { playTypes: { value: 0.08, thin: false } },
        blend: { value: 0.12, thin: false },
        missingInputs: [],
      },
      last15: {
        components: { playTypes: { value: -0.03, thin: false } },
        blend: { value: -0.01, thin: false },
        missingInputs: [],
      },
    },
  });
});

test('decodes the shooting-market scores a statsplus#407 backend sends', () => {
  const candidate = withShootingLines();
  const scores = candidate.players[0].scores;
  scores.FTA = {
    season: {
      components: { traditional: { value: 0.09, thin: false } },
      blend: { value: 0.09, thin: false },
    },
    last_15: {
      components: { traditional: { value: -0.04, thin: false } },
      blend: { value: -0.04, thin: false },
    },
  };
  scores.FGM = {
    season: {
      components: {
        shot_zones: { value: 0.05, thin: false },
        shot_types: { value: 0.03, thin: true },
        traditional: { value: 0.07, thin: false },
      },
      blend: { value: 0.05, thin: false },
    },
    last_15: unscoredWindow,
  };
  scores.FG2M = {
    season: {
      components: {
        shot_zones: { value: 0.06, thin: false },
        shot_types: { value: 0.02, thin: false },
      },
      blend: { value: 0.04, thin: false },
    },
    last_15: unscoredWindow,
  };
  scores.FTM = {
    season: unscoredWindow,
    last_15: {
      components: { traditional: { value: 0.11, thin: true } },
      blend: { value: 0.11, thin: true },
    },
  };

  const decoded = decodeMatchup(candidate).players[0].scores;

  expect(Object.keys(decoded).sort()).toEqual(['FG2M', 'FGM', 'FTA', 'FTM', 'PTS']);
  expect(decoded.FG2M).toEqual({
    season: {
      components: {
        shotZones: { value: 0.06, thin: false },
        shotTypes: { value: 0.02, thin: false },
      },
      blend: { value: 0.04, thin: false },
      missingInputs: [],
    },
    last15: { components: {}, blend: null, missingInputs: [] },
  });
  expect(decoded.FTM).toEqual({
    season: { components: {}, blend: null, missingInputs: [] },
    last15: {
      components: { traditional: { value: 0.11, thin: true } },
      blend: { value: 0.11, thin: true },
      missingInputs: [],
    },
  });
  expect(decoded.FTA).toEqual({
    season: {
      components: { traditional: { value: 0.09, thin: false } },
      blend: { value: 0.09, thin: false },
      missingInputs: [],
    },
    last15: {
      components: { traditional: { value: -0.04, thin: false } },
      blend: { value: -0.04, thin: false },
      missingInputs: [],
    },
  });
  expect(decoded.FGM).toEqual({
    season: {
      components: {
        shotZones: { value: 0.05, thin: false },
        shotTypes: { value: 0.03, thin: true },
        traditional: { value: 0.07, thin: false },
      },
      blend: { value: 0.05, thin: false },
      missingInputs: [],
    },
    last15: { components: {}, blend: null, missingInputs: [] },
  });
});

test('still requires a score entry for every unscored category it posts', () => {
  const candidate = withShootingLines();
  delete candidate.players[0].scores.FTA;

  expect(() => decodeMatchup(candidate)).toThrow('invalid response');
});

test.each([
  [
    'a score row for an unknown market',
    (candidate) => {
      candidate.players[0].scores.FANTASY = candidate.players[0].scores.PTS;
    },
  ],
  [
    'an unposted score row with an invalid window',
    (candidate) => {
      candidate.players[0].scores.BLK = {
        season: { components: { shot_zones: { value: 0.08, thin: false } } },
        last_15: { components: { traditional: { value: 0.05, thin: false } } },
      };
    },
  ],
  [
    'an unknown posted market',
    (candidate) => {
      candidate.players[0].posted_markets.push('FANTASY');
      candidate.players[0].provenance.prizepicks.push('FANTASY');
      candidate.players[0].scores.FANTASY = candidate.players[0].scores.PTS;
    },
  ],
  [
    'a duplicate posted market',
    (candidate) => {
      candidate.players[0].posted_markets.push('PTS');
    },
  ],
  [
    'an unknown component Base',
    (candidate) => {
      candidate.players[0].scores.PTS.season.components = {
        pace: { value: 0.08, thin: false },
      };
    },
  ],
  [
    'a non-traditional defensive component',
    (candidate) => {
      candidate.players[0].posted_markets = ['TOV'];
      candidate.players[0].provenance = { prizepicks: ['TOV'] };
      candidate.players[0].scores = {
        TOV: {
          season: { components: { shot_zones: { value: 0.08, thin: false } } },
          last_15: { components: {} },
        },
      };
    },
  ],
  [
    'an invented score window',
    (candidate) => {
      candidate.players[0].scores.PTS.rolling_10 = candidate.players[0].scores.PTS.season;
    },
  ],
])('rejects %s', (_name, mutate) => {
  const candidate = JSON.parse(JSON.stringify(payload));
  mutate(candidate);
  expect(() => decodeMatchup(candidate)).toThrow('invalid response');
});

test.each([
  ['missing windows', { ...payload, teams: [{ ...payload.teams[0], defense_sheet: {} }] }],
  [
    'invented injury status',
    {
      ...payload,
      injuries: { ...payload.injuries, status: 'fresh-ish' },
    },
  ],
  [
    'invalid freshness status',
    {
      ...payload,
      freshness: { ...payload.freshness, stats: { status: 'fresh-ish', retrieved_at: null } },
    },
  ],
  ['invalid game', { ...payload, game: { ...payload.game, scheduled_at: 'not-a-date' } }],
  ['missing league', { ...payload, league: undefined }],
  [
    'missing matching league row',
    {
      ...payload,
      league: {
        ...payload.league,
        defense_sheet: { ...payload.league.defense_sheet, play_types: [] },
      },
    },
  ],
  [
    'missing defensive column league denominator',
    {
      ...payload,
      league: {
        ...payload.league,
        defensive_columns: Object.fromEntries(
          Object.entries(payload.league.defensive_columns).filter(([key]) => key !== 'OPP_BLK'),
        ),
      },
    },
  ],
  [
    'string canonical player id',
    { ...payload, players: [{ ...payload.players[0], canonical_id: '2544' }] },
  ],
  [
    'uncovered posted market provenance',
    { ...payload, players: [{ ...payload.players[0], provenance: { prizepicks: ['PTS'] } }] },
  ],
  [
    'unposted provenance category',
    {
      ...payload,
      players: [{ ...payload.players[0], provenance: { prizepicks: ['PTS', 'REB'] } }],
    },
  ],
])('rejects %s at the response boundary', (_name, candidate) => {
  expect(() => decodeMatchup(candidate)).toThrow('invalid response');
});

const withLines = (lines) => ({ ...payload, players: [{ ...payload.players[0], lines }] });

test('decodes each book’s posted line per market', () => {
  const [player] = decodeMatchup(
    withLines({ prizepicks: { PTS: 27.5, FGA: 19.5 }, underdog: { PTS: 26.5 } }),
  ).players;

  expect(player.lines).toEqual({ prizepicks: { PTS: 27.5, FGA: 19.5 }, underdog: { PTS: 26.5 } });
});

test('reads an absent lines field, and a book with no known line, as no lines', () => {
  expect(decodeMatchup(payload).players[0].lines).toEqual({});
  expect(decodeMatchup(withLines({ prizepicks: {} })).players[0].lines).toEqual({
    prizepicks: {},
  });
  expect(decodeMatchup(withLines({ prizepicks: { PTS: 0 } })).players[0].lines).toEqual({
    prizepicks: { PTS: 0 },
  });
});

test.each([
  ['a line for a market the book does not post', { underdog: { FGA: 19.5 } }],
  ['a line from a book that posts nothing for him', { sleeper: { PTS: 27.5 } }],
  ['a line for a market nobody posts', { prizepicks: { REB: 6.5 } }],
  ['a negative line', { prizepicks: { PTS: -0.5 } }],
  ['a non-finite line', { prizepicks: { PTS: Infinity } }],
  ['a line sent as text', { prizepicks: { PTS: '27.5' } }],
  ['a null line', { prizepicks: { PTS: null } }],
  ['a book whose lines are not a map', { prizepicks: [27.5] }],
  ['lines that are not a map', [27.5]],
  ['null lines', null],
])('rejects %s', (_name, lines) => {
  expect(() => decodeMatchup(withLines(lines))).toThrow('invalid response');
});

test('strictly decodes combo, attempts, and AVG rows from the raw selection response', () => {
  const raw = {
    player_id: 2544,
    h2h: {
      thin: false,
      rows: [
        {
          row_type: 'game',
          game_date: '2025-12-25',
          matchup: 'LAL vs. BOS',
          minutes: 36,
          stats: { PRA: 48, FGA: 19 },
          deltas: { PRA: 0.102, FGA: 0.018 },
        },
        {
          row_type: 'average',
          game_date: null,
          matchup: null,
          minutes: 36,
          stats: { PRA: 48, FGA: 19 },
          deltas: { PRA: 0.102, FGA: 0.018 },
        },
      ],
    },
    archetype: { thin: false, rows: [] },
  };
  const selection = decodeMatchupSelection(raw, ['PRA', 'FGA'], 2544);
  expect(selection.h2h.rows.at(-1)).toEqual(
    expect.objectContaining({ average: true, deltas: { PRA: 0.102, FGA: 0.018 } }),
  );
  expect(selection.archetype.rows).toEqual([]);
  expect(() => decodeMatchupSelection(raw, ['PRA', 'AST'], 2544)).toThrow(
    'selection endpoint returned an invalid response',
  );
  expect(() => decodeMatchupSelection(raw, ['PRA', 'FGA'], 1630559)).toThrow(
    'selection endpoint returned an invalid response',
  );
  expect(() =>
    decodeMatchupSelection({ ...raw, h2h: { ...raw.h2h, thin: 'yes' } }, ['PRA', 'FGA'], 2544),
  ).toThrow('selection endpoint returned an invalid response');
});

test('selection requests keep the game string and canonical player integer distinct', async () => {
  const response = {
    player_id: 2544,
    h2h: { thin: false, rows: [] },
    archetype: { thin: false, rows: [] },
  };
  apiClient.get.mockResolvedValueOnce({ data: response });
  await expect(fetchMatchupSelection('0022500584', 2544, ['PTS'])).resolves.toEqual(
    expect.objectContaining({ playerId: 2544 }),
  );
  expect(apiClient.get).toHaveBeenCalledWith('/api/games/matchup/selection', {
    params: { game_id: '0022500584', player_id: 2544 },
    signal: undefined,
  });
  await expect(fetchMatchupSelection('0022500584', '2544', ['PTS'])).rejects.toThrow(
    'selection endpoint returned an invalid response',
  );
  expect(apiClient.get).toHaveBeenCalledTimes(1);
});

const experienceSection = (status, source, context, unavailableReason = null) => ({
  status,
  source,
  context,
  unavailable_reason: unavailableReason,
});

// A completed game with no point-in-time snapshot: the Last-15 Surfaces are
// unavailable, so the Last-15 section can truthfully say so.
const withoutPointInTimeWindow = (candidate) => {
  Object.values(candidate.league.surface_availability).forEach((windows) => {
    windows.last_15 = { status: 'unavailable', unavailable_reason: 'no_point_in_time_snapshot' };
  });
  [candidate.league, ...candidate.teams].forEach((holder) => {
    Object.values(holder.defense_sheet).forEach((rows) =>
      rows.forEach((row) => {
        row.last_15 = null;
      }),
    );
    Object.values(holder.defensive_columns).forEach((column) => {
      column.last_15 = null;
    });
  });
  return candidate;
};

const historicalPayload = ({ pointInTime = false } = {}) => {
  const raw = JSON.parse(JSON.stringify(payload));
  const candidate = pointInTime ? raw : withoutPointInTimeWindow(raw);
  candidate.game.status = { state: 'final', label: 'Final' };
  candidate.experience = {
    mode: 'historical',
    player_source: 'game_logs',
    sections: {
      schedule: experienceSection('available', 'event_catalog', 'completed_season_catalog'),
      participants: experienceSection('available', 'player_game_logs', 'completed_season'),
      season_defense: experienceSection(
        'available',
        'team_matchup_publication',
        'completed_season',
      ),
      last_15_defense: experienceSection('unavailable', null, null, 'no_point_in_time_snapshot'),
      injuries: experienceSection('unavailable', null, null, 'no_pregame_snapshot'),
    },
  };
  const participant = candidate.players[0];
  participant.posted_markets = [];
  participant.provenance = {};
  participant.player_source = 'game_logs';
  participant.stat_categories = ['PTS', 'FGA'];
  // The focal line is evidence about this matchup's own game, so its game,
  // date, and matchup identity all have to be that game's.
  participant.focal_game_line = {
    game_id: candidate.game.game_id,
    game_date: '2026-01-15',
    matchup: 'LAL @ BOS',
    minutes: 34.5,
    stats: { PTS: 24, FGA: 18 },
  };
  return candidate;
};

test('reads the additive Historical Matchup mode and section-owned evidence', () => {
  const decoded = decodeMatchup(historicalPayload());

  expect(decoded.experience.mode).toBe('historical');
  expect(decoded.experience.playerSource).toBe('game_logs');
  expect(decoded.experience.sections.seasonDefense).toEqual({
    status: 'available',
    source: 'team_matchup_publication',
    context: 'completed_season',
    unavailableReason: null,
    collectedAt: null,
  });
  expect(decoded.experience.sections.last15Defense).toEqual({
    status: 'unavailable',
    source: null,
    context: null,
    unavailableReason: 'no_point_in_time_snapshot',
    collectedAt: null,
  });
  expect(decoded.experience.sections.participants.source).toBe('player_game_logs');
  expect(decoded.experience.sections.injuries.unavailableReason).toBe('no_pregame_snapshot');
});

test('reads schedule collection provenance without letting it govern any section', () => {
  const candidate = historicalPayload();
  candidate.experience.sections.schedule.collected_at = '2026-03-30T04:10:00Z';

  const { sections } = decodeMatchup(candidate).experience;
  expect(sections.schedule.collectedAt).toBe('2026-03-30T04:10:00.000Z');
  expect(sections.schedule.status).toBe('available');
  // Only schedule carries collection provenance.
  expect(sections.participants.collectedAt).toBeNull();
  expect(sections.seasonDefense.collectedAt).toBeNull();

  const absent = historicalPayload();
  expect(decodeMatchup(absent).experience.sections.schedule.collectedAt).toBeNull();
});

test.each([
  [
    'an unparseable schedule collection time',
    (candidate) => {
      candidate.experience.sections.schedule.collected_at = 'not-a-timestamp';
    },
  ],
  [
    'collection provenance on a section that does not carry it',
    (candidate) => {
      candidate.experience.sections.participants.collected_at = '2026-03-30T04:10:00Z';
    },
  ],
  [
    'an undocumented schedule key',
    (candidate) => {
      candidate.experience.sections.schedule.published_at = '2026-03-30T04:10:00Z';
    },
  ],
])('rejects %s', (_name, mutate) => {
  const candidate = historicalPayload();
  mutate(candidate);
  expect(() => decodeMatchup(candidate)).toThrow('invalid response');
});

test('treats an absent experience block as the pre-historical live contract', () => {
  const decoded = decodeMatchup(payload);

  expect(decoded.experience).toEqual({
    mode: 'current',
    playerSource: 'player_pool',
    sections: null,
  });
  expect(decoded.players[0].playerSource).toBe('player_pool');
  expect(decoded.players[0].statCategories).toEqual(['PTS', 'FGA']);
  expect(decoded.players[0].focalGameLine).toBeNull();
  expect(decoded.players[0].scores.PTS.season.missingInputs).toEqual([]);
});

test('reads a game-log participant that carries no posted-market claim', () => {
  const candidate = historicalPayload();
  candidate.players[0].lines = {};
  const [participant] = decodeMatchup(candidate).players;

  expect(participant.playerSource).toBe('game_logs');
  expect(participant.postedMarkets).toEqual([]);
  expect(participant.provenance).toEqual({});
  expect(participant.lines).toEqual({});
  expect(participant.statCategories).toEqual(['PTS', 'FGA']);
  expect(participant.focalGameLine).toEqual({
    gameId: payload.game.game_id,
    gameDate: '2026-01-15',
    matchup: 'LAL @ BOS',
    minutes: 34.5,
    stats: { PTS: 24, FGA: 18 },
  });
});

test('names the missing inputs of an incomplete Matchup Score', () => {
  const candidate = historicalPayload();
  candidate.players[0].scores.PTS.last_15 = {
    components: {},
    blend: null,
    missing_inputs: ['team_defense:play_types', 'player_diet:shot_zones', 'player_season_rate'],
  };

  expect(decodeMatchup(candidate).players[0].scores.PTS.last15).toEqual({
    components: {},
    blend: null,
    missingInputs: ['team_defense:play_types', 'player_diet:shot_zones', 'player_season_rate'],
  });
});

test.each([
  [
    'an unknown experience mode',
    (candidate) => {
      candidate.experience.mode = 'archived';
    },
  ],
  [
    'a missing experience section',
    (candidate) => {
      delete candidate.experience.sections.injuries;
    },
  ],
  [
    'an experience section missing a key',
    (candidate) => {
      delete candidate.experience.sections.schedule.context;
    },
  ],
  [
    'an available section that still names an unavailable reason',
    (candidate) => {
      candidate.experience.sections.schedule.unavailable_reason = 'no_pregame_snapshot';
    },
  ],
  [
    'an unavailable section with no reason',
    (candidate) => {
      candidate.experience.sections.last_15_defense.unavailable_reason = null;
    },
  ],
  [
    'an ungoverned section source',
    (candidate) => {
      candidate.experience.sections.participants.source = 'roster_guess';
    },
  ],
  [
    'a posted-market claim on a game-log participant',
    (candidate) => {
      candidate.players[0].posted_markets = ['PTS'];
    },
  ],
  [
    'provenance on a game-log participant',
    (candidate) => {
      candidate.players[0].provenance = { prizepicks: ['PTS'] };
    },
  ],
  [
    'a posted line on a game-log participant',
    (candidate) => {
      candidate.players[0].lines = { prizepicks: { PTS: 24.5 } };
    },
  ],
  [
    'stat categories that disagree with the delivered scores',
    (candidate) => {
      candidate.players[0].stat_categories = ['PTS', 'FGA', 'AST'];
    },
  ],
  [
    'a focal game line missing a governed category',
    (candidate) => {
      delete candidate.players[0].focal_game_line.stats.FGA;
    },
  ],
  [
    'an ungoverned missing-input name',
    (candidate) => {
      candidate.players[0].scores.PTS.season.missing_inputs = ['vibes'];
    },
  ],
  // Cross-field coherence: the declared mode owns its evidence vocabulary.
  [
    'a historical mode that claims a Player Pool source',
    (candidate) => {
      candidate.experience.player_source = 'player_pool';
    },
  ],
  [
    'a historical section described as pregame',
    (candidate) => {
      candidate.experience.sections.season_defense.context = 'pregame';
    },
  ],
  [
    'a historical schedule described as a current-season catalog',
    (candidate) => {
      candidate.experience.sections.schedule.context = 'current_season_catalog';
    },
  ],
  [
    'historical participants sourced from a Player Pool',
    (candidate) => {
      candidate.experience.sections.participants.source = 'player_pool';
    },
  ],
  [
    'a participant that overrides its experience player source',
    (candidate) => {
      candidate.players[0].player_source = 'player_pool';
    },
  ],
  [
    'a historical participant with no focal game line',
    (candidate) => {
      candidate.players[0].focal_game_line = null;
    },
  ],
])('rejects %s', (_name, mutate) => {
  const candidate = historicalPayload();
  mutate(candidate);
  expect(() => decodeMatchup(candidate)).toThrow('invalid response');
});

test.each([
  [
    'a current mode that claims game-log participants',
    (candidate) => {
      candidate.experience.player_source = 'game_logs';
    },
  ],
  [
    'a current section described as completed-season hindsight',
    (candidate) => {
      candidate.experience.sections.season_defense.context = 'completed_season';
    },
  ],
  [
    'current participants sourced from game logs',
    (candidate) => {
      candidate.experience.sections.participants.source = 'player_game_logs';
    },
  ],
  [
    'a pool player carrying a focal game line',
    (candidate) => {
      candidate.players[0].focal_game_line = {
        game_id: '0022500584',
        game_date: '2026-01-15',
        matchup: 'LAL @ BOS',
        minutes: 34,
        stats: { PTS: 24, FGA: 18 },
      };
    },
  ],
  [
    'current stat categories that diverge from the posted markets',
    (candidate) => {
      candidate.players[0].stat_categories = ['FGA', 'PTS'];
    },
  ],
])('rejects %s', (_name, mutate) => {
  const candidate = JSON.parse(JSON.stringify(payload));
  candidate.experience = {
    mode: 'current',
    player_source: 'player_pool',
    sections: {
      schedule: experienceSection('available', 'event_catalog', 'current_season_catalog'),
      participants: experienceSection('available', 'player_pool', 'posted_markets'),
      season_defense: experienceSection('available', 'team_matchup_publication', 'pregame'),
      last_15_defense: experienceSection('available', 'team_matchup_publication', 'pregame'),
      injuries: experienceSection('unavailable', 'rotowire', 'current', 'disabled'),
    },
  };
  // The unmutated current-mode payload must stay decodable.
  expect(() => decodeMatchup(candidate)).not.toThrow();
  mutate(candidate);
  expect(() => decodeMatchup(candidate)).toThrow('invalid response');
});

test.each([
  [
    'a focal game line from a different game',
    (candidate) => {
      candidate.players[0].focal_game_line.game_id = '0022509999';
    },
  ],
  [
    'an available section with no source',
    (candidate) => {
      candidate.experience.sections.participants.source = null;
    },
  ],
  [
    'an available section with no context',
    (candidate) => {
      candidate.experience.sections.season_defense.context = null;
    },
  ],
])('rejects %s', (_name, mutate) => {
  const candidate = historicalPayload();
  mutate(candidate);
  expect(() => decodeMatchup(candidate)).toThrow('invalid response');
});

test('binds the focal game line to the decoded matchup game', () => {
  const candidate = historicalPayload();
  candidate.players[0].focal_game_line.game_id = candidate.game.game_id;

  expect(decodeMatchup(candidate).players[0].focalGameLine.gameId).toBe(candidate.game.game_id);
});

const historicalSelection = (overrides = {}) => ({
  player_id: 2544,
  experience: {
    mode: 'historical',
    player_source: 'game_logs',
    focal_game: {
      game_id: '0022500584',
      game_date: '2026-03-29',
      matchup: 'LAC @ MIL',
      minutes: 34.5,
      stats: { PTS: 24, FGA: 18 },
    },
    samples: { context: 'pregame', excludes_focal_game: true },
    baseline: { context: 'completed_season', hindsight: true },
  },
  h2h: { thin: false, rows: [] },
  archetype: { thin: false, rows: [] },
  ...overrides,
});

test('binds historical selection evidence to the requested matchup', () => {
  const expected = { gameId: '0022500584', mode: 'historical' };
  const selection = decodeMatchupSelection(historicalSelection(), ['PTS', 'FGA'], 2544, expected);
  expect(selection.experience.focalGame.gameId).toBe('0022500584');

  // A historical dossier without its experience would silently drop the
  // strict-before and hindsight disclosures the outcome requires.
  expect(() =>
    decodeMatchupSelection(historicalSelection({ experience: undefined }), ['PTS', 'FGA'], 2544, {
      ...expected,
    }),
  ).toThrow('selection endpoint returned an invalid response');

  const otherGame = historicalSelection();
  otherGame.experience.focal_game.game_id = '0022509999';
  expect(() => decodeMatchupSelection(otherGame, ['PTS', 'FGA'], 2544, expected)).toThrow(
    'selection endpoint returned an invalid response',
  );

  const currentDossier = historicalSelection();
  currentDossier.experience.mode = 'current';
  currentDossier.experience.player_source = 'player_pool';
  currentDossier.experience.focal_game = null;
  currentDossier.experience.samples = { context: 'season_to_date', excludes_focal_game: false };
  currentDossier.experience.baseline = { context: 'season_to_date', hindsight: false };
  expect(() => decodeMatchupSelection(currentDossier, ['PTS', 'FGA'], 2544, expected)).toThrow(
    'selection endpoint returned an invalid response',
  );
});

test('leaves the current selection contract unbound to historical evidence', () => {
  const raw = {
    player_id: 2544,
    h2h: { thin: false, rows: [] },
    archetype: { thin: false, rows: [] },
  };

  expect(decodeMatchupSelection(raw, ['PTS'], 2544).experience).toBeNull();
  expect(
    decodeMatchupSelection(raw, ['PTS'], 2544, { gameId: '0022500584', mode: 'current' })
      .experience,
  ).toBeNull();
});

const focalLineOf = (candidate) => candidate.players[0].focal_game_line;
const withOneParticipant = (candidate, participant) => ({
  ...JSON.parse(JSON.stringify(candidate)),
  players: [JSON.parse(JSON.stringify(participant))],
});

test.each([
  [
    'a participant on neither focal team',
    (candidate) => {
      candidate.players[0].team_id = 99;
    },
  ],
  [
    'a participant whose tricode contradicts its focal team',
    (candidate) => {
      candidate.players[0].tricode = 'BOS';
    },
  ],
  [
    'a focal line naming a matchup other than the decoded one',
    (candidate) => {
      focalLineOf(candidate).matchup = 'LAC @ MIL';
    },
  ],
  [
    'a focal line dated away from the decoded game',
    (candidate) => {
      focalLineOf(candidate).game_date = '2026-03-29';
    },
  ],
])('rejects %s', (_name, mutate) => {
  const candidate = historicalPayload();
  mutate(candidate);
  expect(() => decodeMatchup(candidate)).toThrow('invalid response');
});

test('accepts the home participant game-log matchup identity', () => {
  const candidate = historicalPayload();
  const homeParticipant = JSON.parse(JSON.stringify(candidate.players[0]));
  homeParticipant.canonical_id = 1630559;
  homeParticipant.name = 'Home Participant';
  homeParticipant.team_id = candidate.game.home_team.team_id;
  homeParticipant.tricode = candidate.game.home_team.tricode;
  homeParticipant.focal_game_line.matchup = 'BOS vs. LAL';

  expect(() => decodeMatchup(withOneParticipant(candidate, homeParticipant))).not.toThrow();
});

test.each([
  [
    'a home participant carrying the away matchup form',
    (candidate) => {
      candidate.players[0].team_id = candidate.game.home_team.team_id;
      candidate.players[0].tricode = candidate.game.home_team.tricode;
      candidate.players[0].focal_game_line.matchup = 'LAL @ BOS';
    },
  ],
  [
    'an away participant carrying the home matchup form',
    (candidate) => {
      candidate.players[0].focal_game_line.matchup = 'BOS vs. LAL';
    },
  ],
])('rejects %s', (_name, mutate) => {
  const candidate = historicalPayload();
  mutate(candidate);
  expect(() => decodeMatchup(candidate)).toThrow('invalid response');
});

test('rejects participants that disagree about which game is focal', () => {
  const candidate = historicalPayload();
  const second = JSON.parse(JSON.stringify(candidate.players[0]));
  second.canonical_id = 1630559;
  second.name = 'Austin Reaves';
  // Both dates are individually allowed for a 2026-01-16T00:30Z tip, so only
  // the cross-participant agreement guard can reject this pair.
  expect(candidate.players[0].focal_game_line.game_date).toBe('2026-01-15');
  second.focal_game_line.game_date = '2026-01-16';
  expect(() => decodeMatchup(withOneParticipant(candidate, second))).not.toThrow();
  candidate.players.push(second);

  expect(() => decodeMatchup(candidate)).toThrow('invalid response');
});

const historicalDossier = (overrides = {}) => ({
  player_id: 2544,
  experience: {
    mode: 'historical',
    player_source: 'game_logs',
    focal_game: {
      game_id: '0022500584',
      game_date: '2026-01-15',
      matchup: 'LAL @ BOS',
      minutes: 34.5,
      stats: { PTS: 24, FGA: 18 },
    },
    samples: { context: 'pregame', excludes_focal_game: true },
    baseline: { context: 'completed_season', hindsight: true },
  },
  h2h: {
    thin: false,
    rows: [
      {
        row_type: 'game',
        game_date: '2025-12-25',
        matchup: 'LAL vs. BOS',
        minutes: 33,
        stats: { PTS: 21, FGA: 17 },
        deltas: { PTS: 0.06, FGA: 0.01 },
      },
      {
        row_type: 'average',
        game_date: null,
        matchup: null,
        minutes: 33,
        stats: { PTS: 21, FGA: 17 },
        deltas: { PTS: 0.06, FGA: 0.01 },
      },
    ],
  },
  archetype: { thin: false, rows: [] },
  ...overrides,
});

const focalExpectation = {
  gameId: '0022500584',
  mode: 'historical',
  focalGameLine: {
    gameId: '0022500584',
    gameDate: '2026-01-15',
    matchup: 'LAL @ BOS',
    minutes: 34.5,
    stats: { PTS: 24, FGA: 18 },
  },
};

test('keeps historical samples strictly before the focal game', () => {
  expect(
    decodeMatchupSelection(historicalDossier(), ['PTS', 'FGA'], 2544, focalExpectation).h2h.rows,
  ).toHaveLength(2);

  const onFocalDay = historicalDossier();
  onFocalDay.h2h.rows[0].game_date = '2026-01-15';
  expect(() => decodeMatchupSelection(onFocalDay, ['PTS', 'FGA'], 2544, focalExpectation)).toThrow(
    'selection endpoint returned an invalid response',
  );

  const afterFocal = historicalDossier();
  afterFocal.archetype = {
    thin: false,
    rows: [{ ...onFocalDay.h2h.rows[0], game_date: '2026-02-02' }, { ...onFocalDay.h2h.rows[1] }],
  };
  expect(() => decodeMatchupSelection(afterFocal, ['PTS', 'FGA'], 2544, focalExpectation)).toThrow(
    'selection endpoint returned an invalid response',
  );
});

test.each([
  [
    'a dossier focal game dated away from the participant evidence',
    (dossier) => {
      dossier.experience.focal_game.game_date = '2026-01-14';
    },
  ],
  [
    'a dossier focal game naming a different matchup',
    (dossier) => {
      dossier.experience.focal_game.matchup = 'LAC @ MIL';
    },
  ],
  [
    'a dossier focal game contradicting the participant minutes',
    (dossier) => {
      dossier.experience.focal_game.minutes = 12;
    },
  ],
  [
    'a dossier focal game contradicting the participant stat line',
    (dossier) => {
      dossier.experience.focal_game.stats.PTS = 41;
    },
  ],
])('rejects %s', (_name, mutate) => {
  const dossier = historicalDossier();
  mutate(dossier);
  expect(() => decodeMatchupSelection(dossier, ['PTS', 'FGA'], 2544, focalExpectation)).toThrow(
    'selection endpoint returned an invalid response',
  );
});

test('leaves current selection samples unbound to a focal game', () => {
  const raw = {
    player_id: 2544,
    h2h: {
      thin: false,
      rows: [
        {
          row_type: 'game',
          game_date: '2026-02-02',
          matchup: 'LAL vs. BOS',
          minutes: 33,
          stats: { PTS: 21 },
          deltas: { PTS: 0.06 },
        },
        {
          row_type: 'average',
          game_date: null,
          matchup: null,
          minutes: 33,
          stats: { PTS: 21 },
          deltas: { PTS: 0.06 },
        },
      ],
    },
    archetype: { thin: false, rows: [] },
  };

  expect(
    decodeMatchupSelection(raw, ['PTS'], 2544, { gameId: '0022500584', mode: 'current' }).h2h.rows,
  ).toHaveLength(2);
});

test.each([
  [
    'season defense sourced from game logs',
    (candidate) => {
      candidate.experience.sections.season_defense.source = 'player_game_logs';
    },
  ],
  [
    'schedule sourced from a defense publication',
    (candidate) => {
      candidate.experience.sections.schedule.source = 'team_matchup_publication';
    },
  ],
  [
    'participants sourced from the Event Catalog',
    (candidate) => {
      candidate.experience.sections.participants.source = 'event_catalog';
    },
  ],
  [
    'an archived Last-15 snapshot sourced from game logs',
    (candidate) => {
      candidate.experience.sections.last_15_defense = experienceSection(
        'available',
        'player_game_logs',
        'pregame',
      );
    },
  ],
  [
    'an archived injury snapshot described as completed-season context',
    (candidate) => {
      candidate.experience.sections.injuries = experienceSection(
        'available',
        'rotowire',
        'completed_season',
      );
    },
  ],
])('rejects %s', (_name, mutate) => {
  const candidate = historicalPayload();
  mutate(candidate);
  expect(() => decodeMatchup(candidate)).toThrow('invalid response');
});

test('accepts truthful archived pregame Last-15 and injury evidence in historical mode', () => {
  // A point-in-time snapshot was captured, so its Surfaces are delivered too.
  const candidate = historicalPayload({ pointInTime: true });
  candidate.experience.sections.last_15_defense = experienceSection(
    'available',
    'team_matchup_publication',
    'pregame',
  );
  candidate.experience.sections.injuries = experienceSection('available', 'rotowire', 'pregame');

  const { sections } = decodeMatchup(candidate).experience;
  expect(sections.last15Defense).toEqual(
    expect.objectContaining({
      status: 'available',
      source: 'team_matchup_publication',
      context: 'pregame',
    }),
  );
  expect(sections.injuries).toEqual(
    expect.objectContaining({ status: 'available', source: 'rotowire', context: 'pregame' }),
  );
});

test('keeps historical component evidence while withholding an incomplete blend', () => {
  const candidate = historicalPayload();
  candidate.players[0].scores.PTS.season = {
    components: { shot_zones: { value: 0.07, thin: true } },
    blend: null,
    missing_inputs: ['team_defense:play_types'],
  };

  expect(decodeMatchup(candidate).players[0].scores.PTS.season).toEqual({
    components: { shotZones: { value: 0.07, thin: true } },
    blend: null,
    missingInputs: ['team_defense:play_types'],
  });
});

test.each([
  [
    'a historical blend presented complete despite named missing inputs',
    (candidate) => {
      candidate.players[0].scores.PTS.season.missing_inputs = ['team_defense:play_types'];
    },
  ],
  [
    'a historical offensive window that withholds a computable blend',
    (candidate) => {
      candidate.players[0].scores.PTS.season.blend = null;
    },
  ],
])('rejects %s', (_name, mutate) => {
  const candidate = historicalPayload();
  mutate(candidate);
  expect(() => decodeMatchup(candidate)).toThrow('invalid response');
});

test.each([
  [
    'a withheld historical offensive score that names no missing input',
    (candidate) => {
      candidate.players[0].scores.PTS.season = {
        components: {},
        blend: null,
        missing_inputs: [],
      };
    },
  ],
  [
    'a withheld historical defensive score that names no missing input',
    (candidate) => {
      candidate.players[0].stat_categories = ['PTS', 'FGA', 'TOV'];
      candidate.players[0].scores.TOV = {
        season: { components: {}, missing_inputs: [] },
        last_15: { components: {}, missing_inputs: ['team_defense:traditional'] },
      };
      candidate.players[0].focal_game_line.stats.TOV = 2;
    },
  ],
])('rejects %s', (_name, mutate) => {
  const candidate = historicalPayload();
  mutate(candidate);
  expect(() => decodeMatchup(candidate)).toThrow('invalid response');
});

test('leaves the legacy zero-component window decodable in current mode', () => {
  const candidate = JSON.parse(JSON.stringify(payload));
  candidate.players[0].scores.FGA.last_15 = { components: {}, blend: null };

  expect(decodeMatchup(candidate).players[0].scores.FGA.last15).toEqual({
    components: {},
    blend: null,
    missingInputs: [],
  });
});

test('leaves the current-mode blend contract unchanged', () => {
  const candidate = JSON.parse(JSON.stringify(payload));
  candidate.players[0].scores.PTS.season.missing_inputs = ['team_defense:play_types'];

  expect(decodeMatchup(candidate).players[0].scores.PTS.season.blend).toEqual({
    value: 0.12,
    thin: false,
  });
});

test.each([
  [
    'a defense sheet for a team outside the focal game',
    (candidate) => {
      candidate.teams[1].team_id = 99;
    },
  ],
  [
    'a defense sheet whose tricode contradicts the game header',
    (candidate) => {
      candidate.teams[0].tricode = 'BOS';
    },
  ],
  [
    'defense sheets delivered home before away',
    (candidate) => {
      candidate.teams.reverse();
    },
  ],
])('rejects %s', (_name, mutate) => {
  const candidate = historicalPayload();
  mutate(candidate);
  expect(() => decodeMatchup(candidate)).toThrow('invalid response');
});

test.each([
  [
    'an available Season Surface alongside an unavailable Season defense section',
    (candidate) => {
      candidate.experience.sections.season_defense = experienceSection(
        'unavailable',
        null,
        null,
        'not_stored',
      );
    },
  ],
  [
    'an available Season defense section with no available Season Surface',
    (candidate) => {
      // The Season windows go away with their Surfaces, so only the section's
      // own claim of availability is left to reject.
      Object.values(candidate.league.surface_availability).forEach((windows) => {
        windows.season = { status: 'unavailable', unavailable_reason: 'not_stored' };
      });
      [candidate.league, ...candidate.teams].forEach((holder) => {
        Object.values(holder.defense_sheet).forEach((rows) =>
          rows.forEach((row) => {
            row.season = null;
          }),
        );
        Object.values(holder.defensive_columns).forEach((column) => {
          column.season = null;
        });
      });
    },
  ],
])('rejects %s', (_name, mutate) => {
  const candidate = historicalPayload();
  mutate(candidate);
  expect(() => decodeMatchup(candidate)).toThrow('invalid response');
});

test('rejects an available Last-15 Surface alongside an unavailable Last-15 section', () => {
  // Traditional keeps its delivered Last-15 window; the other Bases lose theirs.
  const candidate = historicalPayload();
  const restored = JSON.parse(JSON.stringify(payload));
  candidate.league.surface_availability.traditional.last_15 = {
    status: 'available',
    unavailable_reason: null,
  };
  [
    [candidate.league, restored.league],
    ...candidate.teams.map((team, index) => [team, restored.teams[index]]),
  ].forEach(([holder, source]) => {
    holder.defense_sheet.traditional = source.defense_sheet.traditional;
    Object.entries(holder.defensive_columns).forEach(([key, column]) => {
      column.last_15 = source.defensive_columns[key].last_15;
    });
  });

  expect(() => decodeMatchup(candidate)).toThrow('invalid response');
});

test('keeps section independence when a window is genuinely unavailable', () => {
  const { sections } = decodeMatchup(historicalPayload()).experience;

  expect(sections.seasonDefense.status).toBe('available');
  expect(sections.last15Defense.status).toBe('unavailable');
  expect(sections.injuries.status).toBe('unavailable');
  expect(sections.participants.status).toBe('available');
});

test.each([
  [
    'a historical experience on a game that has not been played',
    (candidate) => {
      candidate.game.status = { state: 'scheduled', label: 'Scheduled' };
    },
  ],
  [
    'a historical experience on a postponed game',
    (candidate) => {
      candidate.game.status = { state: 'postponed', label: 'Postponed' };
    },
  ],
  [
    'a historical experience on a preseason game',
    (candidate) => {
      candidate.game.preseason = true;
    },
  ],
])('rejects %s', (_name, mutate) => {
  const candidate = historicalPayload();
  mutate(candidate);
  expect(() => decodeMatchup(candidate)).toThrow('invalid response');
});

test('still reads the backend-declared mode rather than inferring it from a final game', () => {
  const finalCurrent = JSON.parse(JSON.stringify(payload));
  finalCurrent.game.status = { state: 'final', label: 'Final' };

  expect(decodeMatchup(finalCurrent).experience.mode).toBe('current');
});

test('rejects an impossible focal date rather than comparing it as a string', () => {
  const candidate = historicalPayload();
  focalLineOf(candidate).game_date = '2025-99-99';
  expect(() => decodeMatchup(candidate)).toThrow('invalid response');

  const dossier = historicalDossier();
  dossier.h2h.rows[0].game_date = '2025-99-99';
  expect(() => decodeMatchupSelection(dossier, ['PTS', 'FGA'], 2544, focalExpectation)).toThrow(
    'selection endpoint returned an invalid response',
  );

  const impossibleFocal = historicalDossier();
  impossibleFocal.experience.focal_game.game_date = '2026-02-30';
  expect(() =>
    decodeMatchupSelection(impossibleFocal, ['PTS', 'FGA'], 2544, focalExpectation),
  ).toThrow('selection endpoint returned an invalid response');
});

test('accepts either team ordering in current mode', () => {
  const candidate = JSON.parse(JSON.stringify(payload));
  candidate.teams.reverse();

  expect(decodeMatchup(candidate).teams.map((team) => team.tricode)).toEqual(['BOS', 'LAL']);
});

test('still binds current-mode defense sheets to the two teams that played', () => {
  const candidate = JSON.parse(JSON.stringify(payload));
  candidate.teams[1].team_id = 99;
  expect(() => decodeMatchup(candidate)).toThrow('invalid response');

  const swappedTricode = JSON.parse(JSON.stringify(payload));
  swappedTricode.teams[0].tricode = 'BOS';
  expect(() => decodeMatchup(swappedTricode)).toThrow('invalid response');
});

test('keeps live Player Pool categories identical to the posted markets', () => {
  const [player] = decodeMatchup(payload).players;

  expect(player.playerSource).toBe('player_pool');
  expect(player.statCategories).toEqual(player.postedMarkets);
  expect(player.focalGameLine).toBeNull();
});

test('reads the additive selection experience and its separated focal game', () => {
  const raw = {
    player_id: 2544,
    experience: {
      mode: 'historical',
      player_source: 'game_logs',
      focal_game: {
        game_id: '0022501082',
        game_date: '2026-03-29',
        matchup: 'LAC @ MIL',
        minutes: 34.5,
        stats: { PTS: 24, FGA: 18 },
      },
      samples: { context: 'pregame', excludes_focal_game: true },
      baseline: { context: 'completed_season', hindsight: true },
    },
    h2h: { thin: false, rows: [] },
    archetype: { thin: false, rows: [] },
  };

  const selection = decodeMatchupSelection(raw, ['PTS', 'FGA'], 2544);
  expect(selection.experience.mode).toBe('historical');
  expect(selection.experience.focalGame.matchup).toBe('LAC @ MIL');
  expect(selection.experience.samples).toEqual({ context: 'pregame', excludesFocalGame: true });
  expect(selection.experience.baseline).toEqual({
    context: 'completed_season',
    hindsight: true,
  });

  expect(
    decodeMatchupSelection({ ...raw, experience: undefined }, ['PTS', 'FGA'], 2544).experience,
  ).toBeNull();
  // The focal line rejects a missing governed category on both response seams.
  expect(() =>
    decodeMatchupSelection(
      {
        ...raw,
        experience: {
          ...raw.experience,
          focal_game: { ...raw.experience.focal_game, stats: { PTS: 24 } },
        },
      },
      ['PTS', 'FGA'],
      2544,
    ),
  ).toThrow('selection endpoint returned an invalid response');
  expect(() =>
    decodeMatchupSelection(
      { ...raw, experience: { ...raw.experience, baseline: { context: 'completed_season' } } },
      ['PTS', 'FGA'],
      2544,
    ),
  ).toThrow('selection endpoint returned an invalid response');

  const current = decodeMatchupSelection(
    {
      ...raw,
      experience: {
        mode: 'current',
        player_source: 'player_pool',
        focal_game: null,
        samples: { context: 'season_to_date', excludes_focal_game: false },
        baseline: { context: 'season_to_date', hindsight: false },
      },
    },
    ['PTS', 'FGA'],
    2544,
  );
  expect(current.experience.focalGame).toBeNull();
  expect(current.experience.baseline.hindsight).toBe(false);
});

// The dossier renders its separation labels from these fields, so a mislabelled
// response must fail closed rather than quietly drop a required disclosure.
test.each([
  ['a historical selection with no focal game', { focal_game: null }],
  [
    'a historical selection whose samples do not exclude the focal game',
    { samples: { context: 'pregame', excludes_focal_game: false } },
  ],
  [
    'a historical selection with a season-to-date sample context',
    { samples: { context: 'season_to_date', excludes_focal_game: true } },
  ],
  [
    'a historical selection whose baseline is not marked hindsight',
    { baseline: { context: 'completed_season', hindsight: false } },
  ],
  [
    'a historical selection with a season-to-date baseline context',
    { baseline: { context: 'season_to_date', hindsight: true } },
  ],
  ['a historical selection sourced from a Player Pool', { player_source: 'player_pool' }],
  ['a current selection that still carries a focal game', { mode: 'current' }],
])('rejects %s', (_name, override) => {
  const raw = {
    player_id: 2544,
    experience: {
      mode: 'historical',
      player_source: 'game_logs',
      focal_game: {
        game_id: '0022501082',
        game_date: '2026-03-29',
        matchup: 'LAC @ MIL',
        minutes: 34.5,
        stats: { PTS: 24, FGA: 18 },
      },
      samples: { context: 'pregame', excludes_focal_game: true },
      baseline: { context: 'completed_season', hindsight: true },
      ...override,
    },
    h2h: { thin: false, rows: [] },
    archetype: { thin: false, rows: [] },
  };
  expect(() => decodeMatchupSelection(raw, ['PTS', 'FGA'], 2544)).toThrow(
    'selection endpoint returned an invalid response',
  );
});

describe('Rebound Types base', () => {
  const SLICES = [
    ['DefTwoPtRebounds', 22.1, 9, 1.4, 25],
    ['DefThreePtRebounds', 9.3, -12, -1.5, 4],
    ['FTDefRebounds', 1.2, 5, 0.6, 18],
    ['OffTwoPtRebounds', 7.4, 14, 1.6, 27],
    ['OffThreePtRebounds', 3.1, 6, 0.7, 19],
    ['FTOffRebounds', 0.8, -7, -0.8, 12],
  ];
  const withReboundTypes = () => {
    const candidate = JSON.parse(JSON.stringify(payload));
    candidate.league.surface_availability.rebound_types = {
      season: { status: 'available', unavailable_reason: null },
      last_15: { status: 'available', unavailable_reason: null },
    };
    candidate.league.defense_sheet.rebound_types = SLICES.map(([key, allowed]) => ({
      key,
      season: { average_allowed_per_48: allowed - 1, sigma: 0.5 },
      last_15: { average_allowed_per_48: allowed - 1, sigma: 0.5 },
    }));
    candidate.teams[0].defense_sheet.rebound_types = SLICES.map(
      ([key, allowed, percent, sigma, rank]) => ({
        key,
        label: key,
        markets: ['REB', 'PR', 'RA', 'PRA'],
        season: {
          allowed_per_48: allowed,
          percent_vs_league_average: percent,
          sigma_deviation: sigma,
          rank,
        },
        last_15: {
          allowed_per_48: allowed,
          percent_vs_league_average: percent,
          sigma_deviation: sigma,
          rank,
        },
      }),
    );
    candidate.teams[1].defense_sheet.rebound_types = [];
    candidate.players[0].diet_shares.rebound_types = [
      {
        key: 'DefThreePtRebounds',
        season: {
          share: 0.4,
          volume: 60,
          games_played: 20,
          volume_unit: 'rebounds',
          league_average_share: 0.25,
          sigma_deviation: 1.5,
        },
      },
    ];
    candidate.players[0].scores.PTS.season.components.rebound_types = {
      value: 0.05,
      thin: true,
    };
    return candidate;
  };

  test('decodes the six slices after the Box score rows, with the diet and score component', () => {
    const decoded = decodeMatchup(withReboundTypes());

    expect(decoded.league.surfaceAvailability.reboundTypes.season).toEqual({
      status: 'available',
      unavailableReason: null,
    });
    expect(decoded.teams[0].defenseSheet.reboundTypes.map((row) => row.sliceKey)).toEqual([
      'DefTwoPtRebounds',
      'DefThreePtRebounds',
      'FTDefRebounds',
      'OffTwoPtRebounds',
      'OffThreePtRebounds',
      'FTOffRebounds',
    ]);
    expect(decoded.teams[0].defenseSheet.reboundTypes[3]).toEqual({
      key: 'OffTwoPtRebounds',
      sliceKey: 'OffTwoPtRebounds',
      label: 'OffTwoPtRebounds',
      markets: ['REB', 'PR', 'RA', 'PRA'],
      season: { allowedPer48: 7.4, percentVsLeagueAverage: 14, sigmaDeviation: 1.6, rank: 27 },
      last15: { allowedPer48: 7.4, percentVsLeagueAverage: 14, sigmaDeviation: 1.6, rank: 27 },
    });
    expect(decoded.teams[1].defenseSheet.reboundTypes).toEqual([]);
    expect(decoded.league.defenseSheet.reboundTypes[1].season).toEqual({
      averageAllowedPer48: 8.3,
      sigma: 0.5,
    });
    expect(decoded.players[0].dietShares.reboundTypes).toEqual([
      {
        key: 'DefThreePtRebounds',
        season: {
          share: 0.4,
          volume: 60,
          gamesPlayed: 20,
          volumeUnit: 'rebounds',
          volumePerGame: 3,
          leagueAverageShare: 0.25,
          sigmaDeviation: 1.5,
        },
      },
    ]);
    expect(decoded.players[0].scores.PTS.season.components.reboundTypes).toEqual({
      value: 0.05,
      thin: true,
    });
  });

  test('a response without the base decodes to the same shape as before it existed', () => {
    const decoded = decodeMatchup(payload);

    expect(Object.keys(decoded.league.surfaceAvailability)).toEqual([
      'playTypes',
      'shotZones',
      'shotTypes',
      'assistLocations',
      'traditional',
    ]);
    expect(Object.keys(decoded.league.defenseSheet)).toEqual([
      'playTypes',
      'shotZones',
      'shotTypes',
      'assistLocations',
      'traditional',
    ]);
    expect(Object.keys(decoded.teams[0].defenseSheet)).toEqual([
      'playTypes',
      'shotZones',
      'shotTypes',
      'assistLocations',
      'traditional',
    ]);
    expect(Object.keys(decoded.players[0].dietShares)).toEqual([
      'playTypes',
      'shotZones',
      'shotTypes',
      'assistLocations',
    ]);
  });

  test('an unavailable base carries no rows and does not block the response', () => {
    const candidate = withReboundTypes();
    candidate.league.surface_availability.rebound_types = {
      season: { status: 'missing', unavailable_reason: 'window_not_ready' },
      last_15: { status: 'missing', unavailable_reason: 'window_not_ready' },
    };
    candidate.league.defense_sheet.rebound_types = [];
    candidate.teams[0].defense_sheet.rebound_types = [];

    const decoded = decodeMatchup(candidate);
    expect(decoded.league.surfaceAvailability.reboundTypes.season.status).toBe('missing');
    expect(decoded.teams[0].defenseSheet.reboundTypes).toEqual([]);
  });

  test.each([
    [
      'rows with no availability entry',
      (candidate) => delete candidate.league.surface_availability.rebound_types,
    ],
    [
      'team rows the league sheet does not carry',
      (candidate) => delete candidate.league.defense_sheet.rebound_types,
    ],
    [
      'markets other than REB, PR, RA and PRA',
      (candidate) => {
        candidate.teams[0].defense_sheet.rebound_types[0].markets = ['PTS'];
      },
    ],
    [
      'a base the contract does not name',
      (candidate) => {
        candidate.teams[0].defense_sheet.dunks = [];
      },
    ],
  ])('rejects %s', (_name, mutate) => {
    const candidate = withReboundTypes();
    mutate(candidate);
    expect(() => decodeMatchup(candidate)).toThrow('invalid response');
  });

  test('still requires the original bases', () => {
    const candidate = withReboundTypes();
    delete candidate.teams[0].defense_sheet.assist_locations;
    expect(() => decodeMatchup(candidate)).toThrow('invalid response');
  });
});

describe('book_lines', () => {
  const bookQuote = {
    as_of: '2026-10-21T21:04:11Z',
    closing: false,
    books: [
      {
        book: 'draftkings',
        line: 27.5,
        over: -115,
        under: -105,
        updated_at: '2026-10-21T21:02:40Z',
        best_over: false,
        best_under: true,
      },
      {
        book: 'fanduel',
        line: 27.5,
        over: -110,
        under: null,
        updated_at: '2026-10-21T21:03:02Z',
        best_over: true,
        best_under: false,
      },
    ],
  };
  const withBookLines = (bookLines) => {
    const candidate = JSON.parse(JSON.stringify(payload));
    if (bookLines === undefined) delete candidate.players[0].book_lines;
    else candidate.players[0].book_lines = bookLines;
    return candidate;
  };

  test('decodes a quote into camelCase fields without touching the DFS provenance', () => {
    const [player] = decodeMatchup(withBookLines({ PTS: bookQuote, PRA: bookQuote })).players;

    expect(player.bookLines.PTS).toEqual({
      asOf: '2026-10-21T21:04:11Z',
      closing: false,
      books: [
        {
          book: 'draftkings',
          line: 27.5,
          over: -115,
          under: -105,
          updatedAt: '2026-10-21T21:02:40Z',
          stale: false,
          bestOver: false,
          bestUnder: true,
        },
        {
          book: 'fanduel',
          line: 27.5,
          over: -110,
          under: null,
          updatedAt: '2026-10-21T21:03:02Z',
          stale: false,
          bestOver: true,
          bestUnder: false,
        },
      ],
    });
    expect(Object.keys(player.bookLines)).toEqual(['PTS', 'PRA']);
    expect(player.provenance).toEqual({ prizepicks: ['PTS', 'FGA'], underdog: ['PTS'] });
  });

  test('keeps a stale flag, reading an absent one as fresh (crf04/statsplus#496)', () => {
    const [stale, fresh] = bookQuote.books;
    const unflagged = { ...fresh, book: 'betmgm' };
    const [player] = decodeMatchup(
      withBookLines({
        PTS: {
          ...bookQuote,
          books: [{ ...stale, stale: true }, { ...fresh, stale: false }, unflagged],
        },
      }),
    ).players;

    expect(player.bookLines.PTS.books.map((entry) => [entry.book, entry.stale])).toEqual([
      ['draftkings', true],
      ['fanduel', false],
      ['betmgm', false],
    ]);
  });

  test('decodes the sportsbook combo markets PR, PA and RA', () => {
    const [player] = decodeMatchup(
      withBookLines({ PR: bookQuote, PA: bookQuote, RA: bookQuote }),
    ).players;

    expect(Object.keys(player.bookLines)).toEqual(['PR', 'PA', 'RA']);
    expect(player.bookLines.RA.books.map((entry) => [entry.book, entry.line])).toEqual([
      ['draftkings', 27.5],
      ['fanduel', 27.5],
    ]);
  });

  test('decodes the BestBook markets FGM, STL, BLK, STKS and TOV (crf04/statsplus#544)', () => {
    const [player] = decodeMatchup(
      withBookLines({
        FGM: bookQuote,
        STL: { ...bookQuote, books: [{ ...bookQuote.books[0], line: 1.5, over: 120 }] },
        BLK: bookQuote,
        STKS: bookQuote,
        TOV: bookQuote,
      }),
    ).players;

    expect(Object.keys(player.bookLines)).toEqual(['FGM', 'STL', 'BLK', 'STKS', 'TOV']);
    expect(player.bookLines.STL.books).toEqual([
      {
        book: 'draftkings',
        line: 1.5,
        over: 120,
        under: -105,
        updatedAt: '2026-10-21T21:02:40Z',
        stale: false,
        bestOver: false,
        bestUnder: true,
      },
    ]);
    expect(player.bookLines.TOV.books.map((entry) => [entry.book, entry.line])).toEqual([
      ['draftkings', 27.5],
      ['fanduel', 27.5],
    ]);
  });

  test('accepts a market no DFS provider posts for the player', () => {
    const [player] = decodeMatchup(withBookLines({ AST: bookQuote })).players;

    expect(player.postedMarkets).toEqual(['PTS', 'FGA']);
    expect(Object.keys(player.bookLines)).toEqual(['AST']);
  });

  test('reads an empty object as no books', () => {
    expect(decodeMatchup(withBookLines({})).players[0].bookLines).toEqual({});
  });

  const book = (overrides) => ({ ...bookQuote.books[0], ...overrides });
  test.each([
    ['an absent book_lines', undefined],
    ['a null book_lines', null],
    ['an array book_lines', []],
    ['a market outside the book set', { FGA: bookQuote }],
    ['an unknown market beside the BestBook markets', { STL: bookQuote, DD: bookQuote }],
    ['a quote that is not an object', { PTS: [] }],
    ['a quote without books', { PTS: { ...bookQuote, books: undefined } }],
    ['a missing as_of', { PTS: { ...bookQuote, as_of: undefined } }],
    ['a non-boolean closing', { PTS: { ...bookQuote, closing: 'false' } }],
    ['a non-finite line', { PTS: { ...bookQuote, books: [book({ line: null })] } }],
    ['a string line', { PTS: { ...bookQuote, books: [book({ line: '27.5' })] } }],
    ['a negative line', { PTS: { ...bookQuote, books: [book({ line: -1 })] } }],
    ['a fractional price', { PTS: { ...bookQuote, books: [book({ over: -110.5 })] } }],
    ['a string price', { PTS: { ...bookQuote, books: [book({ under: '-110' })] } }],
    ['an undefined price', { PTS: { ...bookQuote, books: [book({ over: undefined })] } }],
    ['a numeric best flag', { PTS: { ...bookQuote, books: [book({ best_over: 1 })] } }],
    ['a missing best flag', { PTS: { ...bookQuote, books: [book({ best_under: undefined })] } }],
    ['a string stale flag', { PTS: { ...bookQuote, books: [book({ stale: 'true' })] } }],
    ['a null stale flag', { PTS: { ...bookQuote, books: [book({ stale: null })] } }],
    ['an empty book key', { PTS: { ...bookQuote, books: [book({ book: '' })] } }],
    ['a missing updated_at', { PTS: { ...bookQuote, books: [book({ updated_at: undefined })] } }],
  ])('rejects %s at the response boundary', (_name, bookLines) => {
    expect(() => decodeMatchup(withBookLines(bookLines))).toThrow('invalid response');
  });

  test('rejects a non-finite line sent as Infinity', () => {
    // JSON cannot carry Infinity, but a hand-built payload can.
    const candidate = withBookLines({ PTS: { ...bookQuote, books: [book({ line: Infinity })] } });
    expect(() => decodeMatchup(candidate)).toThrow('invalid response');
  });
});

describe('line_prices', () => {
  const withLinePrices = (linePrices) => {
    const candidate = JSON.parse(JSON.stringify(payload));
    const player = candidate.players[0];
    player.provenance = {
      prizepicks: ['PTS', 'FGA'],
      underdog: ['PTS'],
      novig: ['PTS'],
      dabble: ['PTS'],
    };
    player.lines = {
      underdog: { PTS: 26.5 },
      novig: { PTS: 27.5 },
      prizepicks: { PTS: 27.5 },
      dabble: { PTS: 27.5 },
    };
    if (linePrices === undefined) delete player.line_prices;
    else player.line_prices = linePrices;
    return candidate;
  };

  test('decodes each provider market into integer Over and Under prices', () => {
    const candidate = withLinePrices({
      underdog: { PTS: { over: -112, under: -112 } },
      novig: { PTS: { over: -106, under: null } },
    });

    expect(decodeMatchup(candidate).players[0].linePrices).toEqual({
      underdog: { PTS: { over: -112, under: -112 } },
      novig: { PTS: { over: -106, under: null } },
    });
  });

  test('decodes Dabble at the line it posts', () => {
    const candidate = withLinePrices({ dabble: { PTS: { over: -122, under: -122 } } });

    expect(decodeMatchup(candidate).players[0].linePrices).toEqual({
      dabble: { PTS: { over: -122, under: -122 } },
    });
  });

  test.each([
    ['an absent line_prices', undefined],
    ['an empty line_prices', {}],
  ])('reads %s as no prices', (_name, linePrices) => {
    expect(decodeMatchup(withLinePrices(linePrices)).players[0].linePrices).toEqual({});
  });

  test.each([
    ['PrizePicks, which posts the market', { prizepicks: { PTS: { over: -110, under: -110 } } }],
    ['a provider this build does not know', { fliff: { PTS: { over: -115, under: -105 } } }],
    ['a provider this build does not know, in any shape', { fliff: 'unpriced' }],
  ])('ignores %s and keeps the known prices', (_name, unknown) => {
    const candidate = withLinePrices({
      ...unknown,
      underdog: { PTS: { over: -112, under: -112 } },
    });

    expect(decodeMatchup(candidate).players[0].linePrices).toEqual({
      underdog: { PTS: { over: -112, under: -112 } },
    });
  });

  test.each([
    [
      'a market missing from that provider lines',
      { underdog: { REB: { over: -110, under: -110 } } },
    ],
    ['a provider with no lines at all', { kalshi: { PTS: { over: -110, under: -110 } } }],
    ['a decimal price', { underdog: { PTS: { over: -110.5, under: -110 } } }],
    ['a string price', { underdog: { PTS: { over: '-110', under: -110 } } }],
    ['a missing side', { underdog: { PTS: { over: -110 } } }],
    ['both sides null', { underdog: { PTS: { over: null, under: null } } }],
    ['a null line_prices', null],
    ['an array line_prices', []],
  ])('rejects %s at the response boundary', (_name, linePrices) => {
    expect(() => decodeMatchup(withLinePrices(linePrices))).toThrow('invalid response');
  });
});

// A current Matchup after a Season Cutover to 2026-27, with play types and
// team defense still on 2025-26 and a Last 15 of 6 games.
const servingSeasonPayload = () => {
  const candidate = JSON.parse(JSON.stringify(payload));
  candidate.as_of = { season: '2026-27', season_defense: '2026-10-28' };
  Object.values(candidate.league.surface_availability).forEach((windows) => {
    windows.season.season = '2026-27';
    windows.last_15.season = '2026-27';
    windows.last_15.window_games = 6;
  });
  candidate.league.surface_availability.play_types.season.season = '2025-26';
  candidate.experience = {
    mode: 'current',
    player_source: 'player_pool',
    sections: {
      schedule: experienceSection('available', 'event_catalog', 'current_season_catalog'),
      participants: experienceSection('available', 'player_pool', 'posted_markets'),
      season_defense: {
        ...experienceSection('available', 'team_matchup_publication', 'pregame'),
        season: '2025-26',
        window_games: null,
      },
      last_15_defense: {
        ...experienceSection('available', 'team_matchup_publication', 'pregame'),
        season: '2026-27',
        window_games: 6,
      },
      injuries: experienceSection('available', 'rotowire', 'current'),
    },
  };
  candidate.trailing = [
    { family: 'team_defense', serving_season: '2025-26', rule: 'every team has played 10 games' },
  ];
  return candidate;
};

test('reads each section window’s Serving Season, Last 15 game count, and the trailing families', () => {
  const decoded = decodeMatchup(servingSeasonPayload());

  expect(decoded.asOfSeason).toBe('2026-27');
  expect(decoded.league.surfaceAvailability.playTypes).toEqual({
    season: { status: 'available', unavailableReason: null, season: '2025-26' },
    last15: { status: 'available', unavailableReason: null, season: '2026-27', windowGames: 6 },
  });
  expect(decoded.league.surfaceAvailability.shotZones.season.season).toBe('2026-27');
  expect(decoded.experience.sections.seasonDefense).toEqual({
    status: 'available',
    source: 'team_matchup_publication',
    context: 'pregame',
    unavailableReason: null,
    collectedAt: null,
    season: '2025-26',
    windowGames: null,
  });
  expect(decoded.experience.sections.last15Defense.windowGames).toBe(6);
  expect(decoded.trailing).toEqual([
    { family: 'team_defense', servingSeason: '2025-26', rule: 'every team has played 10 games' },
  ]);
});

test('reads a Matchup without Serving Season fields as one season with nothing trailing', () => {
  const decoded = decodeMatchup(payload);

  expect(decoded.asOfSeason).toBeUndefined();
  expect(decoded.trailing).toBeUndefined();
  expect(decoded.league.surfaceAvailability.playTypes.season.season).toBeUndefined();
  expect(decoded.league.surfaceAvailability.playTypes.last15.windowGames).toBeUndefined();
});

test('leaves a trailing family this build cannot name out of the list', () => {
  const candidate = servingSeasonPayload();
  candidate.trailing.push({ family: 'officials', serving_season: '2025-26', rule: 'later' });

  expect(decodeMatchup(candidate).trailing.map((entry) => entry.family)).toEqual(['team_defense']);
});

test.each([
  [
    'a season not written YYYY-YY',
    (c) => (c.league.surface_availability.play_types.season.season = '2025'),
  ],
  [
    'a fractional window game count',
    (c) => (c.league.surface_availability.traditional.last_15.window_games = 6.5),
  ],
  [
    'a negative window game count',
    (c) => (c.experience.sections.last_15_defense.window_games = -1),
  ],
  [
    'a section season that is not a string',
    (c) => (c.experience.sections.season_defense.season = 2025),
  ],
  ['a trailing block that is not a list', (c) => (c.trailing = {})],
  ['a trailing family without a rule', (c) => (c.trailing[0].rule = '')],
  ['a trailing family without a serving season', (c) => delete c.trailing[0].serving_season],
  ['an as_of that is not a record', (c) => (c.as_of = '2026-27')],
])('refuses %s', (_name, mutate) => {
  const candidate = servingSeasonPayload();
  mutate(candidate);

  expect(() => decodeMatchup(candidate)).toThrow(
    'The matchup endpoint returned an invalid response.',
  );
});

const PTS_ROW_MARKETS = ['PTS', 'PA', 'PR', 'PRA'];
const shotTypePointsRow = (markets) => ({
  key: 'Catch and Shoot:PTS',
  label: 'Catch and Shoot PTS',
  markets,
  season: { allowed_per_48: 9, percent_vs_league_average: 0.6, sigma_deviation: 0.1, rank: 16 },
  last_15: { allowed_per_48: 9, percent_vs_league_average: 1, sigma_deviation: 0.1, rank: 15 },
});
const withShotTypePointsRow = (markets) => {
  const candidate = JSON.parse(JSON.stringify(payload));
  candidate.league.defense_sheet.shot_types = [
    {
      key: 'Catch and Shoot:PTS',
      season: { average_allowed_per_48: 9, sigma: 1 },
      last_15: { average_allowed_per_48: 9, sigma: 1 },
    },
  ];
  candidate.teams[0].defense_sheet.shot_types = [shotTypePointsRow(markets)];
  return candidate;
};

test('decodes a shot-type Points row and keeps it out of the decoded sheet', () => {
  const decoded = decodeMatchup(withShotTypePointsRow(PTS_ROW_MARKETS));
  expect(decoded.teams[0].defenseSheet.shotTypes).toEqual([]);
  expect(decoded.league.defenseSheet.shotTypes).toEqual([]);
});

test('rejects a shot-type Points row with the wrong markets', () => {
  for (const markets of [
    ['PTS'],
    ['PTS', 'PA', 'PR'],
    ['PRA', 'PR', 'PA', 'PTS'],
    ['3PM', 'PTS', 'PA', 'PR', 'PRA'],
    [],
  ]) {
    expect(() => decodeMatchup(withShotTypePointsRow(markets))).toThrow('invalid response');
  }
});

// A staging Matchup response (NYK @ CLE, 2026-11-08) from a statsplus#454
// backend, trimmed to its Shot types rows.
describe('statsplus#454: overall shot-type FGM and FGA rows', () => {
  const copy = () => JSON.parse(JSON.stringify(shotTypeOverallRows));
  const shownRows = (sheet) => sheet.shotTypes.map((row) => [row.key, row.markets]);
  const SHOWN = [
    ['Catch and Shoot:FG2A', ['FGA', 'FG2A']],
    ['Catch and Shoot:FG2M', ['PTS', 'FGM', 'FG2M', 'PA', 'PR', 'PRA']],
    ['Catch and Shoot:FG3A', ['FGA', 'FG3A']],
    ['Catch and Shoot:FG3M', ['3PM', 'PTS', 'FGM', 'PA', 'PR', 'PRA']],
    ['Less Than 10 ft:FG2A', ['FGA', 'FG2A']],
    ['Less Than 10 ft:FG2M', ['PTS', 'FGM', 'FG2M', 'PA', 'PR', 'PRA']],
    ['Pullups:FG2A', ['FGA', 'FG2A']],
    ['Pullups:FG2M', ['PTS', 'FGM', 'FG2M', 'PA', 'PR', 'PRA']],
    ['Pullups:FG3A', ['FGA', 'FG3A']],
    ['Pullups:FG3M', ['3PM', 'PTS', 'FGM', 'PA', 'PR', 'PRA']],
  ];

  test('decodes the staging response and keeps the overall rows out of the sheet', () => {
    const decoded = decodeMatchup(copy());
    expect(decoded.teams.map((team) => shownRows(team.defenseSheet))).toEqual([SHOWN, SHOWN]);
    expect(decoded.league.defenseSheet.shotTypes.map((row) => row.key)).toEqual(
      SHOWN.map(([key]) => key),
    );
  });

  test('the same response from a backend without the rows decodes to the same sheet', () => {
    const candidate = copy();
    const older = (rows) => rows.filter((row) => !/:(FGM|FGA)$/.test(row.key));
    [...candidate.teams, candidate.league].forEach((sheetOwner) => {
      sheetOwner.defense_sheet.shot_types = older(sheetOwner.defense_sheet.shot_types);
    });
    expect(candidate.teams[0].defense_sheet.shot_types).toHaveLength(13);
    const decoded = decodeMatchup(candidate);
    expect(decoded.teams.map((team) => shownRows(team.defenseSheet))).toEqual([SHOWN, SHOWN]);
  });

  const sheetRows = (candidate, key) =>
    [...candidate.teams, candidate.league].map((owner) =>
      owner.defense_sheet.shot_types.find((row) => row.key === key),
    );
  test.each([
    ['an FGM row listed under FGA', (c) => (sheetRows(c, 'Pullups:FGM')[0].markets = ['FGA'])],
    [
      'an FGA row listed under FGA and FG2A',
      (c) => (sheetRows(c, 'Pullups:FGA')[0].markets = ['FGA', 'FG2A']),
    ],
    [
      'an unknown shot-type stat',
      (c) => sheetRows(c, 'Pullups:FGM').forEach((row) => (row.key = 'Pullups:FTM')),
    ],
  ])('refuses %s', (_name, mutate) => {
    const candidate = copy();
    mutate(candidate);
    expect(() => decodeMatchup(candidate)).toThrow(
      'The matchup endpoint returned an invalid response.',
    );
  });
});

describe('statsplus#395: last five games and season averages on a player row', () => {
  const entry = (date, stats = { PTS: 28, FGA: 20 }) => ({
    game_id: `game-${date}`,
    game_date: date,
    matchup: 'LAL vs. PHX',
    minutes: 34.5,
    stats,
  });
  const withRow = (fields) => ({ ...payload, players: [{ ...payload.players[0], ...fields }] });

  test('an older backend omits both: not served, never no games', () => {
    const [player] = decodeMatchup(payload).players;
    expect(player.lastFiveGames).toBeNull();
    expect(player.seasonAverages).toBeNull();
  });

  test('decodes the games oldest first in the focal line shape, and the averages per stat', () => {
    const [player] = decodeMatchup(
      withRow({
        last_five_games: [entry('2026-01-10', { PTS: 31, FGA: 22 }), entry('2026-01-12')],
        season_averages: { PTS: 25.4, FGA: 19.2 },
      }),
    ).players;
    expect(player.lastFiveGames).toEqual([
      {
        gameId: 'game-2026-01-10',
        gameDate: '2026-01-10',
        matchup: 'LAL vs. PHX',
        minutes: 34.5,
        stats: { PTS: 31, FGA: 22 },
      },
      {
        gameId: 'game-2026-01-12',
        gameDate: '2026-01-12',
        matchup: 'LAL vs. PHX',
        minutes: 34.5,
        stats: { PTS: 28, FGA: 20 },
      },
    ]);
    expect(player.seasonAverages).toEqual({ PTS: 25.4, FGA: 19.2 });
  });

  test('decodes no games and no season rate as served and empty', () => {
    const [player] = decodeMatchup(withRow({ last_five_games: [], season_averages: {} })).players;
    expect(player.lastFiveGames).toEqual([]);
    expect(player.seasonAverages).toEqual({});
  });

  test.each([
    ['games that are not a list', { last_five_games: { PTS: 28 } }],
    ['null games', { last_five_games: null }],
    [
      'six games',
      {
        last_five_games: ['01', '02', '03', '04', '05', '06'].map((day) => entry(`2026-01-${day}`)),
      },
    ],
    ['a null game', { last_five_games: [null] }],
    ['a game missing one of his stats', { last_five_games: [entry('2026-01-10', { PTS: 28 })] }],
    ['a stat sent as text', { last_five_games: [entry('2026-01-10', { PTS: '28', FGA: 20 })] }],
    ['a game without a date', { last_five_games: [{ ...entry('2026-01-10'), game_date: '' }] }],
    ['a date that is not a date', { last_five_games: [entry('2026-02-30')] }],
    ['games newest first', { last_five_games: [entry('2026-01-12'), entry('2026-01-10')] }],
    [
      'same-day games out of game id order',
      {
        last_five_games: [
          { ...entry('2026-01-10'), game_id: '0022600102' },
          { ...entry('2026-01-10'), game_id: '0022600101' },
        ],
      },
    ],
    ['averages that are not a map', { season_averages: [25.4] }],
    ['null averages', { season_averages: null }],
    ['an average for a stat he is not offered in', { season_averages: { REB: 7.1 } }],
    ['an average sent as text', { season_averages: { PTS: '25.4' } }],
    ['a negative average', { season_averages: { PTS: -1 } }],
  ])('rejects %s', (_name, fields) => {
    expect(() => decodeMatchup(withRow(fields))).toThrow('invalid response');
  });

  test('a historical row may carry them only empty', () => {
    const empty = historicalPayload();
    Object.assign(empty.players[0], { last_five_games: [], season_averages: {} });
    expect(decodeMatchup(empty).players[0].lastFiveGames).toEqual([]);

    const games = historicalPayload();
    games.players[0].last_five_games = [entry('2026-01-10')];
    expect(() => decodeMatchup(games)).toThrow('invalid response');
    const averages = historicalPayload();
    averages.players[0].season_averages = { PTS: 25.4 };
    expect(() => decodeMatchup(averages)).toThrow('invalid response');
  });
});

const NEW_TRADITIONAL_ROWS = [
  ['OPP_PTS', ['PTS', 'PA', 'PR', 'PRA']],
  ['OPP_AST', ['AST', 'PA', 'RA', 'PRA']],
  ['OPP_FGM', ['FGM']],
  ['OPP_FGA', ['FGA']],
  ['OPP_FG3M', ['3PM']],
  ['OPP_FG3A', ['FG3A']],
  ['OPP_FTM', ['FTM']],
  ['OPP_FTA', ['FTA']],
];

const withTraditionalRow = (key, markets) => {
  const candidate = JSON.parse(JSON.stringify(payload));
  candidate.league.defense_sheet.traditional = [
    {
      key,
      season: { average_allowed_per_48: 20, sigma: 2 },
      last_15: { average_allowed_per_48: 21, sigma: 2.1 },
    },
  ];
  candidate.teams[0].defense_sheet.traditional = [
    {
      key,
      label: key,
      markets,
      season: { allowed_per_48: 22, percent_vs_league_average: 10, sigma_deviation: 1, rank: 25 },
      last_15: {
        allowed_per_48: 20,
        percent_vs_league_average: -5,
        sigma_deviation: -0.5,
        rank: 9,
      },
    },
  ];
  return candidate;
};

describe.each(NEW_TRADITIONAL_ROWS)('statsplus#407 Traditional row %s', (key, markets) => {
  test('decodes with its contract markets', () => {
    expect(
      decodeMatchup(withTraditionalRow(key, markets)).teams[0].defenseSheet.traditional,
    ).toEqual([
      {
        key,
        sliceKey: key,
        label: key,
        markets,
        season: { allowedPer48: 22, percentVsLeagueAverage: 10, sigmaDeviation: 1, rank: 25 },
        last15: { allowedPer48: 20, percentVsLeagueAverage: -5, sigmaDeviation: -0.5, rank: 9 },
      },
    ]);
  });

  test('rejects any other markets', () => {
    expect(() => decodeMatchup(withTraditionalRow(key, [...markets, 'REB']))).toThrow(
      'invalid response',
    );
  });
});

describe('statsplus#416 play-type turnover and free-throw trip rows', () => {
  const sheetValue = {
    allowed_per_48: 2.6,
    percent_vs_league_average: 18,
    sigma_deviation: 1.3,
    rank: 26,
  };
  const decodedValue = {
    allowedPer48: 2.6,
    percentVsLeagueAverage: 18,
    sigmaDeviation: 1.3,
    rank: 26,
  };
  const withPlayTypeRow = (key, markets, windows = { season: sheetValue, last_15: sheetValue }) => {
    const candidate = JSON.parse(JSON.stringify(payload));
    candidate.league.defense_sheet.play_types.push({
      key,
      season: windows.season && { average_allowed_per_48: 2.2, sigma: 0.3 },
      last_15: windows.last_15 && { average_allowed_per_48: 2.2, sigma: 0.3 },
    });
    candidate.teams[0].defense_sheet.play_types.push({
      key,
      label: key,
      markets,
      ...windows,
    });
    return candidate;
  };
  const lakersPlayTypes = (candidate) =>
    decodeMatchup(candidate).teams[0].defenseSheet.playTypes.map(
      ({ key, markets, season, last15 }) => ({
        key,
        markets,
        season,
        last15,
      }),
    );
  const transitionPoints = {
    key: 'Transition:PTS',
    markets: ['PTS', 'PA', 'PR', 'PRA'],
    season: { allowedPer48: 18.4, percentVsLeagueAverage: 12, sigmaDeviation: 1.4, rank: 27 },
    last15: { allowedPer48: 15.2, percentVsLeagueAverage: -8, sigmaDeviation: -1.1, rank: 5 },
  };

  test('today’s play-type sheet, with points rows only, decodes unchanged', () => {
    expect(lakersPlayTypes(payload)).toEqual([transitionPoints]);
  });

  test.each([
    ['Isolation:TOV', ['TOV']],
    ['PRBallHandler:TOV', ['TOV']],
  ])('decodes %s with its contract markets', (key, markets) => {
    expect(lakersPlayTypes(withPlayTypeRow(key, markets))).toEqual([
      transitionPoints,
      { key, markets, season: decodedValue, last15: decodedValue },
    ]);
  });

  test.each([['Isolation:FTT'], ['Postup:FTT']])(
    'accepts %s with its contract markets but never shows it',
    (key) => {
      expect(lakersPlayTypes(withPlayTypeRow(key, ['FTA', 'FTM']))).toEqual([transitionPoints]);
    },
  );

  test.each([
    ['Isolation:TOV', ['TOV', 'STL']],
    ['Isolation:TOV', ['PTS']],
    ['Isolation:FTT', ['FTA']],
    ['Isolation:FTT', ['FTM', 'FTA']],
    ['Isolation:FTT', ['TOV']],
  ])('rejects %s listing %j', (key, markets) => {
    expect(() => decodeMatchup(withPlayTypeRow(key, markets))).toThrow('invalid response');
  });

  test.each([['Isolation:FTA'], ['Isolation:FTM'], ['Isolation:STL']])(
    'still rejects an unknown play-type stat %s',
    (key) => {
      expect(() => decodeMatchup(withPlayTypeRow(key, ['TOV']))).toThrow('invalid response');
    },
  );

  test.each([
    ['Isolation:TOV', ['TOV'], 'season'],
    ['Isolation:TOV', ['TOV'], 'last_15'],
  ])(
    'accepts %s with a null %s cell while play types are available',
    (key, markets, nullWindow) => {
      const windows = { season: sheetValue, last_15: sheetValue, [nullWindow]: null };
      const decodedNull = nullWindow === 'season' ? 'season' : 'last15';
      expect(lakersPlayTypes(withPlayTypeRow(key, markets, windows))).toEqual([
        transitionPoints,
        { key, markets, season: decodedValue, last15: decodedValue, [decodedNull]: null },
      ]);
    },
  );

  test('still rejects a null points cell while play types are available', () => {
    const candidate = JSON.parse(JSON.stringify(payload));
    candidate.teams[0].defense_sheet.play_types[0].last_15 = null;
    expect(() => decodeMatchup(candidate)).toThrow('invalid response');
  });

  const cell = (value, thin = false) => ({ value, thin });
  const withScores = (scores) => {
    const candidate = JSON.parse(JSON.stringify(payload));
    const markets = Object.keys(scores);
    candidate.players[0].posted_markets = markets;
    candidate.players[0].provenance = { prizepicks: markets };
    candidate.players[0].scores = scores;
    return candidate;
  };

  test('decodes a Play types component beside Traditional on TOV, FTA and FTM', () => {
    const twoInputs = (traditional, playTypes, blend, thin = false) => ({
      components: { traditional: cell(traditional), play_types: cell(playTypes, thin) },
      blend: cell(blend),
    });
    const decoded = decodeMatchup(
      withScores({
        TOV: { season: twoInputs(0.1, 0.04, 0.07), last_15: twoInputs(-0.02, 0.06, 0.02, true) },
        FTA: { season: twoInputs(-0.11, 0.05, -0.03), last_15: twoInputs(-0.08, 0, -0.04) },
        FTM: { season: twoInputs(-0.09, 0.05, -0.02), last_15: twoInputs(-0.06, 0, -0.03) },
      }),
    ).players[0].scores;

    expect(decoded).toEqual({
      TOV: {
        season: {
          components: { traditional: cell(0.1), playTypes: cell(0.04) },
          blend: cell(0.07),
          missingInputs: [],
        },
        last15: {
          components: { traditional: cell(-0.02), playTypes: cell(0.06, true) },
          blend: cell(0.02),
          missingInputs: [],
        },
      },
      FTA: {
        season: {
          components: { traditional: cell(-0.11), playTypes: cell(0.05) },
          blend: cell(-0.03),
          missingInputs: [],
        },
        last15: {
          components: { traditional: cell(-0.08), playTypes: cell(0) },
          blend: cell(-0.04),
          missingInputs: [],
        },
      },
      FTM: {
        season: {
          components: { traditional: cell(-0.09), playTypes: cell(0.05) },
          blend: cell(-0.02),
          missingInputs: [],
        },
        last15: {
          components: { traditional: cell(-0.06), playTypes: cell(0) },
          blend: cell(-0.03),
          missingInputs: [],
        },
      },
    });
  });

  test('decodes a TOV window with Play types in one window and Traditional alone in the other', () => {
    const decoded = decodeMatchup(
      withScores({
        TOV: {
          season: {
            components: { traditional: cell(0.1), play_types: cell(0.04) },
            blend: cell(0.07),
          },
          last_15: { components: { traditional: cell(-0.02) } },
        },
      }),
    ).players[0].scores.TOV;
    expect(decoded).toEqual({
      season: {
        components: { traditional: cell(0.1), playTypes: cell(0.04) },
        blend: cell(0.07),
        missingInputs: [],
      },
      last15: { components: { traditional: cell(-0.02) }, blend: null, missingInputs: [] },
    });
  });

  test.each([
    [
      'a TOV window with two components and no Blend',
      'TOV',
      { components: { traditional: cell(0.1), play_types: cell(0.04) }, blend: null },
    ],
    [
      'a TOV window with two components and an omitted Blend',
      'TOV',
      { components: { traditional: cell(0.1), play_types: cell(0.04) } },
    ],
    [
      'a Shot zones component on TOV',
      'TOV',
      { components: { traditional: cell(0.1), shot_zones: cell(0.04) }, blend: cell(0.07) },
    ],
    ...['STL', 'BLK', 'STKS'].map((market) => [
      `a Play types component on ${market}`,
      market,
      { components: { traditional: cell(0.1), play_types: cell(0.04) }, blend: cell(0.07) },
    ]),
  ])('still rejects %s', (_label, market, window) => {
    expect(() =>
      decodeMatchup(withScores({ [market]: { season: window, last_15: window } })),
    ).toThrow('invalid response');
  });
});

// A Rotation Player (crf04/statsplus#459): listed on a scheduled Matchup for
// his recent minutes, with no line in CourtAI's books.
const rotationRow = () => ({
  canonical_id: 1001,
  name: 'Rotation Guy',
  team_id: 1,
  tricode: 'LAL',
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
      game_id: '0022500106',
      game_date: '2026-01-13',
      matchup: 'LAL @ MIA',
      minutes: 12,
      stats: {},
    },
  ],
  season_averages: {},
  last_10_minutes: [12],
  diet_shares: JSON.parse(JSON.stringify(payload.players[0].diet_shares)),
  injury_badge_ref: null,
  scores: JSON.parse(JSON.stringify(payload.players[0].scores)),
});

const currentPayload = () => {
  const candidate = JSON.parse(JSON.stringify(payload));
  candidate.experience = {
    mode: 'current',
    player_source: 'player_pool',
    sections: {
      schedule: experienceSection('available', 'event_catalog', 'current_season_catalog'),
      participants: experienceSection('available', 'player_pool', 'posted_markets'),
      season_defense: experienceSection('available', 'team_matchup_publication', 'pregame'),
      last_15_defense: experienceSection('available', 'team_matchup_publication', 'pregame'),
      injuries: experienceSection('unavailable', 'rotowire', 'current', 'disabled'),
    },
  };
  return candidate;
};

const withRotation = (candidate) => {
  candidate.players.push(rotationRow());
  return candidate;
};

test.each([
  ['a current experience block', currentPayload],
  ['no experience block', () => JSON.parse(JSON.stringify(payload))],
])('reads a Rotation Player after the pool on a Matchup with %s', (_name, build) => {
  const [pool, rotation] = decodeMatchup(withRotation(build())).players;

  expect(pool.playerSource).toBe('player_pool');
  expect(rotation).toEqual(
    expect.objectContaining({
      id: 1001,
      name: 'Rotation Guy',
      playerSource: 'rotation',
      postedMarkets: [],
      statCategories: [],
      provenance: {},
      lines: {},
      linePrices: {},
      bookLines: {},
      focalGameLine: null,
      seasonScoring: 5,
      seasonAverages: {},
      lastFiveGames: [
        {
          gameId: '0022500106',
          gameDate: '2026-01-13',
          matchup: 'LAL @ MIA',
          minutes: 12,
          stats: {},
        },
      ],
      last10Minutes: [12],
    }),
  );
  expect(Object.keys(rotation.scores)).toEqual(['PTS', 'FGA']);
  expect(rotation.scores.PTS.season.blend).toEqual({ value: 0.12, thin: false });
  expect(rotation.dietShares.playTypes).toEqual([
    {
      key: 'Transition',
      season: {
        share: 0.19,
        volume: 102,
        gamesPlayed: 20,
        volumeUnit: 'possessions',
        volumePerGame: 5.1,
        leagueAverageShare: 0.09,
        sigmaDeviation: 1.3,
      },
    },
  ]);
});

test.each([
  [
    'a pool player with no posted markets',
    (candidate) => {
      Object.assign(candidate.players[0], {
        posted_markets: [],
        stat_categories: [],
        provenance: {},
        lines: {},
      });
    },
  ],
  [
    'a Matchup whose experience claims rotation participants',
    (candidate) => {
      candidate.experience.player_source = 'rotation';
    },
  ],
  [
    'an unknown participant source',
    (candidate) => {
      candidate.players[1].player_source = 'bench';
    },
  ],
  [
    'a Rotation Player with a posted market',
    (candidate) => {
      Object.assign(candidate.players[1], {
        posted_markets: ['PTS'],
        stat_categories: ['PTS'],
        provenance: { prizepicks: ['PTS'] },
      });
    },
  ],
  [
    'a Rotation Player with stat categories',
    (candidate) => {
      candidate.players[1].stat_categories = ['PTS'];
    },
  ],
  [
    'a Rotation Player with provenance',
    (candidate) => {
      candidate.players[1].provenance = { prizepicks: ['PTS'] };
    },
  ],
  [
    'a Rotation Player with a posted line',
    (candidate) => {
      candidate.players[1].lines = { prizepicks: { PTS: 5.5 } };
    },
  ],
  [
    'a Rotation Player with a focal game line',
    (candidate) => {
      candidate.players[1].focal_game_line = {
        game_id: '0022500584',
        game_date: '2026-01-15',
        matchup: 'LAL @ BOS',
        minutes: 12,
        stats: {},
      };
    },
  ],
  [
    'a Rotation Player with a season average',
    (candidate) => {
      candidate.players[1].season_averages = { PTS: 4.2 };
    },
  ],
])('rejects %s on a scheduled Matchup', (_name, mutate) => {
  const candidate = withRotation(currentPayload());
  expect(() => decodeMatchup(candidate)).not.toThrow();
  mutate(candidate);
  expect(() => decodeMatchup(candidate)).toThrow('invalid response');
});

test('rejects a Rotation Player on a historical Matchup', () => {
  const candidate = historicalPayload();
  expect(() => decodeMatchup(candidate)).not.toThrow();
  candidate.players.push(rotationRow());
  expect(() => decodeMatchup(candidate)).toThrow('invalid response');
});
