import { expect, test, swipeOpen } from './existing-app.mjs';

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
  await expect(page.locator('.calendar-day.planned .calendar-progress').first()).toHaveCSS('border-top-color', 'rgb(165, 173, 153)');
  await expect(page.locator('.calendar-day.complete .calendar-progress').first()).toHaveCSS('background-color', 'rgb(219, 229, 209)')
  await expect(page.locator('.legend-dot').first()).toHaveCSS('background-color', 'rgb(95, 102, 87)');
  await expect(page.locator('.legend-dot.done')).toHaveCSS('background-color', 'rgb(65, 96, 61)');

  // Còn dang dở chỉ gom việc ghi lại từ hai ngày mà chưa xong (anh chốt 14/12/2026).
  await expect(page.locator('.repeated-task')).toHaveCount(1);
  await expect(page.locator('.repeated-task')).toContainText('Việc có lịch sử');
  await expect(page.locator('.repeated-task')).toContainText('2 lần');
  await page.getByRole('button', { name: 'Việc cũ chưa xong' }).tap();
  const remove = modal(page).getByRole('button', { name: 'Xóa Việc có lịch sử' });
  page.once('dialog', confirm => confirm.dismiss());
  await remove.tap();
  await expect(remove).toBeVisible();
  page.once('dialog', confirm => confirm.accept());
  await remove.tap();
  await expect(remove).toHaveCount(0);
  await modal(page).getByRole('button', { name: 'Chuyển Việc chuyển riêng sang hôm nay', exact: true }).tap();
  await expect(page.locator('[data-task="2"]')).toHaveValue('Việc chuyển riêng');
  const tasks = await page.evaluate(() => JSON.parse(localStorage.getItem('super-day:demo:v1')).tasks);
  expect(tasks.find(task => task.id === 'source')).toMatchObject({ title: 'Việc có lịch sử', completed: false, carry_canceled: true });
  expect(tasks.map(task => task.id)).not.toContain('to-delete');
  expect(tasks.map(task => task.id)).toContain('done');
});

