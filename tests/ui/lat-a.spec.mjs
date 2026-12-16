import { test, expect, swipeOpen } from './existing-app.mjs';

// Hôm nay mới, lát A (anh duyệt 14/12/2026 5:51): chấm điểm 1 đến 10, dưới 5 bắt buộc lý do, chấm bù hôm qua,
// đến mốc hỏi một câu, tổng kết tuần có gợi ý từ điểm và lý do.
const habit = (id, name, zone, extra = {}) => ({ id, name, kind: 'build', zone, position: 0, cue: '', full_version: '', level_2: '', tiny_version: '', reward: '', why: '', days: [1, 2, 3, 4, 5, 6, 7], slot_started_on: ['slot', 'rhythm'].includes(zone) ? '2026-12-01' : null, ...extra });
const move = habit('k', 'Vận động 30 phút', 'slot', { difficulty: 3, part_of_day: 'day', tiny_version: 'Đi bộ 10 phút' });
const phone = habit('v', 'Điện thoại ngủ ngoài phòng', 'slot', { difficulty: 2, kind: 'break', part_of_day: 'evening', position: 1 });
const light = habit('d', 'Ra ánh sáng 10 phút', 'rhythm', { difficulty: 1, part_of_day: 'morning' });
const water = habit('f', 'Cốc nước ấm buổi sáng', 'foundation', { part_of_day: 'morning' });
const sleep = habit('s', 'Nhịp ngủ và dậy', 'slot', { difficulty: 3, part_of_day: 'morning' });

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
const log = (habit_id, date, score, reason_tags = [], note = '') => ({ habit_id, date, status: score >= 7 ? 'full' : score >= 5 ? 'tiny' : 'missed', score, reason_tags, note });
// Chạm vào thanh tại vị trí của điểm n (1 ở đầu ray, 10 ở cuối ray).
async function tapScore(page, name, n) {
  const rail = page.getByRole('slider', { name: 'Điểm ' + name }).locator('.score-rail');
  await page.getByRole('slider', { name: 'Điểm ' + name }).scrollIntoViewIfNeeded();
  const box = await rail.boundingBox();
  await page.mouse.click(box.x + box.width * (n - 1) / 9, box.y + box.height / 2);
}

