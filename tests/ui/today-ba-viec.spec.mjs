import { test, expect } from './existing-app.mjs';

// Hôm nay mới (SPEC P1.10 sửa 13/12/2026 14:00): ba việc quan trọng ngang nhau như ban đầu, Hành trình đếm cả ba việc.
const sunday = '2026-11-29';
const week = ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29'];

test.beforeEach(async ({ page }) => {
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG = {};' }));
  await page.clock.setFixedTime(new Date(sunday + 'T03:00:00Z'));
  await page.addInitScript(date => localStorage.setItem('super-day:opening:v1:demo:' + date, '1'), sunday);
});

function seed(page, tasks, days = []) {
  return page.addInitScript(data => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('super-day:demo:v1', JSON.stringify({ profile: { timezone: 'Asia/Ho_Chi_Minh', display_name: 'Bạn' }, reminders: [], days: data.days, tasks: data.tasks }));
  }, { tasks, days });
}

const task = (id, date, slot, title, completed = false, extra = {}) => ({ id, date, slot, title, completed, carry_count: 0, reason: '', previous_task_id: null, ...extra });

test('Ba ô ngang nhau: việc cũ hiện đủ, không có nhãn Việc số 1 hay Việc nhỏ, tiến độ đếm cả ba', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // Rows saved before the upgrade have no if_then or remind_time fields at all.
  await seed(page, [
    { id: 'old-1', date: sunday, slot: 1, title: 'Việc quan trọng cũ', completed: false, carry_count: 0, reason: '', previous_task_id: null },
    { id: 'old-2', date: sunday, slot: 2, title: 'Việc thứ hai cũ', completed: true, carry_count: 0, reason: '', previous_task_id: null },
    { id: 'old-3', date: sunday, slot: 3, title: 'Việc thứ ba cũ', completed: false, carry_count: 0, reason: '', previous_task_id: null },
  ]);
  await page.goto('./?view=today');
  await expect(page.locator('.three-label')).toHaveText('Ba việc quan trọng1/3 xong');
  await expect(page.locator('.first-label, .small-label')).toHaveCount(0);
  await expect(page.locator('.task.task-equal')).toHaveCount(3);
  for (const [slot, title] of [[1, 'Việc quan trọng cũ'], [2, 'Việc thứ hai cũ'], [3, 'Việc thứ ba cũ']]) await expect(page.locator(`[data-task="${slot}"]`)).toHaveValue(title);
  await expect(page.locator('[data-complete="2"]')).toHaveAttribute('aria-pressed', 'true');
  // Câu "nếu… thì…" chỉ còn hiện khi việc 1 đã có sẵn từ trước, không mời viết mới.
  await expect(page.locator('[data-if-then]')).toHaveCount(0);
  await expect(page.locator('.daily-progress')).toContainText('1/3');
  await page.locator('[data-complete="1"]').click();
  await page.locator('[data-complete="3"]').click();
  await expect(page.locator('.three-count')).toHaveText('3/3 xong');
  await page.screenshot({ path: 'work/screenshots/hom-nay-moi/ba-viec-390.png', fullPage: true });
});

test('Ô trống nhập được cả ba việc; việc 2 và 3 có giờ nhắc, giữ sau khi tải lại', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, []);
  await page.goto('./?view=today');
  for (const slot of [1, 2, 3]) await expect(page.locator(`[data-task="${slot}"]`)).toHaveAttribute('placeholder', 'Việc quan trọng ' + slot);
  await expect(page.locator('[data-task-time="1"]')).toHaveCount(0);
  for (const [slot, title] of [[1, 'Viết chương 3'], [2, 'Gọi điện cho mẹ'], [3, 'Tập 30 phút']]) {
    await page.locator(`[data-task="${slot}"]`).fill(title);
    await page.locator(`[data-task="${slot}"]`).blur();
  }
  const time = page.locator('[data-task-time="2"]');
  await expect(time).toBeEnabled();
  await time.fill('15:30');
  await time.blur();
  await expect(page.locator('.task[data-slot="2"] .task-time-chip')).toHaveText('15:30');
  await page.reload();
  for (const [slot, title] of [[1, 'Viết chương 3'], [2, 'Gọi điện cho mẹ'], [3, 'Tập 30 phút']]) await expect(page.locator(`[data-task="${slot}"]`)).toHaveValue(title);
  await expect(page.locator('[data-task-time="2"]')).toHaveValue('15:30');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('super-day:demo:v1')).tasks);
  expect(stored.find(t => t.slot === 2).remind_time).toBe('15:30:00');
  await page.getByRole('button', { name: 'Bỏ giờ nhắc việc 2' }).click();
  await expect(page.locator('[data-task-time="2"]')).toHaveValue('');
});

