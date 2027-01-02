import { act } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import SlatePage from './SlatePage';
import { formatTip, getTodaySlateDate } from './calendarDate';
import { fetchSlate } from './slateApi';
import { fetchMatchup } from './matchups/matchupApi';
import { closingPoolSlatePayload } from './slateClosingPoolFixture';
import { fetchResolvedTargets, fetchTargetBacktests } from './targets/targetsApi';
import { fetchSeasons } from './seasonsApi';
import { legacySeasons, publishedOnlySeasons, unpublishedSeasons } from './seasonChoicesFixture';
import { seasonRefusalOr } from './servingSeason';
import { apiClient } from './config';

jest.mock('./slateApi', () => ({ fetchSlate: jest.fn() }));
jest.mock('./matchups/matchupApi', () => ({ fetchMatchup: jest.fn() }));
jest.mock('./seasonsApi', () => ({ fetchSeasons: jest.fn() }));
jest.mock('./config', () => ({
  ...jest.requireActual('./config'),
  apiClient: { get: jest.fn() },
}));
jest.mock('./targets/targetsApi', () => ({
  fetchResolvedTargets: jest.fn(),
  fetchTargetBacktests: jest.fn(),
}));
jest.mock('./contexts/AuthContext', () => ({
  useAuth: () => ({ isAuthenticated: true, loading: false }),
}));

const LAL = 1610612747;
const BOS = 1610612738;

const game = {
  gameId: '0022500584',
  away: { teamId: LAL, tricode: 'LAL', name: 'Los Angeles Lakers', targetablePlayerCount: 5 },
  home: { teamId: BOS, tricode: 'BOS', name: 'Boston Celtics', targetablePlayerCount: 4 },
  scheduledAt: '2026-01-16T00:30:00.000Z',
  status: 'scheduled',
  statusLabel: 'Scheduled',
  classification: null,
  preseason: false,
  injuryCounts: { Available: 0, Doubtful: 1, Out: 3, Probable: 0, Questionable: 1 },
};

const slate = {
  slateDate: '2026-01-15',
  freshness: {
    schedule: { status: 'fresh', retrievedAt: '2026-01-15T11:50:00.000Z' },
    pool: {
      status: 'stale-served',
      retrievedAt: '2026-01-15T11:30:00.000Z',
      providers: [
        { name: 'prizepicks', status: 'fresh', retrievedAt: '2026-01-15T11:40:00.000Z' },
        { name: 'underdog', status: 'missing', retrievedAt: null },
      ],
    },
  },
  games: [game],
};

// A Defense Sheet row as the matchup decoder returns it, read on its Season window.
const sheetRow = (sliceKey, measure, percent, sigma, rank) => ({
  key: `${sliceKey}:${measure}`,
  sliceKey,
  markets: ['PTS'],
  season: { percentVsLeagueAverage: percent, sigmaDeviation: sigma, rank },
  last15: null,
});

// LAL's defense gives up four play types and assists by at least 1σ, one of them by 2σ;
// BOS's gives up one, by less than 2σ. Possessions, turnovers and assists by location are never funnels.
const lalSheet = {
  playTypes: [
    sheetRow('Transition', 'PTS', 18.4, 2.3, 29),
    sheetRow('Isolation', 'PTS', 12, 1.6, 27),
    sheetRow('Spotup', 'PTS', 9.6, 1.2, 25),
    sheetRow('Cut', 'PTS', 8, 1.1, 24),
    sheetRow('Handoff', 'PTS', 4, 0.5, 18),
    sheetRow('PRRollMan', 'POSS', 30, 3, 30),
    sheetRow('PRBallHandler', 'TOV', 30, 3, 30),
  ],
  assistLocations: [sheetRow('Corner3Assists', 'Corner3Assists', 30, 3, 30)],
  traditional: [{ ...sheetRow('OPP_AST', null, 7.2, 1.05, 23), key: 'OPP_AST' }],
};
const bosSheet = { shotZones: [sheetRow('Corner 3', 'FG3A', 11, 1.3, 26)] };

const lebron = {
  id: 2544,
  name: 'LeBron James',
  tricode: 'LAL',
  provenance: { prizepicks: ['PTS'], underdog: ['PTS'] },
  lines: { prizepicks: { PTS: 27.5 }, underdog: { PTS: 26.5 } },
  bookLines: {
    PTS: {
      books: [
        { book: 'fanduel', line: 27.5, over: -115, under: -105, stale: false },
        { book: 'draftkings', line: 27.5, over: -110, under: -112, stale: false },
      ],
    },
  },
  linePrices: {},
};
const tatum = {
  id: 1628369,
  name: 'Jayson Tatum',
  tricode: 'BOS',
  provenance: { prizepicks: ['PTS'] },
  lines: { prizepicks: { PTS: 26.5 } },
  linePrices: {},
};
// Ruled out, so his line is no Points line.
const brown = {
  id: 1627759,
  name: 'Jaylen Brown',
  tricode: 'BOS',
  provenance: { prizepicks: ['PTS'] },
  lines: { prizepicks: { PTS: 24.5 } },
  linePrices: {},
};
// Nobody posts him.
const reaves = {
  id: 1630559,
  name: 'Austin Reaves',
  tricode: 'LAL',
  provenance: {},
  lines: {},
  linePrices: {},
};

const matchup = {
  teams: [
    { teamId: LAL, tricode: 'LAL', defenseSheet: lalSheet },
    { teamId: BOS, tricode: 'BOS', defenseSheet: bosSheet },
  ],
  players: [reaves, tatum, brown, lebron],
  response: {
    injuries: {
      teams: [
        { entries: [{ canonical_player_id: brown.id, canonical_status: 'Out' }] },
        { entries: [{ canonical_player_id: tatum.id, canonical_status: 'Questionable' }] },
      ],
    },
  },
};

// A game on the same night, later than LAL @ BOS unless its tip says otherwise.
const otherGame = (gameId, away, home, scheduledAt) => ({
  ...game,
  gameId,
  away: { ...game.away, teamId: away.teamId, tricode: away.tricode, name: away.name },
  home: { ...game.home, teamId: home.teamId, tricode: home.tricode, name: home.name },
  scheduledAt,
  injuryCounts: null,
});
const team = (teamId, tricode, name) => ({ teamId, tricode, name });
const NYK = team(1610612752, 'NYK', 'New York Knicks');
const MIL = team(1610612749, 'MIL', 'Milwaukee Bucks');
const DEN = team(1610612743, 'DEN', 'Denver Nuggets');
const PHX = team(1610612756, 'PHX', 'Phoenix Suns');
const OKC = team(1610612760, 'OKC', 'Oklahoma City Thunder');
const SAS = team(1610612759, 'SAS', 'San Antonio Spurs');
const POR = team(1610612757, 'POR', 'Portland Trail Blazers');
const UTA = team(1610612762, 'UTA', 'Utah Jazz');

// A matchup with no funnel and no line, for games whose content a test does not read.
const quietMatchup = (away, home) => ({
  teams: [
    { teamId: away.teamId, tricode: away.tricode, defenseSheet: {} },
    { teamId: home.teamId, tricode: home.tricode, defenseSheet: {} },
  ],
  players: [],
  response: { injuries: { teams: [] } },
});

/*
 * Defense by position, groups only: [vs expected, rank, allowed a game] for
 * each defense, Position and stat. LAL's biggest is Bigs REB; Wings AST is
 * bigger but greyed (too few a game) and Bigs 3PM has no comparison. BOS's
 * best is just under +5%.
 */