test('The roadmap appends phases, renumbers after moving and keeps legacy fields', async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('super-day:workspace:v1:demo')) return;
    const phase = { id: 'old-phase', title: 'Việc trước', note: 'Nội dung ban đầu', start: '2026-11-03', end: '2026-11-08', goals: [{ text: 'Giữ mục tiêu cũ', done: true }] };
    localStorage.setItem('super-day:workspace:v1:demo', JSON.stringify({ phases: [phase] }));
  });
  await page.goto('./?view=phases');
  const add = page.getByRole('button', { name: 'Thêm giai đoạn' });
  await expect(add).toHaveText('');
  await add.tap();
  await modal(page).getByLabel('Tiêu đề', { exact: true }).fill('Chuẩn bị ra mắt');
  await modal(page).getByLabel('Nội dung').fill('Viết đề cương và đọc lại.');
  await expect(modal(page).locator('input[type=date]')).toHaveCount(0);
  await save(page);
  const phases = page.locator('.roadmap h2');
  await expect(phases).toHaveText(['Việc trước', 'Chuẩn bị ra mắt']);
  await page.getByRole('button', { name: 'Chuẩn bị ra mắt', exact: true }).press('ArrowUp');
  await expect(phases).toHaveText(['Chuẩn bị ra mắt', 'Việc trước']);
  await expect(page.locator('.roadmap-number')).toHaveText(['01', '02']);
  const phaseCard = title => page.locator('.roadmap-card').filter({ has: page.getByRole('button', { name: title, exact: true }) });
  await swipeOpen(page, phaseCard('Việc trước'));
  await page.getByRole('button', { name: 'Chỉnh sửa Việc trước', exact: true }).tap();
  await modal(page).getByLabel('Nội dung').fill('Nội dung sau khi sửa');
  await save(page);
  await page.reload();
  await expect(phases).toHaveText(['Chuẩn bị ra mắt', 'Việc trước']);
  const previous = await page.evaluate(() => JSON.parse(localStorage.getItem('super-day:workspace:v1:demo')).phases.find(item => item.id === 'old-phase'));
  expect(previous).toMatchObject({ note: 'Nội dung sau khi sửa', start: '2026-11-03', goals: [{ text: 'Giữ mục tiêu cũ', done: true }], position: 2 });
  const undo = () => page.locator('#toast').getByRole('button', { name: 'Hoàn tác' }).tap();
  const tabs = page.getByRole('group', { name: 'Trạng thái giai đoạn' });
  await swipeOpen(page, phaseCard('Chuẩn bị ra mắt'));
  await page.getByRole('button', { name: 'Xóa Chuẩn bị ra mắt', exact: true }).tap();
  await expect(modal(page)).not.toBeVisible();
  await expect(phases).toHaveText(['Việc trước']);
  await expect(page.locator('.roadmap-number')).toHaveText(['01']);
  await expect(page.locator('#toast')).toContainText('Đã chuyển giai đoạn vào mục Xóa.');
  await undo();
  await expect(phases).toHaveText(['Chuẩn bị ra mắt', 'Việc trước']);

  await swipeOpen(page, phaseCard('Chuẩn bị ra mắt'));
  await page.getByRole('button', { name: 'Hoàn thành Chuẩn bị ra mắt', exact: true }).tap();
  await expect(phases).toHaveText(['Việc trước']);
  await page.reload();
  await expect(phases).toHaveText(['Việc trước']);
  await tabs.getByRole('button', { name: 'Hoàn thành', exact: true }).tap();
  const archived = page.locator('.phase-archive h2');
  await expect(archived).toHaveText(['Chuẩn bị ra mắt']);
  await page.getByRole('button', { name: 'Chuẩn bị ra mắt', exact: true }).tap();
  await expect(modal(page)).toContainText('Viết đề cương và đọc lại.');
  await modal(page).getByRole('button', { name: 'Đóng' }).tap();
  await swipeOpen(page, phaseCard('Chuẩn bị ra mắt'));
  await page.getByRole('button', { name: 'Đưa lại Chuẩn bị ra mắt', exact: true }).tap();
  await expect(page.getByRole('heading', { name: 'Chưa có giai đoạn hoàn thành' })).toBeVisible();
  await tabs.getByRole('button', { name: 'Đang làm', exact: true }).tap();
  // A phase brought back goes to the end of the roadmap.
  await expect(phases).toHaveText(['Việc trước', 'Chuẩn bị ra mắt']);
  await expect(page.locator('.roadmap-number')).toHaveText(['01', '02']);

  await swipeOpen(page, phaseCard('Việc trước'));
  await page.getByRole('button', { name: 'Xóa Việc trước', exact: true }).tap();
  await tabs.getByRole('button', { name: 'Xóa', exact: true }).tap();
  await expect(archived).toHaveText(['Việc trước']);
  await swipeOpen(page, phaseCard('Việc trước'));
  await page.getByRole('button', { name: 'Khôi phục Việc trước', exact: true }).tap();
  await tabs.getByRole('button', { name: 'Đang làm', exact: true }).tap();
  await expect(phases).toHaveText(['Chuẩn bị ra mắt', 'Việc trước']);
  const restored = await page.evaluate(() => JSON.parse(localStorage.getItem('super-day:workspace:v1:demo')).phases.find(item => item.id === 'old-phase'));
  expect(restored).toMatchObject({ status: 'active', note: 'Nội dung sau khi sửa', goals: [{ text: 'Giữ mục tiêu cũ', done: true }] });
});

