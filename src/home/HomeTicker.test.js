import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import HomeTicker from './HomeTicker';

const porAtInd = {
  gameId: '0022600412',
  scheduledAt: '2026-12-18T00:00:00Z',
  away: {
    tricode: 'POR',
    postedPlayerCount: 8,
    injured: [
      { playerId: 203081, name: 'Damian Lillard', status: 'Out' },
      { playerId: 1630214, name: 'Jabari Walker Jr.', status: 'Doubtful' },
      { playerId: null, name: 'Shaedon Sharpe', status: 'Questionable' },
    ],
  },
  home: { tricode: 'IND', postedPlayerCount: 0, injured: [] },
  // A game's Matchup Score rows are no longer the ticker's to show.
  effects: [{ canonicalId: 1, name: 'Pascal Siakam', value: 0.13, thin: false }],
  leaders: [{ canonicalId: 1, name: 'Pascal Siakam', market: 'AST', value: -0.13, thin: false }],
};

const renderTicker = (games) =>
  render(
    <MemoryRouter>
      <HomeTicker slateDate="2026-12-17" games={games} />
    </MemoryRouter>,
  );

const cellOf = (name) => screen.getByRole('link', { name: new RegExp(`^${name} Matchup`) });
const columns = (cell) => cell.querySelectorAll('.home-tick-team');

test('each team heads its own column, AWAY @ HOME, with the tip-off time above', () => {
  renderTicker([porAtInd]);

  const cell = cellOf('POR at IND');
  expect(cell).toHaveAttribute('href', '/matchups/0022600412');
  const text = cell.textContent;
  expect(text.indexOf('POR')).toBeLessThan(text.indexOf('@'));
  expect(text.indexOf('@')).toBeLessThan(text.indexOf('IND'));
  expect(text.indexOf(':00')).toBeLessThan(text.indexOf('POR'));
  const [away, home] = columns(cell);
  expect(within(away).getByText('POR')).toHaveAttribute('title', 'Portland Trail Blazers');
  expect(within(home).getByText('IND')).toHaveAttribute('title', 'Indiana Pacers');
});

test("each team's badge counts its players with a posted line, 0 included", () => {
  renderTicker([porAtInd]);

  const [away, home] = columns(cellOf('POR at IND'));
  expect(within(away).getByTitle('Players with a posted line')).toHaveTextContent(/^8$/);
  expect(within(home).getByTitle('Players with a posted line')).toHaveTextContent(/^0$/);
});

test('an unknown count shows no badge', () => {
  renderTicker([
    {
      ...porAtInd,
      away: { ...porAtInd.away, postedPlayerCount: null },
      home: { tricode: 'IND' },
    },
  ]);

  expect(screen.queryByTitle('Players with a posted line')).not.toBeInTheDocument();
  expect(cellOf('POR at IND').textContent).not.toMatch(/\d with lines/);
});

test('injured regulars are rows of status marker and name, in order, with no minutes', () => {
  renderTicker([porAtInd]);

  const [away] = columns(cellOf('POR at IND'));
  const rows = within(away).getAllByRole('listitem');
  expect(rows.map((row) => row.textContent)).toEqual(['OLillard', 'DWalker Jr.', 'QSharpe']);
  expect(within(rows[0]).getByText('O')).toHaveAttribute('title', 'Out');
  expect(within(rows[0]).getByText('O')).toHaveClass('is-out');
  expect(within(rows[1]).getByText('D')).toHaveClass('is-doubtful');
  expect(within(rows[2]).getByText('Q')).toHaveClass('is-questionable');
});

test('a stored report with nobody on it reads "No one out"; no report shows nothing', () => {
  renderTicker([{ ...porAtInd, away: { ...porAtInd.away, injured: null } }]);

  const [away, home] = columns(cellOf('POR at IND'));
  expect(within(home).getByText('No one out')).toBeInTheDocument();
  expect(away.textContent).toBe('POR8');
});

test('the cell says each team aloud: count, then who is out', () => {
  renderTicker([porAtInd]);

  expect(cellOf('POR at IND').getAttribute('aria-label')).toMatch(
    /\. POR 8 with lines, Lillard Out, Walker Jr. Doubtful, Sharpe Questionable\. IND 0 with lines, no one out\.$/,
  );
});

test('no Matchup Score rows are shown', () => {
  renderTicker([porAtInd]);

  const cell = cellOf('POR at IND');
  expect(cell.textContent).not.toMatch(/Siakam|AST|%/);
  expect(cell.getAttribute('aria-label')).not.toMatch(/Siakam|%/);
});

const outPlayers = (...names) => names.map((name) => ({ playerId: null, name, status: 'Out' }));
const okcAtHou = {
  ...porAtInd,
  away: {
    tricode: 'OKC',
    postedPlayerCount: 6,
    injured: outPlayers('A Shai', 'B Jalen', 'C Chet', 'D Ajay', 'E Isaiah', 'F Alex'),
  },
  home: { tricode: 'HOU', postedPlayerCount: 8, injured: outPlayers('A Amen') },
};
const names = (column) =>
  within(column)
    .getAllByRole('listitem')
    .map((row) => row.textContent);

test('a team with more than four injured lists its first four until expanded', async () => {
  renderTicker([okcAtHou]);

  const cell = cellOf('OKC at HOU');
  const [away, home] = columns(cell);
  const more = screen.getByRole('button', { name: 'All injured players, OKC at HOU' });
  expect(names(away)).toEqual(['OShai', 'OJalen', 'OChet', 'OAjay']);
  expect(names(home)).toEqual(['OAmen']);
  expect(more).toHaveTextContent(/^\+2 ▾$/);
  expect(more).toHaveAttribute('aria-expanded', 'false');
  expect(cell).not.toContainElement(more);
  // The spoken label names everyone, hidden or not.
  expect(cell.getAttribute('aria-label')).toMatch(/Isaiah Out, Alex Out/);

  await userEvent.click(more);
  expect(names(away)).toEqual(['OShai', 'OJalen', 'OChet', 'OAjay', 'OIsaiah', 'OAlex']);
  expect(more).toHaveTextContent(/^Less ▴$/);
  expect(more).toHaveAttribute('aria-expanded', 'true');

  await userEvent.click(more);
  expect(names(away)).toHaveLength(4);
});

test('exactly four injured players show with no button', () => {
  const four = { ...okcAtHou.away, injured: okcAtHou.away.injured.slice(0, 4) };
  renderTicker([{ ...okcAtHou, away: four }]);

  expect(names(columns(cellOf('OKC at HOU'))[0])).toHaveLength(4);
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});
