import { lastName, signedPercent } from './homeFormat';

test('signs a percent and never shows −0%', () => {
  expect(signedPercent(0.0823)).toBe('+8%');
  expect(signedPercent(-0.0823)).toBe('−8%');
  expect(signedPercent(-0.004)).toBe('0%');
  expect(signedPercent(0.0674, 1)).toBe('+6.7%');
});

test('shortens a name to its surname, keeping a suffix', () => {
  expect(lastName('Damian Lillard')).toBe('Lillard');
  expect(lastName('Derrick Jones Jr.')).toBe('Jones Jr.');
  expect(lastName('Dereck Lively II')).toBe('Lively II');
  expect(lastName('Nickeil Alexander-Walker')).toBe('Alexander-Walker');
  expect(lastName('Nenê')).toBe('Nenê');
});
