import { test, expect } from './existing-app.mjs';

// Đường cong Lối sống ở Hành trình (anh chốt 17/12/2026): Theo tuần mỗi điểm là một ngày, Theo tháng mỗi điểm là một tuần.
const habit = (id, name, extra = {}) => ({ id, name, kind: 'build', zone: 'slot', difficulty: 3, position: 0, cue: '', full_version: '', level_2: '', tiny_version: '', reward: '', why: '', days: [1, 2, 3, 4, 5, 6, 7], slot_started_on: '2026-11-01', ...extra });
const habits = [habit('k', 'Vận động 30 phút'), habit('s', 'Nhịp ngủ và dậy', { part_of_day: 'morning', position: 1 })];
const log = (habit_id, date, score) => ({ habit_id, date, status: score >= 7 ? 'full' : score >= 5 ? 'tiny' : 'missed', score, reason_tags: score < 5 ? ['Mệt hay thiếu ngủ'] : [], note: '' });
const logs = [];
const scoresK = { '2026-12-01': 6, '2026-12-02': 7, '2026-12-03': 5, '2026-12-04': 8, '2026-12-05': 6, '2026-12-07': 4, '2026-12-08': 6, '2026-12-09': 8, '2026-12-10': 7, '2026-12-11': 9, '2026-12-12': 5, '2026-12-13': 7, '2026-12-14': 6, '2026-12-15': 8, '2026-12-16': 9 };
const scoresS = { '2026-12-01': 5, '2026-12-02': 6, '2026-12-04': 7, '2026-12-08': 7, '2026-12-09': 8, '2026-12-10': 6, '2026-12-11': 8, '2026-12-13': 9, '2026-12-14': 4, '2026-12-15': 7, '2026-12-16': 8 };
for (const [d, n] of Object.entries(scoresK)) logs.push(log('k', d, n));
for (const [d, n] of Object.entries(scoresS)) logs.push(log('s', d, n));

async function open(page, width) {
  const clock = '2026-12-16T13:00:00Z'; // 20:00 thứ Tư giờ Việt Nam
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG = {};' }));
  await page.clock.setFixedTime(new Date(clock));
  await page.addInitScript(() => localStorage.setItem('super-day:opening:v1:demo:2026-12-16', '1'));
  await page.addInitScript(data => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('super-day:demo:v1', JSON.stringify({ profile: { timezone: 'Asia/Ho_Chi_Minh', display_name: 'Bạn' }, reminders: [], days: [], tasks: [], lifestyle: { max_slots: 3, max_hard: 2 }, ...data }));
  }, { habits, habitLogs: logs, habitReviews: [] });
  await page.setViewportSize({ width, height: 900 });
  await page.goto('./');
}

for (const width of [390, 320, 1440]) test(`Đường cong Lối sống: tuần theo ngày, tháng theo tuần, không tràn ở ${width}`, async ({ page }) => {
  await open(page, width);
  await page.getByRole('button', { name: 'Hành trình' }).first().click();
  const curve = page.locator('.journey-life .life-curve');
  await expect(curve.locator('.curve-ticks text')).toHaveText(['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']);
  // Thứ Năm đến Chủ nhật chưa tới nên chưa có điểm.
  await expect(curve).toHaveAttribute('aria-label', 'Đường cong lối sống theo ngày: T2: 5, T3: 7,5, T4: 8,5');
  await expect(curve.locator('circle')).toHaveCount(3);
  await curve.scrollIntoViewIfNeeded();
  await page.locator('.journey-life').screenshot({ path: `work/screenshots/bieu-do-ngay-tuan/tuan-${width}.png` });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await page.getByRole('button', { name: 'Khoảng trước' }).click();
  await expect(curve).toHaveAttribute('aria-label', 'Đường cong lối sống theo ngày: T2: 4, T3: 6,5, T4: 8, T5: 6,5, T6: 8,5, T7: 5, CN: 8');
  await expect(curve.locator('circle')).toHaveCount(7);
  await page.locator('.journey-life').screenshot({ path: `work/screenshots/bieu-do-ngay-tuan/tuan-truoc-${width}.png` });

  await page.getByRole('button', { name: 'Theo tháng' }).click();
  await expect(curve.locator('.curve-ticks text')).toHaveText(['1/12', '7/12', '14/12', '21/12', '28/12']);
  await expect(curve).toHaveAttribute('aria-label', 'Đường cong lối sống theo tuần: 1/12: 6,3, 7/12: 7, 14/12: 7');
  await curve.scrollIntoViewIfNeeded();
  await page.locator('.journey-life').screenshot({ path: `work/screenshots/bieu-do-ngay-tuan/thang-${width}.png` });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: `work/screenshots/bieu-do-ngay-tuan/hanh-trinh-thang-${width}.png`, fullPage: true });
});
