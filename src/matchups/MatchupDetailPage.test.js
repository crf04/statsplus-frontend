import { execFileSync } from 'node:child_process';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter as Router, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { createTarget, fetchDietBaselines, fetchTargetPreview } from '../targets/targetsApi';
import { fetchMatchup, fetchMatchupSelection } from './matchupApi';
import { payload as rawMatchupPayload } from './matchupPayloadFixture';
import MatchupDetailPage from './MatchupDetailPage';
import { fetchSeasons } from '../seasonsApi';
import { legacySeasons, publishedOnlySeasons, unpublishedSeasons } from '../seasonChoicesFixture';
import { seasonRefusalOr } from '../servingSeason';
import { fetchGameLogsData } from '../gameLogsApi';
import { apiClient } from '../config';

// The Matchup settings ride the URL, and a router renders each navigation in a
// transition. user-event 13 fires its clicks outside act, so a transition
// would land after the assertions that follow a click.
const MemoryRouter = (props) => <Router useTransitions={false} {...props} />;

jest.mock('../contexts/AuthContext');
jest.mock('./matchupApi');
// The card's game-log bars read Game Logs; the rest of the module stays real.
jest.mock('../gameLogsApi', () => ({
  ...jest.requireActual('../gameLogsApi'),
  fetchGameLogsData: jest.fn(),
}));
jest.mock('../seasonsApi', () => ({ fetchSeasons: jest.fn() }));
jest.mock('../targets/targetsApi', () => ({
  createTarget: jest.fn(),
  fetchDietBaselines: jest.fn(),
  fetchTargetPreview: jest.fn(),
}));

const value = (allowedPer48, percentVsLeagueAverage, sigmaDeviation, rank) => ({
  allowedPer48,
  percentVsLeagueAverage,
  sigmaDeviation,
  rank,
});
const defensiveColumns = {
  OPP_TOV: {
    season: { per48: 14.2, percentVsLeagueAverage: 8 },
    last15: { per48: 12.9, percentVsLeagueAverage: -3 },
  },
  OPP_STL: {
    season: { per48: 7.1, percentVsLeagueAverage: -5 },
    last15: { per48: 7.8, percentVsLeagueAverage: 4 },
  },
  OPP_BLK: {
    season: { per48: 5.4, percentVsLeagueAverage: 11 },
    last15: { per48: 4.7, percentVsLeagueAverage: -2 },
  },
};
const score = (season, last15 = season) => ({
  season: {
    components: { playTypes: { value: season, thin: false } },
    blend: { value: season, thin: false },
    missingInputs: [],
  },
  last15: {
    components: { playTypes: { value: last15, thin: false } },
    blend: { value: last15, thin: false },
    missingInputs: [],
  },
});

const matchup = {
  game: {
    gameId: 'game-1',
    away: { teamId: 1, tricode: 'LAL' },
    home: { teamId: 2, tricode: 'BOS' },
    scheduledAt: '2026-01-16T00:30:00.000Z',
    status: 'scheduled',
    statusLabel: 'Scheduled',
    preseason: false,
  },
  experience: { mode: 'current', playerSource: 'player_pool', sections: null },
  league: {
    surfaceAvailability: Object.fromEntries(
      ['playTypes', 'shotZones', 'shotTypes', 'assistLocations', 'traditional'].map((base) => [
        base,
        {
          season: { status: 'available', unavailableReason: null },
          last15: { status: 'available', unavailableReason: null },
        },
      ]),
    ),
  },
  teams: [
    {
      teamId: 1,
      tricode: 'LAL',
      name: 'Los Angeles Lakers',
      defenseSheet: {
        playTypes: [],
        // Either team's sheet can be read, so either team's rows are
        // capturable; the opponent a Target names is whichever sheet is open.
        shotZones: [
          {
            key: 'Corner 3:FGA',
            sliceKey: 'Corner 3',
            label: 'Corner three',
            markets: ['REB'],
            season: value(9.4, 7, 1.1, 24),
            last15: value(9.1, 5, 0.9, 21),
          },
        ],
      },
      defensiveColumns,
    },
    {
      teamId: 2,
      tricode: 'BOS',
      name: 'Boston Celtics',
      defenseSheet: {
        playTypes: [
          {
            // A sheet row's key pairs the slice with a stat, so a Qualifier
            // written from `key` would name a slice the diet has never heard of.
            key: 'Transition:PTS',
            sliceKey: 'Transition',
            label: 'Transition PTS',
            markets: ['PTS', 'FGA'],
            season: value(18.4, 12.34, 1.4, 27),
            last15: value(15.2, -8.26, -1.1, 5),
          },
          {
            key: 'Isolation:PTS',
            sliceKey: 'Isolation',
            label: 'Isolation PTS',
            markets: ['PTS'],
            season: value(8.1, 2, 0.4, 16),
            last15: value(8.4, 4, 0.5, 18),
          },
        ],
        shotZones: [
          {
            key: 'Above the Break 3:FGA',
            sliceKey: 'Above the Break 3',
            label: 'Above the Break 3 FGA',
            markets: ['FGA', 'FG3A'],
            season: value(10.2, -11, -1.3, 3),
            last15: value(11, -6, -0.7, 9),
          },
        ],
        // Traditional is a team-only base with no diet counterpart, so its rows
        // are the ones a Qualifier can never be written from.
        traditional: [
          {
            key: 'OPP_TOV',
            sliceKey: 'OPP_TOV',
            label: 'OPP TOV',
            markets: ['TOV'],
            season: value(14.2, 8, 1.2, 26),
            last15: value(12.9, -3, -1.1, 6),
          },
        ],
      },
      defensiveColumns,
    },
  ],
  players: [
    {
      id: 1630559,
      name: 'Austin Reaves',
      teamId: 1,
      tricode: 'LAL',
      statCategories: ['PTS', 'FG3A'],
      playerSource: 'player_pool',
      focalGameLine: null,
      provenance: { prizepicks: ['PTS', 'FG3A'], underdog: ['PTS'] },
      // PrizePicks posts his points without a number; Underdog's is the line.
      lines: { underdog: { PTS: 21.5 } },
      seasonScoring: 20.1,
      last10Minutes: [32, 35, 34],
      injuryBadgeRef: 'injury-1',
      dietShares: {
        playTypes: [
          {
            key: 'Transition',
            season: {
              share: 0.18,
              volumePerGame: 4,
              sigmaDeviation: 1.2,
              leagueAverageShare: 0.094,
            },
          },
        ],
      },
      scores: { PTS: score(0.21, 0.03), FG3A: score(0.07, 0.02) },
    },
    {
      id: 2544,
      name: 'LeBron James',
      teamId: 1,
      tricode: 'LAL',
      statCategories: ['PTS', 'FGA'],
      playerSource: 'player_pool',
      focalGameLine: null,
      provenance: { prizepicks: ['PTS', 'FGA'], underdog: ['PTS'] },
      // The books disagree on his points; no book has posted his FGA number.
      lines: { prizepicks: { PTS: 27.5 }, underdog: { PTS: 26.5 } },
      seasonScoring: 25.4,
      last10Minutes: [35, 36, 38],
      injuryBadgeRef: null,
      dietShares: {
        playTypes: [
          {
            key: 'Transition',
            season: { share: 0.19, volumePerGame: 5, sigmaDeviation: 1.3 },
          },
        ],
      },
      scores: { PTS: score(0.12, -0.01), FGA: score(0.04, 0.02) },
    },
    {
      id: 1628369,
      name: 'Jayson Tatum',
      teamId: 2,
      tricode: 'BOS',
      statCategories: ['REB'],
      playerSource: 'player_pool',
      focalGameLine: null,
      provenance: { prizepicks: ['REB'] },
      lines: {},
      seasonScoring: 27.2,
      last10Minutes: [36, 37, 38],
      injuryBadgeRef: null,
      dietShares: {
        playTypes: [],
        // Under the display gate, so no chip renders. The league average is
        // published on the fact either way, and capture reads it either way.
        shotZones: [
          {
            key: 'Corner 3',
            season: {
              share: 0.14,
              volumePerGame: 3.4,
              sigmaDeviation: 0.4,
              leagueAverageShare: 0.128,
            },
          },
        ],
      },
      scores: { REB: score(0.08) },
    },
  ],
  injuries: {
    status: 'fresh',
    unavailableReason: null,
    retrievedAt: '2026-01-15T11:55:00Z',
    source: 'rotowire',
    sourceUrl: 'https://example.com/injuries',
    teams: [
      {
        tricode: 'LAL',
        entries: [
          {
            id: 'injury-1',
            playerName: 'Austin Reaves',
            status: null,
            rawStatus: 'Game-time decision',
            reason: 'Left calf soreness',
            sourceUrl: 'https://example.com/austin',
          },
        ],
      },
    ],
  },
  freshness: {
    schedule: { status: 'fresh', retrievedAt: '2026-01-15T10:00:00Z' },
    pool: { status: 'fresh', retrievedAt: '2026-01-15T11:50:00Z', providers: [] },
    stats: { status: 'fresh', retrievedAt: '2026-01-15T10:00:00Z' },
    injuries: { status: 'fresh', retrievedAt: '2026-01-15T11:55:00Z' },
  },
};

// `fetchMatchup` resolves the decoded Matchup with the response it decoded,
// which the player sheet's matchup card reads. A hand-built Matchup has no
// response, so its scores are restated in the response's shape.
const snakeKey = (key) => key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
const responseWindow = (window) => ({
  components: Object.fromEntries(
    Object.entries(window.components).map(([base, cell]) => [snakeKey(base), cell]),
  ),
  blend: window.blend,
  missing_inputs: window.missingInputs ?? [],
});
const fetched = (decoded) => ({
  ...decoded,
  response: decoded.response ?? {
    players: decoded.players.map((player) => ({
      canonical_id: player.id,
      name: player.name,
      scores: Object.fromEntries(
        Object.entries(player.scores).map(([market, windows]) => [
          market,
          { season: responseWindow(windows.season), last_15: responseWindow(windows.last15) },
        ]),
      ),
      season_averages: player.seasonAverages ?? {},
    })),
    teams: decoded.teams.map((team) => ({ tricode: team.tricode })),
  },
});
const decodeFetched = (raw) => ({
  ...jest.requireActual('./matchupApi').decodeMatchup(raw),
  response: raw,
});

beforeEach(() => {
  jest.clearAllMocks();
  window.localStorage.clear();
  useAuth.mockReturnValue({ isAuthenticated: true, loading: false });
  fetchSeasons.mockResolvedValue(legacySeasons);
  fetchMatchup.mockResolvedValue(fetched(matchup));
  fetchGameLogsData.mockReturnValue(new Promise(() => {}));
  fetchTargetPreview.mockResolvedValue(capturePreview);
  fetchDietBaselines.mockResolvedValue({ shares: {} });
  fetchMatchupSelection.mockResolvedValue({
    playerId: 2544,
    h2h: {
      thin: true,
      rows: [
        {
          date: '2025-12-25',
          matchup: 'LAL vs. BOS',
          minutes: 36,
          stats: { PTS: 31, FGA: 19 },
          deltas: { PTS: 0.083, FGA: 0.018 },
          average: false,
        },
        {
          date: null,
          matchup: 'AVG',
          minutes: 36,
          stats: { PTS: 31, FGA: 19 },
          deltas: { PTS: 0.083, FGA: 0.018 },
          average: true,
        },
      ],
    },
    archetype: { thin: false, rows: [] },
  });
});

test('links every displayed player name to that player’s game logs', async () => {
  renderMatchup();

  const lebronCard = await screen.findByRole('article', { name: 'LeBron James player' });
  const reavesCard = screen.getByRole('article', { name: 'Austin Reaves player' });
  const lebronLink = within(lebronCard).getByRole('link', { name: 'LeBron James game logs' });
  const reavesLink = within(reavesCard).getByRole('link', { name: 'Austin Reaves game logs' });
  expect(lebronLink).toHaveAttribute('href', '/?player_name=LeBron+James&season_filter=2025-26');
  expect(reavesLink).toHaveAttribute('href', '/?player_name=Austin+Reaves&season_filter=2025-26');
  // The name is the link: no second "Game logs" label on the card.
  expect(lebronLink).toHaveTextContent('LeBron James');
  expect(within(lebronCard).getByRole('heading', { level: 3 })).toContainElement(lebronLink);
  expect(within(lebronCard).queryByText('Game logs')).not.toBeInTheDocument();
});

test('shows the matchup-detail preseason caveat only for preseason games', async () => {
  const regular = renderMatchup();
  await screen.findByRole('heading', { name: 'What BOS allows' });
  expect(screen.queryByRole('note', { name: 'Preseason matchup caveat' })).not.toBeInTheDocument();
  regular.unmount();

  fetchMatchup.mockResolvedValueOnce(
    fetched({
      ...matchup,
      game: { ...matchup.game, preseason: true },
    }),
  );
  renderMatchup();

  expect(await screen.findByRole('note', { name: 'Preseason matchup caveat' })).toHaveTextContent(
    'Preseason matchup — current-season samples may be limited.',
  );
});

test('toggles delivered windows and applies a two-sided sigma filter without refetching', async () => {
  renderMatchup();

  expect(await screen.findByRole('heading', { name: 'What BOS allows' })).toBeVisible();
  // The page opens on PTS, which hides the attempts-only Above-the-break slice.
  await pickMarket('All');
  expect(sheetRowNames()).toEqual([
    'Transition',
    'Isolation',
    'Above-the-break 3s',
    'Turnovers forced',
  ]);
  expect(sheetRow('Isolation')).toHaveTextContent('+2%');
  expect(sheetRow('Transition')).toHaveTextContent('+12%');

  await userEvent.click(screen.getByRole('button', { name: 'L15' }));
  expect(sheetRow('Transition')).toHaveTextContent('−8%');
  expect(fetchMatchup).toHaveBeenCalledTimes(1);

  await userEvent.click(screen.getByRole('button', { name: 'Season' }));
  // Two-sided: −1.3σ clears the 1σ floor as readily as +1.4σ does.
  await userEvent.click(screen.getByRole('button', { name: 'At least 1 sigma' }));
  expect(sheetRowNames()).toEqual(['Transition', 'Above-the-break 3s', 'Turnovers forced']);
  await userEvent.click(screen.getByRole('button', { name: 'At least 2 sigma' }));
  expect(sheetRowNames()).toEqual([]);
  expect(screen.getByText('No Defense Sheet rows match these controls.')).toBeVisible();
  expect(fetchMatchup).toHaveBeenCalledTimes(1);
});

test.each([
  ['posted', (player) => (player.statCategories = ['PTS'])],
  [
    'scored with no line (statsplus#457)',
    (player) => {
      player.statCategories = ['REB'];
      player.scores.PTS = matchup.players[0].scores.PTS;
    },
  ],
])('lists who leans on a slice in a market they are %s, most first', async (_name, setMarket) => {
  const candidate = JSON.parse(JSON.stringify(matchup));
  candidate.players.forEach((player, index) => {
    player.teamId = 1;
    setMarket(player);
    player.dietShares.playTypes = [
      {
        key: 'Transition',
        season: {
          share: [0.31, 0.05, 0.37][index],
          volumePerGame: 1,
          leagueAverageShare: 0.25,
          sigmaDeviation: [0.6, -2, 1.2][index],
        },
      },
    ];
  });
  fetchMatchup.mockResolvedValueOnce(fetched(candidate));
  renderMatchup();

  const leans = await screen.findByRole('list', { name: 'Players leaning on Transition' });
  expect(
    within(leans)
      .getAllByRole('listitem')
      .map((item) => item.textContent),
  ).toEqual(['Jayson Tatum 37%', 'Austin Reaves 31%']);
  // LeBron leans on it 2σ less than league: a soft spot is not his.
  expect(within(leans).queryByText('LeBron James')).not.toBeInTheDocument();
});

test('highlights a slice the selected player leans on, not one he uses less than league', async () => {
  const highlighted = async (sigmaDeviation) => {
    const candidate = JSON.parse(JSON.stringify(matchup));
    const reaves = candidate.players.find((player) => player.id === 1630559);
    reaves.dietShares.playTypes = [
      {
        key: 'Transition',
        season: { share: 0.2, volumePerGame: 4, leagueAverageShare: 0.25, sigmaDeviation },
      },
    ];
    fetchMatchup.mockResolvedValueOnce(fetched(candidate));
    const { unmount } = renderMatchup('/matchups/game-1?player=1630559');
    await screen.findByRole('heading', { name: 'What BOS allows' });
    const result = sheetRow('Transition').classList.contains('selection-why');
    unmount();
    return result;
  };

  expect(await highlighted(1.2)).toBe(true);
  expect(await highlighted(-1.2)).toBe(false);
});

test('names an unavailable surface window while leaving available surfaces usable', async () => {
  const candidate = JSON.parse(JSON.stringify(matchup));
  candidate.league.surfaceAvailability.playTypes.last15 = {
    status: 'unavailable',
    unavailableReason: 'provider_unsupported',
  };
  candidate.teams.forEach((team) => {
    team.defenseSheet.playTypes.forEach((row) => {
      row.last15 = null;
    });
  });
  const lebron = candidate.players.find((player) => player.id === 2544);
  lebron.statCategories.push('AST');
  lebron.scores.AST = score(0.05);
  candidate.teams.find((team) => team.tricode === 'BOS').defenseSheet.assistLocations = [
    {
      key: 'AtRimAssists',
      sliceKey: 'AtRimAssists',
      label: 'AtRimAssists',
      markets: ['AST'],
      season: value(11, 13, 1.5, 28),
      last15: value(10, 9, 1.1, 24),
    },
  ];
  fetchMatchup.mockResolvedValueOnce(fetched(candidate));
  renderMatchup();
  await screen.findByRole('heading', { name: 'What BOS allows' });
  await userEvent.click(screen.getByRole('button', { name: 'L15' }));
  expect(
    screen.getByText('Play types unavailable for Last 15: provider_unsupported.'),
  ).toBeVisible();

  await pickMarket('AST');
  expect(
    screen.queryByText('Play types unavailable for Last 15: provider_unsupported.'),
  ).not.toBeInTheDocument();
  expect(sheetRowNames()).toEqual(['At the rim']);
});

test('renders one relevant traditional unavailability notice for All and specific markets', async () => {
  const candidate = JSON.parse(JSON.stringify(matchup));
  candidate.league.surfaceAvailability.traditional.last15 = {
    status: 'unavailable',
    unavailableReason: 'not_stored',
  };
  candidate.teams.forEach((team) => {
    team.defenseSheet.traditional = [
      {
        key: 'OPP_REB',
        sliceKey: 'OPP_REB',
        label: 'OPP REB',
        markets: ['REB'],
        season: value(45, -8, -1.2, 4),
        last15: null,
      },
      {
        key: 'OPP_TOV',
        sliceKey: 'OPP_TOV',
        label: 'OPP TOV',
        markets: ['TOV'],
        season: value(14.8, 10, 1.3, 25),
        last15: null,
      },
    ];
    Object.values(team.defensiveColumns).forEach((column) => {
      column.last15 = null;
    });
  });
  const lebron = candidate.players.find((player) => player.id === 2544);
  lebron.statCategories.push('TOV', 'AST');
  lebron.scores.TOV = {
    season: {
      components: { traditional: { value: 0.03, thin: false } },
      blend: null,
      missingInputs: [],
    },
    last15: {
      components: { traditional: { value: 0.02, thin: false } },
      blend: null,
      missingInputs: [],
    },
  };
  lebron.scores.AST = score(0.05);
  fetchMatchup.mockResolvedValueOnce(fetched(candidate));
  renderMatchup();
  await screen.findByRole('heading', { name: 'What BOS allows' });
  await pickMarket('All');
  await userEvent.click(screen.getByRole('button', { name: 'L15' }));
  expect(screen.getAllByText('Box score unavailable for Last 15: not_stored.')).toHaveLength(1);

  await pickMarket('TOV');
  expect(screen.getAllByText('Box score unavailable for Last 15: not_stored.')).toHaveLength(1);

  await pickMarket('AST');
  expect(
    screen.queryByText('Box score unavailable for Last 15: not_stored.'),
  ).not.toBeInTheDocument();
});

