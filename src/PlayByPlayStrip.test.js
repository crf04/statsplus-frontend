import { fireEvent, render, screen, within } from '@testing-library/react';
import ChartComponent from './ChartComponent';

jest.mock('react-chartjs-2', () => ({ Bar: () => null }));
jest.mock('./chartSetup', () => ({}));
jest.mock('./MetricsDashboardRow', () => ({ __esModule: true, default: () => null }));
jest.mock('./AppliedFilters', () => ({ __esModule: true, default: () => null }));

const games = Array.from({ length: 10 }, (_, i) => ({
  GAME_DATE: `2026-01-${String(i + 1).padStart(2, '0')}`,
  PTS: 20,
  AST: 5,
}));

const filtered = {
  PTS: 24,
  AST: 6,
  MIN: 34,
  PBP_SHOT_QUALITY: 0.55,
  PBP_SELF_FG_PCT: 0.4,
  PBP_SHOOTING_FOULS_DRAWN: 3.04,
  PBP_AND_ONE_PCT: null,
  PBP_AST_POINTS: 14.2,
  PBP_BAD_PASS_TOV: 1.3,
  PBP_COVERAGE: {
    TOTAL: 10,
    PBP_SHOT_QUALITY: 10,
    PBP_SELF_FG_PCT: 10,
    PBP_SHOOTING_FOULS_DRAWN: 10,
    PBP_AST_POINTS: 10,
    PBP_BAD_PASS_TOV: 10,
  },
};
const season = {
  PTS: 22,
  AST: 5,
  MIN: 33,
  PBP_SHOT_QUALITY: 0.5,
  PBP_SELF_FG_PCT: 0.5,
  PBP_SHOOTING_FOULS_DRAWN: 3,
  PBP_AND_ONE_PCT: 0.08,
  PBP_AST_POINTS: 12,
  PBP_BAD_PASS_TOV: 0,
  PBP_COVERAGE: { TOTAL: 40 },
};

const renderChart = (lineType, averages = [filtered, season]) =>
  render(
    <ChartComponent
      gameLogs={games}
      lineType={lineType}
      lineValue=""
      averages={averages}
      onOpenPlayByPlay={() => {}}
    />,
  );

const strip = () => screen.queryByRole('region', { name: 'Advanced strip' });
const title = () => strip().querySelector('.pbp-strip-title');
const cells = () =>
  [...strip().querySelectorAll('.pbp-strip-cell')].map((cell) =>
    [...cell.children].map((part) => part.textContent),
  );
const valueOf = (label) =>
  within(strip()).getByText(label).parentElement.querySelector('.pbp-strip-value');

test('PTS shows its four metrics in order, filtered against season', () => {
  renderChart('PTS');
  expect(cells()).toEqual([
    ['Shot quality', '55.0%', 'from 50.0%'],
    ['Unassisted FG%', '40.0%', 'from 50.0%'],
    ['Shooting fouls drawn', '3.0', 'from 3.0'],
    ['And-one frequency', '–', 'from 8.0%'],
  ]);
});

test('AST shows assist points and bad pass turnovers', () => {
  renderChart('AST');
  expect(cells()).toEqual([
    ['Assist points', '14.2', 'from 12.0'],
    ['Bad pass turnovers', '1.3', 'from 0.0'],
  ]);
});

