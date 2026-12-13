import { test, expect } from './existing-app.mjs';

// Hôm nay mới, lát 1 (SPEC sửa 13/12/2026 14:00): hai ô Thói quen rèn luyện và Nhịp sống,
// trang Danh sách thói quen có ô tích, độ khó Dễ, Vừa, Khó, giới hạn 2 khó và 3 khó cộng vừa, Ngày N trên mốc.
const monday = '2026-12-14';
const owner = '00000000-0000-4000-8000-000000000004';
const habit = (id, name, zone, position, extra = {}) => ({ id, name, kind: 'build', zone, position, cue: '', full_version: '', tiny_version: '', reward: '', why: '', days: [1, 2, 3, 4, 5, 6, 7], slot_started_on: ['slot', 'rhythm'].includes(zone) ? '2026-12-01' : null, ...extra });
function seed(page, habits, lifestyle = { max_slots: 3, max_hard: 2 }) {
  return page.addInitScript(data => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('super-day:demo:v1', JSON.stringify({ profile: { timezone: 'Asia/Ho_Chi_Minh', display_name: 'Bạn' }, reminders: [], days: [], tasks: [], ...data }));
  }, { habits, lifestyle });
}
const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);

test.describe('bản trải nghiệm', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG = {};' }));
    await page.clock.setFixedTime(new Date(monday + 'T03:00:00Z'));
    await page.addInitScript(date => localStorage.setItem('super-day:opening:v1:demo:' + date, '1'), monday);
  });

  test('Hai ô ở Hôm nay: rèn luyện có Ngày N trên mốc, Nhịp sống ở thẻ thứ hai; trên máy tính nằm cạnh nhau', async ({ page }) => {
    await seed(page, [
      habit('k', 'Vận động 30 phút', 'slot', 0, { difficulty: 3, part_of_day: 'day', tiny_version: 'Đi bộ nhanh 10 phút' }),
      habit('v', 'Điện thoại ngủ ngoài phòng', 'slot', 1, { difficulty: 2, kind: 'break', part_of_day: 'evening', slot_started_on: '2026-12-09' }),
      habit('d', 'Ra ánh sáng', 'rhythm', 0, { difficulty: 1, part_of_day: 'morning', slot_started_on: '2026-12-13' }),
      habit('f', 'Cốc nước ấm buổi sáng', 'foundation', 0, { part_of_day: 'morning' }),
      habit('q', 'Học tiếng Anh', 'queue', 0, { difficulty: 3 }),
    ]);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('./');
    const panels = page.locator('.habit-panels');
    await expect(panels.getByRole('tab', { name: /Thói quen rèn luyện/ })).toHaveText('Thói quen rèn luyện 3');
    await expect(panels.getByRole('tab', { name: /Nhịp sống/ })).toHaveText('Nhịp sống 1');
    const training = page.locator('#habit-panel-training');
    await expect(training).toBeVisible();
    await expect(page.locator('#habit-panel-life')).toBeHidden();
    await expect(training.locator('.rhythm-part-title')).toHaveText(['Sáng', 'Trong ngày', 'Tối']);
    await expect(training.locator('[data-habit-id="k"] .diff-chip')).toHaveText('Khó');
    await expect(training.locator('[data-habit-id="k"] .habit-day')).toHaveText('Ngày 14/100');
    await expect(training.locator('[data-habit-id="v"] .habit-day')).toHaveText('Ngày 6/66');
    await expect(training.locator('[data-habit-id="d"] .habit-day')).toHaveText('Ngày 2/30');
    await expect(page.locator('[data-habit-id="q"]')).toHaveCount(0);
    // Lát A: mọi thói quen rèn luyện, kể cả Dễ và kiểu Bỏ, chấm 1 đến 10 trên cùng một thanh.
    await expect(training.getByRole('slider')).toHaveCount(3);
    await page.getByRole('slider', { name: 'Điểm Ra ánh sáng' }).press('End');
    await page.getByRole('slider', { name: 'Điểm Vận động 30 phút' }).press('8');
    await expect(training.locator('.rhythm-count')).toContainText('9/10 · 2/3');
    await expect(page.getByRole('slider', { name: 'Điểm Điện thoại ngủ ngoài phòng' })).toHaveAttribute('aria-valuetext', 'Chưa chấm');
    await page.screenshot({ path: 'work/screenshots/hom-nay-moi/ren-luyen-390.png', fullPage: true });
    await panels.getByRole('tab', { name: /Nhịp sống/ }).click();
    await expect(page.locator('#habit-panel-life')).toBeVisible();
    await expect(training).toBeHidden();
    await expect(page.locator('#habit-panel-life [data-habit-id="f"]')).toContainText('Cốc nước ấm buổi sáng');
    // Nhịp sống chỉ để xem (anh chốt 14/12/2026 6:43): không tích, không link; vuốt trái có Rèn lại và Xóa.
    const life = page.locator('#habit-panel-life');
    await expect(life.locator('.rhythm-tick, [data-nav="habits"], [data-habit-action="log"]')).toHaveCount(0);
    await expect(life.locator('[data-habit-id="f"] .swipe-action')).toHaveCount(2);
    await expect(life.getByRole('button', { name: 'Rèn lại Cốc nước ấm buổi sáng' })).toHaveCount(1);
    await expect(life.getByRole('button', { name: 'Xóa Cốc nước ấm buổi sáng' })).toHaveCount(1);
    expect(await noOverflow(page)).toBe(true);
    await page.screenshot({ path: 'work/screenshots/hom-nay-moi/nhip-song-390.png', fullPage: true });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await expect(training).toBeVisible();
    await expect(page.locator('#habit-panel-life')).toBeVisible();
    const [a, b] = [await training.boundingBox(), await page.locator('#habit-panel-life').boundingBox()];
    expect(b.x).toBeGreaterThan(a.x + a.width - 1);
    expect(await noOverflow(page)).toBe(true);
    await page.screenshot({ path: 'work/screenshots/hom-nay-moi/hom-nay-1440.png' });
  });

  test('Danh sách thói quen: tích nhiều thói quen trong Chờ rồi Chuyển sang rèn luyện; việc khó vượt giới hạn hỏi bản Vừa; Xóa; Đã thành nếp và Rèn lại', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seed(page, [
      habit('k1', 'Nhịp ngủ và dậy', 'slot', 0, { difficulty: 3 }),
      habit('q1', 'Vận động 30 phút', 'queue', 0, { difficulty: 3 }),
      habit('q2', 'Học tiếng Anh', 'queue', 1, { difficulty: 3 }),
      habit('q3', 'Uống nước', 'queue', 2, { difficulty: 1 }),
      habit('q4', 'Đọc sách', 'queue', 3, { difficulty: 1 }),
    ]);
    await page.goto('./');
    // Ô rèn luyện ở Hôm nay có link Danh sách thói quen thay cho Thêm thói quen.
    await expect(page.locator('#habit-panel-training').getByRole('button', { name: 'Thêm thói quen' })).toHaveCount(0);
    await page.locator('#habit-panel-training').getByRole('button', { name: /Danh sách thói quen/ }).click();
    await expect(page.locator('.habit-zone-panel h2')).toHaveText(['Chờ', 'Đang rèn luyện', 'Nhịp sống']);
    await expect(page.getByRole('button', { name: 'Thêm thói quen' })).toBeVisible();
    await expect(page.locator('.habit-bulk')).toHaveCount(0);
    for (const name of ['Vận động 30 phút', 'Học tiếng Anh', 'Uống nước']) await page.getByRole('checkbox', { name: 'Chọn ' + name }).click();
    await expect(page.locator('.habit-bulk')).toHaveAttribute('aria-label', 'Thao tác với 3 thói quen đã chọn');
    await page.screenshot({ path: 'work/screenshots/hom-nay-moi/danh-sach-chon-390.png', fullPage: true });
    await page.getByRole('button', { name: 'Chuyển sang rèn luyện' }).click();
    // Vận động vào được (khó thứ hai), Uống nước vào được; Học tiếng Anh là khó thứ ba nên hỏi bắt đầu bằng bản Vừa.
    const ask = page.locator('dialog[open]');
    await expect(ask).toContainText('Bắt đầu Học tiếng Anh bằng bản Vừa');
    await ask.getByRole('button', { name: 'Bắt đầu bằng bản Vừa' }).click();
    await expect(page.locator('.zone-training .habit-row h3')).toHaveText(['KhóNhịp ngủ và dậy', 'DễUống nước', 'KhóVận động 30 phút', 'VừaHọc tiếng Anh']);
    await expect(page.locator('.zone-training [data-habit-id="q2"] .habit-meta')).toContainText('Ngày 1/66');
    await expect(page.locator('.habit-bulk')).toHaveCount(0);
    // Xóa một thói quen trong Chờ.
    page.once('dialog', d => d.accept());
    await page.getByRole('checkbox', { name: 'Chọn Đọc sách' }).click();
    await page.locator('.habit-bulk').getByRole('button', { name: 'Xóa' }).click();
    await expect(page.locator('[data-habit-id="q4"]')).toHaveCount(0);
    await expect(page.locator('.zone-queue')).toContainText('Chưa có.');
    // Đã thành nếp ghi ngày hoàn thành; Rèn lại đưa về rèn luyện.
    await page.locator('[data-habit-id="k1"]').getByRole('button', { name: /đã thành nếp/ }).click();
    await expect(page.locator('.zone-life [data-habit-id="k1"]')).toContainText('14/12/2026');
    await page.screenshot({ path: 'work/screenshots/hom-nay-moi/danh-sach-390.png', fullPage: true });
    await page.locator('[data-habit-id="k1"]').getByRole('button', { name: /Rèn lại/ }).click();
    await expect(page.locator('.zone-training [data-habit-id="k1"]')).toHaveCount(1);
    await page.locator('[data-habit-id="q3"]').getByRole('button', { name: /về Chờ/ }).click();
    await expect(page.locator('.zone-queue [data-habit-id="q3"]')).toHaveCount(1);
    await page.reload();
    await expect(page.locator('.zone-training .habit-row h3')).toHaveText(['KhóNhịp ngủ và dậy', 'KhóVận động 30 phút', 'VừaHọc tiếng Anh']);
    expect(await noOverflow(page)).toBe(true);
  });

  test('Tự tạo từ nút +: vào Chờ, tín hiệu và bản nhỏ nhất bắt buộc; chuyển sang rèn luyện; thẻ giữ đủ năm ô và mốc sau khi tải lại', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seed(page, []);
    await page.goto('./?view=habits');
    await page.getByRole('button', { name: 'Thêm thói quen' }).click();
    await page.getByRole('button', { name: 'Tự tạo việc mới' }).click();
    const wizard = page.locator('#habit-wizard');
    await wizard.getByLabel('Tên việc').fill('Vận động 30 phút');
    for (const label of ['T7', 'CN']) await wizard.locator('.habit-days label', { hasText: label }).click();
    await wizard.getByRole('button', { name: 'Tiếp' }).click();
    await wizard.locator('.diff-choice', { hasText: 'Khó' }).click();
    await wizard.locator('.part-choice label', { hasText: 'Trong ngày' }).click();
    await wizard.getByRole('button', { name: 'Tiếp' }).click();
    await expect(wizard.locator('.habit-form-status')).toContainText('tín hiệu');
    await wizard.getByLabel('Tín hiệu: sau khi… thì tôi…').fill('Sau khi đánh răng buổi tối thì thay đồ tập');
    await wizard.getByRole('button', { name: 'Tiếp' }).click();
    await expect(wizard.locator('.habit-form-status')).toContainText('phiên bản nhỏ nhất');
    await wizard.getByLabel('Phiên bản nhỏ nhất cho ngày tệ').fill('Đi bộ nhanh 10 phút');
    await wizard.getByRole('button', { name: 'Tiếp' }).click();
    await wizard.getByLabel('Phiên bản đầy đủ').fill('30 phút chạy chậm');
    await wizard.getByLabel('Niềm vui ngay lúc làm').fill('Nghe nhạc yêu thích');
    await wizard.getByLabel('Lý do sâu').fill('Khỏe để đi đường dài');
    await wizard.getByRole('button', { name: 'Lưu thói quen' }).click();
    await expect(page.locator('#toast')).toContainText('“Vận động 30 phút” đã vào Chờ');
    await page.getByRole('checkbox', { name: 'Chọn Vận động 30 phút' }).click();
    await page.getByRole('button', { name: 'Chuyển sang rèn luyện' }).click();
    await page.goto('./');
    const row = page.locator('#habit-panel-training .rhythm-habit', { hasText: 'Vận động 30 phút' });
    await expect(row.locator('.diff-chip')).toHaveText('Khó');
    await expect(row.locator('.habit-day')).toHaveText('Ngày 1/100');
    await page.reload();
    await row.locator('.rhythm-name').click();
    const form = page.locator('#habit-form');
    for (const [label, value] of [['Tín hiệu', 'Sau khi đánh răng buổi tối thì thay đồ tập'], ['Phiên bản đầy đủ', '30 phút chạy chậm'], ['Phiên bản nhỏ nhất cho ngày tệ', 'Đi bộ nhanh 10 phút'], ['Niềm vui ngay lúc làm', 'Nghe nhạc yêu thích'], ['Lý do sâu', 'Khỏe để đi đường dài']])
      await expect(form.getByLabel(label)).toHaveValue(value);
    await expect(form.locator('input[name="days"]:checked')).toHaveCount(5);
    await expect(form.locator('input[name="difficulty"]:checked')).toHaveValue('3');
    await expect(form.locator('input[name="target_days"]:checked')).toHaveValue('100');
    // Đổi Khó sang Dễ: việc vẫn đang rèn, mốc người dùng chọn được giữ.
    await form.locator('.diff-choice', { hasText: 'Dễ' }).click();
    await form.locator('.target-choice label', { hasText: '30 ngày' }).click();
    await form.getByRole('button', { name: 'Lưu thói quen' }).click();
    await expect(row.locator('.diff-chip')).toHaveText('Dễ');
    await expect(row.locator('.habit-day')).toHaveText('Ngày 1/30');
    await expect(row.getByRole('slider', { name: 'Điểm Vận động 30 phút' })).toBeVisible();
  });

  test('Thêm cả bộ mẫu từ nút +: mọi mẫu vào Chờ, Hôm nay chưa có thói quen rèn luyện nào', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seed(page, []);
    await page.goto('./?view=habits');
    await page.getByRole('button', { name: 'Thêm thói quen' }).click();
    await expect(page.locator('dialog[open] .template-tag').first()).toHaveAttribute('title', 'Thêm vào Chờ');
    await page.getByRole('button', { name: /Thêm cả bộ mẫu/ }).click();
    await expect(page.locator('#toast')).toContainText('Đã thêm 12 thói quen từ bộ mẫu');
    await expect(page.locator('.zone-queue .habit-row')).toHaveCount(12);
    await expect(page.locator('.zone-training .habit-row')).toHaveCount(0);
    await page.goto('./');
    await expect(page.locator('#habit-panel-training')).toContainText('Chưa có.');
  });

  test('Cài đặt: việc khó tối đa và khó cộng vừa tối đa, không giảm dưới số đang rèn', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seed(page, [habit('a', 'Nhịp ngủ và dậy', 'slot', 0, { difficulty: 3 }), habit('b', 'Vận động 30 phút', 'slot', 1, { difficulty: 3 }), habit('c', 'Điện thoại', 'slot', 2, { difficulty: 2 })]);
    await page.goto('./?view=settings');
    const hard = page.getByRole('group', { name: 'Việc khó tối đa' });
    const heavy = page.getByRole('group', { name: 'Khó và vừa tối đa' });
    await expect(hard.getByRole('button', { name: '2', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(heavy.getByRole('button', { name: '3', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await hard.getByRole('button', { name: '1', exact: true }).click();
    await expect(page.locator('#toast')).toContainText('Đang rèn 2 việc khó');
    await expect(hard.getByRole('button', { name: '2', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await heavy.getByRole('button', { name: '2', exact: true }).click();
    await expect(heavy.getByRole('button', { name: '3', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.screenshot({ path: 'work/screenshots/hom-nay-moi/cai-dat-390.png', fullPage: true });
  });

  test('Thứ Bảy: thói quen thứ 2 đến thứ 6 hiện dòng Nghỉ hôm nay, không có nút tích', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-19T03:00:00Z'));
    await page.addInitScript(() => localStorage.setItem('super-day:opening:v1:demo:2026-12-19', '1'));
    await seed(page, [habit('a', 'Vận động', 'slot', 0, { difficulty: 3, days: [1, 2, 3, 4, 5] })]);
    await page.goto('./');
    await expect(page.locator('.rhythm-habit.rest')).toContainText('Nghỉ hôm nay · lịch thứ 2 đến thứ 6');
    await expect(page.locator('.rhythm-today .score-bar, .rhythm-today .rhythm-tick')).toHaveCount(0);
    await expect(page.locator('#habit-panel-training')).toContainText('Hôm nay nghỉ.');
  });

  test('Nút "?" giải thích hai ô, mốc và giới hạn', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seed(page, [habit('a', 'Dậy 5:30', 'slot', 0, { difficulty: 3 })]);
    await page.goto('./');
    await page.getByRole('button', { name: 'Thói quen rèn luyện và Nhịp sống hoạt động thế nào' }).click();
    const dialog = page.locator('dialog[open]');
    for (const text of ['Rèn luyện', 'Mốc', 'Dễ 30, Vừa 66, Khó 100', 'Tối đa 2 việc khó, 3 việc khó và vừa', 'Nhịp sống', 'Hành trình']) await expect(dialog).toContainText(text);
  });
});

test('Không tràn ngang ở 320 điểm ảnh với cả ba cỡ chữ', async ({ page }) => {
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG = {};' }));
  await page.clock.setFixedTime(new Date(monday + 'T03:00:00Z'));
  await page.addInitScript(date => localStorage.setItem('super-day:opening:v1:demo:' + date, '1'), monday);
  await page.setViewportSize({ width: 320, height: 700 });
  await seed(page, [habit('c', 'Điện thoại ngủ ngoài phòng', 'slot', 0, { kind: 'break', difficulty: 2 }), habit('a', 'Nhịp ngủ và dậy', 'slot', 1, { difficulty: 3 }), habit('r', 'Hơi thở tỏa sáng 5 phút', 'rhythm', 0, { difficulty: 1 }), habit('f', 'Cốc nước ấm buổi sáng', 'foundation', 0)]);
  for (const fontSize of ['small', 'medium', 'large']) {
    await page.addInitScript(size => localStorage.setItem('super-day:appearance:demo', JSON.stringify({ fontSize: size, updatedAt: Date.now() })), fontSize);
    for (const view of ['./', './?view=habits']) {
      await page.goto(view);
      const issues = await page.evaluate(() => {
        const width = document.documentElement.clientWidth, found = [];
        if (document.documentElement.scrollWidth > width + 1) found.push('page overflow');
        for (const el of document.querySelectorAll('.score-bar, .score-value, .rhythm-tick, .rhythm-help, .habit-tab, .habit-box, .habit-plus, .habit-action')) { if (!el.offsetParent) continue; const r = el.getBoundingClientRect(); if (r.right > width + 0.5) found.push('outside: ' + (el.getAttribute('aria-label') || el.textContent)); if (r.height < 43.9) found.push('small: ' + (el.getAttribute('aria-label') || el.textContent)); }
        return found;
      });
      expect(issues, `${fontSize} ${view}`).toEqual([]);
    }
  }
  await page.goto('./');
  await page.locator('.rhythm-today').screenshot({ path: 'work/screenshots/hom-nay-moi/thoi-quen-320-lon.png' });
});

test('Mất mạng khi tích: lần tích được giữ, gửi lại cùng mã thao tác khi có mạng và chỉ áp dụng một lần', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const user = { id: owner, aud: 'authenticated', role: 'authenticated', email: 'nhip@example.test', email_confirmed_at: '2026-12-01T00:00:00Z', user_metadata: {}, app_metadata: {} };
  const clock = new Date(monday + 'T03:00:00Z');
  const expiration = Math.floor(+clock / 1000) + 3 * 86400;
  const token = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub: owner, exp: expiration })).toString('base64url'), 'fixture'].join('.');
  await page.clock.setFixedTime(clock);
  await page.addInitScript(([session, date]) => {
    localStorage.setItem('super-day-auth', JSON.stringify(session));
    localStorage.setItem('super-day:opening:v1:account:' + session.user.id + ':' + date, '1');
  }, [{ access_token: token, refresh_token: 'fixture', expires_at: expiration, expires_in: 3600, token_type: 'bearer', user }, monday]);
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG={supabaseUrl:"https://rhythm-test.supabase.co",supabaseAnonKey:"fixture"};' }));
  const server = { habits: [{ ...habit('h1', 'Dậy 5:30', 'slot', 0, { difficulty: 3 }), user_id: owner, created_at: '2026-12-01T00:00:00Z' }], logs: [], receipts: new Map(), applied: 0, offline: false, calls: [] };
  await page.route('https://rhythm-test.supabase.co/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/auth/v1/user') return route.fulfill({ json: user });
    if (path === '/rest/v1/rpc/mutate') {
      const body = route.request().postDataJSON();
      server.calls.push(body.p_mutation_id);
      if (server.offline) return route.abort('internetdisconnected');
      if (!server.receipts.has(body.p_mutation_id)) {
        const p = body.p_payload;
        server.logs = server.logs.filter(l => !(l.habit_id === p.habit_id && l.date === p.date));
        if (p.score) server.logs.push({ user_id: owner, habit_id: p.habit_id, date: p.date, status: p.score >= 7 ? 'full' : 'tiny', score: p.score, reason_tags: p.reason_tags, note: p.note });
        server.applied++; server.receipts.set(body.p_mutation_id, { habit_id: p.habit_id, date: p.date, status: p.status });
      }
      return route.fulfill({ json: server.receipts.get(body.p_mutation_id) });
    }
    if (path === '/rest/v1/habits') return route.fulfill({ json: server.habits });
    if (path === '/rest/v1/habit_logs') return route.fulfill({ json: server.logs });
    if (path === '/rest/v1/profiles') return route.fulfill({ json: [{ id: owner, display_name: '', timezone: 'Asia/Ho_Chi_Minh' }] });
    if (path === '/rest/v1/rpc/load_calendar_events') return route.fulfill({ json: { revision: null, items: [] } });
    if (path.startsWith('/rest/v1/rpc/')) return route.fulfill({ json: null });
    if (path.startsWith('/rest/v1/')) return route.fulfill({ json: [] });
    return route.fulfill({ json: {} });
  });
  await page.goto('./');
  const check = page.getByRole('slider', { name: 'Điểm Dậy 5:30' });
  await expect(check).toBeVisible();
  server.offline = true;
  await check.press('9');
  await expect(page.getByText('Thay đổi đang được giữ trên thiết bị.')).toBeVisible();
  await page.reload();
  await expect(check).toHaveAttribute('aria-valuenow', '9');
  server.offline = false;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.locator('[data-sync-status]').first()).toHaveText('Đã đồng bộ');
  await page.reload();
  await expect(check).toHaveAttribute('aria-valuenow', '9');
  expect(server.logs).toEqual([{ user_id: owner, habit_id: 'h1', date: monday, status: 'full', score: 9, reason_tags: [], note: '' }]);
  expect(server.applied).toBe(1);
  expect(new Set(server.calls).size).toBe(1);
});

