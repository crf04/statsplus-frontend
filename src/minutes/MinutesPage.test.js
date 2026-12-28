import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import finishedSlate from '../../e2e/fixtures/minutes-2026-12-10.json';
import tonightSlate from '../../e2e/fixtures/minutes-2026-12-14.json';
import MinutesPage from './MinutesPage';
import {
  decodeMinutesSlate,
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

test('signed in, the page reads the index and the newest date, never the preview', async () => {
  renderAt('/minutes?game=NYK-CHA');
  expect(await screen.findByText('Final · actual minutes in')).toBeInTheDocument();
  expect(fetchMinutesIndex).toHaveBeenCalledTimes(1);
  expect(fetchMinutesSlate.mock.calls.map(([date]) => date)).toEqual(['2026-12-14']);
  expect(fetchMinutesPreview).not.toHaveBeenCalled();
});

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

// A player's row: his name button's list item.
const rowOf = (scope, name) => within(scope).getByRole('button', { name }).closest('li');

test('sitting a questionable player strikes him out and shows who gains', async () => {
  fetchMinutesSlate.mockResolvedValue(decodeMinutesSlate(tonightSlate));
  renderAt('/minutes?date=2026-12-14');
  const card = await screen.findByRole('article', { name: 'MIA @ CHI' });
  fireEvent.click(within(card).getByRole('button', { name: /^Show bench/ }));
  const chi = within(card).getByRole('region', { name: 'CHI minutes' });

  expect(rowOf(chi, 'Jordan Hawkins')).toHaveTextContent(/↓166$/);
  expect(within(rowOf(chi, 'Jordan Hawkins')).getByText('role')).toBeInTheDocument();
  const powell = within(chi).getByRole('button', { name: 'Norman Powell sits' });
  expect(powell).toHaveAttribute('aria-pressed', 'false');
  expect(powell).toHaveTextContent('Q');

  fireEvent.click(powell);
  expect(powell).toHaveAttribute('aria-pressed', 'true');
  expect(powell).toHaveTextContent('Sits');
  expect(rowOf(chi, 'Norman Powell')).toHaveTextContent(/Sits–$/);
  // The gold gain replaces his red gap while Powell sits.
  expect(rowOf(chi, 'Jordan Hawkins')).toHaveTextContent(/↑1420$/);
  expect(rowOf(chi, 'Buddy Hield')).toHaveTextContent(/↑222$/);
  expect(rowOf(chi, 'Nic Claxton')).toHaveTextContent(/Claxton20$/);

  fireEvent.click(powell);
  expect(rowOf(chi, 'Norman Powell')).toHaveTextContent(/Q28$/);
  expect(rowOf(chi, 'Jordan Hawkins')).toHaveTextContent(/↓166$/);
});

test('the bench opens and closes for both teams at once', async () => {
  fetchMinutesSlate.mockResolvedValue(decodeMinutesSlate(tonightSlate));
  renderAt('/minutes?date=2026-12-14');
  const card = await screen.findByRole('article', { name: 'MIA @ CHI' });
  const toggle = within(card).getByRole('button', { name: 'Show bench 6 · 6' });
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(within(card).queryByRole('button', { name: 'Dru Smith' })).not.toBeInTheDocument();
  expect(within(card).queryByRole('button', { name: 'Jordan Hawkins' })).not.toBeInTheDocument();
  expect(within(card).getByRole('button', { name: 'Davion Mitchell' })).toBeInTheDocument();

  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute('aria-expanded', 'true');
  expect(toggle).toHaveTextContent('Hide bench');
  expect(within(card).getByRole('button', { name: 'Dru Smith' })).toBeInTheDocument();
  expect(within(card).getByRole('button', { name: 'Jordan Hawkins' })).toBeInTheDocument();

  fireEvent.click(toggle);
  expect(toggle).toHaveTextContent('Show bench 6 · 6');
  expect(within(card).queryByRole('button', { name: 'Dru Smith' })).not.toBeInTheDocument();
});

test('a Biggest changes card opens that player on his game card', async () => {
  fetchMinutesSlate.mockResolvedValue(decodeMinutesSlate(tonightSlate));
  renderAt('/minutes?date=2026-12-14');
  const changes = await screen.findByRole('region', { name: 'Biggest changes 4' });
  expect(
    within(changes)
      .getAllByRole('button')
      .map((card) => card.getAttribute('aria-label')),
  ).toEqual([
    'Allen Graves: 15 tonight vs 23 usual',
    'Jock Landale: 18 tonight vs 12 usual',
    'Noa Essengue: 13 tonight vs 18 usual',
    'Jamison Battle: 19 tonight vs 24 usual',
  ]);
  const card = screen.getByRole('article', { name: 'TOR @ CHA' });
  expect(within(card).queryByRole('button', { name: 'Allen Graves' })).not.toBeInTheDocument();

  fireEvent.click(within(changes).getByRole('button', { name: /^Allen Graves/ }));
  expect(within(card).getByRole('button', { name: 'Hide bench' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  const graves = within(card).getByRole('button', { name: 'Allen Graves' });
  expect(graves).toHaveAttribute('aria-expanded', 'true');
  expect(graves.closest('li')).toHaveClass('is-focus');
  expect(graves.closest('li')).toHaveTextContent(
    'Projected 15 · averaged 23 his last 5 games (8 fewer)Likely range',
  );
});

test('the role tag needs a role change and 2+ minutes off the last five', async () => {
  const doc = clone(tonightSlate);
  const players = doc.teams.ATL.scenarios[0].players;
  const set = (name, fields) =>
    Object.assign(
      players.find((p) => p.name === name),
      fields,
    );
  set('Dyson Daniels', { changed: true, min: 33, l5: 31 }); // changed, 2 off → tag
  set('Onyeka Okongwu', { changed: true, min: 31, l5: 30 }); // changed, 1 off → none
  set('Aaron Wiggins', { changed: false, min: 28, l5: 20 }); // 8 off, unchanged → none
  set('Corey Kispert', { changed: true, min: 17, l5: null }); // no last five → tag
  set('Luguentz Dort', { changed: true, min: 25, l5: 20 }); // questionable too → Q and tag
  fetchMinutesSlate.mockResolvedValue(decodeMinutesSlate(doc));
  renderAt('/minutes?date=2026-12-14');
  const card = await screen.findByRole('article', { name: 'ATL @ PHX' });
  fireEvent.click(within(card).getByRole('button', { name: /^Show bench/ }));
  const atl = within(card).getByRole('region', { name: 'ATL minutes' });
  const tagged = (name) => within(rowOf(atl, name)).queryByText('role') !== null;

  expect(tagged('Dyson Daniels')).toBe(true);
  expect(tagged('Onyeka Okongwu')).toBe(false);
  expect(tagged('Aaron Wiggins')).toBe(false);
  expect(tagged('Corey Kispert')).toBe(true);
  expect(tagged('Luguentz Dort')).toBe(true);
  expect(within(atl).getByRole('button', { name: 'Luguentz Dort sits' })).toBeInTheDocument();
});

test('a Biggest changes card brings back a player the current toggles left out', async () => {
  // Graves has no row in TOR's cases where Barnes sits.
  const doc = clone(tonightSlate);
  doc.teams.TOR.scenarios
    .filter((scenario) => !scenario.if['Scottie Barnes'])
    .forEach((scenario) => {
      scenario.players = scenario.players.filter((p) => p.name !== 'Allen Graves');
    });
  fetchMinutesSlate.mockResolvedValue(decodeMinutesSlate(doc));
  renderAt('/minutes?date=2026-12-14');
  const card = await screen.findByRole('article', { name: 'TOR @ CHA' });
  const barnes = within(card).getByRole('button', { name: 'Scottie Barnes sits' });
  fireEvent.click(barnes);
  fireEvent.click(within(card).getByRole('button', { name: /^Show bench/ }));
  expect(within(card).queryByRole('button', { name: 'Allen Graves' })).not.toBeInTheDocument();

  const changes = screen.getByRole('region', { name: /^Biggest changes/ });
  fireEvent.click(within(changes).getByRole('button', { name: /^Allen Graves/ }));
  expect(barnes).toHaveAttribute('aria-pressed', 'false');
  expect(within(card).getByRole('button', { name: 'Allen Graves' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
});

test('With news keeps only games with a questionable or flagged player', async () => {
  // Quiet TOR @ CHA: nobody questionable and every read at his last five.
  const doc = clone(tonightSlate);
  ['TOR', 'CHA'].forEach((code) => {
    const players = doc.teams[code].scenarios[0].players.map((player) => ({
      ...player,
      l5: player.min,
    }));
    doc.teams[code] = { questionable: [], happened: null, scenarios: [{ if: {}, players }] };
  });
  doc.swings = doc.swings.filter((swing) => !['TOR', 'CHA'].includes(swing.team));
  // ATL @ PHX keeps its news only through a flag: nobody questionable, Landale 6 over.
  ['ATL', 'PHX'].forEach((code) => {
    const players = doc.teams[code].scenarios[0].players;
    doc.teams[code] = { questionable: [], happened: null, scenarios: [{ if: {}, players }] };
  });
  doc.swings = doc.swings.filter((swing) => !['ATL', 'PHX'].includes(swing.team));
  fetchMinutesSlate.mockResolvedValue(decodeMinutesSlate(doc));
  renderAt('/minutes?date=2026-12-14');
  await screen.findByRole('article', { name: 'TOR @ CHA' });

  fireEvent.click(screen.getByRole('button', { name: 'With news' }));
  expect(screen.getByRole('button', { name: 'With news' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getAllByRole('article').map((card) => card.getAttribute('aria-label'))).toEqual([
    'MIA @ CHI',
    'ATL @ PHX',
  ]);
  fireEvent.click(screen.getByRole('button', { name: 'All 3' }));
  expect(screen.getAllByRole('article')).toHaveLength(3);
});

test('a finished date shows actual minutes only for the case that happened', async () => {
  // OG Anunoby sat (scenario 1); a stray actual in the case where he played is not what happened.
  const doc = clone(finishedSlate);
  doc.teams.NYK.scenarios[0].players[0].actual = 30;
  fetchMinutesSlate.mockResolvedValue(decodeMinutesSlate(doc));
  renderAt('/minutes?date=2026-12-10');

  const nyk = await screen.findByRole('region', { name: 'NYK minutes' });
  expect(screen.getByRole('article', { name: 'NYK @ CHA' })).toHaveTextContent(/^NYK@CHAFinal/);
  const anunoby = within(nyk).getByRole('button', { name: 'OG Anunoby sits' });
  expect(anunoby).toHaveAttribute('aria-pressed', 'true');
  expect(rowOf(nyk, 'Jalen Brunson')).toHaveTextContent(/played 36\.636$/);

  fireEvent.click(anunoby);
  expect(rowOf(nyk, 'Jalen Brunson')).toHaveTextContent(/Brunson35$/);

  // A team without questionable players has one case, and it happened.
  const cha = screen.getByRole('region', { name: 'CHA minutes' });
  expect(rowOf(cha, 'Naz Reid')).toHaveTextContent(/played 35\.734$/);
});

test('a player who did not play shows DNP', async () => {
  fetchMinutesSlate.mockResolvedValue(decodeMinutesSlate(finishedSlate));
  renderAt('/minutes?date=2026-12-10');
  const card = await screen.findByRole('article', { name: 'CHI @ ORL' });
  fireEvent.click(within(card).getByRole('button', { name: /^Show bench/ }));
  const chi = within(card).getByRole('region', { name: 'CHI minutes' });
  expect(rowOf(chi, 'Jordan Hawkins')).toHaveTextContent(/played DNP/);
});

// Players ruled out (crf04/statsplus#545).
test('each out player has his own row, saying how long he has been out', async () => {
  fetchMinutesSlate.mockResolvedValue(decodeMinutesSlate(tonightSlate));
  renderAt('/minutes?date=2026-12-14');
  const card = await screen.findByRole('article', { name: 'MIA @ CHI' });

  const chi = within(card).getByRole('region', { name: 'CHI minutes' });
  expect(within(chi).getByText('Out')).toBeInTheDocument();
  expect(
    within(chi)
      .getAllByRole('button', { name: /, (new tonight|out )/ })
      .map((row) => row.getAttribute('aria-label')),
  ).toEqual(['Ayo Dosunmu, new tonight', 'Lonzo Ball, out all season']);
  const dosunmu = within(chi).getByRole('button', { name: 'Ayo Dosunmu, new tonight' });
  expect(dosunmu.querySelector('.minutes-out-name')).toHaveClass('is-new');
  // Both forms are in the DOM; CSS shows the full one on desktop and the short one on phones
  // (e2e/specs/minutes.spec.js checks which is visible).
  const texts = (button) =>
    [...button.querySelectorAll('.minutes-full, .minutes-short')].map((span) => [
      span.className,
      span.textContent,
    ]);
  expect(texts(dosunmu)).toEqual([
    ['minutes-full', 'Ayo Dosunmu'],
    ['minutes-short', 'A. Dosunmu'],
    ['minutes-full', 'new tonight'],
    ['minutes-short', 'new'],
  ]);
  expect(texts(within(chi).getByRole('button', { name: 'Lonzo Ball, out all season' }))).toEqual([
    ['minutes-full', 'Lonzo Ball'],
    ['minutes-short', 'L. Ball'],
    ['minutes-full', 'out all season'],
    ['minutes-short', 'season'],
  ]);

  const mia = within(card).getByRole('region', { name: 'MIA minutes' });
  const herro = within(mia).getByRole('button', { name: 'Tyler Herro, out 3 games' });
  expect(within(herro).getByText('3 games')).toBeInTheDocument();
  expect(herro.querySelector('.minutes-out-name')).not.toHaveClass('is-new');
  expect(texts(herro).map(([, text]) => text)).toEqual([
    'Tyler Herro',
    'T. Herro',
    'out 3 games',
    '3 games',
  ]);
  expect(
    texts(within(mia).getByRole('button', { name: "Kel'el Ware, out 1 game" })).map(([, t]) => t),
  ).toEqual(["Kel'el Ware", 'K. Ware', 'out 1 game', '1 game']);

  const tor = within(screen.getByRole('article', { name: 'TOR @ CHA' })).getByRole('region', {
    name: 'TOR minutes',
  });
  expect(
    within(tor).getByRole('button', { name: 'Brandon Ingram, out 12 games' }),
  ).toBeInTheDocument();
});

test('tapping an out player shows his reason and usual minutes, and tapping again hides them', async () => {
  fetchMinutesSlate.mockResolvedValue(decodeMinutesSlate(tonightSlate));
  renderAt('/minutes?date=2026-12-14');
  const card = await screen.findByRole('article', { name: 'MIA @ CHI' });
  const herro = within(card).getByRole('button', { name: 'Tyler Herro, out 3 games' });

  expect(herro).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByText('Left Ankle Sprain · usually 32 min')).not.toBeInTheDocument();
  fireEvent.click(herro);
  expect(herro).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByText('Left Ankle Sprain · usually 32 min')).toBeInTheDocument();
  fireEvent.click(herro);
  expect(screen.queryByText('Left Ankle Sprain · usually 32 min')).not.toBeInTheDocument();

  // No usual minutes once he has not played this season.
  fireEvent.click(within(card).getByRole('button', { name: 'Lonzo Ball, out all season' }));
  expect(screen.getByText('Left Knee Surgery')).toBeInTheDocument();
});

test('a team with an empty or absent out list has no Out section', async () => {
  fetchMinutesSlate.mockResolvedValue(decodeMinutesSlate(tonightSlate));
  renderAt('/minutes?date=2026-12-14');
  const card = await screen.findByRole('article', { name: 'ATL @ PHX' });

  // PHX sends [], ATL sends nothing.
  expect(within(card).queryByText('Out')).not.toBeInTheDocument();
  expect(within(card).queryByRole('button', { name: /, (new|out )/ })).not.toBeInTheDocument();
});

test('With news keeps a quiet game whose team has a player newly out', async () => {
  const doc = clone(tonightSlate);
  ['TOR', 'CHA'].forEach((code) => {
    const players = doc.teams[code].scenarios[0].players.map((player) => ({
      ...player,
      l5: player.min,
    }));
    doc.teams[code] = { questionable: [], happened: null, scenarios: [{ if: {}, players }] };
  });
  doc.swings = doc.swings.filter((swing) => !['TOR', 'CHA'].includes(swing.team));
  const newsFor = async (missed) => {
    doc.teams.CHA.out = [{ name: 'LaMelo Ball', reason: 'Right Ankle Sprain', missed, l5: 30 }];
    fetchMinutesSlate.mockResolvedValue(decodeMinutesSlate(doc));
    const view = renderAt('/minutes?date=2026-12-14');
    await screen.findByRole('article', { name: 'TOR @ CHA' });
    fireEvent.click(screen.getByRole('button', { name: 'With news' }));
    const cards = screen.getAllByRole('article').map((card) => card.getAttribute('aria-label'));
    view.unmount();
    return cards;
  };

  expect(await newsFor(0)).toEqual(['TOR @ CHA', 'MIA @ CHI', 'ATL @ PHX']);
  expect(await newsFor(2)).toEqual(['MIA @ CHI', 'ATL @ PHX']);
});
