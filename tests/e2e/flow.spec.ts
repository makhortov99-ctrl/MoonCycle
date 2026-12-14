import { test, expect } from '@playwright/test';
test('first launch, period entry, calendar, settings and reset', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Следуй своему ритму')).toBeVisible();
  await page.getByRole('button', { name: 'Начать' }).click();
  await page.getByRole('button', { name: 'Продолжить' }).click();
  await page.getByRole('button', { name: 'Продолжить' }).click();
  await page.getByRole('button', { name: 'Продолжить' }).click();
  await page.getByRole('button', { name: 'Продолжить' }).click();
  await page.getByRole('button', { name: 'Открыть MoonCycle' }).click();
  await expect(page.getByRole('button', { name: 'Отметить начало месячных' })).toBeVisible();
  await page.getByRole('button', { name: 'Отметить начало месячных' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByText('1-й день')).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/home-390.png' });
  await page.getByRole('button', { name: 'Календарь', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Календарь' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Календарь' })).toBeVisible();
  await page.getByRole('button', { name: 'Аналитика', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Аналитика' })).toBeVisible();
  await page.getByRole('button', { name: 'Настройки' }).click();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Удалить все данные' }).click();
  await expect(page.getByText('Следуй своему ритму')).toBeVisible();
});
test('mobile widths have no horizontal scroll', async ({ page }) => {
  for (const width of [320, 375, 390, 393, 414, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    await expect(page.getByText('Следуй своему ритму')).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      `width ${width}`,
    ).toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  expect(await page.locator('.step-body').evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
  await page.screenshot({ path: 'test-results/onboarding-390.png' });
  await page.getByRole('button', { name: 'Начать' }).click();
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Продолжить' }).click();
  await page.getByRole('button', { name: 'Открыть MoonCycle' }).click();
  for (const width of [320, 375, 390, 393, 414, 430]) {
    await page.setViewportSize({ width, height: 844 });
    for (const tab of ['Главная', 'Календарь', 'Аналитика']) {
      await page.getByRole('button', { name: tab, exact: true }).click();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        `${tab} at ${width}`,
      ).toBe(true);
    }
  }
});
test('historical dates entered during setup are saved', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Начать' }).click();
  await page.getByRole('button', { name: 'Продолжить' }).click();
  await page.getByLabel('Начало последних месячных').fill('2026-01-01');
  await page.getByLabel('Окончание, если известно').fill('2026-01-05');
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Продолжить' }).click();
  await page.getByRole('button', { name: 'Открыть MoonCycle' }).click();
  await page.getByRole('button', { name: 'Аналитика', exact: true }).click();
  await expect(page.getByText('1 января 2026 г.')).toBeVisible();
  await expect(page.getByText('Менструация 5 дн.', { exact: false })).toBeVisible();
});
test('records remain usable offline after caching', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Offline smoke test uses Chromium service worker');
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText('Следуй своему ритму')).toBeVisible();
  await page.getByRole('button', { name: 'Начать' }).click();
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Продолжить' }).click();
  await page.getByRole('button', { name: 'Открыть MoonCycle' }).click();
  await page.getByRole('button', { name: 'Отметить начало месячных' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByText('1-й день')).toBeVisible();
  await page.reload();
  await expect(page.getByText('1-й день')).toBeVisible();
});
