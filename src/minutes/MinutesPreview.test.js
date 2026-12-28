import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { mockAuth } from '../contexts/signedOutAuthFixture';
import MinutesPage from './MinutesPage';
import { previewPayload } from './minutesPreviewFixture';
import {
  decodeMinutesPreview,
  fetchMinutesIndex,
  fetchMinutesPreview,
  fetchMinutesSlate,
} from './minutesApi';

jest.mock('./minutesApi', () => ({
  ...jest.requireActual('./minutesApi'),
  fetchMinutesIndex: jest.fn(),
  fetchMinutesPreview: jest.fn(),
  fetchMinutesSlate: jest.fn(),
}));
jest.mock('../contexts/AuthContext', () => jest.requireActual('../contexts/signedOutAuthFixture'));

const renderAt = (entry) =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <MinutesPage />
    </MemoryRouter>,
  );
const rowOf = (scope, name) => within(scope).getByRole('button', { name }).closest('li');

beforeEach(() => {
  Object.assign(mockAuth, { isAuthenticated: false, loading: false });
  fetchMinutesPreview.mockResolvedValue(decodeMinutesPreview(previewPayload()));
});
afterEach(() => jest.clearAllMocks());

test('reads only the preview, for the game the link names', async () => {
  renderAt('/minutes?game=MIA-CHI');
  await screen.findByRole('article', { name: 'MIA @ CHI' });
  expect(fetchMinutesPreview.mock.calls.map(([game]) => game)).toEqual(['MIA-CHI']);
  expect(fetchMinutesIndex).not.toHaveBeenCalled();
  expect(fetchMinutesSlate).not.toHaveBeenCalled();
});

test('reads the preview without a game when the link names none', async () => {
  renderAt('/minutes');
  await screen.findByRole('article', { name: 'MIA @ CHI' });
  expect(fetchMinutesPreview.mock.calls.map(([game]) => game)).toEqual([null]);
});

test("shows tonight's one game, a sign-up prompt with the night's game count, then last night's actuals", async () => {
  renderAt('/minutes');
  const tonight = await screen.findByRole('article', { name: 'MIA @ CHI' });
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Monday, December 14, 2026');
  expect(rowOf(tonight, 'Norman Powell')).toHaveTextContent(/Q28$/);

  const prompt = screen.getByRole('region', { name: 'See all 11 games tonight' });
  expect(within(prompt).getByRole('button', { name: 'Sign up free' })).toBeInTheDocument();

  expect(screen.getByRole('heading', { name: 'Thursday, December 10, 2026' })).toBeInTheDocument();
  expect(screen.getAllByRole('article').map((card) => card.getAttribute('aria-label'))).toEqual([
    'MIA @ CHI',
    'NYK @ CHA',
    'CHI @ ORL',
    'CLE @ MIA',
  ]);
  const nyk = screen.getByRole('region', { name: 'NYK minutes' });
  expect(rowOf(nyk, 'Jalen Brunson')).toHaveTextContent(/played 36\.636$/);
  // The order on the page: tonight, the prompt, last night.
  expect(tonight.compareDocumentPosition(prompt)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  expect(prompt.compareDocumentPosition(screen.getByRole('article', { name: 'NYK @ CHA' }))).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  );
});

test("a questionable player's Q asks for an account instead of switching the case", async () => {
  renderAt('/minutes');
  const tonight = await screen.findByRole('article', { name: 'MIA @ CHI' });
  const chi = within(tonight).getByRole('region', { name: 'CHI minutes' });
  const q = within(chi).getByRole('button', { name: 'Norman Powell sits, needs an account' });

  fireEvent.click(q);
  expect(mockAuth.signInWithGoogle).toHaveBeenCalledWith();
  expect(q).toHaveTextContent('Q');
  expect(rowOf(chi, 'Norman Powell')).toHaveTextContent(/Q28$/);
  expect(within(chi).queryByText('Sits')).not.toBeInTheDocument();
});

test('on a one-game night the prompt counts that game', async () => {
  const payload = previewPayload();
  payload.tonight.games = 1;
  fetchMinutesPreview.mockResolvedValue(decodeMinutesPreview(payload));
  renderAt('/minutes');
  expect(
    await screen.findByRole('region', { name: "Open tonight's 1 game in full" }),
  ).toBeInTheDocument();
});

test('with nothing tonight, the page shows the prompt and last night', async () => {
  const payload = previewPayload();
  payload.tonight = null;
  fetchMinutesPreview.mockResolvedValue(decodeMinutesPreview(payload));
  renderAt('/minutes');

  expect(await screen.findByRole('region', { name: 'See every game' })).toBeInTheDocument();
  expect(screen.getAllByRole('article').map((card) => card.getAttribute('aria-label'))).toEqual([
    'NYK @ CHA',
    'CHI @ ORL',
    'CLE @ MIA',
  ]);
});

test('with nothing stored, the page says so', async () => {
  fetchMinutesPreview.mockResolvedValue({ tonight: null, lastFinished: null });
  renderAt('/minutes');
  expect(await screen.findByText('No minutes reads yet.')).toBeInTheDocument();
  expect(screen.queryByRole('article')).not.toBeInTheDocument();
});

test('shows loading, then a refused read', async () => {
  let refuse;
  fetchMinutesPreview.mockReturnValue(
    new Promise((_, reject) => {
      refuse = reject;
    }),
  );
  renderAt('/minutes');
  expect(screen.getByRole('status')).toHaveTextContent('Loading minutes…');

  refuse(new Error('The minutes endpoint returned an invalid response at tonight.'));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'The minutes endpoint returned an invalid response at tonight.',
  );
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});

test('reads nothing while sign-in is still resolving', () => {
  mockAuth.loading = true;
  renderAt('/minutes?game=MIA-CHI');
  expect(fetchMinutesPreview).not.toHaveBeenCalled();
  expect(fetchMinutesIndex).not.toHaveBeenCalled();
  expect(fetchMinutesSlate).not.toHaveBeenCalled();
});