test('every Line Type in the table reads its metrics; others show no strip', () => {
  const all = Object.fromEntries(
    [
      'PBP_SHOT_QUALITY',
      'PBP_SELF_FG_PCT',
      'PBP_PUTBACK_PTS',
      'PBP_SECOND_CHANCE_PTS',
      'PBP_AVG_2PT_DISTANCE',
      'PBP_AVG_3PT_DISTANCE',
      'PBP_SELF_OREB',
      'PBP_AST_POINTS',
      'PBP_LIVE_TOV',
      'PBP_DEAD_TOV',
      'PBP_BAD_PASS_TOV',
      'PBP_LOST_BALL_TOV',
      'PBP_SHOOTING_FOULS_DRAWN',
      'PBP_2PT_FOULS_DRAWN',
      'PBP_3PT_FOULS_DRAWN',
      'PBP_AND_ONE_PCT',
      'PBP_PENALTY_PTS',
      'PBP_BAD_PASS_STL',
      'PBP_LOST_BALL_STL',
      'PBP_RECOVERED_BLK',
    ].map((key) => [key, 0.5]),
  );
  const labels = (lineType) => {
    const { unmount } = renderChart(lineType, [all, all]);
    const shown = strip() && cells().map(([label]) => label);
    unmount();
    return shown;
  };
  const scoring = ['Shot quality', 'Unassisted FG%', '2PT distance', 'Putback points'];
  const threes = ['3PT distance', 'Shot quality', '3PT fouls drawn', 'Unassisted FG%'];
  const freeThrows = ['Shooting fouls drawn', 'Penalty points', 'And-one frequency'];
  const combo = ['Shot quality', 'Assist points', 'Shooting fouls drawn'];
  const steals = ['Bad pass steals', 'Lost ball steals'];
  expect({
    PTS: labels('PTS'),
    FGM: labels('FGM'),
    FGA: labels('FGA'),
    FG2M: labels('FG2M'),
    FG2A: labels('FG2A'),
    FG3M: labels('FG3M'),
    FG3A: labels('FG3A'),
    FTM: labels('FTM'),
    FTA: labels('FTA'),
    REB: labels('REB'),
    AST: labels('AST'),
    TOV: labels('TOV'),
    STL: labels('STL'),
    BLK: labels('BLK'),
    STKS: labels('STKS'),
    PRA: labels('PRA'),
    PA: labels('PA'),
    FD_PTS: labels('FD_PTS'),
    PR: labels('PR'),
    RA: labels('RA'),
    MIN: labels('MIN'),
    OREB: labels('OREB'),
  }).toEqual({
    PTS: ['Shot quality', 'Unassisted FG%', 'Shooting fouls drawn', 'And-one frequency'],
    FGM: scoring,
    FGA: scoring,
    FG2M: scoring,
    FG2A: scoring,
    FG3M: threes,
    FG3A: threes,
    FTM: freeThrows,
    FTA: freeThrows,
    REB: ['Own misses rebounded', 'Putback points', 'Second chance points'],
    AST: ['Assist points', 'Bad pass turnovers'],
    TOV: [
      'Live ball turnovers',
      'Dead ball turnovers',
      'Bad pass turnovers',
      'Lost ball turnovers',
    ],
    STL: steals,
    BLK: ['Blocks recovered'],
    STKS: [...steals, 'Blocks recovered'],
    PRA: combo,
    PA: combo,
    FD_PTS: combo,
    PR: ['Shot quality', 'Shooting fouls drawn', 'Own misses rebounded'],
    RA: ['Assist points', 'Own misses rebounded'],
    MIN: null,
    OREB: null,
  });
});

test('Line Type None shows no strip', () => {
  renderChart('None');
  expect(strip()).toBeNull();
});

test('the strip hides when none of its metrics has a value on either side', () => {
  const noPts = (row) => ({
    ...row,
    PBP_SHOT_QUALITY: null,
    PBP_SELF_FG_PCT: null,
    PBP_SHOOTING_FOULS_DRAWN: null,
    PBP_AND_ONE_PCT: null,
  });
  renderChart('PTS', [noPts(filtered), noPts(season)]);
  expect(strip()).toBeNull();
});

test('an older response without play-by-play fields shows no strip', () => {
  renderChart('PTS', [
    { PTS: 24, MIN: 34 },
    { PTS: 22, MIN: 33 },
  ]);
  expect(strip()).toBeNull();
});

test('more than 5% above season is up, more than 5% below is down, else flat', () => {
  renderChart('PTS');
  expect(valueOf('Shot quality')).toHaveClass('pbp-strip-value is-up', { exact: true });
  expect(valueOf('Unassisted FG%')).toHaveClass('pbp-strip-value is-down', { exact: true });
  expect(valueOf('Shooting fouls drawn')).toHaveClass('pbp-strip-value', { exact: true });
  expect(valueOf('And-one frequency')).toHaveClass('pbp-strip-value', { exact: true });
});