const POSITION_FIGURES = {
  LAL: {
    Guard: { PTS: [0.06, 24, 20], REB: [0.01, 15, 5], AST: [0.02, 16, 6], '3PM': [0.03, 17, 3] },
    Wing: { PTS: [-0.02, 12, 18], REB: [0.04, 20, 6], AST: [0.3, 30, 1], '3PM': [0.01, 14, 3] },
    Big: { PTS: [0.08, 26, 14], REB: [0.153, 30, 12], AST: [0, 15, 2], '3PM': [null, null, 3] },
  },
  BOS: {
    Guard: { PTS: [0.0499, 22, 20], REB: [-0.01, 13, 5], AST: [0.02, 16, 6], '3PM': [0, 15, 3] },
    Wing: { PTS: [-0.02, 12, 18], REB: [0.04, 20, 6], AST: [0.01, 14, 1], '3PM': [0.01, 14, 3] },
    Big: { PTS: [-0.06, 6, 14], REB: [0.02, 17, 12], AST: [0, 15, 3], '3PM': [null, null, 3] },
  },
};
const positionAnswer = () => ({
  season: '2025-26',
  split: 'group',
  status: 'ok',
  reason: null,
  as_of: '2026-01-14',
  provenance: {},
  players: {},
  rows: ['Guard', 'Wing', 'Big', 'All'].flatMap((position) =>
    ['PTS', 'REB', 'AST', '3PM'].map((stat) => ({
      position,
      stat,
      teams: ['LAL', 'BOS'].map((tricode) => {
        const [vsExpected, rank, allowed] = POSITION_FIGURES[tricode][position]?.[stat] ?? [
          0.01, 15, 40,
        ];
        return { tricode, games: 40, allowed_per_game: allowed, vs_expected: vsExpected, rank };
      }),
    })),
  ),
});

const Url = () => {
  const { pathname, search } = useLocation();
  return <output aria-label="Current URL">{pathname + search}</output>;
};

const renderAt = (entry) =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <SlatePage />
      <Url />
    </MemoryRouter>,
  );
const renderSlate = () => renderAt('/matchups?date=2026-01-15');

const railCard = (name) =>
  within(screen.getByRole('navigation', { name: 'Games' })).getByRole('button', { name });
const findRailCard = async (name) =>
  within(await screen.findByRole('navigation', { name: 'Games' })).findByRole('button', { name });
const defense = (tricode) => screen.getByRole('region', { name: `What ${tricode} allows` });
const lines = (tricode) => screen.getByRole('region', { name: `${tricode} lines` });

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date('2026-01-15T12:00:00Z'));
  fetchSlate.mockResolvedValue(slate);
  fetchMatchup.mockResolvedValue(matchup);
  fetchResolvedTargets.mockResolvedValue({ slateDate: '2026-01-15', entries: [] });
  fetchTargetBacktests.mockResolvedValue([]);
  fetchSeasons.mockResolvedValue(legacySeasons);
  // No position read unless a test serves one.
  apiClient.get.mockRejectedValue({ response: { status: 404 } });
});

afterEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
});

/* ------------------------------ the preview ------------------------------ */

test('the first game by tip is chosen and its preview names both teams, tip and injuries', async () => {
  renderSlate();

  expect(await screen.findByRole('heading', { level: 2 })).toHaveTextContent('Lakers@Celtics');
  expect(await findRailCard(/^LAL @ BOS, /)).toHaveAttribute('aria-current', 'true');
  // Doubtful counts with Questionable.
  expect(screen.getByText(/· 3 out · 2 Q$/)).toBeVisible();
  expect(screen.getByRole('link', { name: 'Open game' })).toHaveAttribute(
    'href',
    '/matchups/0022500584',
  );
});

test('each defense lists its funnels at ≥1σ, largest first, four until Show all', async () => {
  renderSlate();

  const lal = within(await screen.findByRole('region', { name: 'What LAL allows' }));
  expect(lal.getByText('5 at ≥1σ')).toBeVisible();
  // Possessions, turnovers, assists by location and rows under 1σ never count.
  expect(lal.getAllByRole('link').map((link) => link.getAttribute('aria-label'))).toEqual([
    'LAL allows Transition pts 18% above league, rank 29 of 30',
    'LAL allows Isolation pts 12% above league, rank 27 of 30',
    'LAL allows Spot up pts 10% above league, rank 25 of 30',
    'LAL allows Cut pts 8% above league, rank 24 of 30',
  ]);
  expect(lal.getAllByRole('link')[0]).toHaveTextContent('Transition pts+18%29');
  expect(lal.getByRole('img', { name: 'Rank 29 of 30: allows the 2nd most' })).toBeVisible();

  fireEvent.click(lal.getByRole('button', { name: 'Show all 5' }));
  expect(lal.getAllByRole('link')).toHaveLength(5);
  expect(lal.getByRole('link', { name: /allows Assists 7% above league/ })).toBeVisible();
  fireEvent.click(lal.getByRole('button', { name: 'Show fewer' }));
  expect(lal.getAllByRole('link')).toHaveLength(4);

  const bos = within(defense('BOS'));
  expect(bos.getByText('1 at ≥1σ')).toBeVisible();
  expect(bos.getByRole('link')).toHaveAccessibleName(
    'BOS allows Corner 3s att 11% above league, rank 26 of 30',
  );
  expect(bos.queryByRole('button', { name: /Show all/ })).not.toBeInTheDocument();
});

describe('what a defense allows less of', () => {
  const withBelow = (...below) => ({
    ...matchup,
    teams: [
      {
        ...matchup.teams[0],
        defenseSheet: { ...lalSheet, playTypes: [...lalSheet.playTypes, ...below] },
      },
      { ...matchup.teams[1], defenseSheet: { playTypes: below } },
    ],
  });
  const names = (tricode) =>
    within(defense(tricode))
      .getAllByRole('link')
      .map((link) => link.getAttribute('aria-label'));

  test('follows what it allows more of, furthest below league first, four until Show all', async () => {
    fetchMatchup.mockResolvedValue(
      withBelow(
        sheetRow('Misc', 'PTS', -9, -1, 6),
        sheetRow('Postup', 'PTS', -31.2, -2.1, 1),
        sheetRow('OffScreen', 'PTS', -14.5, -1.2, 4),
        sheetRow('OffRebound', 'PTS', -12, -1.9, 5),
        sheetRow('PRRollMan', 'PTS', -22, -1.7, 2),
        sheetRow('PRBallHandler', 'PTS', -40, -0.9, 7),
      ),
    );
    renderSlate();

    const lal = within(await screen.findByRole('region', { name: 'What LAL allows' }));
    expect(lal.getByText('10 at ≥1σ')).toBeVisible();
    const shown = names('LAL');
    expect(shown).toHaveLength(8);
    expect(shown.slice(0, 4).every((name) => name.includes('above league'))).toBe(true);
    expect(shown.slice(4).map((name) => /\d+% below league, rank \d+/.exec(name)?.[0])).toEqual([
      '31% below league, rank 1',
      '22% below league, rank 2',
      '15% below league, rank 4',
      '12% below league, rank 5',
    ]);
    expect(lal.getAllByRole('link')[4]).toHaveTextContent('−31%1');
    expect(lal.getAllByRole('link')[6]).toHaveTextContent('−15%4');
    expect(lal.getAllByRole('link')[4]).toHaveAttribute(
      'href',
      `/matchups/0022500584?team=${LAL}&deviation=1`,
    );

    fireEvent.click(lal.getByRole('button', { name: 'Show all 10' }));
    expect(names('LAL')).toHaveLength(10);
    expect(names('LAL')[9]).toMatch(/9% below league, rank 6 of 30$/);
    fireEvent.click(lal.getByRole('button', { name: 'Show fewer' }));
    expect(names('LAL')).toHaveLength(8);
  });

  test('stands alone where nothing is above league, and ≥2σ narrows it too', async () => {
    fetchMatchup.mockResolvedValue(
      withBelow(
        sheetRow('Postup', 'PTS', -31.2, -2.1, 1),
        sheetRow('OffScreen', 'PTS', -14, -1.3, 4),
      ),
    );
    renderSlate();

    const bos = within(await screen.findByRole('region', { name: 'What BOS allows' }));
    expect(names('BOS')).toHaveLength(2);
    expect(bos.queryByText(/^Nothing/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '≥2σ' }));
    expect(names('BOS')).toEqual([expect.stringMatching(/31% below league, rank 1 of 30$/)]);
  });
});