test('Mất mạng khi sửa thẻ: thay đổi được giữ, gửi lại cùng mã thao tác khi có mạng và chỉ áp dụng một lần', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const user = { id: owner, aud: 'authenticated', role: 'authenticated', email: 'habits@example.test', email_confirmed_at: '2026-12-01T00:00:00Z', user_metadata: {}, app_metadata: {} };
  const clock = new Date(monday + 'T03:00:00Z');
  const expiration = Math.floor(+clock / 1000) + 3 * 86400;
  const token = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub: owner, exp: expiration })).toString('base64url'), 'fixture'].join('.');
  await page.clock.setFixedTime(clock);
  await page.addInitScript(([session, date]) => {
    localStorage.setItem('super-day-auth', JSON.stringify(session));
    localStorage.setItem('super-day:opening:v1:account:' + session.user.id + ':' + date, '1');
  }, [{ access_token: token, refresh_token: 'fixture', expires_at: expiration, expires_in: 3600, token_type: 'bearer', user }, monday]);
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG={supabaseUrl:"https://habits-test.supabase.co",supabaseAnonKey:"fixture"};' }));
  const server = { habits: [{ ...habit('h1', 'Vận động', 'slot', 0, { difficulty: 3 }), user_id: owner, created_at: '2026-12-01T00:00:00Z' }], receipts: new Map(), applied: 0, offline: false, calls: [], restProfiles: new Set() };
  await page.route('https://habits-test.supabase.co/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.startsWith('/rest/v1/')) { const h = route.request().headers(); server.restProfiles.add(h['accept-profile'] || h['content-profile'] || 'public'); }
    if (path === '/auth/v1/user') return route.fulfill({ json: user });
    if (path === '/rest/v1/rpc/mutate') {
      const body = route.request().postDataJSON();
      server.calls.push(body.p_mutation_id);
      if (server.offline) return route.abort('internetdisconnected');
      if (!server.receipts.has(body.p_mutation_id)) {
        const target = server.habits.find(h => h.id === body.p_payload.id);
        Object.assign(target, body.p_payload.patch); server.applied++;
        server.receipts.set(body.p_mutation_id, { ...target });
      }
      return route.fulfill({ json: server.receipts.get(body.p_mutation_id) });
    }
    if (path === '/rest/v1/habits') return route.fulfill({ json: server.habits });
    if (path === '/rest/v1/profiles') return route.fulfill({ json: [{ id: owner, display_name: '', timezone: 'Asia/Ho_Chi_Minh' }] });
    if (path === '/rest/v1/rpc/load_calendar_events') return route.fulfill({ json: { revision: null, items: [] } });
    if (path.startsWith('/rest/v1/rpc/')) return route.fulfill({ json: null });
    if (path.startsWith('/rest/v1/')) return route.fulfill({ json: [] });
    if (path.startsWith('/functions/v1/')) return route.fulfill({ json: {} });
    return route.fulfill({ json: {} });
  });
  await page.goto('./?view=habits');
  await expect(page.locator('[data-habit-id="h1"] h3')).toContainText('Vận động');
  // Super Day đọc và ghi trong ngăn riêng super_day, không còn đi vào public.
  expect([...server.restProfiles]).toEqual(['super_day']);
  server.offline = true;
  await page.locator('[data-habit-id="h1"]').getByRole('button', { name: 'Mở thẻ' }).click();
  await page.locator('#habit-form').getByLabel('Tín hiệu').fill('Sau khi đánh răng buổi tối');
  await page.locator('#habit-form').getByRole('button', { name: 'Lưu thói quen' }).click();
  await expect(page.getByText('Thay đổi đang được giữ trên thiết bị.')).toBeVisible();
  // The edit survives a reload while the network is still down.
  await page.reload();
  await page.locator('[data-habit-id="h1"]').getByRole('button', { name: 'Mở thẻ' }).click();
  await expect(page.locator('#habit-form').getByLabel('Tín hiệu')).toHaveValue('Sau khi đánh răng buổi tối');
  await page.keyboard.press('Escape');
  server.offline = false;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.locator('[data-sync-status]').first()).toHaveText('Đã đồng bộ');
  await page.reload();
  await page.locator('[data-habit-id="h1"]').getByRole('button', { name: 'Mở thẻ' }).click();
  await expect(page.locator('#habit-form').getByLabel('Tín hiệu')).toHaveValue('Sau khi đánh răng buổi tối');
  expect(server.applied).toBe(1);
  expect(new Set(server.calls).size).toBe(1);
  expect(server.calls.length).toBeGreaterThanOrEqual(2);
});
