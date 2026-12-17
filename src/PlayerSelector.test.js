import { fireEvent, render, screen, within } from '@testing-library/react';
import PlayerSelector from './PlayerSelector';
import { decodeGameLogsResponse } from './gameLogsApi';
import { lineTypeOptions } from './filterUtils';

const decodePosted = (postedLine) =>
  decodeGameLogsResponse({ game_logs: [], posted_line: postedLine }).postedLine;

const sourcedLine = decodePosted({
  game_date: '2026-10-21',
  matchup: 'GSW vs LAL',
  lines: { PTS: { value: 26.5, provider: 'dabble' } },
  provider_lines: { dabble: { PTS: 26.5 } },
  line_prices: { dabble: { PTS: { over: -122, under: -122 } } },
  book_lines: {
    PTS: {
      books: [
        { book: 'draftkings', line: 26.5, over: -110, under: -115 },
        { book: 'betrivers', line: 27.5, over: 102, under: null },
      ],
    },
  },
});

const renderSelector = (props) =>
  render(
    <PlayerSelector
      selectedPlayer="Stephen Curry"
      setSelectedPlayer={() => {}}
      lineType="PTS"
      setLineType={() => {}}
      lineValue=""
      onTypeLineValue={() => {}}
      lineSource={null}
      onChooseSource={() => {}}
      playerList={[]}
      postedLine={null}
      {...props}
    />,
  );

const group = () => screen.getByRole('group', { name: 'Posted Lines:' });

// Opens every line's odds table.
const openTables = () =>
  within(group())
    .getAllByRole('button', { name: /^Odds at /, expanded: false })
    .forEach((toggle) => fireEvent.click(toggle));

// The source buttons in the open odds tables, by accessible name.
const sourceLabels = (options) =>
  [...group().querySelectorAll('.line-source')]
    .filter(
      (button) => options?.pressed === undefined || button.ariaPressed === String(options.pressed),
    )
    .map((button) => button.getAttribute('aria-label'));

// Each line's row as shown: line, chosen mark, best Over, best Under, toggle.
const lineRows = () =>
  [...group().querySelectorAll('.line-sources-group')].map((row) =>
    [...row.children]
      .filter((cell) => !cell.matches('table'))
      .map((cell, index) =>
        index === 0 ? [cell.textContent, cell.dataset.chosen] : cell.textContent,
      )
      .flat(),
  );

// Each open table's rows: book (and stale age), Over, Under; best cells starred.
const tableRows = () =>
  [...group().querySelectorAll('.line-odds tbody tr')].map((row) =>
    [...row.children].map((cell) =>
      cell.classList.contains('line-odds-best') ? `${cell.textContent}*` : cell.textContent,
    ),
  );

test('without sources for the Line Type there is nothing to pick', () => {
  renderSelector({
    postedLine: decodePosted({ lines: { PTS: { value: 26.5, provider: 'prizepicks' } } }),
  });
  expect(screen.queryByRole('group', { name: 'Posted Lines:' })).not.toBeInTheDocument();
});

test('the odds tables list every provider and book with its line and prices; the named one pressed', () => {
  renderSelector({ postedLine: sourcedLine, lineSource: 'book:betrivers' });
  expect(group()).toHaveTextContent('GSW vs LAL · Wed, Oct 21');
  expect(sourceLabels()).toEqual([]);
  openTables();
  expect(sourceLabels()).toEqual([
    'Dabble 26.5, Over −122, Under −122',
    'DraftKings 26.5, Over −110, Under −115',
    'BetRivers 27.5, Over +102, no Under price',
  ]);
  expect(sourceLabels({ pressed: true })).toEqual(['BetRivers 27.5, Over +102, no Under price']);
});

const slate = decodePosted({
  lines: { PTS: { value: 27.5, provider: 'dabble' } },
  provider_lines: { dabble: { PTS: 27.5 } },
  line_prices: { dabble: { PTS: { over: -122, under: -122 } } },
  book_lines: {
    PTS: {
      books: [
        { book: 'draftkings', line: 26.5, over: -142, under: 108 },
        { book: 'fanduel', line: 27.5, over: 110, under: -150 },
        { book: 'betrivers', line: 26.5, over: -138, under: 113 },
        { book: 'caesars', line: 26.5, over: -138, under: 100 },
      ],
    },
  },
});

