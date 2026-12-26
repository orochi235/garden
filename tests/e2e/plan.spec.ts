import { expect, type Page, test } from '@playwright/test';

/** The season plan screen in a real browser: saving, the date field, and the pickers. */

const TOMATO = 'Tomato, Roma';

async function openPlan(page: Page) {
  // A fixture keeps the first-visit welcome out of the way.
  await page.goto('./?fixture=garden-mixed');
  await page.getByRole('button', { name: 'Season plan', exact: true }).click();
}

async function addCrop(page: Page, name: string) {
  await page.getByRole('combobox', { name: 'Search crops' }).fill(name);
  await page.getByRole('option', { name, exact: true }).click();
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(2027, 0, 1));
});

test('keeps frost dates, a crop, and its date across a reload', async ({ page }) => {
  await openPlan(page);
  await page.getByLabel('Last frost month').selectOption('04');
  await page.getByLabel('Last frost day').fill('20');
  await page.getByLabel('First frost month').selectOption('10');
  await page.getByLabel('First frost day').fill('14');

  await page.getByRole('button', { name: '+ Add crops' }).click();
  await addCrop(page, TOMATO);
  const card = page.getByRole('article', { name: TOMATO });
  const date = card.getByLabel('Transplant outdoors date');
  await expect(date).toHaveValue('2027-05-04');
  await date.fill('2027-05-07');
  await expect(card).toContainText('Mar 12');
  const before = await card.getByRole('listitem').allTextContents();

  await page.reload();
  await page.getByRole('button', { name: 'Season plan', exact: true }).click();
  await expect(date).toHaveValue('2027-05-07');
  expect(await card.getByRole('listitem').allTextContents()).toEqual(before);
});

test('leaves the date alone while it is half typed, and resets it when cleared', async ({
  page,
}) => {
  await openPlan(page);
  await page.getByRole('button', { name: '+ Add crops' }).click();
  await addCrop(page, TOMATO);
  const date = page.getByLabel('Planting date');
  // A new plan has no frost dates: type a date segment by segment, as a person does.
  await date.focus();
  await page.keyboard.type('05072027');
  const typed = page.getByLabel('Transplant outdoors date');
  await expect(typed).toHaveValue('2027-05-07');

  // One segment deleted: nothing changes, and leaving the field shows the date again.
  await typed.focus();
  await page.keyboard.press('Backspace');
  await expect(page.getByRole('button', { name: 'Clear date' })).toBeVisible();
  await page.getByRole('heading', { name: TOMATO }).click();
  await expect(typed).toHaveValue('2027-05-07');

  // Every segment deleted: back to no date.
  await typed.focus();
  for (const key of ['Backspace', 'Tab', 'Backspace', 'Tab', 'Backspace']) {
    await page.keyboard.press(key);
  }
  await page.getByRole('heading', { name: TOMATO }).click();
  await expect(page.getByLabel('Planting date')).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Clear date' })).toHaveCount(0);
});

test('plans this spring for a southern gardener starting in August', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 7, 1));
  await openPlan(page);
  const year = page.getByLabel('Year');
  await expect(year).toHaveValue('2027');

  await page.getByLabel('My garden is in the US').uncheck();
  await page.getByLabel('Hemisphere').selectOption('south');
  await expect(year).toHaveValue('2026');
  const picker = page.getByRole('combobox', { name: 'Plan', exact: true });
  await expect(picker.getByRole('option', { name: '2026 plan' })).toHaveCount(1);

  await page.getByLabel('Last frost month').selectOption('09');
  await page.getByLabel('Last frost day').fill('20');
  await page.getByRole('button', { name: '+ Add crops' }).click();
  await addCrop(page, TOMATO);
  await expect(page.getByLabel('Transplant outdoors date')).toHaveValue('2026-10-04');
});

test('looks up frost dates by location', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 42.3896, longitude: -71.0106 });
  await openPlan(page);
  await page.getByRole('button', { name: 'Use my location' }).click();
  await expect(page.getByText(/Boston Logan Intl AP, .* away/)).toBeVisible();
});

test('opens the file picker from the Open button', async ({ page }) => {
  await openPlan(page);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  await chooser;
});

test('closes the search, then the screen, on Escape', async ({ page }) => {
  await openPlan(page);
  await page.getByRole('button', { name: '+ Add crops' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('combobox', { name: 'Search crops' })).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: 'Season plan' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Season plan' })).toHaveCount(0);
});

test('takes a click on a button that ends a rename', async ({ page }) => {
  await openPlan(page);
  const picker = page.getByRole('combobox', { name: 'Plan', exact: true });
  await page.getByRole('button', { name: 'Rename' }).click();
  await page.getByLabel('Plan name').fill('Back yard');
  // The right half: a toolbar that shifted left on blur would slip the button out from under it.
  const button = page.getByRole('button', { name: 'New plan' });
  const box = await button.boundingBox();
  if (!box) throw new Error('no New plan button');
  await button.click({ position: { x: box.width * 0.8, y: box.height / 2 } });
  await expect(picker.getByRole('option')).toHaveCount(2);
  await expect(picker.getByRole('option', { name: 'Back yard' })).toHaveCount(1);
});
