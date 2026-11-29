import { test, expect } from './existing-app.mjs';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test('The mobile navigation hides for the keyboard and returns after notes save and tabs change', async ({ page }) => {
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG={};' }));
  await page.addInitScript(() => {
    const viewport = window.visualViewport;
    let normal;
    window.keyboardFixture = state => {
      normal ??= viewport.height;
      Object.defineProperties(viewport, {
        height: { configurable: true, value: normal - (state ? 310 : 0) },
        offsetTop: { configurable: true, value: state ? 145 : 0 },
      });
      viewport.dispatchEvent(new Event('resize'));
      viewport.dispatchEvent(new Event('scroll'));
    };
  });
  await page.goto('./?view=today');
  const nav = page.locator('.sidebar');
  const note = page.locator('[data-reflection]');
  const original = await nav.boundingBox();
  for (const text of ['Dòng ngắn', 'Nội dung ghi chú dài. '.repeat(80).trim()]) {
    await note.focus();
    await page.evaluate(() => window.keyboardFixture(true));
    await expect(nav).toBeHidden();
    await note.fill(text);
    await note.blur();
    await expect(nav).toBeHidden();
    await page.evaluate(() => window.keyboardFixture(false));
    await expect(nav).toBeVisible();
    await expect.poll(() => nav.boundingBox()).toEqual(original);
  }
  await page.reload();
  await expect(note).toHaveValue('Nội dung ghi chú dài. '.repeat(80).trim());
  for (const name of ['Ý tưởng', 'Giai đoạn', 'Hành trình', 'Hôm nay']) {
    await nav.getByRole('button', { name, exact: true }).tap();
    await expect.poll(() => nav.boundingBox()).toEqual(original);
  }
});
