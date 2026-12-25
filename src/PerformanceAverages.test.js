import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PerformanceAverages from './PerformanceAverages';

describe('PerformanceAverages', () => {
  test('renders FG_PCT as an unscaled percentage while counts stay per 36', () => {
    render(
      <PerformanceAverages
        averages={[
          { MIN: 20, FG_PCT: 0.5, PTS: 10 },
          { MIN: 40, FG_PCT: 0.6, PTS: 20 },
        ]}
        appliedFilters={{}}
      />,
    );

    const fgPctCard = screen.getByText('FG_PCT').closest('.compact-stat-card');
    expect(within(fgPctCard).getByText('50.0%')).toBeVisible();
    expect(within(fgPctCard).getByText('60.0%')).toBeVisible();
    expect(within(fgPctCard).getByText('↘')).toBeVisible();
    expect(within(fgPctCard).getByText('50.0%')).toHaveStyle({ color: 'var(--ct-miss)' });

    const pointsCard = screen.getByText('PTS').closest('.compact-stat-card');
    expect(within(pointsCard).getAllByText('18.0')).toHaveLength(2);
  });

  test('renders usage and conversion rates unscaled while Misc counts stay per 36', async () => {
    render(
      <PerformanceAverages
        averages={[
          { MIN: 20, USG_PCT: 25, REB_CONV_PCT: 0.4, AST_CONV_PCT: 0.5, POTENTIAL_AST: 5 },
          { MIN: 40, USG_PCT: 25, REB_CONV_PCT: 0.5, AST_CONV_PCT: 0.625, POTENTIAL_AST: 10 },
        ]}
        appliedFilters={{}}
      />,
    );
    await userEvent.click(screen.getByText('Misc'));

    const card = (stat) => screen.getByText(stat).closest('.compact-stat-card');
    const color = (stat) => card(stat).querySelector('.compact-value-filtered').style.color;
    expect(card('USG_PCT').textContent).toBe('USG_PCT→25.0%vs25.0%');
    expect(color('USG_PCT')).toBe('var(--ct-dim)');
    expect(card('REB_CONV_PCT').textContent).toBe('REB_CONV_PCT↘40.0%vs50.0%');
    expect(color('REB_CONV_PCT')).toBe('var(--ct-miss)');
    expect(card('AST_CONV_PCT').textContent).toBe('AST_CONV_PCT↘50.0%vs62.5%');
    expect(color('AST_CONV_PCT')).toBe('var(--ct-miss)');
    expect(card('POTENTIAL_AST').textContent).toBe('POTENTIAL_AST→9.0vs9.0');
  });

  test.each([
    [10.4, 10, '→', 'var(--ct-dim)'],
    [10.6, 10, '↗', 'var(--ct-hit)'],
    [9.6, 10, '→', 'var(--ct-dim)'],
    [9.4, 10, '↘', 'var(--ct-miss)'],
    [0, 0, '→', 'var(--ct-dim)'],
    [2, 0, '↗', 'var(--ct-hit)'],
    [null, 10, '', 'var(--ct-gold)'],
  ])('PTS of %s against a season %s reads %s', (filtered, season, arrow, color) => {
    render(
      <PerformanceAverages
        averages={[
          { MIN: 36, PTS: filtered },
          { MIN: 36, PTS: season },
        ]}
        appliedFilters={{}}
      />,
    );
    const card = screen.getByText('PTS').closest('.compact-stat-card');
    expect(card.querySelector('.compact-comparison-icon').textContent).toBe(arrow);
    expect(card.querySelector('.compact-value-filtered').style.color).toBe(color);
  });

  test('Misc shows only its listed keys, not tracking or play-by-play keys', async () => {
    // Every averages key a production game-logs response carries today, in its
    // order, plus the tracking keys of crf04/statsplus#564.
    const response = {
      MIN: 30,
      PTS: 20,
      REB: 6,
      AST: 4,
      PRA: 30,
      PA: 24,
      PR: 26,
      RA: 10,
      FD_PTS: 35,
      FGM: 7,
      FGA: 15,
      FG_PCT: 0.467,
      FG2A: 10,
      FG2M: 5,
      FG3M: 2,
      FG3A: 5,
      FTM: 4,
      FTA: 5,
      OREB: 1,
      DREB: 5,
      TOV: 2,
      STL: 1,
      BLK: 1,
      PF: 2,
      STKS: 2,
      REB_CHANCES: 10,
      REB_CONV_PCT: 0.6,
      POTENTIAL_AST: 8,
      AST_CONV_PCT: 0.5,
      USG_PCT: 25,
      PBP_SHOT_QUALITY: 0.52,
      PBP_AST_POINTS: 12,
      PBP_COVERAGE: { TOTAL: 5, PBP_SHOT_QUALITY: 5, PBP_AST_POINTS: 5 },
      TOUCHES: 60,
      PASSES_MADE: 40,
      PASSES_RECEIVED: 42,
      SECONDARY_AST: 1,
      FT_AST: 1,
      AST_PTS_CREATED: 10,
      CONTESTED_FGM: 3,
      CONTESTED_FGA: 8,
      UNCONTESTED_FGM: 4,
      UNCONTESTED_FGA: 7,
      RIM_DFGM: 2,
      RIM_DFGA: 4,
      DIST_MILES: 2.4,
      AVG_SPEED: 4.3,
    };
    const { container } = render(
      <PerformanceAverages averages={[response, response]} appliedFilters={{}} />,
    );

    await userEvent.click(screen.getByText('Misc'));

    const shown = [...container.querySelectorAll('.compact-stat-name')].map(
      (name) => name.textContent,
    );
    expect(shown).toEqual([
      'FD_PTS',
      'REB_CHANCES',
      'REB_CONV_PCT',
      'POTENTIAL_AST',
      'AST_CONV_PCT',
      'USG_PCT',
    ]);
  });

  const averages = [
    { MIN: 20, PTS: 10 },
    { MIN: 40, PTS: 20 },
  ];

  test('states the filtered sample against the whole season', () => {
    render(
      <PerformanceAverages
        averages={averages}
        appliedFilters={{}}
        sampleSize={{ filtered: 12, season: 71 }}
      />,
    );
    expect(screen.getByText('12 of 71 games')).toBeVisible();
  });

  test('counts only the filtered games when the season size is unknown', () => {
    render(
      <PerformanceAverages
        averages={averages}
        appliedFilters={{}}
        sampleSize={{ filtered: 1, season: null }}
      />,
    );
    expect(screen.getByText('1 game')).toBeVisible();
  });

  test('states an emptied sample rather than hiding it', () => {
    render(
      <PerformanceAverages
        averages={[{}, { MIN: 40, PTS: 20 }]}
        appliedFilters={{}}
        sampleSize={{ filtered: 0, season: 71 }}
      />,
    );
    expect(screen.getByText('0 of 71 games')).toBeVisible();
  });

  test('says nothing about the sample when the season has no averages', () => {
    render(
      <PerformanceAverages
        averages={[{}, {}]}
        appliedFilters={{}}
        sampleSize={{ filtered: 0, season: 0 }}
      />,
    );
    expect(screen.queryByText(/\bgames?\b/)).not.toBeInTheDocument();
  });

  test('says nothing about the sample before a result arrives', () => {
    render(<PerformanceAverages averages={averages} appliedFilters={{}} sampleSize={null} />);
    expect(screen.queryByText(/\bgames?\b/)).not.toBeInTheDocument();
  });
});