test.each(['insufficient_governed_games', 'window_not_ready'])(
  'explains a Last-15 window withheld for %s in a sentence',
  async (reason) => {
    const candidate = JSON.parse(JSON.stringify(matchup));
    candidate.league.surfaceAvailability.traditional.last15 = {
      status: 'unavailable',
      unavailableReason: reason,
    };
    fetchMatchup.mockResolvedValueOnce(fetched(candidate));
    renderMatchup();
    await screen.findByRole('heading', { name: 'What BOS allows' });
    await pickMarket('All');
    await userEvent.click(screen.getByRole('button', { name: 'L15' }));
    expect(
      screen.getByText(
        'Box score unavailable for Last 15: Last 15 has not opened yet; it opens once every team has played 15 games.',
      ),
    ).toBeVisible();
    expect(screen.queryByText(new RegExp(reason))).not.toBeInTheDocument();
  },
);

test('names an unavailable OPP_REB window without hiding other traditional markets', async () => {
  const candidate = JSON.parse(JSON.stringify(matchup));
  candidate.teams.find((team) => team.tricode === 'BOS').defenseSheet.traditional = [
    {
      key: 'OPP_REB',
      sliceKey: 'OPP_REB',
      label: 'OPP REB',
      markets: ['REB'],
      season: value(45, -8, -1.2, 4),
      last15: null,
    },
    {
      key: 'OPP_TOV',
      sliceKey: 'OPP_TOV',
      label: 'OPP TOV',
      markets: ['TOV'],
      season: value(14.8, 10, 1.3, 25),
      last15: value(13.4, 5, 1.1, 22),
    },
  ];
  const lebron = candidate.players.find((player) => player.id === 2544);
  lebron.statCategories.push('REB', 'TOV');
  fetchMatchup.mockResolvedValueOnce(fetched(candidate));
  renderMatchup();
  await screen.findByRole('heading', { name: 'What BOS allows' });
  await pickMarket('All');
  expect(sheetRow('Rebounds')).toHaveTextContent('−8%');
  await userEvent.click(screen.getByRole('button', { name: 'L15' }));

  expect(screen.getByText('Opponent rebounds unavailable for Last 15.')).toBeVisible();
  expect(sheetRowNames()).toContain('Turnovers forced');
  expect(sheetRowNames()).not.toContain('Rebounds');
  expect(screen.queryByText('No Defense Sheet rows match these controls.')).not.toBeInTheDocument();

  await pickMarket('REB');
  expect(screen.getAllByText('Opponent rebounds unavailable for Last 15.')).toHaveLength(1);
  expect(sheetRowNames()).toEqual([]);
  expect(screen.queryByText('No Defense Sheet rows match these controls.')).not.toBeInTheDocument();

  await pickMarket('TOV');
  expect(screen.queryByText('Opponent rebounds unavailable for Last 15.')).not.toBeInTheDocument();
  expect(sheetRowNames()).toEqual(['Turnovers forced']);
});

test('names every Traditional row a Last 15 window lacks', async () => {
  const candidate = JSON.parse(JSON.stringify(matchup));
  const row = (key, markets, last15) => ({
    key,
    sliceKey: key,
    label: key,
    markets,
    season: value(45, 12, 1.4, 25),
    last15,
  });
  candidate.teams.find((team) => team.tricode === 'BOS').defenseSheet.traditional = [
    row('OPP_PTS', ['PTS', 'PA', 'PR', 'PRA'], null),
    row('OPP_AST', ['AST', 'PA', 'RA', 'PRA'], null),
    row('OPP_FTM', ['FTM'], null),
    row('OPP_TOV', ['TOV'], value(13.4, 5, 1.1, 22)),
  ];
  const lebron = candidate.players.find((player) => player.id === 2544);
  lebron.statCategories.push('AST', 'FTM', 'TOV');
  fetchMatchup.mockResolvedValueOnce(fetched(candidate));
  renderMatchup();
  await screen.findByRole('heading', { name: 'What BOS allows' });
  await pickMarket('All');
  expect(sheetRowNames()).toEqual(expect.arrayContaining(['Points', 'Assists', 'FT made']));
  await userEvent.click(screen.getByRole('button', { name: 'L15' }));

  expect(
    screen.getByText('Opponent points, assists, and FT made unavailable for Last 15.'),
  ).toBeVisible();
  expect(sheetRowNames()).toContain('Turnovers forced');
  expect(sheetRowNames()).not.toContain('Assists');

  await pickMarket('AST');
  expect(screen.getByText('Opponent assists unavailable for Last 15.')).toBeVisible();
  expect(sheetRowNames()).toEqual([]);
  expect(screen.queryByText('No Defense Sheet rows match these controls.')).not.toBeInTheDocument();

  await pickMarket('TOV');
  expect(screen.queryByText(/unavailable for Last 15\./)).not.toBeInTheDocument();
  expect(sheetRowNames()).toEqual(['Turnovers forced']);
});

test('renders governed traditional sheet rows without duplicate defensive columns', async () => {
  const candidate = JSON.parse(JSON.stringify(matchup));
  candidate.teams.find((team) => team.tricode === 'BOS').defenseSheet.traditional = [
    ['OPP_REB', ['REB', 'PR', 'RA', 'PRA'], 45, -1.2],
    ['OPP_TOV', ['TOV'], 15.8, 1.3],
    ['OPP_STL', ['STL', 'STKS'], 6.9, -1.1],
    ['OPP_BLK', ['BLK', 'STKS'], 5.8, 1.4],
  ].map(([key, markets, allowed, sigma], index) => ({
    key,
    sliceKey: key,
    label: key.replace('_', ' '),
    markets,
    season: value(allowed, 8 - index, sigma, 22),
    last15: value(allowed - 0.5, 4, sigma, 18),
  }));
  fetchMatchup.mockResolvedValueOnce(fetched(candidate));
  renderMatchup();
  await screen.findByRole('heading', { name: 'What BOS allows' });
  await pickMarket('All');

  const boxScore = screen.getByRole('region', { name: 'Box score' });
  expect(
    within(boxScore)
      .getAllByRole('article')
      .map((row) => row.getAttribute('aria-label')),
  ).toEqual(['Rebounds', 'Turnovers forced', 'Steals', 'Blocks']);
  expect(within(boxScore).queryByText(/OPP/)).not.toBeInTheDocument();
});

test('shows the Rebound Types section for REB and not for PTS', async () => {
  const candidate = JSON.parse(JSON.stringify(matchup));
  candidate.league.surfaceAvailability.reboundTypes = {
    season: { status: 'available', unavailableReason: null },
    last15: { status: 'available', unavailableReason: null },
  };
  candidate.teams.find((team) => team.tricode === 'BOS').defenseSheet.reboundTypes = [
    ['DefTwoPtRebounds', 22.1, 9, 1.4, 25],
    ['DefThreePtRebounds', 9.3, -12, -1.5, 4],
    ['FTDefRebounds', 1.2, 5, 1.1, 18],
    ['OffTwoPtRebounds', 7.4, 14, 1.6, 27],
    ['OffThreePtRebounds', 3.1, 6, 1.2, 19],
    ['FTOffRebounds', 0.8, -7, -1.3, 12],
  ].map(([key, allowed, percent, sigma, rank]) => ({
    key,
    sliceKey: key,
    label: key,
    markets: ['REB', 'PR', 'RA', 'PRA'],
    season: value(allowed, percent, sigma, rank),
    last15: value(allowed, percent, sigma, rank),
  }));
  const lebron = candidate.players.find((player) => player.id === 2544);
  lebron.statCategories.push('REB');
  const reboundShare = (share, volumePerGame) => [
    {
      key: 'OffTwoPtRebounds',
      season: { share, volumePerGame, sigmaDeviation: 1.8, leagueAverageShare: 0.05 },
    },
  ];
  // LeBron clears both floors; Austin leans nearly as far but boards under one a game, so his lean is shown thin.
  const austin = candidate.players.find((player) => player.id === 1630559);
  austin.statCategories.push('REB');
  austin.scores.REB = austin.scores.PTS;
  austin.dietShares.reboundTypes = reboundShare(0.3, 0.6);
  lebron.scores.REB = lebron.scores.PTS;
  lebron.dietShares.reboundTypes = reboundShare(0.38, 2.4);
  fetchMatchup.mockResolvedValueOnce(fetched(candidate));
  renderMatchup();
  await screen.findByRole('heading', { name: 'What BOS allows' });

  await pickMarket('REB');
  const section = screen.getByRole('region', { name: 'Rebound Types' });
  expect(
    within(section)
      .getAllByRole('article')
      .map((row) => row.getAttribute('aria-label')),
  ).toEqual([
    'OREB off 2PT misses',
    'DREB off 2PT misses',
    'OREB off 3PT misses',
    'DREB off FT misses',
    'OREB off FT misses',
    'DREB off 3PT misses',
  ]);
  expect(within(section).getByRole('article', { name: 'OREB off 2PT misses' })).toHaveTextContent(
    '+14%',
  );
  const leans = within(section).getByRole('list', {
    name: 'Players leaning on OREB off 2PT misses',
  });
  const items = within(leans).getAllByRole('listitem');
  expect(items.map((item) => item.textContent)).toEqual([
    'Austin Reaves 30% · thin',
    'LeBron James 38%',
  ]);
  expect(items[0]).toHaveAttribute(
    'title',
    '30% of his rebounds · thin sample (0.6 rebounds per game)',
  );
  expect(items[1]).toHaveAttribute('title', '38% of his rebounds');
  expect(
    within(section).queryByRole('button', { name: /Save .* as a Target/ }),
  ).not.toBeInTheDocument();

  await pickMarket('PTS');
  expect(screen.queryByRole('region', { name: 'Rebound Types' })).not.toBeInTheDocument();
});

test('an unavailable Rebound Types base explains itself for REB and stays silent for PTS', async () => {
  const candidate = JSON.parse(JSON.stringify(matchup));
  candidate.league.surfaceAvailability.reboundTypes = {
    season: { status: 'available', unavailableReason: null },
    last15: { status: 'missing', unavailableReason: 'window_not_ready' },
  };
  candidate.teams.find((team) => team.tricode === 'BOS').defenseSheet.reboundTypes = [];
  const lebron = candidate.players.find((player) => player.id === 2544);
  lebron.statCategories.push('REB');
  fetchMatchup.mockResolvedValueOnce(fetched(candidate));
  renderMatchup();
  await screen.findByRole('heading', { name: 'What BOS allows' });

  await userEvent.click(screen.getByRole('button', { name: 'L15' }));
  await pickMarket('REB');
  expect(screen.getByRole('heading', { name: 'Rebound Types' })).toBeVisible();
  expect(
    screen.getByText(
      'Rebound Types unavailable for Last 15: Last 15 has not opened yet; it opens once every team has played 15 games.',
    ),
  ).toBeVisible();

  await pickMarket('PTS');
  expect(screen.queryByRole('heading', { name: 'Rebound Types' })).not.toBeInTheDocument();
  expect(screen.queryByText(/Rebound Types unavailable/)).not.toBeInTheDocument();
});

test('an inactive Rebound Types publication reads as not published yet', async () => {
  const candidate = JSON.parse(JSON.stringify(matchup));
  candidate.league.surfaceAvailability.reboundTypes = {
    season: { status: 'missing', unavailableReason: 'publication_inactive' },
    last15: { status: 'missing', unavailableReason: 'publication_inactive' },
  };
  candidate.teams.find((team) => team.tricode === 'BOS').defenseSheet.reboundTypes = [];
  const lebron = candidate.players.find((player) => player.id === 2544);
  lebron.statCategories.push('REB');
  fetchMatchup.mockResolvedValueOnce(fetched(candidate));
  renderMatchup();
  await screen.findByRole('heading', { name: 'What BOS allows' });

  await pickMarket('REB');
  expect(
    screen.getByText('Rebound Types unavailable for Season: Not published yet.'),
  ).toBeVisible();
  expect(screen.queryByText(/publication_inactive/)).not.toBeInTheDocument();
});

test('lists play types by points only, never by possessions', async () => {
  const candidate = JSON.parse(JSON.stringify(matchup));
  const boston = candidate.teams.find((team) => team.tricode === 'BOS');
  // Isolation's points sit near league; its possessions would not.
  boston.defenseSheet.playTypes.push({
    key: 'Isolation:POSS',
    sliceKey: 'Isolation',
    label: 'Isolation POSS',
    markets: ['PTS'],
    season: value(14.9, 31, 1.6, 28),
    last15: value(13.1, 6, 0.9, 22),
  });
  fetchMatchup.mockResolvedValueOnce(fetched(candidate));
  renderMatchup();
  await screen.findByRole('heading', { name: 'What BOS allows' });
  const playTypeRows = () =>
    within(screen.getByRole('region', { name: 'Play types' }))
      .getAllByRole('article')
      .map((row) => row.getAttribute('aria-label'));
  expect(playTypeRows()).toEqual(['Transition', 'Isolation']);
  // One Points measure per slice: the possession row's +31% never shows.
  expect(sheetRow('Isolation')).toHaveTextContent('+2%');
  expect(sheetRow('Isolation')).not.toHaveTextContent('31%');

  await userEvent.click(screen.getByRole('button', { name: 'At least 1 sigma' }));
  expect(playTypeRows()).toEqual(['Transition']);
  expect(screen.getByText(/1 close to average hidden\./)).toBeVisible();
});

test('renders a reading with no league comparison without a direction or a guessed percent', async () => {
  const candidate = JSON.parse(JSON.stringify(matchup));
  const boston = candidate.teams.find((team) => team.tricode === 'BOS');
  boston.defenseSheet.playTypes[0].season = value(7.5, null, 1.4, 1);
  fetchMatchup.mockResolvedValueOnce(fetched(candidate));
  renderMatchup();
  await screen.findByRole('heading', { name: 'What BOS allows' });
  await userEvent.click(screen.getByRole('button', { name: 'All deviations' }));
  const transition = sheetRow('Transition');
  const cell = within(transition).getByTitle(
    '7.5 per 48 · +1.4σ · rank 1 of 30 (30 allows the most) · vs league: unavailable (not comparable)',
  );
  expect(within(cell).getByText('—')).toHaveClass('tone-flat');
  expect(transition).not.toHaveTextContent('null');
  // With no comparison it cannot be the softest spot, so it reads last.
  expect(sheetRowNames().slice(0, 2)).toEqual(['Isolation', 'Transition']);
});

test('sorts a player with no season scoring last and explains zero-component offensive scores', async () => {
  const candidate = JSON.parse(JSON.stringify(matchup));
  const lebron = candidate.players.find((player) => player.id === 2544);
  lebron.seasonScoring = null;
  lebron.scores.FGA.last15 = { components: {}, blend: null, missingInputs: [] };
  fetchMatchup.mockResolvedValueOnce(fetched(candidate));
  renderMatchup('/matchups/game-1?player=2544');
  await screen.findByRole('article', { name: 'LeBron James player' });
  expect(railNames()).toEqual(['Austin Reaves', 'LeBron James']);
  // His posted line still shows, with no season average beside it.
  const row = screen.getByRole('article', { name: 'LeBron James player' });
  expect(row.querySelector('.rail-row-value b')).toHaveTextContent('27.5');
  expect(row).not.toHaveTextContent('avg');
  await userEvent.click(screen.getByRole('button', { name: 'L15' }));
  expect(screen.getByText('No score components were computable for FGA in Last 15.')).toBeVisible();
});

test('a late selection response cannot replace a newer player selection', async () => {
  let resolveFirst;
  const first = new Promise((resolve) => {
    resolveFirst = resolve;
  });
  const logRow = (pts, delta) => ({
    date: '2025-12-25',
    matchup: 'LAL vs. BOS',
    minutes: 33,
    stats: { PTS: pts, FG3A: 7, FGA: 18 },
    deltas: { PTS: delta, FG3A: 0.01, FGA: 0.01 },
    average: false,
  });
  const austin = {
    playerId: 1630559,
    h2h: { thin: false, rows: [logRow(44, 0.444)] },
    archetype: { thin: false, rows: [] },
  };
  fetchMatchupSelection.mockImplementation((_gameId, playerId) =>
    playerId === 2544 ? first : Promise.resolve(austin),
  );
  renderMatchup('/matchups/game-1?player=2544');
  await screen.findByRole('tab', { name: 'LeBron James' });
  await userEvent.click(
    within(screen.getByRole('article', { name: 'Austin Reaves player' })).getByRole('button', {
      name: 'Open selection card',
    }),
  );
  expect(await screen.findByRole('tab', { name: 'Austin Reaves' })).toBeVisible();
  expect((await screen.findAllByText('+0.444')).length).toBeGreaterThan(0);
  // LeBron's request settles after Austin's: his logs must not replace Austin's.
  await act(async () =>
    resolveFirst({
      playerId: 2544,
      h2h: { thin: false, rows: [logRow(77, 0.777)] },
      archetype: { thin: false, rows: [] },
    }),
  );
  expect(screen.getByRole('tab', { name: 'Austin Reaves' })).toBeVisible();
  expect(screen.getAllByText('+0.444').length).toBeGreaterThan(0);
  expect(screen.queryByText('+0.777')).not.toBeInTheDocument();
  expect(screen.queryByText('Loading selection logs…')).not.toBeInTheDocument();
});

test('the Defense Sheet leaves out catch-and-shoot 2s and under-10-ft 3s', async () => {
  const candidate = JSON.parse(JSON.stringify(matchup));
  const boston = candidate.teams.find((team) => team.tricode === 'BOS');
  boston.defenseSheet.shotTypes = [
    'Catch and Shoot:FG3A',
    'Catch and Shoot:FG2A',
    'Pullups:FG3A',
    'Pullups:FG2A',
    'Less Than 10 ft:FG2A',
    'Less Than 10 ft:FG3A',
  ].map((key) => ({
    key,
    sliceKey: key.split(':')[0],
    label: key,
    markets: ['PTS'],
    season: value(9, 5, 1, 20),
    last15: value(9, 5, 1, 20),
  }));
  fetchMatchup.mockResolvedValueOnce(fetched(candidate));

  renderMatchup();
  const sheet = (await screen.findByRole('heading', { name: 'What BOS allows' })).closest(
    'section',
  );
  const shotTypes = within(sheet)
    .getByRole('heading', { name: 'Shot types', level: 3 })
    .closest('section');
  expect(
    within(shotTypes)
      .getAllByRole('article')
      .map((row) => row.getAttribute('aria-label')),
  ).toEqual(['Catch-and-shoot 3s', 'Pull-up 3s', 'Pull-up 2s', 'Under 10 ft 2s']);
});

test('decoded shot-type Points rows leave the rendered Shot types section unchanged', async () => {
  const rawWindow = {
    allowed_per_48: 9,
    percent_vs_league_average: 5,
    sigma_deviation: 1,
    rank: 20,
  };
  const rawRow = (key, markets) => ({
    key,
    label: key,
    markets,
    season: rawWindow,
    last_15: rawWindow,
  });
  const decodeBostonShotTypes = (withPoints) => {
    const raw = JSON.parse(JSON.stringify(rawMatchupPayload));
    raw.teams[1].defense_sheet.shot_types = [
      rawRow('Catch and Shoot:FG3A', ['FGA', 'FG3A']),
      rawRow('Catch and Shoot:FG3M', ['3PM', 'PTS', 'PA', 'PR', 'PRA']),
      rawRow('Pullups:FG3A', ['FGA', 'FG3A']),
      rawRow('Pullups:FG3M', ['3PM', 'PTS', 'PA', 'PR', 'PRA']),
      rawRow('Pullups:FG2M', ['PTS', 'PA', 'PR', 'PRA']),
      ...(withPoints
        ? ['Catch and Shoot', 'Pullups', 'Less Than 10 ft'].map((slice) =>
            rawRow(`${slice}:PTS`, ['PTS', 'PA', 'PR', 'PRA']),
          )
        : []),
    ];
    raw.league.defense_sheet.shot_types = raw.teams[1].defense_sheet.shot_types.map(({ key }) => ({
      key,
      season: { average_allowed_per_48: 9, sigma: 1 },
      last_15: { average_allowed_per_48: 9, sigma: 1 },
    }));
    return jest.requireActual('./matchupApi').decodeMatchup(raw).teams[1].defenseSheet.shotTypes;
  };
  const renderedRows = async (withPoints) => {
    const candidate = JSON.parse(JSON.stringify(matchup));
    candidate.teams.find((team) => team.tricode === 'BOS').defenseSheet.shotTypes =
      decodeBostonShotTypes(withPoints);
    fetchMatchup.mockResolvedValueOnce(fetched(candidate));
    const { unmount } = renderMatchup();
    const sheet = (await screen.findByRole('heading', { name: 'What BOS allows' })).closest(
      'section',
    );
    const shotTypes = within(sheet)
      .getByRole('heading', { name: 'Shot types', level: 3 })
      .closest('section');
    const rows = within(shotTypes)
      .getAllByRole('article')
      .map((row) => row.getAttribute('aria-label'));
    const text = shotTypes.textContent;
    unmount();
    return { rows, text };
  };

  const without = await renderedRows(false);
  const withPoints = await renderedRows(true);
  expect(without.rows).toEqual(['Catch-and-shoot 3s', 'Pull-up 3s', 'Pull-up 2s']);
  expect(withPoints.rows).toEqual(['Catch-and-shoot 3s', 'Pull-up 3s', 'Pull-up 2s']);
  expect(withPoints.text).toBe(without.text);
});

