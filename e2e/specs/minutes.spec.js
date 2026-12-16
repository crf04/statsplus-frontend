import tonight from '../fixtures/minutes-2026-12-14.json';
import { E2E_AUTH_STORAGE_KEY, expect, installApiContract, test } from '../fixtures/courtai';

const index = {
  dates: [{ date: '2026-12-14', games: 3, flags: 4, score: null }],
  record: { players: 251, read: 4.02, l5: 4.27, flags: 34, flag_hits: 25 },
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript((key) => window.localStorage.setItem(key, 'true'), E2E_AUTH_STORAGE_KEY);
  await installApiContract(page);
  await page.route(/\/api\/minutes\/slates$/, (route) => route.fulfill({ json: index }));
  await page.route(/\/api\/minutes\/slates\/2026-12-14$/, (route) =>
    route.fulfill({ json: tonight }),
  );
});

// The home page's stylesheet once carried a legacy gold-gradient .minutes-card
// rule. Loaded after the Minutes styles (open Minutes, visit Search, come
// back), it won the cascade and painted every card gold.
test('Minutes cards keep their own surface after the home page loads its styles', async ({
  page,
}) => {
  const nav = page.getByRole('navigation', { name: 'Primary' });
  await page.goto('/minutes');
  await expect(page.getByRole('article', { name: 'TOR @ CHA' })).toBeVisible();
  await nav.getByRole('link', { name: 'Search', exact: true }).click();
  await expect(page).toHaveURL('/');
  await nav.getByRole('link', { name: 'Minutes' }).click();
  await expect(page.getByRole('article', { name: 'TOR @ CHA' })).toBeVisible();
  const backgrounds = await page
    .getByRole('article')
    .evaluateAll((cards) => cards.map((card) => getComputedStyle(card).backgroundImage));
  expect(backgrounds).toEqual(['none', 'none', 'none']);
});

// Players ruled out (crf04/statsplus#545): the full name and note on desktop, the
// short ones on a phone, and a newly out player in the miss colour in both themes.
const outRow = (page, label) =>
  page.getByRole('region', { name: 'CHI minutes' }).getByRole('button', { name: label });
const colour = (locator) => locator.evaluate((el) => getComputedStyle(el).color);

for (const theme of ['dark', 'light']) {
  test(`out rows show full names on desktop and short ones on a phone (${theme})`, async ({
    page,
  }) => {
    await page.addInitScript((t) => window.localStorage.setItem('courtai:theme', t), theme);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/minutes');
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    const dosunmu = outRow(page, 'Ayo Dosunmu, new tonight');
    const ball = outRow(page, 'Lonzo Ball, out all season');
    await expect(dosunmu.getByText('Ayo Dosunmu', { exact: true })).toBeVisible();
    await expect(dosunmu.getByText('new tonight', { exact: true })).toBeVisible();
    await expect(dosunmu.getByText('A. Dosunmu', { exact: true })).toBeHidden();
    await expect(ball.getByText('out all season', { exact: true })).toBeVisible();

    const label = page.getByRole('region', { name: 'CHI minutes' }).locator('.minutes-out-label');
    const newName = dosunmu.locator('.minutes-out-name');
    const oldName = ball.locator('.minutes-out-name');
    expect(await colour(newName)).toBe(await colour(label));
    expect(await colour(oldName)).not.toBe(await colour(label));

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(dosunmu.getByText('A. Dosunmu', { exact: true })).toBeVisible();
    await expect(dosunmu.getByText('Ayo Dosunmu', { exact: true })).toBeHidden();
    await expect(dosunmu.getByText('new', { exact: true })).toBeVisible();
    await expect(dosunmu.getByText('new tonight', { exact: true })).toBeHidden();
    await expect(ball.getByText('season', { exact: true })).toBeVisible();
    const ware = page
      .getByRole('region', { name: 'MIA minutes' })
      .getByRole('button', { name: "Kel'el Ware, out 1 game" });
    await expect(ware.getByText('1 game', { exact: true })).toBeVisible();
    await expect(ware.getByText('K. Ware', { exact: true })).toBeVisible();
  });
}
