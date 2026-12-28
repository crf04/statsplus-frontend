import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import GameLogsTable from './GameLogsTable';

// The Workspace owns the Advanced view; this holds it as GameLogFilter does.
const Table = (props) => {
  const [playByPlay, setPlayByPlay] = useState({ open: false, category: undefined });
  return <GameLogsTable playByPlay={playByPlay} onPlayByPlayChange={setPlayByPlay} {...props} />;
};

const gameLog = {
  GAME_DATE: '2025-01-10',
  MATCHUP: 'LAL vs. ATL',
  WL: 'W',
  MIN: 36,
  PTS: 31,
  REB: 8,
  AST: 9,
  STL: 1,
  BLK: 1,
  TOV: 3,
  FGM: 11,
  FGA: 20,
  FG_PCT: 0.55,
  FG3M: 4,
  FG3A: 8,
  FG3_PCT: 0.5,
  FTM: 5,
  FTA: 6,
};

describe('GameLogsTable', () => {
  test('formats a date-only game date through the table', () => {
    render(<Table gameLogs={[gameLog]} appliedFilters={{}} />);

    expect(screen.getByRole('cell', { name: '1/10', exact: true })).toBeVisible();
  });

  test('keeps a finite epoch game date usable', () => {
    render(
      <Table
        gameLogs={[{ ...gameLog, GAME_DATE: Date.parse('2025-01-10T00:00:00Z') }]}
        appliedFilters={{}}
      />,
    );

    expect(screen.getByRole('cell', { name: '1/10', exact: true })).toBeVisible();
  });

  test('renders and sorts the backend WL and TOV fields with turnover colors', () => {
    render(
      <Table
        gameLogs={[
          { ...gameLog, GAME_DATE: '2025-01-10', WL: 'W', TOV: 1 },
          { ...gameLog, GAME_DATE: '2025-01-08', WL: 'L', TOV: 4 },
        ]}
        appliedFilters={{}}
      />,
    );

    const table = screen.getByRole('table');
    const bodyRows = () => within(table).getAllByRole('row').slice(1);
    const rowCells = (row) => within(row).getAllByRole('cell');

    expect(rowCells(bodyRows()[0])[2]).toHaveTextContent('W');
    expect(rowCells(bodyRows()[0])[19]).toHaveTextContent('1');
    expect(rowCells(bodyRows()[0])[19]).toHaveStyle({ color: 'var(--ct-x-5fce93)' });

    fireEvent.click(screen.getByRole('button', { name: 'Sort by TOV (ascending)' }));
    expect(rowCells(bodyRows()[0])[19]).toHaveTextContent('4');
    expect(rowCells(bodyRows()[0])[19]).toHaveStyle({ color: 'var(--ct-x-d95f5f)' });

    fireEvent.click(screen.getByRole('button', { name: 'Sort by TOV (ascending)' }));
    expect(rowCells(bodyRows()[0])[19]).toHaveTextContent('1');

    fireEvent.click(screen.getByRole('button', { name: 'Sort by W/L (ascending)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sort by W/L (ascending)' }));
    expect(rowCells(bodyRows()[0])[2]).toHaveTextContent('L');
  });

  test('renders tracking columns as literal values and an en dash for null', () => {
    render(
      <Table
        gameLogs={[
          { ...gameLog, GAME_DATE: '2025-01-10', REB_CHANCES: 14, POTENTIAL_AST: 17 },
          { ...gameLog, GAME_DATE: '2025-01-08', REB_CHANCES: null, POTENTIAL_AST: null },
          { ...gameLog, GAME_DATE: '2025-01-06', REB_CHANCES: 0, POTENTIAL_AST: 0 },
        ]}
        appliedFilters={{}}
      />,
    );

    const table = screen.getByRole('table');
    const headers = within(table)
      .getAllByRole('columnheader')
      .map((h) => h.textContent);
    const rc = headers.findIndex((h) => h.startsWith('REB CH'));
    const pa = headers.findIndex((h) => h.startsWith('POT AST'));
    expect(headers.slice(rc - 1, pa + 1)).toEqual(['REB↕', 'REB CH↕', 'AST↕', 'POT AST↕']);
    expect(rc).toBeGreaterThan(-1);
    expect(pa).toBeGreaterThan(-1);
    const rows = within(table).getAllByRole('row').slice(1);
    const cells = (r) =>
      within(r)
        .getAllByRole('cell')
        .map((c) => c.textContent);
    expect([cells(rows[0])[rc], cells(rows[0])[pa]]).toEqual(['14', '17']);
    expect([cells(rows[1])[rc], cells(rows[1])[pa]]).toEqual(['–', '–']);
    expect([cells(rows[2])[rc], cells(rows[2])[pa]]).toEqual(['0', '0']);
  });
});

