import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import GameLogFilter from './GameLogFilter';
import { apiClient } from './config';
import { fetchGameLogsData } from './gameLogsApi';
import { fetchSeasons } from './seasonsApi';
import { unpublishedSeasons } from './seasonChoicesFixture';
import './layoutStubs';

jest.mock('./config', () => ({
  apiClient: { get: jest.fn() },
  getApiUrl: (name) => `/api/${name.toLowerCase()}`,
}));
jest.mock('./gameLogsApi', () => ({
  ...jest.requireActual('./gameLogsApi'),
  fetchGameLogsData: jest.fn(),
  isRequestCancelled: jest.fn(() => false),
}));
jest.mock('./seasonsApi', () => ({ fetchSeasons: jest.fn() }));
let mockSignedIn = true;
jest.mock('./contexts/AuthContext', () => ({
  useAuth: () => ({ isAuthenticated: mockSignedIn, loading: false }),
}));
jest.mock('./savedFilterSetsApi', () => ({
  fetchSavedFilterSets: jest.fn(() => Promise.resolve([])),
  subscribeSavedFilterSets: jest.fn(() => () => {}),
}));
jest.mock('./NaturalLanguageQuery', () => ({ __esModule: true, default: () => null }));
jest.mock('./PlayerSelector', () => ({ __esModule: true, default: () => null }));
jest.mock('./ChartComponent', () => ({ __esModule: true, default: () => null }));
jest.mock('./PerformanceAverages', () => ({ __esModule: true, default: () => null }));
jest.mock('./GameLogsTable', () => ({ __esModule: true, default: () => null }));
jest.mock('./PlayerStatsCards', () => ({ __esModule: true, default: () => null }));

const POSITION_READ = '/api/position_defense';
// [vs expected, rank] for WAS and ATL against each Position, in PTS then REB.
const FIGURES = {
  Guard: { WAS: [0.06, 27, -0.01, 13], ATL: [-0.03, 9, 0.02, 17] },
  Wing: { WAS: [-0.04, 8, 0.03, 19], ATL: [0.05, 24, 0.0, 15] },
  Big: { WAS: [0.02, 18, 0.15, 30], ATL: [0.01, 16, -0.08, 4] },
  PG: { WAS: [0.01, 15, 0.0, 14], ATL: [0.0, 15, 0.0, 15] },
  SG: { WAS: [0.0, 14, 0.0, 14], ATL: [0.0, 15, 0.0, 15] },
  SF: { WAS: [0.0, 14, 0.0, 14], ATL: [0.0, 15, 0.0, 15] },
  PF: { WAS: [0.0, 14, 0.04, 22], ATL: [0.0, 15, 0.0, 15] },
  C: { WAS: [0.03, 20, 0.18, 30], ATL: [0.0, 15, -0.11, 2] },
  All: { WAS: [0.02, 18, 0.07, 28], ATL: [0.0, 15, 0.0, 15] },
};
const answer = (split, positions, players) => ({
  season: '2026-27',
  split,
  status: 'ok',
  reason: null,
  as_of: '2026-12-26',
  provenance: {},
  players,
  rows: [...positions, 'All'].flatMap((position) =>
    ['PTS', 'REB'].map((stat, index) => ({
      position,
      stat,
      teams: ['WAS', 'ATL'].map((tricode) => {
        const [vsExpected, rank] = FIGURES[position][tricode].slice(index * 2, index * 2 + 2);
        return { tricode, games: 30, allowed_per_game: 10, vs_expected: vsExpected, rank };
      }),
    })),
  ),
});
const GROUP = answer('group', ['Guard', 'Wing', 'Big'], { 1642270: 'Big' });
const DEPTH = answer('depth', ['PG', 'SG', 'SF', 'PF', 'C'], { 1642270: 'C' });

let positionAnswers;
const positionReads = () =>
  apiClient.get.mock.calls
    .filter(([path]) => path === POSITION_READ)
    .map(([, options]) => options.params);

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-28T16:00:00Z'), advanceTimers: true });
  positionAnswers = { group: GROUP, depth: DEPTH };
  fetchSeasons.mockResolvedValue(unpublishedSeasons);
  apiClient.get.mockImplementation((path, options) => {
    if (path === POSITION_READ) {
      const data = positionAnswers[options.params.split];
      return data ? Promise.resolve({ data }) : Promise.reject({ response: { status: 403 } });
    }
    return Promise.resolve({
      data:
        path === '/api/players'
          ? ['Donovan Clingan']
          : path === '/api/teams'
            ? ['Atlanta Hawks', 'Washington Wizards']
            : path === '/api/next_opponent'
              ? { next_game: null, opponent_ranks: [] }
              : [],
    });
  });
  fetchGameLogsData.mockResolvedValue({
    gameLogs: [{ GAME_DATE: '2026-12-20' }],
    averages: [],
    playerId: 1642270,
  });
});
afterEach(() => {
  mockSignedIn = true;
  jest.useRealTimers();
  jest.clearAllMocks();
});