// One row per posted line, lowest first: the best Over and Under across the
// sources posting it, every source tied at the best named, and the chosen
// source's line marked.
test('each line shows its best Over and Under with their books, lowest line first', () => {
  renderSelector({ postedLine: slate, lineSource: 'book:fanduel' });
  expect(lineRows()).toEqual([
    ['26.5', 'false', 'O−138BetRivers · Caesars', 'U+113BetRivers', '3 books ▾'],
    ['27.5', 'true', 'O+110FanDuel', 'U−122Dabble', '2 books ▾'],
  ]);
  expect(within(group()).getByRole('button', { pressed: true })).toHaveAccessibleName(
    'Best Over 27.5 +110, FanDuel',
  );
});

test('tapping a best price picks its source, keeping the chosen one among a tie', () => {
  const chosen = [];
  const { rerender } = renderSelector({
    postedLine: slate,
    lineSource: null,
    onChooseSource: (id) => chosen.push(id),
  });
  fireEvent.click(screen.getByRole('button', { name: 'Best Under 27.5 −122, Dabble' }));
  fireEvent.click(screen.getByRole('button', { name: 'Best Over 26.5 −138, BetRivers, Caesars' }));
  rerender(
    <PlayerSelector
      selectedPlayer="Stephen Curry"
      setSelectedPlayer={() => {}}
      lineType="PTS"
      setLineType={() => {}}
      lineValue=""
      onTypeLineValue={() => {}}
      lineSource="book:caesars"
      onChooseSource={(id) => chosen.push(id)}
      playerList={[]}
      postedLine={slate}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Best Over 26.5 −138, BetRivers, Caesars' }));
  expect(chosen).toEqual(['provider:dabble', 'book:betrivers', 'book:caesars']);
});

test("a line's toggle opens its odds table with the best prices marked, and closes it", () => {
  renderSelector({ postedLine: slate, lineSource: 'book:fanduel' });
  const toggle = screen.getByRole('button', { name: 'Odds at 26.5, 3 books' });
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByRole('table', { name: 'Odds at 26.5' })).toHaveAttribute(
    'id',
    toggle.getAttribute('aria-controls'),
  );
  expect(tableRows()).toEqual([
    ['DraftKings', '−142', '+108'],
    ['BetRivers', '−138*', '+113*'],
    ['Caesars', '−138*', '+100'],
  ]);
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(tableRows()).toEqual([]);
});

test('tapping anywhere on an odds-table row picks its source', () => {
  const chosen = [];
  renderSelector({ postedLine: slate, onChooseSource: (id) => chosen.push(id) });
  fireEvent.click(screen.getByRole('button', { name: 'Odds at 26.5, 3 books' }));
  const table = screen.getByRole('table', { name: 'Odds at 26.5' });
  fireEvent.click(within(table).getByText('−142'));
  fireEvent.click(within(table).getByRole('button', { name: /^Caesars/ }));
  expect(chosen).toEqual(['book:draftkings', 'book:caesars']);
});

const selectorAt = (props) => (
  <PlayerSelector
    selectedPlayer="Stephen Curry"
    setSelectedPlayer={() => {}}
    lineType="PTS"
    setLineType={() => {}}
    lineValue=""
    onTypeLineValue={() => {}}
    lineSource={null}
    onChooseSource={() => {}}
    playerList={[]}
    postedLine={slate}
    {...props}
  />
);

