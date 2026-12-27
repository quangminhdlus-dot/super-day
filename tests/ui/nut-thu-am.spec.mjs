import { expect, test } from './existing-app.mjs';

// Nút thu âm một chỗ (27/12/2026): Ghi chú, Ý tưởng và Đang làm dùng chung một nút, đúng một vị trí.
const mic = page => page.locator('.voice-launch');
const lane = (page, name) => page.getByRole('group', { name: 'Ngăn kế hoạch' }).getByRole('button', { name, exact: true });
const go = (page, name) => page.locator('.sidebar').getByRole('button', { name, exact: true }).click();
const settled = page => page.evaluate(() => Promise.allSettled(document.getAnimations({ subtree: true }).filter(a => a.effect?.getComputedTiming().iterations !== Infinity).map(a => a.finished)));
const shot = async (page, name) => { if (process.env.SHOT_DIR) { await settled(page); await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png` }); } };
const note = i => ({ id: 'n' + i, date: '2026-11-28', body: `Câu số ${i}, một ý đủ dài để xuống hai dòng trên điện thoại cho dễ nhìn.`, label: '', starred: false, read_on: null, deleted: false, created_at: `2026-11-28T00:${String(i + 10)}:00Z` });

for (const size of [{ width: 390, height: 844 }, { width: 320, height: 640 }, { width: 1440, height: 900 }]) {
  const phone = size.width < 1024;
  test.describe(`${size.width}`, () => {
    test.use({ viewport: size, isMobile: phone, hasTouch: phone });

    test('The record button sits at one fixed place on Ghi chú, Ý tưởng and Đang làm', async ({ page }) => {
      await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG = {};' }));
      await page.clock.install({ time: new Date('2026-11-28T01:58:00Z') });
      await page.addInitScript(notes => {
        if (!localStorage.getItem('super-day:demo:v1')) localStorage.setItem('super-day:demo:v1', JSON.stringify({ profile: { timezone: 'Asia/Ho_Chi_Minh' }, days: [], tasks: [], reminders: [], notes }));
      }, Array.from({ length: 14 }, (_, i) => note(i)));
      const place = async () => { await expect(mic(page)).toHaveCount(1); await settled(page); return mic(page).boundingBox(); };

      await page.goto('./?view=phases');
      const roadmap = await place();
      await lane(page, 'Ý tưởng').click();
      expect(await place()).toEqual(roadmap);
      await go(page, 'Ghi chú');
      await expect(mic(page)).toHaveAccessibleName('Ghi chú bằng giọng nói');
      expect(await place()).toEqual(roadmap);
      await shot(page, `ghi-chu-${size.width}`);

      // It stays there while the list scrolls, a draft is open, and a search is running.
      await page.evaluate(() => { for (const box of [document.scrollingElement, document.querySelector('main')]) box.scrollTop = box.scrollHeight; });
      expect(await place()).toEqual(roadmap);
      const last = page.locator('.note-card').last();
      await expect.poll(async () => { const box = await last.boundingBox(); return box.y + box.height; }).toBeLessThanOrEqual(phone ? roadmap.y : size.height); // The page scrolls smoothly.
      await page.getByLabel('Ghi chú mới').fill('Câu đang viết');
      expect(await place()).toEqual(roadmap);
      await shot(page, `dang-viet-${size.width}`);

      // The message after saving never covers it, so the next recording is one tap away.
      await page.getByRole('button', { name: 'Lưu', exact: true }).click();
      await expect(page.locator('#toast')).toHaveClass(/visible/);
      await settled(page);
      const box = await place(), toast = await page.locator('#toast').boundingBox();
      expect(toast.y + toast.height <= box.y || toast.x + toast.width <= box.x).toBe(true);
      await shot(page, `da-luu-${size.width}`);

      await page.getByRole('button', { name: 'Tìm ghi chú' }).click();
      expect(await place()).toEqual(roadmap);
      await page.locator('[data-note-search]').fill('Câu số 3');
      await mic(page).click();
      await expect(page.locator('#toast')).toContainText('Đăng nhập để ghi âm');
      await expect(page.locator('[data-note-search]')).toHaveCount(0);
      await expect(page.locator('.note-card')).toHaveCount(15);
      expect(await place()).toEqual(roadmap);
    });
  });
}
