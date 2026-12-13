import { test, expect } from './existing-app.mjs';

// P1 đợt 3 (SPEC P1.1, P1.2), nay là trang Quản lý nhịp sống (đợt A): ba vùng, thẻ thói quen năm ô, số khe tối đa.
const day = '2026-12-12'; // thứ Bảy
const owner = '00000000-0000-4000-8000-000000000003';

function demoWith(page, habits, lifestyle = { max_slots: 3 }) {
  return page.addInitScript(data => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('super-day:demo:v1', JSON.stringify({ profile: { timezone: 'Asia/Ho_Chi_Minh', display_name: 'Bạn' }, reminders: [], days: [], tasks: [], ...data }));
  }, { habits, lifestyle });
}
const habit = (id, name, zone, position, extra = {}) => ({ id, name, kind: 'build', zone, position, cue: '', full_version: '', tiny_version: '', reward: '', why: '', days: [1, 2, 3, 4, 5, 6, 7], slot_started_on: zone === 'slot' ? '2026-12-01' : null, ...extra });

test.describe('bản trải nghiệm', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG = {};' }));
    await page.clock.setFixedTime(new Date(day + 'T03:00:00Z'));
    await page.addInitScript(date => localStorage.setItem('super-day:opening:v1:demo:' + date, '1'), day);
  });

  test('Thêm thói quen thứ 2 đến thứ 6 với đủ năm ô; thẻ mở lại đủ năm ô và giữ sau khi tải lại', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await demoWith(page, []);
    await page.goto('./?view=habits');
    // Lát 1 (hướng A1): bốn vùng, thêm Việc nhẹ trong nhịp.
    await expect(page.locator('.habit-zone-panel h2')).toHaveText(['Khe đang xây', 'Việc nhẹ trong nhịp', 'Nền đã có', 'Hàng chờ']);
    await expect(page.locator('.zone-slot .count-badge')).toHaveText('0/3');
    // "Thêm vào nhịp sống" mở bộ mẫu; tự tạo đi qua ba bước, rồi thẻ năm ô vẫn sửa được như cũ.
    await page.getByRole('button', { name: 'Thêm vào nhịp sống' }).click();
    await page.getByRole('button', { name: 'Tự tạo việc mới' }).click();
    const wizard = page.locator('#habit-wizard');
    await wizard.getByLabel('Tên việc').fill('Vận động 30 phút');
    for (const label of ['T7', 'CN']) await wizard.locator('.habit-days label', { hasText: label }).click();
    await wizard.getByRole('button', { name: 'Tiếp' }).click();
    await wizard.getByLabel('Để sau').check();
    await wizard.locator('.part-choice label', { hasText: 'Trong ngày' }).click();
    await wizard.getByLabel('Tín hiệu: sau khi… thì tôi…').fill('Sau khi đánh răng buổi tối thì thay đồ tập');
    await wizard.getByLabel('Phiên bản nhỏ nhất cho ngày tệ').fill('Đi bộ nhanh 10 phút');
    await wizard.getByRole('button', { name: 'Tiếp' }).click();
    await wizard.getByLabel('Phiên bản đầy đủ').fill('30 phút chạy chậm');
    await wizard.getByLabel('Niềm vui ngay lúc làm').fill('Nghe nhạc yêu thích');
    await wizard.getByLabel('Lý do sâu').fill('Khỏe để đi đường dài');
    await wizard.getByRole('button', { name: 'Lưu thói quen' }).click();
    const form = page.locator('#habit-form');
    const card = page.locator('.zone-queue .habit-card').first();
    await expect(card.locator('h3')).toHaveText('Vận động 30 phút');
    await expect(card.locator('.habit-meta')).toHaveText('Thứ 2 đến thứ 6 · Trong ngày');
    await page.reload();
    await card.getByRole('button', { name: 'Mở thẻ' }).click();
    for (const [label, value] of [['Tín hiệu', 'Sau khi đánh răng buổi tối thì thay đồ tập'], ['Phiên bản đầy đủ', '30 phút chạy chậm'], ['Phiên bản nhỏ nhất cho ngày tệ', 'Đi bộ nhanh 10 phút'], ['Niềm vui ngay lúc làm', 'Nghe nhạc yêu thích'], ['Lý do sâu', 'Khỏe để đi đường dài']])
      await expect(form.getByLabel(label)).toHaveValue(value);
    await expect(form.locator('input[name="days"]:checked')).toHaveCount(5);
    await page.screenshot({ path: 'work/screenshots/p1-dot-3/habit-card-five-fields-390.png' });
    await form.getByLabel('Bỏ (không làm một việc)').check();
    await form.getByRole('button', { name: 'Lưu thói quen' }).click();
    await expect(card.locator('.habit-kind')).toHaveText('Bỏ');
    // Moving into a slot on a Saturday shows the Monday–Friday habit as resting today.
    await card.getByRole('button', { name: 'Đưa vào khe' }).click();
    await expect(page.locator('.zone-slot .habit-card:not(.habit-empty) .habit-meta')).toHaveText('Thứ 2 đến thứ 6 · Trong ngày · Ngày thứ 1 trong khe · Hôm nay nghỉ');
  });

  test('Ca nghiệm thu: khe đã đủ thì nút đưa từ Hàng chờ vào khe bị khóa, kèm dòng giải thích', async ({ page }) => {
    await demoWith(page, [habit('s1', 'Dậy 5:30', 'slot', 0), habit('s2', 'Vận động', 'slot', 1), habit('q1', 'Bỏ điện thoại khỏi phòng ngủ', 'queue', 0), habit('q2', 'Học tiếng Anh', 'queue', 1)]);
    for (const [width, height] of [[390, 844], [1440, 900]]) {
      await page.setViewportSize({ width, height });
      await page.goto('./?view=habits');
      if (width === 390) {
        await expect(page.locator('#slot-full-note')).toHaveCount(0);
        await page.locator('[data-habit-id="q1"]').getByRole('button', { name: 'Đưa vào khe' }).click();
      }
      await expect(page.locator('.zone-slot .count-badge')).toHaveText('3/3');
      const locked = page.locator('[data-habit-id="q2"]').getByRole('button', { name: 'Đưa vào khe' });
      await expect(locked).toBeDisabled();
      await expect(locked).toHaveAttribute('aria-describedby', 'slot-full-note');
      await expect(page.locator('#slot-full-note')).toContainText('Khe đang xây đã đủ 3 thói quen');
      await page.screenshot({ path: `work/screenshots/p1-dot-3/slot-full-${width}x${height}.png`, fullPage: true });
    }
  });

  test('Ca nghiệm thu: số khe mặc định là 3, chỉnh được thành 2 trong Cài đặt', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await demoWith(page, [habit('s1', 'Dậy 5:30', 'slot', 0), habit('s2', 'Vận động', 'slot', 1), habit('s3', 'Đọc sách', 'slot', 2)]);
    await page.goto('./?view=settings');
    const group = page.getByRole('group', { name: 'Số khe tối đa' });
    await expect(group.getByRole('button', { name: '3 khe' })).toHaveAttribute('aria-pressed', 'true');
    await group.getByRole('button', { name: '2 khe' }).click();
    await expect(page.locator('#toast')).toContainText('Đang có 3 thói quen trong khe');
    await expect(group.getByRole('button', { name: '3 khe' })).toHaveAttribute('aria-pressed', 'true');
    await page.goto('./?view=habits');
    await page.locator('[data-habit-id="s3"]').getByRole('button', { name: 'Về hàng chờ' }).click();
    await page.goto('./?view=settings');
    await group.getByRole('button', { name: '2 khe' }).click();
    await expect(group.getByRole('button', { name: '2 khe' })).toHaveAttribute('aria-pressed', 'true');
    await page.screenshot({ path: 'work/screenshots/p1-dot-3/settings-slots-390.png', fullPage: true });
    await page.goto('./?view=habits');
    await expect(page.locator('.zone-slot .count-badge')).toHaveText('2/2');
    await expect(page.locator('[data-habit-id="s3"]').getByRole('button', { name: 'Đưa vào khe' })).toBeDisabled();
  });

  test('Sắp thứ tự Hàng chờ, chuyển sang Nền đã có và xóa thói quen; tệp xuất có thói quen', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await demoWith(page, [habit('q1', 'Một', 'queue', 0), habit('q2', 'Hai', 'queue', 1), habit('q3', 'Ba', 'queue', 2), habit('s1', 'Khe', 'slot', 0)]);
    await page.goto('./?view=habits');
    await page.getByRole('button', { name: 'Đưa Ba lên trước' }).click();
    await expect(page.locator('.zone-queue .habit-card h3')).toHaveText(['Một', 'Ba', 'Hai']);
    await page.getByRole('button', { name: 'Đưa Một xuống sau' }).click();
    await page.reload();
    await expect(page.locator('.zone-queue .habit-card h3')).toHaveText(['Ba', 'Một', 'Hai']);
    await page.locator('[data-habit-id="s1"]').getByRole('button', { name: 'Sang Nền đã có' }).click();
    await expect(page.locator('.zone-foundation .habit-card h3')).toHaveText(['Khe']);
    page.once('dialog', dialog => dialog.accept());
    await page.locator('[data-habit-id="q2"]').getByRole('button', { name: 'Mở thẻ' }).click();
    await page.getByRole('button', { name: 'Xóa thói quen' }).click();
    await expect(page.locator('.zone-queue .habit-card h3')).toHaveText(['Ba', 'Một']);
    await page.goto('./?view=settings');
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Xuất dữ liệu cá nhân' }).click();
    const file = JSON.parse(await (await (await download).createReadStream()).toArray().then(chunks => Buffer.concat(chunks).toString('utf8')));
    expect(file.habits.map(h => h.name).sort()).toEqual(['Ba', 'Khe', 'Một']);
    expect(file.lifestyle.max_slots).toBe(3);
  });
});