// A refetch clears the posted lines while it loads; an open table stays open
// through it, and closes for another player or Line Type.
test('an open table survives a refetch and closes for another player or Line Type', () => {
  const { rerender } = render(selectorAt());
  fireEvent.click(screen.getByRole('button', { name: 'Odds at 26.5, 3 books' }));
  rerender(selectorAt({ postedLine: null }));
  rerender(selectorAt());
  expect(screen.getByRole('table', { name: 'Odds at 26.5' })).toBeInTheDocument();
  rerender(selectorAt({ selectedPlayer: 'LeBron James' }));
  expect(screen.queryByRole('table')).toBeNull();
  rerender(selectorAt());
  expect(screen.queryByRole('table')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Odds at 26.5, 3 books' }));
  rerender(selectorAt({ lineType: 'REB' }));
  rerender(selectorAt());
  expect(screen.queryByRole('table')).toBeNull();
});

// A signed-out or waitlisted reader's response carries no prices
// (crf04/statsplus#381): no best price, and the table lists names alone.
test('sources without prices show no best price and a table of names', () => {
  renderSelector({
    postedLine: decodePosted({
      game_date: '2026-10-21',
      matchup: 'GSW vs LAL',
      lines: { PTS: { value: 26.5, provider: 'dabble' } },
      provider_lines: { dabble: { PTS: 26.5 } },
      book_lines: { PTS: { books: [{ book: 'draftkings', line: 26.5 }] } },
    }),
  });
  expect(lineRows()).toEqual([['26.5', 'false', '—', '—', '2 books ▾']]);
  openTables();
  expect(sourceLabels()).toEqual(['Dabble 26.5', 'DraftKings 26.5']);
  expect(tableRows()).toEqual([
    ['Dabble', '—', '—'],
    ['DraftKings', '—', '—'],
  ]);
});

// crf04/statsplus#496: a stale sportsbook quote is still offered in the table,
// marked with its age, but never counted as the best price.
test('a stale book is listed with its age but never the best price', () => {
  const now = jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-10-22T16:00:00Z'));
  try {
    renderSelector({
      postedLine: decodePosted({
        lines: { PTS: { value: 26.5, provider: 'dabble' } },
        provider_lines: { dabble: { PTS: 26.5 } },
        book_lines: {
          PTS: {
            books: [
              {
                book: 'fanduel',
                line: 26.5,
                over: 105,
                under: -125,
                updated_at: '2026-10-21T21:00:00Z',
                stale: true,
              },
              {
                book: 'draftkings',
                line: 26.5,
                over: -110,
                under: -110,
                updated_at: '2026-10-22T15:55:00Z',
                stale: false,
              },
            ],
          },
        },
      }),
    });
    expect(lineRows()).toEqual([
      ['26.5', 'false', 'O−110DraftKings', 'U−110DraftKings', '3 books ▾'],
    ]);
    openTables();
    expect(sourceLabels()).toEqual([
      'Dabble 26.5',
      'FanDuel 26.5, Over +105, Under −125, stale, 19h ago',
      'DraftKings 26.5, Over −110, Under −110',
    ]);
    expect(tableRows()).toEqual([
      ['Dabble', '—', '—'],
      ['FanDuelstale, 19h ago', '+105', '−125'],
      ['DraftKings', '−110*', '−110*'],
    ]);
  } finally {
    now.mockRestore();
  }
});

test('a provider or book the app does not know is offered under its own key', () => {
  renderSelector({
    postedLine: decodePosted({
      lines: { PTS: { value: 26.5, provider: 'zebrabet' } },
      provider_lines: { acmepicks: { PTS: 25.5 } },
      book_lines: { PTS: { books: [{ book: 'zebrabet', line: 26.5, over: -105, under: -115 }] } },
    }),
  });
  openTables();
  expect(sourceLabels()).toEqual(['Acmepicks 25.5', 'Zebrabet 26.5, Over −105, Under −115']);
});

test('the Line Type select keeps every value, None first and the rest in the shared groups', () => {
  renderSelector();
  const select = screen.getByLabelText('Line Type:');
  expect(select.firstElementChild).toHaveTextContent('None');
  expect(
    [...select.querySelectorAll('optgroup')].map((group) => [
      group.label,
      [...group.querySelectorAll('option')].map((option) => option.value),
    ]),
  ).toEqual([
    ['Main', ['PTS', 'REB', 'AST', 'FG3M']],
    ['Combos', ['PRA', 'PA', 'PR', 'RA', 'STKS']],
    ['Shooting', ['FGM', 'FGA', 'FG2M', 'FG2A', 'FG3A', 'FTM', 'FTA']],
    ['Other', ['STL', 'BLK', 'TOV', 'FD_PTS']],
  ]);
  expect([...select.querySelectorAll('option')].map((option) => option.value).sort()).toEqual(
    [...lineTypeOptions].sort(),
  );
});
