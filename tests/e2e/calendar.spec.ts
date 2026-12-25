import { expect, type Locator, type Page, test } from '@playwright/test';

/** Where the calendar puts a day's details, its controls, and its bars, at each size it has. */

const TWO_CROPS = [
  { id: 'a', cultivarId: 'lettuce', cropId: 'lettuce' },
  { id: 'b', cultivarId: 'tomato.roma', cropId: 'tomato' },
];

/** Opens a fixture with a season plan that has frost dates and `entries`. */
async function open(page: Page, query: string, entries: object[] = TWO_CROPS) {
  await page.clock.setFixedTime(new Date(2027, 0, 1));
  await page.addInitScript((entries) => {
    localStorage.setItem(
      'garden-planner-plans/p',
      JSON.stringify({
        id: 'p',
        version: 1,
        name: '2027 plan',
        year: 2027,
        climate: {
          source: 'typed',
          hemisphere: 'north',
          zone: '6b',
          lastFrost: '04-20',
          firstFrost: '10-14',
          frostPattern: 'seasonal',
        },
        orderLeadWeeks: 3,
        entries,
      }),
    );
  }, entries);
  await page.goto(`./?${query}`);
  await page.waitForSelector('[data-canvas-ready="true"]');
}

/** Opens Mar 21 in the calendar inside `where`, and checks nothing covers or leaves anything. */
async function checkDay(page: Page, where: Locator, beside: boolean, name: string) {
  const day = where.getByRole('button', { name: /^21\b/ });
  // By its number: the middle of a cell can be a bar, which opens that one step.
  await day.click({ position: { x: 6, y: 6 } });
  const details = where.getByRole('dialog', { name: 'Schedule details' });
  await expect(details).toContainText('Mar 21');
  await page.screenshot({ path: `test-results/deferred-fix-${name}.png` });

  const grid = await box(where.locator('[class*="_month_"] [class*="_grid_"]'));
  const panel = await box(details);
  if (beside) expect(panel.x).toBeGreaterThanOrEqual(grid.x + grid.width);
  else expect(panel.y).toBeGreaterThanOrEqual(grid.y + grid.height);

  // The controls stay as wide as the grid at most.
  const right = grid.x + grid.width + (beside ? 12 + panel.width : 0);
  for (const control of await where
    .locator('[class*="_controls_"]')
    .locator('button, select')
    .all()) {
    const { x, width } = await box(control);
    expect(x + width).toBeLessThanOrEqual(right + 1);
  }
}

async function box(locator: Locator) {
  const found = await locator.boundingBox();
  if (!found) throw new Error('not on the page');
  return found;
}

/** The parts of March's bars that say `label`, one for each week they are in. */
const bars = (where: Locator, label: RegExp) => where.getByTitle(label);
const words = (bar: Locator) => bar.locator('[class*="_barLabel_"]');

test('in the properties panel and the larger dialog', async ({ page }) => {
  await open(page, 'fixture=garden-mixed');
  await page.evaluate(() => {
    const ui = window.__uiStore.getState() as unknown as { setSelection(ids: string[]): void };
    ui.setSelection(['struct-1']);
  });
  await page.getByRole('button', { name: 'Schedule', exact: true }).click();
  await page.getByRole('tab', { name: 'Calendar' }).click();
  await showMarch(page.locator('body'));
  const panel = page.locator('[class*="_sidebar_"]').last();
  // One bar for each week of the window, not one for each day. A single day has no room for words.
  const sow = bars(panel, /^Lettuce.* · Sow outdoors$/);
  await expect(sow).toHaveCount(4);
  await expect(words(sow.nth(1))).toBeVisible();
  const order = bars(panel, /^Lettuce.* · Order/);
  await expect(order).toBeVisible();
  await expect(words(order)).toBeHidden();
  // The words are still there to be read out.
  await expect(panel.getByRole('button', { name: /^21\b.*Lettuce.* · Sow outdoors/ })).toHaveCount(
    1,
  );
  await checkDay(page, panel, false, 'panel');

  await panel.getByRole('button', { name: 'Larger' }).click();
  const dialog = page.getByRole('dialog', { name: /schedule$/ });
  await showMarch(dialog);
  await expect(words(bars(dialog, /^Lettuce.* · Order/))).toBeVisible();
  await checkDay(page, dialog, true, 'modal');
  await page.setViewportSize({ width: 900, height: 800 });
  await checkDay(page, dialog, false, 'modal-small-window');
});