test('Hành trình đếm cả ba việc: tuần 14 trên 21 việc, ngày xong hết việc mới tô đủ', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const tasks = [];
  week.forEach((date, i) => {
    tasks.push(task('a' + i, date, 1, 'Việc một', i < 5), task('b' + i, date, 2, 'Việc hai', i >= 5), task('c' + i, date, 3, 'Việc ba', true));
  });
  await seed(page, tasks);
  await page.goto('./?view=journey');
  const overview = page.locator('.journey-overview');
  await expect(overview.locator('.journey-ring strong')).toHaveText('67%');
  await expect(overview.locator('.journey-ring small')).toHaveText('14/21 việc');
  await expect(overview.locator('dd')).toHaveText(['21', '14', '7']);
  await expect(overview.locator('h2')).toHaveText('Ba việc trong tuần');
  // Không ngày nào xong cả ba việc: ngày 1–5 thiếu việc hai, ngày 6–7 thiếu việc một.
  await expect(page.locator('.calendar-day.complete')).toHaveCount(0);
  await page.screenshot({ path: 'work/screenshots/hom-nay-moi/hanh-trinh-390.png', fullPage: true });
});

test('Chuyển việc chưa xong từ hôm qua sang hôm nay: giữ ô của nó khi còn trống', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, [
    task('y1', '2026-11-28', 1, 'Việc một hôm qua'),
    task('y2', '2026-11-28', 2, 'Mua quà', false, { remind_time: '17:00:00' }),
  ]);
  await page.goto('./?view=journey');
  await page.locator('[data-open-day="2026-11-28"]').first().click();
  await page.locator('.task[data-slot="2"] [data-carry]').click();
  await expect(page.locator('#toast')).toContainText('Đã chuyển việc này sang hôm nay.');
  await expect(page.locator('[data-task="2"]')).toHaveValue('Mua quà');
  await expect(page.locator('[data-task="1"]')).toHaveValue('');
  await expect(page.locator('[data-task-time="2"]')).toHaveValue('');
  await page.goto('./?view=journey');
  await page.locator('[data-open-day="2026-11-28"]').first().click();
  await page.locator('.task[data-slot="1"] [data-carry]').click();
  await expect(page.locator('[data-task="1"]')).toHaveValue('Việc một hôm qua');
});

test('Ca nghiệm thu: bốn mục điều hướng không tràn ở 320 điểm ảnh với cả ba cỡ chữ', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await seed(page, []);
  for (const size of ['small', 'medium', 'large']) {
    await page.addInitScript(s => localStorage.setItem('super-day:appearance:demo', JSON.stringify({ fontSize: s, updatedAt: Date.now() })), size);
    await page.goto('./?view=today');
    await expect(page.locator('html')).toHaveAttribute('data-font-size', size);
    const buttons = page.locator('.sidebar nav .nav-item');
    await expect(buttons).toHaveText(['Hôm nay', 'Hành trình', 'Giai đoạn', 'Ý tưởng']);
    const issues = await page.evaluate(() => {
      const width = document.documentElement.clientWidth, found = [];
      if (document.documentElement.scrollWidth > width + 1) found.push('page overflow');
      for (const el of document.querySelectorAll('.sidebar nav .nav-item')) {
        const r = el.getBoundingClientRect();
        if (r.left < -0.5 || r.right > width + 0.5) found.push('outside: ' + el.textContent);
        if (r.width < 43.9 || r.height < 43.9) found.push('small target: ' + el.textContent);
        const label = el.querySelector('span');
        if (label.scrollWidth > label.clientWidth + 1) found.push('clipped label: ' + el.textContent);
      }
      return found;
    });
    expect(issues).toEqual([]);
    await page.locator('.sidebar').screenshot({ path: `work/screenshots/hom-nay-moi/nav-320-${size}.png` });
  }
  // Đợt A: Nhịp sống không còn là mục điều hướng riêng; trang quản lý mở từ khối trong Hôm nay.
  await expect(page.locator('.sidebar [data-nav="habits"]')).toHaveCount(0);
  await page.locator('.rhythm-links [data-nav="habits"]').first().click();
  await expect(page.locator('.habits-heading h1')).toHaveText('Danh sách thói quen');
  await expect(page.locator('.habit-zone-panel h2')).toHaveText(['Chờ', 'Đang rèn luyện', 'Nhịp sống']);
  await expect(page).toHaveURL(/view=habits/);
});
