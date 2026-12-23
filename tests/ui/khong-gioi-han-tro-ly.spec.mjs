import { test, expect } from './existing-app.mjs';

// Anh chốt 23/12/2026: bỏ giới hạn thói quen rèn luyện; mỗi thói quen có màn tiến trình; Trợ lý AI đề xuất, anh bấm Áp dụng.
const today = '2026-12-23';
const owner = '00000000-0000-4000-8000-000000000071';
const shots = 'work/screenshots/khong-gioi-han-tro-ly';
const shiftDay = (date, n) => { const d = new Date(date + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const habit = (id, name, zone, position, extra = {}) => ({ id, name, kind: 'build', zone, position, cue: '', full_version: '', tiny_version: '', reward: '', why: '', days: [1, 2, 3, 4, 5, 6, 7], slot_started_on: zone === 'queue' ? null : shiftDay(today, -30), part_of_day: 'day', day_order: 0, difficulty: 3, target_days: 100, level_2: '', graduated_on: null, ...extra });
const log = (habit_id, offset, score, extra = {}) => ({ habit_id, date: shiftDay(today, -offset), score, reason_tags: score < 5 ? ['Mệt'] : [], note: '', ...extra });
const habits = [
  habit('k1', 'Vận động 30 phút', 'slot', 0, { cue: 'Sau khi uống cà phê', tiny_version: 'Đi bộ 10 phút' }),
  habit('k2', 'Viết nhật ký', 'slot', 1, { difficulty: 3, part_of_day: 'evening' }),
  habit('k3', 'Học tiếng Anh', 'slot', 2, { difficulty: 3, part_of_day: 'morning' }),
  habit('k4', 'Đọc sách', 'slot', 3, { difficulty: 2, target_days: 66 }),
  habit('k5', 'Thiền', 'rhythm', 0, { difficulty: 1, target_days: 30 }),
  habit('q1', 'Chạy bộ', 'queue', 0), habit('q2', 'Nấu ăn', 'queue', 1), habit('q3', 'Vẽ', 'queue', 2),
];
const logs = [];
for (let i = 0; i < 30; i++) {
  logs.push(log('k1', i, i < 7 ? 3 : 7 + (i % 3)), log('k2', i, i < 7 ? 4 : 7), log('k3', i, 6 + (i % 4)), log('k4', i, i % 5 === 0 ? null : 8));
  if (i % 2) logs.push(log('k5', i, 9));
}
const clean = logs.filter(l => l.score !== null);
const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
// Màn cuộn trong khung main trên điện thoại nên chụp cả trang bằng cách kéo cao khung nhìn, sau khi hiệu ứng chuyển màn đã xong.
async function shoot(page, file, tall = true) {
  const size = page.viewportSize();
  await page.waitForTimeout(1200);
  if (tall && size.width < 1024) await page.setViewportSize({ width: size.width, height: 2600 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${shots}/${file}.png` });
  if (tall && size.width < 1024) await page.setViewportSize(size);
}
const sizes = [['390', { width: 390, height: 844 }], ['320', { width: 320, height: 640 }], ['1440', { width: 1440, height: 900 }]];

test.describe('bản trải nghiệm: không còn giới hạn và màn tiến trình', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG = {};' }));
    await page.clock.setFixedTime(new Date(today + 'T03:00:00Z'));
    await page.addInitScript(date => localStorage.setItem('super-day:opening:v1:demo:' + date, '1'), today);
    await page.addInitScript(([hs, ls]) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('super-day:demo:v1', JSON.stringify({ profile: { timezone: 'Asia/Ho_Chi_Minh', display_name: 'Bạn' }, reminders: [], days: [], tasks: [], habits: hs, habitLogs: ls, lifestyle: { max_slots: 3, max_hard: 2 } }));
    }, [habits, clean]);
  });

  for (const [name, size] of sizes) {
    test(`Năm việc khó cùng rèn, chạm tên mở màn tiến trình (${name})`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto('./');
      const training = page.locator('#habit-panel-training');
      await expect(training.locator('[data-habit-id]')).toHaveCount(5);
      await expect(page.locator('.rhythm-note')).toHaveCount(0);
      await page.getByRole('button', { name: 'Xem tiến trình Vận động 30 phút' }).first().click();
      await expect(page).toHaveURL(/view=habit&id=k1/);
      await expect(page.getByRole('heading', { level: 1, name: 'Vận động 30 phút' })).toBeVisible();
      await expect(page.locator('.detail-tiles .detail-tile')).toHaveCount(3);
      await expect(page.locator('.heat-col')).toHaveCount(8);
      await expect(page.locator('.heat-col').first().locator('.heat-cell')).toHaveCount(7);
      await expect(page.locator('.wk-bars li')).toHaveCount(8);
      await expect(page.locator('.wd-row li')).toHaveCount(7);
      await expect(page.locator('.detail-state')).toContainText(/Đang đi xuống|Đều|Rất tốt/);
      await expect(page.locator('.reason-list')).toContainText('Mệt');
      expect(await noOverflow(page)).toBe(true);
      await shoot(page, `tien-trinh-${name}`);
      // Nút Sửa thẻ vẫn mở thẻ thói quen.
      await page.getByRole('button', { name: /^Sửa thẻ/ }).first().click();
      await expect(page.getByRole('dialog').getByLabel('Tên thói quen')).toHaveValue('Vận động 30 phút');
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Hôm nay' }).first().click();
      await expect(page).toHaveURL(/view=today/);
    });
  }

  test('Chuyển bốn việc khó từ Chờ sang rèn luyện không còn bị chặn', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('./?view=habits');
    for (const name of ['Chạy bộ', 'Nấu ăn', 'Vẽ']) await page.locator('[data-habit-id]', { hasText: name }).locator('.habit-box').click();
    await page.getByRole('button', { name: 'Chuyển sang rèn luyện' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('.zone-training [data-habit-id]')).toHaveCount(8);
    await expect(page.locator('.zone-queue [data-habit-id]')).toHaveCount(0);
    await expect(page.getByText('Đã đủ')).toHaveCount(0);
    await shoot(page, 'danh-sach-390');
  });

  test('Cài đặt không còn mục giới hạn thói quen', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('./?view=settings');
    await expect(page.getByRole('heading', { name: 'Cài đặt' })).toBeVisible();
    await expect(page.locator('[data-max-slots], [data-max-hard]')).toHaveCount(0);
    await expect(page.getByText('Việc khó tối đa')).toHaveCount(0);
  });

  test('Trợ lý ở bản trải nghiệm chỉ mời đăng nhập, không gọi máy chủ', async ({ page }) => {
    const calls = [];
    page.on('request', r => { if (r.url().includes('/api/coach')) calls.push(r.url()); });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('./?view=coach');
    await expect(page.getByRole('heading', { name: 'Trợ lý' })).toBeVisible();
    await expect(page.locator('.coach-signals')).toBeVisible();
    await page.getByRole('button', { name: /Phân tích lối sống/ }).click();
    await expect(page.locator('#toast')).toContainText('Đăng nhập để dùng Trợ lý');
    expect(calls).toEqual([]);
  });
});

async function signedIn(page) {
  const user = { id: owner, aud: 'authenticated', role: 'authenticated', email: 'owner@example.test', user_metadata: {}, app_metadata: {} };
  const expiry = Math.floor(Date.now() / 1000) + 3600;
  const token = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub: owner, exp: expiry })).toString('base64url'), 'fixture'].join('.');
  await page.addInitScript(([session, date]) => {
    localStorage.setItem('super-day-auth', JSON.stringify(session));
    localStorage.setItem(`super-day:opening:v1:account:${session.user.id}:${date}`, '1');
  }, [{ access_token: token, refresh_token: 'fixture', expires_at: expiry, expires_in: 3600, token_type: 'bearer', user }, today]);
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG={supabaseUrl:"https://coach-test.supabase.co",supabaseAnonKey:"fixture-anon"};' }));
  const state = { mutations: [], saved: [], applied: [], coachCalls: [] };
  await page.route('https://coach-test.supabase.co/**', route => {
    const request = route.request(), path = new URL(request.url()).pathname;
    if (path === '/auth/v1/user') return route.fulfill({ json: user });
    const table = path.replace('/rest/v1/', '');
    if (path === '/rest/v1/profiles') return route.fulfill({ json: [{ timezone: 'Asia/Ho_Chi_Minh', display_name: 'Bạn' }] });
    if (table === 'habits') return route.fulfill({ json: habits.map(h => ({ ...h, user_id: owner })) });
    if (table === 'habit_logs') return route.fulfill({ json: clean.map(l => ({ ...l, user_id: owner, status: null, level: null })) });
    if (table === 'lifestyle_settings') return route.fulfill({ json: [{ max_slots: 3, max_hard: 2 }] });
    if (table === 'coach_reports') return route.fulfill({ json: state.saved });
    if (table === 'reminder_settings') return route.fulfill({ json: [['morning', '06:15:00', true], ['noon', '14:00:00', true], ['evening', '21:00:00', true], ['coach_week', '20:00:00', false]].map(([kind, time, enabled]) => ({ user_id: owner, kind, time, enabled })) });
    if (path === '/rest/v1/rpc/load_calendar_events') return route.fulfill({ json: { revision: null, items: [] } });
    if (path === '/rest/v1/rpc/save_coach_report') {
      const body = request.postDataJSON();
      const row = { id: '00000000-0000-4000-8000-0000000000a1', scope: body.p_scope, mode: body.p_mode, question: body.p_question, generated_on: today, model: body.p_model, report: body.p_report, applied: [], created_at: today + 'T03:00:00Z' };
      state.saved.unshift(row);
      return route.fulfill({ json: row });
    }
    if (path === '/rest/v1/rpc/mark_coach_applied') { state.applied.push(request.postDataJSON()); return route.fulfill({ json: [0] }); }
    if (path === '/rest/v1/rpc/mutate') { state.mutations.push(request.postDataJSON()); return route.fulfill({ json: {} }); }
    return route.fulfill({ json: [] });
  });
  await page.route('https://super-day-voice.quangminh-dlus.workers.dev/api/coach', route => {
    const request = route.request();
    state.coachCalls.push({ auth: request.headers().authorization, body: request.postDataJSON() });
    return route.fulfill({ json: { model: 'gpt-6.1-terra', report: {
      summary: 'Bốn việc đang đều, riêng Vận động 30 phút tụt xuống 3 điểm tuần này.',
      strengths: ['Đọc sách giữ 8 điểm đều cả tháng.'],
      problems: [{ severity: 'high', title: 'Vận động tụt điểm', evidence: 'Điểm 7 ngày là 3, so với 8,0 của 30 ngày.', habit_id: 'k1' }],
      actions: [
        { type: 'set_tiny_version', habit_id: 'k1', title: 'Hạ bản nhỏ nhất', text: 'Đi bộ 5 phút quanh nhà', why: 'Ngày mệt vẫn giữ được nhịp.' },
        { type: 'set_difficulty', habit_id: 'k2', number: 2, title: 'Hạ Viết nhật ký xuống Vừa', why: 'Điểm 7 đều, không cần mốc 100 ngày.' },
      ],
      question: 'Buổi chiều của anh có khoảng trống nào không?',
    } } });
  });
  return { state, token };
}

for (const [name, size] of sizes) {
  test(`Trợ lý: đồng ý dữ liệu, phân tích, áp dụng và hoàn tác một đề xuất (${name})`, async ({ page }) => {
    await page.clock.setFixedTime(new Date(today + 'T03:00:00Z'));
    const { state, token } = await signedIn(page);
    await page.setViewportSize(size);
    await page.goto('./?view=coach');
    await expect(page.locator('[data-sync-status]')).toHaveText('Đã đồng bộ');
    await page.getByRole('button', { name: /Phân tích lối sống/ }).click();
    const consent = page.getByRole('dialog');
    await expect(consent).toContainText('OpenAI');
    await expect(consent).not.toContainText('owner@example.test');
    await shoot(page, `dong-y-${name}`, false);
    await consent.getByRole('button', { name: 'Đồng ý và tiếp tục' }).click();
    await expect(page.locator('.coach-report')).toBeVisible();
    expect(state.coachCalls).toHaveLength(1);
    expect(state.coachCalls[0].auth).toBe('Bearer ' + token);
    const sent = JSON.stringify(state.coachCalls[0].body);
    expect(sent).not.toContain('owner@example.test');
    expect(state.coachCalls[0].body.facts.habits.length).toBe(5);
    await expect(page.locator('.coach-problem')).toContainText('Vận động tụt điểm');
    await expect(page.locator('.coach-action')).toHaveCount(2);
    expect(await noOverflow(page)).toBe(true);
    await shoot(page, `tro-ly-${name}`);
    // Áp dụng đi qua cùng đường lưu với thẻ thói quen.
    await page.locator('.coach-action').first().getByRole('button', { name: 'Áp dụng' }).click();
    await expect.poll(() => state.mutations.length).toBe(1);
    expect(state.mutations[0].p_kind).toBe('habit');
    expect(state.mutations[0].p_payload.id).toBe('k1');
    expect(state.mutations[0].p_payload.patch).toEqual({ tiny_version: 'Đi bộ 5 phút quanh nhà' });
    expect(state.mutations[0].p_payload.expected).toEqual({ tiny_version: 'Đi bộ 10 phút' });
    await expect(page.locator('.coach-action').first()).toContainText('Đã áp dụng');
    expect(state.applied[0]).toEqual({ p_id: '00000000-0000-4000-8000-0000000000a1', p_index: 0 });
    // Hoàn tác trả về giá trị cũ.
    await page.locator('#toast').getByRole('button', { name: 'Hoàn tác' }).click();
    await expect.poll(() => state.mutations.length).toBe(2);
    expect(state.mutations[1].p_payload.patch).toEqual({ tiny_version: 'Đi bộ 10 phút' });
    // Báo cáo theo từng thói quen nằm cuối màn tiến trình.
    await page.goto('./?view=habit&id=k1');
    await expect(page.getByRole('heading', { level: 1, name: 'Vận động 30 phút' })).toBeVisible();
    await page.getByRole('button', { name: /Hỏi Trợ lý về/ }).click();
    await expect(page.locator('.coach-block')).toBeVisible();
    expect(state.coachCalls).toHaveLength(2);
    expect(state.coachCalls[1].body.facts.scope).toBe('one');
    expect(await noOverflow(page)).toBe(true);
    await shoot(page, `tien-trinh-tro-ly-${name}`);
  });
}

test('Trợ lý báo lỗi dễ hiểu khi máy chủ từ chối, và không lưu báo cáo', async ({ page }) => {
  await page.clock.setFixedTime(new Date(today + 'T03:00:00Z'));
  const { state } = await signedIn(page);
  await page.route('https://super-day-voice.quangminh-dlus.workers.dev/api/coach', route => route.fulfill({ status: 429, json: { error: 'Anh đã dùng hết lượt phân tích trong giờ này. Thử lại sau.' } }));
  await page.addInitScript(() => localStorage.setItem('super-day:coach-consent:v1', '1'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./?view=coach');
  await page.getByRole('button', { name: /Phân tích lối sống/ }).click();
  await expect(page.locator('.coach-error')).toContainText('hết lượt');
  expect(state.saved).toHaveLength(0);
});

// Nhắc báo cáo tuần (anh chốt 23/12/2026): tối Chủ nhật 20:00, mặc định tắt, chạm nhắc thì mở Trợ lý và phân tích một lần.
test('Nhắc báo cáo tuần: mặc định tắt, bật qua công tắc ở màn Trợ lý', async ({ page }) => {
  await page.clock.setFixedTime(new Date(today + 'T03:00:00Z'));
  const { state } = await signedIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./?view=coach');
  await expect(page.locator('[data-sync-status]')).toHaveText('Đã đồng bộ');
  const toggle = page.getByRole('switch', { name: 'Bật tắt nhắc báo cáo tuần' });
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await expect(page.locator('.coach-week')).toContainText('Chủ nhật 20:00');
  expect(await noOverflow(page)).toBe(true);
  await toggle.click();
  await expect.poll(() => state.mutations.length).toBe(1);
  expect(state.mutations[0].p_kind).toBe('reminder');
  expect(state.mutations[0].p_payload).toMatchObject({ kind: 'coach_week', patch: { enabled: true } });
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await shoot(page, 'nhac-tuan-390');
  // Cài đặt vẫn chỉ có ba nhắc hằng ngày.
  await page.goto('./?view=settings');
  await expect(page.locator('[data-reminder-time]')).toHaveCount(3);
});

test('Mở từ nhắc Chủ nhật: đã đồng ý thì phân tích đúng một lần, bỏ tham số khỏi địa chỉ, tải lại không gọi thêm', async ({ page }) => {
  await page.clock.setFixedTime(new Date(today + 'T03:00:00Z'));
  const { state } = await signedIn(page);
  await page.addInitScript(() => localStorage.setItem('super-day:coach-consent:v1', '1'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./?view=coach&auto=week');
  await expect(page.locator('.coach-report')).toBeVisible();
  expect(state.coachCalls).toHaveLength(1);
  expect(page.url()).not.toContain('auto=');
  await page.reload();
  await expect(page.locator('.coach-report')).toBeVisible();
  expect(state.coachCalls).toHaveLength(1);
  // Mở lại bằng nhắc khi hôm nay đã có báo cáo thì không tốn thêm lượt.
  await page.goto('./?view=coach&auto=week');
  await expect(page.locator('.coach-report')).toBeVisible();
  expect(state.coachCalls).toHaveLength(1);
});

test('Mở từ nhắc Chủ nhật khi chưa đồng ý dữ liệu: hỏi đồng ý trước, chưa gọi máy chủ', async ({ page }) => {
  await page.clock.setFixedTime(new Date(today + 'T03:00:00Z'));
  const { state } = await signedIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./?view=coach&auto=week');
  await expect(page.getByRole('dialog')).toContainText('OpenAI');
  expect(state.coachCalls).toHaveLength(0);
});
