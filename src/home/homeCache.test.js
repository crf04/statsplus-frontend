import { render, renderHook, screen, waitFor, act, within } from '@testing-library/react';
import { useHomeTonight } from './useHomeTonight';
import { Home } from './homeHarness';
import { fetchSlate } from '../slateApi';
import { fetchSlateEdges } from '../slateEdgesApi';
import { fetchResolvedTargets } from '../targets/targetsApi';

jest.mock('../slateApi', () => ({ fetchSlate: jest.fn() }));
jest.mock('../slateEdgesApi', () => ({ fetchSlateEdges: jest.fn() }));
jest.mock('../targets/targetsApi', () => ({ fetchResolvedTargets: jest.fn() }));
jest.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ currentUser: { uid: 'reader-a' }, isAuthenticated: true, loading: false }),
}));

const CACHE_KEY = 'courtai.homeTonight.v3';
const pending = () => new Promise(() => {});

const stored = {
  games: [
    {
      gameId: 'g1',
      scheduledAt: '2026-04-10T23:00:00Z',
      away: { tricode: 'LAL' },
      home: { tricode: 'BOS' },
      effects: [{ canonicalId: 7, name: 'Austin Reaves', value: 0.24 }],
      scores: [[7, 0.24]],
    },
  ],
  spotlight: {
    best: {
      gameId: 'g1',
      name: 'Austin Reaves',
      opponent: 'BOS',
      value: 0.24,
      reason: { base: 'play_types', sliceKey: 'Transition', share: 0.18, opponentRank: 29 },
    },
    toughest: null,
  },
  slateDate: '2026-04-10',
  fallback: null,
};

const game = (gameId) => ({
  gameId,
  scheduledAt: '2026-04-11T23:00:00Z',
  away: { tricode: 'A' },
  home: { tricode: 'B' },
});

