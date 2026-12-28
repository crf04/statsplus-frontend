import { averages, expect, gameLogs, installApiContract } from '../fixtures/courtai';
import { test } from '../fixtures/deployedSmoke';

const serializedGameLogs = [
  { ...gameLogs[0], GAME_DATE: '2026-04-12', WL: 'W', TOV: 3 },
  {
    ...gameLogs[0],
    GAME_DATE: '2026-04-12T00:00:00',
    WL: 'L',
    TOV: 2,
  },
  {
    ...gameLogs[0],
    GAME_DATE: 'Sun, 12 Apr 2026 00:00:00 GMT',
    WL: undefined,
    TOV: 1,
  },
];

const p1AnalyticsOverrides = {
  '/api/games/game_logs': {
    body: {
      game_logs: serializedGameLogs,
      averages: [averages],
      season_averages: [{ ...averages }],
      next_game: 'Atlanta Hawks',
    },
  },
};

test.describe('P1 game-log analytics', () => {
  test('@critical renders canonical game-log fields without shifting calendar dates', async ({
    authenticatedPage: page,
  }) => {
    await page.goto('/');
    await page.getByRole('textbox').fill('LeBron James last 10 games');
    await page.getByRole('textbox').press('Enter');

    await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();
    const januaryTenth = page.getByRole('row').filter({ hasText: '1/10' });

    await expect(januaryTenth).toHaveCount(1);
    await expect(januaryTenth.getByRole('cell').nth(2)).toHaveText('W');
    await expect(januaryTenth.getByRole('cell').nth(19)).toHaveText('3');
    await expect(januaryTenth.getByRole('cell').nth(14)).toHaveText('14');
    await expect(januaryTenth.getByRole('cell').nth(16)).toHaveText('17');
    const januaryEighth = page.getByRole('row').filter({ hasText: '1/8' }).getByRole('cell');
    await expect(januaryEighth.nth(14)).toHaveText('–');
    await expect(januaryEighth.nth(16)).toHaveText('–');
    const per36Card = page
      .getByRole('heading', { name: 'Per 36 Minutes Comparison' })
      .locator('..');
    await expect(per36Card.getByText('53.8%', { exact: true })).toHaveCount(2);
    await page.getByRole('button', { name: 'Advanced', exact: true }).click();
    await expect(januaryTenth.getByRole('cell').nth(4)).toHaveText('9');
    await expect(januaryTenth.getByRole('cell').nth(6)).toHaveText('54.7%');
    await expect(januaryEighth.nth(4)).toHaveText('–');
    await expect(
      page.getByRole('table', { name: 'Advanced averages' }).getByText('1/2 games'),
    ).toHaveCount(14);
    await page.getByLabel('Chart metric').selectOption('PBP_PUTBACK_PTS');
    await expect(page.getByRole('img', { name: 'Putback points by game' })).toBeVisible();
    await page.getByRole('button', { name: 'Defense', exact: true }).click();
    await expect(page.getByLabel('Chart metric')).toHaveValue('RIM_DFGA');
    await page.getByRole('button', { name: 'Playmaking', exact: true }).click();
    await expect(januaryTenth.getByRole('cell').nth(4)).toHaveText('68');
    await expect(januaryEighth.nth(4)).toHaveText('–');
  });
  test('play-by-play filter retains a recorded zero', async ({ authenticatedPage: page }) => {
    await page.goto('/?player_name=LeBron+James&self_filters%5BPBP_LIVE_TOV%5D=0%2C0');
    await expect(page.getByRole('row').filter({ hasText: '1/10' })).toHaveCount(1);
    await expect(page.getByRole('row').filter({ hasText: '1/8' })).toHaveCount(0);
  });

  test('a range on a tracking stat leaves out a game that has no value for it', async ({
    authenticatedPage: page,
  }) => {
    await page.goto('/?player_name=LeBron+James&self_filters%5BPOTENTIAL_AST%5D=0%2C20');

    await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: '1/10' })).toHaveCount(1);
    await expect(page.getByRole('row').filter({ hasText: '1/8' })).toHaveCount(0);
  });

  for (const timezoneId of ['UTC', 'America/Chicago', 'Asia/Tokyo']) {
    test.describe(`serialized calendar dates in ${timezoneId}`, () => {
      test.use({ timezoneId });

      test('@critical keeps the game-log table on the backend calendar day', async ({
        authenticatedPage: page,
      }) => {
        await installApiContract(page, p1AnalyticsOverrides);
        await page.goto('/?player_name=LeBron+James');

        await expect(page.getByRole('heading', { name: 'Game Logs', exact: true })).toBeVisible();
        const gameLogsCard = page.getByRole('table', { name: 'Game Logs' });
        await expect(gameLogsCard.getByRole('cell', { name: '4/12', exact: true })).toHaveCount(3);
        await expect(gameLogsCard.getByRole('cell', { name: '-', exact: true })).toBeVisible();
      });
    });
  }
});
