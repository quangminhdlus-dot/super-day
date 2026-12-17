import { test, expect } from './existing-app.mjs';

// Nâng hiệu ứng và độ mượt (17/12/2026). Chức năng không đổi; các bài này kiểm tia sáng khi tích việc,
// vòng tỉ lệ và đường cong Hành trình vẽ khi vào màn, và mọi hiệu ứng mới tắt khi máy bật Giảm chuyển động.
async function open(page, { reduced = false, width = 390 } = {}) {
  const clock = '2026-12-17T03:00:00Z';
  await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG = {};' }));
  await page.clock.setFixedTime(new Date(clock));
  await page.addInitScript(d => localStorage.setItem('super-day:opening:v1:demo:' + d, '1'), clock.slice(0, 10));
  await page.setViewportSize({ width, height: 900 });
  await page.goto('./?view=today');
}

test('Tích một việc: tia sáng tỏa ra từ ô tích rồi tự gỡ; xong cả ba thì ba thẻ cùng sáng', async ({ page }) => {
  await open(page);
  await page.locator('.task[data-slot="2"] .task-check').click();
  await expect(page.locator('.spark-layer')).toHaveCount(1);
  await expect(page.locator('.spark-layer i')).toHaveCount(10);
  await expect(page.locator('.spark-layer')).toHaveCount(0, { timeout: 2000 });
  await page.locator('.task[data-slot="3"] .task-check').click();
  await expect(page.locator('.priorities')).toHaveClass(/just-completed/);
});

test('Vào Hành trình: vòng tỉ lệ quét, đường cong vẽ khi thấy; con số về đúng giá trị', async ({ page }) => {
  await open(page);
  await page.locator('[data-nav="journey"]').first().click();
  const ring = page.locator('.journey-ring');
  await expect(ring).toHaveClass(/is-drawing/);
  await expect(ring).not.toHaveClass(/is-drawing/, { timeout: 2500 });
  const label = await ring.getAttribute('aria-label');
  await expect(ring.locator('strong')).toHaveText(label.match(/(\d+)%/)[0]);
  await page.locator('.life-curve').scrollIntoViewIfNeeded();
  await expect(page.locator('.journey-life')).not.toHaveClass(/await-draw/);
  await expect(page.locator('.life-curve polyline')).toHaveAttribute('pathLength', '1');
});

test('Giảm chuyển động: không tia sáng, không chờ vẽ, vòng tỉ lệ hiện ngay', async ({ page }) => {
  await open(page, { reduced: true });
  await page.locator('.task[data-slot="2"] .task-check').click();
  await expect(page.locator('.task[data-slot="2"]')).toHaveClass(/is-complete/);
  await expect(page.locator('.spark-layer')).toHaveCount(0);
  await page.locator('[data-nav="journey"]').first().click();
  await expect(page.locator('.journey-ring')).not.toHaveClass(/is-drawing/);
  await expect(page.locator('.journey-life')).not.toHaveClass(/await-draw/);
});
