import { expect, type Page, test } from '@playwright/test';

/** What the app does when the browser won't save, or holds something it can't read. */

const GARDEN = 'garden-planner-autosave';

/** Makes the page's storage refuse every write, as a full one does. */
async function fillStorage(page: Page) {
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
}

test('says so, and keeps running, when the garden cannot be saved', async ({ page }) => {
  await page.goto('./?fixture=garden-mixed');
  await expect(page.getByText('Garden Planner')).toBeVisible();
  await fillStorage(page);
  await page.evaluate(() =>
    (
      window as unknown as {
        __gardenStore: { getState(): { updateGarden(u: { name: string }): void } };
      }
    ).__gardenStore
      .getState()
      .updateGarden({ name: 'Back yard' }),
  );
  const notice = page.getByRole('alert');
  await expect(notice).toContainText("won't save your latest changes to the garden");
  await expect(page.getByText('Garden Planner')).toBeVisible();

  // Still there, and still dismissible, over the season plan, which isn't saved either.
  await page.getByRole('button', { name: 'Season plan' }).click();
  await expect(notice).toContainText('garden and season plan');
  await page.screenshot({ path: 'test-results/save-notice.png' });
  await page.getByRole('button', { name: 'Dismiss' }).click();
  await expect(notice).toBeEmpty();
  await expect(page.getByRole('dialog', { name: 'Season plan' })).toBeVisible();
});

test('keeps a damaged garden and says so', async ({ page }) => {
  const half = '{"version":1,"name":"Ros';
  await page.addInitScript(
    ([key, text]) => {
      if (localStorage.getItem(`${key}-damaged`) === null) localStorage.setItem(key, text);
      localStorage.setItem('garden-planner-welcome-seen', '1');
    },
    [GARDEN, half],
  );
  await page.goto('./');
  await expect(page.getByRole('alert')).toContainText("garden saved in this browser couldn't be");
  expect(await page.evaluate((key) => localStorage.getItem(`${key}-damaged`), GARDEN)).toBe(half);
  await page.reload();
  await expect(page.getByText('Garden Planner')).toBeVisible();
  await expect(page.getByRole('alert')).toBeEmpty();
});