beforeEach(() => {
  window.localStorage.clear();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  fetchSlate.mockReturnValue(pending());
  fetchSlateEdges.mockReturnValue(pending());
  fetchResolvedTargets.mockReturnValue(pending());
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

test('a valid entry renders in the real ticker and Tonight', () => {
  window.localStorage.setItem(CACHE_KEY, JSON.stringify(stored));
  render(<Home />);

  expect(screen.getByRole('navigation', { name: "Today's games" })).toBeInTheDocument();
  expect(screen.getByRole('article', { name: 'Best: Austin Reaves' })).toBeInTheDocument();
});

test.each([
  [
    'a posted-line count that is not a whole number',
    (e) => ({ ...e, games: [{ ...e.games[0], away: { tricode: 'LAL', postedPlayerCount: 2.5 } }] }),
  ],
  [
    'injured players that are not a list',
    (e) => ({ ...e, games: [{ ...e.games[0], home: { tricode: 'BOS', injured: 'Tatum' } }] }),
  ],
  [
    'an injured player without a name',
    (e) => ({
      ...e,
      games: [{ ...e.games[0], home: { tricode: 'BOS', injured: [{ status: 'Out' }] } }],
    }),
  ],
  ['a slate date that is not a date', (e) => ({ ...e, slateDate: 'soon' })],
  [
    'a tip-off that is not a time',
    (e) => ({ ...e, games: [{ ...e.games[0], scheduledAt: 'later' }] }),
  ],
  [
    'a pick without a name',
    (e) => ({
      ...e,
      spotlight: { ...e.spotlight, best: { ...e.spotlight.best, name: undefined } },
    }),
  ],
  [
    'a best pick that hurts',
    (e) => ({ ...e, spotlight: { ...e.spotlight, best: { ...e.spotlight.best, value: -0.1 } } }),
  ],
  [
    'a reason with a rank outside 1-30',
    (e) => ({
      ...e,
      spotlight: {
        ...e.spotlight,
        best: { ...e.spotlight.best, reason: { ...e.spotlight.best.reason, opponentRank: 0 } },
      },
    }),
  ],
  [
    'a reason without a share',
    (e) => ({
      ...e,
      spotlight: {
        ...e.spotlight,
        best: { ...e.spotlight.best, reason: { base: 'x', sliceKey: 'y', opponentRank: 3 } },
      },
    }),
  ],
  [
    'a reason base that is an inherited property (constructor)',
    (e) => ({
      ...e,
      spotlight: {
        ...e.spotlight,
        best: { ...e.spotlight.best, reason: { ...e.spotlight.best.reason, base: 'constructor' } },
      },
    }),
  ],
  [
    'a reason base of __proto__',
    (e) => ({
      ...e,
      spotlight: {
        ...e.spotlight,
        best: { ...e.spotlight.best, reason: { ...e.spotlight.best.reason, base: '__proto__' } },
      },
    }),
  ],
])('the real page renders without crashing from %s, and the entry is removed', (_name, corrupt) => {
  window.localStorage.setItem(CACHE_KEY, JSON.stringify(corrupt(stored)));
  render(<Home />);

  expect(screen.queryByRole('navigation', { name: "Today's games" })).not.toBeInTheDocument();
  expect(screen.getByText('no targets')).toBeInTheDocument();
  expect(window.localStorage.getItem(CACHE_KEY)).toBeNull();
});

test('a targets field in the stored entry never reaches state or the page', () => {
  window.localStorage.setItem(
    CACHE_KEY,
    JSON.stringify({ ...stored, targets: { total: 9, firing: [{ target: { id: 1 } }] } }),
  );
  const { result } = renderHook(() => useHomeTonight(true, 'reader-a'));
  render(<Home account="reader-a" />);

  expect(result.current.targets).toBeNull();
  expect(screen.getByText('no targets')).toBeInTheDocument();
  expect(screen.queryByText('targets:9')).not.toBeInTheDocument();
});

test('a fresh empty Slate clears the cached day, and Targets for its date still show', async () => {
  window.localStorage.setItem(CACHE_KEY, JSON.stringify(stored));
  fetchSlate.mockResolvedValue({ slateDate: '2026-04-11', games: [], fallback: null });
  fetchSlateEdges.mockResolvedValue({
    slateDate: '2026-04-11',
    games: [],
    spotlight: { best: null, toughest: null },
  });
  fetchResolvedTargets.mockResolvedValue({ slateDate: '2026-04-11', entries: [] });
  render(<Home account="reader-a" />);

  await waitFor(() => expect(screen.getByText('targets:0')).toBeInTheDocument());
  expect(screen.queryByRole('navigation', { name: "Today's games" })).not.toBeInTheDocument();
  expect(window.localStorage.getItem(CACHE_KEY)).toBeNull();
});

test('Targets for another day than the fresh Slate never show beside the cached day', async () => {
  window.localStorage.setItem(CACHE_KEY, JSON.stringify(stored));
  fetchSlate.mockResolvedValue({ slateDate: '2026-04-11', games: [], fallback: null });
  fetchSlateEdges.mockResolvedValue({
    slateDate: '2026-04-10',
    games: [],
    spotlight: { best: null, toughest: null },
  });
  fetchResolvedTargets.mockResolvedValue({ slateDate: '2026-04-10', entries: [] });
  render(<Home account="reader-a" />);

  await waitFor(() =>
    expect(screen.queryByRole('navigation', { name: "Today's games" })).not.toBeInTheDocument(),
  );
  expect(screen.getByText('no targets')).toBeInTheDocument();
});

test('a failed Slate read leaves the cached paint on screen', async () => {
  window.localStorage.setItem(CACHE_KEY, JSON.stringify(stored));
  fetchSlate.mockRejectedValue(new Error('offline'));
  fetchSlateEdges.mockRejectedValue(new Error('offline'));
  render(<Home />);

  await waitFor(() => expect(console.warn).toHaveBeenCalled());
  expect(screen.getByRole('navigation', { name: "Today's games" })).toBeInTheDocument();
});

test('the previous account Targets that answer after a switch never render', async () => {
  let answerOld;
  fetchSlate.mockResolvedValue({ slateDate: '2026-04-10', games: [], fallback: null });
  fetchResolvedTargets.mockReturnValueOnce(new Promise((resolve) => (answerOld = resolve)));
  const { rerender } = render(<Home account="reader-a" />);
  fetchResolvedTargets.mockReturnValue(pending());
  rerender(<Home account="reader-b" />);

  await act(async () => {
    answerOld({
      slateDate: '2026-04-10',
      entries: [{ target: { id: 1 }, game: null, players: [] }],
    });
  });

  expect(screen.getByText('no targets')).toBeInTheDocument();
});

test('a same-day cache with a non-empty Slate stays when Edges fail', async () => {
  window.localStorage.setItem(CACHE_KEY, JSON.stringify(stored));
  fetchSlate.mockResolvedValue({ slateDate: '2026-04-10', games: [game('n')], fallback: null });
  fetchSlateEdges.mockRejectedValue(new Error('boom'));
  render(<Home />);

  await waitFor(() => expect(console.warn).toHaveBeenCalled());
  expect(screen.getByRole('navigation', { name: "Today's games" })).toBeInTheDocument();
  expect(window.localStorage.getItem(CACHE_KEY)).not.toBeNull();
});

const newDay = { slateDate: '2026-04-11', games: [game('n')], fallback: null };
const emptyDay = { slateDate: '2026-04-10', games: [], fallback: null };
const failed = () => Promise.reject(new Error('boom'));
const cachedDayEdges = () =>
  Promise.resolve({
    slateDate: '2026-04-10',
    games: [],
    spotlight: { best: null, toughest: null },
  });
test.each([
  ['a Slate for a new day', 'are pending', newDay, pending, 1],
  ['a Slate for a new day', 'fail', newDay, failed, 1],
  ['a Slate for a new day', 'answer for the cached day', newDay, cachedDayEdges, 1],
  ['an empty Slate for the cached day', 'are pending', emptyDay, pending, 0],
  ['an empty Slate for the cached day', 'fail', emptyDay, failed, 0],
])('%s clears the cached day when Edges %s', async (_slate, _edges, slate, edges, cells) => {
  window.localStorage.setItem(CACHE_KEY, JSON.stringify(stored));
  fetchSlate.mockResolvedValue(slate);
  fetchSlateEdges.mockImplementation(edges);
  render(<Home />);

  await waitFor(() =>
    expect(screen.queryByRole('link', { name: /^LAL at BOS Matchup/ })).not.toBeInTheDocument(),
  );
  await act(async () => {});
  expect(screen.queryAllByRole('link', { name: /^A at B Matchup/ })).toHaveLength(cells);
  expect(screen.queryByRole('article', { name: 'Best: Austin Reaves' })).not.toBeInTheDocument();
  expect(window.localStorage.getItem(CACHE_KEY)).toBeNull();
});

test('a new day that replaces the cached day is the one stored for the next visit', async () => {
  window.localStorage.setItem(CACHE_KEY, JSON.stringify(stored));
  let answerSlate;
  let answerEdges;
  fetchSlate.mockReturnValue(new Promise((resolve) => (answerSlate = resolve)));
  fetchSlateEdges.mockReturnValue(new Promise((resolve) => (answerEdges = resolve)));
  render(<Home />);

  await act(async () => {
    answerSlate({ slateDate: '2026-04-11', games: [game('n')], fallback: null });
  });
  await act(async () => {
    answerEdges({ slateDate: '2026-04-11', games: [], spotlight: { best: null, toughest: null } });
  });

  expect(screen.getByRole('navigation', { name: "Today's games" })).toBeInTheDocument();
  expect(JSON.parse(window.localStorage.getItem(CACHE_KEY))).toMatchObject({
    slateDate: '2026-04-11',
    games: [{ gameId: 'n' }],
  });
});

const tickerCell = () => screen.getByRole('link', { name: /^LAL at BOS Matchup/ });

test('an entry stored before teams carried counts and injured players still paints the games', () => {
  window.localStorage.setItem(CACHE_KEY, JSON.stringify(stored));
  render(<Home />);

  expect(tickerCell()).toHaveAttribute('href', '/matchups/g1');
  expect(screen.queryByTitle('Players with a posted line')).not.toBeInTheDocument();
  expect(screen.queryByText('No one out')).not.toBeInTheDocument();
});

test("a fresh read's team columns are stored and painted on the next visit", async () => {
  const slateGame = {
    gameId: 'g1',
    scheduledAt: '2026-04-10T23:00:00Z',
    away: {
      tricode: 'LAL',
      postedPlayerCount: 8,
      injured: [{ playerId: 1629029, name: 'Luka Dončić', status: 'Out' }],
    },
    home: { tricode: 'BOS', postedPlayerCount: 0, injured: [] },
  };
  fetchSlate.mockResolvedValue({ slateDate: '2026-04-10', games: [slateGame], fallback: null });
  fetchSlateEdges.mockResolvedValue({
    slateDate: '2026-04-10',
    games: [{ gameId: 'g1', effects: [], leaders: null, scores: new Map([[7, 0.24]]) }],
    spotlight: { best: null, toughest: null },
  });
  const { unmount } = render(<Home />);
  await waitFor(() => expect(window.localStorage.getItem(CACHE_KEY)).not.toBeNull());
  unmount();

  // The next visit paints from the cache alone, before any read answers.
  fetchSlate.mockReturnValue(pending());
  fetchSlateEdges.mockReturnValue(pending());
  render(<Home />);

  const cell = tickerCell();
  expect(
    within(cell)
      .getAllByTitle('Players with a posted line')
      .map((badge) => badge.textContent),
  ).toEqual(['8', '0']);
  expect(within(cell).getByRole('listitem')).toHaveTextContent(/^OUTDončić$/);
  expect(within(cell).getByText('No one out')).toBeInTheDocument();
});
