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
