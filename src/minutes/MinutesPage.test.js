import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import finishedSlate from '../../e2e/fixtures/minutes-2026-12-10.json';
import MinutesPage from './MinutesPage';
import { decodeMinutesSlate, fetchMinutesIndex, fetchMinutesSlate } from './minutesApi';

jest.mock('./minutesApi', () => ({
  ...jest.requireActual('./minutesApi'),
  fetchMinutesIndex: jest.fn(),
  fetchMinutesSlate: jest.fn(),
}));
jest.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ isAuthenticated: true, loading: false }),
}));

const clone = (value) => JSON.parse(JSON.stringify(value));

const index = {
  dates: [
    { date: '2026-12-14', games: 11, flags: 33, score: null },
    {
      date: '2026-12-10',
      games: 3,
      flags: 14,
      score: { players: 251, read: 4.02, l5: 4.27, flags: 34, flagHits: 25 },
    },
  ],
  record: { players: 251, read: 4.02, l5: 4.27, flags: 34, flagHits: 25 },
};

const Back = () => {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate(-1)}>
      Browser back
    </button>
  );
};

const renderAt = (entry) =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <MinutesPage />
      <Back />
    </MemoryRouter>,
  );

beforeEach(() => {
  fetchMinutesIndex.mockResolvedValue(index);
  fetchMinutesSlate.mockResolvedValue(decodeMinutesSlate(finishedSlate));
});

afterEach(() => jest.clearAllMocks());

test('going back to an invalid date drops the slate read for the date after it', async () => {
  renderAt('/minutes?date=12-10-2026');
  expect(await screen.findByText('Requested date “12-10-2026” is invalid.')).toBeInTheDocument();

  fireEvent.change(await screen.findByLabelText('Minutes date'), {
    target: { value: '2026-12-10' },
  });
  expect(await screen.findByText('Final · actual minutes in')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Browser back' }));
  expect(await screen.findByText('Requested date “12-10-2026” is invalid.')).toBeInTheDocument();
  expect(screen.queryByText('Final · actual minutes in')).not.toBeInTheDocument();
  expect(screen.queryByRole('region', { name: 'NYK minutes' })).not.toBeInTheDocument();
});

test('shows actual minutes only for the case that happened', async () => {
  // OG Anunoby sat (scenario 1); a stray actual in the case where he played is not what happened.
  const doc = clone(finishedSlate);
  doc.teams.NYK.scenarios[0].players[0].actual = 30;
  fetchMinutesSlate.mockResolvedValue(decodeMinutesSlate(doc));
  renderAt('/minutes?date=2026-12-10');

  const nyk = await screen.findByRole('region', { name: 'NYK minutes' });
  expect(within(nyk).getByRole('columnheader', { name: 'Actual' })).toBeInTheDocument();

  fireEvent.click(
    within(within(nyk).getByRole('group', { name: 'OG Anunoby' })).getByRole('button', {
      name: 'Plays',
    }),
  );
  expect(within(nyk).queryByRole('columnheader', { name: 'Actual' })).not.toBeInTheDocument();

  // A team without questionable players has one case, and it happened.
  const cha = screen.getByRole('region', { name: 'CHA minutes' });
  expect(within(cha).getByRole('columnheader', { name: 'Actual' })).toBeInTheDocument();
});