test('pull-up 3s and pull-up 2s each list who leans on that shot, with its own share', async () => {
  const candidate = JSON.parse(JSON.stringify(matchup));
  const boston = candidate.teams.find((team) => team.tricode === 'BOS');
  boston.defenseSheet.shotTypes = ['Pullups:FG3A', 'Pullups:FG2A'].map((key) => ({
    key,
    sliceKey: 'Pullups',
    label: key,
    markets: ['PTS'],
    season: value(9, 5, 1, 20),
    last15: value(9, 5, 1, 20),
  }));
  const lean = (share, sigmaDeviation) => ({ share, volumePerGame: 4, sigmaDeviation });
  const pullUps = (twos, threes) => [
    {
      key: 'Pullups',
      season: { ...lean(0.4, 1.5), shotValues: twos && { 2: twos, 3: threes } },
    },
  ];
  const [reaves, lebron, tatum] = [1630559, 2544, 1628369].map((id) =>
    candidate.players.find((player) => player.id === id),
  );
  // Reaves leans on pull-up threes, LeBron on pull-up twos; Tatum's split is missing.
  reaves.dietShares.shotTypes = pullUps(lean(0.1, -0.5), lean(0.3, 1.4));
  lebron.dietShares.shotTypes = pullUps(lean(0.28, 1.2), lean(0.12, -0.3));
  tatum.dietShares.shotTypes = pullUps(null, null);
  for (const player of [reaves, lebron, tatum]) player.statCategories = ['PTS'];
  fetchMatchup.mockResolvedValueOnce(fetched(candidate));

  renderMatchup();
  await screen.findByRole('heading', { name: 'What BOS allows' });

  expect(
    within(sheetRow('Pull-up 3s')).getByRole('list', { name: 'Players leaning on Pull-up 3s' }),
  ).toHaveTextContent(/^Austin Reaves 30%$/);
  expect(
    within(sheetRow('Pull-up 2s')).getByRole('list', { name: 'Players leaning on Pull-up 2s' }),
  ).toHaveTextContent(/^LeBron James 28%$/);
});

test('a shot value row reads the whole shot type floor, not its own attempts', async () => {
  const candidate = JSON.parse(JSON.stringify(matchup));
  const boston = candidate.teams.find((team) => team.tricode === 'BOS');
  boston.defenseSheet.shotTypes = [
    {
      key: 'Pullups:FG3A',
      sliceKey: 'Pullups',
      label: 'Pullups:FG3A',
      markets: ['PTS'],
      season: value(9, 5, 1, 20),
      last15: value(9, 5, 1, 20),
    },
  ];
  const lean = (share, volumePerGame) => ({ share, volumePerGame, sigmaDeviation: 2 });
  const reaves = candidate.players.find((player) => player.id === 1630559);
  const lebron = candidate.players.find((player) => player.id === 2544);
  reaves.dietShares.shotTypes = [
    {
      key: 'Pullups',
      season: { ...lean(0.4, 6), shotValues: { 2: lean(0.2, 3), 3: lean(0.2, 3) } },
    },
  ];
  lebron.dietShares.shotTypes = [
    {
      key: 'Pullups',
      // More pull-up threes than Austin, but 3.5 shot-type attempts in all.
      season: { ...lean(0.4, 3.5), shotValues: { 2: lean(0.1, 0.5), 3: lean(0.3, 3) } },
    },
  ];
  for (const player of [reaves, lebron]) player.statCategories = ['PTS'];
  fetchMatchup.mockResolvedValueOnce(fetched(candidate));

  renderMatchup();
  await screen.findByRole('heading', { name: 'What BOS allows' });

  expect(
    within(sheetRow('Pull-up 3s')).getByRole('list', { name: 'Players leaning on Pull-up 3s' }),
  ).toHaveTextContent(/^Austin Reaves 20%$/);
});

const historicalSection = (status, source, context, unavailableReason = null) => ({
  status,
  source,
  context,
  unavailableReason,
  collectedAt: null,
});

const historicalMatchup = () => {
  const candidate = JSON.parse(JSON.stringify(matchup));
  candidate.experience = {
    mode: 'historical',
    playerSource: 'game_logs',
    sections: {
      schedule: historicalSection('available', 'event_catalog', 'completed_season_catalog'),
      participants: historicalSection('available', 'player_game_logs', 'completed_season'),
      seasonDefense: historicalSection('available', 'team_matchup_publication', 'completed_season'),
      last15Defense: historicalSection('unavailable', null, null, 'no_point_in_time_snapshot'),
      injuries: historicalSection('unavailable', null, null, 'no_pregame_snapshot'),
    },
  };
  // The production red signal: no stats_tables marker and no archived pool.
  candidate.freshness.stats = { status: 'missing', retrievedAt: null };
  candidate.freshness.pool = { status: 'unavailable', retrievedAt: null, providers: [] };
  candidate.players.forEach((player, index) => {
    player.playerSource = 'game_logs';
    player.provenance = {};
    player.lines = {};
    player.injuryBadgeRef = null;
    player.focalGameLine = {
      gameId: 'game-1',
      gameDate: '2026-03-29',
      matchup: 'LAL @ BOS',
      minutes: 30 + index,
      stats: Object.fromEntries(
        player.statCategories.map((category, offset) => [category, 10 + offset]),
      ),
    };
  });
  return candidate;
};

// A market outside PTS REB AST 3PM sits in the More menu.
const pickMarket = async (name) => {
  const group = screen.getByRole('group', { name: /^(Market|Stat category)$/ });
  const button = within(group).queryByRole('button', { name });
  if (button) return userEvent.click(button);
  const more = within(group).getByRole('button', { name: 'More' });
  await userEvent.click(more);
  const menu = document.getElementById(more.getAttribute('aria-controls'));
  return userEvent.click(within(menu).getByRole('button', { name }));
};

const sheetRegion = () => screen.getByRole('region', { name: /^What [A-Z]+ allows$/ });
const sheetRow = (name) => within(sheetRegion()).getByRole('article', { name });
const sheetRowNames = () =>
  within(sheetRegion())
    .queryAllByRole('article')
    .map((row) => row.getAttribute('aria-label'));
const railNames = () =>
  screen
    .getAllByRole('article', { name: / player$/ })
    .map((row) => row.getAttribute('aria-label').replace(/ player$/, ''));

const LocationProbe = () => {
  const { pathname, search } = useLocation();
  return <output data-testid="location">{pathname + search}</output>;
};

const renderMatchup = (path = '/matchups/game-1') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/matchups/:gameId" element={<MatchupDetailPage />} />
        <Route path="/targets/:targetId" element={<p>One Target</p>} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  );

test('keeps the live Defense Sheet gated on missing legacy stats freshness', async () => {
  const candidate = JSON.parse(JSON.stringify(matchup));
  candidate.freshness.stats = { status: 'missing', retrievedAt: null };
  fetchMatchup.mockResolvedValueOnce(fetched(candidate));
  renderMatchup();

  expect(await screen.findByRole('heading', { name: 'What BOS allows' })).toBeVisible();
  expect(screen.getByText('Defense Sheet unavailable because stats are missing.')).toBeVisible();
  expect(screen.queryByText('Transition')).not.toBeInTheDocument();
});

test('renders Season defense from its own Surface while legacy stats freshness is missing', async () => {
  fetchMatchup.mockResolvedValueOnce(fetched(historicalMatchup()));
  renderMatchup();

  expect(await screen.findByRole('heading', { name: 'What BOS allows' })).toBeVisible();
  expect(sheetRow('Transition')).toBeVisible();
  expect(
    screen.queryByText('Defense Sheet unavailable because stats are missing.'),
  ).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'L15' })).toBeDisabled();
});

// A defensive category has no Blend by contract, so its component carries the
// score. That is the reachable shape in which a withheld score can still ship
// component evidence: the offensive case is already rejected by the decoder.
const withDefensiveScores = (candidate, missingInputs) => {
  candidate.players.forEach((player) => {
    player.statCategories = [...player.statCategories, 'TOV'];
    player.scores.TOV = {
      season: {
        components: { traditional: { value: player.id === 1630559 ? 0.44 : 0.12, thin: false } },
        blend: null,
        missingInputs: player.id === 1630559 ? missingInputs : [],
      },
      last15: { components: {}, blend: null, missingInputs: [] },
    };
    player.focalGameLine.stats.TOV = 2;
  });
  return candidate;
};

test('refuses to open a dossier for an unavailable participant', async () => {
  const candidate = historicalMatchup();
  candidate.experience.sections.participants = historicalSection(
    'unavailable',
    null,
    null,
    'game_logs_incomplete',
  );
  fetchMatchup.mockResolvedValueOnce(fetched(candidate));
  renderMatchup('/matchups/game-1?player=2544');

  await screen.findByRole('heading', { name: 'What BOS allows' });
  expect(screen.getByText('That player is not available in this matchup.')).toBeVisible();
  expect(screen.queryByRole('tab', { name: 'LeBron James' })).not.toBeInTheDocument();
  expect(fetchMatchupSelection).not.toHaveBeenCalled();
});

test('names the missing inputs of a withheld score in the dossier', async () => {
  fetchMatchup.mockResolvedValueOnce(
    fetched(withDefensiveScores(historicalMatchup(), ['team_defense:traditional'])),
  );
  renderMatchup('/matchups/game-1?player=1630559');

  await screen.findByRole('tab', { name: 'Austin Reaves' });
  // The component evidence survives, so the card must say why the score did not.
  await userEvent.click(
    within(screen.getByRole('group', { name: 'Selection log stat' })).getByRole('button', {
      name: 'TOV',
    }),
  );
  expect(screen.getByRole('region', { name: 'Matchup Score' })).toHaveTextContent(
    'No Matchup Score for TOV in Season.',
  );
  expect(
    screen.getByText('TOV Matchup Score unavailable in Season: missing team_defense:traditional.'),
  ).toBeVisible();
});

test('names an unavailable participant source while the Defense Sheet stays usable', async () => {
  const candidate = historicalMatchup();
  candidate.experience.sections.participants = historicalSection(
    'unavailable',
    null,
    null,
    'game_logs_incomplete',
  );
  fetchMatchup.mockResolvedValueOnce(fetched(candidate));
  renderMatchup();

  expect(await screen.findByRole('heading', { name: 'What BOS allows' })).toBeVisible();
  expect(sheetRow('Transition')).toBeVisible();
  expect(screen.getByText('Canonical game logs are incomplete for this game.')).toBeVisible();
  expect(screen.queryByRole('article', { name: 'LeBron James player' })).not.toBeInTheDocument();
});

test('labels the historical explainer with completed-season context', async () => {
  fetchMatchup.mockResolvedValueOnce(fetched(historicalMatchup()));
  renderMatchup('/matchups/game-1?player=2544');

  await screen.findByRole('tab', { name: 'LeBron James' });
  expect(screen.getByText(/Matchup Scores reflect completed-season context\./)).toBeVisible();
});

test('does not label the explainer in current mode', async () => {
  renderMatchup('/matchups/game-1?player=2544');

  await screen.findByRole('tab', { name: 'LeBron James' });
  expect(screen.queryByText(/completed-season context/)).not.toBeInTheDocument();
});

test('selection request errors replace loading with an honest alert', async () => {
  fetchMatchupSelection.mockRejectedValueOnce(new Error('selection failed'));
  renderMatchup('/matchups/game-1?player=2544');
  expect(await screen.findByRole('alert')).toHaveTextContent('Unable to load selection logs');
  expect(screen.queryByText('Loading selection logs…')).not.toBeInTheDocument();
});

const storedTarget = (overrides = {}) => ({
  id: 4,
  opponent: 'BOS',
  title: 'A title only the backend could have written',
  note: '',
  createdAt: '2026-01-15T12:00:00Z',
  qualifiers: [],
  ...overrides,
});

/*
 * The season behind the capture's draft, as the Lab beneath the dialog's form
 * reads it. Nobody qualifying has faced BOS, so the strip is the only figure.
 */
const capturePreview = {
  target: {
    opponent: 'BOS',
    title: 'BOS vs Transition offense ≥ 9%',
    note: '',
    qualifiers: [
      { base: 'play_types', sliceKey: 'Transition', comparator: 'at_or_above', threshold: 0.09 },
    ],
  },
  proxy: 'Outcomes are box-score proxies; there are no per-game slice splits.',
  statColumns: ['PTS'],
  summary: {
    players: 2,
    games: 4,
    columns: { PTS: { meanDifference: 3.1, overAverageShare: 0.75 } },
  },
  players: [
    {
      canonicalId: 2544,
      name: 'LeBron James',
      tricode: 'LAL',
      shares: [{ share: 0.12, leagueAverageShare: 0.094 }],
      seasonAverages: { PTS: 25.4 },
      games: [{ gameDate: '2026-01-12', stats: { PTS: 31 } }],
    },
  ],
  today: {
    game: {
      gameId: 'game-1',
      scheduledAt: '2026-01-16T00:30:00.000Z',
      status: { state: 'scheduled', label: 'Scheduled' },
      away: { tricode: 'LAL' },
      home: { tricode: 'BOS' },
      opponent: { tricode: 'BOS' },
      opposingTeam: { tricode: 'LAL' },
    },
    fitCount: 3,
  },
};

const openCapture = async (rowLabel) => {
  await screen.findByRole('heading', { name: /^What [A-Z]+ allows$/ });
  const rowAction = screen.getByRole('button', { name: `Save ${rowLabel} as a Target` });
  await userEvent.click(rowAction);
  return { rowAction, dialog: await screen.findByRole('dialog') };
};

const thresholdField = (dialog, index = 1) =>
  within(dialog).getByRole('slider', { name: `Qualifier ${index} threshold percent` });

test('prefills the capture form from the row and saves what the reader made of it', async () => {
  createTarget.mockResolvedValue(storedTarget());
  renderMatchup();

  const { rowAction, dialog } = await openCapture('Transition');
  expect(dialog).toHaveAttribute('aria-modal', 'true');
  // The sheet is BOS's, so BOS is the opponent and it is not up for editing.
  expect(within(dialog).getByLabelText('Opponent')).toBeVisible();
  expect(within(dialog).queryByRole('combobox', { name: 'Opponent' })).not.toBeInTheDocument();
  expect(within(dialog).getByRole('combobox', { name: 'Qualifier 1 diet base' })).toHaveValue(
    'play_types',
  );
  // The row's slice, not its key, which also names the stat the row measures.
  expect(within(dialog).getByRole('combobox', { name: 'Qualifier 1 slice' })).toHaveValue(
    'Transition',
  );
  expect(
    within(dialog).getByRole('button', { name: 'At or above; switch to at or below' }),
  ).toBeVisible();
  // 9.4% league average, offered as the whole percent a reader would type.
  expect(thresholdField(dialog)).toHaveValue('9');

  // Closing hands the keyboard back to the row the capture started from, and
  // Escape closes it as the dialog it is.
  await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
  await waitFor(() => expect(rowAction).toHaveFocus());
  await openCapture('Transition');
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

  // The same row opened again is a fresh capture. The prefill is a starting
  // point: the threshold is the reader's to move and more Qualifiers can be
  // added before saving.
  const reopened = (await openCapture('Transition')).dialog;
  expect(thresholdField(reopened)).toHaveValue('9');
  fireEvent.change(thresholdField(reopened), { target: { value: '12' } });
  await userEvent.click(within(reopened).getByRole('button', { name: '+ and' }));
  await userEvent.click(within(reopened).getByRole('button', { name: 'a Qualifier' }));
  await userEvent.selectOptions(
    within(reopened).getByRole('combobox', { name: 'Qualifier 2 slice' }),
    'Corner 3',
  );
  fireEvent.change(thresholdField(reopened, 2), { target: { value: '40' } });
  await userEvent.click(within(reopened).getByRole('button', { name: 'Save Target' }));

  expect(createTarget).toHaveBeenCalledWith({
    opponent: 'BOS',
    note: '',
    qualifiers: [
      { base: 'play_types', sliceKey: 'Transition', comparator: 'at_or_above', threshold: 0.12 },
      { base: 'shot_zones', sliceKey: 'Corner 3', comparator: 'at_or_above', threshold: 0.4 },
    ],
  });
  // The saved draft is the record, and opens on its own page: the one the
  // backend stored, by the id it answered with.
  expect(await screen.findByText('One Target')).toBeVisible();
  expect(screen.getByTestId('location')).toHaveTextContent(/^\/targets\/4$/);
});

test('the capture dialog reads the prefilled draft live beneath its form', async () => {
  renderMatchup();

  const { dialog } = await openCapture('Transition');
  // The Lab names the default once /seasons says which it is.
  expect(
    await within(dialog).findByText('Lab · Backtest · 2025-26 season to date · vs BOS'),
  ).toBeVisible();
  // The prefill is a complete draft, so it is read without a keystroke.
  const strip = await within(dialog).findByRole(
    'list',
    { name: 'Backtest summary' },
    { timeout: 3000 },
  );
  expect(fetchTargetPreview).toHaveBeenCalledWith(
    expect.objectContaining({
      opponent: 'BOS',
      qualifiers: [
        { base: 'play_types', sliceKey: 'Transition', comparator: 'at_or_above', threshold: 0.09 },
      ],
    }),
  );
  expect(within(strip).getByRole('listitem', { name: 'Player-games' })).toHaveTextContent('1');
  expect(within(strip).getByRole('listitem', { name: 'PTS' })).toHaveTextContent('+5.6');
  expect(within(dialog).getByText(/fit tonight/)).toHaveTextContent('3 fit tonight vs BOS');
  expect(
    within(dialog).getByRole('list', { name: '1 games, oldest to newest, graded by PTS margin' }),
  ).toBeVisible();
});

/*
 * The capture's Lab reads the season this Matchup reads: a 2025-26 game's
 * Matchup reads 2025-26 even while 2026-27 is offered, so its capture does
 * too (crf04/statsplus#446).
 */
test.each([
  ['0022500584', '2025-26', '2025-26'],
  ['0022600003', '2026-27', '2026-27 season to date'],
])("a capture from game %s reads the Matchup's %s", async (gameId, season, label) => {
  fetchSeasons.mockResolvedValue(unpublishedSeasons);
  fetchTargetPreview.mockImplementation(async (request) => ({
    ...capturePreview,
    season: request.season,
    seasonReason: 'requested',
    publishedSeason: '2025-26',
  }));
  renderMatchup(`/matchups/${gameId}`);

  const { dialog } = await openCapture('Transition');
  await within(dialog).findByRole('list', { name: 'Backtest summary' }, { timeout: 3000 });
  expect(fetchTargetPreview.mock.calls.map(([request]) => request.season)).toStrictEqual([season]);
  await waitFor(() =>
    expect(within(dialog).getByText(`Lab · Backtest · ${label} · vs BOS`)).toBeVisible(),
  );
  expect(fetchMatchup.mock.calls.map(([, options]) => options.season)).toStrictEqual([
    season === '2026-27' ? season : undefined,
  ]);
});

/*
 * After the cutover a 2025-26 game's Matchup reads the Published Season,
 * 2026-27, unless the reader picks 2025-26; its capture names the same one.
 */
