import { nickname, rankWords } from './sheet';

test('a team goes by the last word of its name, except the Trail Blazers', () => {
  expect(['Washington Wizards', 'Portland Trail Blazers', 'WAS'].map(nickname)).toEqual([
    'Wizards',
    'Trail Blazers',
    'WAS',
  ]);
});

test('a rank reads from its nearer end, 30 allowing the most', () => {
  expect([1, 2, 15, 16, 29, 30].map(rankWords)).toEqual([
    'allows the fewest',
    'allows the 2nd fewest',
    'allows the 15th fewest',
    'allows the 15th most',
    'allows the 2nd most',
    'allows the most',
  ]);
});
