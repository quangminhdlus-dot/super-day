import { test, expect } from './existing-app.mjs';

// P1 đợt 2 (SPEC P1.10): màn Hôm nay kiểu "1 + 2", báo cáo theo Việc số 1 và thanh điều hướng năm mục.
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

test('Ca nghiệm thu: việc cũ ở ô 2 và 3 từ trước khi nâng cấp vẫn hiện đúng, không mất', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // Rows saved before the upgrade have no if_then or remind_time fields at all.
  await seed(page, [
    { id: 'old-1', date: sunday, slot: 1, title: 'Việc quan trọng cũ', completed: false, carry_count: 0, reason: '', previous_task_id: null },
    { id: 'old-2', date: sunday, slot: 2, title: 'Việc thứ hai cũ', completed: true, carry_count: 0, reason: '', previous_task_id: null },
    { id: 'old-3', date: sunday, slot: 3, title: 'Việc thứ ba cũ', completed: false, carry_count: 0, reason: '', previous_task_id: null },
  ]);
  await page.goto('./?view=today');
  await expect(page.locator('.task-group-label.first-label')).toHaveText('Việc số 1');
  // Anh bỏ phần Việc nhỏ khỏi Hôm nay (12/12/2026 19:56); việc nhỏ đã có sẵn vẫn hiện để không mất dữ liệu.
  await expect(page.locator('.task-group-label.small-label')).toHaveText('Việc nhỏ còn lại');
  await expect(page.locator('[data-task="1"]')).toHaveValue('Việc quan trọng cũ');
  await expect(page.locator('[data-task="2"]')).toHaveValue('Việc thứ hai cũ');
  await expect(page.locator('[data-task="3"]')).toHaveValue('Việc thứ ba cũ');
  await expect(page.locator('[data-complete="2"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-if-then]')).toHaveValue('');
  await expect(page.locator('[data-task-time="2"]')).toHaveValue('');
  await expect(page.locator('[data-task-time="2"]')).toBeEnabled();
  await expect(page.locator('.small-progress')).toHaveText('Việc nhỏ 1/2');
  await page.screenshot({ path: 'work/screenshots/p1-dot-2/legacy-today-390.png', fullPage: true });
});

test('Việc số 1 lưu câu "nếu… thì…", việc nhỏ có sẵn lưu và bỏ được giờ nhắc, giữ sau khi tải lại', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // Một việc nhỏ có sẵn từ trước vẫn hiện và sửa được giờ nhắc; ô việc nhỏ trống không còn hiện để tạo mới.
  await seed(page, [{ id: 'small-2', date: sunday, slot: 2, title: 'Gọi điện cho mẹ', completed: false, carry_count: 0, reason: '', previous_task_id: null, if_then: '', remind_time: null }]);
  await page.goto('./?view=today');
  await expect(page.locator('.task-small')).toHaveCount(1);
  await expect(page.locator('.small-label')).toHaveText('Việc nhỏ còn lại');
  // Empty slots keep their extra fields locked until a title exists, so no orphan plan is written.
  await expect(page.locator('[data-if-then]')).toBeDisabled();
  await page.locator('[data-task="1"]').fill('Viết chương 3');
  await page.locator('[data-task="1"]').blur();
  await expect(page.locator('[data-if-then]')).toBeEnabled();
  await page.locator('[data-if-then]').fill('Nếu 8 giờ chưa mở máy thì viết 10 phút trên giấy');
  await page.locator('[data-if-then]').blur();
  const time = page.locator('[data-task-time="2"]');
  await expect(time).toBeEnabled();
  await time.fill('15:30');
  await time.blur();
  await expect(page.locator('.task-small[data-slot="2"] .task-time-chip')).toHaveText('15:30');
  await page.screenshot({ path: 'work/screenshots/p1-dot-2/today-filled-390.png', fullPage: true });
  await page.reload();
  await expect(page.locator('[data-if-then]')).toHaveValue('Nếu 8 giờ chưa mở máy thì viết 10 phút trên giấy');
  await expect(page.locator('[data-task-time="2"]')).toHaveValue('15:30');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('super-day:demo:v1')).tasks);
  expect(stored.find(t => t.slot === 2).remind_time).toBe('15:30:00');
  await page.getByRole('button', { name: 'Bỏ giờ nhắc việc nhỏ 1' }).click();
  await expect(page.locator('[data-task-time="2"]')).toHaveValue('');
  await page.reload();
  await expect(page.locator('[data-task-time="2"]')).toHaveValue('');
});

