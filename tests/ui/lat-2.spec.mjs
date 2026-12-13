import { test, expect } from './existing-app.mjs';

// Hôm nay mới, lát 2 (anh duyệt 13/12/2026): ba mức có điểm, tích bù hôm qua, đến mốc hỏi bốn câu, rà soát tối Chủ nhật.
const habit = (id, name, zone, extra = {}) => ({ id, name, kind: 'build', zone, position: 0, cue: '', full_version: '', level_2: '', tiny_version: '', reward: '', why: '', days: [1, 2, 3, 4, 5, 6, 7], slot_started_on: ['slot', 'rhythm'].includes(zone) ? '2026-12-01' : null, ...extra });
const move = habit('k', 'Vận động 30 phút', 'slot', { difficulty: 3, part_of_day: 'day', full_version: 'Chạy chậm 30 phút', level_2: 'Đi bộ nhanh 20 phút', tiny_version: 'Đi bộ 10 phút' });
const phone = habit('v', 'Điện thoại ngủ ngoài phòng', 'slot', { difficulty: 2, kind: 'break', part_of_day: 'evening', position: 1 });
const light = habit('d', 'Ra ánh sáng 10 phút', 'rhythm', { difficulty: 1, part_of_day: 'morning' });
const water = habit('f', 'Cốc nước ấm buổi sáng', 'foundation', { part_of_day: 'morning' });

async function open(page, { clock, habits, logs = [], reviews = [], width = 390 }) {
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG = {};' }));
  await page.clock.setFixedTime(new Date(clock));
  await page.addInitScript(date => localStorage.setItem('super-day:opening:v1:demo:' + date, '1'), clock.slice(0, 10));
  await page.addInitScript(date => localStorage.setItem('super-day:opening:v1:demo:' + date, '1'), new Date(new Date(clock).getTime() + 7 * 3600e3).toISOString().slice(0, 10));
  await page.addInitScript(data => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('super-day:demo:v1', JSON.stringify({ profile: { timezone: 'Asia/Ho_Chi_Minh', display_name: 'Bạn' }, reminders: [], days: [], tasks: [], lifestyle: { max_slots: 3, max_hard: 2 }, ...data }));
  }, { habits, habitLogs: logs, habitReviews: reviews });
  await page.setViewportSize({ width, height: 900 });
  await page.goto('./');
}
const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('super-day:demo:v1')));