test('play-by-play shows covered samples and separates missing values from zero', () => {
  const metrics = {
    PBP_SHOT_QUALITY: 0.547,
    PBP_SELF_FG_PCT: 0.6,
    PBP_AST_POINTS: 21,
    PBP_SHOOTING_FOULS_DRAWN: 0,
  };
  const sample = {
    ...metrics,
    PBP_COVERAGE: {
      TOTAL: 2,
      PBP_SHOT_QUALITY: 1,
      PBP_SELF_FG_PCT: 1,
      PBP_AST_POINTS: 1,
      PBP_SHOOTING_FOULS_DRAWN: 1,
    },
  };
  render(
    <Table
      gameLogs={[
        { ...gameLog, ...metrics },
        { ...gameLog, GAME_DATE: '2025-01-08', PBP_AST_POINTS: null },
      ]}
      averages={[sample, { ...sample, PBP_AST_POINTS: 18.2 }]}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Advanced' }));
  expect(screen.queryByRole('button', { name: 'Defense' })).toBeNull();
  expect(screen.getAllByText('1/2 games')).toHaveLength(4);
  const rows = within(screen.getByRole('table', { name: 'Game Logs' }));
  const first = within(rows.getByText('1/10').closest('tr'));
  for (const value of ['54.7%', '60.0%']) expect(first.getByText(value)).toBeVisible();
  expect(within(rows.getByText('1/8').closest('tr')).getAllByText('–')).toHaveLength(2);
  fireEvent.click(screen.getByRole('button', { name: 'Playmaking' }));
  expect(screen.getByText('18.2')).toBeVisible();
  expect(rows.getByText('21')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Fouls' }));
  expect(rows.getByText('0')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Advanced' }));
  expect(screen.getByText('POT AST')).toBeVisible();
});

test('play-by-play stays hidden until some game has a value', () => {
  const empty = {
    PBP_SHOT_QUALITY: null,
    PBP_SELF_FG_PCT: null,
    PBP_AST_POINTS: null,
    PBP_SHOOTING_FOULS_DRAWN: null,
  };
  const { rerender } = render(<Table gameLogs={[{ ...gameLog, ...empty }]} />);
  expect(screen.queryByRole('button', { name: 'Advanced' })).toBeNull();

  rerender(<Table gameLogs={[{ ...gameLog, ...empty, PBP_AST_POINTS: 0 }]} />);
  expect(screen.getByRole('button', { name: 'Advanced' })).toBeVisible();
});

test('the chart follows category and metric, keeping zero and missing games in date order', () => {
  render(
    <Table
      gameLogs={[
        { ...gameLog, PBP_AVG_2PT_DISTANCE: 11.75, PBP_PUTBACK_PTS: 0, PBP_BAD_PASS_STL: 1 },
        { ...gameLog, GAME_DATE: '2025-01-08', PBP_PUTBACK_PTS: null },
      ]}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Advanced' }));
  expect(screen.getByRole('img', { name: 'Putback points by game' })).toHaveAccessibleDescription(
    /1\/8.*unavailable.*1\/10.*0/,
  );
  fireEvent.change(screen.getByRole('combobox', { name: 'Chart metric' }), {
    target: { value: 'PBP_AVG_2PT_DISTANCE' },
  });
  expect(screen.getByRole('img', { name: '2PT distance by game' })).toHaveAccessibleDescription(
    /11.8 ft/,
  );
  expect(
    within(screen.getByRole('table', { name: 'Game Logs' })).getByText('11.8 ft'),
  ).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Defense' }));
  expect(screen.getByRole('img', { name: 'Bad pass steals by game' })).toHaveAccessibleDescription(
    /1\/10.*1/,
  );
});

test('an unsupported category stays hidden and an all-missing metric never charts as zero', () => {
  render(<Table gameLogs={[{ ...gameLog, PBP_PUTBACK_PTS: null, PBP_LIVE_TOV: 1 }]} />);
  fireEvent.click(screen.getByRole('button', { name: 'Advanced' }));
  expect(screen.queryByRole('button', { name: 'Fouls' })).toBeNull();
  expect(screen.getByRole('img', { name: 'Putback points by game' })).toHaveTextContent(
    'No data for these games',
  );
});

test('a missing play-by-play stat sorts after observed zero in either direction', () => {
  render(
    <Table
      gameLogs={[
        { ...gameLog, PBP_PUTBACK_PTS: 0 },
        { ...gameLog, GAME_DATE: '2025-01-08', PBP_PUTBACK_PTS: null },
        { ...gameLog, GAME_DATE: '2025-01-09', PBP_PUTBACK_PTS: 2 },
      ]}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Advanced' }));
  const table = within(screen.getByRole('table', { name: 'Game Logs' }));
  for (const order of [
    ['2', '0', '–'],
    ['0', '2', '–'],
  ]) {
    fireEvent.click(table.getByRole('button', { name: /Sort by Putback points/ }));
    expect(
      table
        .getAllByRole('row')
        .slice(1)
        .map((row) => row.lastChild.textContent),
    ).toEqual(order);
  }
});

test('a partially republished season hides categories with no season coverage', () => {
  render(
    <Table
      gameLogs={[{ ...gameLog, PBP_AST_POINTS: 0, PBP_BAD_PASS_STL: null }]}
      averages={[{}, { PBP_COVERAGE: { PBP_AST_POINTS: 1, PBP_BAD_PASS_STL: 0 } }]}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Advanced' }));
  expect(screen.getByRole('button', { name: 'Playmaking' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Defense' })).toBeNull();
});

test('choosing a category or leaving Advanced starts the sort over by date', () => {
  render(
    <Table
      gameLogs={[
        { ...gameLog, PBP_PUTBACK_PTS: 0, PBP_BAD_PASS_STL: 1 },
        { ...gameLog, GAME_DATE: '2025-01-08', PBP_PUTBACK_PTS: 4 },
        { ...gameLog, GAME_DATE: '2025-01-09', PBP_PUTBACK_PTS: 2 },
      ]}
    />,
  );
  const dates = () =>
    within(screen.getByRole('table', { name: 'Game Logs' }))
      .getAllByRole('row')
      .slice(1)
      .map((row) => row.firstChild.textContent);
  const sortByPutbacks = () =>
    fireEvent.click(screen.getByRole('button', { name: /Sort by Putback points/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Advanced' }));
  sortByPutbacks();
  expect(dates()).toEqual(['1/8', '1/9', '1/10']);

  fireEvent.click(screen.getByRole('button', { name: 'Scoring' }));
  expect(dates()).toEqual(['1/10', '1/9', '1/8']);

  sortByPutbacks();
  fireEvent.click(screen.getByRole('button', { name: 'Advanced' }));
  expect(dates()).toEqual(['1/10', '1/9', '1/8']);
});

test('tracking values sit in the play-by-play categories, with a missing game dashed and sorted last', () => {
  const season = { TOUCHES: 74.2, CONTESTED_FGA: 8, RIM_DFGA: 3.4, DIST_MILES: 2.49 };
  render(
    <Table
      gameLogs={[
        { ...gameLog, TOUCHES: 68, CONTESTED_FGA: 4, RIM_DFGA: 0, DIST_MILES: 2.41 },
        { ...gameLog, GAME_DATE: '2025-01-08', TOUCHES: null, RIM_DFGA: null, DIST_MILES: null },
        { ...gameLog, GAME_DATE: '2025-01-06', TOUCHES: 92, RIM_DFGA: 5, DIST_MILES: 2.6 },
      ]}
      averages={[{ ...season, TOUCHES: 80 }, season]}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Advanced' }));
  const category = (name) => fireEvent.click(screen.getByRole('button', { name }));
  const table = within(screen.getByRole('table', { name: 'Game Logs' }));
  const lastCells = () =>
    table
      .getAllByRole('row')
      .slice(1)
      .map((row) => row.lastChild.textContent);
  expect(table.getByText('Contested shots')).toBeVisible();

  category('Playmaking');
  const averages = within(screen.getByRole('table', { name: 'Advanced averages' }));
  expect(averages.getByRole('row', { name: 'Touches 80.0 74.2' })).toBeVisible();
  expect(lastCells()).toEqual(['68', '–', '92']);
  fireEvent.click(table.getByRole('button', { name: /Sort by Touches/ }));
  expect(lastCells()).toEqual(['92', '68', '–']);
  fireEvent.click(table.getByRole('button', { name: /Sort by Touches/ }));
  expect(lastCells()).toEqual(['68', '92', '–']);

  category('Defense');
  expect(table.getByText('Rim shots defended')).toBeVisible();
  expect(lastCells()).toEqual(['2.4 mi', '–', '2.6 mi']);
});

test('tracking columns stay hidden until a season game has a value', () => {
  render(
    <Table
      gameLogs={[{ ...gameLog, TOUCHES: null, PBP_AST_POINTS: 21 }]}
      averages={[
        { TOUCHES: null, PBP_AST_POINTS: 21 },
        { TOUCHES: null, PBP_AST_POINTS: 21 },
      ]}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Advanced' }));
  expect(screen.getAllByText('Assist points').length).toBeGreaterThan(0);
  expect(screen.queryByText('Touches')).toBeNull();
});
