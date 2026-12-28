import { decodePositionDefense, figuresFor } from './positionDefenseApi';

const team = (tricode, vsExpected, rank, allowed = 10, games = 33) => ({
  tricode,
  games,
  allowed_per_game: allowed,
  vs_expected: vsExpected,
  rank,
});

const payload = (overrides = {}) => ({
  season: '2026-27',
  split: 'group',
  status: 'ok',
  reason: null,
  as_of: '2026-12-26',
  provenance: {},
  rows: [
    { position: 'Guard', stat: 'REB', teams: [team('WAS', 0.06, 27, 12.9)] },
    { position: 'Big', stat: 'REB', teams: [team('WAS', 0.15, 30, 16.7)] },
    { position: 'All', stat: 'REB', teams: [team('WAS', 0.07, 28, 45.2)] },
    { position: 'Guard', stat: '3PA', teams: [team('WAS', -0.04, 9, 18.1)] },
    { position: 'Big', stat: '3PA', teams: [team('WAS', null, null, 1.2)] },
    { position: 'All', stat: '3PA', teams: [team('WAS', 0.02, 17, 38)] },
  ],
  players: { 1642270: 'Big' },
  ...overrides,
});

test('decodes one split into figures by Position, stat and team, with each label', () => {
  const table = decodePositionDefense(payload(), 'group');
  expect(table.season).toBe('2026-27');
  expect(table.asOf).toBe('2026-12-26');
  expect(table.players).toEqual({ 1642270: 'Big' });
  expect(table.figures.Big.REB.WAS).toEqual({
    tricode: 'WAS',
    games: 33,
    allowedPerGame: 16.7,
    vsExpected: 0.15,
    rank: 30,
  });
});

test('a backend without players outlines nobody', () => {
  const { players: _players, ...older } = payload();
  expect(decodePositionDefense(older, 'group').players).toEqual({});
});

test('an unavailable answer is no table, not an error', () => {
  expect(
    decodePositionDefense(
      payload({ status: 'unavailable', reason: 'labels_not_collected', split: 'depth', rows: [] }),
      'depth',
    ),
  ).toBeNull();
});

test.each([
  ['another split than asked', payload({ split: 'depth' })],
  ['a Position outside the split', payload({ rows: [{ position: 'C', stat: 'REB', teams: [] }] })],
  [
    'a rank above 30',
    payload({ rows: [{ position: 'Big', stat: 'REB', teams: [team('WAS', 0.1, 31)] }] }),
  ],
  [
    'a rank without a figure',
    payload({ rows: [{ position: 'Big', stat: 'REB', teams: [team('WAS', null, 4)] }] }),
  ],
  ['a label outside the split', payload({ players: { 1642270: 'C' } })],
  ['an unknown status', payload({ status: 'partial' })],
])('refuses %s', (_name, data) => {
  expect(() => decodePositionDefense(data, 'group')).toThrow(
    'The position defense endpoint returned an invalid response.',
  );
});

test('reads the page’s FG3A as 3PA and marks the figures a Position barely produces', () => {
  const table = decodePositionDefense(payload(), 'group');
  expect(figuresFor(table, 'WAS', 'FG3A', 1642270)).toEqual([
    {
      tricode: 'WAS',
      games: 33,
      allowedPerGame: 18.1,
      vsExpected: -0.04,
      rank: 9,
      position: 'Guard',
      stat: 'FG3A',
      average: 18.1,
      thin: false,
      mine: false,
    },
    {
      tricode: 'WAS',
      games: 33,
      allowedPerGame: 1.2,
      vsExpected: null,
      rank: null,
      position: 'Big',
      stat: 'FG3A',
      average: 1.2,
      thin: true,
      mine: true,
    },
  ]);
  expect(figuresFor(table, 'WAS', 'STL', 1642270)).toBeNull();
});