// Changes the Line Type the way the page's own controls do: in the URL.
const LineType = () => {
  const navigate = useNavigate();
  return ['REB', 'FD_PTS', 'None'].map((value) => (
    <button
      key={value}
      type="button"
      onClick={() => navigate(`/?player_name=Donovan+Clingan&line_type=${value}`)}
    >
      {`line ${value}`}
    </button>
  ));
};
const renderPage = (entry = '/?player_name=Donovan+Clingan') =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <GameLogFilter />
      <LineType />
    </MemoryRouter>,
  );
const card = () => screen.queryByRole('region', { name: /by position, / });
const tiles = () =>
  within(card())
    .getAllByRole('img')
    .map((tile) => tile.getAttribute('aria-label'));

// With no next game the page opens on the first team, ATL.
test('the card shows the chosen opponent in the stat on screen, his own two outlined', async () => {
  renderPage();

  expect(await screen.findByRole('heading', { name: 'ATL by Position' })).toBeInTheDocument();
  expect(card()).toHaveAccessibleName('ATL by position, PTS');
  expect(card()).toHaveTextContent('vs players’ own averages');
  expect(tiles()[1]).toBe('Wings +5%, rank 24 of 30');

  fireEvent.change(screen.getByDisplayValue('Atlanta Hawks'), {
    target: { value: 'Washington Wizards' },
  });
  await waitFor(() => expect(card()).toHaveAccessibleName('WAS by position, PTS'));
  fireEvent.click(screen.getByRole('button', { name: 'line REB' }));
  await waitFor(() => expect(card()).toHaveAccessibleName('WAS by position, REB'));
  expect(tiles()).toEqual([
    'Guards −1%, rank 13 of 30',
    'Wings +3%, rank 19 of 30',
    'Bigs +15%, rank 30 of 30, this player’s position',
    'PG 0%, rank 14 of 30',
    'SG 0%, rank 14 of 30',
    'SF 0%, rank 14 of 30',
    'PF +4%, rank 22 of 30',
    'C +18%, rank 30 of 30, this player’s position',
  ]);
  // One read per split for the page's season, whatever the stat or opponent.
  expect(positionReads()).toEqual([
    { split: 'group', season: '2026-27' },
    { split: 'depth', season: '2026-27' },
  ]);
});

test('the card hides with no opponent and for a stat the read lacks', async () => {
  renderPage();
  await screen.findByRole('heading', { name: 'ATL by Position' });

  fireEvent.click(screen.getByRole('button', { name: 'line FD_PTS' }));
  await waitFor(() => expect(card()).toBeNull());
  fireEvent.click(screen.getByRole('button', { name: 'line None' }));
  await act(async () => {});
  expect(card()).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: 'line REB' }));
  await screen.findByRole('heading', { name: 'ATL by Position' });
  fireEvent.change(screen.getByDisplayValue('Atlanta Hawks'), { target: { value: '' } });
  await waitFor(() => expect(card()).toBeNull());
  expect(screen.queryByRole('heading', { name: /by Position/ })).toBeNull();
});

test('a signed-out reader’s linked season is the one the card reads', async () => {
  mockSignedIn = false;
  renderPage('/?player_name=Donovan+Clingan&season_filter=2024-25');

  await screen.findByRole('heading', { name: 'ATL by Position' });
  expect(fetchSeasons).not.toHaveBeenCalled();
  expect(positionReads()).toEqual([
    { split: 'group', season: '2024-25' },
    { split: 'depth', season: '2024-25' },
  ]);
});

test('a read with no answer shows no card and leaves both profiles', async () => {
  positionAnswers = {};
  renderPage();

  await screen.findByText('Opposing Team Profile');
  await screen.findByText('Player Profile');
  await waitFor(() => expect(positionReads()).toHaveLength(2));
  await act(async () => {});
  expect(screen.queryByRole('heading', { name: /by Position/ })).toBeNull();
});