test('the σ toggle narrows both defenses to ≥2σ and offers ≥1σ back where nothing qualifies', async () => {
  renderSlate();
  await screen.findByRole('region', { name: 'What LAL allows' });
  const toggle = within(screen.getByRole('group', { name: 'Deviation' }));
  expect(toggle.getByRole('button', { name: '≥1σ' })).toHaveAttribute('aria-pressed', 'true');

  fireEvent.click(toggle.getByRole('button', { name: '≥2σ' }));

  expect(toggle.getByRole('button', { name: '≥2σ' })).toHaveAttribute('aria-pressed', 'true');
  expect(within(defense('LAL')).getByText('1 at ≥2σ')).toBeVisible();
  expect(within(defense('LAL')).getAllByRole('link')).toHaveLength(1);
  expect(within(defense('LAL')).getByRole('link')).toHaveAttribute(
    'href',
    `/matchups/0022500584?team=${LAL}&deviation=2`,
  );
  expect(within(defense('BOS')).getByText('Nothing 2σ from league.')).toBeVisible();

  fireEvent.click(within(defense('BOS')).getByRole('button', { name: 'Show ≥1σ' }));
  expect(toggle.getByRole('button', { name: '≥1σ' })).toHaveAttribute('aria-pressed', 'true');
  expect(within(defense('BOS')).getAllByRole('link')).toHaveLength(1);
});

test('funnel rows open that defense on the game page at the chosen σ', async () => {
  renderSlate();

  const lal = within(await screen.findByRole('region', { name: 'What LAL allows' }));
  expect(lal.getAllByRole('link')[0]).toHaveAttribute(
    'href',
    `/matchups/0022500584?team=${LAL}&deviation=1`,
  );
  expect(within(defense('BOS')).getByRole('link')).toHaveAttribute(
    'href',
    `/matchups/0022500584?team=${BOS}&deviation=1`,
  );
});

test('Points lines list each team’s posted players, highest first, with one source’s prices', async () => {
  renderSlate();

  const lal = within(await screen.findByRole('region', { name: 'LAL lines' }));
  // The game page's quote: the line most DFS apps post, priced by the first
  // sportsbook quoting both sides on it.
  const lebronLine = lal.getByRole('link', { name: /^LeBron James/ });
  expect(lebronLine).toHaveTextContent('LeBron James27.5O −115U −105');
  expect(lebronLine).toHaveAttribute('title', 'FanDuel line and prices');
  expect(lebronLine).toHaveAttribute('href', '/matchups/0022500584?player=2544');
  // Nobody posts Reaves.
  expect(lal.getAllByRole('link')).toHaveLength(1);

  const bos = within(lines('BOS'));
  // Brown is ruled out; Tatum is only Questionable and keeps his line.
  expect(bos.getAllByRole('link')).toHaveLength(1);
  const tatumLine = bos.getByRole('link', { name: /^Jayson Tatum/ });
  expect(tatumLine).toHaveTextContent('Jayson Tatum26.5no prices');
  expect(tatumLine).toHaveAttribute('href', `/matchups/0022500584?player=${tatum.id}`);
  expect(screen.queryByText('Jaylen Brown')).not.toBeInTheDocument();
});

test('Points lines put the higher line first within a team', async () => {
  // Listed before LeBron and with a lower line, so only the sort puts him second.
  const davis = {
    id: 203076,
    name: 'Anthony Davis',
    tricode: 'LAL',
    provenance: { prizepicks: ['PTS'] },
    lines: { prizepicks: { PTS: 18.5 } },
    linePrices: {},
  };
  fetchMatchup.mockResolvedValue({ ...matchup, players: [davis, ...matchup.players] });
  renderSlate();

  const lal = within(await screen.findByRole('region', { name: 'LAL lines' }));
  expect(lal.getAllByRole('link').map((link) => link.textContent)).toEqual([
    'LeBron James27.5O −115U −105',
    'Anthony Davis18.5no prices',
  ]);
});

test('a Points line is the one the game page shows, even when sportsbooks post another', async () => {
  // Two apps post 24.5 and three sportsbooks 25.5: the page leads with the apps.
  const avdija = {
    id: 1630166,
    name: 'Deni Avdija',
    tricode: 'LAL',
    provenance: { underdog: ['PTS'], kalshi: ['PTS'] },
    lines: { underdog: { PTS: 24.5 }, kalshi: { PTS: 24.5 } },
    linePrices: { kalshi: { PTS: { over: -117, under: -104 } } },
    bookLines: {
      PTS: {
        books: [
          { book: 'fanduel', line: 25.5, over: -112, under: -112, stale: false },
          { book: 'draftkings', line: 25.5, over: -110, under: -110, stale: false },
          { book: 'betmgm', line: 25.5, over: -115, under: -105, stale: false },
        ],
      },
    },
  };
  fetchMatchup.mockResolvedValue({ ...matchup, players: [avdija] });
  renderSlate();

  const lal = within(await screen.findByRole('region', { name: 'LAL lines' }));
  const line = lal.getByRole('link', { name: /^Deni Avdija/ });
  expect(line).toHaveTextContent('Deni Avdija24.5O −117U −104');
  expect(line).toHaveAttribute('title', 'Kalshi line and prices');
});

test('a game with no posted Points line says so', async () => {
  fetchMatchup.mockResolvedValue({ ...matchup, players: [reaves] });
  renderSlate();

  expect(await screen.findByText('No posted Points lines yet.')).toBeVisible();
  expect(screen.queryByRole('region', { name: 'LAL lines' })).not.toBeInTheDocument();
});

test('a refused matchup says the Defense Sheets are unavailable and keeps the rail', async () => {
  fetchMatchup.mockRejectedValue(new Error('503'));
  renderSlate();

  expect(await screen.findByText('Defense Sheets unavailable.')).toBeVisible();
  expect(railCard(/^LAL @ BOS, /)).toBeVisible();
  expect(screen.getByRole('link', { name: 'Open game' })).toBeVisible();
});

test('links carry a linked Evidence season', async () => {
  fetchSeasons.mockResolvedValue(unpublishedSeasons);
  renderAt('/matchups?date=2026-01-15&season=2026-27');

  const lal = within(await screen.findByRole('region', { name: 'What LAL allows' }));
  expect(lal.getAllByRole('link')[0]).toHaveAttribute(
    'href',
    `/matchups/0022500584?team=${LAL}&deviation=1&season=2026-27`,
  );
  expect(within(lines('LAL')).getByRole('link')).toHaveAttribute(
    'href',
    '/matchups/0022500584?player=2544&season=2026-27',
  );
  expect(screen.getByRole('link', { name: 'Open game' })).toHaveAttribute(
    'href',
    '/matchups/0022500584?season=2026-27',
  );
  expect(fetchMatchup).toHaveBeenCalledWith('0022500584', {
    signal: expect.any(AbortSignal),
    season: '2026-27',
  });
});

/* -------------------------------- the rail -------------------------------- */

test('the rail groups games by tip and a card chooses its game', async () => {
  const late = otherGame('0022500585', NYK, MIL, '2026-01-16T03:00:00.000Z');
  const early = otherGame('0022500586', DEN, PHX, '2026-01-16T00:30:00.000Z');
  fetchSlate.mockResolvedValue({ ...slate, games: [late, game, early] });
  fetchMatchup.mockImplementation(async (gameId) =>
    gameId === late.gameId ? quietMatchup(NYK, MIL) : matchup,
  );
  renderSlate();

  const rail = within(await screen.findByRole('navigation', { name: 'Games' }));
  await screen.findByRole('region', { name: 'What LAL allows' });
  expect(rail.getAllByRole('button').map((card) => card.getAttribute('aria-label'))).toEqual([
    expect.stringMatching(/^LAL @ BOS, /),
    expect.stringMatching(/^DEN @ PHX, /),
    expect.stringMatching(/^NYK @ MIL, /),
  ]);
  // One tip heading over the two 7:30 games, beside each card's own tip.
  expect(rail.getAllByText(formatTip(game.scheduledAt))).toHaveLength(3);
  expect(rail.getAllByText(formatTip(late.scheduledAt))).toHaveLength(2);

  fireEvent.click(railCard(/^NYK @ MIL, /));

  expect(railCard(/^NYK @ MIL, /)).toHaveAttribute('aria-current', 'true');
  expect(railCard(/^LAL @ BOS, /)).not.toHaveAttribute('aria-current');
  expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Knicks@Bucks');
  expect(screen.getByRole('link', { name: 'Open game' })).toHaveAttribute(
    'href',
    '/matchups/0022500585',
  );
  // Neither defense of that game gives up anything by 1σ.
  expect(await screen.findAllByText('Nothing 1σ from league.')).toHaveLength(2);
});

