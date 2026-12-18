import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import TargetsPage, { BACKTEST_CONCURRENCY } from './TargetsPage';
import { clearRevisitCaches, invalidateTargetResolutions } from '../revisitCache';
import TargetRecord from './TargetRecord';
import { fetchSeasons } from '../seasonsApi';
import { legacySeasons, publishedOnlySeasons, unpublishedSeasons } from '../seasonChoicesFixture';
import { seasonRefusalOr } from '../servingSeason';
import { useTargets } from './useTargets';
import {
  createTarget,
  fetchResolvedTargets,
  fetchTargetPreview,
  fetchTargets,
  fetchDietBaselines,
  fetchTargetBacktest,
  fetchTargetBacktests,
  fetchSeasonMinutes,
} from './targetsApi';

jest.mock('./targetsApi', () => ({
  fetchTargetBacktest: jest.fn(),
  fetchTargetBacktests: jest.fn(),
  fetchSeasonMinutes: jest.fn(),
  fetchTargets: jest.fn(),
  fetchDietBaselines: jest.fn(),
  fetchResolvedTargets: jest.fn(),
  fetchTargetPreview: jest.fn(),
  createTarget: jest.fn(),
}));

// Wraps the real implementation so its call count can prove which cards
// re-rendered, without changing what any test sees on screen.
jest.mock('./TargetRecord', () => {
  const actual = jest.requireActual('./TargetRecord');
  return { __esModule: true, ...actual, default: jest.fn(actual.default) };
});

// Wraps the real hook so the option the page passes it is directly
// observable, without changing what any test sees on screen.
jest.mock('./useTargets', () => {
  const actual = jest.requireActual('./useTargets');
  return { __esModule: true, ...actual, useTargets: jest.fn(actual.useTargets) };
});

jest.mock('../seasonsApi', () => ({ fetchSeasons: jest.fn() }));

const auth = { isAuthenticated: true, loading: false };
jest.mock('../contexts/AuthContext', () => ({
  useAuth: () => auth,
}));

/*
 * The stored title is the backend's, and it is deliberately not the string
 * these Qualifiers would derive. A card that displayed a locally derived title
 * would pass a matching fixture and still be wrong.
 */
const targets = [
  {
    id: 7,
    opponent: 'OKC',
    title: 'OKC vs Corner 3 ≥ 40% (v2)',
    note: 'Leaks the corner late.',
    createdAt: '2026-04-08T23:30:00Z',
    qualifiers: [
      { base: 'shot_zones', sliceKey: 'Corner 3', comparator: 'at_or_above', threshold: 0.4 },
    ],
  },
  {
    id: 8,
    opponent: 'MIA',
    title: 'MIA vs Restricted area ≤ 20% (v2)',
    note: '',
    createdAt: '2026-04-08T23:30:00Z',
    qualifiers: [
      {
        base: 'shot_zones',
        sliceKey: 'Restricted Area',
        comparator: 'at_or_below',
        threshold: 0.2,
      },
    ],
  },
];

const queuedTargets = [
  ...targets,
  { ...targets[0], id: 10, title: 'CHI vs Corner 3 ≥ 40% (v2)' },
  { ...targets[1], id: 11, title: 'PHX vs Restricted area ≤ 20% (v2)' },
  { ...targets[0], id: 12, title: 'DAL vs Corner 3 ≥ 40% (v2)' },
  { ...targets[1], id: 13, title: 'BOS vs Restricted area ≤ 20% (v2)' },
];

/*
 * A backend that predates the batch route answers it with 404 (or 405 where a
 * neighbouring route owns the path), and the page falls back to one read per
 * Target.
 */
const routeAbsent = (status = 404) =>
  Object.assign(new Error(`Request failed with status code ${status}`), {
    response: { status, data: { error: { code: 'resource_not_found', message: 'Not found.' } } },
  });
const singleRouteOnly = (status = 404) =>
  fetchTargetBacktests.mockRejectedValue(routeAbsent(status));
const readyBatch = (list, backtest) =>
  list.map((target) => ({ targetId: target.id, status: 'ready', backtest }));
const uncachedBatch = (list) => list.map((target) => ({ targetId: target.id, status: 'uncached' }));

const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });
  return { promise, resolve, reject };
};

/*
 * What today makes of each saved Target, read against the current Slate Date.
 * The first has a game and one fit; the second's opponent is not playing.
 */
const resolution = {
  slateDate: '2026-04-09',
  entries: [
    {
      target: targets[0],
      game: {
        gameId: '0022500584',
        scheduledAt: '2026-04-09T23:30:00.000Z',
        status: { state: 'scheduled', label: 'Scheduled' },
        away: { tricode: 'LAL' },
        home: { tricode: 'OKC' },
        opponent: { tricode: 'OKC' },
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
    },
    {
      target: targets[1],
      game: null,
      availability: { status: 'unavailable', source: null, unavailableReason: 'opponent_idle' },
      context: [],
      players: [],
    },
  ],
};

/*
 * What the Lab reads for a draft: the backtest a saved Target would have, with
 * the draft echoed back under its derived title, and whether it fires tonight.
 * The figures are the backend's; the strip reads them at one decimal and
 * colours them by direction.
 */
const preview = {
  season: '2025-26',
  target: {
    opponent: 'OKC',
    title: 'OKC vs Corner 3 ≥ 40%',
    note: '',
    qualifiers: [
      { base: 'shot_zones', sliceKey: 'Corner 3', comparator: 'at_or_above', threshold: 0.4 },
    ],
  },
  proxy: 'Outcomes are box-score proxies; there are no per-game slice splits.',
  statColumns: ['PTS', '3PM'],
  summary: {
    players: 2,
    games: 5,
    columns: {
      PTS: { meanDifference: 2.46, overAverageShare: 0.6 },
      '3PM': { meanDifference: -0.8, overAverageShare: 0.4 },
    },
  },
  players: [
    {
      canonicalId: 2544,
      name: 'LeBron James',
      tricode: 'LAL',
      shares: [{ share: 0.44, leagueAverageShare: 0.2 }],
      seasonAverages: { PTS: 25.4, '3PM': 2 },
      games: [{ gameDate: '2026-01-12', stats: { PTS: 31, '3PM': 4 } }],
    },
  ],
  today: {
    game: resolution.entries[0].game,
    fitCount: 1,
  },
};

const storedTarget = { ...targets[0], id: 9, title: 'A title only the backend could have written' };

// A plain span, so the Lab's status line is the page's one live region.
const LocationProbe = () => {
  const { pathname, search } = useLocation();
  return <span data-testid="location">{pathname + search}</span>;
};

const renderPage = (compose = true, path = '/targets') => {
  const result = render(
    <MemoryRouter initialEntries={[path]}>
      <TargetsPage />
      <LocationProbe />
    </MemoryRouter>,
  );
  if (compose && screen.queryByRole('button', { name: '+ New Target' }))
    fireEvent.click(screen.getByRole('button', { name: '+ New Target' }));
  return result;
};

const summaryItem = (label) =>
  within(screen.getByRole('list', { name: 'Backtest summary' })).getByRole('listitem', {
    name: label,
  });

const settle = () =>
  act(async () => {
    jest.advanceTimersByTime(600);
  });

/*
 * The Lab's one live region: what a screen reader is told. It has to be a
 * status role of its own, and sit outside the busy results, or nothing is
 * announced while they load.
 */
const labStatus = () => {
  const status = within(screen.getByRole('region', { name: /Lab · Backtest/ })).getByRole('status');
  expect(status.closest('[aria-busy]')).toBeNull();
  return status;
};

const composeQualifier = ({ opponent = 'OKC', slice = 'Corner 3', percent = '40' } = {}) => {
  fireEvent.change(screen.getByLabelText('Opponent'), { target: { value: opponent } });
  fireEvent.change(screen.getByLabelText('Qualifier 1 slice'), { target: { value: slice } });
  fireEvent.change(screen.getByLabelText('Qualifier 1 threshold percent'), {
    target: { value: percent },
  });
};

beforeEach(() => {
  jest.clearAllMocks();
  fetchSeasons.mockResolvedValue(publishedOnlySeasons);
  clearRevisitCaches();
  fetchDietBaselines.mockResolvedValue({ shares: {} });
  auth.isAuthenticated = true;
  auth.loading = false;
  fetchTargetBacktest.mockImplementation(() => new Promise(() => {}));
  fetchTargetBacktests.mockImplementation(() => new Promise(() => {}));
  fetchTargets.mockResolvedValue(targets);
  fetchResolvedTargets.mockResolvedValue(resolution);
  fetchTargetPreview.mockResolvedValue(preview);
  createTarget.mockResolvedValue(storedTarget);
  fetchSeasonMinutes.mockResolvedValue({ season: '2025-26', players: [] });
});

afterEach(() => {
  jest.useRealTimers();
});

test('shows every saved Target as a card carrying the stored title, Qualifiers, and note', async () => {
  renderPage();

  const cards = await screen.findAllByRole('article');
  expect(cards).toHaveLength(2);
  expect(cards[0]).toHaveAccessibleName('OKC vs Corner 3 ≥ 40% (v2)');
  expect(within(cards[0]).getByRole('link', { name: 'View Details / Edit' })).toHaveAttribute(
    'href',
    '/targets/7',
  );
  expect(cards[0]).toHaveTextContent('Corner 3 ≥ 40%');
  // The bound is set apart from the slice it applies to, not run together
  // with it, so a card can be scanned for the number alone.
  expect(within(cards[0]).getByText('≥ 40%').tagName).toBe('B');
  expect(cards[0]).toHaveTextContent('Leaks the corner late.');
  expect(cards[1]).toHaveAccessibleName('MIA vs Restricted area ≤ 20% (v2)');
  expect(cards[1]).not.toHaveTextContent('No note');
  expect(await screen.findByText('1 Target active today')).toBeInTheDocument();
});

test('lists a saved Target whose Qualifier is a play-by-play season average', async () => {
  fetchTargets.mockResolvedValue([
    {
      ...targets[0],
      title: 'OKC vs SFD avg ≥ 5',
      qualifiers: [
        { base: 'season_average', stat: 'SFD', comparator: 'at_or_above', threshold: 5 },
      ],
    },
  ]);
  renderPage(false);
  const card = await screen.findByRole('article', { name: 'OKC vs SFD avg ≥ 5' });
  expect(within(card).getByText('≥ 5').tagName).toBe('B');
  // The card names the stat as the picker does; the saved title keeps the code.
  expect(card).toHaveTextContent('Shooting fouls drawn avg ≥ 5');
  expect(card).not.toHaveTextContent('SFD avg');
});

test('counts one Target as a Target rather than as Targets', async () => {
  fetchTargets.mockResolvedValue([targets[0]]);
  renderPage();

  expect(await screen.findByText('1 Target active today')).toBeInTheDocument();
});

test('says so plainly when the account has no Targets yet', async () => {
  fetchTargets.mockResolvedValue([]);
  renderPage();

  expect(await screen.findByRole('heading', { name: 'No Targets yet.' })).toBeInTheDocument();
  expect(await screen.findByText('1 Target active today')).toBeInTheDocument();
});

test('shows unsaved samples only after an authenticated empty list succeeds', async () => {
  const pending = deferred();
  fetchTargets.mockReturnValue(pending.promise);
  fetchResolvedTargets.mockResolvedValue({ slateDate: '2026-04-09', entries: [] });
  renderPage(false);
  expect(screen.queryByText('Sample Targets')).not.toBeInTheDocument();
  await act(async () => pending.resolve([]));
  const samples = screen.getByRole('region', { name: 'Sample Targets' });
  expect(within(samples).getAllByRole('article')).toHaveLength(2);
  expect(
    within(samples).getByRole('article', { name: 'ORL vs P&R ball handler ≥ 25%' }),
  ).toBeInTheDocument();
  expect(
    within(samples).getByRole('article', { name: 'NYK vs P&R roll man ≥ 15%' }),
  ).toBeInTheDocument();
  expect(within(samples).getAllByText('Sample')).toHaveLength(2);
  await waitFor(() => expect(fetchTargetPreview).toHaveBeenCalledTimes(2));
  expect(createTarget).not.toHaveBeenCalled();
  expect(fetchTargetBacktest).not.toHaveBeenCalled();
  expect(fetchTargetBacktests).not.toHaveBeenCalled();
  expect(screen.getByText('No Targets active today')).toBeInTheDocument();
});

test('copies a sample into an editable draft and saves only after confirmation', async () => {
  fetchTargets.mockResolvedValue([]);
  renderPage(false);
  const samples = await screen.findByRole('region', { name: 'Sample Targets' });
  fireEvent.click(within(samples).getAllByRole('button', { name: 'Add to my targets' })[0]);
  const dialog = screen.getByRole('dialog', { name: 'New Target' });
  expect(within(dialog).getByLabelText('Opponent')).toHaveValue('ORL');
  expect(within(dialog).getByLabelText('Qualifier 1 slice')).toHaveValue('PRBallHandler');
  expect(within(dialog).getByLabelText('Qualifier 1 threshold percent')).toHaveValue('25');
  expect(createTarget).not.toHaveBeenCalled();
  fireEvent.change(within(dialog).getByLabelText('Qualifier 1 threshold percent'), {
    target: { value: '28' },
  });
  await act(async () =>
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save Target' })),
  );
  expect(createTarget).toHaveBeenCalledWith(
    expect.objectContaining({
      opponent: 'ORL',
      qualifiers: [
        {
          base: 'play_types',
          sliceKey: 'PRBallHandler',
          comparator: 'at_or_above',
          threshold: 0.28,
        },
      ],
    }),
  );
  expect(screen.getByTestId('location')).toHaveTextContent('/targets/9');
});

test('a failed sample backtest can retry without creating a target', async () => {
  fetchTargets.mockResolvedValue([]);
  fetchTargetPreview.mockRejectedValue(new Error('unavailable'));
  renderPage(false);
  const samples = await screen.findByRole('region', { name: 'Sample Targets' });
  const first = within(samples).getAllByRole('article')[0];
  const retry = await within(first).findByRole('button', { name: 'Retry backtest' });
  expect(within(first).getByRole('button', { name: 'Add to my targets' })).toBeEnabled();
  fetchTargetPreview.mockResolvedValue(preview);
  fireEvent.click(retry);
  expect(await within(first).findByRole('list', { name: 'Backtest summary' })).toBeInTheDocument();
  expect(createTarget).not.toHaveBeenCalled();
});

test('canceling an edited sample leaves the original example intact', async () => {
  fetchTargets.mockResolvedValue([]);
  renderPage(false);
  const samples = await screen.findByRole('region', { name: 'Sample Targets' });
  const add = within(samples).getAllByRole('button', { name: 'Add to my targets' })[0];
  fireEvent.click(add);
  fireEvent.change(screen.getByLabelText('Qualifier 1 threshold percent'), {
    target: { value: '28' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  fireEvent.click(add);
  expect(screen.getByLabelText('Qualifier 1 threshold percent')).toHaveValue('25');
  expect(createTarget).not.toHaveBeenCalled();
});

test('does not offer samples when the target list fails', async () => {
  fetchTargets.mockRejectedValue(new Error('unavailable'));
  renderPage(false);
  await screen.findByRole('alert');
  expect(screen.queryByRole('region', { name: 'Sample Targets' })).not.toBeInTheDocument();
  expect(fetchTargetPreview).not.toHaveBeenCalled();
});

test('does not offer samples alongside saved targets', async () => {
  renderPage(false);
  await screen.findAllByRole('article');
  expect(screen.queryByRole('region', { name: 'Sample Targets' })).not.toBeInTheDocument();
  expect(fetchTargetPreview).not.toHaveBeenCalled();
});

test('previews the title the Qualifiers would derive', async () => {
  renderPage();
  await screen.findAllByRole('article');

  composeQualifier();
  expect(screen.getByText('OKC vs Corner 3 ≥ 40%')).toBeInTheDocument();

  // The backend writes a whole percent plainly and keeps one decimal when
  // there is one, so the preview promises exactly what will be stored.
  fireEvent.change(screen.getByLabelText('Qualifier 1 threshold percent'), {
    target: { value: '40.5' },
  });
  expect(screen.getByText('OKC vs Corner 3 ≥ 40.5%')).toBeInTheDocument();
});

/*
 * The title is written to one decimal, so a share carrying more than one would
 * be stored as a number the title does not say. The preview and the saved
 * Target have to agree about what was composed.
 */
test('a threshold is stored at the same precision the title reads it at', async () => {
  renderPage();
  await screen.findAllByRole('article');

  composeQualifier({ percent: '6.25' });
  expect(screen.getByText('OKC vs Corner 3 ≥ 6.3%')).toBeInTheDocument();

  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Save Target' }));
  });

  expect(createTarget).toHaveBeenCalledWith(
    expect.objectContaining({
      qualifiers: [expect.objectContaining({ threshold: 0.063 })],
    }),
  );
});

test('the blank form is unsaveable until a threshold has been composed', async () => {
  renderPage();
  await screen.findAllByRole('article');
  const save = screen.getByRole('button', { name: 'Save Target' });

  expect(screen.getByLabelText('Qualifier 1 threshold percent')).toHaveValue('0');
  expect(save).toBeDisabled();

  fireEvent.change(screen.getByLabelText('Qualifier 1 threshold percent'), {
    target: { value: '40' },
  });
  expect(save).toBeEnabled();
});

test('refuses to save a Target with no Qualifier at all', async () => {
  renderPage();
  await screen.findAllByRole('article');

  fireEvent.click(screen.getByRole('button', { name: 'Remove Qualifier 1' }));

  expect(screen.getByRole('button', { name: 'Save Target' })).toBeDisabled();
  expect(screen.getByText('Add at least one Qualifier before saving.')).toBeInTheDocument();
});

test('saves several Qualifiers as one Target and opens the Target the backend stored', async () => {
  renderPage();
  await screen.findAllByRole('article');

  composeQualifier({ opponent: 'NOP', slice: 'Restricted Area', percent: '35' });
  fireEvent.click(screen.getByRole('button', { name: '+ and' }));
  fireEvent.click(screen.getByRole('button', { name: 'a Qualifier' }));
  fireEvent.change(screen.getByLabelText('Qualifier 2 diet base'), {
    target: { value: 'play_types' },
  });
  fireEvent.change(screen.getByLabelText('Qualifier 2 slice'), { target: { value: 'Transition' } });
  fireEvent.change(screen.getByLabelText('Qualifier 2 threshold percent'), {
    target: { value: '15' },
  });
  fireEvent.click(screen.getAllByRole('button', { name: 'At or above; switch to at or below' })[1]);
  fireEvent.change(screen.getByLabelText('Why · optional'), {
    target: { value: 'No rim protection when Missi sits.' },
  });

  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Save Target' }));
  });

  expect(createTarget).toHaveBeenCalledWith({
    opponent: 'NOP',
    note: 'No rim protection when Missi sits.',
    qualifiers: [
      {
        base: 'shot_zones',
        sliceKey: 'Restricted Area',
        comparator: 'at_or_above',
        threshold: 0.35,
      },
      { base: 'play_types', sliceKey: 'Transition', comparator: 'at_or_below', threshold: 0.15 },
    ],
  });
  // The tuned draft is now the record, and its own page is where it reads.
  expect(screen.getByTestId('location')).toHaveTextContent(/^\/targets\/9$/);
});