test('Chạm vào thanh là chấm; từ 5 lưu ngay, dưới 5 bắt buộc lý do, hủy thì không lưu; Nhịp sống chỉ xem, vuốt để Rèn lại', async ({ page }) => {
  await open(page, { clock: '2026-12-10T03:00:00Z', habits: [move, phone, light, water] }); // thứ Năm
  const points = page.locator('.habit-points');
  await expect(points).toContainText('–/10 · 0/3');
  // Tinh giản (anh chốt 14/12/2026 6:43): chưa chấm chỉ hiện dấu gạch, không còn dòng hướng dẫn dưới thanh.
  await expect(page.locator('[data-habit-id="k"] .score-value')).toHaveText('–');
  await expect(page.locator('.score-hint, .habit-panel-intro')).toHaveCount(0);
  await tapScore(page, 'Ra ánh sáng 10 phút', 9);
  await expect(page.getByRole('slider', { name: 'Điểm Ra ánh sáng 10 phút' })).toHaveAttribute('aria-valuenow', '9');
  await expect(points).toContainText('9/10 · 1/3');
  // Dưới 5: tấm lý do hiện, chưa lưu khi chưa có lý do.
  await tapScore(page, 'Vận động 30 phút', 3);
  const sheet = page.locator('dialog[open]');
  await expect(sheet.locator('h2')).toHaveText('Điều gì cản trở hôm nay?');
  await expect(sheet.locator('.reason-chips label')).toHaveText(['Thiếu thời gian', 'Mệt, thiếu ngủ', 'Quên', 'Lịch thay đổi', 'Ốm, đau', 'Không muốn làm', 'Đi xa', 'Khác']);
  await sheet.getByRole('button', { name: 'Lưu điểm 3' }).click();
  await expect(sheet.locator('.habit-form-status')).toContainText('cần ít nhất một lý do');
  // Hủy: không lưu, thanh về trạng thái chưa chấm.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('slider', { name: 'Điểm Vận động 30 phút' })).toHaveAttribute('aria-valuetext', 'Chưa chấm');
  expect((await stored(page)).habitLogs.some(l => l.habit_id === 'k')).toBe(false);
  await tapScore(page, 'Vận động 30 phút', 3);
  await sheet.locator('.reason-chips label', { hasText: 'Thiếu thời gian' }).click();
  await sheet.getByLabel('Viết thêm').fill('Họp đến 19 giờ');
  await sheet.getByLabel(/Lần sau mình sẽ/).fill('Đi bộ sau bữa trưa');
  await page.screenshot({ path: 'work/screenshots/lat-a/ly-do-390.png' });
  await sheet.getByRole('button', { name: 'Lưu điểm 3' }).click();
  const row = page.locator('[data-habit-id="k"]');
  await expect(row.locator('.score-reason')).toContainText('Thiếu thời gian · Họp đến 19 giờ');
  await expect(row.locator('.score-value')).toHaveText('3');
  await expect(points).toContainText('6/10 · 2/3');
  expect((await stored(page)).habitLogs.find(l => l.habit_id === 'k')).toMatchObject({ status: 'missed', score: 3, reason_tags: ['Thiếu thời gian'], note: 'Họp đến 19 giờ\nLần sau: Đi bộ sau bữa trưa' });
  // Bàn phím: mũi tên chấm được; kiểu Bỏ từ 5 là giữ được.
  const phoneBar = page.getByRole('slider', { name: 'Điểm Điện thoại ngủ ngoài phòng' });
  await phoneBar.press('7');
  await phoneBar.press('ArrowRight');
  await expect(phoneBar).toHaveAttribute('aria-valuenow', '8');
  expect((await stored(page)).habitLogs.find(l => l.habit_id === 'v')).toMatchObject({ status: 'kept', score: 8 });
  // Nhịp sống chỉ để xem: không thanh điểm, không nút tích.
  await page.getByRole('tab', { name: /Nhịp sống/ }).click();
  await expect(page.locator('#habit-panel-life .score-bar, #habit-panel-life [data-habit-action="log"]')).toHaveCount(0);
  await page.getByRole('tab', { name: /Thói quen rèn luyện/ }).click();
  await page.screenshot({ path: 'work/screenshots/lat-a/hom-nay-390.png', fullPage: true });
  // Bỏ chấm từ ô số.
  await row.locator('.score-value').click();
  await sheet.getByRole('button', { name: 'Bỏ chấm' }).click();
  await expect(row.locator('.score-value')).toHaveText('–');
});

test.describe('điện thoại cảm ứng', () => {
  test.use({ isMobile: true, hasTouch: true });
  test('Nhịp sống vuốt trái: Rèn lại đưa về rèn luyện, Xóa hỏi rồi xóa', async ({ page }) => {
    const tea = habit('t', 'Trà chiều', 'foundation', { part_of_day: 'day', position: 1 });
    await open(page, { clock: '2026-12-10T03:00:00Z', habits: [move, water, tea] });
    await page.getByRole('tab', { name: /Nhịp sống/ }).tap();
    const life = page.locator('#habit-panel-life');
    await swipeOpen(page, life.locator('[data-habit-id="f"] .swipe-content'), 160);
    await expect(life.locator('[data-habit-id="f"] .swipe')).toHaveAttribute('data-swipe-open', '');
    await page.screenshot({ path: 'work/screenshots/tinh-gian/nhip-song-vuot-390.png', fullPage: true });
    await life.getByRole('button', { name: 'Rèn lại Cốc nước ấm buổi sáng' }).tap();
    await expect.poll(async () => ['slot', 'rhythm'].includes((await stored(page)).habits.find(h => h.id === 'f').zone)).toBe(true);
    await swipeOpen(page, life.locator('[data-habit-id="t"] .swipe-content'), 160);
    page.once('dialog', confirm => confirm.accept());
    await life.getByRole('button', { name: 'Xóa Trà chiều' }).tap();
    await expect.poll(async () => (await stored(page)).habits.some(h => h.id === 't')).toBe(false);
  });
});