/* ----------------------------- loading order ----------------------------- */

test('the chosen game loads first and alone, the rest two at a time, and a pick jumps the queue', async () => {
  const games = [
    game,
    otherGame('0022500601', NYK, MIL, '2026-01-16T01:00:00.000Z'),
    otherGame('0022500602', DEN, PHX, '2026-01-16T01:30:00.000Z'),
    otherGame('0022500603', OKC, SAS, '2026-01-16T02:00:00.000Z'),
    otherGame('0022500604', POR, UTA, '2026-01-16T02:30:00.000Z'),
  ];
  const sides = { [game.gameId]: null, '0022500601': [NYK, MIL], '0022500602': [DEN, PHX] };
  Object.assign(sides, { '0022500603': [OKC, SAS], '0022500604': [POR, UTA] });
  const pending = new Map();
  fetchMatchup.mockImplementation(
    (gameId, { signal }) => new Promise((resolve) => pending.set(gameId, { resolve, signal })),
  );
  const settle = async (gameId) => {
    const value = sides[gameId] ? quietMatchup(...sides[gameId]) : matchup;
    await act(async () => pending.get(gameId).resolve(value));
  };
  const started = () => fetchMatchup.mock.calls.map(([gameId]) => gameId);
  fetchSlate.mockResolvedValue({ ...slate, games: [...games].reverse() });
  renderSlate();

  await findRailCard(/^LAL @ BOS, /);
  // The rail stands while its chosen game loads alone.
  expect(screen.getByText('Reading the Defense Sheets…')).toBeVisible();
  expect(started()).toEqual(['0022500584']);

  await settle('0022500584');
  expect(screen.getByRole('region', { name: 'What LAL allows' })).toBeVisible();
  expect(started()).toEqual(['0022500584', '0022500601', '0022500602']);

  // POR @ UTA is chosen while two others load: it waits for a free slot, then goes next.
  fireEvent.click(railCard(/^POR @ UTA, /));
  expect(screen.getByText('Reading the Defense Sheets…')).toBeVisible();
  await settle('0022500601');
  expect(started()).toEqual(['0022500584', '0022500601', '0022500602', '0022500604']);
  // While the chosen game loads, nothing else starts.
  await settle('0022500602');
  expect(started()).toHaveLength(4);
  await settle('0022500604');
  expect(screen.queryByText('Reading the Defense Sheets…')).not.toBeInTheDocument();
  expect(started()).toEqual(['0022500584', '0022500601', '0022500602', '0022500604', '0022500603']);

  // A loaded game shows at once, without reading it again.
  fireEvent.click(railCard(/^LAL @ BOS, /));
  expect(screen.getByRole('region', { name: 'What LAL allows' })).toBeVisible();
  expect(started()).toHaveLength(5);
});

test('another date aborts the matchup reads still loading', async () => {
  const later = otherGame('0022500601', NYK, MIL, '2026-01-16T01:00:00.000Z');
  fetchSlate.mockResolvedValue({ ...slate, games: [game, later] });
  const signals = new Map();
  fetchMatchup.mockImplementation((gameId, { signal }) => {
    signals.set(gameId, signal);
    return new Promise(() => {});
  });
  renderSlate();
  await findRailCard(/^LAL @ BOS, /);
  expect(signals.get('0022500584').aborted).toBe(false);

  fireEvent.click(screen.getByRole('button', { name: 'Next date' }));

  await waitFor(() => expect(signals.get('0022500584').aborted).toBe(true));
});

/* ------------------------------ Target fits ------------------------------ */

/*
 * A resolved entry is what the resolve read returns for one Target on one date:
 * the game its opponent plays, the opponent's readings on each Qualifier's
 * slice, and the opposing players who meet every Qualifier.
 */
const corner3 = {
  base: 'shot_zones',
  sliceKey: 'Corner 3',
  comparator: 'at_or_above',
  threshold: 0.4,
};

const resolvedEntry = (overrides = {}) => ({
  target: {
    id: 7,
    opponent: 'BOS',
    title: 'BOS vs Corner 3 ≥ 40%',
    note: '',
    createdAt: '2026-01-10T00:10:00Z',
    qualifiers: [corner3],
  },
  game: {
    gameId: '0022500584',
    scheduledAt: '2026-01-16T00:30:00.000Z',
    status: { state: 'scheduled', label: 'Scheduled' },
    away: { tricode: 'LAL' },
    home: { tricode: 'BOS' },
    opponent: { tricode: 'BOS' },
    opposingTeam: { tricode: 'LAL' },
  },
  availability: { status: 'available', source: 'player_pool', unavailableReason: null },
  context: [{ label: 'Corner 3', metrics: [] }],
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
  ...overrides,
});

const openFits = async (name = /Target.*fit/) =>
  fireEvent.click(await screen.findByRole('button', { name }));

test('Target fits fold to one line that opens the fit cards', async () => {
  fetchResolvedTargets.mockResolvedValue({ slateDate: '2026-01-15', entries: [resolvedEntry()] });
  renderSlate();

  const fold = await screen.findByRole('button', { name: '1 Target · 1 player fits' });
  expect(fold).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByRole('article')).not.toBeInTheDocument();
  // The rail marks a game with fits.
  expect(railCard(/^LAL @ BOS, /)).toHaveAttribute('data-targets', 'true');

  fireEvent.click(fold);
  expect(fold).toHaveAttribute('aria-expanded', 'true');
  const card = within(screen.getByRole('article'));
  expect(card.getByText('BOS')).toBeVisible();
  expect(card.getByText('≥ 40%')).toBeVisible();
  expect(card.getByText('LeBron James')).toBeVisible();
  expect(card.getByText('25.4')).toBeVisible();
  expect(card.queryByText('from game logs')).not.toBeInTheDocument();
  // The header counts the day's Targets and leads to them all.
  expect(screen.getByRole('link', { name: '1 Target' })).toHaveAttribute('href', '/targets');
  await waitFor(() =>
    expect(fetchResolvedTargets).toHaveBeenCalledWith(
      expect.objectContaining({ date: '2026-01-15' }),
    ),
  );
});

test('a thin diet is flagged in the fit list rather than dropped from it', async () => {
  fetchResolvedTargets.mockResolvedValue({
    slateDate: '2026-01-15',
    entries: [
      resolvedEntry({
        players: [
          {
            canonicalId: 1630559,
            name: 'Austin Reaves',
            tricode: 'LAL',
            seasonScoring: 20.1,
            thin: true,
            shares: [{ share: 0.41, leagueAverageShare: null }],
          },
        ],
      }),
    ],
  });
  renderSlate();
  await openFits();

  expect(screen.getByText('Austin Reaves')).toBeVisible();
  expect(screen.getByText('thin')).toBeVisible();
});

// Season average 20; the games run 18 and 24 against it: +5% and one of two over.
const leanFor = (season) => [
  {
    targetId: 7,
    status: 'ready',
    backtest: {
      season,
      statColumns: ['PTS'],
      players: [
        {
          canonicalId: 1,
          seasonAverages: { PTS: 20 },
          games: [
            { gameDate: '2026-01-01', stats: { PTS: 18 } },
            { gameDate: '2026-01-03', stats: { PTS: 24 } },
          ],
        },
      ],
    },
  },
];

test('the fit card leans on the Target Backtest the Slate reads in one batch', async () => {
  fetchResolvedTargets.mockResolvedValue({ slateDate: '2026-01-15', entries: [resolvedEntry()] });
  fetchTargetBacktests.mockResolvedValue(leanFor('2025-26'));
  renderSlate();
  await openFits();

  expect(await screen.findByText('boost PTS')).toBeVisible();
  expect(
    screen.getByText('2025-26 backtest: PTS +5% vs own average, 50% of games over it.'),
  ).toBeVisible();
  expect(fetchTargetBacktests).toHaveBeenCalledTimes(1);
});