test('a note is stored without the whitespace it was typed with', async () => {
  renderPage();
  await screen.findAllByRole('article');

  composeQualifier();
  fireEvent.change(screen.getByLabelText('Why · optional'), {
    target: { value: '  Zone late in the shot clock.  ' },
  });
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Save Target' }));
  });

  expect(createTarget).toHaveBeenCalledWith(
    expect.objectContaining({ note: 'Zone late in the shot clock.' }),
  );
});

test('a refused duplicate reads as the backend explained it and keeps the draft', async () => {
  createTarget.mockRejectedValue({
    response: {
      status: 409,
      data: {
        error: { code: 'operation_conflict', message: 'You already have that Target for OKC.' },
      },
    },
  });
  renderPage();
  await screen.findAllByRole('article');

  composeQualifier();
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Save Target' }));
  });

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'You already have that Target for OKC.',
  );
  expect(screen.getByLabelText('Opponent')).toHaveValue('OKC');
  expect(screen.getByLabelText('Qualifier 1 threshold percent')).toHaveValue('40');
  expect(fetchTargets).toHaveBeenCalledTimes(1);
});

test('a pending save cannot be dismissed and keeps its draft until it is refused', async () => {
  const pending = deferred();
  createTarget.mockReturnValue(pending.promise);
  renderPage();
  await screen.findAllByRole('article');

  composeQualifier({ opponent: 'NOP', slice: 'Restricted Area', percent: '35' });
  const dialog = screen.getByRole('dialog', { name: 'New Target' });
  await act(async () => {
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save Target' }));
  });
  expect(within(dialog).getByRole('button', { name: 'Save Target' })).toBeDisabled();

  await act(async () => {
    await userEvent.keyboard('{Escape}');
  });
  expect(screen.getByRole('dialog', { name: 'New Target' })).toBeVisible();
  expect(within(dialog).getByLabelText('Opponent')).toHaveValue('NOP');
  expect(within(dialog).getByLabelText('Qualifier 1 threshold percent')).toHaveValue('35');

  fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
  expect(screen.getByRole('dialog', { name: 'New Target' })).toBeVisible();
  expect(within(dialog).getByLabelText('Qualifier 1 threshold percent')).toHaveValue('35');

  await act(async () => {
    pending.reject({
      response: {
        status: 409,
        data: {
          error: { code: 'operation_conflict', message: 'You already have that Target for NOP.' },
        },
      },
    });
  });
  expect(await within(dialog).findByRole('alert')).toHaveTextContent(
    'You already have that Target for NOP.',
  );
  expect(within(dialog).getByLabelText('Qualifier 1 threshold percent')).toHaveValue('35');
  expect(within(dialog).getByRole('button', { name: 'Save Target' })).toBeEnabled();

  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
});

/*
 * A full account is refused by the same status as a duplicate but for a
 * different reason, and only the backend knows the cap, so its sentence is the
 * one the reader sees.
 */
test('a refused save against a full account reads as the backend explained it', async () => {
  createTarget.mockRejectedValue({
    response: {
      status: 409,
      data: {
        error: {
          code: 'operation_conflict',
          message: 'You have reached the limit of 50 Targets.',
        },
      },
    },
  });
  renderPage();
  await screen.findAllByRole('article');

  composeQualifier();
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Save Target' }));
  });

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'You have reached the limit of 50 Targets.',
  );
});

test('a rejected list read stays readable rather than showing an empty account', async () => {
  fetchTargets.mockRejectedValue({
    response: {
      status: 503,
      data: { error: { code: 'provider_unavailable', message: 'Targets are unavailable.' } },
    },
  });
  renderPage();

  await waitFor(() =>
    expect(screen.getByRole('alert')).toHaveTextContent('Targets are unavailable.'),
  );
  expect(screen.queryByRole('heading', { name: 'No Targets yet.' })).not.toBeInTheDocument();
});

test('signed out, the page asks for sign-in the way the slate does', () => {
  auth.isAuthenticated = false;
  renderPage();

  expect(screen.getByRole('heading', { name: 'Sign in to view your Targets' })).toBeInTheDocument();
  expect(fetchTargets).not.toHaveBeenCalled();
});

test('a card says what today makes of its Target', async () => {
  renderPage();

  const live = await screen.findByRole('article', { name: 'OKC vs Corner 3 ≥ 40% (v2)' });
  expect(await within(live).findByText(/LeBron James/)).toBeVisible();
  const idle = screen.getByRole('article', { name: 'MIA vs Restricted area ≤ 20% (v2)' });
  expect(within(idle).getByText('no game today')).toBeVisible();
  // The count is the current Slate Date's, which the page does not name.
  expect(fetchResolvedTargets).toHaveBeenCalledWith(expect.objectContaining({ date: undefined }));
});

/*
 * The cards read the Slate's default Evidence season, so a fit's averages are
 * the Slate's for the same player (crf04/statsplus#427): on 2026-11-04, with
 * 2026-27 offered beside a 2025-26 Published Season, that is 2026-27. The read
 * waits for /seasons, so it is made once and never first without the season.
 */
test("the cards resolve once, for the Slate's default Evidence season", async () => {
  jest.useFakeTimers().setSystemTime(new Date('2026-11-04T18:00:00Z'));
  fetchSeasons.mockResolvedValue(unpublishedSeasons);
  renderPage();

  const live = await screen.findByRole('article', { name: 'OKC vs Corner 3 ≥ 40% (v2)' });
  expect(within(live).getByText(/LeBron James/)).toBeVisible();
  await act(async () => jest.runOnlyPendingTimers());
  expect(fetchResolvedTargets.mock.calls).toEqual([
    [{ date: undefined, season: '2026-27', signal: expect.any(AbortSignal) }],
  ]);
});

/*
 * Each season answers with its own fit, so the pill proves which one it reads:
 * Beringer's 2026-27 REB, Position and last five, never 2025-26's.
 */
test('a fit pill shows the 2026-27 average and Position, not the default season’s', async () => {
  jest.useFakeTimers().setSystemTime(new Date('2026-11-04T18:00:00Z'));
  fetchSeasons.mockResolvedValue(unpublishedSeasons);
  auth.currentUser = { uid: 'season-parity-reader' };
  fetchTargets.mockResolvedValue([
    { ...targets[0], statPreferences: { columns: ['PTS', 'REB'], gradedBy: 'REB' } },
    targets[1],
  ]);
  const fit = (season) => ({
    ...resolution,
    entries: [
      {
        ...resolution.entries[0],
        statColumns: ['PTS', 'REB'],
        players: [
          {
            ...resolution.entries[0].players[0],
            canonicalId: 1642000,
            name: 'Yanic Konan Niederhauser',
            ...(season === '2026-27'
              ? {
                  position: 'Center',
                  seasonAverages: { PTS: 9.1, REB: 6.9 },
                  lastFiveGames: [{ gameId: '0022600051', gameDate: '2026-11-02', value: 8 }],
                }
              : {
                  position: 'Forward',
                  seasonAverages: { PTS: 3.4, REB: 2.3 },
                  lastFiveGames: [{ gameId: '0022501180', gameDate: '2026-04-12', value: 1 }],
                }),
          },
        ],
      },
      resolution.entries[1],
    ],
  });
  fetchResolvedTargets.mockImplementation(({ season }) => Promise.resolve(fit(season)));
  renderPage(false);

  const fits = await screen.findByRole('region', { name: 'Playing tonight' });
  const pill = within(fits).getByRole('listitem');
  expect(pill).toHaveTextContent(/^Yanic Konan NiederhauserCenter · Corner 3 44% · 6\.9 REB$/);
  expect(pill).not.toHaveTextContent('2.3');
  expect(pill).not.toHaveTextContent('Forward');
});

// The Lab's season rides the URL; the cards keep the Slate's default.
test("a season the Lab chose leaves the cards on the Slate's default", async () => {
  jest.useFakeTimers().setSystemTime(new Date('2026-11-04T18:00:00Z'));
  fetchSeasons.mockResolvedValue(unpublishedSeasons);
  renderPage(false, '/targets?season=2024-25');

  await screen.findByText('1 Target active today');
  await act(async () => jest.runOnlyPendingTimers());
  expect(fetchResolvedTargets.mock.calls.map(([request]) => request.season)).toStrictEqual([
    '2026-27',
  ]);
});

// When the Slate's default is the Published Season it is not named, as on the Slate.
test('a default that is the Published Season resolves without naming it', async () => {
  jest.useFakeTimers().setSystemTime(new Date('2026-11-04T18:00:00Z'));
  fetchSeasons.mockResolvedValue(publishedOnlySeasons);
  renderPage();

  await screen.findByText('1 Target active today');
  expect(fetchResolvedTargets).toHaveBeenCalledTimes(1);
  expect(Object.keys(fetchResolvedTargets.mock.calls[0][0]).sort()).toEqual(['date', 'signal']);
});