test('Ca nghiệm thu: tuần có 5 ngày xong Việc số 1 trên 7 ngày thì báo cáo ghi 5 trên 7, không tính ô 2 và 3', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const tasks = [];
  week.forEach((date, i) => {
    tasks.push({ id: 'f' + i, date, slot: 1, title: 'Việc số 1 ngày ' + (i + 1), completed: i < 5, carry_count: 0, reason: '', previous_task_id: null });
    // Small tasks deliberately disagree with Việc số 1: all done on missed days, none on finished days.
    tasks.push({ id: 's' + i, date, slot: 2, title: 'Việc nhỏ', completed: i >= 5, carry_count: 0, reason: '', previous_task_id: null });
  });
  await seed(page, tasks);
  await page.goto('./?view=journey');
  const overview = page.locator('.journey-overview');
  await expect(overview.locator('.journey-ring strong')).toHaveText('5/7');
  await expect(overview.getByRole('img')).toHaveAttribute('aria-label', 'Việc số 1 hoàn thành 5 trên 7 ngày có kế hoạch, 71%');
  await expect(overview.locator('dd')).toHaveText(['7', '5', '2']);
  await expect(overview.locator('.small-report')).toContainText('2/7 đã xong, không tính vào tỉ lệ chính');
  await expect(page.locator('.calendar-day.complete')).toHaveCount(5);
  await page.screenshot({ path: 'work/screenshots/p1-dot-2/journey-week-390.png', fullPage: true });
});

test('Một việc nhỏ chuyển sang hôm nay vào ô việc nhỏ, Việc số 1 giữ ô 1', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, [
    { id: 'y1', date: '2026-11-28', slot: 1, title: 'Việc số 1 hôm qua', completed: false, carry_count: 0, reason: '', if_then: 'Nếu mệt thì làm 10 phút', previous_task_id: null },
    { id: 'y2', date: '2026-11-28', slot: 2, title: 'Mua quà', completed: false, carry_count: 0, reason: '', remind_time: '17:00:00', previous_task_id: null },
  ]);
  await page.goto('./?view=journey');
  await page.locator('[data-open-day="2026-11-28"]').first().click();
  await page.locator('.task-small [data-carry]').click();
  await expect(page.locator('[data-task="2"]')).toHaveValue('Mua quà');
  await expect(page.locator('[data-task="1"]')).toHaveValue('');
  await expect(page.locator('[data-task-time="2"]')).toHaveValue('');
  await page.goto('./?view=journey');
  await page.locator('[data-open-day="2026-11-28"]').first().click();
  await page.locator('.task-first [data-carry]').click();
  await expect(page.locator('[data-task="1"]')).toHaveValue('Việc số 1 hôm qua');
  await expect(page.locator('[data-if-then]')).toHaveValue('Nếu mệt thì làm 10 phút');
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
    await page.locator('.sidebar').screenshot({ path: `work/screenshots/p1-dot-2/nav-320-${size}.png` });
  }
  // Đợt A: Nhịp sống không còn là mục điều hướng riêng; trang quản lý mở từ khối trong Hôm nay.
  await expect(page.locator('.sidebar [data-nav="habits"]')).toHaveCount(0);
  await page.locator('.rhythm-links [data-nav="habits"]').click();
  await expect(page.locator('.habits-heading h1')).toHaveText('Quản lý nhịp sống');
  await expect(page.locator('.habit-zone-panel h2')).toHaveText(['Khe đang xây', 'Việc nhẹ trong nhịp', 'Nền đã có', 'Hàng chờ']);
  await expect(page).toHaveURL(/view=habits/);
});