test('An idea becomes a phase in two taps, moves to Completed and can be undone', async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('super-day:workspace:v1:demo')) return;
    localStorage.setItem('super-day:workspace:v1:demo', JSON.stringify({
      phases: [{ id: 'p1', title: 'Giai đoạn có sẵn', note: 'Nội dung', position: 1 }],
      ideas: [{ id: 'i1', title: 'Chuỗi video 30 ngày', note: 'Mỗi ngày một video ngắn.' }, { id: 'i2', title: 'Nhóm đọc sách', note: 'Tối thứ Năm.' }],
    }));
  });
  await page.goto('./?view=ideas');
  const card = page.locator('.idea-card');
  const idea = title => card.filter({ hasText: title });
  await expect(card.locator('summary')).toHaveCount(0);
  await swipeOpen(page, idea('Chuỗi video 30 ngày'));
  await page.getByRole('button', { name: 'Chuyển thành giai đoạn: Chuỗi video 30 ngày' }).tap();
  await expect(modal(page).getByRole('heading', { name: 'Chuyển thành giai đoạn' })).toBeVisible();
  await expect(modal(page).getByLabel('Tiêu đề', { exact: true })).toHaveValue('Chuỗi video 30 ngày');
  await expect(modal(page).getByLabel('Nội dung')).toHaveValue('Mỗi ngày một video ngắn.');
  await modal(page).getByLabel('Tiêu đề', { exact: true }).fill('Quay chuỗi video 30 ngày');
  await modal(page).getByRole('button', { name: 'Thêm vào Giai đoạn' }).tap();
  await expect(card).toHaveCount(1);
  await expect(page.locator('#toast')).toContainText('Đã thêm vào Giai đoạn.');
  await page.locator('#toast').getByRole('button', { name: 'Hoàn tác' }).tap();
  await expect(card).toHaveCount(2);
  let stored = await page.evaluate(() => JSON.parse(localStorage.getItem('super-day:workspace:v1:demo')));
  expect(stored.phases.filter(item => !item.removed).map(item => item.title)).toEqual(['Giai đoạn có sẵn']);
  expect(stored.ideas.find(item => item.id === 'i1')).toMatchObject({ status: 'active', phaseId: null });

  // From inside the idea editor, the button carries over edits that were not saved yet.
  await idea('Nhóm đọc sách').locator('.idea-link').tap();
  await modal(page).getByLabel('Nội dung').fill('Đọc cùng nhau mỗi tối thứ Năm.');
  await modal(page).getByRole('button', { name: 'Chuyển thành giai đoạn' }).tap();
  await expect(modal(page).getByLabel('Nội dung')).toHaveValue('Đọc cùng nhau mỗi tối thứ Năm.');
  await modal(page).getByRole('button', { name: 'Thêm vào Giai đoạn' }).tap();
  await page.locator('#toast').getByRole('button', { name: 'Xem' }).tap();
  await expect(page.locator('.roadmap h2')).toHaveText(['Giai đoạn có sẵn', 'Nhóm đọc sách']);
  await nav(page, 'ideas').tap();
  await page.getByRole('group', { name: 'Trạng thái ý tưởng' }).getByRole('button', { name: 'Hoàn thành', exact: true }).tap();
  await expect(idea('Nhóm đọc sách')).toContainText('Đã thành giai đoạn');
});