/*
 * A season the backend refuses (503 season_unavailable, 400 season_after_game)
 * does not cost the cards their fits: they are read again without a season,
 * which is the backend's own default.
 */
test.each([
  [503, 'season_unavailable'],
  [400, 'season_after_game'],
])('a %s %s refusal falls back to a resolve without the season', async (status, code) => {
  jest.useFakeTimers().setSystemTime(new Date('2026-11-04T18:00:00Z'));
  fetchSeasons.mockResolvedValue(unpublishedSeasons);
  fetchResolvedTargets.mockImplementation(({ season }) =>
    season
      ? Promise.reject(
          seasonRefusalOr({
            response: { status, data: { error: { code, message: 'Not offered.' } } },
          }),
        )
      : Promise.resolve(resolution),
  );
  renderPage();

  const live = await screen.findByRole('article', { name: 'OKC vs Corner 3 ≥ 40% (v2)' });
  expect(within(live).getByText(/LeBron James/)).toBeVisible();
  expect(screen.getByText('1 Target active today')).toBeInTheDocument();
  expect(fetchResolvedTargets.mock.calls.map(([request]) => request.season)).toStrictEqual([
    '2026-27',
    undefined,
  ]);
});

/*
 * The count is a second read over the same list. A day that will not resolve
 * costs the cards their counts and nothing else: the Targets are still there
 * to read and open.
 */
test('a refused resolution leaves the cards standing without a count', async () => {
  fetchResolvedTargets.mockRejectedValue({
    response: { status: 503, data: { error: { message: 'Targets are unavailable.' } } },
  });

  renderPage();

  expect(
    await screen.findByRole('article', { name: 'OKC vs Corner 3 ≥ 40% (v2)' }),
  ).toBeInTheDocument();
  expect(screen.queryByText(/fit today/)).not.toBeInTheDocument();
  expect(screen.queryByText('no game today')).not.toBeInTheDocument();
});

test('a live Target nobody fits says so rather than staying silent', async () => {
  fetchResolvedTargets.mockResolvedValue({
    ...resolution,
    entries: [{ ...resolution.entries[0], players: [] }, resolution.entries[1]],
  });

  renderPage();

  expect(await screen.findByText('nobody meets every Qualifier')).toBeVisible();
});

/*
 * The Lab: the season behind the draft, read while it is composed. It is the
 * one read on this page that fires on a keystroke, so the first thing to prove
 * is that it waits — several quick edits are one request, made once the draft
 * has held still — and that a half-typed draft is never sent at all.
 */
test('the Lab reads a draft once it has held still, so several quick edits are one read', async () => {
  jest.useFakeTimers();
  renderPage();
  await screen.findAllByRole('article');

  composeQualifier();
  expect(fetchTargetPreview).not.toHaveBeenCalled();
  act(() => {
    jest.advanceTimersByTime(300);
  });
  fireEvent.change(screen.getByLabelText('Qualifier 1 threshold percent'), {
    target: { value: '42' },
  });
  act(() => {
    jest.advanceTimersByTime(500);
  });
  // 800 ms since the first edit, 500 ms since the last: still nothing.
  expect(fetchTargetPreview).not.toHaveBeenCalled();

  await settle();
  expect(fetchTargetPreview).toHaveBeenCalledTimes(1);
  expect(fetchTargetPreview).toHaveBeenCalledWith(
    expect.objectContaining({
      opponent: 'OKC',
      qualifiers: [
        { base: 'shot_zones', sliceKey: 'Corner 3', comparator: 'at_or_above', threshold: 0.42 },
      ],
    }),
  );
  // The note is never part of the evidence, so it is not sent for evaluation.
  expect(fetchTargetPreview.mock.calls[0][0]).not.toHaveProperty('note');
});

test('editing the note is not a new draft, so the Lab does not read again', async () => {
  jest.useFakeTimers();
  renderPage();
  await screen.findAllByRole('article');
  composeQualifier();
  await settle();
  const result = screen
    .getByRole('list', { name: 'Backtest summary' })
    .closest('.target-lab-result');

  fireEvent.change(screen.getByLabelText('Why · optional'), {
    target: { value: 'Leaks the corner late.' },
  });
  expect(result).not.toHaveClass('is-stale');
  await settle();
  expect(fetchTargetPreview).toHaveBeenCalledTimes(1);
  expect(labStatus()).toHaveTextContent('Backtest up to date.');
});

/*
 * The draft can move on while a read for the old one is still in flight —
 * waiting on a token, say. That read is abandoned the moment the draft
 * changes, and if its answer arrives anyway it is not the draft's and is not
 * shown.
 */
test('a read for a draft that has moved on is abandoned, and its late answer is not shown', async () => {
  jest.useFakeTimers();
  const publishers = [];
  fetchTargetPreview.mockImplementation(
    () =>
      new Promise((resolve) => {
        publishers.push(resolve);
      }),
  );
  renderPage();
  await screen.findAllByRole('article');

  composeQualifier();
  await settle();
  expect(fetchTargetPreview).toHaveBeenCalledTimes(1);
  const first = fetchTargetPreview.mock.calls[0][0].signal;
  expect(first.aborted).toBe(false);

  // Edited again before the first answer: the first read is abandoned at once.
  fireEvent.change(screen.getByLabelText('Qualifier 1 threshold percent'), {
    target: { value: '45' },
  });
  expect(first.aborted).toBe(true);
  expect(fetchTargetPreview).toHaveBeenCalledTimes(1);

  await act(async () => {
    publishers[0](preview);
  });
  expect(screen.queryByRole('list', { name: 'Backtest summary' })).not.toBeInTheDocument();

  // The second read is the draft's, and its answer is the one shown.
  await settle();
  expect(fetchTargetPreview).toHaveBeenCalledTimes(2);
  expect(fetchTargetPreview.mock.calls[1][0].qualifiers[0].threshold).toBe(0.45);
  await act(async () => {
    publishers[1]({ ...preview, players: [] });
  });
  expect(summaryItem('Player-games')).toHaveTextContent('0');
});

test('an incomplete draft asks for nothing and says what to complete', async () => {
  jest.useFakeTimers();
  renderPage();
  await screen.findAllByRole('article');

  // The blank form: a threshold has not been typed.
  expect(labStatus()).toHaveTextContent('Complete the Qualifiers to see the Backtest.');
  // Until there is a Backtest, the space explains how a Target works.
  expect(screen.getByRole('region', { name: 'How Targets work' })).toHaveTextContent(
    'Filter players. Each Qualifier is one rule a player must meet.',
  );
  await settle();
  expect(fetchTargetPreview).not.toHaveBeenCalled();

  // And a draft with no Qualifier at all has nothing to evaluate.
  fireEvent.click(screen.getByRole('button', { name: 'Remove Qualifier 1' }));
  await settle();
  expect(fetchTargetPreview).not.toHaveBeenCalled();
  expect(screen.getByText('Complete the Qualifiers to see the Backtest.')).toBeVisible();
});

/*
 * A keystroke never blanks the screen, and clearing a field to retype it is a
 * keystroke. The evidence that was on screen stays, dimmed, under the line
 * that says what would make the draft whole again.
 */
test('a draft that stops being complete keeps the last evidence, dimmed', async () => {
  jest.useFakeTimers();
  renderPage();
  await screen.findAllByRole('article');
  composeQualifier();
  await settle();
  const result = screen
    .getByRole('list', { name: 'Backtest summary' })
    .closest('.target-lab-result');
  expect(result).not.toHaveClass('is-stale');

  fireEvent.click(screen.getByRole('button', { name: 'Remove Qualifier 1' }));
  expect(labStatus()).toHaveTextContent('Complete the Qualifiers to see the Backtest.');
  expect(result).toHaveClass('is-stale');
  expect(summaryItem('Player-games')).toHaveTextContent('1');
  expect(screen.getByRole('list', { name: /oldest to newest/ })).toBeInTheDocument();
  await settle();
  expect(fetchTargetPreview).toHaveBeenCalledTimes(1);

  // Typed whole again as it was, it is the draft that was read: current, not
  // re-read.
  fireEvent.click(screen.getByRole('button', { name: '+ and' }));
  fireEvent.click(screen.getByRole('button', { name: 'a Qualifier' }));
  composeQualifier();
  expect(result).not.toHaveClass('is-stale');
  await settle();
  expect(fetchTargetPreview).toHaveBeenCalledTimes(1);
});

test('the Lab leads with the summary and whether the draft fires tonight, then the games', async () => {
  jest.useFakeTimers();
  renderPage();
  await screen.findAllByRole('article');

  composeQualifier();
  await settle();

  expect(screen.getByText('Lab · Backtest · 2025-26 season to date · vs OKC')).toBeVisible();
  fireEvent.click(screen.getByText('PTS vs the player’s own season average'));
  expect(
    screen.getByText('Outcomes are box-score proxies; there are no per-game slice splits.'),
  ).toBeVisible();
  // Tonight, in one line, from the resolve rule the backend applied.
  expect(screen.getByText(/fit tonight/)).toHaveTextContent('1 fit tonight vs OKC');

  // Read the actual game's margin against this player's season, not the legacy proxy summary.
  expect(summaryItem('Player-games')).toHaveTextContent('1');
  expect(summaryItem('PTS')).toHaveTextContent('+5.6 PTS/game');
  expect(summaryItem('PTS')).toHaveTextContent('Hit rate 100%');
  expect(summaryItem('3PM')).toHaveTextContent('+2.0 3PM/game');
  expect(summaryItem('3PM')).toHaveTextContent('Hit rate 100%');
  expect(screen.getByRole('list', { name: /oldest to newest/ })).toBeVisible();
  expect(screen.getByRole('listitem', { name: /2026-01-12/ })).toHaveAttribute(
    'title',
    expect.stringContaining('+5.6 margin'),
  );
  expect(
    screen.queryByText('Complete the Qualifiers to see the Backtest.'),
  ).not.toBeInTheDocument();
  expect(screen.queryByRole('region', { name: 'How Targets work' })).not.toBeInTheDocument();
});

test('the tonight line is absent when the opponent has no game', async () => {
  jest.useFakeTimers();
  fetchTargetPreview.mockResolvedValue({ ...preview, today: null });
  renderPage();
  await screen.findAllByRole('article');

  composeQualifier();
  await settle();

  expect(summaryItem('Player-games')).toHaveTextContent('1');
  expect(screen.queryByText(/fit tonight/)).not.toBeInTheDocument();
});

/*
 * The Lab offers the Evidence seasons /seasons lists, in its order, and reads
 * the backend's default, 2025-26, until the reader picks another. The default
 * is never named on a request. A season other than the published one is never
 * mixed with the published season's readings.
 */
const refusalNaming = (season, publishedSeason, stream = 'player_game_logs') =>
  Object.assign(new Error('Request failed with status code 503'), {
    response: {
      status: 503,
      data: {
        error: {
          code: 'season_unavailable',
          message: `The ${season} season is unavailable.`,
          details: { season, published_season: publishedSeason, stream },
        },
      },
    },
  });
const operationFailed = (headers = {}) =>
  Object.assign(new Error('Request failed with status code 500'), {
    response: {
      status: 500,
      headers,
      data: { error: { code: 'operation_failed', message: 'Failed to backtest the target.' } },
    },
  });
const toggleSeasons = () =>
  within(screen.getByRole('group', { name: 'Evidence season' }))
    .getAllByRole('button')
    .map((button) => [button.textContent, button.getAttribute('aria-pressed')]);
// Today's slate season is still 2025-26, so the Lab reads the default and
// offers 2026-27 only as a pick.
const beforeNewSeason = () => {
  jest.useFakeTimers().setSystemTime(new Date('2026-04-09T18:00:00Z'));
  fetchSeasons.mockResolvedValue(unpublishedSeasons);
};
const defaultRead = {
  ...preview,
  season: '2025-26',
  seasonReason: 'default',
  publishedSeason: '2025-26',
  gamesConsidered: { played: 2, kept: 2 },
};

test('the Lab offers the listed seasons and names the one it reads, the default included', async () => {
  beforeNewSeason();
  fetchTargetPreview.mockImplementation(async ({ season }) =>
    season === '2026-27'
      ? {
          ...preview,
          season: '2026-27',
          seasonReason: 'requested',
          publishedSeason: '2025-26',
          gamesConsidered: { played: 1, kept: 1 },
        }
      : { ...defaultRead, ...(season && { season, seasonReason: 'requested' }) },
  );
  renderPage();
  await screen.findAllByRole('article');
  // Before anything is read, the default is the season on offer.
  expect(toggleSeasons()).toEqual([
    ['2026-27', 'false'],
    ['2025-26', 'true'],
    ['2024-25', 'false'],
  ]);

  composeQualifier();
  await settle();

  expect(fetchTargetPreview).toHaveBeenLastCalledWith(
    expect.objectContaining({ season: '2025-26' }),
  );
  expect(toggleSeasons()).toEqual([
    ['2026-27', 'false'],
    ['2025-26', 'true'],
    ['2024-25', 'false'],
  ]);
  expect(screen.getByText('Lab · Backtest · 2025-26 · vs OKC')).toBeInTheDocument();
  expect(screen.queryByText(/default season/)).not.toBeInTheDocument();
  expect(screen.queryByText(/has no games yet/)).not.toBeInTheDocument();
  expect(screen.queryByText(/has played/)).not.toBeInTheDocument();
  expect(screen.getByText(/fit tonight/)).toHaveTextContent('1 fit tonight vs OKC');
  expect(screen.getByRole('group', { name: 'OKC opponent context' })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: '2026-27' }));
  await settle();

  expect(fetchTargetPreview).toHaveBeenLastCalledWith(
    expect.objectContaining({ opponent: 'OKC', season: '2026-27' }),
  );
  expect(toggleSeasons()).toEqual([
    ['2026-27', 'true'],
    ['2025-26', 'false'],
    ['2024-25', 'false'],
  ]);
  // A season after the published one is in progress, never a completed one.
  expect(screen.getByText('Lab · Backtest · 2026-27 season to date · vs OKC')).toBeInTheDocument();
  expect(screen.getByText(/hidden while the Lab reads another/)).toBeVisible();
  expect(screen.queryByRole('group', { name: 'OKC opponent context' })).not.toBeInTheDocument();

  expect(screen.getByTestId('location')).toHaveTextContent('/targets?season=2026-27');

  // Back to the default: the request names it, and the URL does not.
  fireEvent.click(screen.getByRole('button', { name: '2025-26' }));
  await settle();
  expect(fetchTargetPreview).toHaveBeenLastCalledWith(
    expect.objectContaining({ season: '2025-26' }),
  );
  expect(screen.getByTestId('location')).toHaveTextContent(/^\/targets$/);
  expect(screen.getByText('Lab · Backtest · 2025-26 · vs OKC')).toBeInTheDocument();
  expect(screen.queryByText(/hidden while the Lab reads another/)).not.toBeInTheDocument();
});