test('a Slate with no live Target reads no Backtests and shows no fold', async () => {
  renderSlate();
  await screen.findByRole('region', { name: 'What LAL allows' });
  expect(fetchTargetBacktests).not.toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: /Target/ })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: '0 Targets' })).toBeVisible();
});

test('a game whose Targets nobody fits shows no fold', async () => {
  fetchResolvedTargets.mockResolvedValue({
    slateDate: '2026-01-15',
    entries: [
      resolvedEntry({ players: [] }),
      resolvedEntry({
        target: { ...resolvedEntry().target, id: 8, title: 'BOS vs Corner 3 ≥ 50%' },
        availability: {
          status: 'unavailable',
          source: 'player_pool',
          unavailableReason: 'player_pool_unavailable',
        },
        players: [],
      }),
    ],
  });
  renderSlate();

  expect(await screen.findByRole('link', { name: '2 Targets' })).toBeVisible();
  await screen.findByRole('region', { name: 'What LAL allows' });
  expect(screen.queryByRole('button', { name: /Targets? ·/ })).not.toBeInTheDocument();
  expect(railCard(/^LAL @ BOS, /)).not.toHaveAttribute('data-targets');
});

test('beside a fit, an unavailable pool reads differently from nobody fitting', async () => {
  fetchResolvedTargets.mockResolvedValue({
    slateDate: '2026-01-15',
    entries: [
      resolvedEntry(),
      resolvedEntry({
        target: { ...resolvedEntry().target, id: 8, title: 'BOS vs Corner 3 ≥ 50%' },
        availability: {
          status: 'unavailable',
          source: 'player_pool',
          unavailableReason: 'window_not_ready',
        },
        players: [],
      }),
    ],
  });
  renderSlate();
  await openFits('2 Targets · 1 player fits');

  expect(
    screen.getByText(
      'LAL pool unavailable: Last 15 has not opened yet; it opens once every team has played 15 games. Nobody can be listed, which is not the same as nobody fitting.',
    ),
  ).toBeVisible();
  expect(screen.queryByText(/window_not_ready/)).not.toBeInTheDocument();
});

test('an idle Target adds nothing to the board and counts as nothing active', async () => {
  fetchResolvedTargets.mockResolvedValue({
    slateDate: '2026-01-15',
    entries: [
      {
        ...resolvedEntry(),
        target: { ...resolvedEntry().target, id: 9, opponent: 'OKC' },
        game: null,
        availability: { status: 'unavailable', source: null, unavailableReason: 'opponent_idle' },
        context: [],
        players: [],
      },
    ],
  });
  renderSlate();

  expect(await screen.findByRole('link', { name: '0 Targets' })).toBeVisible();
  expect(screen.queryByText('OKC')).not.toBeInTheDocument();
});

// The Targets read is not the slate's: a refusal says so and leaves the board.
test('a refused Targets read leaves the board standing and does not claim zero', async () => {
  fetchResolvedTargets.mockRejectedValue({
    response: { status: 503, data: { error: { message: 'Targets are unavailable.' } } },
  });
  renderSlate();

  expect(await screen.findByRole('link', { name: 'Targets unavailable' })).toBeVisible();
  expect(railCard(/^LAL @ BOS, /)).toBeVisible();
  expect(screen.queryByRole('link', { name: /^\d+ Targets?$/ })).not.toBeInTheDocument();
});

/* ------------------------------ date and day ------------------------------ */

test('opens on today in New York by default and can return to it', async () => {
  // 02:00 UTC on Sep 12 is still Sep 11 in New York.
  jest.setSystemTime(new Date('2026-09-12T02:00:00Z'));
  fetchSlate.mockImplementation(async (date) => ({ ...slate, slateDate: date ?? '2026-09-11' }));
  renderAt('/matchups');

  expect(screen.getByLabelText('Slate date')).toHaveValue('2026-09-11');
  await screen.findByRole('heading', { name: 'Fri, Sep 11' });
  await findRailCard(/^LAL @ BOS/);
  // No date is named, so the backend decides the day; today having games, the
  // URL stays as it was and Today is not offered.
  expect(fetchSlate).toHaveBeenCalledWith(undefined, {
    signal: expect.any(AbortSignal),
    fallback: 'next_game_day',
  });
  expect(screen.getByLabelText('Current URL')).toHaveTextContent('/matchups');
  expect(screen.getByLabelText('Current URL')).not.toHaveTextContent('date=');
  expect(screen.queryByRole('button', { name: 'Today' })).not.toBeInTheDocument();

  fireEvent.change(screen.getByLabelText('Slate date'), { target: { value: '2026-03-11' } });
  await screen.findByRole('heading', { name: 'Wed, Mar 11' });
  fireEvent.click(screen.getByRole('button', { name: 'Today' }));
  await screen.findByRole('heading', { name: 'Fri, Sep 11' });
  expect(fetchSlate).toHaveBeenLastCalledWith('2026-09-11', expect.any(Object));
});

test.each([
  ['next_game_day', '2026-10-20', 'Tue, Oct 20'],
  ['previous_game_day', '2026-04-12', 'Sun, Apr 12'],
])(
  'with no date it follows a %s fallback and puts the date in the URL',
  async (fallback, day, heading) => {
    fetchSlate.mockImplementation(async (date) => ({
      ...slate,
      slateDate: day,
      fallback: date === undefined ? fallback : null,
    }));
    fetchResolvedTargets.mockResolvedValue({ slateDate: day, entries: [] });
    renderAt('/matchups');

    await screen.findByRole('heading', { name: heading });
    expect(screen.getByLabelText('Current URL')).toHaveTextContent(`/matchups?date=${day}`);
    expect(screen.getByLabelText('Slate date')).toHaveValue(day);
    expect(screen.queryByText('No games on this slate.')).not.toBeInTheDocument();
    // One Slate read, and Targets read for the resolved day only.
    await waitFor(() => expect(fetchResolvedTargets).toHaveBeenCalledTimes(1));
    expect(fetchSlate).toHaveBeenCalledTimes(1);
    expect(fetchResolvedTargets).toHaveBeenCalledWith({
      date: day,
      signal: expect.any(AbortSignal),
    });
  },
);

test('an undated page left open past midnight in New York reads the new day', async () => {
  // 03:30 UTC on Sep 12 is 23:30 on Sep 11 in New York.
  jest.setSystemTime(new Date('2026-09-12T03:30:00Z'));
  fetchSlate.mockImplementation(async () => ({
    ...slate,
    slateDate: getTodaySlateDate(),
    fallback: null,
  }));
  renderAt('/matchups');
  await screen.findByRole('heading', { name: 'Fri, Sep 11' });
  await findRailCard(/^LAL @ BOS/);
  expect(fetchSlate).toHaveBeenCalledTimes(1);

  // The minute clock ticks across 00:00 in New York.
  await act(async () => {
    jest.advanceTimersByTime(60 * 60 * 1000);
  });

  await screen.findByRole('heading', { name: 'Sat, Sep 12' });
  expect(fetchSlate).toHaveBeenCalledTimes(2);
  expect(screen.getByLabelText('Current URL')).not.toHaveTextContent('date=');
});

test('an explicit date is read as named, with no fallback', async () => {
  renderSlate();

  await findRailCard(/^LAL @ BOS/);
  expect(screen.getByRole('heading', { name: 'Thu, Jan 15' })).toBeVisible();
  expect(fetchSlate).toHaveBeenCalledTimes(1);
  expect(fetchSlate).toHaveBeenCalledWith('2026-01-15', { signal: expect.any(AbortSignal) });
  expect(screen.getByLabelText('Current URL')).toHaveTextContent('/matchups?date=2026-01-15');
});