test('Kéo trên thanh đổi điểm liên tục rồi lưu điểm cuối; lần tích cũ hiện điểm quy đổi', async ({ page }) => {
  await open(page, { clock: '2026-12-10T03:00:00Z', habits: [move, light], logs: [{ habit_id: 'd', date: '2026-12-10', status: 'tiny', level: 1 }] });
  await expect(page.getByRole('slider', { name: 'Điểm Ra ánh sáng 10 phút' })).toHaveAttribute('aria-valuenow', '5');
  const rail = page.getByRole('slider', { name: 'Điểm Vận động 30 phút' }).locator('.score-rail');
  await rail.scrollIntoViewIfNeeded();
  const box = await rail.boundingBox(), y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width * 0.5, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.8, y, { steps: 5 });
  await expect(page.locator('[data-habit-id="k"] .score-value')).toHaveText('8');
  await page.mouse.move(box.x + box.width, y, { steps: 3 });
  await page.mouse.up();
  await expect(page.getByRole('slider', { name: 'Điểm Vận động 30 phút' })).toHaveAttribute('aria-valuenow', '10');
  await expect.poll(async () => (await stored(page)).habitLogs.find(l => l.habit_id === 'k')).toMatchObject({ status: 'full', score: 10 });
});

test('Chấm bù hôm qua: ô rèn luyện hiện ngày hôm qua, chấm đúng ngày rồi về hôm nay', async ({ page }) => {
  await open(page, { clock: '2026-12-10T03:00:00Z', habits: [move, light] });
  await page.getByRole('button', { name: 'Chấm bù hôm qua' }).click();
  await expect(page.locator('.backfill-banner')).toContainText('Thứ Tư');
  await page.getByRole('slider', { name: 'Điểm Vận động 30 phút' }).press('6');
  expect((await stored(page)).habitLogs.find(l => l.habit_id === 'k')).toMatchObject({ date: '2026-12-09', score: 6 });
  await expect(page.locator('.habit-points')).toContainText('6/10');
  await page.getByRole('button', { name: 'Về hôm nay' }).click();
  await expect(page.locator('.habit-points')).toContainText('–/10 · 0/2');
});

test('Đến mốc hỏi một câu đã thành nếp chưa: chuyển sang Nhịp sống ghi ngày hoàn thành, hoặc rèn tiếp 30 ngày', async ({ page }) => {
  const ready = habit('m', 'Ra ánh sáng', 'rhythm', { difficulty: 1, slot_started_on: '2026-11-10', part_of_day: 'morning' });
  const later = habit('n', 'Đọc sách', 'rhythm', { difficulty: 1, slot_started_on: '2026-11-10', part_of_day: 'evening' });
  await open(page, { clock: '2026-12-10T03:00:00Z', habits: [ready, later], logs: [log('m', '2026-12-09', 9), log('m', '2026-12-08', 8)] });
  await expect(page.locator('.milestone-call')).toHaveCount(2);
  await page.locator('[data-habit-id="m"] .milestone-call').click();
  const dialog = page.locator('dialog[open]');
  await expect(dialog).toContainText('đã rèn 31 ngày, mốc là 30 ngày');
  await expect(dialog).toContainText('Điểm trung bình bốn tuần qua là 8,5/10');
  await expect(dialog).toContainText('Việc này đã thành nếp chưa');
  await page.screenshot({ path: 'work/screenshots/lat-a/den-moc-390.png' });
  await dialog.getByRole('button', { name: /Đã thành nếp/ }).click();
  let data = await stored(page);
  expect(data.habits.find(h => h.id === 'm')).toMatchObject({ zone: 'foundation', graduated_on: '2026-12-10' });
  expect(data.habitReviews).toEqual([{ habit_id: 'm', date: '2026-12-10', kind: 'milestone', answers: null, kept: true }]);
  await page.locator('[data-habit-id="n"] .milestone-call').click();
  await dialog.getByRole('button', { name: /rèn tiếp 30 ngày/ }).click();
  data = await stored(page);
  expect(data.habits.find(h => h.id === 'n')).toMatchObject({ zone: 'rhythm', target_days: 61 });
  await expect(page.locator('.milestone-call')).toHaveCount(0);
});

