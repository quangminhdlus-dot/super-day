import { test, expect } from './existing-app.mjs';

// Đợt A (SPEC P1.1, P1.3, P1.4, P1.10 sửa 12/12/2026): Nhịp sống nằm trong màn Hôm nay.
const monday = '2026-12-14';
const owner = '00000000-0000-4000-8000-000000000004';
const habit = (id, name, zone, position, extra = {}) => ({ id, name, kind: 'build', zone, position, cue: '', full_version: '', tiny_version: '', reward: '', why: '', days: [1, 2, 3, 4, 5, 6, 7], slot_started_on: zone === 'slot' ? '2026-12-01' : null, ...extra });
function seed(page, habits) {
  return page.addInitScript(data => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('super-day:demo:v1', JSON.stringify({ profile: { timezone: 'Asia/Ho_Chi_Minh', display_name: 'Bạn' }, reminders: [], days: [], tasks: [], lifestyle: { max_slots: 3 }, ...data }));
  }, { habits });
}

test.describe('bản trải nghiệm', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG = {};' }));
    await page.clock.setFixedTime(new Date(monday + 'T03:00:00Z'));
    await page.addInitScript(date => localStorage.setItem('super-day:opening:v1:demo:' + date, '1'), monday);
  });

  test('Thêm cả bộ mẫu từ Hôm nay, tích một chạm, bấm lại để bỏ tích, và quản lý ba vùng', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seed(page, []);
    await page.goto('./');
    await expect(page.locator('.sidebar nav .nav-item')).toHaveText(['Hôm nay', 'Hành trình', 'Giai đoạn', 'Ý tưởng']);
    const block = page.locator('.rhythm-today');
    await expect(block).toContainText('Chưa có thói quen nào đang xây');
    await block.getByRole('button', { name: 'Thêm thói quen' }).click();
    await expect(page.locator('.template-row')).toHaveCount(9);
    await page.screenshot({ path: 'work/screenshots/dot-a/them-thoi-quen-390.png' });
    await page.getByRole('button', { name: 'Thêm cả bộ mẫu (9)' }).click();
    await expect(page.getByText('Đã thêm 9 thói quen từ bộ mẫu.')).toBeVisible();
    // Thứ Hai: cả ba thói quen trong khe đều có lịch.
    await expect(block.locator('.rhythm-name strong')).toHaveText(['Nhịp ngủ và dậy', 'Vận động 30 phút', 'Điện thoại ngủ ngoài phòng']);
    await expect(block.locator('.rhythm-count')).toHaveText('0/3 đã tích');
    const sleep = block.locator('.rhythm-habit').nth(0);
    await sleep.getByRole('button', { name: 'Nhịp ngủ và dậy: làm bản nhỏ nhất' }).click();
    await expect(sleep.getByRole('button', { name: 'Nhịp ngủ và dậy: làm bản nhỏ nhất' })).toHaveAttribute('aria-pressed', 'true');
    await expect(sleep.locator('.rhythm-name span')).toContainText('Tuần này 1/1');
    const phone = block.locator('.rhythm-habit').nth(2);
    await phone.getByRole('button', { name: 'Điện thoại ngủ ngoài phòng: giữ được hôm nay' }).click();
    await expect(block.locator('.rhythm-count')).toHaveText('2/3 đã tích');
    await page.reload();
    await expect(block.locator('.rhythm-count')).toHaveText('2/3 đã tích');
    await page.screenshot({ path: 'work/screenshots/dot-a/hom-nay-390.png', fullPage: true });
    // Bấm lại lựa chọn đang chọn để bỏ tích: hôm nay không còn bị tính vào mẫu số.
    await phone.getByRole('button', { name: 'Điện thoại ngủ ngoài phòng: giữ được hôm nay' }).click();
    await expect(phone.locator('.rhythm-name span')).toContainText('Tuần này: chưa tích');
    await expect(block.locator('.rhythm-count')).toHaveText('1/3 đã tích');
    // Bộ mẫu không thêm trùng.
    await block.getByRole('button', { name: 'Thêm thói quen' }).click();
    await expect(page.locator('.template-tag.added')).toHaveCount(9);
    await expect(page.getByRole('button', { name: /Thêm cả bộ mẫu/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Đóng' }).click();
    // Trang quản lý mở từ khối, Hôm nay vẫn sáng trên thanh điều hướng.
    await block.getByRole('button', { name: 'Quản lý nhịp sống' }).click();
    await expect(page.locator('.habits-heading h1')).toHaveText('Quản lý nhịp sống');
    await expect(page.locator('.zone-slot .count-badge')).toHaveText('3/3');
    await expect(page.locator('.zone-foundation .habit-card h3')).toHaveText(['Cốc nước ấm buổi sáng', 'Ngủ trưa 20 phút']);
    await expect(page.locator('.zone-queue .habit-card h3')).toHaveText(['Học tiếng Anh', 'Thiền tử tế với chính mình', 'Viết Việc số 1 cho ngày mai', 'Tắm nước ấm trước khi ngủ']);
    await expect(page.locator('.sidebar .nav-item.active')).toHaveText('Hôm nay');
    await page.getByRole('button', { name: 'Hôm nay' }).first().click();
    await expect(page.locator('.rhythm-today')).toBeVisible();
  });

  test('Tự tạo ba bước: tín hiệu và bản nhỏ nhất là bắt buộc; khe còn chỗ thì vào khe và hiện ngay trong Hôm nay', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seed(page, [habit('a', 'Dậy 5:30', 'slot', 0)]);
    await page.goto('./');
    await page.locator('.rhythm-today').getByRole('button', { name: 'Thêm thói quen' }).click();
    await page.getByRole('button', { name: 'Tự tạo thói quen mới' }).click();
    const wizard = page.locator('#habit-wizard');
    await wizard.getByRole('button', { name: 'Tiếp' }).click();
    await expect(wizard.locator('.habit-form-status')).toHaveText('Hãy đặt tên cho thói quen.');
    await wizard.getByLabel('Tên thói quen').fill('dậy 5:30');
    await wizard.getByRole('button', { name: 'Tiếp' }).click();
    await expect(wizard.locator('.habit-form-status')).toHaveText('Đã có thói quen cùng tên.');
    await wizard.getByLabel('Tên thói quen').fill('Đọc sách 20 phút');
    await expect(wizard.getByLabel('Xây ngay từ hôm nay')).toBeChecked();
    await wizard.getByLabel('Tên thói quen').press('Enter');
    await expect(wizard.getByText('Bước 2 trên 3: khi nào và nhỏ nhất là gì')).toBeVisible();
    await wizard.getByRole('button', { name: 'Tiếp' }).click();
    await expect(wizard.locator('.habit-form-status')).toContainText('Hãy viết tín hiệu');
    await wizard.getByLabel('Tín hiệu: sau khi… thì tôi…').fill('Sau khi đánh răng buổi tối thì tôi đọc sách');
    await wizard.getByRole('button', { name: 'Tiếp' }).click();
    await expect(wizard.locator('.habit-form-status')).toContainText('Hãy viết phiên bản nhỏ nhất');
    await wizard.getByLabel('Phiên bản nhỏ nhất cho ngày tệ').fill('Đọc 2 trang');
    await page.screenshot({ path: 'work/screenshots/dot-a/tu-tao-buoc-2-390.png' });
    await wizard.getByRole('button', { name: 'Tiếp' }).click();
    await wizard.getByRole('button', { name: 'Quay lại' }).click();
    await expect(wizard.getByLabel('Phiên bản nhỏ nhất cho ngày tệ')).toHaveValue('Đọc 2 trang');
    await wizard.getByRole('button', { name: 'Tiếp' }).click();
    await wizard.getByRole('button', { name: 'Lưu thói quen' }).click();
    await expect(page.locator('.rhythm-name strong')).toHaveText(['Dậy 5:30', 'Đọc sách 20 phút']);
    await expect(page.locator('.rhythm-habit').nth(1)).toContainText('Nhỏ nhất: Đọc 2 trang');
  });

  test('Khe đầy: mẫu vào khe chuyển sang Hàng chờ, và tự tạo không cho chọn xây ngay', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seed(page, [habit('a', 'A', 'slot', 0), habit('b', 'B', 'slot', 1), habit('c', 'C', 'slot', 2)]);
    await page.goto('./');
    await page.locator('.rhythm-today').getByRole('button', { name: 'Thêm thói quen' }).click();
    await page.getByRole('button', { name: 'Thêm Nhịp ngủ và dậy vào Vào khe' }).click();
    await expect(page.getByText('Đã thêm “Nhịp ngủ và dậy” vào Hàng chờ.')).toBeVisible();
    await page.getByRole('button', { name: 'Tự tạo thói quen mới' }).click();
    await expect(page.getByLabel(/Xây ngay từ hôm nay/)).toBeDisabled();
    await expect(page.getByLabel('Để vào Hàng chờ')).toBeChecked();
  });

  test('Thói quen thứ 2 đến thứ 6 không hiện để tích vào thứ Bảy', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-19T03:00:00Z'));
    await page.addInitScript(() => localStorage.setItem('super-day:opening:v1:demo:2026-12-19', '1'));
    await seed(page, [habit('a', 'Vận động', 'slot', 0, { days: [1, 2, 3, 4, 5] })]);
    await page.goto('./');
    await expect(page.locator('.rhythm-habit')).toHaveCount(0);
    await expect(page.locator('.rhythm-today')).toContainText('Hôm nay không có thói quen nào theo lịch');
  });

  test('Cỡ máy tính 1440: khối Nhịp sống gọn trong cột Hôm nay', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await seed(page, [habit('a', 'Nhịp ngủ và dậy', 'slot', 0, { tiny_version: 'Vẫn dậy 5:30' }), habit('b', 'Vận động 30 phút', 'slot', 1, { days: [1, 2, 3, 4, 5], tiny_version: 'Đi bộ nhanh 10 phút' }), habit('c', 'Điện thoại ngủ ngoài phòng', 'slot', 2, { kind: 'break' })]);
    await page.goto('./');
    await page.locator('.rhythm-habit').first().getByRole('button', { name: /làm bản đầy đủ/ }).click();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    expect(overflow).toBe(false);
    await page.screenshot({ path: 'work/screenshots/dot-a/hom-nay-1440.png' });
  });
});