test('the arrows step one day either way', async () => {
  fetchSlate.mockImplementation(async (date) => ({ ...slate, slateDate: date }));
  renderSlate();
  await screen.findByRole('heading', { name: 'Thu, Jan 15' });

  fireEvent.click(screen.getByRole('button', { name: 'Next date' }));
  await screen.findByRole('heading', { name: 'Fri, Jan 16' });
  expect(screen.getByLabelText('Current URL')).toHaveTextContent('/matchups?date=2026-01-16');
  fireEvent.click(screen.getByRole('button', { name: 'Previous date' }));
  await screen.findByRole('heading', { name: 'Thu, Jan 15' });
  expect(fetchSlate).toHaveBeenLastCalledWith('2026-01-15', expect.any(Object));
});

test('an empty slate offers its previous and next game days and jumps to them', async () => {
  fetchSlate.mockImplementation(async (date) =>
    date === '2026-07-15'
      ? {
          ...slate,
          slateDate: date,
          games: [],
          previousGameDate: '2026-06-14',
          nextGameDate: '2026-10-21',
        }
      : { ...slate, slateDate: date },
  );
  renderAt('/matchups?date=2026-07-15');

  expect(await screen.findByText('No games on this slate.')).toBeVisible();
  expect(
    screen.getByRole('button', { name: 'Next game day Wednesday, October 21, 2026' }),
  ).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Previous game day Sunday, June 14, 2026' }));
  await screen.findByRole('heading', { name: 'Sun, Jun 14' });
  expect(fetchSlate).toHaveBeenLastCalledWith('2026-06-14', expect.any(Object));
  expect(screen.queryByRole('button', { name: /game day/ })).toBeNull();
});

test('an empty slate with no neighbours offers no jump', async () => {
  fetchSlate.mockResolvedValue({ ...slate, games: [] });
  renderAt('/matchups?date=2026-07-15');
  await screen.findByText('No games on this slate.');
  expect(screen.queryByRole('button', { name: /game day/ })).toBeNull();
  expect(fetchMatchup).not.toHaveBeenCalled();
});

test('clearing the date requests today without entering an invalid state', async () => {
  renderAt('/matchups?date=2026-01-14');
  await screen.findByRole('heading', { name: 'Thu, Jan 15' });
  fetchSlate.mockClear();

  fireEvent.change(screen.getByLabelText('Slate date'), { target: { value: '' } });

  await waitFor(() => expect(fetchSlate).toHaveBeenCalledWith('2026-01-15', expect.any(Object)));
  expect(screen.queryByRole('heading', { name: 'Invalid date' })).not.toBeInTheDocument();
  expect(screen.getByLabelText('Slate date')).toHaveValue('2026-01-15');
});

test('an impossible date is forwarded, named, and recovered with Today', async () => {
  fetchSlate.mockRejectedValueOnce({
    response: { data: { error: { code: 'invalid_input', message: 'Enter a valid date.' } } },
  });
  renderAt('/matchups?date=2026-02-30');

  expect(await screen.findByRole('alert')).toHaveTextContent('Enter a valid date.');
  expect(screen.getByRole('heading', { name: 'Invalid date' })).toBeVisible();
  expect(screen.getByText('Requested date “2026-02-30” is invalid.')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Previous date' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Next date' })).toBeDisabled();
  expect(screen.getByLabelText('Slate date')).toHaveValue('');
  expect(fetchSlate).toHaveBeenCalledWith('2026-02-30', expect.any(Object));
  fetchSlate.mockClear();
  fetchSlate.mockResolvedValue(slate);

  fireEvent.click(screen.getByRole('button', { name: 'Today' }));

  await waitFor(() => expect(fetchSlate).toHaveBeenCalledWith('2026-01-15', expect.any(Object)));
  expect(screen.queryByRole('heading', { name: 'Invalid date' })).not.toBeInTheDocument();
});

test('notes under the board which inputs trail and until when, and says nothing when none do', async () => {
  fetchSlate.mockResolvedValueOnce({
    ...slate,
    trailing: [
      { family: 'team_defense', servingSeason: '2025-26', rule: 'every team has played 10 games' },
      { family: 'player_diets', servingSeason: '2025-26', rule: 'every team has played 10 games' },
    ],
  });
  const { unmount } = renderSlate();
  expect(await screen.findByRole('note')).toHaveTextContent(
    'Scores use 2025-26 team defense and Diets until every team has played 10 games.',
  );
  unmount();

  renderSlate();
  await findRailCard(/^LAL @ BOS/);
  expect(screen.queryByRole('note')).not.toBeInTheDocument();
});

/* ------------------------------- game badges ------------------------------- */

test.each([
  ['postponed', null, 'Postponed'],
  ['final', null, 'Final'],
  ['final', 'Final/OT', 'Final/OT'],
  ['scheduled', 'Delayed', 'Delayed'],
])('a %s game with catalog label %s shows %s on its card', async (status, statusLabel, label) => {
  fetchSlate.mockResolvedValue({ ...slate, games: [{ ...game, status, statusLabel }] });
  renderSlate();
  expect(within(await findRailCard(/^LAL @ BOS/)).getByText(label)).toBeVisible();
});

test('an ordinary scheduled game carries no badge', async () => {
  renderSlate();
  const card = await findRailCard(/^LAL @ BOS/);
  expect(within(card).queryByText('Scheduled')).not.toBeInTheDocument();
  expect(within(card).queryByText('Preseason')).not.toBeInTheDocument();
});

test('separates a postponement from a descriptive classification', async () => {
  fetchSlate.mockResolvedValue({
    ...slate,
    games: [{ ...game, status: 'postponed', statusLabel: null, classification: 'NBA Cup' }],
  });
  renderSlate();
  expect(await screen.findByText('Postponed')).toHaveClass('is-blocked');
  expect(screen.getByText('NBA Cup')).toHaveClass('is-event');
});

test('shows preseason and unusual classification badges', async () => {
  fetchSlate.mockResolvedValue({
    ...slate,
    games: [{ ...game, classification: 'International Series', preseason: true }],
  });
  renderSlate();
  expect(await screen.findByText('International Series')).toBeVisible();
  expect(screen.getByText('Preseason')).toBeVisible();
});

/* -------------------------------- freshness -------------------------------- */

const openFreshness = async () =>
  fireEvent.click(await screen.findByRole('button', { name: /^Data freshness:/ }));

test('the freshness dot names the pool and any surface that warns, and opens every age', async () => {
  renderSlate();

  const dot = await screen.findByRole('button', {
    name: 'Data freshness: Player pool stale-served · underdog pool missing',
  });
  expect(dot).toHaveClass('is-warning');
  expect(dot).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByRole('group', { name: 'Data freshness' })).not.toBeInTheDocument();

  fireEvent.click(dot);
  const group = within(screen.getByRole('group', { name: 'Data freshness' }));
  expect(group.getByText('Schedule is fresh — as of 10m ago')).toBeVisible();
  expect(group.getByText('Player pool is stale-served — as of 30m ago')).toBeVisible();
  // Polled hourly, a prizepicks entry the backend serves as fresh is not stale at 20 minutes.
  expect(group.getByText('prizepicks pool is fresh — as of 20m ago')).not.toHaveClass(
    'freshness-warning',
  );
  expect(group.getByText('underdog pool is missing')).toBeVisible();
  expect(group.getByText(/targetable counts use the latest available snapshot/i)).toBeVisible();
});

test('a fresh slate reads all fresh, and its ages move each minute', async () => {
  fetchSlate.mockResolvedValue({
    ...slate,
    freshness: {
      ...slate.freshness,
      pool: { status: 'fresh', retrievedAt: '2026-01-15T11:46:00.000Z', providers: [] },
    },
  });
  const { unmount } = renderSlate();

  const dot = await screen.findByRole('button', { name: 'Data freshness: All data fresh' });
  expect(dot).not.toHaveClass('is-warning');
  await openFreshness();
  expect(screen.getByText('Player pool is fresh — as of 14m ago')).not.toHaveClass(
    'freshness-warning',
  );
  // 12:02: the pool crosses its 15m bar without a refetch.
  act(() => jest.advanceTimersByTime(120000));
  expect(screen.getByText(/player pool is stale.*older than 15m freshness bar/i)).toHaveClass(
    'freshness-warning',
  );
  expect(screen.getByText(/player pool snapshot is stale/i)).toBeVisible();
  expect(fetchSlate).toHaveBeenCalledTimes(1);

  unmount();
  expect(jest.getTimerCount()).toBe(0);
});

