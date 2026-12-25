import { expect, type Locator, type Page, test } from '@playwright/test';

/** Where the calendar puts a day's details, its controls, and its bars, at each size it has. */

const LETTUCE = { cultivarId: 'lettuce', cropId: 'lettuce' };

/** Opens a fixture with a season plan that has frost dates and two crops. */
async function open(page: Page, query: string) {
  await page.clock.setFixedTime(new Date(2027, 0, 1));
  await page.addInitScript((lettuce) => {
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
        entries: [
          { id: 'a', ...lettuce },
          { id: 'b', cultivarId: 'tomato.roma', cropId: 'tomato' },
        ],
      }),
    );
  }, LETTUCE);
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

/** The width of a bar's words on the screen: 1 when only its color shows. */
const wordsWidth = async (where: Locator) =>
  (await box(where.locator('[class*="_barLabel_"]').first())).width;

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
  const bar = panel.getByTitle(/^Lettuce.* · Sow outdoors$/).first();
  await expect(bar).toBeVisible();
  expect(await wordsWidth(panel)).toBe(1);
  // The words are still there to be read out.
  await expect(panel.getByRole('button', { name: /^21\b.*Lettuce.* · Sow outdoors/ })).toHaveCount(
    1,
  );
  await checkDay(page, panel, false, 'panel');

  await panel.getByRole('button', { name: 'Larger' }).click();
  const dialog = page.getByRole('dialog', { name: /schedule$/ });
  await showMarch(dialog);
  expect(await wordsWidth(dialog)).toBeGreaterThan(40);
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
