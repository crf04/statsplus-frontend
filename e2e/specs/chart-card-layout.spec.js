import { averages, expect, test } from '../fixtures/courtai';

// Every title, value and corner note sits inside its own card without touching
// another, at desktop widths, around the strip's narrow threshold, and on a phone.
const collisions = (page) =>
  page.locator('.metrics-row').evaluate((row) =>
    [...row.querySelectorAll('.metric-card')].flatMap((card) => {
      const box = card.getBoundingClientRect();
      // The text's own extent: a block keeps the card's width while its
      // unwrapped text runs past it.
      const parts = [...card.querySelectorAll('.metric-title, .metric-value, .metric-corner')].map(
        (part) => {
          const text = document.createRange();
          text.selectNodeContents(part);
          return { name: part.textContent, edge: text.getBoundingClientRect() };
        },
      );
      const outside = parts
        .filter(({ edge }) => edge.left < box.left - 0.5 || edge.right > box.right + 0.5)
        .map(({ name }) => `outside: ${name}`);
      const touching = parts.flatMap((a, i) =>
        parts
          .slice(i + 1)
          .filter(
            (b) =>
              a.edge.left < b.edge.right &&
              b.edge.left < a.edge.right &&
              a.edge.top < b.edge.bottom &&
              b.edge.top < a.edge.bottom,
          )
          .map((b) => `overlap: ${a.name} / ${b.name}`),
      );
      return [...outside, ...touching];
    }),
  );

for (const width of [1920, 1440, 1280, 992, 768, 576, 390]) {
  test(`the stat cards fit their text at ${width}px`, async ({ authenticatedPage: page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/?player_name=Stephen+Curry');
    await expect(page.locator('.metric-card')).toHaveCount(3);
    await expect(page.locator('.metric-card').first()).toContainText('PTS avg');
    expect(await collisions(page)).toEqual([]);
  });
}

// Each card's top-left corner, rounded to the pixel.
const cardCorners = (page) =>
  page.locator('.metric-card').evaluateAll((cards) =>
    cards.map((card) => {
      const { left, top } = card.getBoundingClientRect();
      return [Math.round(left), Math.round(top)];
    }),
  );

// A double-digit rebound line is the widest the four cards have to fit: the
// contract serves these averages, filtered and season, to the rebound tests.
test.describe('four rebound cards', () => {
  const original = { REB: averages.REB, REB_CHANCES: averages.REB_CHANCES };
  test.beforeEach(() => Object.assign(averages, { REB: 12.34, REB_CHANCES: 18.8 }));
  test.afterEach(() => Object.assign(averages, original));

  // A rebound chart adds the Chances card: four cards, two by two on a phone.
  // 1100-640 put the band just above its 620px narrow threshold.
  for (const width of [1920, 1440, 1280, 1100, 992, 900, 768, 700, 640, 576, 390]) {
    test(`the four rebound stat cards fit their text at ${width}px`, async ({
      authenticatedPage: page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/?player_name=Stephen+Curry');
      await page.getByLabel('Line Type:').selectOption('REB');
      await expect(page.locator('.metric-card')).toHaveCount(4);
      await expect(page.locator('.metric-card').first()).toContainText('12.34');
      await expect(page.locator('.metric-card').last()).toContainText('Chances');
      expect(await collisions(page)).toEqual([]);
    });
  }

  test('the four rebound stat cards sit two by two on a phone', async ({
    authenticatedPage: page,
  }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto('/?player_name=Stephen+Curry');
    await page.getByLabel('Line Type:').selectOption('REB');
    await expect(page.locator('.metric-card')).toHaveCount(4);
    const [[left1, top1], [left2, top2], [left3, top3], [left4, top4]] = await cardCorners(page);
    expect([top2, left3, top4, left4]).toEqual([top1, left1, top3, left2]);
    expect(left2).toBeGreaterThan(left1);
    expect(top3).toBeGreaterThan(top1);
  });
});