test('Mất mạng khi sửa thẻ: thay đổi được giữ, gửi lại cùng mã thao tác khi có mạng và chỉ áp dụng một lần', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const user = { id: owner, aud: 'authenticated', role: 'authenticated', email: 'habits@example.test', email_confirmed_at: '2026-12-01T00:00:00Z', user_metadata: {}, app_metadata: {} };
  const clock = new Date(day + 'T03:00:00Z');
  const expiration = Math.floor(+clock / 1000) + 3 * 86400;
  const token = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub: owner, exp: expiration })).toString('base64url'), 'fixture'].join('.');
  await page.clock.setFixedTime(clock);
  await page.addInitScript(([session, date]) => {
    localStorage.setItem('super-day-auth', JSON.stringify(session));
    localStorage.setItem('super-day:opening:v1:account:' + session.user.id + ':' + date, '1');
  }, [{ access_token: token, refresh_token: 'fixture', expires_at: expiration, expires_in: 3600, token_type: 'bearer', user }, day]);
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG={supabaseUrl:"https://habits-test.supabase.co",supabaseAnonKey:"fixture"};' }));
  const server = { habits: [{ ...habit('h1', 'Vận động', 'slot', 0), user_id: owner, created_at: '2026-12-01T00:00:00Z' }], receipts: new Map(), applied: 0, offline: false, calls: [], restProfiles: new Set() };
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
  await expect(page.locator('[data-habit-id="h1"] h3')).toHaveText('Vận động');
  // Super Day đọc và ghi trong ngăn riêng super_day, không còn đi vào public.
  expect([...server.restProfiles]).toEqual(['super_day']);
  server.offline = true;
  await page.locator('[data-habit-id="h1"]').getByRole('button', { name: 'Mở thẻ' }).click();
  await page.locator('#habit-form').getByLabel('Tín hiệu').fill('Sau khi đánh răng buổi tối');
  await page.locator('#habit-form').getByRole('button', { name: 'Lưu thói quen' }).click();
  await expect(page.getByText('Thay đổi đang được giữ trên thiết bị.')).toBeVisible();
  // The edit survives a reload while the network is still down.
  await page.reload();
  await expect(page.locator('[data-habit-id="h1"] .habit-details')).toContainText('Sau khi đánh răng buổi tối');
  server.offline = false;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.locator('[data-sync-status]').first()).toHaveText('Đã đồng bộ');
  await page.reload();
  await expect(page.locator('[data-habit-id="h1"] .habit-details')).toContainText('Sau khi đánh răng buổi tối');
  expect(server.applied).toBe(1);
  expect(new Set(server.calls).size).toBe(1);
  expect(server.calls.length).toBeGreaterThanOrEqual(2);
});
