import { describeSavedFilterSet } from './savedFilterSetDescription';

test('saved play-by-play ranges keep their query key and display the stat name', () => {
  const saved = describeSavedFilterSet('player_name=LeBron+James&self_filters[PBP_LIVE_TOV]=0,1');
  expect(saved.parameters).toEqual([
    { key: 'self_filters[PBP_LIVE_TOV]', label: 'Live ball turnovers ≤ 1' },
  ]);
});