test('a closing slate reads closing, a neutral note rather than a warning', async () => {
  jest.setSystemTime(new Date('2026-10-21T02:20:00Z'));
  const { decodeSlate } = jest.requireActual('./slateApi');
  fetchSlate.mockResolvedValue(decodeSlate(closingPoolSlatePayload));
  fetchMatchup.mockImplementation(async () => new Promise(() => {}));
  renderAt('/matchups?date=2026-10-20');

  await openFreshness();
  expect(screen.getByText('Lines closed at tip; showing closing lines.')).toBeVisible();
  expect(screen.getByText(/^Player pool is closing/)).not.toHaveClass('freshness-warning');
  // The decoder carries each game's injury counts to its preview.
  expect(screen.getByText(/· 5 out$/)).toBeVisible();
});

test('a past slate says the current pool is not shown for it', async () => {
  fetchSlate.mockResolvedValue({
    ...slate,
    slateDate: '2026-01-10',
    freshness: {
      ...slate.freshness,
      pool: { ...slate.freshness.pool, status: 'fresh', retrievedAt: '2026-01-15T11:50:00.000Z' },
    },
    games: [{ ...game, status: 'final', statusLabel: 'Final' }],
  });
  renderAt('/matchups?date=2026-01-10');

  await openFreshness();
  expect(screen.getByText(/current player pool is not displayed/i)).toBeVisible();
});

/* ----------------------------- Evidence season ----------------------------- */

/*
 * The Evidence season (crf04/statsplus#330) on the Slate: read from ?season=,
 * named on the Slate read only when it is not the default, and carried to each
 * Matchup and to the next day. It sits behind a chip in the header.
 */
