import { test, expect } from './existing-app.mjs';

// Đường cong Lối sống ở Hành trình (anh chốt 17/12/2026 7:52): mục Tuần vẽ 30 ngày gần nhất, mỗi điểm một ngày;
// mục Tháng vẽ 52 tuần gần nhất, mỗi điểm một tuần. Dải nhạt đánh dấu khoảng đang xem.
const habit = (id, name, extra = {}) => ({ id, name, kind: 'build', zone: 'slot', difficulty: 3, position: 0, cue: '', full_version: '', level_2: '', tiny_version: '', reward: '', why: '', days: [1, 2, 3, 4, 5, 6, 7], slot_started_on: '2026-11-01', ...extra });
const habits = [habit('k', 'Vận động 30 phút'), habit('s', 'Nhịp ngủ và dậy', { part_of_day: 'morning', position: 1 })];
const log = (habit_id, date, score) => ({ habit_id, date, status: score >= 7 ? 'full' : score >= 5 ? 'tiny' : 'missed', score, reason_tags: score < 5 ? ['Mệt hay thiếu ngủ'] : [], note: '' });
// Một năm điểm giả lập: đi lên dần, có nhịp lên xuống, Vận động bỏ trống mỗi ngày thứ 9.
const logs = [];
for (let i = 0; i < 350; i += 1) {
  const d = new Date(Date.UTC(2026, 0, 1) + i * 864e5).toISOString().slice(0, 10);
  const base = 4 + 4 * i / 350;
  if (i % 9) logs.push(log('k', d, Math.max(1, Math.min(10, Math.round(base + 2 * Math.sin(i / 5))))));
  logs.push(log('s', d, Math.max(1, Math.min(10, Math.round(base + 1.5 * Math.cos(i / 7))))));
}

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

for (const width of [390, 320, 1440]) test(`Đường cong Lối sống: Tuần vẽ 30 ngày, Tháng vẽ 52 tuần, không tràn ở ${width}`, async ({ page }) => {
  await open(page, width);
  await page.getByRole('button', { name: 'Hành trình' }).first().click();
  const curve = page.locator('.journey-life .life-curve');
  await expect(curve).toHaveAttribute('aria-label', /^Đường cong lối sống 30 ngày: 17\/11: /);
  await expect(curve).toHaveAttribute('aria-label', /16\/12: [\d,]+$/);
  await expect(curve.locator('circle')).toHaveCount(30);
  await expect(curve.locator('.curve-ticks text')).toHaveText(['18/11', '25/11', '2/12', '9/12', '16/12']);
  await expect(curve.locator('.curve-focus')).toHaveCount(1);
  await curve.scrollIntoViewIfNeeded();
  await page.locator('.journey-life').screenshot({ path: `work/screenshots/bieu-do-ngay-tuan/tuan-30-ngay-${width}.png` });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await page.getByRole('button', { name: 'Khoảng trước' }).click();
  await expect(curve).toHaveAttribute('aria-label', /^Đường cong lối sống 30 ngày: 14\/11: .*13\/12: [\d,]+$/);

  await page.getByRole('button', { name: 'Khoảng sau' }).click();
  await page.getByRole('button', { name: 'Theo tháng' }).click();
  await expect(curve).toHaveAttribute('aria-label', /^Đường cong lối sống 51 tuần: 29\/12: .*14\/12: [\d,]+$/);
  await expect(curve.locator('circle')).toHaveCount(51); // lịch sử bắt đầu 1/1 nên bỏ tuần 22/12/2025
  await expect(curve.locator('.curve-ticks text')).toHaveText(['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12']);
  await curve.scrollIntoViewIfNeeded();
  await page.locator('.journey-life').screenshot({ path: `work/screenshots/bieu-do-ngay-tuan/thang-52-tuan-${width}.png` });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: `work/screenshots/bieu-do-ngay-tuan/hanh-trinh-thang-${width}.png`, fullPage: true });
});

// Lịch sử mới vài ngày (như tài khoản anh từ 14/12): đường cong bỏ phần trống, bắt đầu từ ngày chấm đầu tiên.
// Tiêu đề dùng Gelasio đủ dấu tiếng Việt, thay Georgia thiếu chữ như ố, ầ trên Windows.
for (const width of [390, 320, 1440]) test(`Lịch sử ngắn: đường cong trải bề ngang; tiêu đề đủ dấu ở ${width}`, async ({ page }) => {
  const short = [];
  for (const [d, a, b] of [['2026-12-14', 4, 6], ['2026-12-15', 8, 9], ['2026-12-16', 9, 10]]) short.push(log('k', d, a), log('s', d, b));
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG = {};' }));
  await page.clock.setFixedTime(new Date('2026-12-16T13:00:00Z'));
  await page.addInitScript(() => localStorage.setItem('super-day:opening:v1:demo:2026-12-16', '1'));
  await page.addInitScript(data => { if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1'); localStorage.setItem('super-day:demo:v1', JSON.stringify({ profile: { timezone: 'Asia/Ho_Chi_Minh', display_name: 'Bạn' }, reminders: [], days: [], tasks: [], lifestyle: { max_slots: 3, max_hard: 2 }, ...data })); }, { habits, habitLogs: short, habitReviews: [] });
  await page.setViewportSize({ width, height: 900 });
  await page.goto('./?view=journey');
  const curve = page.locator('.journey-life .life-curve');
  await expect(curve).toHaveAttribute('aria-label', /^Đường cong lối sống 3 ngày: 14\/12: 5, 15\/12: 8,5, 16\/12: 9,5$/);
  await expect(curve.locator('.curve-ticks text')).toHaveText(['14/12', '15/12', '16/12']);
  const title = page.locator('#journey-life-title');
  await expect(title).toHaveText('Lối sống');
  expect(await title.evaluate(el => getComputedStyle(el).fontFamily)).toMatch(/^Gelasio/);
  expect(await page.evaluate(async () => { await document.fonts.ready; return document.fonts.check('16px Gelasio', 'Lối sống tuần'); })).toBe(true);
  await curve.scrollIntoViewIfNeeded();
  await page.locator('.journey-life').screenshot({ path: `work/screenshots/bieu-do-ngay-tuan/ngan-tuan-${width}.png` });
  await page.getByRole('button', { name: 'Theo tháng' }).click();
  await expect(curve).toHaveAttribute('aria-label', /^Đường cong lối sống 2 tuần: 14\/12: 7,7$/);
  await page.locator('.journey-life').screenshot({ path: `work/screenshots/bieu-do-ngay-tuan/ngan-thang-${width}.png` });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