test.each([
  [
    { 'x-request-id': '77070cec-3f5e-4b7a-9d0e-5a1c2b3d4e5f' },
    'Failed to backtest the target. (ref 77070cec)',
  ],
  [{}, 'Failed to backtest the target.'],
])('a failed backtest with headers %j reads %j', async (headers, text) => {
  jest.useFakeTimers();
  fetchTargetPreview.mockRejectedValue(operationFailed(headers));
  renderPage();
  await screen.findAllByRole('article');

  composeQualifier();
  await settle();
  expect(screen.getByRole('alert').textContent).toBe(`${text} Retry backtest`);
});

test('a refused or failed read still offers every listed season, and 2026-27 is refused plainly', async () => {
  beforeNewSeason();
  fetchTargetPreview.mockImplementation(async ({ season }) => {
    if (season === '2025-26') throw operationFailed();
    if (season === '2026-27') throw refusalNaming('2026-27', '2025-26');
    return { ...defaultRead, season, seasonReason: 'requested' };
  });
  renderPage();
  await screen.findAllByRole('article');

  composeQualifier();
  await settle();
  expect(screen.getByRole('alert')).toHaveTextContent('Failed to backtest the target.');
  expect(toggleSeasons()).toEqual([
    ['2026-27', 'false'],
    ['2025-26', 'true'],
    ['2024-25', 'false'],
  ]);

  fireEvent.click(screen.getByRole('button', { name: '2026-27' }));
  await settle();
  // Backtests never read a season before its cutover: refused as every page
  // refuses it, never a season nobody fit.
  expect(screen.getByRole('alert').textContent).toBe(
    "2026-27 isn't available yet. CourtAI still reads 2025-26 by default.Show 2025-26",
  );
  expect(screen.queryByRole('list', { name: 'Backtest summary' })).not.toBeInTheDocument();
  expect(toggleSeasons()).toEqual([
    ['2026-27', 'true'],
    ['2025-26', 'false'],
    ['2024-25', 'false'],
  ]);

  fireEvent.click(screen.getByRole('button', { name: '2024-25' }));
  await settle();
  expect(fetchTargetPreview).toHaveBeenLastCalledWith(
    expect.objectContaining({ season: '2024-25' }),
  );
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(screen.getByRole('list', { name: 'Backtest summary' })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: '2026-27' }));
  await settle();
  fireEvent.click(screen.getByRole('button', { name: 'Show 2025-26' }));
  await settle();
  expect(fetchTargetPreview).toHaveBeenLastCalledWith(
    expect.objectContaining({ season: '2025-26' }),
  );
  expect(screen.getByTestId('location')).toHaveTextContent(/^\/targets$/);
  expect(screen.getByRole('alert')).toHaveTextContent('Failed to backtest the target.');
});

test('the Lab offers no season when the listed ones are all published', async () => {
  jest.useFakeTimers();
  fetchTargetPreview.mockResolvedValue(defaultRead);
  fetchSeasons.mockResolvedValue(publishedOnlySeasons);
  renderPage();
  await screen.findAllByRole('article');
  composeQualifier();
  await settle();
  expect(screen.getByText('Lab · Backtest · 2025-26 · vs OKC')).toBeInTheDocument();
  expect(screen.queryByRole('group', { name: 'Evidence season' })).not.toBeInTheDocument();
  expect(screen.queryByRole('group', { name: 'Backtest season' })).not.toBeInTheDocument();
});

/*
 * A backend that lists no choices (production until crf04/statsplus#330 B1 is
 * released), or a /seasons read that failed, keeps today's Lab: the
 * 2025-26 / 2026-27 toggle, picked in place, a picked season named, and
 * 2026-27 refused with the Backtest's own message.
 */
test.each([
  ['lists no choices', () => fetchSeasons.mockResolvedValue(legacySeasons)],
  ['cannot be read', () => fetchSeasons.mockRejectedValue(new Error('Network Error'))],
])('when /seasons %s the Lab keeps the 2025-26 / 2026-27 toggle', async (_, answerSeasons) => {
  jest.useFakeTimers();
  answerSeasons();
  fetchTargetPreview.mockImplementation(async ({ season }) => {
    if (season === '2026-27') throw refusalNaming('2026-27', '2025-26');
    return season ? { ...defaultRead, season, seasonReason: 'requested' } : defaultRead;
  });
  renderPage();
  await screen.findAllByRole('article');
  composeQualifier();
  await settle();
  const legacyToggle = () =>
    within(screen.getByRole('group', { name: 'Backtest season' }))
      .getAllByRole('button')
      .map((button) => [button.textContent, button.getAttribute('aria-pressed')]);
  expect(legacyToggle()).toEqual([
    ['2025-26', 'true'],
    ['2026-27', 'false'],
  ]);
  expect(fetchTargetPreview).toHaveBeenLastCalledWith(
    expect.not.objectContaining({ season: expect.anything() }),
  );

  fireEvent.click(screen.getByRole('button', { name: '2026-27' }));
  await settle();
  expect(fetchTargetPreview).toHaveBeenLastCalledWith(
    expect.objectContaining({ season: '2026-27' }),
  );
  expect(screen.getByRole('alert')).toHaveTextContent(
    'That season’s data is unavailable. The 2026-27 season is unavailable. Retry backtest',
  );
  expect(screen.getByTestId('location')).toHaveTextContent(/^\/targets$/);
  expect(legacyToggle()).toEqual([
    ['2025-26', 'false'],
    ['2026-27', 'true'],
  ]);

  fireEvent.click(screen.getByRole('button', { name: '2025-26' }));
  await settle();
  expect(fetchTargetPreview).toHaveBeenLastCalledWith(
    expect.objectContaining({ season: '2025-26' }),
  );
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(screen.getByRole('list', { name: 'Backtest summary' })).toBeInTheDocument();
});

// A backend that lists no choices keeps the Lab's own pair, named only when picked.
test.each([
  ['2027-28', unpublishedSeasons, '2025-26'],
  ['2026-27', legacySeasons, undefined],
])(
  'a linked season %s the Lab is not offered says so and reads the default',
  async (linked, seasons, named) => {
    beforeNewSeason();
    fetchSeasons.mockResolvedValue(seasons);
    fetchTargetPreview.mockResolvedValue(defaultRead);
    renderPage(true, `/targets?season=${linked}`);
    await screen.findAllByRole('article');
    composeQualifier();
    await settle();
    expect(screen.getByText(`${linked} isn’t offered, so this is 2025-26 evidence.`)).toBeVisible();
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/targets$/);
    expect(fetchTargetPreview.mock.lastCall[0].season).toBe(named);
  },
);

test('a picked season answered for another season is unavailable, never up to date', async () => {
  beforeNewSeason();
  // A backend deployed before seasons ignores the one named.
  const legacy = { ...preview, season: '2025-26' };
  let answer;
  fetchTargetPreview.mockImplementation(({ season }) =>
    season === '2026-27'
      ? new Promise((resolve) => {
          answer = () => resolve(legacy);
        })
      : Promise.resolve(legacy),
  );
  renderPage();
  await screen.findAllByRole('article');
  composeQualifier();
  await settle();
  expect(labStatus()).toHaveTextContent('Backtest up to date.');

  fireEvent.click(screen.getByRole('button', { name: '2026-27' }));
  // About to be read, then being read: nothing has answered for another season yet.
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  await settle();
  expect(fetchTargetPreview).toHaveBeenLastCalledWith(
    expect.objectContaining({ season: '2026-27' }),
  );
  expect(labStatus()).toHaveTextContent('Reading the season…');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();

  await act(async () => answer());
  expect(labStatus()).toHaveTextContent('Backtest not updated.');
  expect(screen.getByRole('alert')).toHaveTextContent(
    'The 2026-27 Backtest is unavailable: the server answered for 2025-26.',
  );
  expect(screen.queryByRole('list', { name: 'Backtest summary' })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: '2025-26' }));
  await settle();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(labStatus()).toHaveTextContent('Backtest up to date.');
  expect(screen.getByRole('list', { name: 'Backtest summary' })).toBeInTheDocument();
});

test('a backend deployed before the default still labels its fallback and published reads', async () => {
  beforeNewSeason();
  fetchTargetPreview.mockResolvedValue({
    ...preview,
    season: '2025-26',
    seasonReason: 'fallback_no_games',
    today: null,
  });
  renderPage();
  await screen.findAllByRole('article');

  composeQualifier();
  await settle();

  expect(screen.getByText('2026-27 has no games yet, showing 2025-26')).toBeVisible();
  expect(screen.getByText('Lab · Backtest · 2025-26 season · vs OKC')).toBeInTheDocument();
  expect(toggleSeasons()).toEqual([
    ['2026-27', 'false'],
    ['2025-26', 'true'],
    ['2024-25', 'false'],
  ]);

  fetchTargetPreview.mockResolvedValue({
    ...preview,
    season: '2025-26',
    seasonReason: 'published',
  });
  composeQualifier({ percent: '35' });
  await settle();
  expect(screen.getByText('Lab · Backtest · 2025-26 season to date · vs OKC')).toBeInTheDocument();
  expect(screen.queryByText(/has no games yet|default season/)).not.toBeInTheDocument();
});

test('a refusal naming a later published season makes the default season a past one', async () => {
  beforeNewSeason();
  let answer = 'read';
  fetchTargetPreview.mockImplementation(() => {
    if (answer === 'hang') return new Promise(() => {});
    if (answer === 'refuse')
      return Promise.reject(refusalNaming('2025-26', '2026-27', 'grouped_shot_types'));
    return Promise.resolve(defaultRead);
  });
  renderPage();
  await screen.findAllByRole('article');

  composeQualifier();
  await settle();
  expect(screen.getByRole('group', { name: 'OKC opponent context' })).toBeInTheDocument();

  // The named default is refused, and so is the read without it.
  answer = 'refuse';
  composeQualifier({ percent: '35' });
  await settle();
  await settle();
  expect(fetchTargetPreview.mock.calls.slice(1).map(([request]) => request.season)).toStrictEqual([
    '2025-26',
    undefined,
  ]);
  expect(screen.getByRole('alert')).toHaveTextContent('The 2025-26 season is unavailable.');
  expect(screen.getByText(/hidden while the Lab reads another/)).toBeVisible();
  expect(screen.queryByRole('group', { name: 'OKC opponent context' })).not.toBeInTheDocument();
  expect(toggleSeasons()).toEqual([
    ['2026-27', 'false'],
    ['2025-26', 'true'],
    ['2024-25', 'false'],
  ]);

  // Starting the next read takes nothing back.
  answer = 'hang';
  composeQualifier({ percent: '30' });
  await settle();
  expect(labStatus()).toHaveTextContent('Reading the season…');
  expect(screen.getByText(/hidden while the Lab reads another/)).toBeVisible();
});

test('a sample card labels its Backtest with the default season the backend read', async () => {
  fetchTargets.mockResolvedValue([]);
  fetchResolvedTargets.mockResolvedValue({ slateDate: '2026-04-09', entries: [] });
  fetchTargetPreview.mockResolvedValue(defaultRead);
  renderPage(false);

  const samples = await screen.findByRole('region', { name: 'Sample Targets' });
  const [sample] = within(samples).getAllByRole('article');
  await waitFor(() =>
    expect(within(sample).getByRole('region', { name: 'Sample backtest' })).toHaveTextContent(
      'Backtest · 2025-26',
    ),
  );
  expect(within(sample).queryByText(/has no games yet/)).toBeNull();
  expect(sample).not.toHaveTextContent(/has played|default season/);
});

test('each saved card labels its Backtest with the season the backend read', async () => {
  singleRouteOnly();
  fetchTargetBacktest.mockImplementation(async ({ id }) => {
    if (id === 8) throw refusalNaming('2025-26', '2025-26');
    return { ...defaultRead, today: undefined };
  });
  renderPage(false);

  const [defaultCard, unavailableCard] = await screen.findAllByRole('article');
  await waitFor(() =>
    expect(within(defaultCard).getByRole('region', { name: 'Backtest' })).toHaveTextContent(
      'Backtest · 2025-26',
    ),
  );
  expect(defaultCard).not.toHaveTextContent(/has played|default season/);
  expect(within(defaultCard).queryByRole('group', { name: 'Backtest season' })).toBeNull();
  await waitFor(() =>
    expect(within(unavailableCard).getByRole('region', { name: 'Backtest' })).toHaveTextContent(
      'That season’s data is unavailable. The 2025-26 season is unavailable.',
    ),
  );
});

/*
 * On 2026-11-04, with 2026-27 offered beside the 2025-26 Published Season,
 * every Backtest on the page reads 2026-27 as the fits do, and a refused
 * 2026-27 reads the backend's default instead (crf04/statsplus#446).
 */
const inNewSeason = () => {
  jest.useFakeTimers().setSystemTime(new Date('2026-11-04T18:00:00Z'));
  fetchSeasons.mockResolvedValue(unpublishedSeasons);
};
const newSeasonRead = {
  ...preview,
  season: '2026-27',
  seasonReason: 'requested',
  publishedSeason: '2025-26',
};
const previewSeasons = () => fetchTargetPreview.mock.calls.map(([request]) => request.season);

