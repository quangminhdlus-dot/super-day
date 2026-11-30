import { test, expect } from './existing-app.mjs';

test.use({ viewport: { width: 440, height: 956 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });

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
  await page.locator('html').evaluate(root => root.style.setProperty('--dock-bottom-inset', '34px'));
  const original = await nav.boundingBox();
  expect(original.y + original.height).toBe(956);
  await expect(nav).toHaveCSS('padding-bottom', '39px');
  const navButtons = await nav.locator('nav').boundingBox();
  expect(navButtons.y + navButtons.height).toBeLessThanOrEqual(956 - 34);
  for (const text of ['Dòng ngắn', 'Nội dung ghi chú dài. '.repeat(80).trim()]) {
    await note.focus();
    await page.evaluate(() => window.keyboardFixture(true));
    await expect(nav).toBeHidden();
    expect(await nav.boundingBox()).toEqual(original);
    await note.fill(text);
    await note.blur();
    await expect(nav).toBeHidden();
    await page.evaluate(() => window.keyboardFixture(false));
    await expect(nav).toBeVisible();
    await expect.poll(() => nav.boundingBox()).toEqual(original);
  }
  await page.reload();
  await page.locator('html').evaluate(root => root.style.setProperty('--dock-bottom-inset', '34px'));
  await expect(note).toHaveValue('Nội dung ghi chú dài. '.repeat(80).trim());
  for (const name of ['Ý tưởng', 'Giai đoạn', 'Hành trình', 'Hôm nay']) {
    await nav.getByRole('button', { name, exact: true }).tap();
    await expect.poll(() => nav.boundingBox()).toEqual(original);
    if (name === 'Ý tưởng' || name === 'Giai đoạn') {
      await expect(page.locator('.voice-launch')).toHaveCount(1);
      const mic = await page.locator('.voice-launch').boundingBox();
      expect(mic.y + mic.height).toBeLessThan(original.y);
      expect(mic.x + mic.width).toBeGreaterThan(370);
    }
  }
  await nav.getByRole('button', { name: 'Hành trình', exact: true }).tap();
  await page.locator('main').evaluate(main => { main.scrollTop = 200; });
  await expect.poll(() => page.locator('main').evaluate(main => main.scrollTop)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await expect.poll(() => nav.boundingBox()).toEqual(original);
});
