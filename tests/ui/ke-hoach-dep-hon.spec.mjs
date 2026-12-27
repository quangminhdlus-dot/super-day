import { expect, test } from './existing-app.mjs';

// Giao diện Kế hoạch (28/12/2026): hai khối liền, chữ dài không tràn, nút micro không che dòng cuối.
const long = 'Xây dựng kho kiến thức dễ truy cập từ kho học có sẵn, kèm bộ câu hỏi ôn lại mỗi tuần';
const phases = Array.from({ length: 14 }, (_, i) => ({ id: 'p' + i, title: i % 4 ? `Việc số ${i + 1}` : `${long} ${i + 1}`, position: i + 1 }));
const ideas = Array.from({ length: 12 }, (_, i) => ({ id: 'i' + i, title: i % 3 ? `Ý tưởng ${i + 1}` : `${long} ${i + 1}`, note: i % 2 ? '' : long.repeat(3) }));

for (const [width, height] of [[390, 844], [320, 640], [1440, 900]]) {
  const phone = width < 1024;
  test.describe(`${width}`, () => {
    test.use({ viewport: { width, height }, isMobile: phone, hasTouch: phone });
    for (const fontSize of ['medium', 'large']) test(`Two solid blocks, nothing overflows, the last row clears the record button (${fontSize})`, async ({ page }) => {
      await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG = {};' }));
      await page.addInitScript(workspace => localStorage.setItem('super-day:workspace:v1:demo', JSON.stringify(workspace)), { phases, ideas });
      await page.goto('./?view=settings');
      await page.locator(`button[data-font-size="${fontSize}"]`).click();
      for (const [view, rows] of [['phases', '.roadmap-step'], ['ideas', '.idea-card']]) {
        await page.goto(`./?view=${view}`);
        await expect(page.locator(rows).first()).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        expect(await page.evaluate(() => { const main = document.querySelector('main'); return [main.scrollWidth - main.clientWidth, document.documentElement.scrollWidth - innerWidth]; })).toEqual([0, 0]);
        const clipped = await page.locator('.roadmap-title-button, .idea-link').evaluateAll(all => all.filter(el => el.scrollWidth > el.clientWidth + 1).length);
        expect(clipped).toBe(0);
        if (view === 'phases') {
          await expect(page.locator('[data-block-start] h2')).toHaveText([phases[0].title, phases[3].title]);
          await expect(page.locator('[data-block-end] h2')).toHaveText([phases[2].title, phases[13].title]);
        }
        await page.evaluate(() => { for (const box of [document.scrollingElement, document.querySelector('main')]) box.scrollTo({ top: box.scrollHeight, behavior: 'instant' }); });
        const last = await page.locator(rows).last().boundingBox(), mic = await page.locator('.voice-launch').boundingBox();
        expect(last.y + last.height <= mic.y || last.x + last.width <= mic.x).toBe(true);
      }
    });
  });
}