test.each([
  ['', '2026-27', null],
  ['?season=2025-26', '2025-26', { selectedSeason: '2025-26', publishedSeason: '2026-27' }],
])('after the cutover a capture from %s names the Matchup’s %s', async (query, season, context) => {
  fetchSeasons.mockResolvedValue({
    seasons: ['2026-27', '2025-26'],
    defaultSeason: '2026-27',
    choices: [
      { season: '2026-27', mode: 'published', families: {}, teamGames: null },
      { season: '2025-26', mode: 'retained', families: {}, teamGames: null },
    ],
  });
  fetchMatchup.mockResolvedValue(
    fetched({ ...matchup, asOfSeason: '2026-27', seasonContext: context }),
  );
  fetchTargetPreview.mockImplementation(async (request) => ({
    ...capturePreview,
    season: request.season,
    seasonReason: 'requested',
    publishedSeason: '2026-27',
  }));
  renderMatchup(`/matchups/0022500584${query}`);

  const { dialog } = await openCapture('Transition');
  await within(dialog).findByRole('list', { name: 'Backtest summary' }, { timeout: 3000 });
  expect(fetchTargetPreview.mock.calls.map(([request]) => request.season)).toStrictEqual([season]);
});

test.each([
  ['', 'default'],
  ['?season=2026-27', 'linked'],
])('a capture from %s (%s) reads a picked 2024-25', async (query) => {
  fetchSeasons.mockResolvedValue(unpublishedSeasons);
  fetchMatchup.mockResolvedValue(
    fetched({
      ...matchup,
      asOfSeason: '2026-27',
      seasonContext: { selectedSeason: '2026-27', publishedSeason: '2025-26' },
    }),
  );
  fetchTargetPreview.mockImplementation(async (request) => ({
    ...capturePreview,
    season: request.season,
    seasonReason: 'requested',
    publishedSeason: '2025-26',
  }));
  renderMatchup(`/matchups/0022600003${query}`);

  const { dialog } = await openCapture('Transition');
  await within(dialog).findByRole('list', { name: 'Backtest summary' }, { timeout: 3000 });
  await userEvent.click(within(dialog).getByRole('button', { name: '2024-25' }));
  await waitFor(() =>
    expect(fetchTargetPreview.mock.calls.map(([request]) => request.season)).toStrictEqual([
      '2026-27',
      '2024-25',
    ]),
  );
  expect(
    await within(dialog).findByText('Lab · Backtest · 2024-25 season · vs BOS'),
  ).toBeInTheDocument();
  expect(within(dialog).getByRole('button', { name: '2024-25' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(screen.getByTestId('location')).toHaveTextContent(`/matchups/0022600003${query}`);
});

/*
 * A capture's refused 2026-27 Backtest: read by default, as an unlinked
 * Matchup reads it, it falls back to the backend's default and says so;
 * linked, it is refused plainly, and its way back reads 2025-26 in the dialog
 * while the Matchup keeps its link (crf04/statsplus#446).
 */
const refuseCapture2627 = () =>
  fetchTargetPreview.mockImplementation(async ({ season }) => {
    if (season === '2026-27')
      throw Object.assign(new Error('Season unavailable'), {
        response: {
          status: 503,
          data: {
            error: {
              code: 'season_unavailable',
              message: 'Unavailable.',
              details: {
                season: '2026-27',
                published_season: '2025-26',
                stream: 'player_game_logs',
              },
            },
          },
        },
      });
    return { ...capturePreview, season: '2025-26', publishedSeason: '2025-26' };
  });
const capturePreviewSeasons = () =>
  fetchTargetPreview.mock.calls.map(([request]) => request.season);

test('a refused 2026-27 capture from an unlinked Matchup reads 2025-26 and says so', async () => {
  fetchSeasons.mockResolvedValue(unpublishedSeasons);
  fetchMatchup.mockResolvedValue(
    fetched({
      ...matchup,
      asOfSeason: '2025-26',
      seasonContext: { selectedSeason: '2026-27', publishedSeason: '2025-26' },
    }),
  );
  refuseCapture2627();
  renderMatchup('/matchups/0022600003');

  const { dialog } = await openCapture('Transition');
  await within(dialog).findByRole('list', { name: 'Backtest summary' }, { timeout: 3000 });
  expect(capturePreviewSeasons()).toStrictEqual(['2026-27', undefined]);
  expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument();
  expect(
    within(dialog).getByText('2026-27 isn’t offered, so this is 2025-26 evidence.'),
  ).toBeVisible();
  expect(
    await within(dialog).findByText('Lab · Backtest · 2025-26 season to date · vs BOS'),
  ).toBeInTheDocument();
});

test('a refused 2026-27 capture from a linked Matchup shows 2025-26 on request', async () => {
  fetchSeasons.mockResolvedValue(unpublishedSeasons);
  fetchMatchup.mockResolvedValue(
    fetched({
      ...matchup,
      asOfSeason: '2026-27',
      seasonContext: { selectedSeason: '2026-27', publishedSeason: '2025-26' },
    }),
  );
  refuseCapture2627();
  renderMatchup('/matchups/0022600003?season=2026-27');

  const { dialog } = await openCapture('Transition');
  const alert = await within(dialog).findByRole('alert', {}, { timeout: 3000 });
  expect(alert.textContent).toBe(
    "2026-27 isn't available yet. CourtAI still reads 2025-26 by default.Show 2025-26",
  );
  expect(capturePreviewSeasons()).toStrictEqual(['2026-27']);

  await userEvent.click(within(dialog).getByRole('button', { name: 'Show 2025-26' }));
  await within(dialog).findByRole('list', { name: 'Backtest summary' }, { timeout: 3000 });
  expect(capturePreviewSeasons()).toStrictEqual(['2026-27', '2025-26']);
  expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument();
  expect(
    await within(dialog).findByText('Lab · Backtest · 2025-26 season to date · vs BOS'),
  ).toBeInTheDocument();
  expect(screen.getByTestId('location')).toHaveTextContent('/matchups/0022600003?season=2026-27');
  expect(fetchMatchup.mock.calls.map(([, options]) => options.season)).toStrictEqual(['2026-27']);
});

test('captures against whichever team’s sheet is open', async () => {
  createTarget.mockResolvedValue(storedTarget({ opponent: 'LAL' }));
  renderMatchup();

  await screen.findByRole('heading', { name: 'What BOS allows' });
  await userEvent.click(screen.getByRole('button', { name: /^LAL defense/ }));
  await screen.findByRole('heading', { name: 'What LAL allows' });
  // The Corner 3 row feeds rebounds only.
  await pickMarket('REB');

  const { dialog } = await openCapture('Corner 3s');
  expect(within(dialog).getByLabelText('Opponent')).toBeVisible();
  expect(within(dialog).getByRole('combobox', { name: 'Qualifier 1 slice' })).toHaveValue(
    'Corner 3',
  );
  // 12.8%, read off a diet fact the display gate keeps off the sheet, offered
  // as the whole percent the reader is meant to argue with.
  expect(thresholdField(dialog)).toHaveValue('13');

  await userEvent.click(within(dialog).getByRole('button', { name: 'Save Target' }));
  expect(createTarget).toHaveBeenCalledWith({
    opponent: 'LAL',
    note: '',
    qualifiers: [
      { base: 'shot_zones', sliceKey: 'Corner 3', comparator: 'at_or_above', threshold: 0.13 },
    ],
  });
});

test('leaves the threshold to be typed when the slice publishes no league average', async () => {
  renderMatchup();

  await screen.findByRole('heading', { name: 'What BOS allows' });
  // Attempts-only, so it reads on All rather than the opening PTS tab.
  await pickMarket('All');
  const { dialog } = await openCapture('Above-the-break 3s');
  expect(thresholdField(dialog)).toHaveValue('0');
  expect(thresholdField(dialog)).toHaveAttribute('aria-valuetext', 'Choose a threshold');
  expect(within(dialog).getByRole('button', { name: 'Save Target' })).toBeDisabled();
  expect(
    within(dialog).getByText('Every threshold must be a share between 0% and 100%.'),
  ).toBeVisible();

  fireEvent.change(thresholdField(dialog), { target: { value: '32' } });
  expect(within(dialog).getByRole('button', { name: 'Save Target' })).toBeEnabled();
});

test('a save in flight cannot be sent twice', async () => {
  let settle;
  createTarget.mockReturnValue(
    new Promise((resolve) => {
      settle = () => resolve(storedTarget());
    }),
  );
  renderMatchup();

  const { dialog } = await openCapture('Transition');
  await userEvent.click(within(dialog).getByRole('button', { name: 'Save Target' }));
  expect(within(dialog).getByRole('button', { name: 'Save Target' })).toBeDisabled();
  expect(createTarget).toHaveBeenCalledTimes(1);

  await act(async () => settle());
  expect(await screen.findByText('One Target')).toBeVisible();
});

test('a duplicate Target keeps the composed draft and says why it was refused', async () => {
  createTarget.mockRejectedValue({
    response: { data: { error: { message: 'You already have that Target for BOS.' } } },
  });
  renderMatchup();

  const { dialog } = await openCapture('Transition');
  await userEvent.click(within(dialog).getByRole('button', { name: 'Save Target' }));

  // An untouched prefill is posted as the league average it was read from.
  expect(createTarget).toHaveBeenCalledWith({
    opponent: 'BOS',
    note: '',
    qualifiers: [
      { base: 'play_types', sliceKey: 'Transition', comparator: 'at_or_above', threshold: 0.09 },
    ],
  });
  expect(await within(dialog).findByRole('alert')).toHaveTextContent(
    'You already have that Target for BOS.',
  );
  expect(thresholdField(dialog)).toHaveValue('9');
});

test('offers no capture on a Traditional row, which has no diet counterpart', async () => {
  renderMatchup();

  await screen.findByRole('heading', { name: 'What BOS allows' });
  await pickMarket('All');
  expect(sheetRow('Turnovers forced')).toBeVisible();
  expect(within(sheetRow('Turnovers forced')).queryByRole('button')).not.toBeInTheDocument();
  expect(within(sheetRow('Transition')).getByRole('button')).toHaveAccessibleName(
    'Save Transition as a Target',
  );
});

// Opponent transport is exercised in its own API/hook tests.
jest.mock('../targets/opponentContextApi', () => ({
  ...jest.requireActual('../targets/opponentContextApi'),
  fetchOpponentProfile: () => new Promise(() => {}),
}));

// The AC tests below are crf04/statsplus#179's.
const atInstant = (iso) => jest.spyOn(Date, 'now').mockReturnValue(Date.parse(iso));
afterEach(() => jest.restoreAllMocks());

test('AC1: the live header calls a prizepicks line stale once it is older than 90m', async () => {
  atInstant('2026-01-15T13:21:00Z');
  const candidate = JSON.parse(JSON.stringify(matchup));
  candidate.freshness.pool.providers = [
    { name: 'prizepicks', status: 'fresh', retrievedAt: '2026-01-15T11:50:00Z' },
    { name: 'underdog', status: 'fresh', retrievedAt: '2026-01-15T13:15:00Z' },
  ];
  fetchMatchup.mockResolvedValueOnce(fetched(candidate));
  renderMatchup();

  const summary = await screen.findByRole('region', { name: 'Matchup summary' });
  expect(within(summary).getByText('Lines last read 2h ago.')).toHaveClass('matchup-warning');
});

test('AC2: provenance, the instruction and the disabled window’s note are not on the page', async () => {
  fetchMatchup.mockResolvedValueOnce(fetched(historicalMatchup()));
  renderMatchup();

  await screen.findByRole('heading', { name: 'What BOS allows' });
  expect(document.body).not.toHaveTextContent(
    /provenance|completed-season context|tap a player|No pregame injury snapshot/i,
  );
  const last15 = screen.getByRole('button', { name: 'L15' });
  expect(last15).toBeDisabled();
  expect(last15).toHaveAttribute('title', 'No point-in-time snapshot was captured for this game.');
  expect(
    screen.queryByText('No point-in-time snapshot was captured for this game.'),
  ).not.toBeInTheDocument();
});

test('AC3: the page opens on All when the other side has no points', async () => {
  const candidate = JSON.parse(JSON.stringify(matchup));
  candidate.players
    .filter((player) => player.teamId === 1)
    .forEach((player) => {
      player.statCategories = player.statCategories.filter((stat) => stat !== 'PTS');
      delete player.scores.PTS;
    });
  fetchMatchup.mockResolvedValueOnce(fetched(candidate));
  renderMatchup();

  await screen.findByRole('heading', { name: 'What BOS allows' });
  expect(
    within(screen.getByRole('group', { name: 'Market' })).getByRole('button', { name: 'All' }),
  ).toHaveAttribute('aria-pressed', 'true');
});

test('AC4: after the game each row shows minutes and what he did, against his average for PTS', async () => {
  const candidate = historicalMatchup();
  candidate.players.find((player) => player.id === 1630559).focalGameLine.stats.PTS = 24;
  fetchMatchup.mockResolvedValueOnce(fetched(candidate));
  renderMatchup();

  const austin = await screen.findByRole('article', { name: 'Austin Reaves player' });
  const lebron = screen.getByRole('article', { name: 'LeBron James player' });
  expect(within(austin).getByText('30 min', { exact: false })).toBeVisible();
  expect(within(austin).getByText('24')).toBeVisible();
  expect(within(austin).getByText(/\+3\.9 vs his season average/)).toHaveClass('tone-up');
  expect(within(lebron).getByText('31 min', { exact: false })).toBeVisible();
  expect(within(lebron).getByText('10')).toBeVisible();
  expect(within(lebron).getByText(/−15\.4 vs his season average/)).toHaveClass('tone-down');

  // Another stat: his number in it, with no season-average comparison.
  await pickMarket('FGA');
  const fga = screen.getByRole('article', { name: 'LeBron James player' });
  expect(within(fga).getByText('11')).toBeVisible();
  expect(fga).not.toHaveTextContent('season average');
});

describe('#212, statsplus#338: the rail leads with the line most sources post', () => {
  const headlineFor = async (provenance, lines, bookLines = {}) => {
    const candidate = JSON.parse(JSON.stringify(matchup));
    const lebron = candidate.players.find((player) => player.id === 2544);
    lebron.provenance = provenance;
    lebron.lines = lines;
    lebron.bookLines = bookLines;
    fetchMatchup.mockResolvedValueOnce(fetched(candidate));
    renderMatchup();
    const row = await screen.findByRole('article', { name: 'LeBron James player' });
    return row.querySelector('.rail-row-value b').textContent;
  };

  test('only DFS books: PrizePicks leads', async () => {
    expect(
      await headlineFor(
        { dabble: ['PTS'], prizepicks: ['PTS'] },
        { dabble: { PTS: 26.5 }, prizepicks: { PTS: 27.5 } },
      ),
    ).toBe('27.5');
  });

  // statsplus#338: Duncan Robinson PTS, DET @ NYK, 2026-10-27.
  test('a Polymarket rung most sources do not post never leads', async () => {
    expect(
      await headlineFor(
        { underdog: ['PTS'], dabble: ['PTS'], polymarket: ['PTS'], novig: ['PTS'] },
        {
          underdog: { PTS: 12.5 },
          dabble: { PTS: 11.5 },
          polymarket: { PTS: 9.5 },
          novig: { PTS: 12.5 },
        },
        {
          PTS: quote([
            bookRow('betmgm', 11.5, -115, -115),
            bookRow('betrivers', 11.5, -134, -103),
            bookRow('draftkings', 12.5, 101, -128),
            bookRow('fanduel', 12.5, -108, -122),
          ]),
        },
      ),
    ).toBe('12.5');
  });

  test('a line only the sportsbooks post leads', async () => {
    expect(await headlineFor({}, {}, { PTS: quote([bookRow('fanduel', 18.5, -110, -110)]) })).toBe(
      '18.5',
    );
  });

  test('a market that posts without a number does not lead', async () => {
    expect(
      await headlineFor({ polymarket: ['PTS'], dabble: ['PTS'] }, { dabble: { PTS: 6.5 } }),
    ).toBe('6.5');
  });
});

test('AC7: the rail button of the open player reads as selected and expanded', async () => {
  renderMatchup();
  const austin = await screen.findByRole('article', { name: 'Austin Reaves player' });
  await userEvent.click(within(austin).getByRole('button', { name: 'Open selection card' }));
  expect(within(austin).getByRole('button', { name: 'Selected' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
});

// A BOS sheet with every category, for the sheet's layout criteria.
const fullSheet = () => {
  const candidate = JSON.parse(JSON.stringify(matchup));
  const row = (key, sliceKey, markets, season) => ({
    key,
    sliceKey,
    label: key,
    markets,
    season,
    last15: season,
  });
  candidate.teams.find((team) => team.tricode === 'BOS').defenseSheet = {
    playTypes: [
      row('Transition:PTS', 'Transition', ['PTS', 'PA', 'PR', 'PRA'], value(18.4, 12.34, 1.4, 27)),
      row('OffRebound:PTS', 'OffRebound', ['PTS', 'PA', 'PR', 'PRA'], value(5.1, 20, 1.6, 29)),
      row('OffRebound:POSS', 'OffRebound', ['PTS'], value(4.4, 31, 1.7, 30)),
    ],
    shotTypes: [
      row('Less Than 10 ft:FG2A', 'Less Than 10 ft', ['FGA', 'FG2A'], value(30, 4, 1.1, 20)),
      row('Less Than 10 ft:FG2M', 'Less Than 10 ft', ['PTS'], value(16, 6, 1.2, 21)),
      row('Catch and Shoot:FG3A', 'Catch and Shoot', ['FGA', 'FG3A'], value(17, 9, 1.1, 23)),
      row('Catch and Shoot:FG3M', 'Catch and Shoot', ['3PM', 'PTS'], value(6, 3, 1.0, 19)),
    ],
    shotZones: [
      row('Restricted Area:FGA', 'Restricted Area', ['FGA', 'FG2A'], value(23, -10, -1.2, 7)),
      row('Restricted Area:FGM', 'Restricted Area', ['PTS'], value(15, 5, 1.1, 22)),
      row('Corner 3:FGA', 'Corner 3', ['FGA', 'FG3A'], value(9, 30, 2.1, 30)),
      row('Corner 3:FGM', 'Corner 3', ['PTS', '3PM'], value(3.4, 1, 1.0, 17)),
    ],
    assistLocations: [
      row('Arc3Assists', 'Arc3Assists', ['AST', 'PA', 'RA', 'PRA'], value(8, -11, -1.3, 3)),
    ],
    traditional: [row('OPP_REB', 'OPP_REB', ['REB', 'PR', 'RA', 'PRA'], value(45, 7, 1.2, 24))],
  };
  return candidate;
};

const regionNames = () =>
  within(sheetRegion())
    .getAllByRole('region')
    .map((region) => region.getAttribute('aria-labelledby'))
    .map((id) => document.getElementById(id).textContent);

test('AC8: the sheet is headed by what the team allows and how to read it', async () => {
  renderMatchup();

  const heading = await screen.findByRole('heading', { name: 'What BOS allows' });
  expect(heading.closest('header').querySelector('p')).toHaveTextContent(
    'Compared with the league average, softest spots first.',
  );
});

test('AC9: each category is a label with one header row naming its columns', async () => {
  fetchMatchup.mockResolvedValueOnce(fetched(fullSheet()));
  renderMatchup();

  await screen.findByRole('heading', { name: 'What BOS allows' });
  await pickMarket('All');
  expect(regionNames()).toEqual([
    'Play types',
    'Shot types',
    'Shot zones',
    'Assists by location',
    'Box score',
  ]);
  const columns = (name) =>
    within(screen.getByRole('region', { name }))
      .getAllByText(/^(Points|Attempts|Makes|Allowed)$/)
      .map((column) => column.textContent);
  expect(columns('Play types')).toEqual(['Points']);
  expect(columns('Shot types')).toEqual(['Attempts', 'Makes']);
  expect(columns('Shot zones')).toEqual(['Attempts', 'Makes']);
  expect(columns('Assists by location')).toEqual(['Allowed']);
  expect(columns('Box score')).toEqual(['Allowed']);
});

test('AC10: one row per slice with its measures side by side, shot types split into 2s and 3s', async () => {
  fetchMatchup.mockResolvedValueOnce(fetched(fullSheet()));
  renderMatchup();

  await screen.findByRole('heading', { name: 'What BOS allows' });
  await pickMarket('All');
  const rowsOf = (name) =>
    within(screen.getByRole('region', { name }))
      .getAllByRole('article')
      .map((row) => [row.getAttribute('aria-label'), within(row).queryAllByTitle(/per 48/).length]);
  expect(rowsOf('Shot types')).toEqual([
    ['Catch-and-shoot 3s', 2],
    ['Under 10 ft 2s', 2],
  ]);
  expect(rowsOf('Shot zones')).toEqual([
    ['Corner 3s', 2],
    ['Restricted area', 2],
  ]);
  // The possession row never reads; Putbacks shows its points measure only.
  expect(rowsOf('Play types')).toEqual([
    ['Putbacks', 1],
    ['Transition', 1],
  ]);
  expect(sheetRow('Putbacks')).toHaveTextContent('+20%');
});

test('AC11: slices read in plain English, never as wire keys', async () => {
  fetchMatchup.mockResolvedValueOnce(fetched(fullSheet()));
  renderMatchup();

  await screen.findByRole('heading', { name: 'What BOS allows' });
  await pickMarket('All');
  expect(sheetRowNames()).toEqual([
    'Putbacks',
    'Transition',
    'Catch-and-shoot 3s',
    'Under 10 ft 2s',
    'Corner 3s',
    'Restricted area',
    'Above-the-break 3s',
    'Rebounds',
  ]);
  expect(
    within(sheetRegion()).queryByText(/Arc3Assists|OffRebound|OPP_REB|Less Than|:PTS|PTS$/),
  ).not.toBeInTheDocument();
});

test('AC12: each measure shows one % vs league and its rank on a fewest-to-most track', async () => {
  fetchMatchup.mockResolvedValueOnce(fetched(fullSheet()));
  renderMatchup();

  await screen.findByRole('heading', { name: 'What BOS allows' });
  await pickMarket('All');
  const transition = within(sheetRow('Transition'));
  expect(transition.getByText('+12%')).toHaveClass('tone-up');
  expect(transition.getByRole('img')).toHaveAccessibleName('Rank 27 of 30: allows the 4th most');
  expect(transition.getByRole('img')).toHaveTextContent('27');
  // Per-48 and σ are there on hover, not printed.
  expect(transition.getByTitle('18.4 per 48 · +1.4σ · rank 27 of 30 (30 allows the most)')).toBe(
    transition.getByText('+12%').parentElement,
  );
  // The cell prints the percent and the rank marker, nothing else.
  expect(transition.getByText('+12%').parentElement).toHaveTextContent(/^\+12%27$/);

  const arc = within(sheetRow('Above-the-break 3s'));
  expect(arc.getByText('−11%')).toHaveClass('tone-down');
  expect(arc.getByRole('img')).toHaveAccessibleName('Rank 3 of 30: allows the 3rd fewest');
  expect(
    within(sheetRow('Corner 3s'))
      .getAllByRole('img')
      .map((track) => track.getAttribute('aria-label')),
  ).toEqual(['Rank 30 of 30: allows the most', 'Rank 17 of 30: allows the 14th most']);
});

test('AC13: slices sort by their in-market measure, and both measures read at full strength', async () => {
  fetchMatchup.mockResolvedValueOnce(fetched(fullSheet()));
  renderMatchup();

  await screen.findByRole('heading', { name: 'What BOS allows' });
  const zoneOrder = () =>
    within(screen.getByRole('region', { name: 'Shot zones' }))
      .getAllByRole('article')
      .map((row) => row.getAttribute('aria-label'));
  // PTS reads makes: Restricted area +5% before Corner 3s +1%, whatever the
  // attempts say.
  expect(zoneOrder()).toEqual(['Restricted area', 'Corner 3s']);
  const cells = () =>
    within(sheetRow('Corner 3s'))
      .getAllByTitle(/per 48/)
      .map((cell) => cell.className);
  expect(cells()).toEqual(['sheet-cell', 'sheet-cell']);

  await pickMarket('FGA');
  expect(zoneOrder()).toEqual(['Corner 3s', 'Restricted area']);
  expect(cells()).toEqual(['sheet-cell', 'sheet-cell']);
});

test('AC14: only players over league who pass the display threshold are listed under a slice', async () => {
  const candidate = JSON.parse(JSON.stringify(matchup));
  const share = (sigmaDeviation, volumePerGame) => [
    {
      key: 'Transition',
      season: { share: 0.2, volumePerGame, leagueAverageShare: 0.1, sigmaDeviation },
    },
  ];
  candidate.players[0].dietShares.playTypes = share(0.4, 5); // Austin: above league, under 0.5σ
  candidate.players[1].dietShares.playTypes = share(1.3, 0.5); // LeBron: under the volume floor
  fetchMatchup.mockResolvedValueOnce(fetched(candidate));
  renderMatchup();

  await screen.findByRole('heading', { name: 'What BOS allows' });
  expect(
    within(sheetRow('Transition')).queryByRole('list', { name: /Players leaning/ }),
  ).not.toBeInTheDocument();
});

test("the volume floor reads the player's whole Base, not the one slice he leans on", async () => {
  const candidate = JSON.parse(JSON.stringify(matchup));
  candidate.teams.find((team) => team.tricode === 'BOS').defenseSheet.shotTypes = [
    {
      key: 'Less Than 10 ft:FG2M',
      sliceKey: 'Less Than 10 ft',
      label: 'Less Than 10 ft FG2M',
      markets: ['PTS'],
      season: value(9, 5, 1, 20),
      last15: value(9, 5, 1, 20),
    },
  ];
  // All his shots in a slice are twos, so its 2s read the slice's own share.
  const slice = (key, share, volumePerGame, sigmaDeviation) => {
    const value = { share, volumePerGame, leagueAverageShare: 0.4, sigmaDeviation };
    return { key, season: { ...value, shotValues: { 2: value, 3: null } } };
  };
  // Austin: 3 inside shots a game, but 5 shot-type attempts in all.
  candidate.players[0].dietShares.shotTypes = [
    slice('Less Than 10 ft', 0.6, 3, 1.5),
    slice('Catch and Shoot', 0.4, 2, -0.6),
  ];
  // LeBron: 3.5 shot-type attempts a game in all, under the floor of 4.
  candidate.players[1].dietShares.shotTypes = [
    slice('Less Than 10 ft', 0.7, 2.5, 2),
    slice('Pullups', 0.3, 1, -0.5),
  ];
  fetchMatchup.mockResolvedValueOnce(fetched(candidate));
  renderMatchup();

  await screen.findByRole('heading', { name: 'What BOS allows' });
  expect(
    within(sheetRow('Under 10 ft 2s')).getByRole('list', {
      name: 'Players leaning on Under 10 ft 2s',
    }),
  ).toHaveTextContent(/^Austin Reaves 60%$/);
});

test('AC15: Save as Target is an icon at the row end that captures the slice', async () => {
  renderMatchup();

  await screen.findByRole('heading', { name: 'What BOS allows' });
  const save = within(sheetRow('Transition')).getByRole('button', {
    name: 'Save Transition as a Target',
  });
  expect(save).toHaveAttribute('title', 'Save as Target');
  expect(save).toHaveTextContent('');
  expect(save.querySelector('svg')).not.toBeNull();
  expect(screen.queryByText('Save as Target')).not.toBeInTheDocument();
});

test('AC10: one shot type reads as a 2s row and a 3s row, each with its attempts and makes', async () => {
  const candidate = JSON.parse(JSON.stringify(matchup));
  const row = (stat, markets, season) => ({
    key: `Pullups:${stat}`,
    sliceKey: 'Pullups',
    label: `Pullups ${stat}`,
    markets,
    season,
    last15: season,
  });
  candidate.teams.find((team) => team.tricode === 'BOS').defenseSheet.shotTypes = [
    row('FG2A', ['FGA', 'FG2A'], value(12, 4, 1.1, 20)),
    row('FG2M', ['PTS'], value(5, -6, -1.2, 9)),
    row('FG3A', ['FGA', 'FG3A'], value(7, 15, 1.5, 28)),
    row('FG3M', ['3PM', 'PTS'], value(2.5, 9, 1.3, 25)),
  ];
  fetchMatchup.mockResolvedValueOnce(fetched(candidate));
  renderMatchup();

  await screen.findByRole('heading', { name: 'What BOS allows' });
  await pickMarket('All');
  const cells = (name) =>
    within(sheetRow(name))
      .getAllByTitle(/per 48/)
      .map(
        (cell) => cell.getAttribute('title').split(' · ')[0] + ' ' + cell.firstChild.textContent,
      );
  expect(
    within(screen.getByRole('region', { name: 'Shot types' }))
      .getAllByRole('article')
      .map((article) => article.getAttribute('aria-label')),
  ).toEqual(['Pull-up 3s', 'Pull-up 2s']);
  // Attempts then Makes, each its own shot value's.
  expect(cells('Pull-up 2s')).toEqual(['12.0 per 48 +4%', '5.0 per 48 −6%']);
  expect(cells('Pull-up 3s')).toEqual(['7.0 per 48 +15%', '2.5 per 48 +9%']);
});

test('AC12: the rank marker sits from fewest at the left to most at the right', async () => {
  fetchMatchup.mockResolvedValueOnce(fetched(fullSheet()));
  renderMatchup();

  await screen.findByRole('heading', { name: 'What BOS allows' });
  await pickMarket('All');
  const marker = (name, index = 0) =>
    within(sheetRow(name)).getAllByRole('img')[index].querySelector('i');
  // Rank 30 allows the most: the right end. Rank 3: near the left.
  expect(marker('Corner 3s').style.left).toBe('100%');
  expect(marker('Above-the-break 3s').style.left).toBe(`${(2 / 29) * 100}%`);
  expect(marker('Corner 3s', 1).style.left).toBe(`${(16 / 29) * 100}%`);
});

const quote = (books) => ({
  asOf: '2026-10-21T21:04:11Z',
  closing: false,
  books,
});
const bookRow = (book, line, over, under) => ({
  book,
  line,
  over,
  under,
  updatedAt: '2026-10-21T21:00:00Z',
});

test.each([
  [
    '×',
    () =>
      userEvent.click(
        screen.getByRole('button', { name: 'Close player, back to the Defense Sheet' }),
      ),
  ],
  ['Escape', () => userEvent.keyboard('{Escape}')],
])(
  'closing the dialog by %s drops ?player= and hands focus to the rail button',
  async (_how, close) => {
    renderMatchup('/matchups/game-1');
    await screen.findByRole('heading', { name: 'What BOS allows' });
    const austin = screen.getByRole('article', { name: 'Austin Reaves player' });
    await userEvent.click(within(austin).getByRole('button', { name: 'Open selection card' }));
    expect(await screen.findByRole('dialog', { name: 'Austin Reaves' })).toBeVisible();
    expect(screen.getByTestId('location')).toHaveTextContent('/matchups/game-1?player=1630559');

    await close();

    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Austin Reaves' })).not.toBeInTheDocument(),
    );
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/matchups\/game-1$/);
    await waitFor(() =>
      expect(within(austin).getByRole('button', { name: 'Open selection card' })).toHaveFocus(),
    );
  },
);

test('Escape in a Target capture raised from the card closes the capture, not the card', async () => {
  renderMatchup('/matchups/game-1?player=2544');
  const card = await screen.findByRole('dialog', { name: 'LeBron James' });
  await userEvent.click(within(card).getByRole('tab', { name: 'BOS defense' }));
  await userEvent.click(within(card).getByRole('button', { name: 'Save Transition as a Target' }));
  await screen.findByRole('dialog', { name: 'Save as Target' });

  await userEvent.keyboard('{Escape}');

  await waitFor(() =>
    expect(screen.queryByRole('dialog', { name: 'Save as Target' })).not.toBeInTheDocument(),
  );
  expect(screen.getByRole('dialog', { name: 'LeBron James' })).toBeVisible();
  expect(screen.getByTestId('location')).toHaveTextContent('/matchups/game-1?player=2544');
});

test('Escape on an open help note inside the dialog closes the note, not the dialog', async () => {
  renderMatchup('/matchups/game-1?player=2544');
  const dialog = await screen.findByRole('dialog', { name: 'LeBron James' });
  const tip = within(dialog).getByRole('button', { name: 'About Matchup Score' });
  await userEvent.click(tip);
  expect(tip).toHaveAttribute('aria-expanded', 'true');

  await userEvent.keyboard('{Escape}');

  expect(tip).toHaveAttribute('aria-expanded', 'false');
  expect(screen.getByRole('dialog', { name: 'LeBron James' })).toBeVisible();
  expect(screen.getByTestId('location')).toHaveTextContent('/matchups/game-1?player=2544');
});

// After a Season Cutover to 2026-27: play types still serve 2025-26 and every
// Last 15 window covers the 6 games each team has played.
const mixedSeasonMatchup = () => {
  const candidate = JSON.parse(JSON.stringify(matchup));
  candidate.asOfSeason = '2026-27';
  Object.values(candidate.league.surfaceAvailability).forEach((windows) => {
    windows.season.season = '2026-27';
    windows.last15.season = '2026-27';
    windows.last15.windowGames = 6;
  });
  candidate.league.surfaceAvailability.playTypes.season.season = '2025-26';
  candidate.trailing = [
    { family: 'synergy', servingSeason: '2025-26', rule: 'NBA publishes 2026-27 play types' },
  ];
  return candidate;
};

const openFullSheet = async () => {
  renderMatchup();
  await screen.findByRole('heading', { name: 'What BOS allows' });
  await pickMarket('All');
  await userEvent.click(screen.getByRole('button', { name: 'All deviations' }));
};

test('badges only the trailing section with its season and names a short Last 15 by its games', async () => {
  fetchMatchup.mockResolvedValueOnce(fetched(mixedSeasonMatchup()));
  await openFullSheet();

  expect(screen.getAllByText('2025-26 season')).toHaveLength(1);
  expect(
    within(screen.getByRole('region', { name: 'Play types' })).getByText('2025-26 season'),
  ).toBeVisible();
  expect(
    within(screen.getByRole('region', { name: 'Shot zones' })).queryByText(/season$/),
  ).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'L15' })).not.toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: 'L6' }));
  expect(screen.getByRole('button', { name: 'L6' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.queryByText('2025-26 season')).not.toBeInTheDocument();
});