test('Không tràn ngang ở 320 điểm ảnh với cỡ chữ lớn', async ({ page }) => {
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG = {};' }));
  await page.clock.setFixedTime(new Date(monday + 'T03:00:00Z'));
  await page.addInitScript(date => localStorage.setItem('super-day:opening:v1:demo:' + date, '1'), monday);
  await page.addInitScript(() => localStorage.setItem('super-day:appearance:demo', JSON.stringify({ fontSize: 'large', updatedAt: Date.now() })));
  await page.setViewportSize({ width: 320, height: 700 });
  await seed(page, [habit('c', 'Điện thoại ngủ ngoài phòng', 'slot', 0, { kind: 'break' }), habit('a', 'Nhịp ngủ và dậy', 'slot', 1)]);
  await page.goto('./');
  const issues = await page.evaluate(() => {
    const width = document.documentElement.clientWidth, found = [];
    if (document.documentElement.scrollWidth > width + 1) found.push('page overflow');
    for (const el of document.querySelectorAll('.habit-check')) { const r = el.getBoundingClientRect(); if (r.right > width + 0.5) found.push('outside: ' + el.getAttribute('aria-label')); if (r.height < 43.9) found.push('small: ' + el.getAttribute('aria-label')); }
    return found;
  });
  expect(issues).toEqual([]);
  await page.locator('.rhythm-today').screenshot({ path: 'work/screenshots/dot-a/nhip-song-320-lon.png' });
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
  const server = { habits: [{ ...habit('h1', 'Dậy 5:30', 'slot', 0), user_id: owner, created_at: '2026-12-01T00:00:00Z' }], logs: [], receipts: new Map(), applied: 0, offline: false, calls: [] };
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
        if (p.status) server.logs.push({ user_id: owner, habit_id: p.habit_id, date: p.date, status: p.status });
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
  const check = page.getByRole('button', { name: 'Dậy 5:30: làm bản đầy đủ' });
  await expect(check).toBeVisible();
  server.offline = true;
  await check.click();
  await expect(page.getByText('Thay đổi đang được giữ trên thiết bị.')).toBeVisible();
  await page.reload();
  await expect(check).toHaveAttribute('aria-pressed', 'true');
  server.offline = false;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.locator('[data-sync-status]').first()).toHaveText('Đã đồng bộ');
  await page.reload();
  await expect(check).toHaveAttribute('aria-pressed', 'true');
  expect(server.logs).toEqual([{ user_id: owner, habit_id: 'h1', date: monday, status: 'full' }]);
  expect(server.applied).toBe(1);
  expect(new Set(server.calls).size).toBe(1);
});
