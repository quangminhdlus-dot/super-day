import { expect, test } from './existing-app.mjs';

const FIXED_DATE = '2026-11-28';
const time = new Date(FIXED_DATE + 'T01:58:00Z');
test.use({ viewport: { width: 440, height: 956 }, isMobile: true, hasTouch: true });

test.beforeEach(async ({ page }) => {
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG = {};' }));
  await page.clock.install({ time });
});
const nav = (page, id) => page.locator('.sidebar [data-nav="' + id + '"]');
const modal = page => page.locator('#dialog');
const save = page => modal(page).getByRole('button', { name: 'Lưu', exact: true }).click();

test('Journey is primary, Calendar is secondary, and settings returns to the current view', async ({ page }) => {
  await page.goto('./?view=today');
  await expect(page.getByRole('navigation').getByRole('button')).toHaveText(['Hôm nay', 'Hành trình', 'Giai đoạn', 'Ý tưởng']);
  await nav(page, 'journey').tap();
  await expect(page.locator('.journey-overview')).toBeVisible();
  await expect(page.locator('.workspace-calendar')).toHaveCount(0);
  await page.getByRole('group', { name: 'Chế độ Hành trình' }).getByText('Lịch', { exact: true }).tap();
  await expect(page).toHaveURL(/view=journey&panel=calendar/);
  await expect(nav(page, 'journey')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.lunar-grid')).toBeVisible();
  await expect(page.locator('.agenda')).toContainText('Âm lịch 20/10/2026');
  await page.getByRole('button', { name: 'Mở cài đặt' }).tap();
  await expect(page.locator('.settings-heading')).toHaveText('Cài đặt');
  await page.getByRole('button', { name: 'Đóng cài đặt' }).tap();
  await expect(page.locator('.workspace-calendar')).toBeVisible();
  await page.reload();
  await expect(page.locator('.lunar-grid')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Kiểu lịch' })).toHaveCount(0);
  await expect(page.locator('.lunar-cell')).toHaveCount(30);
  await expect(page.getByRole('button', { name: /28 tháng 11.*có công việc/ })).toBeVisible();
  await expect(page.locator('.agenda')).not.toContainText(/Từ hôm nay/i);
  await page.getByRole('button', { name: 'Khoảng lịch sau' }).tap();
  await expect(page.locator('.lunar-cell')).toHaveCount(31);
  await page.getByRole('button', { name: 'Khoảng lịch trước' }).tap();
  await expect(page.locator('.lunar-cell')).toHaveCount(30);
});

test('A calendar event opens at its time, snoozes and stays acknowledged after reload', async ({ page }) => {
  await page.goto('./?view=journey&panel=calendar');
  await expect(page.locator('.agenda')).toContainText('Chưa có sự kiện');
  await page.getByRole('button', { name: 'Thêm lịch trình' }).tap();
  await modal(page).getByLabel('Tên', { exact: true }).fill('Họp dự án');
  await modal(page).getByLabel('Giờ Việt Nam').fill('09:00');
  await modal(page).getByLabel('Nhắc trong ứng dụng').check();
  await save(page);
  await expect(page.locator('.agenda')).toContainText('Họp dự án');
  await page.reload();
  await expect(page.locator('.agenda')).toContainText('09:00');
  await page.clock.fastForward(127_000);
  await expect(modal(page).getByRole('heading', { name: 'Đã đến giờ!' })).toBeVisible();
  await modal(page).getByRole('button', { name: '5 phút', exact: true }).click();
  await expect(modal(page)).not.toBeVisible();
  await page.clock.fastForward(307_000);
  await expect(modal(page)).toContainText('Họp dự án');
  await modal(page).getByRole('button', { name: 'Đã xem' }).click();
  await page.reload();
  await page.clock.fastForward(60_000);
  await expect(modal(page)).not.toBeVisible();
  await expect(page.locator('.event-bell')).toHaveAttribute('title', 'Đã xác nhận');
});

test('Journey keeps period navigation and independently deletes or carries an unfinished task', async ({ page }) => {
  await page.addInitScript(() => {
    const date = '2026-11-28', tasks = [
      { id: 'source', date: '2026-11-25', slot: 1, title: 'Việc có lịch sử', completed: false, carry_count: 0 },
      { id: 'to-delete', date: '2026-11-26', slot: 1, title: 'Việc có lịch sử', completed: false, previous_task_id: 'source', carry_count: 1 },
      { id: 'to-carry', date: '2026-11-27', slot: 1, title: 'Việc chuyển riêng', completed: false, carry_count: 0 },
      { id: 'done', date, slot: 1, title: 'Việc đã xong', completed: true, carry_count: 0 },
    ];
    if (!localStorage.getItem('super-day:demo:v1')) localStorage.setItem('super-day:demo:v1', JSON.stringify({
      profile: { timezone: 'Asia/Ho_Chi_Minh' }, days: [], reminders: [], tasks,
    }));
  });
  await page.goto('./?view=journey');
  await expect(page.getByText('Hiện tại', { exact: true })).toHaveCount(0);
  await expect(page.locator('.calendar-day')).toHaveCount(7);
  await page.getByRole('button', { name: 'Theo tháng' }).tap();
  await expect(page.locator('.calendar-day')).toHaveCount(30);
  await page.getByRole('button', { name: 'Khoảng trước' }).tap();
  await expect(page.locator('.calendar-day')).toHaveCount(31);
  await page.getByRole('button', { name: 'Khoảng sau' }).tap();
  await expect(page.locator('.calendar-day.planned .calendar-progress').first()).toHaveCSS('color', 'rgb(52, 58, 64)');
  await expect(page.locator('.calendar-day.complete .calendar-progress').first()).toHaveCSS('background-color', 'rgb(23, 59, 112)');

  await page.getByRole('button', { name: 'Những việc còn đang dang dở' }).tap();
  const remove = modal(page).getByRole('button', { name: 'Xóa Việc có lịch sử' });
  page.once('dialog', confirm => confirm.dismiss());
  await remove.tap();
  await expect(remove).toBeVisible();
  page.once('dialog', confirm => confirm.accept());
  await remove.tap();
  await expect(remove).toHaveCount(0);
  await modal(page).getByRole('button', { name: 'Chuyển sang hôm nay', exact: true }).tap();
  await expect(page.locator('[data-task="2"]')).toHaveValue('Việc chuyển riêng');
  const tasks = await page.evaluate(() => JSON.parse(localStorage.getItem('super-day:demo:v1')).tasks);
  expect(tasks.find(task => task.id === 'source')).toMatchObject({ title: 'Việc có lịch sử', completed: false, carry_canceled: true });
  expect(tasks.map(task => task.id)).not.toContain('to-delete');
  expect(tasks.map(task => task.id)).toContain('done');
});

test('A phase keeps checked goals and recalculates progress after editing', async ({ page }) => {
  await page.goto('./?view=phases');
  await expect(page.getByRole('heading', { name: 'Chưa có giai đoạn' })).toBeVisible();
  await page.getByRole('button', { name: 'Thêm giai đoạn' }).tap();
  await modal(page).getByLabel('Tên', { exact: true }).fill('Chuẩn bị ra mắt');
  await modal(page).getByLabel('Mục tiêu (mỗi dòng một việc)').fill('Viết đề cương\nĐọc lại');
  await save(page);
  const progress = page.getByRole('progressbar', { name: 'Tiến độ Chuẩn bị ra mắt' });
  await expect(progress).toHaveAttribute('aria-valuenow', '0');
  await page.getByRole('button', { name: 'Viết đề cương' }).tap();
  await expect(progress).toHaveAttribute('aria-valuenow', '50');
  await page.getByRole('button', { name: 'Chỉnh sửa' }).tap();
  await modal(page).getByLabel('Mục tiêu (mỗi dòng một việc)').fill('Viết đề cương\nĐọc lại\nChốt thời gian');
  await save(page);
  await page.reload();
  await expect(progress).toHaveAttribute('aria-valuenow', '33');
  await expect(page.getByRole('button', { name: 'Viết đề cương' })).toHaveAttribute('aria-pressed', 'true');
});

test('Ideas can be added, searched and removed from a single list', async ({ page }) => {
  await page.goto('./?view=ideas');
  await expect(page.getByRole('heading', { name: 'Chưa có ý tưởng' })).toBeVisible();
  await page.getByRole('button', { name: 'Thêm ý tưởng' }).tap();
  await modal(page).getByLabel('Tiêu đề').fill('Thử điều mới');
  await expect(modal(page).getByLabel('Chủ đề')).toHaveCount(0);
  await modal(page).getByRole('button', { name: 'Lưu ý tưởng' }).tap();
  await expect(modal(page).getByRole('alert')).toContainText('Vui lòng nhập nội dung');
  await modal(page).getByLabel('Nội dung').fill('Làm bản nháp trong tuần.');
  await modal(page).getByRole('button', { name: 'Lưu ý tưởng' }).tap();
  const card = page.locator('.idea-card');
  await expect(card).toContainText('Thử điều mới');
  await page.reload();
  await expect(card).toHaveCount(1);
  await page.getByRole('searchbox', { name: 'Tìm ý tưởng' }).fill('không trùng');
  await expect(page.getByRole('heading', { name: 'Không tìm thấy ý tưởng' })).toBeVisible();
  await page.getByRole('searchbox', { name: 'Tìm ý tưởng' }).fill('bản nháp');
  await card.locator('.idea-link').tap();
  await modal(page).getByRole('button', { name: 'Xóa', exact: true }).tap();
  await expect(modal(page).getByRole('heading', { name: 'Xóa mục này?' })).toBeVisible();
  await modal(page).getByRole('button', { name: 'Xóa', exact: true }).tap();
  await expect(page.getByRole('heading', { name: 'Chưa có ý tưởng' })).toBeVisible();
});

test('Editing a legacy idea preserves its content and metadata', async ({ page }) => {
  const legacy = { id: 'legacy', title: 'Ý tưởng cũ', note: 'Nội dung cũ.', category: 'Sản phẩm', favorite: true, date: '2026-11-01' };
  await page.addInitScript(idea => localStorage.setItem('super-day:workspace:v1:demo', JSON.stringify({ ideas: [idea] })), legacy);
  await page.goto('./?view=ideas');
  const card = page.locator('.idea-card');
  await expect(card).toContainText(legacy.note);
  await expect(card).not.toContainText(legacy.category);
  await card.getByRole('button').tap();
  await modal(page).getByLabel('Tiêu đề').fill('Ý tưởng đã sửa');
  await modal(page).getByRole('button', { name: 'Lưu ý tưởng' }).tap();
  const ideas = await page.evaluate(() => JSON.parse(localStorage.getItem('super-day:workspace:v1:demo')).ideas);
  expect(ideas).toEqual([{ ...legacy, title: 'Ý tưởng đã sửa' }]);
});

test('Voice retains multiple phrases and only saves one editable idea after stopping', async ({ page }) => {
  await page.addInitScript(() => {
    window.SpeechRecognition = class {
      start() { window.recognition = this; queueMicrotask(() => this.onstart()); }
      stop() { this.stopCount = (this.stopCount || 0) + 1; }
      abort() {}
    };
  });
  await page.goto('./?view=ideas');
  await page.getByRole('button', { name: 'Nhập ý tưởng bằng giọng nói' }).tap();
  const form = modal(page).locator('form');
  const content = form.getByLabel('Nội dung');
  const title = form.getByLabel('Tiêu đề');
  const saveIdea = form.getByRole('button', { name: 'Lưu ý tưởng' });
  await expect(form.getByRole('status')).toHaveText('Đang nghe…');
  await expect(saveIdea).toBeDisabled();
  const first = 'Tôi muốn xây dựng một chương trình giúp những người đang kinh doanh nhỏ có thể phát triển thương hiệu cá nhân, xây dựng uy tín.';
  const second = 'Chương trình cũng giúp mở rộng cộng đồng khách hàng qua Internet.';
  await page.evaluate(([first, second]) => {
    const r = window.recognition;
    if (r.lang !== 'vi-VN' || !r.continuous || !r.interimResults) throw Error('Wrong dictation configuration');
    const emit = entries => r.onresult({ results: entries.map(([transcript, isFinal]) => ({ 0: { transcript }, isFinal })) });
    emit([[first, true], ['Chương trình cũng', false]]);
    window.finishWords = () => emit([[first, true], [second, true]]);
  }, [first, second]);
  await expect(content).toHaveValue(first + ' Chương trình cũng');
  await form.getByRole('button', { name: 'Dừng', exact: true }).tap();
  await expect(form.getByRole('status')).toContainText('Đang xử lý');
  await page.evaluate(() => {
    document.querySelector('[data-idea-mic=stop]').click();
    if (window.recognition.stopCount !== 1) throw Error('Duplicate stop');
    window.finishWords();
    window.recognition.onend();
    window.recognition.onend();
  });
  await expect(form.getByRole('status')).toContainText('Hoàn thành');
  await expect(content).toHaveValue(first + ' ' + second);
  await expect(title).toHaveValue('Phát triển thương hiệu cá nhân cho người kinh doanh nhỏ');
  await title.fill('Thương hiệu cá nhân cho người kinh doanh');
  await expect(page.locator('.idea-card')).toHaveCount(0);
  await saveIdea.tap();
  await page.reload();
  await expect(page.locator('.idea-card')).toHaveCount(1);
  await expect(page.locator('.idea-card')).toContainText('Thương hiệu cá nhân cho người kinh doanh');
});

test('Voice errors and cancellation preserve recognized text for manual entry', async ({ page }) => {
  await page.addInitScript(() => {
    window.SpeechRecognition = class {
      start() { window.recognition = this; queueMicrotask(() => this.onstart()); }
      abort() { this.onend(); }
    };
  });
  await page.goto('./?view=ideas');
  await page.getByRole('button', { name: 'Nhập ý tưởng bằng giọng nói' }).tap();
  const form = modal(page).locator('form');
  await expect(form.getByRole('status')).toHaveText('Đang nghe…');
  await page.evaluate(() => window.recognition.onerror({ error: 'not-allowed' }));
  await expect(form.getByRole('status')).toContainText('Chưa có quyền dùng micro');
  await form.getByLabel('Tiêu đề').fill('Nội dung bản nháp');
  await form.getByRole('button', { name: 'Lưu ý tưởng' }).tap();
  await expect(form.getByRole('alert')).toContainText('Vui lòng nhập nội dung');
  await form.getByRole('button', { name: 'Bắt đầu nói' }).tap();
  await page.evaluate(() => window.recognition.onresult({ results: [{ 0: { transcript: 'Thử quy trình mới' }, isFinal: true }] }));
  await form.getByRole('button', { name: 'Hủy ghi' }).tap();
  await expect(form.getByRole('status')).toContainText('Đã hủy ghi');
  await modal(page).getByRole('button', { name: 'Đóng' }).tap();
  await page.getByRole('button', { name: 'Thêm ý tưởng' }).tap();
  await expect(form.getByLabel('Nội dung')).toHaveValue('Thử quy trình mới');
  await expect(form.getByLabel('Tiêu đề')).toHaveValue('Nội dung bản nháp');
  await form.getByRole('button', { name: 'Lưu ý tưởng' }).tap();
  await expect(page.locator('.idea-card')).toHaveCount(1);
});

test('New records are isolated from a signed-in account and reappear on sign-out', async ({ page }) => {
  const id = '00000000-0000-4000-8000-000000000079';
  const user = { id, aud: 'authenticated', role: 'authenticated', email: 'owner@example.test', user_metadata: {}, app_metadata: {} };
  const expiry = Math.floor(time.getTime() / 1000) + 3600;
  const token = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub: id, exp: expiry })).toString('base64url'), 'fixture'].join('.');
  const session = { access_token: token, refresh_token: 'fixture', expires_at: expiry, expires_in: 3600, token_type: 'bearer', user };
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG={supabaseUrl:"https://workspace-fixture.supabase.co",supabaseAnonKey:"fixture-anon",voiceApiUrl:"https://voice-fixture.test"};' }));
  await page.addInitScript(() => {
    window.SpeechRecognition = window.webkitSpeechRecognition = undefined;
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: {
      getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }),
    } });
    window.MediaRecorder = class {
      static isTypeSupported(type) { return type === 'audio/mp4'; }
      constructor(_stream, { mimeType }) { this.mimeType = mimeType; }
      start() { this.state = 'recording'; }
      stop() {
        this.state = 'inactive';
        queueMicrotask(() => {
          this.ondataavailable({ data: new Blob(['audio fixture'], { type: this.mimeType }) });
          this.onstop();
        });
      }
    };
  });
  let requests = 0;
  await page.route('https://voice-fixture.test/api/voice/transcribe', route => {
    expect(route.request().headers().authorization).toBe('Bearer ' + token);
    expect(route.request().headers()['content-type']).toBe('audio/mp4');
    return ++requests === 1 ? route.fulfill({ status: 503, json: { error: 'Dịch vụ đang gián đoạn.' } }) :
      route.fulfill({ json: { original: 'Thử một định dạng nội dung mới.' } });
  });
  await page.route('https://workspace-fixture.supabase.co/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/auth/v1/token') return route.fulfill({ json: session });
    if (path === '/auth/v1/user') return route.fulfill({ json: user });
    if (path === '/auth/v1/logout') return route.fulfill({ status: 204 });
    if (path === '/rest/v1/profiles') return route.fulfill({ json: [{ timezone: 'Asia/Ho_Chi_Minh', display_name: 'Tài khoản thử' }] });
    return route.fulfill({ json: [] });
  });
  await page.goto('./?view=ideas');
  const add = async name => {
    await page.getByRole('button', { name: 'Thêm ý tưởng' }).tap();
    await modal(page).getByLabel('Tiêu đề').fill(name);
    await modal(page).getByLabel('Nội dung').fill('Nội dung thử.');
    await modal(page).getByRole('button', { name: 'Lưu ý tưởng' }).tap();
  };
  await add('Ý tưởng bản trải nghiệm');
  await page.getByRole('button', { name: 'Mở cài đặt' }).tap();
  await page.locator('.account-section [data-action=login]').tap();
  await modal(page).getByLabel('Email của bạn').fill(user.email);
  await modal(page).getByLabel('Mật khẩu', { exact: true }).fill('fixture-password');
  await modal(page).locator('button[type=submit]').tap();
  await expect(page.locator('.profile-email')).toContainText(user.email);
  await nav(page, 'ideas').tap();
  await expect(page.getByRole('heading', { name: 'Chưa có ý tưởng' })).toBeVisible();
  await add('Ý tưởng tài khoản');
  await page.getByRole('button', { name: 'Nhập ý tưởng bằng giọng nói' }).tap();
  await expect(modal(page).getByRole('status')).toContainText('chưa hỗ trợ nhận diện');
  await modal(page).getByRole('button', { name: 'Ghi âm qua dịch vụ' }).tap();
  await modal(page).getByRole('button', { name: 'Dừng và chuyển văn bản' }).tap();
  await expect(modal(page).getByRole('status')).toContainText('Bản ghi vẫn ở đây');
  await modal(page).getByRole('button', { name: 'Thử chuyển lại' }).tap();
  await expect(modal(page).getByLabel('Nội dung')).toHaveValue('Thử một định dạng nội dung mới.');
  await expect(modal(page).getByLabel('Tiêu đề')).toHaveValue('Thử một định dạng nội dung mới');
  await modal(page).getByRole('button', { name: 'Lưu ý tưởng' }).tap();
  await expect(page.locator('.idea-card')).toHaveCount(2);
  await page.getByRole('button', { name: 'Mở cài đặt' }).tap();
  await page.getByRole('button', { name: 'Đăng xuất' }).tap();
  await expect(page.locator('.profile-email')).toContainText('Chưa đăng nhập');
  await nav(page, 'ideas').tap();
  await expect(page.locator('.idea-card')).toHaveText(/Ý tưởng bản trải nghiệm/);
  await expect(page.locator('.idea-card')).not.toContainText('Ý tưởng tài khoản');
});
