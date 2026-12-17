import { test, expect } from './existing-app.mjs';

// Âm thanh khi thao tác (17/12/2026): tích việc, lưu điểm, đổi màn phát tiếng tổng hợp bằng Web Audio; tắt được trong Cài đặt và giữ sau khi tải lại.
async function open(page) {
  const clock = '2026-12-17T03:00:00Z';
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG = {};' }));
  await page.clock.setFixedTime(new Date(clock));
  await page.addInitScript(d => {
    localStorage.setItem('super-day:opening:v1:demo:' + d, '1');
    window.__notes = 0;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) { window.__notes++; return start.apply(this, args); };
  }, clock.slice(0, 10));
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('./?view=today');
}
const notes = page => page.evaluate(() => window.__notes);

test('Tích việc phát tiếng; tắt Âm thanh trong Cài đặt thì im và giữ sau khi tải lại', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await open(page);
  await page.locator('.task[data-slot="2"] .task-check').click();
  await expect.poll(() => notes(page)).toBeGreaterThan(0);
  await page.locator('.topbar [data-nav="settings"], [data-action="account"]').first().click();
  const toggle = page.locator('[data-action="toggle-sound"]');
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await page.goto('./?view=today');
  await page.locator('.task[data-slot="3"] .task-check').click();
  await expect(page.locator('.task[data-slot="3"]')).toHaveClass(/is-complete/);
  expect(await notes(page)).toBe(0);
  expect(errors).toEqual([]);
});