test('Hành trình, mục Lối sống: điểm tuần và tháng, đường cong, từng thói quen, gợi ý; Nhịp sống còn giữ một chạm; Hôm nay không còn thẻ tổng kết', async ({ page }) => {
  const logs = [];
  for (const [d, n, tags] of [['2026-12-08', 3, ['Thiếu thời gian']], ['2026-12-09', 8], ['2026-12-10', 3, ['Thiếu thời gian']], ['2026-12-11', 7], ['2026-12-12', 3, ['Thiếu thời gian']], ['2026-12-13', 6]]) logs.push(log('k', d, n, tags || []));
  for (const d of ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']) logs.push(log('s', d, 8));
  for (const d of ['2026-11-30', '2026-12-01', '2026-12-02']) logs.push(log('s', d, 6));
  await open(page, { clock: '2026-12-13T11:00:00Z', habits: [move, sleep, water], logs }); // 18:00 Chủ nhật
  await expect(page.locator('.weekly-card')).toHaveCount(0);
  await page.goto('./?view=journey');
  const life = page.locator('.journey-life');
  await expect(life.locator('.life-score b')).toHaveText('6,6');
  await expect(life.locator('.life-delta')).toHaveText('▲ 0,6');
  await expect(life.locator('.life-curve')).toHaveAttribute('aria-label', 'Đường cong lối sống theo ngày: T2: 8, T3: 5,5, T4: 8, T5: 5,5, T6: 7,5, T7: 5,5, CN: 7');
  await expect(life.locator('.week-rows .week-name')).toHaveText(['Nhịp ngủ và dậy', 'Vận động 30 phút']);
  await expect(life.locator('.week-tips')).toContainText('Vận động 30 phút: “Thiếu thời gian” lặp lại 3 lần.');
  await expect(life.locator('.week-tips')).toContainText('Rơi vào thứ Ba, thứ Năm, thứ Bảy');
  await life.getByRole('button', { name: 'Cốc nước ấm buổi sáng: còn giữ' }).click();
  await expect(life.getByRole('button', { name: 'Cốc nước ấm buổi sáng: còn giữ' })).toHaveAttribute('aria-pressed', 'true');
  expect((await stored(page)).habitReviews).toEqual([{ habit_id: 'f', date: '2026-12-13', kind: 'weekly', answers: null, kept: true }]);
  await expect(life.locator('.life-curve .curve-ticks text')).toHaveText(['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']);
  await page.screenshot({ path: 'work/screenshots/tinh-gian/hanh-trinh-tuan-390.png', fullPage: true });
  await page.getByRole('button', { name: 'Theo tháng' }).click();
  await expect(life.locator('.life-score b')).toHaveText('6,5');
  await expect(life.locator('.life-delta')).toHaveText('▲ 0,5');
  await expect(life.locator('.life-curve')).toHaveAttribute('aria-label', 'Đường cong lối sống theo tuần: 1/12: 6, 7/12: 6,6');
  await expect(life.locator('.life-curve .curve-ticks text')).toHaveText(['1/12', '7/12', '14/12', '21/12', '28/12']);
  await expect(life.locator('.kept-list')).toHaveCount(0);
  await page.screenshot({ path: 'work/screenshots/tinh-gian/hanh-trinh-thang-390.png', fullPage: true });
});

test('Lát A không tràn ngang ở 320 điểm ảnh, kể cả tấm lý do và Hành trình với cỡ chữ lớn; máy tính 1440 có ảnh', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('super-day:appearance:demo', JSON.stringify({ fontSize: 'large', updatedAt: Date.now() })));
  const logs = [log('k', '2026-12-12', 3, ['Quên']), log('s', '2026-12-12', 9)];
  await open(page, { clock: '2026-12-13T11:00:00Z', habits: [move, phone, sleep, light, water, habit('q', 'Học tiếng Anh', 'queue', { difficulty: 3 })], logs, width: 320 });
  const over = () => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 || [...document.querySelectorAll('dialog[open] *')].some(el => el.getBoundingClientRect().right > document.documentElement.clientWidth + 1));
  expect(await over()).toBe(false);
  await page.getByRole('slider', { name: 'Điểm Vận động 30 phút' }).press('2');
  expect(await over()).toBe(false);
  await page.keyboard.press('Escape');
  await page.goto('./?view=journey');
  expect(await over()).toBe(false);
  await page.screenshot({ path: 'work/screenshots/tinh-gian/hanh-trinh-320-lon.png', fullPage: true });
  await page.goto('./?view=habits');
  await page.locator('.habit-box').first().click();
  expect(await over()).toBe(false);
  await page.screenshot({ path: 'work/screenshots/lat-a/danh-sach-320-lon.png', fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('./');
  expect(await over()).toBe(false);
  await page.screenshot({ path: 'work/screenshots/lat-a/hom-nay-1440.png' });
  await page.goto('./?view=habits');
  await page.screenshot({ path: 'work/screenshots/lat-a/danh-sach-1440.png' });
});