test('the Lab opens on 2026-27, and reads 2025-26 once it is picked', async () => {
  inNewSeason();
  fetchTargetPreview.mockImplementation(async ({ season }) =>
    season === '2026-27' ? newSeasonRead : defaultRead,
  );
  renderPage();
  await screen.findAllByRole('article');
  composeQualifier();
  await settle();

  expect(previewSeasons()).toStrictEqual(['2026-27']);
  expect(toggleSeasons()).toEqual([
    ['2026-27', 'true'],
    ['2025-26', 'false'],
    ['2024-25', 'false'],
  ]);
  expect(screen.getByText('Lab · Backtest · 2026-27 season to date · vs OKC')).toBeInTheDocument();
  expect(screen.getByTestId('location')).toHaveTextContent(/^\/targets$/);
  expect(screen.getByText(/hidden while the Lab reads another/)).toBeVisible();

  fireEvent.click(screen.getByRole('button', { name: '2025-26' }));
  await settle();
  // Picked, it rides the URL and is named on the request.
  expect(previewSeasons()).toStrictEqual(['2026-27', '2025-26']);
  expect(screen.getByTestId('location')).toHaveTextContent('/targets?season=2025-26');
  expect(screen.getByText('Lab · Backtest · 2025-26 · vs OKC')).toBeInTheDocument();
  expect(screen.queryByText(/hidden while the Lab reads another/)).not.toBeInTheDocument();
});

test('the Lab reads nothing, and names no season, until /seasons answers', async () => {
  inNewSeason();
  const seasons = deferred();
  fetchSeasons.mockReturnValue(seasons.promise);
  fetchTargetPreview.mockResolvedValue(newSeasonRead);
  renderPage();
  await screen.findAllByRole('article');
  composeQualifier();
  await settle();

  expect(previewSeasons()).toStrictEqual([]);
  expect(screen.getByText('Lab · Backtest · season to date · vs OKC')).toBeInTheDocument();
  expect(screen.queryByText(/2025-26/)).not.toBeInTheDocument();

  await act(async () => seasons.resolve(unpublishedSeasons));
  await settle();
  expect(previewSeasons()).toStrictEqual(['2026-27']);
  expect(screen.getByText('Lab · Backtest · 2026-27 season to date · vs OKC')).toBeInTheDocument();
});

test('a refused 2026-27 default reads 2025-26 in the Lab and says so', async () => {
  inNewSeason();
  fetchTargetPreview.mockImplementation(async ({ season }) => {
    if (season === '2026-27') throw refusalNaming('2026-27', '2025-26');
    return defaultRead;
  });
  renderPage();
  await screen.findAllByRole('article');
  composeQualifier();
  await settle();
  await settle();

  expect(previewSeasons()).toStrictEqual(['2026-27', undefined]);
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(screen.getByText('2026-27 isn’t offered, so this is 2025-26 evidence.')).toBeVisible();
  expect(screen.getByText('Lab · Backtest · 2025-26 · vs OKC')).toBeInTheDocument();
  expect(screen.getByRole('list', { name: 'Backtest summary' })).toBeInTheDocument();
  expect(labStatus()).toHaveTextContent('Backtest up to date.');

  // Picked again, it is refused plainly, and the way back picks 2025-26.
  fireEvent.click(screen.getByRole('button', { name: '2026-27' }));
  await settle();
  expect(screen.getByTestId('location')).toHaveTextContent('/targets?season=2026-27');
  expect(screen.getByRole('alert').textContent).toBe(
    "2026-27 isn't available yet. CourtAI still reads 2025-26 by default.Show 2025-26",
  );
  fireEvent.click(screen.getByRole('button', { name: 'Show 2025-26' }));
  await settle();
  expect(screen.getByTestId('location')).toHaveTextContent('/targets?season=2025-26');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(screen.getByRole('list', { name: 'Backtest summary' })).toBeInTheDocument();
});

test('picking 2026-27 back from 2025-26 keeps it in the URL when it is refused', async () => {
  inNewSeason();
  let refuse = false;
  fetchTargetPreview.mockImplementation(async ({ season }) => {
    if (refuse && season === '2026-27') throw refusalNaming('2026-27', '2025-26');
    return season === '2026-27' ? newSeasonRead : defaultRead;
  });
  renderPage();
  await screen.findAllByRole('article');
  composeQualifier();
  await settle();
  fireEvent.click(screen.getByRole('button', { name: '2025-26' }));
  await settle();

  refuse = true;
  fireEvent.click(screen.getByRole('button', { name: '2026-27' }));
  await settle();
  await settle();
  expect(previewSeasons()).toStrictEqual(['2026-27', '2025-26', '2026-27']);
  expect(screen.getByTestId('location')).toHaveTextContent('/targets?season=2026-27');
  expect(screen.getByRole('alert').textContent).toBe(
    "2026-27 isn't available yet. CourtAI still reads 2025-26 by default.Show 2025-26",
  );

  fireEvent.click(screen.getByRole('button', { name: 'Show 2025-26' }));
  await settle();
  expect(previewSeasons()).toStrictEqual(['2026-27', '2025-26', '2026-27']);
  expect(screen.getByTestId('location')).toHaveTextContent('/targets?season=2025-26');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(screen.getByText('Lab · Backtest · 2025-26 · vs OKC')).toBeInTheDocument();
});

const cardLabels = () =>
  screen
    .getAllByRole('article')
    .map((article) => within(article).getByRole('region', { name: 'Backtest' }).firstChild);

test('each saved card reads the fits’ 2026-27 Backtest and names it', async () => {
  inNewSeason();
  fetchTargetBacktests.mockImplementation(async ({ season }) =>
    readyBatch(targets, season === '2026-27' ? newSeasonRead : defaultRead),
  );
  renderPage(false);

  await screen.findAllByRole('article');
  await waitFor(() =>
    expect(cardLabels().map((label) => label.textContent)).toEqual([
      'Backtest · 2026-27 season to date',
      'Backtest · 2026-27 season to date',
    ]),
  );
  expect(fetchTargetBacktests.mock.calls.map(([request]) => request.season)).toStrictEqual([
    '2026-27',
  ]);
});

test.each([
  [
    'the batch',
    () =>
      fetchTargetBacktests.mockImplementation(async ({ season }) => {
        if (season) throw seasonRefusalOr(refusalNaming('2026-27', '2025-26'));
        return readyBatch(targets, defaultRead);
      }),
    { batch: ['2026-27', null], single: [] },
  ],
  [
    'a single read',
    () => {
      fetchTargetBacktests.mockImplementation(async () => uncachedBatch(targets));
      fetchTargetBacktest.mockImplementation(async ({ season }) => {
        if (season) throw seasonRefusalOr(refusalNaming('2026-27', '2025-26'));
        return defaultRead;
      });
    },
    {
      batch: ['2026-27'],
      single: [
        [7, '2026-27'],
        [7, undefined],
        [8, '2026-27'],
        [8, undefined],
      ],
    },
  ],
])('%s refusing 2026-27 reads each card’s default Backtest instead', async (_, answer, sent) => {
  inNewSeason();
  answer();
  renderPage(false);

  await screen.findAllByRole('article');
  await waitFor(() =>
    expect(cardLabels().map((label) => label.textContent)).toEqual([
      'Backtest · 2025-26',
      'Backtest · 2025-26',
    ]),
  );
  expect(fetchTargetBacktests.mock.calls.map(([request]) => request.season)).toStrictEqual(
    sent.batch,
  );
  expect(
    fetchTargetBacktest.mock.calls
      .map(([request]) => [request.id, request.season])
      .sort(([a], [b]) => a - b),
  ).toEqual(sent.single);
});

test.each([
  ['answers 2026-27', async () => newSeasonRead, ['2026-27'], 'Backtest · 2026-27 season to date'],
  [
    'refuses 2026-27',
    async ({ season }) => {
      if (season) throw refusalNaming('2026-27', '2025-26');
      return defaultRead;
    },
    ['2026-27', undefined],
    'Backtest · 2025-26',
  ],
])('a sample card reads the page’s season when the backend %s', async (_, read, seasons, label) => {
  inNewSeason();
  fetchTargets.mockResolvedValue([]);
  fetchTargetPreview.mockImplementation(read);
  renderPage(false);

  const samples = await screen.findByRole('region', { name: 'Sample Targets' });
  const [sample] = within(samples).getAllByRole('article');
  await waitFor(() =>
    expect(within(sample).getByRole('region', { name: 'Sample backtest' })).toHaveTextContent(
      label,
    ),
  );
  expect(
    fetchTargetPreview.mock.calls
      .filter(([request]) => request.opponent === 'ORL')
      .map(([request]) => request.season),
  ).toEqual(seasons);
  expect(within(sample).queryByRole('alert')).toBeNull();
});

/*
 * After the Season Cutover /seasons names 2026-27 as its default while the
 * backend's no-season Backtest can still read the Diets' 2025-26, so every
 * Backtest names its season and the resolve keeps naming none
 * (crf04/statsplus#446).
 */
const cutoverChoice = { season: '2026-27', mode: 'published', families: {}, teamGames: null };
const afterCutover = (choices = [cutoverChoice]) => {
  jest.useFakeTimers().setSystemTime(new Date('2026-11-04T18:00:00Z'));
  fetchSeasons.mockResolvedValue({
    seasons: choices.map((choice) => choice.season),
    defaultSeason: '2026-27',
    choices,
  });
};
const readFor = (season) => ({
  ...preview,
  season: season ?? '2025-26',
  seasonReason: season ? 'requested' : 'default',
  publishedSeason: '2026-27',
});
const seasonsSentFor = (opponent) =>
  fetchTargetPreview.mock.calls
    .filter(([request]) => request.opponent === opponent)
    .map(([request]) => request.season);

test('after the cutover each saved card names 2026-27 on the batch and single reads', async () => {
  afterCutover();
  fetchTargetBacktests.mockImplementation(async () => uncachedBatch(targets));
  fetchTargetBacktest.mockImplementation(async ({ season }) => readFor(season));
  renderPage(false);

  await screen.findAllByRole('article');
  await waitFor(() =>
    expect(cardLabels().map((label) => label.textContent)).toEqual([
      'Backtest · 2026-27',
      'Backtest · 2026-27',
    ]),
  );
  expect(fetchTargetBacktests.mock.calls.map(([request]) => request.season)).toStrictEqual([
    '2026-27',
  ]);
  expect(
    fetchTargetBacktest.mock.calls
      .map(([request]) => [request.id, request.season])
      .sort(([a], [b]) => a - b),
  ).toStrictEqual([
    [7, '2026-27'],
    [8, '2026-27'],
  ]);
  expect(fetchResolvedTargets.mock.calls.map(([request]) => request.season)).toStrictEqual([
    undefined,
  ]);
});

test('after the cutover the Lab and a sample card name 2026-27', async () => {
  afterCutover();
  fetchTargets.mockResolvedValue([]);
  fetchTargetPreview.mockImplementation(async ({ season }) => readFor(season));
  renderPage();

  const samples = await screen.findByRole('region', { name: 'Sample Targets' });
  const [sample] = within(samples).getAllByRole('article');
  await waitFor(() =>
    expect(within(sample).getByRole('region', { name: 'Sample backtest' })).toHaveTextContent(
      'Backtest · 2026-27',
    ),
  );
  expect(seasonsSentFor('ORL')).toEqual(['2026-27']);

  composeQualifier();
  await settle();
  expect(seasonsSentFor('OKC')).toEqual(['2026-27']);
  expect(screen.getByText('Lab · Backtest · 2026-27 · vs OKC')).toBeInTheDocument();
});

test('after the cutover a 2025-26 pick names 2025-26, and the cards keep 2026-27', async () => {
  afterCutover([
    cutoverChoice,
    { season: '2025-26', mode: 'retained', families: {}, teamGames: null },
  ]);
  fetchTargetBacktests.mockImplementation(async ({ season }) =>
    readyBatch(targets, readFor(season)),
  );
  fetchTargetPreview.mockImplementation(async ({ season }) => readFor(season));
  renderPage(true, '/targets?season=2025-26');
  await screen.findAllByRole('article');
  composeQualifier();
  await settle();

  expect(seasonsSentFor('OKC')).toEqual(['2025-26']);
  expect(screen.getByText('Lab · Backtest · 2025-26 season · vs OKC')).toBeInTheDocument();
  expect(fetchTargetBacktests.mock.calls.map(([request]) => request.season)).toStrictEqual([
    '2026-27',
  ]);
  expect(cardLabels().map((label) => label.textContent)).toEqual([
    'Backtest · 2026-27',
    'Backtest · 2026-27',
  ]);
});

test('a rate_limited Backtest read shows the backend message on its card, with no reference', async () => {
  jest.useFakeTimers({ advanceTimers: true });
  singleRouteOnly();
  fetchTargetBacktest.mockImplementation(async ({ id }) => {
    if (id === 8)
      throw Object.assign(new Error('Request failed with status code 429'), {
        response: {
          status: 429,
          headers: { 'retry-after': '3', 'x-request-id': '77070cec-3f5e-4b7a-9d0e-5a1c2b3d4e5f' },
          data: {
            error: {
              code: 'rate_limited',
              message: 'Too many requests. Try again in 3 seconds.',
            },
          },
        },
      });
    return { ...defaultRead, today: undefined };
  });
  renderPage(false);

  const [, limitedCard] = await screen.findAllByRole('article');
  await waitFor(() =>
    expect(within(limitedCard).getByRole('region', { name: 'Backtest' })).toHaveTextContent(
      'Too many requests. Try again in 3 seconds.',
    ),
  );
  expect(limitedCard).not.toHaveTextContent('(ref');
  // Never retried on its own, even after the Retry-After interval has passed.
  await act(async () => {
    jest.advanceTimersByTime(10000);
  });
  expect(fetchTargetBacktest).toHaveBeenCalledTimes(2);
});

test('a saved card from a backend deployed before the default keeps its own label', async () => {
  fetchTargetBacktests.mockResolvedValue(
    readyBatch(targets, {
      ...preview,
      season: '2025-26',
      seasonReason: 'published',
      gamesConsidered: { played: 1, kept: 1 },
    }),
  );
  renderPage(false);

  const [card] = await screen.findAllByRole('article');
  await waitFor(() =>
    expect(within(card).getByRole('region', { name: 'Backtest' })).toHaveTextContent(
      'Backtest · 2025-26 season to date',
    ),
  );
  expect(card).not.toHaveTextContent('has played');
});