describe('Evidence season', () => {
  const seasonSelect = () => {
    if (!screen.queryByRole('combobox', { name: 'Evidence season' }))
      fireEvent.click(screen.getByRole('button', { name: /^Evidence season/ }));
    return screen.getByRole('combobox', { name: 'Evidence season' });
  };

  beforeEach(() => fetchSeasons.mockResolvedValue(unpublishedSeasons));

  test('a linked 2026-27 is read and carried to the Matchup and the next day', async () => {
    fetchSlate.mockResolvedValue({
      ...slate,
      trailing: [
        {
          family: 'team_defense',
          servingSeason: '2025-26',
          rule: 'every team has played 10 games',
          teamGames: { min: 80, max: 82 },
        },
      ],
      seasonContext: { selectedSeason: '2026-27', publishedSeason: '2025-26' },
    });
    renderAt('/matchups?date=2026-01-15&season=2026-27');
    await findRailCard(/^LAL @ BOS/);

    expect(fetchSlate.mock.calls).toEqual([
      ['2026-01-15', { signal: expect.any(AbortSignal), season: '2026-27' }],
    ]);
    // The Targets resolve reads the same season, so fit averages are its own.
    await waitFor(() =>
      expect(fetchResolvedTargets.mock.calls).toEqual([
        [{ date: '2026-01-15', season: '2026-27', signal: expect.any(AbortSignal) }],
      ]),
    );
    expect(screen.getByRole('button', { name: 'Evidence season 2026-27' })).toBeVisible();
    expect(seasonSelect()).toHaveDisplayValue('2026-27');
    expect(screen.getByRole('note')).toHaveTextContent(
      'Scores use 2025-26 team defense (80–82 games per team) until every team has played 10 games.',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Next date' }));
    expect(screen.getByLabelText('Current URL')).toHaveTextContent(
      '/matchups?date=2026-01-16&season=2026-27',
    );
  });

  test('the default is never named on the read or the links', async () => {
    renderSlate();
    await screen.findByRole('region', { name: 'What LAL allows' });
    expect(seasonSelect()).toHaveValue('2025-26');
    expect(fetchSlate.mock.calls).toEqual([['2026-01-15', { signal: expect.any(AbortSignal) }]]);
    expect(fetchMatchup).toHaveBeenCalledWith('0022500584', { signal: expect.any(AbortSignal) });
    expect(screen.getByRole('link', { name: 'Open game' })).toHaveAttribute(
      'href',
      '/matchups/0022500584',
    );

    fireEvent.change(seasonSelect(), { target: { value: '2026-27' } });
    expect(screen.getByLabelText('Current URL')).toHaveTextContent(
      '/matchups?date=2026-01-15&season=2026-27',
    );
    await waitFor(() =>
      expect(fetchSlate).toHaveBeenLastCalledWith('2026-01-15', {
        signal: expect.any(AbortSignal),
        season: '2026-27',
      }),
    );
  });

  // crf04/statsplus#348: a 2026-27 date reads 2026-27 once it is offered.
  describe('on a 2026-27 date', () => {
    const autumnGame = { ...game, gameId: '0022600003' };
    beforeEach(() =>
      fetchSlate.mockImplementation(async (date) => ({
        ...slate,
        slateDate: date,
        games: [autumnGame],
      })),
    );

    test('reads 2026-27 with no season chosen, and a 2025-26 day after it reads 2025-26', async () => {
      renderAt('/matchups?date=2026-10-27');
      await findRailCard(/^LAL @ BOS/);
      expect(fetchSlate.mock.calls).toEqual([
        ['2026-10-27', { signal: expect.any(AbortSignal), season: '2026-27' }],
      ]);
      await waitFor(() =>
        expect(fetchResolvedTargets).toHaveBeenCalledWith({
          date: '2026-10-27',
          season: '2026-27',
          signal: expect.any(AbortSignal),
        }),
      );
      expect(seasonSelect()).toHaveValue('2026-27');
      expect(screen.getByRole('link', { name: 'Open game' })).toHaveAttribute(
        'href',
        '/matchups/0022600003',
      );

      fireEvent.click(screen.getByRole('button', { name: 'Next date' }));
      expect(screen.getByLabelText('Current URL')).toHaveTextContent('/matchups?date=2026-10-28');

      fireEvent.change(screen.getByLabelText('Slate date'), { target: { value: '2026-04-12' } });
      expect(screen.getByLabelText('Current URL')).toHaveTextContent('/matchups?date=2026-04-12');
      await waitFor(() =>
        expect(fetchSlate).toHaveBeenLastCalledWith('2026-04-12', {
          signal: expect.any(AbortSignal),
        }),
      );
    });

    test('a chosen 2025-26 stays in the URL and on the links', async () => {
      renderAt('/matchups?date=2026-10-27');
      await findRailCard(/^LAL @ BOS/);
      fireEvent.change(seasonSelect(), { target: { value: '2025-26' } });
      expect(screen.getByLabelText('Current URL')).toHaveTextContent(
        '/matchups?date=2026-10-27&season=2025-26',
      );
      expect(await screen.findByRole('link', { name: 'Open game' })).toHaveAttribute(
        'href',
        '/matchups/0022600003?season=2025-26',
      );
      fireEvent.click(screen.getByRole('button', { name: 'Next date' }));
      expect(screen.getByLabelText('Current URL')).toHaveTextContent(
        '/matchups?date=2026-10-28&season=2025-26',
      );
    });

    test('until 2026-27 is offered, the read is as before and there is no chip', async () => {
      fetchSeasons.mockResolvedValue(publishedOnlySeasons);
      renderAt('/matchups?date=2026-10-27');
      await findRailCard(/^LAL @ BOS/);
      expect(fetchSlate.mock.calls).toEqual([['2026-10-27', { signal: expect.any(AbortSignal) }]]);
      expect(screen.queryByRole('button', { name: /^Evidence season/ })).not.toBeInTheDocument();
    });
  });

  test('2026-27 evidence for a 2025-26 date is refused with a way back', async () => {
    fetchSlate.mockImplementation(async (date, { season }) => {
      if (season)
        throw seasonRefusalOr(
          Object.assign(new Error('Request failed with status code 400'), {
            response: {
              status: 400,
              headers: {},
              data: {
                error: {
                  code: 'season_after_game',
                  message: 'Refused.',
                  details: { selected_season: '2026-27', game_season: '2025-26' },
                },
              },
            },
          }),
        );
      return slate;
    });
    renderAt('/matchups?date=2026-01-15&season=2026-27');
    expect((await screen.findByRole('alert')).textContent).toBe(
      'This is a 2025-26 game, so it has no 2026-27 evidence. CourtAI still reads 2025-26 by default.Show 2025-26',
    );
    expect(screen.queryByRole('navigation', { name: 'Games' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Show 2025-26' }));
    expect(screen.getByLabelText('Current URL')).toHaveTextContent('/matchups?date=2026-01-15');
    expect(await findRailCard(/^LAL @ BOS/)).toBeVisible();
  });
});

/*
 * A fit card's lean reads the Slate's own Evidence season, named even as the
 * /seasons default, and only the default's refusal reads the backend's
 * default instead (crf04/statsplus#446).
 */
describe("the fit cards' Backtest season", () => {
  const refusal = () =>
    seasonRefusalOr(
      Object.assign(new Error('Request failed with status code 503'), {
        response: {
          status: 503,
          headers: {},
          data: {
            error: {
              code: 'season_unavailable',
              message: 'Refused.',
              details: { season: '2026-27', published_season: '2025-26' },
            },
          },
        },
      }),
    );
  const batchSeasons = () => fetchTargetBacktests.mock.calls.map(([request]) => request.season);
  beforeEach(() => {
    fetchSeasons.mockResolvedValue(unpublishedSeasons);
    fetchSlate.mockImplementation(async (date) => ({
      ...slate,
      slateDate: date,
      games: [{ ...game, gameId: '0022600003' }],
    }));
    fetchResolvedTargets.mockImplementation(async ({ date }) => ({
      slateDate: date,
      entries: [resolvedEntry({ game: { ...resolvedEntry().game, gameId: '0022600003' } })],
    }));
  });

  test("a 2026-27 day's lean reads 2026-27, as its fits do", async () => {
    fetchTargetBacktests.mockImplementation(async ({ season }) => leanFor(season ?? '2025-26'));
    renderAt('/matchups?date=2026-10-27');
    await openFits();

    expect(
      await screen.findByText('2026-27 backtest: PTS +5% vs own average, 50% of games over it.'),
    ).toBeVisible();
    expect(batchSeasons()).toEqual(['2026-27']);
  });

  test('a refused 2026-27 default leans on the backend default instead', async () => {
    fetchTargetBacktests.mockImplementation(async ({ season }) => {
      if (season) throw refusal();
      return leanFor('2025-26');
    });
    renderAt('/matchups?date=2026-10-27');
    await openFits();

    expect(
      await screen.findByText('2025-26 backtest: PTS +5% vs own average, 50% of games over it.'),
    ).toBeVisible();
    expect(batchSeasons()).toEqual(['2026-27', undefined]);
  });

  test('a linked 2026-27 that is refused has no lean, never another season’s', async () => {
    fetchTargetBacktests.mockImplementation(async ({ season }) => {
      if (season) throw refusal();
      return leanFor('2025-26');
    });
    renderAt('/matchups?date=2026-10-27&season=2026-27');
    await openFits();

    expect(within(screen.getByRole('article')).getByText('LeBron James')).toBeVisible();
    await waitFor(() => expect(batchSeasons()).toEqual(['2026-27']));
    expect(screen.queryByText(/backtest:/)).not.toBeInTheDocument();
  });
});

describe('soft spot by position', () => {
  const softSpot = (tricode) =>
    within(defense(tricode)).queryByRole('link', { name: /vs their own averages/ });
  const legend = () => screen.getByText(/% vs league average/);
  beforeEach(() => apiClient.get.mockResolvedValue({ data: positionAnswer() }));

  test('each defense shows its biggest soft spot by position above its funnels', async () => {
    renderSlate();

    await waitFor(() => expect(softSpot('LAL')).toBeInTheDocument());
    expect(softSpot('LAL')).toHaveAccessibleName(
      'LAL allows Bigs REB +15% vs their own averages, rank 30 of 30',
    );
    expect(softSpot('LAL')).toHaveTextContent('Bigs REB+15%');
    // BOS's best, +4.99%, rounds to +5% but is under the floor.
    expect(softSpot('BOS')).toBeNull();
    expect(within(defense('LAL')).getAllByRole('link')[0]).toBe(softSpot('LAL'));
    expect(legend()).toHaveTextContent(
      '% vs league average, season; positions vs players’ own averages · rank 1 allows the fewest, 30 the most',
    );
    expect(
      apiClient.get.mock.calls
        .filter(([url]) => url.endsWith('/teams/position-defense'))
        .map(([, { params }]) => params),
    ).toEqual([{ split: 'group' }]);
  });

  test('a linked season reads that season and carries it into the link', async () => {
    fetchSeasons.mockResolvedValue(unpublishedSeasons);
    renderAt('/matchups?date=2026-01-15&season=2026-27');

    await waitFor(() => expect(softSpot('LAL')).toBeInTheDocument());
    expect(softSpot('LAL')).toHaveAttribute(
      'href',
      `/matchups/0022500584?team=${LAL}&season=2026-27`,
    );
    expect(
      apiClient.get.mock.calls
        .filter(([url]) => url.endsWith('/teams/position-defense'))
        .map(([, { params }]) => params),
    ).toEqual([{ split: 'group', season: '2026-27' }]);
  });

  test('a soft spot in 3PM at exactly the floor counts', async () => {
    const data = positionAnswer();
    const threes = data.rows.find((row) => row.position === 'Guard' && row.stat === '3PM');
    Object.assign(
      threes.teams.find((entry) => entry.tricode === 'BOS'),
      { vs_expected: 0.05, rank: 23 },
    );
    apiClient.get.mockResolvedValue({ data });
    renderSlate();

    await waitFor(() => expect(softSpot('BOS')).toBeInTheDocument());
    expect(softSpot('BOS')).toHaveAccessibleName(
      'BOS allows Guards 3PM +5% vs their own averages, rank 23 of 30',
    );
  });

  test('choosing another game reads the positions no second time', async () => {
    const later = otherGame('0022500601', NYK, MIL, '2026-01-16T01:00:00.000Z');
    fetchSlate.mockResolvedValue({ ...slate, games: [game, later] });
    fetchMatchup.mockImplementation(async (gameId) =>
      gameId === later.gameId ? quietMatchup(NYK, MIL) : matchup,
    );
    renderSlate();
    await waitFor(() => expect(softSpot('LAL')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /^NYK @ MIL, / }));
    fireEvent.click(railCard(/^LAL @ BOS, /));
    expect(softSpot('LAL')).toBeInTheDocument();
    await act(async () => {});
    expect(
      apiClient.get.mock.calls.filter(([url]) => url.endsWith('/teams/position-defense')),
    ).toHaveLength(1);
  });

  test('the soft spot opens that defense’s Defense Sheet on its stat', async () => {
    renderSlate();

    await waitFor(() => expect(softSpot('LAL')).toBeInTheDocument());
    expect(softSpot('LAL')).toHaveAttribute('href', `/matchups/0022500584?team=${LAL}`);
    fireEvent.click(softSpot('LAL'));
    expect(window.localStorage.getItem('courtai:matchups-market')).toBe('REB');
  });

  test.each([
    [
      'unavailable',
      () => Promise.resolve({ data: { ...positionAnswer(), status: 'unavailable' } }),
    ],
    ['refused', () => Promise.reject({ response: { status: 403 } })],
  ])('an %s read shows no soft spot and the plain legend', async (_label, answer) => {
    apiClient.get.mockImplementation(answer);
    renderSlate();

    await screen.findByRole('region', { name: 'What LAL allows' });
    await waitFor(() => expect(apiClient.get).toHaveBeenCalled());
    await act(async () => {});
    expect(softSpot('LAL')).toBeNull();
    expect(softSpot('BOS')).toBeNull();
    expect(legend()).toHaveTextContent(
      '% vs league average, season · rank 1 allows the fewest, 30 the most',
    );
  });
});