test('Ideas can be searched, completed, moved to trash and restored with their content', async ({ page }) => {
  await page.goto('./?view=ideas');
  await expect(page.getByRole('heading', { name: 'Chưa có ý tưởng' })).toBeVisible();
  const add = page.getByRole('button', { name: 'Thêm ý tưởng' });
  await expect(add).toHaveText('');
  await add.tap();
  await modal(page).getByLabel('Tiêu đề').fill('Thử điều mới');
  await expect(modal(page).getByLabel('Chủ đề')).toHaveCount(0);
  await modal(page).getByRole('button', { name: 'Lưu ý tưởng' }).tap();
  await expect(modal(page).getByRole('alert')).toContainText('Vui lòng nhập nội dung');
  await modal(page).getByLabel('Nội dung').fill('Làm bản nháp trong tuần.');
  await modal(page).getByRole('button', { name: 'Lưu ý tưởng' }).tap();
  const card = page.locator('.idea-card');
  await expect(card).toContainText('Thử điều mới');
  // Like Giai đoạn, the page opens with heading, tabs and list; search waits behind the magnifier.
  const searchbox = page.getByRole('searchbox', { name: 'Tìm ý tưởng' });
  await expect(searchbox).toHaveCount(0);
  await page.getByRole('button', { name: 'Tìm ý tưởng' }).tap();
  await expect(searchbox).toBeFocused();
  const geometry = await page.locator('main').evaluate(main => {
    const { left, right } = main.getBoundingClientRect();
    const gutters = ['.workspace-heading', '.workspace-search', '.idea-tabs', '.idea-card'].map(selector => {
      const box = main.querySelector(selector).getBoundingClientRect();
      return [Math.round(box.left - left), Math.round(right - box.right)];
    });
    return { gutters, overflow: main.scrollWidth > main.clientWidth };
  });
  expect(geometry.gutters.every(([left, right]) => left === right && left === geometry.gutters[0][0])).toBe(true);
  expect(geometry.overflow).toBe(false);
  await page.getByRole('button', { name: 'Đóng tìm kiếm' }).tap();
  await expect(searchbox).toHaveCount(0);
  await page.reload();
  await expect(card).toHaveCount(1);
  await page.getByRole('button', { name: 'Tìm ý tưởng' }).tap();
  await searchbox.fill('không trùng');
  await expect(page.getByRole('heading', { name: 'Không tìm thấy ý tưởng' })).toBeVisible();
  await page.getByRole('button', { name: 'Đóng tìm kiếm' }).tap();
  await expect(searchbox).toHaveCount(0);
  await expect(card).toHaveCount(1);
  await page.getByRole('button', { name: 'Tìm ý tưởng' }).tap();
  await expect(searchbox).toHaveValue('');
  await searchbox.fill('bản nháp');
  const tabs = page.getByRole('group', { name: 'Trạng thái ý tưởng' });
  await expect(card.locator('summary')).toHaveCount(0);
  await swipeOpen(page, card);
  await page.getByRole('button', { name: 'Hoàn thành Thử điều mới' }).tap();
  await expect(card).toHaveCount(0);
  await tabs.getByRole('button', { name: 'Hoàn thành', exact: true }).tap();
  await expect(card).toContainText('Thử điều mới');
  await swipeOpen(page, card);
  await page.getByRole('button', { name: 'Xóa Thử điều mới' }).tap();
  await expect(card).toHaveCount(0);
  await page.reload();
  await tabs.getByRole('button', { name: 'Xóa', exact: true }).tap();
  await card.locator('.idea-link').tap();
  await expect(modal(page)).toContainText('Làm bản nháp trong tuần.');
  await modal(page).getByRole('button', { name: 'Khôi phục' }).tap();
  await tabs.getByRole('button', { name: 'Ý tưởng', exact: true }).tap();
  await expect(card).toHaveCount(1);
  await expect(card).toContainText('Thử điều mới');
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

test('New records are isolated from a signed-in account and reappear on sign-out', async ({ page }) => {
  const id = '00000000-0000-4000-8000-000000000079';
  const user = { id, aud: 'authenticated', role: 'authenticated', email: 'owner@example.test', user_metadata: {}, app_metadata: {} };
  const expiry = Math.floor(time.getTime() / 1000) + 3600;
  const token = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub: id, exp: expiry })).toString('base64url'), 'fixture'].join('.');
  const session = { access_token: token, refresh_token: 'fixture', expires_at: expiry, expires_in: 3600, token_type: 'bearer', user };
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG={supabaseUrl:"https://workspace-fixture.supabase.co",supabaseAnonKey:"fixture-anon"};' }));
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
  await page.getByRole('button', { name: 'Mở cài đặt' }).tap();
  await page.getByRole('button', { name: 'Đăng xuất' }).tap();
  await expect(page.locator('.profile-email')).toContainText('Chưa đăng nhập');
  await nav(page, 'ideas').tap();
  await expect(page.locator('.idea-card')).toHaveText(/Ý tưởng bản trải nghiệm/);
  await expect(page.locator('.idea-card')).not.toContainText('Ý tưởng tài khoản');
});

test('Calendar agenda labels the selected day relative to today and returns to today', async ({ page }) => {
  await page.goto('./?view=journey&panel=calendar');
  const agenda = page.locator('.agenda');
  const label = agenda.locator('.agenda-relative');
  await expect(label).toHaveText('Hôm nay');
  await expect(agenda.getByRole('button', { name: /về hôm nay/ })).toHaveCount(0);
  for (const [day, text] of [[21, '1 tuần trước'], [20, '8 ngày trước'], [27, 'Hôm qua'], [29, 'Ngày mai'], [30, '2 ngày nữa']]) {
    await page.getByRole('button', { name: new RegExp(`^${day} tháng 11`) }).tap();
    await expect(label).toHaveText(text);
  }
  await page.getByRole('button', { name: '2 ngày nữa, về hôm nay' }).tap();
  await expect(label).toHaveText('Hôm nay');
  await expect(page.locator('.lunar-cell[aria-pressed="true"]')).toHaveAttribute('aria-current', 'date');
});