/*
 * A keystroke never blanks the screen. The result on screen describes the
 * draft it was read for, so once the draft moves on it reads as stale, and
 * stays until the next answer replaces it.
 */
test('a nudged draft keeps the last result on screen, dimmed, until the next one lands', async () => {
  jest.useFakeTimers();
  renderPage();
  await screen.findAllByRole('article');
  composeQualifier();
  await settle();
  const result = screen
    .getByRole('list', { name: 'Backtest summary' })
    .closest('.target-lab-result');
  expect(result).not.toHaveClass('is-stale');

  let publish;
  fetchTargetPreview.mockReturnValue(
    new Promise((resolve) => {
      publish = resolve;
    }),
  );
  fireEvent.keyDown(screen.getByLabelText('Qualifier 1 threshold percent'), { key: 'ArrowRight' });
  // Stale from the edit, before the read has even started — and said aloud,
  // since a dimmed table is silent to a screen reader.
  expect(result).toHaveClass('is-stale');
  expect(labStatus()).toHaveTextContent('Draft changed · reading shortly…');
  expect(fetchTargetPreview).toHaveBeenCalledTimes(1);

  await settle();
  expect(fetchTargetPreview).toHaveBeenCalledTimes(2);
  expect(fetchTargetPreview).toHaveBeenLastCalledWith(
    expect.objectContaining({ qualifiers: [expect.objectContaining({ threshold: 0.41 })] }),
  );
  expect(result).toHaveAttribute('aria-busy', 'true');
  // Announced from outside the busy results, or it would not be announced.
  expect(labStatus()).toHaveTextContent('Reading the season…');
  expect(result).toHaveClass('is-stale');
  expect(summaryItem('Player-games')).toHaveTextContent('1');
  expect(screen.getByRole('list', { name: /oldest to newest/ })).toBeInTheDocument();

  await act(async () => {
    publish({ ...preview, players: [] });
  });
  expect(result).not.toHaveClass('is-stale');
  expect(result).toHaveAttribute('aria-busy', 'false');
  expect(labStatus()).toHaveTextContent('Backtest up to date.');
  expect(summaryItem('Player-games')).toHaveTextContent('0');
  expect(summaryItem('Player-games')).toHaveTextContent('0');
});

/*
 * The Lab is evidence, not a gate. A read the backend refuses says so and
 * leaves the form and Save exactly as they were.
 */
test('a refused read says so and leaves the draft and Save usable', async () => {
  jest.useFakeTimers();
  fetchTargetPreview.mockRejectedValue({
    response: {
      status: 400,
      data: { error: { code: 'invalid_input', message: 'That slice is not evaluable.' } },
    },
  });
  renderPage();
  await screen.findAllByRole('article');

  composeQualifier();
  await settle();

  expect(screen.getByRole('alert')).toHaveTextContent('That slice is not evaluable.');
  // The refusal is the answer to this draft, and is what the status says
  // until the next read replaces it — not that a read is coming.
  expect(labStatus()).toHaveTextContent('Backtest not updated.');
  await settle();
  expect(labStatus()).toHaveTextContent('Backtest not updated.');
  expect(screen.getByLabelText('Qualifier 1 threshold percent')).toHaveValue('40');
  expect(screen.getByText('OKC vs Corner 3 ≥ 40%')).toBeInTheDocument();
  const save = screen.getByRole('button', { name: 'Save Target' });
  expect(save).toBeEnabled();

  // An edit after a refusal is read again, and recovers.
  fetchTargetPreview.mockResolvedValue(preview);
  fireEvent.keyDown(screen.getByLabelText('Qualifier 1 threshold percent'), { key: 'ArrowRight' });
  expect(labStatus()).toHaveTextContent('Backtest not updated.');
  await settle();
  expect(fetchTargetPreview).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(labStatus()).toHaveTextContent('Backtest up to date.');
  expect(summaryItem('Player-games')).toHaveTextContent('1');

  await act(async () => {
    fireEvent.click(save);
  });
  expect(createTarget).toHaveBeenCalledWith(
    expect.objectContaining({ qualifiers: [expect.objectContaining({ threshold: 0.41 })] }),
  );
  expect(screen.getByTestId('location')).toHaveTextContent(/^\/targets\/9$/);
});

/*
 * Tuning is a series of small moves: one whole percent either way, from the
 * steppers or the arrow keys, clamped to the share range and keeping whatever
 * decimal was typed.
 */
test('the arrow keys move a threshold by one percent', async () => {
  renderPage();
  await screen.findAllByRole('article');
  const threshold = screen.getByLabelText('Qualifier 1 threshold percent');

  composeQualifier();
  fireEvent.keyDown(threshold, { key: 'ArrowRight' });
  expect(threshold).toHaveValue('41');
  // The title follows the nudge, as it follows typing.
  expect(screen.getByText('OKC vs Corner 3 ≥ 41%')).toBeInTheDocument();
  fireEvent.keyDown(threshold, { key: 'ArrowLeft' });
  fireEvent.keyDown(threshold, { key: 'ArrowLeft' });
  expect(threshold).toHaveValue('39');

  fireEvent.keyDown(threshold, { key: 'ArrowUp' });
  expect(threshold).toHaveValue('40');
  fireEvent.keyDown(threshold, { key: 'ArrowDown' });
  fireEvent.keyDown(threshold, { key: 'ArrowDown' });
  expect(threshold).toHaveValue('38');

  // A decimal keeps its decimal; the upper bound holds; a blank field starts at zero.
  fireEvent.change(threshold, { target: { value: '40.5' } });
  fireEvent.keyDown(threshold, { key: 'ArrowRight' });
  expect(threshold).toHaveValue('41.5');
  for (let step = 0; step < 100; step += 1) fireEvent.keyDown(threshold, { key: 'ArrowRight' });
  expect(threshold).toHaveValue('100');
  fireEvent.change(threshold, { target: { value: '0' } });
  fireEvent.keyDown(threshold, { key: 'ArrowUp' });
  expect(threshold).toHaveValue('1');
});