// A past game's sections read that game's own season. Only a trailing family
// serving that same season badges a section.
test.each([
  ['a 2025-26 game with nothing trailing', '2025-26', []],
  [
    'a 2024-25 game while play types trail 2025-26',
    '2024-25',
    [{ family: 'synergy', servingSeason: '2025-26', rule: 'NBA publishes 2026-27 play types' }],
  ],
])(
  'a past game served after the Season Cutover carries no season badge: %s',
  async (_name, gameSeason, trailing) => {
    const candidate = JSON.parse(JSON.stringify(matchup));
    candidate.asOfSeason = '2026-27';
    candidate.trailing = trailing;
    Object.values(candidate.league.surfaceAvailability).forEach((windows) => {
      windows.season.season = gameSeason;
    });
    fetchMatchup.mockResolvedValueOnce(fetched(candidate));
    await openFullSheet();

    expect(screen.queryAllByText(/\d{4}-\d{2} season/)).toHaveLength(0);
  },
);

test('reads a section season from its experience section when the Surface does not name one', async () => {
  const candidate = JSON.parse(JSON.stringify(matchup));
  candidate.asOfSeason = '2026-27';
  const section = (season) => ({
    status: 'available',
    source: 'team_matchup_publication',
    context: 'pregame',
    unavailableReason: null,
    season,
  });
  candidate.experience.sections = {
    schedule: { status: 'available', unavailableReason: null },
    participants: { status: 'available', unavailableReason: null },
    seasonDefense: section('2025-26'),
    last15Defense: section('2026-27'),
    injuries: { status: 'available', unavailableReason: null },
  };
  candidate.trailing = [
    { family: 'team_defense', servingSeason: '2025-26', rule: 'every team has played 10 games' },
  ];
  fetchMatchup.mockResolvedValueOnce(fetched(candidate));
  await openFullSheet();

  expect(screen.getAllByText('2025-26 season')).toHaveLength(3);
  await userEvent.click(screen.getByRole('button', { name: 'L15' }));
  expect(screen.queryByText('2025-26 season')).not.toBeInTheDocument();
});

test.each([
  ['missing', 'window_not_ready'],
  ['unavailable', 'insufficient_governed_games'],
])(
  'explains a %s Season window (%s) in its own words, not the Last 15 sentence',
  async (status, unavailableReason) => {
    const candidate = mixedSeasonMatchup();
    candidate.league.surfaceAvailability.traditional.season = { status, unavailableReason };
    fetchMatchup.mockResolvedValueOnce(fetched(candidate));
    await openFullSheet();

    expect(
      screen.getByText('Box score unavailable for Season: Season numbers have not opened yet.'),
    ).toBeVisible();
    expect(screen.queryByText(/Last 15 has not opened yet/)).not.toBeInTheDocument();
    expect(screen.queryByText(new RegExp(unavailableReason))).not.toBeInTheDocument();
  },
);

test('a Matchup without serving seasons reads Last 15 and carries no season badge', async () => {
  fetchMatchup.mockResolvedValueOnce(fetched(matchup));
  await openFullSheet();

  expect(screen.queryByText(/\d{4}-\d{2} season/)).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'L15' })).toBeEnabled();
});

test('names the shortest Last 15 on the toggle and badges a section that covers more games', async () => {
  const candidate = mixedSeasonMatchup();
  candidate.league.surfaceAvailability.shotZones.last15.windowGames = 10;
  candidate.league.surfaceAvailability.traditional.last15.windowGames = null;
  fetchMatchup.mockResolvedValueOnce(fetched(candidate));
  await openFullSheet();

  await userEvent.click(screen.getByRole('button', { name: 'L6' }));
  expect(
    within(screen.getByRole('region', { name: 'Shot zones' })).getByText('Last 10'),
  ).toBeVisible();
  expect(
    within(screen.getByRole('region', { name: 'Box score' })).getByText('Last 15'),
  ).toBeVisible();
  expect(
    within(screen.getByRole('region', { name: 'Play types' })).queryByText(/^Last \d+$/),
  ).not.toBeInTheDocument();
});

test('a section’s own Last 15 count, null included, wins over its experience section’s', async () => {
  const candidate = JSON.parse(JSON.stringify(matchup));
  candidate.experience.sections = {
    schedule: { status: 'available', unavailableReason: null },
    participants: { status: 'available', unavailableReason: null },
    seasonDefense: { status: 'available', unavailableReason: null },
    last15Defense: { status: 'available', unavailableReason: null, windowGames: 6 },
    injuries: { status: 'available', unavailableReason: null },
  };
  candidate.league.surfaceAvailability.shotZones.last15.windowGames = 10;
  candidate.league.surfaceAvailability.traditional.last15.windowGames = null;
  fetchMatchup.mockResolvedValueOnce(fetched(candidate));
  await openFullSheet();

  await userEvent.click(screen.getByRole('button', { name: 'L6' }));
  expect(
    within(screen.getByRole('region', { name: 'Shot zones' })).getByText('Last 10'),
  ).toBeVisible();
  expect(
    within(screen.getByRole('region', { name: 'Box score' })).getByText('Last 15'),
  ).toBeVisible();
  expect(
    within(screen.getByRole('region', { name: 'Play types' })).queryByText(/^Last \d+$/),
  ).not.toBeInTheDocument();
});

test('an unavailable Last 15 section names its reason, not a game count', async () => {
  const candidate = mixedSeasonMatchup();
  candidate.league.surfaceAvailability.traditional.last15 = {
    status: 'unavailable',
    unavailableReason: 'provider_unsupported',
  };
  fetchMatchup.mockResolvedValueOnce(fetched(candidate));
  await openFullSheet();

  await userEvent.click(screen.getByRole('button', { name: 'L6' }));
  const boxScore = screen.getByRole('region', { name: 'Box score' });
  expect(
    within(boxScore).getByText('Box score unavailable for Last 6: provider_unsupported.'),
  ).toBeVisible();
  expect(within(boxScore).queryByText(/^Last \d+$/)).not.toBeInTheDocument();
});