test('in the tray schedule', async ({ page }) => {
  await open(page, 'fixture=nursery-with-seedlings&mode=nursery');
  await openTraySchedule(page);
  const popover = page.locator('[class*="_schedulePopover_"]');
  await showMarch(popover);
  await checkDay(page, popover, false, 'tray');
});

test('in the season plan', async ({ page }) => {
  await open(page, 'fixture=garden-mixed');
  await page.getByRole('button', { name: 'Season plan' }).click();
  const plan = page.getByRole('dialog', { name: 'Season plan' });
  await plan.getByRole('tab', { name: 'Calendar' }).click();
  await showMarch(plan);
  await checkDay(page, plan, true, 'plan');
  // All the season, with the details beside the month picked in.
  await plan.getByRole('button', { name: 'Full season' }).click();
  await plan.getByRole('dialog', { name: 'Schedule details' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/deferred-fix-plan-season.png' });
});

test('with six crops, says each one once a week and hides none', async ({ page }) => {
  const crops = ['asparagus', 'basil', 'carrot', 'lettuce', 'potato', 'tomato'];
  const entries = crops.map((c) => ({ id: c, cultivarId: c, cropId: c }));
  await open(page, 'fixture=garden-mixed', entries);
  await page.getByRole('button', { name: 'Season plan' }).click();
  const plan = page.getByRole('dialog', { name: 'Season plan' });
  await plan.getByRole('tab', { name: 'Calendar' }).click();
  await showMarch(plan);
  await page.screenshot({ path: 'test-results/left-six-crops.png' });
  await expect(plan.getByText(/^\+\d+ more$/)).toHaveCount(0);

  // No bar covers another, and none leaves the grid.
  const grid = await box(plan.locator('[class*="_month_"] [class*="_grid_"]'));
  const boxes = await Promise.all((await plan.locator('[class*="_bar_"]').all()).map(box));
  expect(boxes.length).toBeGreaterThan(10);
  for (const [i, a] of boxes.entries()) {
    expect(a.x).toBeGreaterThanOrEqual(grid.x);
    expect(a.x + a.width).toBeLessThanOrEqual(grid.x + grid.width + 1);
    for (const b of boxes.slice(i + 1)) {
      const apart =
        a.x + a.width <= b.x ||
        b.x + b.width <= a.x ||
        a.y + a.height <= b.y ||
        b.y + b.height <= a.y;
      expect(apart).toBe(true);
    }
  }
  await page.getByRole('button', { name: 'Full season' }).click();
  await page.screenshot({ path: 'test-results/left-six-crops-season.png' });
});

async function openTraySchedule(page: Page) {
  await page.evaluate(() =>
    (
      window.__uiStore.getState() as unknown as { setCurrentTrayId(id: string): void }
    ).setCurrentTrayId('tray-1'),
  );
  await page.getByRole('button', { name: 'Tray schedule' }).click();
  await page.getByRole('tab', { name: 'Calendar' }).click();
}

/** Steps the calendar to March 2027. */
async function showMarch(where: Locator) {
  const shown = where.locator('[class*="_navLabel_"]').last();
  for (let i = 0; i < 12 && (await shown.textContent()) !== 'March 2027'; i++) {
    const [name, year] = ((await shown.textContent()) ?? '').split(' ');
    const early = Number(year) < 2027 || ['January', 'February'].includes(name);
    await where
      .getByRole('button', { name: early ? 'Next month' : 'Previous month' })
      .last()
      .click();
  }
  await expect(shown).toHaveText('March 2027');
}