test('the collection opens a compact dialog and resets its draft after dismissal', async () => {
  renderPage(false);
  expect(await screen.findByText('1 Target active today')).toBeVisible();
  expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
  expect(screen.queryByLabelText('Opponent')).not.toBeInTheDocument();
  const trigger = screen.getByRole('button', { name: '+ New Target' });
  trigger.focus();
  fireEvent.click(trigger);
  const dialog = await screen.findByRole('dialog', { name: 'New Target' });
  expect(within(dialog).getByLabelText('Opponent')).toBeVisible();

  fireEvent.change(within(dialog).getByLabelText('Opponent'), { target: { value: 'BOS' } });
  fireEvent.change(within(dialog).getByLabelText('Qualifier 1 threshold percent'), {
    target: { value: '40' },
  });
  await act(async () => {
    await userEvent.keyboard('{Escape}');
  });
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(trigger).toHaveFocus();

  fireEvent.click(trigger);
  const reopened = await screen.findByRole('dialog', { name: 'New Target' });
  expect(within(reopened).getByLabelText('Opponent')).toHaveValue('ATL');
  expect(within(reopened).getByLabelText('Qualifier 1 threshold percent')).toHaveAttribute(
    'aria-valuetext',
    'Choose a threshold',
  );
  fireEvent.click(within(reopened).getByRole('button', { name: 'Cancel' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
});

test('cards state tonight’s fits as pills and keep criteria and logs read-only', async () => {
  renderPage(false);
  const card = await screen.findByRole('article', { name: targets[0].title });
  expect(await within(card).findByRole('link', { name: /LAL @ OKC/ })).toHaveAttribute(
    'href',
    '/matchups/0022500584',
  );
  expect(within(card).getByRole('link', { name: 'View Details / Edit' })).toHaveAttribute(
    'href',
    '/targets/7',
  );
  expect(within(card).getByRole('listitem')).toHaveTextContent('44%');
  expect(within(card).getByRole('listitem')).toHaveTextContent('25.4 PPG');
  expect(within(card).queryByRole('spinbutton')).not.toBeInTheDocument();
  expect(within(card).queryByRole('table')).not.toBeInTheDocument();
});

test('without the batch route, Backtests start BACKTEST_CONCURRENCY reads at once and refill the queue when one settles', async () => {
  singleRouteOnly();
  expect(BACKTEST_CONCURRENCY).toBe(4);
  fetchTargets.mockResolvedValue(queuedTargets.slice(0, BACKTEST_CONCURRENCY + 1));
  const reads = new Map(
    queuedTargets.slice(0, BACKTEST_CONCURRENCY + 1).map((target) => [target.id, deferred()]),
  );
  fetchTargetBacktest.mockImplementation(({ id }) => reads.get(id).promise);
  renderPage(false);

  // Exactly the concurrency limit fires up front — proving the cap is
  // respected — while the extra queued card waits its turn.
  await waitFor(() => expect(fetchTargetBacktest).toHaveBeenCalledTimes(BACKTEST_CONCURRENCY));
  expect(fetchTargetBacktest.mock.calls.map(([request]) => request.id)).toEqual([7, 8, 10, 11]);
  expect(
    screen.queryByRole('article', { name: queuedTargets[BACKTEST_CONCURRENCY].title }),
  ).toBeInTheDocument();
  expect(fetchTargetBacktest).not.toHaveBeenCalledWith(
    expect.objectContaining({ id: queuedTargets[BACKTEST_CONCURRENCY].id }),
  );

  await act(async () => reads.get(8).resolve(preview));
  await waitFor(() => expect(fetchTargetBacktest).toHaveBeenCalledTimes(BACKTEST_CONCURRENCY + 1));
  expect(fetchTargetBacktest.mock.calls.map(([request]) => request.id)).toEqual([7, 8, 10, 11, 12]);
  expect(screen.getAllByRole('list', { name: 'Backtest summary' })).toHaveLength(1);
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
});

test('a failed Backtest frees a slot for every queued card', async () => {
  singleRouteOnly();
  fetchTargets.mockResolvedValue(queuedTargets);
  const reads = new Map(queuedTargets.map((target) => [target.id, deferred()]));
  fetchTargetBacktest.mockImplementation(({ id }) => reads.get(id).promise);
  renderPage(false);

  await waitFor(() => expect(fetchTargetBacktest).toHaveBeenCalledTimes(BACKTEST_CONCURRENCY));
  await act(async () => reads.get(7).reject(new Error('failed 7')));
  await waitFor(() => expect(fetchTargetBacktest).toHaveBeenCalledTimes(BACKTEST_CONCURRENCY + 1));
  await act(async () => reads.get(8).reject(new Error('failed 8')));
  await waitFor(() => expect(fetchTargetBacktest).toHaveBeenCalledTimes(BACKTEST_CONCURRENCY + 2));

  expect(fetchTargetBacktest.mock.calls.map(([request]) => request.id)).toEqual([
    7, 8, 10, 11, 12, 13,
  ]);
  expect(await screen.findByText('failed 7')).toBeVisible();
  expect(await screen.findByText('failed 8')).toBeVisible();

  await act(async () => {
    reads.get(12).resolve(preview);
    reads.get(13).resolve(preview);
  });
  expect(await screen.findAllByRole('list', { name: 'Backtest summary' })).toHaveLength(2);
});

test('unavailable pools are explicit, while idle Targets do not count as active', async () => {
  fetchResolvedTargets.mockResolvedValue({
    ...resolution,
    entries: [
      { ...resolution.entries[0], availability: { status: 'unavailable' }, players: [] },
      resolution.entries[1],
    ],
  });
  renderPage(false);
  expect(await screen.findByText('pool unavailable')).toBeVisible();
  expect(screen.queryByText('nobody meets every Qualifier')).not.toBeInTheDocument();
  expect(screen.getByText('1 Target active today')).toBeVisible();
});

test('no active Targets says so without calling an unresolved read zero', async () => {
  fetchResolvedTargets.mockResolvedValue({ ...resolution, entries: [resolution.entries[1]] });
  renderPage(false);
  expect(await screen.findByText('No Targets active today')).toBeVisible();
});

test('a fit pill shows the player’s Position beside his name, and none when he has none', async () => {
  fetchResolvedTargets.mockResolvedValue({
    ...resolution,
    entries: [
      {
        ...resolution.entries[0],
        players: [
          { ...resolution.entries[0].players[0], position: 'Wing' },
          { ...resolution.entries[0].players[0], canonicalId: 9, name: 'Unlisted', position: null },
        ],
      },
      resolution.entries[1],
    ],
  });
  renderPage(false);
  const card = await screen.findByRole('article', { name: targets[0].title });
  const pills = await within(card).findAllByRole('listitem');
  expect(pills[0]).toHaveTextContent(/^LeBron JamesWing · Corner 3 44%/);
  expect(pills[1]).toHaveTextContent(/^Unlisted · Corner 3 44%/);
});

test('a fit pill with no Qualifier shares (a Position-only Target) has a single separator', async () => {
  fetchResolvedTargets.mockResolvedValue({
    ...resolution,
    entries: [
      {
        ...resolution.entries[0],
        players: [{ ...resolution.entries[0].players[0], position: 'Wing', shares: [] }],
      },
      resolution.entries[1],
    ],
  });
  renderPage(false);
  const card = await screen.findByRole('article', { name: targets[0].title });
  const [pill] = await within(card).findAllByRole('listitem');
  expect(pill.textContent).not.toContain('· ·');
  expect(pill).toHaveTextContent(/^LeBron JamesWing · [\d.]+ [A-Z0-9%/]+$/);
});

test('thin evidence stays visible as a dashed fit pill', async () => {
  fetchResolvedTargets.mockResolvedValue({
    ...resolution,
    entries: [
      { ...resolution.entries[0], players: [{ ...resolution.entries[0].players[0], thin: true }] },
    ],
  });
  renderPage(false);
  expect(await screen.findByText(/thin evidence/)).toBeVisible();
  expect(screen.getByText('LeBron James').closest('li')).toHaveClass('is-thin');
});

test('signing out aborts active reads and leaves queued cards untouched', async () => {
  singleRouteOnly();
  fetchTargets.mockResolvedValue(queuedTargets.slice(0, BACKTEST_CONCURRENCY + 1));
  const reads = new Map(
    queuedTargets.slice(0, BACKTEST_CONCURRENCY + 1).map((target) => [target.id, deferred()]),
  );
  fetchTargetBacktest.mockImplementation(({ id }) => reads.get(id).promise);
  const view = renderPage(false);
  await waitFor(() => expect(fetchTargetBacktest).toHaveBeenCalledTimes(BACKTEST_CONCURRENCY));
  const signals = fetchTargetBacktest.mock.calls.map(([request]) => request.signal);

  auth.isAuthenticated = false;
  await act(async () => {
    view.rerender(
      <MemoryRouter initialEntries={['/targets']}>
        <TargetsPage />
        <LocationProbe />
      </MemoryRouter>,
    );
  });

  expect(signals.every((signal) => signal.aborted)).toBe(true);
  expect(
    await screen.findByRole('heading', { name: 'Sign in to view your Targets' }),
  ).toBeVisible();
  await act(async () => {
    for (const read of reads.values()) read.resolve(preview);
  });
  // The queued card beyond the concurrency limit was never touched either.
  expect(fetchTargetBacktest).toHaveBeenCalledTimes(BACKTEST_CONCURRENCY);
  expect(screen.queryByRole('article')).not.toBeInTheDocument();
});

test('late old reads cannot overwrite a fresh authenticated read after sign-in', async () => {
  singleRouteOnly();
  const oldReads = [deferred(), deferred()];
  const freshReads = [deferred(), deferred()];
  const freshBacktest = {
    ...preview,
    players: [
      {
        ...preview.players[0],
        games: [
          ...preview.players[0].games,
          { gameDate: '2026-01-13', stats: { PTS: 29, '3PM': 3 } },
        ],
      },
    ],
  };
  const reads = [...oldReads, ...freshReads];
  let nextRead = 0;
  fetchTargetBacktest.mockImplementation(() => reads[nextRead++].promise);
  const view = renderPage(false);

  await waitFor(() => expect(fetchTargetBacktest).toHaveBeenCalledTimes(2));
  const oldSignals = fetchTargetBacktest.mock.calls.map(([request]) => request.signal);

  auth.isAuthenticated = false;
  await act(async () => {
    view.rerender(
      <MemoryRouter initialEntries={['/targets']}>
        <TargetsPage />
        <LocationProbe />
      </MemoryRouter>,
    );
  });
  expect(
    await screen.findByRole('heading', { name: 'Sign in to view your Targets' }),
  ).toBeVisible();
  expect(oldSignals.every((signal) => signal.aborted)).toBe(true);

  auth.isAuthenticated = true;
  await act(async () => {
    view.rerender(
      <MemoryRouter initialEntries={['/targets']}>
        <TargetsPage />
        <LocationProbe />
      </MemoryRouter>,
    );
  });
  await waitFor(() => expect(fetchTargetBacktest).toHaveBeenCalledTimes(4));

  await act(async () => {
    freshReads[0].resolve(freshBacktest);
    freshReads[1].resolve(freshBacktest);
  });
  const firstCard = await screen.findByRole('article', { name: targets[0].title });
  const secondCard = screen.getByRole('article', { name: targets[1].title });
  expect(
    within(within(firstCard).getByRole('list', { name: 'Backtest summary' })).getByRole(
      'listitem',
      {
        name: 'Player-games',
      },
    ),
  ).toHaveTextContent(/2\s*player-games/);
  expect(
    within(within(secondCard).getByRole('list', { name: 'Backtest summary' })).getByRole(
      'listitem',
      { name: 'Player-games' },
    ),
  ).toHaveTextContent(/2\s*player-games/);

  await act(async () => {
    oldReads[0].resolve(preview);
    oldReads[1].reject(new Error('stale old failure'));
  });
  expect(
    within(within(firstCard).getByRole('list', { name: 'Backtest summary' })).getByRole(
      'listitem',
      {
        name: 'Player-games',
      },
    ),
  ).toHaveTextContent(/2\s*player-games/);
  expect(screen.queryByText('stale old failure')).not.toBeInTheDocument();
});

test('unmounting the list aborts every active read and never starts the queue', async () => {
  singleRouteOnly();
  fetchTargets.mockResolvedValue(queuedTargets.slice(0, BACKTEST_CONCURRENCY + 1));
  const reads = new Map(
    queuedTargets.slice(0, BACKTEST_CONCURRENCY + 1).map((target) => [target.id, deferred()]),
  );
  fetchTargetBacktest.mockImplementation(({ id }) => reads.get(id).promise);
  const view = renderPage(false);

  await waitFor(() => expect(fetchTargetBacktest).toHaveBeenCalledTimes(BACKTEST_CONCURRENCY));
  const signals = fetchTargetBacktest.mock.calls.map(([request]) => request.signal);
  view.unmount();

  expect(signals.every((signal) => signal.aborted)).toBe(true);
  await act(async () => {
    for (const read of reads.values()) read.resolve(preview);
  });
  expect(fetchTargetBacktest).toHaveBeenCalledTimes(BACKTEST_CONCURRENCY);
});

test('saved cards show their Condition as a read-only chip', async () => {
  fetchTargets.mockResolvedValue([
    {
      ...targets[0],
      conditions: {
        defender: { playerId: 27, comparator: 'under', minutes: 8 },
        from: null,
        to: null,
      },
    },
  ]);
  fetchSeasonMinutes.mockResolvedValue({
    season: '2025-26',
    players: [{ playerId: 27, name: 'Rudy Gobert', averageMinutes: 32, gamesPlayed: 60 }],
  });
  const { container } = renderPage(false);
  await screen.findByText(/Rudy Gobert under/);
  expect(container.querySelector('.target-condition-chip')).toHaveTextContent(
    'Rudy Gobert under 8 min (sat out = 0)',
  );
  expect(screen.queryByLabelText('Defender')).not.toBeInTheDocument();
});

test('fit shares are labelled with the resolved criteria when the list read differs', async () => {
  fetchResolvedTargets.mockResolvedValue({
    ...resolution,
    entries: [
      {
        ...resolution.entries[0],
        target: {
          ...targets[0],
          qualifiers: [{ ...targets[0].qualifiers[0], sliceKey: 'Restricted Area' }],
        },
      },
    ],
  });
  renderPage(false);
  const fits = await screen.findByRole('region', { name: 'Playing tonight' });
  expect(within(fits).getByRole('listitem')).toHaveTextContent('Restricted area 44%');
  expect(within(fits).getByRole('listitem')).not.toHaveTextContent('Corner 3');
});

test('list cards read each Target’s persisted columns and grading independently', async () => {
  auth.currentUser = { uid: 'list-stat-reader' };
  fetchTargets.mockResolvedValue([
    { ...targets[0], statPreferences: { columns: ['PTS', 'PTS/36'], gradedBy: 'PTS/36' } },
    targets[1],
  ]);
  fetchTargetBacktests.mockResolvedValue(readyBatch(targets, preview));
  renderPage(false);
  const first = await screen.findByRole('article', { name: targets[0].title });
  expect(await within(first).findByRole('list', { name: /graded by PTS\/36/ })).toBeVisible();
  const summary = within(first).getByRole('list', { name: 'Backtest summary' });
  expect(within(summary).getByRole('listitem', { name: 'PTS', exact: true })).toBeVisible();
  expect(within(summary).getByRole('listitem', { name: 'PTS/36', exact: true })).toBeVisible();
  expect(
    within(summary).queryByRole('listitem', { name: '3PM', exact: true }),
  ).not.toBeInTheDocument();
  const second = screen.getByRole('article', { name: targets[1].title });
  expect(await within(second).findByRole('list', { name: /graded by PTS margin/ })).toBeVisible();
});

test('a composer’s stat choice is saved only with the new Target', async () => {
  auth.currentUser = { uid: 'composer-stat-reader' };
  jest.useFakeTimers();
  renderPage();
  await screen.findAllByRole('article');
  composeQualifier();
  await settle();
  fireEvent.click(screen.getByRole('button', { name: 'stats ▾' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'PTS/36' }));
  fireEvent.click(screen.getByRole('button', { name: /^PTS\/36 / }));
  expect(createTarget).not.toHaveBeenCalled();
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Save Target' })));
  expect(createTarget).toHaveBeenCalledWith(
    expect.objectContaining({
      statPreferences: { columns: ['PTS', '3PM', 'PTS/36'], gradedBy: 'PTS/36' },
    }),
  );
});

test('a pending resolution states that today is being read rather than unavailable', async () => {
  fetchResolvedTargets.mockImplementation(() => new Promise(() => {}));
  renderPage(false);
  const card = await screen.findByRole('article', { name: targets[0].title });
  expect(within(card).getByText('Reading today’s activity…')).toBeVisible();
  expect(within(card).queryByText('Today’s activity unavailable')).not.toBeInTheDocument();
});

test('one page shares one roster read across same-opponent chips, then releases it', async () => {
  const conditioned = {
    ...targets[0],
    conditions: {
      defender: { playerId: 27, comparator: 'under', minutes: 8 },
      from: null,
      to: null,
    },
  };
  fetchTargets.mockResolvedValue([
    conditioned,
    { ...conditioned, id: 88, title: 'Another same-opponent Target' },
  ]);
  fetchTargetBacktests.mockResolvedValue(
    readyBatch([conditioned, { id: 88 }], {
      ...preview,
      target: conditioned,
      gamesConsidered: { kept: 3, played: 10 },
    }),
  );
  fetchSeasonMinutes.mockResolvedValue({
    season: '2025-26',
    players: [{ playerId: 27, name: 'Rudy Gobert', averageMinutes: 32, gamesPlayed: 60 }],
  });
  const page = renderPage(false);
  const chips = (container) => container.querySelectorAll('.target-condition-chip');
  await waitFor(() => expect(screen.getAllByText(/Rudy Gobert under/)).toHaveLength(2));
  expect(chips(page.container)).toHaveLength(2);
  expect(fetchSeasonMinutes).toHaveBeenCalledTimes(1);
  page.unmount();
  const next = renderPage(false);
  await waitFor(() => expect(screen.getAllByText(/Rudy Gobert under/)).toHaveLength(2));
  expect(chips(next.container)).toHaveLength(2);
  expect(fetchSeasonMinutes).toHaveBeenCalledTimes(2);
});

test('leaving a page aborts its shared in-flight roster request', async () => {
  fetchTargets.mockResolvedValue([
    {
      ...targets[0],
      conditions: {
        defender: { playerId: 27, comparator: 'under', minutes: 8 },
        from: null,
        to: null,
      },
    },
  ]);
  fetchSeasonMinutes.mockImplementationOnce(() => new Promise(() => {}));
  const page = renderPage(false);
  await waitFor(() => expect(fetchSeasonMinutes).toHaveBeenCalledTimes(1));
  const signal = fetchSeasonMinutes.mock.calls[0][0].signal;
  expect(signal.aborted).toBe(false);
  page.unmount();
  expect(signal.aborted).toBe(true);
});

// Opponent transport is exercised in its own API/hook tests.
jest.mock('./opponentContextApi', () => ({
  ...jest.requireActual('./opponentContextApi'),
  fetchOpponentProfile: () => new Promise(() => {}),
}));

/*
 * Settling one card's Backtest re-renders TargetsPageContent, which used to
 * re-render every card and recompute every already-ready TargetRecord along
 * with it. Memoizing the card should skip the cards whose own read did not
 * change.
 */
test('settling one Backtest does not re-render cards whose own Backtest already finished', async () => {
  singleRouteOnly();
  fetchTargets.mockResolvedValue(queuedTargets);
  const reads = new Map(queuedTargets.map((target) => [target.id, deferred()]));
  fetchTargetBacktest.mockImplementation(({ id }) => reads.get(id).promise);
  renderPage(false);

  await waitFor(() => expect(fetchTargetBacktest).toHaveBeenCalledTimes(BACKTEST_CONCURRENCY));
  await act(async () => reads.get(7).resolve(preview));
  await waitFor(() =>
    expect(screen.getAllByRole('list', { name: 'Backtest summary' })).toHaveLength(1),
  );
  await act(async () => reads.get(8).resolve(preview));
  await waitFor(() =>
    expect(screen.getAllByRole('list', { name: 'Backtest summary' })).toHaveLength(2),
  );
  TargetRecord.mockClear();

  await act(async () => reads.get(10).resolve(preview));
  await waitFor(() =>
    expect(screen.getAllByRole('list', { name: 'Backtest summary' })).toHaveLength(3),
  );

  // Only the newly ready card's TargetRecord renders. Without the memo, the
  // two already-settled cards would render theirs again too, for three.
  expect(TargetRecord).toHaveBeenCalledTimes(1);
});

/*
 * TargetDetailPage already keeps the previous read on screen while it
 * reloads by passing keepPrevious; the list page did not. This pins that the
 * list's own read is asked to do the same, so a revisit does not blank the
 * page for what will very likely be the same list again.
 */
test('the list read is asked to keep the previous list on screen while it reloads', async () => {
  renderPage(false);
  await screen.findAllByRole('article');
  expect(useTargets).toHaveBeenCalledWith(expect.objectContaining({ keepPrevious: true }));
});

/*
 * The revisit cache is the fix for "every visit refetches every Backtest":
 * a second mount within the 30 s window should read the cache rather than
 * re-scanning the league, and a Target write should bust that cache so the
 * next revisit is honest again.
 */
test('without the batch route, a revisit reuses each Backtest, and a Target write busts it', async () => {
  singleRouteOnly();
  auth.currentUser = { uid: 'revisit-reader' };
  fetchTargetBacktest.mockResolvedValue(preview);

  const first = renderPage(false);
  await waitFor(() => expect(fetchTargetBacktest).toHaveBeenCalledTimes(2));
  first.unmount();

  const second = renderPage(false);
  await screen.findAllByRole('list', { name: 'Backtest summary' });
  expect(fetchTargetBacktest).toHaveBeenCalledTimes(2);
  second.unmount();

  invalidateTargetResolutions();
  renderPage(false);
  await waitFor(() => expect(fetchTargetBacktest).toHaveBeenCalledTimes(4));
});

/*
 * The batch route answers every card at once: one request for the list, not
 * one per Target queued BACKTEST_CONCURRENCY at a time.
 */
test('the list reads every Backtest with one batch request rather than one per Target', async () => {
  fetchTargets.mockResolvedValue(queuedTargets);
  fetchTargetBacktests.mockResolvedValue(readyBatch(queuedTargets, preview));
  renderPage(false);
  expect(await screen.findAllByRole('list', { name: 'Backtest summary' })).toHaveLength(
    queuedTargets.length,
  );
  expect(fetchTargetBacktests).toHaveBeenCalledTimes(1);
  expect(fetchTargetBacktest).not.toHaveBeenCalled();
});

test('a batch error item fails only its own card, and a Target the batch omits says so', async () => {
  fetchTargets.mockResolvedValue(queuedTargets.slice(0, 3));
  fetchTargetBacktests.mockResolvedValue([
    { targetId: 7, status: 'error', error: 'This Backtest is unavailable.' },
    { targetId: 8, status: 'ready', backtest: preview },
  ]);
  renderPage(false);
  const failed = await screen.findByRole('article', { name: targets[0].title });
  expect(await within(failed).findByText('This Backtest is unavailable.')).toBeVisible();
  expect(within(failed).queryByRole('list', { name: 'Backtest summary' })).not.toBeInTheDocument();
  const ready = screen.getByRole('article', { name: targets[1].title });
  expect(within(ready).getByRole('list', { name: 'Backtest summary' })).toBeVisible();
  const omitted = screen.getByRole('article', { name: queuedTargets[2].title });
  expect(within(omitted).getByText('Unable to read this Backtest.')).toBeVisible();
  expect(fetchTargetBacktest).not.toHaveBeenCalled();
});

test('while the batch is in flight every card says it is reading the season', async () => {
  renderPage(false);
  const card = await screen.findByRole('article', { name: targets[0].title });
  await waitFor(() => expect(fetchTargetBacktests).toHaveBeenCalledTimes(1));
  expect(within(card).getByText('Reading the season…')).toBeVisible();
});

test.each([404, 405])(
  'a %s from the batch route falls back to the per-Target queue',
  async (status) => {
    singleRouteOnly(status);
    fetchTargets.mockResolvedValue(queuedTargets);
    fetchTargetBacktest.mockResolvedValue(preview);
    renderPage(false);
    expect(await screen.findAllByRole('list', { name: 'Backtest summary' })).toHaveLength(
      queuedTargets.length,
    );
    expect(fetchTargetBacktests).toHaveBeenCalledTimes(1);
    expect(fetchTargetBacktest.mock.calls.map(([request]) => request.id)).toEqual(
      queuedTargets.map((target) => target.id),
    );
  },
);

test('any other batch failure shows each card its error without falling back', async () => {
  fetchTargetBacktests.mockRejectedValue(
    Object.assign(new Error('Request failed with status code 503'), {
      response: {
        status: 503,
        data: { error: { code: 'publication_unavailable', message: 'Backtests are unavailable.' } },
      },
    }),
  );
  renderPage(false);
  expect(await screen.findAllByText('Backtests are unavailable.')).toHaveLength(targets.length);
  expect(fetchTargetBacktest).not.toHaveBeenCalled();
});

test('leaving the list aborts the batch read and ignores its late answer', async () => {
  const batch = deferred();
  fetchTargetBacktests.mockReturnValue(batch.promise);
  const view = renderPage(false);
  await waitFor(() => expect(fetchTargetBacktests).toHaveBeenCalledTimes(1));
  const [{ signal }] = fetchTargetBacktests.mock.calls[0];
  view.unmount();
  expect(signal.aborted).toBe(true);
  await act(async () => batch.reject(routeAbsent(404)));
  expect(fetchTargetBacktest).not.toHaveBeenCalled();
});

test('a revisit within the cache window reuses the batch, and a Target write busts it', async () => {
  auth.currentUser = { uid: 'batch-revisit-reader' };
  fetchTargetBacktests.mockResolvedValue(readyBatch(targets, preview));

  const first = renderPage(false);
  expect(await screen.findAllByRole('list', { name: 'Backtest summary' })).toHaveLength(2);
  first.unmount();

  const second = renderPage(false);
  expect(await screen.findAllByRole('list', { name: 'Backtest summary' })).toHaveLength(2);
  expect(fetchTargetBacktests).toHaveBeenCalledTimes(1);
  second.unmount();

  invalidateTargetResolutions();
  renderPage(false);
  await waitFor(() => expect(fetchTargetBacktests).toHaveBeenCalledTimes(2));
  expect(fetchTargetBacktest).not.toHaveBeenCalled();
});

test('a batch that was in flight across a Target write is shown but never revisited', async () => {
  auth.currentUser = { uid: 'batch-fence-reader' };
  const stale = deferred();
  fetchTargetBacktests
    .mockReturnValueOnce(stale.promise)
    .mockResolvedValue(readyBatch(targets, preview));
  const first = renderPage(false);
  await waitFor(() => expect(fetchTargetBacktests).toHaveBeenCalledTimes(1));
  invalidateTargetResolutions();
  await act(async () => stale.resolve(readyBatch(targets, preview)));
  expect(await screen.findAllByRole('list', { name: 'Backtest summary' })).toHaveLength(2);
  first.unmount();

  renderPage(false);
  await waitFor(() => expect(fetchTargetBacktests).toHaveBeenCalledTimes(2));
});

test('a changed Target list is not served a cached batch that predates it', async () => {
  auth.currentUser = { uid: 'batch-list-reader' };
  fetchTargetBacktests.mockResolvedValue(readyBatch(targets, preview));
  const first = renderPage(false);
  expect(await screen.findAllByRole('list', { name: 'Backtest summary' })).toHaveLength(2);
  first.unmount();

  fetchTargets.mockResolvedValue(queuedTargets.slice(0, 3));
  fetchTargetBacktests.mockResolvedValue(readyBatch(queuedTargets.slice(0, 3), preview));
  renderPage(false);
  expect(await screen.findAllByRole('list', { name: 'Backtest summary' })).toHaveLength(3);
  expect(fetchTargetBacktests).toHaveBeenCalledTimes(2);
});

/*
 * The batch serves only what the backend has cached. Every uncached Target is
 * read through the single route, BACKTEST_CONCURRENCY at a time, as before.
 */
test('a batch with two hits and three misses reads exactly the three misses singly', async () => {
  const listed = queuedTargets.slice(0, 5);
  fetchTargets.mockResolvedValue(listed);
  fetchTargetBacktests.mockResolvedValue([
    ...readyBatch(listed.slice(0, 2), preview),
    ...uncachedBatch(listed.slice(2)),
  ]);
  const reads = new Map(listed.slice(2).map((target) => [target.id, deferred()]));
  fetchTargetBacktest.mockImplementation(({ id }) => reads.get(id).promise);
  renderPage(false);

  expect(await screen.findAllByRole('list', { name: 'Backtest summary' })).toHaveLength(2);
  await waitFor(() => expect(fetchTargetBacktest).toHaveBeenCalledTimes(3));
  expect(fetchTargetBacktest.mock.calls.map(([request]) => request.id)).toEqual([10, 11, 12]);
  const pending = screen.getByRole('article', { name: queuedTargets[2].title });
  expect(within(pending).getByText('Reading the season…')).toBeVisible();

  await act(async () => {
    for (const read of reads.values()) read.resolve(preview);
  });
  expect(await screen.findAllByRole('list', { name: 'Backtest summary' })).toHaveLength(5);
  expect(fetchTargetBacktests).toHaveBeenCalledTimes(1);
  expect(fetchTargetBacktest).toHaveBeenCalledTimes(3);
});

test('an all-uncached batch queues every Target BACKTEST_CONCURRENCY at a time', async () => {
  fetchTargets.mockResolvedValue(queuedTargets);
  fetchTargetBacktests.mockResolvedValue(uncachedBatch(queuedTargets));
  const reads = new Map(queuedTargets.map((target) => [target.id, deferred()]));
  fetchTargetBacktest.mockImplementation(({ id }) => reads.get(id).promise);
  renderPage(false);

  await waitFor(() => expect(fetchTargetBacktest).toHaveBeenCalledTimes(BACKTEST_CONCURRENCY));
  expect(fetchTargetBacktest.mock.calls.map(([request]) => request.id)).toEqual([7, 8, 10, 11]);
  await act(async () => reads.get(8).reject(new Error('failed 8')));
  await waitFor(() => expect(fetchTargetBacktest).toHaveBeenCalledTimes(BACKTEST_CONCURRENCY + 1));
  await act(async () => reads.get(7).resolve(preview));
  await waitFor(() => expect(fetchTargetBacktest).toHaveBeenCalledTimes(BACKTEST_CONCURRENCY + 2));
  expect(fetchTargetBacktest.mock.calls.map(([request]) => request.id)).toEqual([
    7, 8, 10, 11, 12, 13,
  ]);
  expect(await screen.findByText('failed 8')).toBeVisible();
  expect(screen.getAllByRole('list', { name: 'Backtest summary' })).toHaveLength(1);
});

test('a revisit reuses the combined hits and single reads with no request at all', async () => {
  auth.currentUser = { uid: 'combined-revisit-reader' };
  fetchTargetBacktests.mockResolvedValue([
    ...readyBatch([targets[0]], preview),
    ...uncachedBatch([targets[1]]),
  ]);
  fetchTargetBacktest.mockResolvedValue(preview);
  const first = renderPage(false);
  expect(await screen.findAllByRole('list', { name: 'Backtest summary' })).toHaveLength(2);
  first.unmount();

  const second = renderPage(false);
  expect(await screen.findAllByRole('list', { name: 'Backtest summary' })).toHaveLength(2);
  expect(fetchTargetBacktests).toHaveBeenCalledTimes(1);
  expect(fetchTargetBacktest).toHaveBeenCalledTimes(1);
  second.unmount();

  invalidateTargetResolutions();
  renderPage(false);
  await waitFor(() => expect(fetchTargetBacktest).toHaveBeenCalledTimes(2));
  expect(fetchTargetBacktests).toHaveBeenCalledTimes(2);
});

test('a Target write during the single reads keeps the list from being revisited', async () => {
  auth.currentUser = { uid: 'combined-fence-reader' };
  fetchTargetBacktests.mockResolvedValue(uncachedBatch(targets));
  const reads = [deferred(), deferred()];
  let next = 0;
  fetchTargetBacktest.mockImplementation(() => reads[next++]?.promise ?? Promise.resolve(preview));
  const first = renderPage(false);
  await waitFor(() => expect(fetchTargetBacktest).toHaveBeenCalledTimes(2));
  invalidateTargetResolutions();
  await act(async () => {
    for (const read of reads) read.resolve(preview);
  });
  expect(await screen.findAllByRole('list', { name: 'Backtest summary' })).toHaveLength(2);
  first.unmount();

  renderPage(false);
  await waitFor(() => expect(fetchTargetBacktests).toHaveBeenCalledTimes(2));
});

test('a list with a failed card is read again on the next visit', async () => {
  auth.currentUser = { uid: 'partial-reader' };
  fetchTargetBacktests.mockResolvedValue([
    ...readyBatch([targets[0]], preview),
    ...uncachedBatch([targets[1]]),
  ]);
  fetchTargetBacktest.mockRejectedValueOnce(new Error('failed 8')).mockResolvedValue(preview);
  const first = renderPage(false);
  expect(await screen.findByText('failed 8')).toBeVisible();
  first.unmount();

  renderPage(false);
  expect(await screen.findAllByRole('list', { name: 'Backtest summary' })).toHaveLength(2);
  expect(fetchTargetBacktests).toHaveBeenCalledTimes(2);
  expect(fetchTargetBacktest).toHaveBeenCalledTimes(2);
});

test('a card’s fit pills show the stat the Target is graded by', async () => {
  auth.currentUser = { uid: 'fit-stat-reader' };
  fetchTargets.mockResolvedValue([
    { ...targets[0], statPreferences: { columns: ['PTS', '3PM'], gradedBy: '3PM' } },
    targets[1],
  ]);
  fetchResolvedTargets.mockResolvedValue({
    ...resolution,
    entries: [
      {
        ...resolution.entries[0],
        statColumns: ['PTS', '3PM'],
        players: [
          { ...resolution.entries[0].players[0], seasonAverages: { PTS: 25.4, '3PM': 2.1 } },
        ],
      },
      resolution.entries[1],
    ],
  });
  renderPage(false);
  const fits = await screen.findByRole('region', { name: 'Playing tonight' });
  expect(within(fits).getByRole('listitem')).toHaveTextContent('2.1 3PM');
  expect(within(fits).getByRole('listitem')).not.toHaveTextContent('ppg');
});

test('regrading a card switches its fit pills to the new stat at once', async () => {
  auth.currentUser = { uid: 'fit-regrade-reader' };
  fetchTargetBacktests.mockResolvedValue(readyBatch(targets, preview));
  fetchResolvedTargets.mockResolvedValue({
    ...resolution,
    entries: [
      {
        ...resolution.entries[0],
        statColumns: ['PTS', '3PM'],
        players: [
          { ...resolution.entries[0].players[0], seasonAverages: { PTS: 25.4, '3PM': 2.1 } },
        ],
      },
      resolution.entries[1],
    ],
  });
  renderPage(false);
  const card = await screen.findByRole('article', { name: targets[0].title });
  const fits = await within(card).findByRole('region', { name: 'Playing tonight' });
  expect(within(fits).getByRole('listitem')).toHaveTextContent('25.4 PTS');
  const summary = await within(card).findByRole('list', { name: 'Backtest summary' });
  fireEvent.click(
    within(within(summary).getByRole('listitem', { name: '3PM', exact: true })).getByRole('button'),
  );
  expect(within(fits).getByRole('listitem')).toHaveTextContent('2.1 3PM');
});