/*
 * The Evidence season (crf04/statsplus#330): offered from /seasons choices,
 * kept in ?season=, named on the Matchup and selection reads only when it is
 * not the default, and carried to the Slate and Game Logs links.
 */
describe('Evidence season', () => {
  const location = () => screen.getByTestId('location').textContent;
  const refusal = (status, code, details) =>
    seasonRefusalOr(
      Object.assign(new Error(`Request failed with status code ${status}`), {
        response: { status, headers: {}, data: { error: { code, message: 'Refused.', details } } },
      }),
    );

  beforeEach(() => fetchSeasons.mockResolvedValue(unpublishedSeasons));

  test('a linked 2026-27 is read, named with its sample, and carried by every link', async () => {
    renderMatchup('/matchups/game-1?season=2026-27');
    await screen.findByRole('heading', { name: 'What BOS allows' });

    expect(fetchMatchup.mock.calls).toEqual([
      ['game-1', { signal: expect.any(AbortSignal), season: '2026-27' }],
    ]);
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: '← Slate' })).toHaveAttribute(
      'href',
      '/matchups?date=2026-01-15&season=2026-27',
    );
    expect(screen.getByRole('link', { name: 'Austin Reaves game logs' })).toHaveAttribute(
      'href',
      '/?player_name=Austin+Reaves&season_filter=2026-27',
    );

    await userEvent.click(
      within(screen.getByRole('article', { name: 'Austin Reaves player' })).getByRole('button', {
        name: 'Open selection card',
      }),
    );
    await waitFor(() => expect(location()).toBe('/matchups/game-1?season=2026-27&player=1630559'));
    await waitFor(() =>
      expect(fetchMatchupSelection).toHaveBeenLastCalledWith(
        'game-1',
        1630559,
        ['PTS', 'FG3A'],
        expect.objectContaining({ season: '2026-27' }),
      ),
    );
  });

  test('the default is never named, and the page offers no season picker', async () => {
    renderMatchup();
    await screen.findByRole('heading', { name: 'What BOS allows' });
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(fetchMatchup.mock.calls).toEqual([['game-1', { signal: expect.any(AbortSignal) }]]);
    expect(screen.getByRole('link', { name: 'Austin Reaves game logs' })).toHaveAttribute(
      'href',
      '/?player_name=Austin+Reaves&season_filter=2025-26',
    );
  });

  // crf04/statsplus#348: a 2026-27 game reads 2026-27 once it is offered.
  test('a 2026-27 game reads 2026-27 with no season chosen', async () => {
    renderMatchup('/matchups/0022600003');
    await screen.findByRole('heading', { name: 'What BOS allows' });
    expect(fetchMatchup.mock.calls).toEqual([
      ['0022600003', { signal: expect.any(AbortSignal), season: '2026-27' }],
    ]);
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: '← Slate' })).toHaveAttribute(
      'href',
      '/matchups?date=2026-01-15',
    );
  });

  test('a 2025-26 game reads 2025-26 with no season chosen', async () => {
    renderMatchup('/matchups/0022500584');
    await screen.findByRole('heading', { name: 'What BOS allows' });
    expect(fetchMatchup.mock.calls).toEqual([['0022500584', { signal: expect.any(AbortSignal) }]]);
  });

  test('a linked 2025-26 on a 2026-27 game is read and carried back to the Slate', async () => {
    renderMatchup('/matchups/0022600003?season=2025-26');
    await screen.findByRole('heading', { name: 'What BOS allows' });
    expect(fetchMatchup.mock.calls).toEqual([['0022600003', { signal: expect.any(AbortSignal) }]]);
    expect(location()).toBe('/matchups/0022600003?season=2025-26');
    expect(screen.getByRole('link', { name: '← Slate' })).toHaveAttribute(
      'href',
      '/matchups?date=2026-01-15&season=2025-26',
    );
  });

  test('a refused 2026-27 on a 2026-27 game goes back to 2025-26', async () => {
    fetchMatchup.mockImplementation(async (_id, { season }) => {
      if (season)
        throw refusal(503, 'season_unavailable', {
          selected_season: '2026-27',
          published_season: '2025-26',
        });
      return matchup;
    });
    renderMatchup('/matchups/0022600003');
    await userEvent.click(await screen.findByRole('button', { name: 'Show 2025-26' }));
    await waitFor(() => expect(location()).toBe('/matchups/0022600003?season=2025-26'));
    expect(await screen.findByRole('heading', { name: 'What BOS allows' })).toBeVisible();
  });

  test('until 2026-27 is offered, a 2026-27 game reads as before', async () => {
    fetchSeasons.mockResolvedValue(publishedOnlySeasons);
    renderMatchup('/matchups/0022600003');
    await screen.findByRole('heading', { name: 'What BOS allows' });
    expect(fetchMatchup.mock.calls).toEqual([['0022600003', { signal: expect.any(AbortSignal) }]]);
  });

  test('2026-27 evidence for a 2025-26 game is refused, never shown as an empty Matchup', async () => {
    fetchMatchup.mockImplementation(async (_id, { season }) => {
      if (season)
        throw refusal(400, 'season_after_game', {
          selected_season: '2026-27',
          game_season: '2025-26',
        });
      return matchup;
    });
    renderMatchup('/matchups/game-1?season=2026-27');

    expect((await screen.findByRole('alert')).textContent).toBe(
      'This is a 2025-26 game, so it has no 2026-27 evidence. CourtAI still reads 2025-26 by default.Show 2025-26',
    );
    expect(screen.queryByRole('heading', { name: /allows$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    expect(screen.queryByText(/No Defense Sheet rows/)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Show 2025-26' }));
    await waitFor(() => expect(location()).toBe('/matchups/game-1'));
    expect(await screen.findByRole('heading', { name: 'What BOS allows' })).toBeVisible();
  });

  test('a 503 season_unavailable is the plain refusal, with the way back', async () => {
    fetchMatchup.mockRejectedValue(
      refusal(503, 'season_unavailable', {
        selected_season: '2026-27',
        published_season: '2025-26',
      }),
    );
    renderMatchup('/matchups/game-1?season=2026-27');
    expect((await screen.findByRole('alert')).textContent).toBe(
      "2026-27 isn't available yet. CourtAI still reads 2025-26 by default.Show 2025-26",
    );
    expect(screen.queryByRole('heading', { name: /allows$/ })).not.toBeInTheDocument();
  });

  // The Log Workspace defaults to the newest offered season, so a Game Logs
  // link names the season this Matchup read, the Published Season included.
  test('a 2026-27 game read on 2025-26 links its game logs to 2025-26', async () => {
    renderMatchup('/matchups/0022600003?season=2025-26');
    await screen.findByRole('heading', { name: 'What BOS allows' });
    expect(screen.getByRole('link', { name: 'Austin Reaves game logs' })).toHaveAttribute(
      'href',
      '/?player_name=Austin+Reaves&season_filter=2025-26',
    );
  });

  test('without season choices, a Matchup links its game logs to the season it answered for', async () => {
    fetchSeasons.mockRejectedValue(new Error('seasons down'));
    fetchMatchup.mockResolvedValue(fetched({ ...matchup, asOfSeason: '2025-26' }));
    renderMatchup();
    await screen.findByRole('heading', { name: 'What BOS allows' });
    expect(fetchMatchup.mock.calls).toEqual([['game-1', { signal: expect.any(AbortSignal) }]]);
    expect(screen.getByRole('link', { name: 'Austin Reaves game logs' })).toHaveAttribute(
      'href',
      '/?player_name=Austin+Reaves&season_filter=2025-26',
    );
  });

  test('a linked season the choices do not offer falls back to the default and says so', async () => {
    renderMatchup('/matchups/game-1?season=2027-28&player=2544');
    await screen.findByRole('heading', { name: 'What BOS allows' });
    expect(screen.getByText('2027-28 isn’t offered, so this is 2025-26 evidence.')).toHaveAttribute(
      'role',
      'status',
    );
    expect(location()).toBe('/matchups/game-1?player=2544');
    expect(fetchMatchup.mock.calls).toEqual([['game-1', { signal: expect.any(AbortSignal) }]]);
  });

  test('under 2026-27 a trailing section names its own season and sample', async () => {
    const selected = JSON.parse(JSON.stringify(matchup));
    selected.asOfSeason = '2025-26';
    selected.seasonContext = { selectedSeason: '2026-27', publishedSeason: '2025-26' };
    Object.values(selected.league.surfaceAvailability).forEach((windows) => {
      windows.season.season = '2026-27';
      windows.last15.season = '2026-27';
    });
    selected.league.surfaceAvailability.playTypes.season.season = '2025-26';
    selected.league.surfaceAvailability.shotZones.season.season = '2025-26';
    selected.trailing = [
      {
        family: 'synergy',
        servingSeason: '2025-26',
        rule: 'NBA publishes 2026-27 play types',
        teamGames: { min: 80, max: 82 },
      },
      {
        family: 'team_defense',
        servingSeason: '2025-26',
        rule: 'every team has played 10 games',
        teamGames: { min: 80, max: 82 },
      },
    ];
    fetchMatchup.mockResolvedValue(fetched(selected));
    renderMatchup('/matchups/game-1?season=2026-27');
    await screen.findByRole('heading', { name: 'What BOS allows' });
    await pickMarket('All');
    await userEvent.click(screen.getByRole('button', { name: 'All deviations' }));

    expect(
      within(screen.getByRole('region', { name: 'Play types' })).getByText(
        '2025-26 season · 80–82 games per team',
      ),
    ).toBeVisible();
    expect(
      within(screen.getByRole('region', { name: 'Shot zones' })).getByText(
        '2025-26 season · 80–82 games per team',
      ),
    ).toBeVisible();
    expect(screen.getAllByText(/^2025-26 season/)).toHaveLength(2);
  });

  test('a trailing sample the backend does not report says so', async () => {
    const selected = JSON.parse(JSON.stringify(matchup));
    selected.seasonContext = { selectedSeason: '2026-27', publishedSeason: '2025-26' };
    Object.values(selected.league.surfaceAvailability).forEach((windows) => {
      windows.season.season = '2026-27';
    });
    selected.league.surfaceAvailability.playTypes.season.season = '2025-26';
    selected.trailing = [
      { family: 'synergy', servingSeason: '2025-26', rule: 'NBA publishes 2026-27 play types' },
    ];
    fetchMatchup.mockResolvedValue(fetched(selected));
    renderMatchup('/matchups/game-1?season=2026-27');
    await screen.findByRole('heading', { name: 'What BOS allows' });
    await pickMarket('All');
    await userEvent.click(screen.getByRole('button', { name: 'All deviations' }));
    expect(
      within(screen.getByRole('region', { name: 'Play types' })).getByText(
        '2025-26 season · sample not reported',
      ),
    ).toBeVisible();
  });
});

describe('Matchup Score coverage from a statsplus#407 backend', () => {
  const cell = (value) => ({ value, thin: false });
  const scored = (components, blend) => ({ components, blend });
  const empty = { components: {}, blend: null, missing_inputs: [] };
  const openCoverage = async () => {
    const raw = JSON.parse(JSON.stringify(rawMatchupPayload));
    const markets = ['PTS', 'TOV', 'FTA', 'FTM'];
    const lebron = raw.players[0];
    lebron.posted_markets = markets;
    lebron.provenance = { dabble: markets };
    lebron.lines = { dabble: { PTS: 25.5, TOV: 3.5, FTA: 6.5, FTM: 5.5 } };
    lebron.scores = {
      PTS: {
        season: scored({ play_types: cell(0.08), traditional: cell(0.06) }, cell(0.07)),
        last_15: scored({ play_types: cell(-0.03), traditional: cell(0.01) }, cell(-0.01)),
      },
      TOV: {
        season: scored({ traditional: cell(0.05) }, cell(0.05)),
        last_15: scored({ traditional: cell(0.02) }, cell(0.02)),
      },
      FTA: {
        season: scored({ traditional: cell(-0.11) }, cell(-0.11)),
        last_15: scored({ traditional: cell(-0.09) }, cell(-0.09)),
      },
      FTM: { season: empty, last_15: empty },
    };
    raw.league.defense_sheet.traditional = [
      {
        key: 'OPP_FTA',
        season: { average_allowed_per_48: 24, sigma: 2 },
        last_15: { average_allowed_per_48: 24.5, sigma: 2.2 },
      },
    ];
    raw.teams[1].defense_sheet.traditional = [
      {
        key: 'OPP_FTA',
        label: 'OPP FTA',
        markets: ['FTA'],
        season: {
          allowed_per_48: 21.4,
          percent_vs_league_average: -11,
          sigma_deviation: -1.3,
          rank: 3,
        },
        last_15: {
          allowed_per_48: 22.3,
          percent_vs_league_average: -9,
          sigma_deviation: -1,
          rank: 6,
        },
      },
    ];
    fetchMatchup.mockResolvedValueOnce(decodeFetched(raw));
    renderMatchup('/matchups/0022500584?player=2544');
    await screen.findByRole('tab', { name: 'LeBron James' });
  };

  test('scores PTS from its Blend, TOV with a Blend and FTA from its Traditional row', async () => {
    await openCoverage();

    const strip = within(screen.getByRole('group', { name: 'Selection log stat' }));
    const score = (name) => strip.getByRole('button', { name }).querySelector('small');
    expect(
      ['PTS', 'TOV', 'Free Throws Attempted', 'Free Throws Made'].map(
        (name) => score(name).textContent,
      ),
    ).toEqual([
      '+7.0% Season Matchup Score',
      '+5.0% Season Matchup Score',
      '−11.0% Season Matchup Score',
      '—No Season Matchup Score',
    ]);

    await userEvent.click(strip.getByRole('button', { name: 'Free Throws Attempted' }));
    const traditional = within(screen.getByRole('region', { name: 'Matchup Score' })).getByRole(
      'list',
      { name: 'Traditional' },
    );
    expect(traditional).toHaveTextContent('BOS: free throw attempts allowed per 483rd−11%');
  });
});

describe('statsplus#395: a historical row', () => {
  test('shows no score or price, and keeps the game-logs arrow', async () => {
    const candidate = historicalMatchup();
    candidate.players.forEach((player) => {
      player.seasonAverages = {};
    });
    candidate.players.find((player) => player.id === 1630559).focalGameLine.stats.PTS = 24;
    fetchMatchup.mockResolvedValueOnce(fetched(candidate));
    renderMatchup();

    const austin = await screen.findByRole('article', { name: 'Austin Reaves player' });
    expect(
      within(austin).getByRole('link', { name: 'Austin Reaves game logs' }).querySelector('svg'),
    ).not.toBeNull();
    // Still measured against his season scoring.
    expect(within(austin).getByText(/\+3\.9 vs his season average/)).toHaveClass('tone-up');
  });
});

test('reads play-type turnovers forced under its own market (statsplus#416)', async () => {
  const candidate = JSON.parse(JSON.stringify(matchup));
  const boston = candidate.teams.find((team) => team.tricode === 'BOS');
  const row = (sliceKey, stat, markets, season, last15) => ({
    key: `${sliceKey}:${stat}`,
    sliceKey,
    label: `${sliceKey} ${stat}`,
    markets,
    season,
    last15,
  });
  boston.defenseSheet.playTypes.push(
    row('Transition', 'TOV', ['TOV'], value(2.9, 21, 1.5, 28), null),
    row('Isolation', 'TOV', ['TOV'], value(1.6, -14, -1.2, 4), null),
  );
  const lebron = candidate.players.find((player) => player.id === 2544);
  lebron.statCategories.push('TOV');
  fetchMatchup.mockResolvedValueOnce(fetched(candidate));
  renderMatchup();
  await screen.findByRole('heading', { name: 'What BOS allows' });
  const playTypes = () => screen.getByRole('region', { name: 'Play types' });
  const columns = () =>
    [...playTypes().querySelectorAll('.sheet-base-head > span:not(.sheet-season)')].map(
      (column) => column.textContent,
    );
  await userEvent.click(screen.getByRole('button', { name: 'All deviations' }));

  expect(columns()).toEqual(['Points']);
  expect(sheetRow('Isolation')).toHaveTextContent(/^Isolation\+2%/);

  await pickMarket('TOV');
  expect(columns()).toEqual(['Turnovers forced']);
  expect(sheetRow('Transition')).toHaveTextContent(/^Transition\+21%/);
  expect(sheetRow('Isolation')).toHaveTextContent(/^Isolation−14%/);

  await pickMarket('All');
  expect(columns()).toEqual(['Points', 'Turnovers forced']);
  expect(sheetRow('Transition')).toHaveTextContent(/^Transition\+12%.*\+21%/);

  await userEvent.click(screen.getByRole('button', { name: 'L15' }));
  expect(columns()).toEqual(['Points']);
  expect(
    screen.getByText('Opponent play-type turnovers forced unavailable for Last 15.'),
  ).toBeVisible();

  await pickMarket('TOV');
  expect(
    screen.getByText('Opponent play-type turnovers forced unavailable for Last 15.'),
  ).toBeVisible();
  expect(within(playTypes()).queryAllByRole('article')).toEqual([]);
  expect(screen.queryByText('No Defense Sheet rows match these controls.')).not.toBeInTheDocument();
});

describe('markets scored with no line in CourtAI’s books (statsplus#457)', () => {
  const openUnpostedBlocks = async () => {
    const raw = JSON.parse(JSON.stringify(rawMatchupPayload));
    raw.players[0].scores.BLK = {
      season: { components: { traditional: { value: 0.07, thin: false } } },
      last_15: { components: { traditional: { value: 0.05, thin: false } } },
    };
    fetchMatchup.mockResolvedValueOnce(decodeFetched(raw));
    renderMatchup('/matchups/0022500584?player=2544');
    await screen.findByRole('heading', { name: 'What BOS allows' });
  };
  const stripTab = (market) =>
    within(screen.getByRole('group', { name: 'Selection log stat' })).getByRole('button', {
      name: market,
    });

  test('picking the unposted tab keeps the card and says what the opponent log covers', async () => {
    await openUnpostedBlocks();

    await userEvent.click(stripTab('BLK'));

    expect(stripTab('BLK')).toHaveAttribute('aria-pressed', 'true');
    expect(
      await screen.findByText(
        'Games vs this opponent covers the markets with a line in CourtAI’s books, so it has no BLK log.',
      ),
    ).toBeVisible();
  });
});

// The browser fixture is an ES module with a JSON import, which Jest does not
// load, so Node reads it and hands back the payload.
const browserMatchup = () =>
  JSON.parse(
    execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `import { matchupPayload } from './e2e/fixtures/courtai-contract.mjs';
         console.log(JSON.stringify(matchupPayload));`,
      ],
      { cwd: process.cwd(), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
    ),
  );

describe('the player sheet reads like the Player Profile matchup card (statsplus#478)', () => {
  const openLebron = async () => {
    fetchMatchup.mockResolvedValueOnce(decodeFetched(browserMatchup()));
    renderMatchup('/matchups/0022500584?player=2544');
    await screen.findByRole('tab', { name: 'LeBron James' });
  };
  const strip = () => within(screen.getByRole('group', { name: 'Selection log stat' }));
  const card = () => within(screen.getByRole('region', { name: 'Matchup Score' }));

  test('AC2: every tab shows its market’s score for the window, green up and red down', async () => {
    await openLebron();

    const score = (name) => strip().getByRole('button', { name }).querySelector('small').firstChild;
    expect(
      ['PTS', 'REB', 'AST', '3PM', 'PRA', 'TOV', 'BLK'].map((name) => score(name).textContent),
    ).toEqual(['+12.0%', '+13.0%', '+14.0%', '+15.0%', '+19.0%', '+23.0%', '+25.0%']);
    expect(score('PTS').parentElement).toHaveClass('pmc-up');

    await userEvent.click(screen.getByRole('button', { name: 'L15' }));

    expect(
      ['PTS', 'REB', 'AST', '3PM', 'PRA', 'TOV', 'BLK'].map((name) => score(name).textContent),
    ).toEqual(['−2.0%', '−1.0%', '0.0%', '+1.0%', '+5.0%', '+9.0%', '+11.0%']);
    expect(score('PTS').parentElement).toHaveClass('pmc-down');
    expect(score('AST').parentElement).not.toHaveClass('pmc-up');
    expect(score('AST').parentElement).not.toHaveClass('pmc-down');
  });

  test('AC3: a combo tab shows W3 grouped by stat, a single tab S4', async () => {
    await openLebron();

    await userEvent.click(strip().getByRole('button', { name: 'PRA' }));

    expect(card().getByText('PRA vs BOS')).toBeVisible();
    expect(
      ['Points', 'Assists', 'Rebounds'].map(
        (stat) =>
          card().getByRole('region', { name: stat }).querySelector('.pmc-w3-head').textContent,
      ),
    ).toEqual([
      'Points · 62% of his PRA+7.5%',
      'Assists · 20% of his PRA+2.8%',
      'Rebounds · 18% of his PRA+2.3%',
    ]);
    expect(card().queryByText('Where his PRA come from')).not.toBeInTheDocument();

    await userEvent.click(strip().getByRole('button', { name: 'AST' }));

    expect(card().getByText('Where his AST come from')).toBeVisible();
    expect(card().getByText('Assist locations')).toBeVisible();
    expect(card().queryByText('AST vs BOS')).not.toBeInTheDocument();
  });

  test('each tab names its score and window to assistive tech', async () => {
    await openLebron();

    expect(strip().getByRole('button', { name: 'PTS' })).toHaveAccessibleDescription(
      /\+12\.0% Season Matchup Score$/,
    );
    await userEvent.click(screen.getByRole('button', { name: 'L15' }));
    expect(strip().getByRole('button', { name: 'PTS' })).toHaveAccessibleDescription(
      /−2\.0% Last 15 Matchup Score$/,
    );
  });
});

describe('statsplus#479: the Matchup settings live in its URL', () => {
  const BrowserBack = () => {
    const navigate = useNavigate();
    return (
      <button type="button" onClick={() => navigate(-1)}>
        Browser back
      </button>
    );
  };
  const renderAfterSlate = (path) =>
    render(
      <MemoryRouter initialEntries={['/matchups', path]} initialIndex={1}>
        <Routes>
          <Route path="/matchups" element={<p>The Slate</p>} />
          <Route path="/matchups/:gameId" element={<MatchupDetailPage />} />
          <Route path="/" element={<p>Game Logs</p>} />
        </Routes>
        <LocationProbe />
        <BrowserBack />
      </MemoryRouter>,
    );
  const location = () => screen.getByTestId('location').textContent;
  const pressed = (group) =>
    within(screen.getByRole('group', { name: group }))
      .getAllByRole('button')
      .filter((button) => button.getAttribute('aria-pressed') === 'true')
      .map((button) => button.textContent);
  const settings = () => ({
    team: pressed('Defense team'),
    window: pressed('Stat window'),
    deviation: pressed('Deviation filter'),
    market: pressed('Market'),
  });
  const click = (group, name) =>
    userEvent.click(
      within(screen.getByRole('group', { name: group })).getByRole('button', { name }),
    );

  test('Back from Game Logs reopens the Matchup with every setting and the open card', async () => {
    fetchMatchupSelection.mockImplementation(() => new Promise(() => {}));
    renderAfterSlate('/matchups/game-1?player=2544');
    await screen.findByRole('tab', { name: 'LeBron James' });

    // With the card open the sheet stays beside it (behind it on a phone).
    await click('Defense team', 'LAL defense');
    await click('Stat window', 'L15');
    await click('Deviation filter', 'At least 2 sigma');
    await click('Market', 'REB');
    expect(location()).toBe('/matchups/game-1?player=2544&team=1&window=last15&deviation=2');

    await userEvent.click(screen.getByRole('link', { name: 'Jayson Tatum game logs' }));
    expect(await screen.findByText('Game Logs')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Browser back' }));

    expect(await screen.findByRole('tab', { name: 'LeBron James' })).toBeVisible();
    expect(location()).toBe('/matchups/game-1?player=2544&team=1&window=last15&deviation=2');
    expect(settings()).toEqual({
      team: ['LAL'],
      window: ['L15'],
      deviation: ['2σ'],
      market: ['REB'],
    });

    // The settings replaced the Matchup's entry rather than stacking their own.
    await userEvent.click(screen.getByRole('button', { name: 'Browser back' }));
    expect(await screen.findByText('The Slate')).toBeVisible();
  });

  test('a link carrying the settings opens with them', async () => {
    renderAfterSlate('/matchups/game-1?team=1&window=last15&deviation=1');
    await screen.findByRole('heading', { name: 'What LAL allows' });
    expect(settings()).toEqual({
      team: ['LAL'],
      window: ['L15'],
      deviation: ['1σ'],
      market: ['PTS'],
    });
  });

  test('unknown values open on the defaults', async () => {
    renderAfterSlate('/matchups/game-1?team=99&window=last99&deviation=7&player=1');
    await screen.findByRole('heading', { name: 'What BOS allows' });
    expect(settings()).toEqual({
      team: ['BOS'],
      window: ['Season'],
      deviation: ['All'],
      market: ['PTS'],
    });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'That player is not available in this matchup.',
    );
  });

  test('the market is remembered across games, and one a game lacks opens on points', async () => {
    const first = renderAfterSlate('/matchups/game-1');
    await screen.findByRole('heading', { name: 'What BOS allows' });
    await click('Market', 'REB');
    expect(location()).toBe('/matchups/game-1');
    first.unmount();

    renderAfterSlate('/matchups/game-2');
    await screen.findByRole('heading', { name: 'What BOS allows' });
    expect(pressed('Market')).toEqual(['REB']);
    cleanup();

    window.localStorage.setItem('courtai:matchups-market', 'NOPE');
    renderAfterSlate('/matchups/game-1');
    await screen.findByRole('heading', { name: 'What BOS allows' });
    expect(pressed('Market')).toEqual(['PTS']);
  });

  test('default settings leave the URL bare', async () => {
    renderAfterSlate('/matchups/game-1');
    await screen.findByRole('heading', { name: 'What BOS allows' });
    expect(location()).toBe('/matchups/game-1');

    await click('Stat window', 'L15');
    await click('Deviation filter', 'At least 1 sigma');
    await click('Defense team', 'LAL defense');
    await click('Players shown', 'LAL');
    expect(location()).toBe('/matchups/game-1?window=last15&deviation=1&team=1&side=1');

    await click('Players shown', 'Both');
    await click('Defense team', 'BOS defense');
    await click('Deviation filter', 'All deviations');
    await click('Stat window', 'Season');
    expect(location()).toBe('/matchups/game-1');
  });
});

describe('the player sheet as a pop-up over the page (statsplus#481)', () => {
  let go;
  const Page = () => {
    go = useNavigate();
    return <MatchupDetailPage />;
  };

  test('browser Back closes the sheet it opened', async () => {
    render(
      <MemoryRouter
        initialEntries={['/matchups/game-1', '/matchups/game-1?player=2544']}
        initialIndex={1}
      >
        <Page />
      </MemoryRouter>,
    );
    await screen.findByRole('dialog', { name: 'LeBron James' });

    await act(async () => {
      go(-1);
    });

    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'LeBron James' })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('heading', { name: 'What BOS allows' })).toBeVisible();
  });

  test('Feedback opened before Back reopens the sheet keeps its focus', async () => {
    const { FeedbackProvider } = require('../feedback/FeedbackContext');
    const FeedbackButton = require('../feedback/FeedbackButton').default;
    render(
      <MemoryRouter
        initialEntries={['/matchups/game-1?player=2544', '/matchups/game-1']}
        initialIndex={1}
      >
        <FeedbackProvider>
          <FeedbackButton />
          <Page />
        </FeedbackProvider>
      </MemoryRouter>,
    );
    await screen.findByRole('heading', { name: 'What BOS allows' });
    await userEvent.click(screen.getByRole('button', { name: 'Feedback' }));
    const box = screen.getByRole('textbox', { name: 'Your feedback' });
    await userEvent.type(box, 'Draft feedback');

    await act(async () => {
      go(-1);
    });
    await screen.findByRole('dialog', { name: 'LeBron James' });
    box.focus();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
    });

    expect(box).toHaveFocus();
    expect(box).toHaveValue('Draft feedback');
  });
});

