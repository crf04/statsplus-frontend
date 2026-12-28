import { E2E_AUTH_STORAGE_KEY, expect, installApiContract, test } from '../fixtures/courtai';

const LINKS = ['Search', 'Matchups', 'Minutes', 'Targets', 'Research', 'Connect'];

// A cut-off Connect link hid the page new accounts need most (crf04/statsplus#641).
for (const signedIn of [false, true]) {
  test(`every menu link fits a phone, signed ${signedIn ? 'in' : 'out'}`, async ({ page }) => {
    if (signedIn) {
      await page.addInitScript(
        (key) => window.localStorage.setItem(key, 'true'),
        E2E_AUTH_STORAGE_KEY,
      );
    }
    await installApiContract(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/privacy');
    const links = page.getByRole('navigation', { name: 'Primary' }).locator('.app-links a');
    await expect(links).toHaveText(LINKS);
    await page.evaluate(() => document.fonts.ready);
    for (const width of [390, 375, 360]) {
      await page.setViewportSize({ width, height: 844 });
      const cutOff = await links.evaluateAll((nodes) => {
        const row = nodes[0].parentElement.getBoundingClientRect();
        return nodes
          .filter((node) => {
            const { left, right } = node.getBoundingClientRect();
            return left < row.left - 0.5 || right > row.right + 0.5;
          })
          .map((node) => node.textContent);
      });
      expect(cutOff, `${width}px`).toEqual([]);
    }
  });
}