test('Ba mức có điểm: mỗi nút ghi mức đó là gì, chạm lại để bỏ, việc Dễ và Giữ được đủ 3 điểm', async ({ page }) => {
  await open(page, { clock: '2026-12-10T03:00:00Z', habits: [move, phone, light, water] }); // thứ Năm
  const points = page.locator('.habit-points');
  await expect(points).toContainText('0/9 điểm · 0/3 việc');
  const row = page.locator('.rhythm-habit[data-habit-id="k"]');
  await expect(row.locator('.habit-level')).toHaveText(['Mức 1Đi bộ 10 phút', 'Mức 2Đi bộ nhanh 20 phút', 'Mức 3Chạy chậm 30 phút']);
  await page.getByRole('button', { name: 'Vận động 30 phút: mức 2, Đi bộ nhanh 20 phút' }).click();
  await expect(points).toContainText('2/9 điểm · 1/3 việc');
  await page.getByRole('button', { name: 'Ra ánh sáng 10 phút: đã làm' }).click();
  await page.getByRole('button', { name: 'Điện thoại ngủ ngoài phòng: giữ được' }).click();
  await expect(points).toContainText('8/9 điểm · 3/3 việc');
  let data = await stored(page);
  expect(data.habitLogs.find(l => l.habit_id === 'k')).toMatchObject({ status: 'full', level: 2 });
  await page.getByRole('button', { name: /Vận động 30 phút: mức 1/ }).click();
  data = await stored(page);
  expect(data.habitLogs.find(l => l.habit_id === 'k')).toMatchObject({ status: 'tiny', level: 1 });
  await expect(points).toContainText('7/9 điểm');
  // Mức 1 vẫn tính là giữ nhịp trong tỉ lệ tuần.
  await expect(row.locator('.rhythm-name > span')).toHaveText(/^Tuần này 1\//);
  await page.getByRole('button', { name: /Vận động 30 phút: mức 1/ }).click();
  await expect(points).toContainText('6/9 điểm · 2/3 việc');
  // Nhịp sống không tính điểm.
  await page.getByRole('tab', { name: /Nhịp sống/ }).click();
  await page.getByRole('button', { name: 'Cốc nước ấm buổi sáng: đã làm' }).click();
  await page.getByRole('tab', { name: /Thói quen rèn luyện/ }).click();
  await expect(points).toContainText('6/9 điểm');
  await page.getByRole('button', { name: 'Vận động 30 phút: mức 3, Chạy chậm 30 phút' }).click();
  await page.screenshot({ path: 'work/screenshots/lat-2/ba-muc-390.png', fullPage: true });
});

test('Lần tích cũ không có mức: Đủ sáng ở Mức 3, Nhỏ sáng ở Mức 1', async ({ page }) => {
  await open(page, { clock: '2026-12-10T03:00:00Z', habits: [move, { ...move, id: 'k2', name: 'Học tiếng Anh', position: 1 }], logs: [{ habit_id: 'k', date: '2026-12-10', status: 'full' }, { habit_id: 'k2', date: '2026-12-10', status: 'tiny' }] });
  await expect(page.getByRole('button', { name: /Vận động 30 phút: mức 3/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: /Học tiếng Anh: mức 1/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.habit-points')).toContainText('4/6 điểm · 2/2 việc');
});

test('Tích bù hôm qua: ô rèn luyện chuyển sang hôm qua, lần tích ghi đúng ngày, rồi về hôm nay', async ({ page }) => {
  await open(page, { clock: '2026-12-10T03:00:00Z', habits: [move, light, water] });
  await page.getByRole('button', { name: 'Tích bù hôm qua' }).click();
  await expect(page.locator('.backfill-banner')).toContainText('Đang tích bù cho hôm qua, thứ Tư, 9 tháng 12.');
  await page.getByRole('button', { name: /Vận động 30 phút: mức 2/ }).click();
  await page.getByRole('button', { name: 'Ra ánh sáng 10 phút: đã làm' }).click();
  await expect(page.locator('.habit-points')).toContainText('5/6 điểm · 2/2 việc');
  await page.screenshot({ path: 'work/screenshots/lat-2/tich-bu-390.png', fullPage: true });
  const data = await stored(page);
  expect(data.habitLogs.map(l => [l.habit_id, l.date]).sort()).toEqual([['d', '2026-12-09'], ['k', '2026-12-09']]);
  await page.getByRole('button', { name: 'Về hôm nay' }).click();
  await expect(page.locator('.backfill-banner')).toHaveCount(0);
  await expect(page.locator('.habit-points')).toContainText('0/6 điểm');
  await expect(page.locator('.rhythm-habit[data-habit-id="k"] .rhythm-name > span')).toHaveText(/^Tuần này 1\//);
});

test('Đến mốc: hỏi bốn câu, chọn Rèn tiếp 30 ngày thì nâng mốc, chọn Chuyển thì sang Nhịp sống; không tự chuyển', async ({ page }) => {
  const due = { ...move, slot_started_on: '2026-09-01' }; // ngày 101 vào 10/12
  await open(page, { clock: '2026-12-10T03:00:00Z', habits: [due, { ...light, slot_started_on: '2026-11-01' }] });
  const call = page.getByRole('button', { name: /Đã đến mốc 100 ngày/ });
  await expect(page.getByRole('button', { name: /Đã đến mốc 30 ngày/ })).toBeVisible();
  await expect(call).toBeVisible();
  await call.click();
  const form = page.locator('#habit-milestone-form');
  await expect(form.locator('.srbai-q')).toHaveCount(4);
  await form.getByRole('button', { name: 'Rèn tiếp 30 ngày' }).click();
  await expect(form.locator('.habit-form-status')).toHaveText('Hãy chấm đủ bốn câu.');
  for (const [i, n] of [[0, 4], [1, 5], [2, 4], [3, 3]]) await form.locator('.srbai-q').nth(i).locator('label', { hasText: String(n) }).first().click();
  await page.screenshot({ path: 'work/screenshots/lat-2/den-moc-390.png' });
  await form.getByRole('button', { name: 'Rèn tiếp 30 ngày' }).click();
  await expect(page.locator('#toast')).toContainText('Điểm tự động 4/7. Rèn tiếp đến ngày 131.');
  await expect(page.locator('.rhythm-habit[data-habit-id="k"] .habit-day')).toHaveText('Ngày 101/131');
  await expect(call).toHaveCount(0);
  let data = await stored(page);
  expect(data.habits.find(h => h.id === 'k').zone).toBe('slot');
  expect(data.habitReviews).toEqual([{ habit_id: 'k', date: '2026-12-10', kind: 'milestone', answers: [4, 5, 4, 3], kept: null }]);
  // Mốc Dễ 30 ngày, chọn chuyển sang Nhịp sống.
  await page.locator('.rhythm-habit[data-habit-id="d"]').getByRole('button', { name: /Đã đến mốc 30 ngày/ }).click();
  for (let i = 0; i < 4; i++) await form.locator('.srbai-q').nth(i).locator('label', { hasText: '6' }).click();
  await form.getByRole('button', { name: 'Chuyển sang Nhịp sống' }).click();
  await expect(page.locator('#toast')).toContainText('Điểm tự động 6/7. “Ra ánh sáng 10 phút” đã sang Nhịp sống.');
  data = await stored(page);
  expect(data.habits.find(h => h.id === 'd').zone).toBe('foundation');
});

test('Rà soát tối Chủ nhật: chưa hiện trước 17 giờ, hỏi bốn câu cho Khó và Vừa, một câu cho Nhịp sống, gợi ý sau hai tuần', async ({ page }) => {
  // Chủ nhật 13/12 lúc 16:30 giờ Việt Nam: chưa đến giờ rà soát.
  await open(page, { clock: '2026-12-13T09:30:00Z', habits: [move, phone, light, water], reviews: [
    { habit_id: 'k', date: '2026-12-06', kind: 'weekly', answers: [6, 6, 6, 6], kept: null },
    { habit_id: 'f', date: '2026-12-06', kind: 'weekly', answers: null, kept: false },
  ], logs: Array.from({ length: 13 }, (_, i) => ({ habit_id: 'k', date: `2026-12-${String(i + 1).padStart(2, '0')}`, status: 'full', level: 3 })) });
  await expect(page.locator('.weekly-card')).toHaveCount(0);
  await page.clock.setFixedTime(new Date('2026-12-13T11:00:00Z')); // 18:00
  await page.reload();
  await page.getByRole('button', { name: 'Bắt đầu rà soát' }).click();
  const form = page.locator('#habit-weekly-form');
  await expect(form.locator('.review-habit h3')).toHaveText(['KhóVận động 30 phút', 'VừaĐiện thoại ngủ ngoài phòng']);
  await expect(form.locator('.kept-q legend')).toHaveText(['Cốc nước ấm buổi sáng: tuần này còn giữ không?']);
  await expect(form).not.toContainText('Ra ánh sáng 10 phút');
  await form.getByRole('button', { name: 'Lưu rà soát' }).click();
  await expect(form.locator('.habit-form-status')).toContainText('Hãy chấm đủ bốn câu cho “Vận động 30 phút”');
  const habits = form.locator('section.review-habit');
  for (let i = 0; i < 4; i++) await habits.nth(0).locator('.srbai-q').nth(i).locator('label', { hasText: '6' }).click();
  for (let i = 0; i < 4; i++) await habits.nth(1).locator('.srbai-q').nth(i).locator('label', { hasText: '3' }).click();
  await form.locator('.kept-q label', { hasText: 'Chưa giữ' }).click();
  await page.screenshot({ path: 'work/screenshots/lat-2/ra-soat-390.png' });
  await form.getByRole('button', { name: 'Lưu rà soát' }).click();
  await expect(page.locator('#toast')).toContainText('Đã lưu rà soát tuần.');
  const card = page.locator('.weekly-card.done');
  await expect(card).toContainText('Đã rà soát tuần này');
  await expect(card.locator('.weekly-tip')).toHaveCount(2);
  await expect(card).toContainText('“Vận động 30 phút” đạt điểm tự động hai tuần liền');
  await expect(card).toContainText('“Cốc nước ấm buổi sáng” hai tuần liền chưa giữ được');
  await page.screenshot({ path: 'work/screenshots/lat-2/ra-soat-xong-390.png', fullPage: true });
  // Không tự chuyển: chỉ khi bấm mới sang Nhịp sống.
  let data = await stored(page);
  expect(data.habits.find(h => h.id === 'k').zone).toBe('slot');
  expect(data.habitReviews.filter(r => r.date === '2026-12-13').length).toBe(3);
  await card.getByRole('button', { name: 'Sang Nhịp sống' }).click();
  data = await stored(page);
  expect(data.habits.find(h => h.id === 'k').zone).toBe('foundation');
  // Thứ Hai vẫn mở lại được rà soát của Chủ nhật, câu trả lời cũ giữ nguyên.
  await page.clock.setFixedTime(new Date('2026-12-14T03:00:00Z'));
  await page.addInitScript(() => localStorage.setItem('super-day:opening:v1:demo:2026-12-14', '1'));
  await page.reload();
  await page.locator('.weekly-card').getByRole('button', { name: /rà soát|Sửa câu trả lời/ }).click();
  await expect(page.locator('#habit-weekly-form input[name="k-f"][value="0"]')).toBeChecked();
});

test('Lát 2 không tràn ngang ở 320 điểm ảnh, kể cả hộp rà soát, với cỡ chữ lớn', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('super-day:appearance:demo', JSON.stringify({ fontSize: 'large', updatedAt: Date.now() })));
  await open(page, { clock: '2026-12-13T11:00:00Z', width: 320, habits: [{ ...move, slot_started_on: '2026-09-01' }, phone, light, water] });
  const check = async () => page.evaluate(() => {
    const width = document.documentElement.clientWidth, found = [];
    if (document.documentElement.scrollWidth > width + 1) found.push('page overflow');
    for (const el of document.querySelectorAll('.habit-check, .milestone-call, .weekly-card button, .srbai-scale span, .kept-choice span, .backfill-banner button')) {
      if (!el.offsetParent) continue; const r = el.getBoundingClientRect();
      if (r.right > width + 0.5) found.push('outside: ' + (el.getAttribute('aria-label') || el.textContent.trim()));
      if (r.height < 43.9) found.push('small: ' + (el.getAttribute('aria-label') || el.textContent.trim()));
    }
    return found;
  });
  expect(await check()).toEqual([]);
  await page.screenshot({ path: 'work/screenshots/lat-2/hom-nay-320-lon.png', fullPage: true });
  await page.getByRole('button', { name: 'Bắt đầu rà soát' }).click();
  expect(await check()).toEqual([]);
  await page.screenshot({ path: 'work/screenshots/lat-2/ra-soat-320-lon.png' });
});
