// Gõ chữ trên iPhone không làm trang nhảy (sửa 14/12/2026).
import { test, expect } from './existing-app.mjs';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
test.beforeEach(async ({ page }) => {
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG={};' }));
  await page.addInitScript(() => {
    const viewport = window.visualViewport;
    let normal;
    // Giả bàn phím như Safari: khung nhìn thấp lại và bị đẩy xuống offsetTop.
    window.keyboardFixture = (open, offset = 0) => {
      normal ??= viewport.height;
      Object.defineProperties(viewport, {
        height: { configurable: true, value: normal - (open ? 330 : 0) },
        offsetTop: { configurable: true, value: open ? offset : 0 },
      });
      viewport.dispatchEvent(new Event('resize'));
      viewport.dispatchEvent(new Event('scroll'));
    };
  });
});

test('Safari đẩy khung nhìn thì trang không bị kéo ngược: mép trên giữ nguyên, chỉ co mép dưới tới bàn phím', async ({ page }) => {
  await page.goto('./?view=today');
  await page.waitForTimeout(800); // Đợi các khối hiện lần lượt xong.
  const field = page.locator('[data-task="1"]');
  await field.evaluate(el => el.focus({ preventScroll: true }));
  const before = await field.boundingBox();
  for (const offset of [0, 60, 145, 90]) {
    await page.evaluate(offset => window.keyboardFixture(true, offset), offset);
    await expect(page.locator('html')).toHaveAttribute('data-nav-keyboard', '');
    await expect.poll(() => page.locator('#app > .page').evaluate(el => el.getBoundingClientRect().top)).toBe(0);
    await expect.poll(() => page.locator('#app > .page').evaluate(el => Math.round(el.getBoundingClientRect().bottom))).toBe(844 - 330 + offset);
    // Ô đang gõ đứng yên khi Safari đổi offsetTop (trước đây trang bị kéo theo offsetTop).
    expect((await field.boundingBox()).y).toBe(before.y);
  }
  await page.evaluate(() => window.keyboardFixture(false));
  await field.blur();
  await expect(page.locator('html')).not.toHaveAttribute('data-nav-keyboard', '');
  await expect(page.locator('.sidebar')).toBeVisible();
});

test('Gõ nhiều dòng vào ô việc không làm vị trí cuộn nhảy', async ({ page }) => {
  await page.goto('./?view=today');
  await page.evaluate(() => {
    const spacer = document.createElement('div');
    spacer.style.height = '900px';
    document.querySelector('main').append(spacer);
  });
  const main = page.locator('main');
  const field = page.locator('[data-task="2"]');
  await field.scrollIntoViewIfNeeded();
  await field.evaluate(el => el.focus({ preventScroll: true }));
  await page.evaluate(() => window.keyboardFixture(true, 0));
  await page.waitForTimeout(300);
  const start = await main.evaluate(el => el.scrollTop);
  // Ghi lại mọi giá trị cuộn trong lúc gõ: không được có lần nào tụt về rồi bật lại.
  await main.evaluate(el => { window.scrollLog = []; el.addEventListener('scroll', () => window.scrollLog.push(el.scrollTop)); });
  for (const word of 'Gọi cho khách hàng lớn nhất tuần này và chốt lịch gặp trực tiếp vào thứ năm'.split(' ')) await field.pressSequentially(word + ' ');
  await page.waitForTimeout(100);
  expect(await main.evaluate(el => el.scrollTop)).toBe(start);
  expect(await page.evaluate(() => window.scrollLog.filter((v, i, all) => i && v < all[i - 1]))).toEqual([]);
  expect(await field.evaluate(el => el.scrollHeight <= el.clientHeight + 2)).toBe(true);
});

test('Chạm vào ô ở thấp: ô được đặt lên trên vùng bàn phím trước khi bàn phím bật, Safari không phải đẩy trang', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('super-day:keyboard-height', '330'));
  await page.goto('./?view=today');
  await page.waitForTimeout(800);
  const field = page.locator('[data-reflection]');
  await page.locator('main').evaluate(main => { main.scrollTop = 0; });
  const low = await field.boundingBox();
  expect(low.y + 64).toBeGreaterThan(844 - 330);
  await field.evaluate(el => el.focus({ preventScroll: true }));
  const placed = await field.boundingBox();
  expect(placed.y + 64).toBeLessThanOrEqual(844 - 330);
  expect(placed.y).toBeGreaterThan(0);
  // Bàn phím bật xong: ô đã thấy rõ nên không cuộn thêm lần nào.
  await page.evaluate(() => window.keyboardFixture(true, 0));
  await page.waitForTimeout(350);
  expect((await field.boundingBox()).y).toBe(placed.y);
});

test('Máy tính: chạm vào ô không cuộn trang, không bật chế độ bàn phím', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG={};' }));
  await page.addInitScript(() => { for (const day of [-1, 0, 1]) localStorage.setItem('super-day:opening:v1:demo:' + new Date(Date.now() + day * 86400000).toISOString().slice(0, 10), '1'); });
  await page.goto('./?view=today');
  await page.waitForTimeout(800);
  await page.locator('[data-reflection]').evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const y = await page.evaluate(() => window.scrollY);
  await page.locator('[data-reflection]').evaluate(el => el.focus({ preventScroll: true }));
  await page.locator('[data-reflection]').pressSequentially('Một ngày tốt');
  expect(await page.evaluate(() => window.scrollY)).toBe(y);
  await expect(page.locator('html')).not.toHaveAttribute('data-nav-keyboard', '');
  await context.close();
});