describe('a Rotation Player with no line in CourtAI’s books (crf04/statsplus#459)', () => {
  const rotationMatchup = () => {
    const raw = browserMatchup();
    raw.game.away_team.targetable_player_count = 1;
    const lebron = raw.players.find((player) => player.canonical_id === 2544);
    const row = {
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
          game_id: '0022500106',
          game_date: '2026-01-13',
          matchup: 'LAL @ MIA',
          minutes: 12,
          stats: {},
        },
      ],
      season_averages: {},
      last_10_minutes: [12, 14],
      diet_shares: lebron.diet_shares,
      injury_badge_ref: null,
      // Scored in a market nobody in the pool is: rebounds.
      scores: { ...lebron.scores, REB: lebron.scores.PTS },
    };
    raw.players.push(row);
    return decodeFetched(raw);
  };
  const rotationRow = () => screen.getByRole('article', { name: 'Rotation Guy player' });

  test('the Defense Sheet names him among the players leaning on a slice', async () => {
    fetchMatchup.mockResolvedValueOnce(rotationMatchup());
    renderMatchup('/matchups/0022500584');

    const leans = await screen.findByRole('list', { name: 'Players leaning on Transition' });
    expect(
      within(leans)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toContain('Rotation Guy 19%');
  });

  test.each([
    ['a deep link', '/matchups/0022500584?player=1001', async () => {}],
    [
      'his rail row',
      '/matchups/0022500584',
      async () => {
        await screen.findByRole('complementary', { name: 'Players' });
        await userEvent.click(
          within(rotationRow()).getByRole('button', { name: /selection card/ }),
        );
      },
    ],
  ])(
    'opened from %s, his card shows scores, Diet and no line, with no Selection request',
    async (_name, path, open) => {
      // The browser fixture carries the Defense Sheet his Diet is read against.
      fetchMatchup.mockResolvedValueOnce(rotationMatchup());
      renderMatchup(path);
      await open();

      const dialog = await screen.findByRole('dialog', { name: 'Rotation Guy' });
      expect(fetchMatchupSelection).not.toHaveBeenCalled();
      expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument();
      expect(within(dialog).queryByRole('status')).not.toBeInTheDocument();
      expect(within(dialog).getByText(/^no line/)).toBeVisible();
      const score = within(within(dialog).getByRole('region', { name: 'Matchup Score' }));
      // The score leads the card, above the reading of where it comes from.
      expect(dialog).toHaveTextContent('+12.0%');
      expect(score.getByText('Where his PTS come from')).toBeVisible();
      expect(
        [...score.getByRole('list', { name: 'Play types' }).querySelectorAll('li')].map(
          (row) => row.textContent,
        ),
      ).toEqual(['Transition19%27th+12%', 'Post up2%25th+10%']);
      expect(
        within(dialog).getByRole('region', { name: 'Games vs this opponent' }),
      ).toHaveTextContent(
        'covers the markets with a line in CourtAI’s books, so it has no PTS log',
      );
    },
  );
});

