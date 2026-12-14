import { test, expect } from './existing-app.mjs';

// Nâng cấp trải nghiệm chạm và chuyển động (14/12/2026). Chức năng không đổi; các bài này kiểm
// hiệu ứng chạy đúng chỗ vừa đổi, sắc nền theo buổi, nút Khép lại ngày mời khi xong ba việc, vuốt nhanh mở thẻ.
async function open(page, clock, width = 390) {
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG = {};' }));
  await page.clock.setFixedTime(new Date(clock));
  await page.addInitScript(dates => dates.forEach(d => localStorage.setItem('super-day:opening:v1:demo:' + d, '1')), [clock.slice(0, 10), new Date(new Date(clock).getTime() + 7 * 3600e3).toISOString().slice(0, 10)]);
  await page.setViewportSize({ width, height: 900 });
  await page.goto('./?view=today');
}

test('Tích một việc: chỉ ô đó chạy hiệu ứng; xong cả ba thì nút Khép lại ngày chuyển màu chính', async ({ page }) => {
  await open(page, '2026-12-14T03:00:00Z');
  const second = page.locator('.task[data-slot="2"]');
  await second.locator('.task-check').click();
  await expect(second).toHaveClass(/just-done/);
  await expect(page.locator('.task[data-slot="3"]')).not.toHaveClass(/just-done/);
  await expect(page.locator('.day-editor')).not.toHaveClass(/all-done/);
  await page.locator('.task[data-slot="3"] .task-check').click();
  await expect(page.locator('.day-editor')).toHaveClass(/all-done/);
  await expect(page.locator('.end-day .secondary-button')).toHaveCSS('background-color', 'rgb(72, 100, 65)');
  // Khép ngày rồi thì không còn lời mời.
  await page.locator('[data-close-day]').click();
  await expect(page.locator('.day-editor')).not.toHaveClass(/all-done/);
});

test('Chạm thanh điểm: ô số nảy khi điểm đã lưu đổi; thẻ Nhịp sống trượt và hiện từ phía được chọn', async ({ page }) => {
  await open(page, '2026-12-14T03:00:00Z');
  const bar = page.getByRole('slider', { name: /Điểm Hơi thở/ });
  await bar.scrollIntoViewIfNeeded();
  const box = await bar.locator('.score-rail').boundingBox();
  await page.mouse.click(box.x + box.width * 7 / 9, box.y + box.height / 2);
  await expect(bar).toHaveAttribute('data-saved', '8');
  await expect(page.locator('.score-value.just-scored')).toHaveCount(1);
  await page.getByRole('tab', { name: /Nhịp sống/ }).click();
  await expect(page.locator('.habit-panels')).toHaveClass(/tab-moved/);
  await expect(page.locator('.habit-panels')).toHaveAttribute('data-tab', 'life');
});

test('Sắc nền đầu trang theo buổi của tài khoản (giờ Việt Nam)', async ({ page }) => {
  await open(page, '2026-12-14T10:30:00Z'); // 17:30 ở Việt Nam
  await expect(page.locator('html')).toHaveAttribute('data-daypart', 'golden');
  await page.clock.setFixedTime(new Date('2026-12-14T23:00:00Z')); // 6:00 sáng hôm sau
  await page.locator('.task[data-slot="2"] .task-check').click();
  await expect(page.locator('html')).toHaveAttribute('data-daypart', 'dawn');
});

test('Vuốt nhanh mà ngắn vẫn mở được hai nút của Nhịp sống', async ({ page }) => {
  await open(page, '2026-12-14T03:00:00Z');
  await page.getByRole('tab', { name: /Nhịp sống/ }).click();
  const row = page.locator('.panel-life [data-swipe]').first();
  await row.evaluate(el => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(350);
  const cdp = await page.context().newCDPSession(page);
  const r = await row.boundingBox(), y = Math.round(r.y + r.height / 2), x = Math.round(r.x + r.width * .45);
  const touch = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
  await touch('touchStart', { x, y });
  for (let i = 1; i <= 3; i++) await touch('touchMove', { x: x - i * 12, y }); // chỉ 36 điểm ảnh, nhưng rất nhanh
  await touch('touchEnd');
  await expect(row).toHaveAttribute('data-swipe-open', '');
  // Chạm chỗ khác để đóng, rồi kéo chậm một đoạn ngắn: thẻ trở về như cũ.
  await touch('touchStart', { x: 20, y: 120 }); await touch('touchEnd');
  await expect(row).not.toHaveAttribute('data-swipe-open', '');
  await page.waitForTimeout(500);
  await touch('touchStart', { x, y });
  for (let i = 1; i <= 3; i++) { await touch('touchMove', { x: x - 6 - i * 5, y }); await page.waitForTimeout(150); }
  await touch('touchEnd');
  await page.waitForTimeout(300);
  await expect(row).not.toHaveAttribute('data-swipe-open', '');
});

test('Giảm chuyển động: vẫn tích, chấm, chuyển màn bình thường', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, '2026-12-14T03:00:00Z');
  await page.locator('.task[data-slot="2"] .task-check').click();
  await expect(page.locator('.task[data-slot="2"]')).toHaveClass(/is-complete/);
  await page.locator('.nav-item[data-nav="journey"]').click();
  await expect(page.locator('.page-journey')).toHaveCount(1);
});
