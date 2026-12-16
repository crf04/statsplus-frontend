import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import GameLogFilter from './GameLogFilter';
import { apiClient } from './config';

// The real chart and Game Logs, so the strip's link opens the view Game Logs shows.
jest.mock('react-chartjs-2', () => ({ Bar: () => null }));
jest.mock('./chartSetup', () => ({}));
jest.mock('./PlayByPlayChart', () => ({ __esModule: true, default: () => null }));
jest.mock('./MetricsDashboardRow', () => ({ __esModule: true, default: () => null }));
jest.mock('./AppliedFilters', () => ({ __esModule: true, default: () => null }));
jest.mock('./seasonsApi', () => ({
  fetchSeasons: () => Promise.resolve({ seasons: ['2025-26'], defaultSeason: '2025-26' }),
}));
jest.mock('./config', () => ({
  apiClient: { get: jest.fn() },
  getApiUrl: (name) => `/api/${name.toLowerCase()}`,
}));
jest.mock('./contexts/AuthContext', () => ({
  useAuth: () => ({ isAuthenticated: true, loading: false }),
}));
jest.mock('./savedFilterSetsApi', () => ({
  fetchSavedFilterSets: jest.fn(() => Promise.resolve([])),
  subscribeSavedFilterSets: jest.fn(() => () => {}),
}));
jest.mock('./NaturalLanguageQuery', () => ({ __esModule: true, default: () => null }));
jest.mock('./FilterOptions', () => ({ __esModule: true, default: () => null }));
jest.mock('./PlayerProfile', () => ({ __esModule: true, default: () => null }));
jest.mock('./OpposingTeamProfile', () => ({ __esModule: true, default: () => null }));
jest.mock('./PlayerStatsCards', () => ({ __esModule: true, default: () => null }));
jest.mock('./PerformanceAverages', () => ({ __esModule: true, default: () => null }));

global.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
window.matchMedia = () => ({ matches: false });

const pbp = {
  PBP_SHOT_QUALITY: 0.52,
  PBP_SELF_FG_PCT: 0.4,
  PBP_AST_POINTS: 14,
  PBP_BAD_PASS_TOV: 1,
};
const coverage = {
  TOTAL: 1,
  PBP_SHOT_QUALITY: 1,
  PBP_SELF_FG_PCT: 1,
  PBP_AST_POINTS: 1,
  PBP_BAD_PASS_TOV: 1,
};
const GAME_LOGS = {
  game_logs: [
    { GAME_DATE: '2026-01-05', MATCHUP: 'GSW vs. BOS', MIN: 34, PTS: 31, AST: 6, ...pbp },
  ],
  averages: [{ PTS: 31, AST: 6, MIN: 34, ...pbp, PBP_COVERAGE: coverage }],
  season_averages: [{ PTS: 27.5, AST: 5, MIN: 33, ...pbp, PBP_COVERAGE: coverage }],
};

let scrolled;
beforeEach(() => {
  scrolled = [];
  // Each scroll records its target and whether the opened view had rendered.
  Element.prototype.scrollIntoView = function scrollIntoView() {
    scrolled.push([this, Boolean(screen.queryByRole('table', { name: 'Play-by-play averages' }))]);
  };
  apiClient.get.mockImplementation((url) =>
    url === '/api/game_logs' ? Promise.resolve({ data: GAME_LOGS }) : new Promise(() => {}),
  );
});

afterEach(() => {
  delete Element.prototype.scrollIntoView;
  jest.clearAllMocks();
});

test("All 20 metrics opens Game Logs' Play-by-play view on the strip's first category", async () => {
  render(
    <MemoryRouter initialEntries={['/?player_name=Stephen+Curry&game_filter=10&line_type=AST']}>
      <GameLogFilter />
    </MemoryRouter>,
  );

  const toggle = await screen.findByRole('button', { name: 'Play-by-play' });
  expect(toggle).toHaveAttribute('aria-pressed', 'false');

  fireEvent.click(screen.getByRole('button', { name: 'All 20 metrics →' }));

  expect(toggle).toHaveAttribute('aria-pressed', 'true');
  const categories = within(screen.getByRole('group', { name: 'Play-by-play category' }));
  expect(categories.getByRole('button', { name: 'Playmaking' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(categories.getByRole('button', { name: 'Scoring' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  expect(scrolled).toEqual([[toggle.closest('.game-logs-main'), true]]);
});