describe('crf04/statsplus-frontend#555: the C5 game page', () => {
  const lebronWith = (changes) => {
    const candidate = JSON.parse(JSON.stringify(matchup));
    Object.assign(
      candidate.players.find((player) => player.id === 2544),
      changes,
    );
    return candidate;
  };
  const book = (name, line, over, under, extra = {}) => ({
    book: name,
    line,
    over,
    under,
    updatedAt: '2026-01-15T11:40:00Z',
    stale: false,
    ...extra,
  });
  // Two apps and a sportsbook post 26.5; FanDuel alone posts 27.5.
  const pricedLebron = () =>
    lebronWith({
      lines: { prizepicks: { PTS: 26.5 }, underdog: { PTS: 26.5 } },
      linePrices: { underdog: { PTS: { over: -120, under: 100 } } },
      bookLines: {
        PTS: {
          asOf: '2026-01-15T11:40:00Z',
          closing: false,
          books: [
            // Served first, on another line: its prices never sit beside 26.5.
            book('fanduel', 27.5, -110, -110),
            book('draftkings', 26.5, -115, -105),
            book('betmgm', 26.5, 150, -200, { stale: true }),
          ],
        },
      },
    });
  const marketButtons = () =>
    within(screen.getByRole('group', { name: 'Market' }))
      .getAllByRole('button')
      .map((button) => button.textContent);
  const location = () => screen.getByTestId('location').textContent;

  test('the list leads with both teams, each badge once over its players', async () => {
    renderMatchup();
    const rail = await screen.findByRole('complementary', { name: 'Players' });
    const lakers = within(rail).getByRole('region', { name: 'LAL players' });
    expect(within(lakers).getByRole('heading', { level: 3, name: /Lakers/ })).toHaveTextContent(
      'LALLakers',
    );
    expect(railNames()).toEqual(['LeBron James', 'Austin Reaves']);
    // Tatum posts only rebounds, so Boston has nobody under points.
    expect(within(rail).queryByRole('region', { name: 'BOS players' })).not.toBeInTheDocument();

    const lebron = screen.getByRole('article', { name: 'LeBron James player' });
    expect(lebron).toHaveTextContent('27.5');
    expect(within(lebron).getByLabelText('PrizePicks')).toHaveTextContent('PP');
    expect(screen.getByRole('article', { name: 'Austin Reaves player' })).toHaveTextContent(
      'Game-time decision',
    );

    await pickMarket('REB');
    expect(railNames()).toEqual(['Jayson Tatum']);
    expect(within(rail).getByRole('region', { name: 'BOS players' })).toBeVisible();
  });

  describe('the injury count beside each team', () => {
    const entry = (playerName, status, rawStatus = status) => ({
      id: playerName,
      playerName,
      status,
      rawStatus,
      reason: null,
      sourceUrl: 'https://example.com/report',
    });
    const withReport = (teams, overrides = {}) =>
      fetched({ ...matchup, injuries: { ...matchup.injuries, teams }, ...overrides });

    test('counts Out and doubtful players, and opens that team’s names with the source', async () => {
      fetchMatchup.mockResolvedValue(
        withReport([
          {
            tricode: 'LAL',
            entries: [
              entry('Maxi Kleber', 'Questionable'),
              entry('Gabe Vincent', 'Out'),
              entry('Jaxson Hayes', 'Doubtful'),
              entry('Rui Hachimura', 'Out'),
              entry('Jake LaRavia', 'Probable'),
            ],
          },
          { tricode: 'BOS', entries: [] },
        ]),
      );
      renderMatchup();
      const button = await screen.findByRole('button', { name: 'LAL injuries: 2 out · 2 Q' });
      expect(button).toHaveTextContent('2 out · 2 Q');
      expect(screen.queryByText(/^Injuries/)).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^BOS injuries/ })).not.toBeInTheDocument();
      expect(screen.queryByText(/Gabe Vincent/)).not.toBeInTheDocument();

      await userEvent.click(button);
      const names = screen.getByRole('group', { name: 'LAL injury report' });
      expect([...names.querySelectorAll('p')].map((line) => line.textContent)).toEqual([
        'Out Gabe Vincent, Rui Hachimura',
        'Doubtful Jaxson Hayes',
        'Questionable Maxi Kleber',
        'Probable Jake LaRavia',
      ]);
      expect(within(names).getByRole('link', { name: 'rotowire' })).toHaveAttribute(
        'href',
        'https://example.com/injuries',
      );

      await userEvent.click(button);
      expect(screen.queryByText(/Gabe Vincent/)).not.toBeInTheDocument();
    });

    test('a team with nobody in this market still shows who is hurt', async () => {
      fetchMatchup.mockResolvedValue(
        withReport([{ tricode: 'BOS', entries: [entry('Sam Hauser', 'Out')] }]),
      );
      renderMatchup();
      expect(await screen.findByRole('button', { name: 'BOS injuries: 1 out' })).toBeVisible();
      expect(railNames()).toEqual(['LeBron James', 'Austin Reaves']);
    });

    test('a report with only other statuses is counted as listed', async () => {
      renderMatchup();
      expect(await screen.findByRole('button', { name: 'LAL injuries: 1 listed' })).toBeVisible();
    });

    test('an unavailable report shows no count', async () => {
      fetchMatchup.mockResolvedValue(
        fetched({ ...matchup, injuries: { ...matchup.injuries, status: 'unavailable' } }),
      );
      renderMatchup();
      await screen.findByRole('article', { name: 'LeBron James player' });
      expect(screen.queryByRole('button', { name: /injuries/ })).not.toBeInTheDocument();
    });
  });

  test('Both, away and home narrow the list, and the choice rides the URL', async () => {
    renderMatchup();
    await screen.findByRole('complementary', { name: 'Players' });
    const shown = within(screen.getByRole('group', { name: 'Players shown' }));
    expect(shown.getAllByRole('button').map((button) => button.textContent)).toEqual([
      'Both',
      'LAL',
      'BOS',
    ]);

    await userEvent.click(shown.getByRole('button', { name: 'BOS' }));
    expect(location()).toBe('/matchups/game-1?side=2');
    expect(screen.getByText('No posted players are available for this market.')).toBeVisible();

    await userEvent.click(shown.getByRole('button', { name: 'LAL' }));
    expect(railNames()).toEqual(['LeBron James', 'Austin Reaves']);
    await userEvent.click(shown.getByRole('button', { name: 'Both' }));
    expect(location()).toBe('/matchups/game-1');
  });

  test('a row shows one source’s line with that same source’s Over and Under', async () => {
    fetchMatchup.mockResolvedValueOnce(fetched(pricedLebron()));
    renderMatchup();
    const lebron = await screen.findByRole('article', { name: 'LeBron James player' });
    // The line most apps post; the prices are DraftKings’ own on it.
    expect(within(lebron).getByLabelText('DraftKings')).toHaveTextContent('DK');
    expect(lebron).toHaveTextContent('26.5O −115U −105');
  });

  test('the market control keeps four markets in view and the rest under More', async () => {
    renderMatchup();
    await screen.findByRole('heading', { name: 'What BOS allows' });
    expect(marketButtons()).toEqual(['PTS', 'REB', 'More']);

    const more = screen.getByRole('button', { name: 'More' });
    await userEvent.click(more);
    expect(more).toHaveAttribute('aria-expanded', 'true');
    const menu = document.getElementById(more.getAttribute('aria-controls'));
    expect(
      within(menu)
        .getAllByRole('group')
        .map((group) => [
          group.getAttribute('aria-label'),
          within(group)
            .getAllByRole('button')
            .map((button) => button.textContent),
        ]),
    ).toEqual([
      ['Shooting', ['FGA', 'FG3A']],
      ['Every market', ['All']],
    ]);
    await userEvent.keyboard('{Escape}');
    expect(more).toHaveAttribute('aria-expanded', 'false');

    await pickMarket('FGA');
    // A market from More stands as a fifth button until another is picked.
    expect(marketButtons()).toEqual(['PTS', 'REB', 'FGA', 'More']);
    expect(screen.getByRole('button', { name: 'FGA' })).toHaveAttribute('aria-pressed', 'true');
    expect(more).toHaveAttribute('aria-expanded', 'false');
    expect(railNames()).toEqual(['LeBron James']);
    expect(window.localStorage.getItem('courtai:matchups-market')).toBe('FGA');

    await pickMarket('PTS');
    expect(marketButtons()).toEqual(['PTS', 'REB', 'More']);
  });

  test('a market with no Matchup Score says the sheet has nothing for it', async () => {
    const candidate = lebronWith({});
    const lebron = candidate.players.find((player) => player.id === 2544);
    lebron.statCategories.push('STL');
    lebron.lines.prizepicks.STL = 1.5;
    fetchMatchup.mockResolvedValueOnce(fetched(candidate));
    renderMatchup();
    await screen.findByRole('heading', { name: 'What BOS allows' });

    await pickMarket('STL');
    expect(
      screen.getByText(
        'STL has no Matchup Score or Defense Sheet rows. Posted lines are in the rail.',
      ),
    ).toBeVisible();
    expect(railNames()).toEqual(['LeBron James']);
  });

  test('the Defense Sheet reads one defense, switched by DEFENSE, with one rank legend', async () => {
    renderMatchup();
    const sheet = await screen.findByRole('region', { name: 'What BOS allows' });
    const defense = within(screen.getByRole('group', { name: 'Defense team' }));
    expect(defense.getByRole('button', { name: 'BOS defense' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(sheet).toHaveTextContent('Rank1 fewest30 most');
    expect(sheetRowNames()).toEqual(['Transition', 'Isolation']);
    expect(
      within(sheetRow('Transition')).getByRole('img', {
        name: 'Rank 27 of 30: allows the 4th most',
      }),
    ).toHaveTextContent('27');

    await userEvent.click(defense.getByRole('button', { name: 'LAL defense' }));
    expect(await screen.findByRole('region', { name: 'What LAL allows' })).toBeVisible();
    expect(location()).toBe('/matchups/game-1?team=1');
  });

  test('opening a player turns the sheet to the defense he faces', async () => {
    renderMatchup();
    await screen.findByRole('heading', { name: 'What BOS allows' });
    await pickMarket('REB');
    const tatum = screen.getByRole('article', { name: 'Jayson Tatum player' });
    await userEvent.click(within(tatum).getByRole('button', { name: 'Open selection card' }));

    expect(await screen.findByRole('dialog', { name: 'Jayson Tatum' })).toBeVisible();
    expect(location()).toBe('/matchups/game-1?player=1628369&team=1');
    expect(screen.getByRole('heading', { name: 'What LAL allows' })).toBeInTheDocument();
  });

  test('the card’s Player and defense tabs keep the sheet one tap away', async () => {
    renderMatchup('/matchups/game-1?player=2544&team=1');
    const dialog = await screen.findByRole('dialog', { name: 'LeBron James' });
    const tabs = within(within(dialog).getByRole('tablist', { name: 'Player or defense' }));
    const player = tabs.getByRole('tab', { name: 'LeBron James' });
    const defense = tabs.getByRole('tab', { name: 'BOS defense' });
    expect(player).toHaveAttribute('aria-selected', 'true');
    await waitFor(() => expect(player).toHaveFocus());
    expect(within(dialog).getByRole('tabpanel')).not.toHaveTextContent('LAL vs BOS');

    // The Defense tab reads the defense he faces, whichever the switch last showed.
    await userEvent.click(defense);
    expect(defense).toHaveAttribute('aria-selected', 'true');
    const panel = within(dialog).getByRole('tabpanel');
    expect(within(panel).getByRole('heading', { name: 'What BOS allows' })).toBeVisible();
    expect(location()).toBe('/matchups/game-1?player=2544');

    // Arrow keys move between the two tabs, as a tab list does.
    fireEvent.keyDown(defense, { key: 'ArrowLeft' });
    expect(player).toHaveAttribute('aria-selected', 'true');
    expect(player).toHaveFocus();
    fireEvent.keyDown(player, { key: 'End' });
    expect(defense).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(defense, { key: 'Home' });
    expect(player).toHaveAttribute('aria-selected', 'true');
  });

  test('the line opens every source’s odds beneath it, the best on the common line marked', async () => {
    fetchMatchup.mockResolvedValueOnce(fetched(pricedLebron()));
    renderMatchup('/matchups/game-1?player=2544');
    const dialog = await screen.findByRole('dialog', { name: 'LeBron James' });
    const lead = within(dialog).getByRole('button', { name: /5 sources/ });
    expect(lead).toHaveTextContent('26.5O −115U −105DKPTS · 25.4 avg5 sources');
    expect(lead).toHaveAttribute('aria-expanded', 'false');
    expect(within(dialog).queryByRole('table', { name: 'PTS odds by source' })).toBeNull();

    await userEvent.click(lead);
    expect(lead).toHaveAttribute('aria-expanded', 'true');
    const table = within(dialog).getByRole('table', { name: 'PTS odds by source' });
    expect(
      within(table)
        .getAllByRole('row')
        .map((row) => row.textContent),
    ).toEqual([
      'BookLineOverUnder',
      'Apps',
      'PrizePicks26.5——',
      'Underdog26.5-120+100 best under',
      'Sportsbooks',
      'FanDuel27.5 (different line)-110-110',
      'DraftKings26.5-115 best over-105',
      expect.stringMatching(/^BetMGM stale, .+26\.5\+150-200$/),
    ]);

    await userEvent.click(lead);
    expect(within(dialog).queryByRole('table', { name: 'PTS odds by source' })).toBeNull();
  });

  describe('links to an exchange’s bet slip', () => {
    const slips = {
      market: 'PTS',
      line: 26.5,
      over: 'https://novig.onelink.me/lbj?o=1',
      under: 'https://novig.onelink.me/lbj?u=1',
    };
    const exchangeLebron = (closing = false) =>
      lebronWith({
        lines: { novig: { PTS: 26.5 }, kalshi: { PTS: 27.5 }, underdog: { PTS: 26.5 } },
        linePrices: {
          novig: { PTS: { over: -110, under: -108 } },
          kalshi: { PTS: { over: -105, under: -115 } },
          underdog: { PTS: { over: -120, under: 100 } },
        },
        bookLines: {
          PTS: {
            asOf: '2026-01-15T11:40:00Z',
            closing,
            books: [book('draftkings', 26.5, -115, -105)],
          },
        },
      });
    const betLinkReads = () =>
      apiClient.get.mock.calls.filter(([url]) => url.endsWith('/api/games/bet_links'));
    const openOdds = async () => {
      const dialog = await screen.findByRole('dialog', { name: 'LeBron James' });
      await userEvent.click(within(dialog).getByRole('button', { name: /sources/ }));
      return within(dialog).getByRole('table', { name: 'PTS odds by source' });
    };

    beforeEach(() => {
      apiClient.get.mockImplementation((url) =>
        Promise.resolve(
          url.endsWith('/api/games/bet_links')
            ? {
                status: 200,
                data: {
                  game_id: 'game-1',
                  player_id: 2544,
                  expires_at: '2099-01-01T00:00:00Z',
                  links: [
                    { ...slips, source: 'novig' },
                    // Kalshi posts 27.5 here, so its 26.5 link has no row.
                    {
                      ...slips,
                      source: 'kalshi',
                      over: 'https://kalshi.com/o',
                      under: 'https://kalshi.com/u',
                    },
                  ],
                },
              }
            : { data: [] },
        ),
      );
    });
    afterEach(() => apiClient.get.mockImplementation(() => Promise.resolve({ data: [] })));

    test('a price with a link is the link to its side of the slip', async () => {
      fetchMatchup.mockResolvedValueOnce(fetched(exchangeLebron()));
      renderMatchup('/matchups/game-1?player=2544');
      const table = await openOdds();
      expect(betLinkReads().map(([, { params }]) => params)).toEqual([
        { game_id: 'game-1', player_id: 2544 },
      ]);
      await within(table).findAllByRole('link');
      expect(
        within(table)
          .getAllByRole('link')
          .map((link) => [link.getAttribute('aria-label'), link.getAttribute('href')]),
      ).toEqual([
        ['Open Over 26.5 at Novig', slips.over],
        ['Open Under 26.5 at Novig', slips.under],
      ]);
      const over = within(table).getByRole('link', { name: 'Open Over 26.5 at Novig' });
      expect(over).toHaveTextContent('-110');
      expect(over).toHaveAttribute('target', '_blank');
      expect(over).toHaveAttribute('rel', 'noopener noreferrer');
      // The table reads as it did without links.
      expect(
        within(table)
          .getAllByRole('row')
          .map((row) => row.textContent),
      ).toEqual([
        'BookLineOverUnder',
        'Apps',
        'Underdog26.5-120+100 best under',
        'Novig26.5-110 best over-108',
        'Kalshi27.5 (different line)-105-115',
        'Sportsbooks',
        'DraftKings26.5-115-105',
      ]);
    });

    test('closing prices read no links', async () => {
      fetchMatchup.mockResolvedValueOnce(fetched(exchangeLebron(true)));
      renderMatchup('/matchups/game-1?player=2544');
      const table = await openOdds();
      await act(async () => {});
      expect(betLinkReads()).toEqual([]);
      expect(within(table).queryAllByRole('link')).toEqual([]);
    });
  });

  test('the last 20 games stand as bars against tonight’s line', async () => {
    // The bars cache by player, so this test reads a player of its own.
    const candidate = lebronWith({
      name: 'Bars Probe',
      statCategories: ['PTS', 'FGA', 'PRA'],
      lines: { prizepicks: { PTS: 26.5, PRA: 29 }, underdog: { PTS: 26.5 } },
    });
    // Head to head stays loading: these bars are read from Game Logs alone.
    fetchMatchupSelection.mockImplementation(() => new Promise(() => {}));
    const points = [10, 12, ...Array.from({ length: 20 }, (_, index) => (index < 7 ? 30 : 20))];
    fetchGameLogsData.mockResolvedValue({
      gameLogs: points.map((pts, index) => ({
        GAME_DATE: `2026-01-${String(index + 1).padStart(2, '0')}`,
        MATCHUP: index % 2 ? 'LAL @ PHX' : 'LAL vs. PHX',
        MIN: 34,
        PTS: pts,
        REB: 5,
        AST: 4,
        FGA: 18,
      })),
    });
    fetchMatchup.mockResolvedValueOnce(fetched(candidate));
    renderMatchup('/matchups/game-1?player=2544');
    const dialog = await screen.findByRole('dialog', { name: 'Bars Probe' });

    const bars = await within(dialog).findByRole('region', { name: 'Last 20 games, PTS' });
    expect(within(bars).getByRole('heading', { level: 3 })).toHaveTextContent(
      'Last 20 · PTS7/20 over 26.5',
    );
    const titles = within(bars)
      .getAllByTitle(/ PTS · /)
      .map((bar) => bar.getAttribute('title'));
    expect(titles).toHaveLength(20);
    // Oldest left: the two earliest games fall outside the last 20.
    expect(titles[0]).toBe('2026-01-03 PHX · 30 PTS · 34 min');
    expect(titles.at(-1)).toBe('2026-01-22 @PHX · 20 PTS · 34 min');
    // Each bar reads against the line: over, under, or on it and neutral.
    const tones = (region, stat) =>
      within(region)
        .getAllByTitle(new RegExp(` ${stat} · `))
        .map((column) => column.querySelector('.bar').classList[1]);
    const run = (tone, count) => Array(count).fill(tone);
    expect(tones(bars, 'PTS')).toEqual([...run('bar-over', 7), ...run('bar-under', 13)]);
    expect(fetchGameLogsData).toHaveBeenCalledWith({
      player_name: 'Bars Probe',
      season_filter: '2025-26',
    });

    // The chart opens his Game Logs on the stat it shows.
    const logsLink = (region) => within(region).getByRole('link', { name: 'Game logs' });
    expect(logsLink(bars)).toHaveAttribute(
      'href',
      '/?player_name=Bars+Probe&season_filter=2025-26',
    );

    // Another stat reuses the one read; with no line the bars stand alone.
    await userEvent.click(
      within(within(dialog).getByRole('group', { name: 'Selection log stat' })).getByRole(
        'button',
        { name: 'FGA' },
      ),
    );
    const fga = within(dialog).getByRole('region', { name: 'Last 20 games, FGA' });
    expect(within(fga).getByRole('heading', { level: 3 })).toHaveTextContent(/^Last 20 · FGA$/);
    expect(tones(fga, 'FGA')).toEqual(run('bar-flat', 20));
    expect(fetchGameLogsData).toHaveBeenCalledTimes(1);

    // No row carries a combo: it is the sum of its parts.
    await userEvent.click(
      within(within(dialog).getByRole('group', { name: 'Selection log stat' })).getByRole(
        'button',
        { name: 'PRA' },
      ),
    );
    const pra = within(dialog).getByRole('region', { name: 'Last 20 games, PRA' });
    expect(within(pra).getAllByTitle(/ PRA · /)[0]).toHaveAttribute(
      'title',
      '2026-01-03 PHX · 39 PRA · 34 min',
    );
    expect(logsLink(pra)).toHaveAttribute(
      'href',
      '/?player_name=Bars+Probe&season_filter=2025-26&line_type=PRA',
    );
    expect(tones(pra, 'PRA')).toEqual([...run('bar-over', 7), ...run('bar-flat', 13)]);
  });

  test('game logs that fail to load say so in place of the bars', async () => {
    fetchGameLogsData.mockRejectedValue(new Error('Game logs are down.'));
    fetchMatchup.mockResolvedValueOnce(fetched(lebronWith({ name: 'Failing Probe' })));
    renderMatchup('/matchups/game-1?player=2544');
    const dialog = await screen.findByRole('dialog', { name: 'Failing Probe' });
    expect(await within(dialog).findByText('Game logs are down.')).toBeVisible();
  });
});

describe('defense by position', () => {
  const POSITION_READ = '/api/teams/position-defense';
  // BOS against each Position, as [vs expected, rank] for PTS then FGA. LAL is
  // 1% and rank 1 throughout, so a figure read for the wrong defense shows.
  const FIGURES = {
    Guard: [0.06, 27, -0.05, 8],
    Wing: [0.004, 16, 0.02, 18],
    Big: [0.15, 30, -0.12, 3],
    PG: [0.01, 15, 0.04, 21],
    SG: [-0.08, 4, 0.0, 14],
    SF: [0.11, 29, 0.05, 23],
    PF: [-0.02, 12, -0.07, 6],
    C: [0.16, 30, -0.1, 2],
    All: [0.07, 28, -0.03, 11],
  };
  const answer = (split, positions, players) => ({
    season: '2025-26',
    split,
    status: 'ok',
    reason: null,
    as_of: '2026-01-14',
    provenance: {},
    players,
    rows: [...positions, 'All'].flatMap((position) =>
      ['PTS', 'FGA'].map((stat, index) => {
        const [vsExpected, rank] = FIGURES[position].slice(index * 2, index * 2 + 2);
        const entry = (tricode, value, place) => ({
          tricode,
          games: 40,
          allowed_per_game: 20,
          vs_expected: value,
          rank: place,
        });
        return { position, stat, teams: [entry('BOS', vsExpected, rank), entry('LAL', 0.01, 1)] };
      }),
    ),
  });
  const GROUP = answer('group', ['Guard', 'Wing', 'Big'], { 2544: 'Wing' });
  const DEPTH = answer('depth', ['PG', 'SG', 'SF', 'PF', 'C'], { 2544: 'SF' });
  const unavailable = (split) => ({
    season: '2025-26',
    split,
    status: 'unavailable',
    reason: 'labels_not_collected',
    as_of: null,
    provenance: {},
    players: {},
    rows: [],
  });
  const serve = (answers) =>
    apiClient.get.mockImplementation((url, { params } = {}) => {
      if (!url.endsWith(POSITION_READ)) return Promise.resolve({ data: [] });
      const data = answers[params.split];
      return data ? Promise.resolve({ data }) : Promise.reject({ response: { status: 404 } });
    });
  const positionReads = () =>
    apiClient.get.mock.calls.filter(([url]) => url.endsWith(POSITION_READ));
  const tileNames = (region) =>
    within(region)
      .getAllByRole('img')
      .map((tile) => tile.getAttribute('aria-label'));

  afterEach(() => apiClient.get.mockImplementation(() => Promise.resolve({ data: [] })));

  test('the card shows both rows beside head to head, his own two outlined', async () => {
    serve({ group: GROUP, depth: DEPTH });
    renderMatchup('/matchups/game-1?player=2544');
    const dialog = await screen.findByRole('dialog', { name: 'LeBron James' });
    const tiles = await within(dialog).findByRole('region', { name: 'BOS by position, PTS' });
    expect(tileNames(tiles)).toEqual([
      'Guards +6%, rank 27 of 30',
      'Wings 0%, rank 16 of 30, this player’s position',
      'Bigs +15%, rank 30 of 30',
      'PG +1%, rank 15 of 30',
      'SG −8%, rank 4 of 30',
      'SF +11%, rank 29 of 30, this player’s position',
      'PF −2%, rank 12 of 30',
      'C +16%, rank 30 of 30',
    ]);
    const outlined = [...tiles.querySelectorAll('.pd-mine .pd-tile-name')];
    expect(outlined.map((name) => name.textContent)).toEqual(['Wings', 'SF']);
    expect(within(dialog).getByRole('region', { name: 'Games vs this opponent' })).toBeVisible();
  });

  test('reads the season the Matchup answers for', async () => {
    serve({ group: GROUP, depth: DEPTH });
    fetchMatchup.mockResolvedValue(
      fetched({
        ...matchup,
        seasonContext: { selectedSeason: '2026-27', publishedSeason: '2025-26' },
      }),
    );
    renderMatchup('/matchups/game-1?player=2544');
    await screen.findByRole('region', { name: 'BOS by position, PTS' });
    expect(positionReads().map(([, { params }]) => params)).toEqual([
      { split: 'group', season: '2026-27' },
      { split: 'depth', season: '2026-27' },
    ]);
  });

  test('Last 15 names the tiles’ own window, the season', async () => {
    serve({ group: GROUP, depth: DEPTH });
    renderMatchup('/matchups/game-1?player=2544');
    const tiles = await screen.findByRole('region', { name: 'BOS by position, PTS' });
    expect(within(tiles).queryByText('Season')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'L15' }));
    expect(
      within(screen.getByRole('region', { name: 'BOS by position, PTS' })).getByText('Season'),
    ).toBeVisible();
    await userEvent.click(screen.getByRole('tab', { name: /defense/i }));
    expect(
      within(screen.getByRole('region', { name: 'By position, PTS' })).getByText(
        'Season, vs players’ own averages',
      ),
    ).toBeVisible();
  });

  test('another stat reads the same answer again, with no new request', async () => {
    serve({ group: GROUP, depth: DEPTH });
    renderMatchup('/matchups/game-1?player=2544');
    const dialog = await screen.findByRole('dialog', { name: 'LeBron James' });
    await within(dialog).findByRole('region', { name: 'BOS by position, PTS' });
    expect(positionReads().map(([, { params }]) => params)).toEqual([
      { split: 'group' },
      { split: 'depth' },
    ]);
    await userEvent.click(
      within(within(dialog).getByRole('group', { name: 'Selection log stat' })).getByRole(
        'button',
        { name: 'FGA' },
      ),
    );
    const fga = within(dialog).getByRole('region', { name: 'BOS by position, FGA' });
    expect(tileNames(fga).slice(0, 3)).toEqual([
      'Guards −5%, rank 8 of 30',
      'Wings +2%, rank 18 of 30, this player’s position',
      'Bigs −12%, rank 3 of 30',
    ]);
    expect(positionReads()).toHaveLength(2);
  });

  test('a season without depth labels shows the three groups alone', async () => {
    serve({ group: GROUP, depth: unavailable('depth') });
    renderMatchup('/matchups/game-1?player=2544');
    const dialog = await screen.findByRole('dialog', { name: 'LeBron James' });
    const tiles = await within(dialog).findByRole('region', { name: 'BOS by position, PTS' });
    expect(tileNames(tiles)).toEqual([
      'Guards +6%, rank 27 of 30',
      'Wings 0%, rank 16 of 30, this player’s position',
      'Bigs +15%, rank 30 of 30',
    ]);
  });

  test('with neither split there is no block and no error', async () => {
    serve({ depth: unavailable('depth') });
    renderMatchup('/matchups/game-1?player=2544');
    const dialog = await screen.findByRole('dialog', { name: 'LeBron James' });
    await waitFor(() => expect(positionReads()).toHaveLength(2));
    expect(within(dialog).getByRole('region', { name: 'Games vs this opponent' })).toBeVisible();
    expect(screen.queryByRole('region', { name: /by position/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('the Defense Sheet leads with the tiles for its stat, and none under All', async () => {
    serve({ group: GROUP, depth: DEPTH });
    renderMatchup();
    const sheet = await screen.findByRole('region', { name: 'What BOS allows' });
    const tiles = await within(sheet).findByRole('region', { name: 'By position, PTS' });
    expect(within(tiles).getByText('vs players’ own averages')).toBeVisible();
    expect(tileNames(tiles)).toHaveLength(8);
    expect(tileNames(tiles)[0]).toBe('Guards +6%, rank 27 of 30');
    await pickMarket('All');
    expect(screen.queryByRole('region', { name: /^By position/ })).not.toBeInTheDocument();
  });
});
