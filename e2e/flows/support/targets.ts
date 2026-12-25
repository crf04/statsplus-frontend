// Steps both Targets flow files take through the Lab.
import { expect } from 'e2e';
import type { Screen } from 'e2e';

export const threshold = async (screen: Screen, percent: number) => {
  const slider = screen.getByLabel('Qualifier 1 threshold percent');
  await slider.fill(String(percent));
  await expect(slider).toHaveValue(String(percent));
};

export const composeAssists = async (screen: Screen) => {
  await screen.getByRole('button', '+ New Target').tap();
  await screen.getByRole('combobox', 'Opponent').selectOption({ value: 'ATL' });
  await screen.getByLabel('Qualifier 1 diet base').selectOption({ value: 'assist_locations' });
  await screen.getByLabel('Qualifier 1 slice').selectOption({ value: 'AtRimAssists' });
  await threshold(screen, 30);
};

export const sampleCount = (screen: Screen) =>
  screen
    .getByRole('region', { name: /Lab · Backtest/ })
    .getByRole('list', 'Backtest summary')
    .getByRole('listitem', 'Player-games');