test('exactly 5% either side of season stays neutral', () => {
  renderChart('AST', [
    { ...filtered, PBP_AST_POINTS: 2.1, PBP_BAD_PASS_TOV: 1.9 },
    { ...season, PBP_AST_POINTS: 2, PBP_BAD_PASS_TOV: 2 },
  ]);
  expect(valueOf('Assist points')).toHaveClass('pbp-strip-value', { exact: true });
  expect(valueOf('Bad pass turnovers')).toHaveClass('pbp-strip-value', { exact: true });
});

test('filtered games without play-by-play show season values but no All metrics link', () => {
  const none = Object.fromEntries(
    Object.keys(filtered)
      .filter((key) => key.startsWith('PBP_') && key !== 'PBP_COVERAGE')
      .map((key) => [key, null]),
  );
  renderChart('AST', [
    { ...filtered, ...none, PBP_COVERAGE: { TOTAL: 2, PBP_AST_POINTS: 0, PBP_BAD_PASS_TOV: 0 } },
    season,
  ]);
  expect(cells()).toEqual([
    ['Assist points', '–', 'from 12.0'],
    ['Bad pass turnovers', '–', 'from 0.0'],
  ]);
  expect(within(strip()).queryByRole('button', { name: 'All 20 metrics →' })).toBeNull();
});

test('a season value of zero leaves the filtered value neutral', () => {
  renderChart('AST');
  expect(valueOf('Assist points')).toHaveClass('pbp-strip-value is-up', { exact: true });
  expect(valueOf('Bad pass turnovers')).toHaveClass('pbp-strip-value', { exact: true });
});

test('the title is Advanced alone, however many games have play-by-play', () => {
  const coverage = { TOTAL: 10, PBP_SHOT_QUALITY: 7 };
  renderChart('PTS', [{ ...filtered, PBP_COVERAGE: coverage }, season]);
  expect(title().textContent).toBe('Advanced');
});

test('touches and passes lead the stats they explain, and are left out until a game has them', () => {
  const tracked = (row, touches, passes) => ({ ...row, TOUCHES: touches, PASSES_MADE: passes });
  const { unmount } = renderChart('AST', [tracked(filtered, 82.6, 62.3), tracked(season, 74, 60)]);
  expect(cells().slice(0, 3)).toEqual([
    ['Touches', '82.6', 'from 74.0'],
    ['Passes made', '62.3', 'from 60.0'],
    ['Assist points', '14.2', 'from 12.0'],
  ]);
  expect(within(strip()).getByRole('button', { name: 'All 22 metrics →' })).toBeVisible();
  unmount();

  renderChart('AST', [tracked(filtered, null, null), tracked(season, null, null)]);
  expect(cells().map(([label]) => label)).toEqual(['Assist points', 'Bad pass turnovers']);
  expect(within(strip()).getByRole('button', { name: 'All 20 metrics →' })).toBeVisible();
});

test('play-by-play no season game has is left out beside the tracking values', () => {
  const none = { PBP_AST_POINTS: null, PBP_BAD_PASS_TOV: null };
  const coverage = { TOTAL: 10, PBP_AST_POINTS: 0, PBP_BAD_PASS_TOV: 0 };
  const row = { AST: 6, MIN: 34, TOUCHES: 80, ...none, PBP_COVERAGE: coverage };
  renderChart('AST', [row, row]);
  expect(cells()).toEqual([['Touches', '80.0', 'from 80.0']]);
});

test('the link opens the category of the charted stat, not of its touches', () => {
  const onOpen = jest.fn();
  render(
    <ChartComponent
      gameLogs={games}
      lineType="PTS"
      lineValue=""
      averages={[
        { ...filtered, TOUCHES: 80 },
        { ...season, TOUCHES: 80 },
      ]}
      onOpenPlayByPlay={onOpen}
    />,
  );
  fireEvent.click(within(strip()).getByRole('button', { name: 'All 21 metrics →' }));
  expect(onOpen).toHaveBeenCalledWith('Scoring');
});

test('the strip closes the stat band, above the applied-filter chips', () => {
  renderChart('AST', [{ ...filtered, POTENTIAL_AST: 11.2 }, season]);
  const band = document.querySelector('.stats-band');
  expect(band.lastElementChild).toBe(strip());
  expect(band.nextElementSibling).toBe(document.querySelector('.chart-filters'));
});
