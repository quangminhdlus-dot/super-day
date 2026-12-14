import { test as base, devices } from '@playwright/test';
import { test, expect } from './existing-app.mjs';

// Chống chạm nhầm thanh điểm và trang đọc Câu chuyện hôm nay tràn viền (anh giao 15/12/2026).
// Thanh điểm: trên màn cảm ứng chỉ kéo được từ núm tròn, lướt dọc luôn là cuộn trang, chạm chỗ khác không làm gì;
// chạm ô số để chọn điểm bằng một chạm; chuột và phím vẫn chấm như cũ.
const shots = 'work/screenshots/cham-nham-cau-chuyen/';
const habit = (id, name, zone, extra = {}) => ({ id, name, kind: 'build', zone, position: 0, cue: '', full_version: '', level_2: '', tiny_version: '', reward: '', why: '', days: [1, 2, 3, 4, 5, 6, 7], slot_started_on: '2026-12-01', ...extra });
const habits = [
  habit('k', 'Vận động 30 phút', 'slot', { difficulty: 3, part_of_day: 'day' }),
  habit('s', 'Nhịp ngủ và dậy', 'slot', { difficulty: 3, part_of_day: 'morning', position: 1 }),
  habit('d', 'Ra ánh sáng 10 phút', 'rhythm', { difficulty: 1, part_of_day: 'morning' }),
  habit('e', 'Học tiếng Anh 20 phút', 'slot', { difficulty: 2, part_of_day: 'evening', position: 2 }),
];
const clock = '2026-12-10T03:00:00Z';

async function open(page, width = 390, logs = []) {
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG = {};' }));
  await page.clock.setFixedTime(new Date(clock));
  await page.addInitScript(dates => dates.forEach(d => localStorage.setItem('super-day:opening:v1:demo:' + d, '1')), ['2026-12-10', '2026-12-11']);
  await page.addInitScript(data => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('super-day:demo:v1', JSON.stringify({ profile: { timezone: 'Asia/Ho_Chi_Minh', display_name: 'Bạn' }, reminders: [], days: [], tasks: [], lifestyle: { max_slots: 3, max_hard: 2 }, ...data }));
  }, { habits, habitLogs: logs, habitReviews: [] });
  await page.setViewportSize({ width, height: 844 });
  await page.goto('./?view=today');
}
const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('super-day:demo:v1')).habitLogs);
const slider = (page, name) => page.getByRole('slider', { name: 'Điểm ' + name });

// Chuỗi chạm thật qua bộ tổng hợp cử chỉ của Chromium: trình duyệt tự cuộn và tự gửi pointercancel như trên iPhone.
async function touchPath(page, points, { holdMs = 0 } = {}) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: Math.round(p.x), y: Math.round(p.y) }] : [] });
  await send('touchStart', points[0]);
  if (holdMs) await page.waitForTimeout(holdMs);
  for (const p of points.slice(1)) { await send('touchMove', p); await page.waitForTimeout(16); }
  await send('touchEnd');
  await cdp.detach();
}
const line = (from, to, steps = 10) => Array.from({ length: steps + 1 }, (_, i) => ({ x: from.x + (to.x - from.x) * i / steps, y: from.y + (to.y - from.y) * i / steps }));
async function knobCenter(page, name) {
  const box = await slider(page, name).locator('.score-knob').boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test.describe('màn cảm ứng', () => {
  test.use({ hasTouch: true, isMobile: true, deviceScaleFactor: 2 });

  test('Lướt dọc trên thanh là cuộn trang, chạm lên thanh ngoài núm không đổi điểm; kéo ngang từ núm mới chấm', async ({ page }) => {
    await open(page, 390, [{ habit_id: 's', date: '2026-12-10', status: 'full', score: 8, reason_tags: [], note: '' }]);
    const bar = slider(page, 'Vận động 30 phút');
    await bar.scrollIntoViewIfNeeded();
    await page.evaluate(() => document.querySelector('main').scrollBy(0, -120));
    const rail = await bar.locator('.score-rail').boundingBox();
    const before = await page.evaluate(() => document.querySelector('main').scrollTop);

    // 1. Ngón tay đặt ở đầu thanh rồi lướt lên: trang cuộn, thanh vẫn chưa chấm.
    const start = { x: rail.x + rail.width * 0.15, y: rail.y + 2 };
    await touchPath(page, line(start, { x: start.x + 14, y: start.y - 220 }, 12));
    await expect.poll(() => page.evaluate(() => document.querySelector('main').scrollTop)).toBeGreaterThan(before + 60);
    await expect(bar).toHaveAttribute('aria-valuetext', 'Chưa chấm');

    // 2. Chạm nhẹ vào thanh ở chỗ không có núm: không đổi gì.
    await bar.scrollIntoViewIfNeeded();
    const r2 = await bar.locator('.score-rail').boundingBox();
    await touchPath(page, [{ x: r2.x + r2.width * 0.9, y: r2.y + 2 }]);
    await expect(bar).toHaveAttribute('aria-valuetext', 'Chưa chấm');

    // 3. Lướt dọc bắt đầu ngay trên núm của thanh đã chấm: vẫn là cuộn, điểm 8 giữ nguyên.
    const sleep = slider(page, 'Nhịp ngủ và dậy');
    await sleep.scrollIntoViewIfNeeded();
    await page.evaluate(() => document.querySelector('main').scrollBy(0, -200));
    const k = await knobCenter(page, 'Nhịp ngủ và dậy');
    const y0 = await page.evaluate(() => document.querySelector('main').scrollTop);
    await touchPath(page, line(k, { x: k.x - 18, y: k.y - 200 }, 12));
    await expect.poll(() => page.evaluate(() => document.querySelector('main').scrollTop)).toBeGreaterThan(y0 + 40);
    await expect(sleep).toHaveAttribute('aria-valuenow', '8');
    expect((await stored(page)).find(l => l.habit_id === 's').score).toBe(8);

    // 4. Kéo ngang từ núm: điểm đổi và lưu.
    await sleep.scrollIntoViewIfNeeded();
    const k2 = await knobCenter(page, 'Nhịp ngủ và dậy');
    const r3 = await sleep.locator('.score-rail').boundingBox();
    await touchPath(page, line(k2, { x: r3.x + r3.width, y: k2.y + 3 }, 8));
    await expect(sleep).toHaveAttribute('aria-valuenow', '10');
    await expect.poll(async () => (await stored(page)).find(l => l.habit_id === 's').score).toBe(10);
  });

  test('Giữ yên trên núm một nhịp thì núm to lên, sau đó kéo được; ô số mở hàng 1 đến 10 để chấm một chạm', async ({ page }) => {
    await open(page);
    const bar = slider(page, 'Ra ánh sáng 10 phút');
    await bar.scrollIntoViewIfNeeded();
    const k = await knobCenter(page, 'Ra ánh sáng 10 phút');
    const rail = await bar.locator('.score-rail').boundingBox();
    // Giữ 350 ms rồi kéo chéo xuống bên phải: đã nhận nên đi lệch dọc cũng không cuộn trang.
    const y0 = await page.evaluate(() => document.querySelector('main').scrollTop);
    await touchPath(page, line(k, { x: rail.x + rail.width * 7 / 9, y: k.y + 30 }, 8), { holdMs: 350 });
    await expect(bar).toHaveAttribute('aria-valuenow', '8');
    expect(await page.evaluate(() => document.querySelector('main').scrollTop)).toBe(y0);
    await expect.poll(async () => (await stored(page)).find(l => l.habit_id === 'd')?.score).toBe(8);

    // Chạm ô số của thói quen chưa chấm: tấm chấm điểm có mười nút số.
    await page.locator('[data-habit-id="k"] .score-value').tap();
    const sheet = page.locator('dialog[open]');
    await expect(sheet.locator('h2')).toHaveText('Chấm điểm');
    await expect(sheet.getByRole('radio')).toHaveCount(10);
    await page.screenshot({ path: shots + 'cham-mot-cham-390.png' });
    await sheet.getByRole('radio', { name: '7' }).tap();
    await expect(sheet).toHaveCount(0);
    await expect(slider(page, 'Vận động 30 phút')).toHaveAttribute('aria-valuenow', '7');
    // Đổi sang 3 bằng ô số: hiện phần lý do ngay trong tấm, phải có lý do mới lưu.
    await page.locator('[data-habit-id="k"] .score-value').tap();
    await sheet.getByRole('radio', { name: '3' }).tap();
    await expect(sheet.locator('h2')).toHaveText('Điều gì cản trở hôm nay?');
    await expect(sheet.getByRole('radio', { name: '3' })).toHaveAttribute('aria-checked', 'true');
    await sheet.locator('.reason-chips label', { hasText: 'Quên' }).tap();
    await sheet.getByRole('button', { name: 'Lưu điểm 3' }).tap();
    await expect.poll(async () => (await stored(page)).find(l => l.habit_id === 'k')).toMatchObject({ score: 3, reason_tags: ['Quên'] });
  });
});

test('Chuột trên máy tính: bấm chỗ nào trên thanh cũng chấm; phím mũi tên vẫn chấm; thanh mảnh, ô số gọn', async ({ page }) => {
  await open(page, 1440);
  const bar = slider(page, 'Vận động 30 phút');
  await bar.scrollIntoViewIfNeeded();
  const rail = await bar.locator('.score-rail').boundingBox();
  expect(rail.height).toBeLessThanOrEqual(4);
  await page.mouse.click(rail.x + rail.width * 5 / 9, rail.y + 2);
  await expect(bar).toHaveAttribute('aria-valuenow', '6');
  await bar.focus();
  await page.keyboard.press('ArrowRight');
  await expect(bar).toHaveAttribute('aria-valuenow', '7');
  await expect.poll(async () => (await stored(page)).find(l => l.habit_id === 'k')?.score).toBe(7);
  await expect(bar.locator('.score-knob')).toHaveCSS('width', '18px');
  const value = await page.locator('[data-habit-id="k"] .score-value').evaluate(el => [el.offsetWidth, el.offsetHeight]);
  expect(value[0]).toBeLessThanOrEqual(36);
  expect(value[1]).toBeGreaterThanOrEqual(44);
  await page.locator('.habit-panels').scrollIntoViewIfNeeded();
  await page.screenshot({ path: shots + 'hom-nay-1440.png' });
});

for (const width of [320, 390]) {
  test(`Thanh điểm mảnh ở ${width}: không tràn ngang, có ảnh`, async ({ page }) => {
    await open(page, width, [{ habit_id: 'd', date: '2026-12-10', status: 'full', score: 8, reason_tags: [], note: '' }, { habit_id: 'e', date: '2026-12-10', status: 'missed', score: 3, reason_tags: ['Thiếu thời gian'], note: '' }]);
    await page.locator('.habit-panels').scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: shots + `thanh-diem-${width}.png` });
  });
}

// ---------- Câu chuyện hôm nay ----------
const user = { id: '00000000-0000-4000-8000-000000000009', aud: 'authenticated', role: 'authenticated', email: 'owner@example.test', user_metadata: {}, app_metadata: {} };
const firstDay = new Date('2026-11-27T01:00:00Z');
const valid = Math.floor(firstDay.valueOf() / 1000) + 7200;
const token = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub: user.id, exp: valid })).toString('base64url'), 'fixture'].join('.');
const session = { access_token: token, refresh_token: 'fixture', expires_at: valid, expires_in: 7200, token_type: 'bearer', user };
const story = {
  id: 'DL-06', title: 'Machu Picchu', subtitle: 'Một thành phố giữa dãy Andes', location_or_lifespan: 'Peru',
  story_markdown: [
    'Năm 1911, một nhà thám hiểm trẻ người Mỹ được một nông dân địa phương dẫn lên sườn núi phủ mây. Ở đó, giữa rừng cây và đá, hiện ra những bậc thang và bức tường đá ghép khít đến mức lưỡi dao cũng không lách vào được.',
    'Người Inca xây Machu Picchu vào giữa thế kỷ 15, không dùng vữa, không dùng bánh xe, không có công cụ sắt. Họ đẽo từng khối đá cho vừa khối bên cạnh, rồi để trọng lượng của chính khối đá giữ chúng lại với nhau qua hơn năm trăm năm động đất.',
    'Điều đáng nể không nằm ở sự đồ sộ. Hơn một nửa công trình nằm dưới mặt đất: những lớp đá dăm, cát và rãnh thoát nước giúp ngọn núi không sạt lở trong mùa mưa. Người xây đã dành phần lớn công sức cho thứ không ai nhìn thấy.',
    'Mỗi ngày, những người thợ chỉ đặt được vài khối đá. Không ai trong số họ sống đủ lâu để thấy thành phố hoàn chỉnh. Nhưng từng khối đá đúng chỗ, lặp lại qua nhiều năm, đã tạo nên một nơi đứng vững lâu hơn cả đế chế đã sinh ra nó.',
    'Bài học dành cho một ngày bình thường cũng giống vậy. Phần nền móng của một cuộc đời là những việc nhỏ làm đúng, lặp lại khi không ai nhìn thấy: giờ dậy, bữa ăn, quãng đi bộ, một trang sách.',
  ].join('\n\n'),
  afterthought: 'Hôm nay, khối đá nào của mình cần được đặt cho đúng chỗ?',
  sources: ['https://whc.unesco.org/en/list/274/'],
  image_url: 'photos/opening/machu-picchu.webp',
  image_source: 'https://commons.wikimedia.org/wiki/File:Machu_Picchu,_Peru.jpg', image_credit: 'Pedro Szekely', image_license: 'https://creativecommons.org/licenses/by-sa/2.0/',
};
async function openStory(page) {
  await page.clock.setFixedTime(firstDay);
  await page.addInitScript(value => localStorage.setItem('super-day-auth', JSON.stringify(value)), session);
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG={supabaseUrl:"https://opening-fixture.supabase.co",supabaseAnonKey:"fixture-anon"};' }));
  await page.route('https://thumb.wikimedia.org/**', route => route.fulfill({ contentType: 'image/webp', path: 'public/photos/opening/machu-picchu.webp' }));
  await page.route('https://upload.wikimedia.org/**', route => route.fulfill({ contentType: 'image/webp', path: 'public/photos/opening/machu-picchu.webp' }));
  await page.route('https://opening-fixture.supabase.co/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/auth/v1/user') return route.fulfill({ json: user });
    if (path === '/rest/v1/rpc/daily_story_for_date') return route.fulfill({ json: story });
    return route.fulfill({ json: path.endsWith('/profiles') ? [{ id: user.id, timezone: 'Asia/Ho_Chi_Minh', display_name: 'Anh' }] : [] });
  });
  await page.goto('./');
  const reader = page.locator('.daily-opening[open]');
  await expect(reader).toHaveAttribute('data-story', 'DL-06');
  await expect(reader.locator('.opening-story-illustration').first()).toBeVisible();
  await page.waitForFunction(() => [...document.querySelectorAll('.opening-story-illustration')].slice(0, 1).every(img => img.complete && img.naturalWidth > 0));
  return reader;
}

const { defaultBrowserType: _browser, ...iphone } = devices['iPhone 13'];
for (const [label, use] of [['320', { viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }], ['390', iphone], ['1440', { viewport: { width: 1440, height: 900 } }]]) {
  base.describe(`Câu chuyện hôm nay ${label}`, () => {
    base.use({ ...use, serviceWorkers: 'block', locale: 'vi-VN' });
    base(`ảnh tràn viền ở trên, toàn bộ bài ở dưới, cuộn để đọc, không có nút Đọc tiếp (${label})`, async ({ page }) => {
      const reader = await openStory(page);
      const width = page.viewportSize().width;
      const hero = await reader.locator('.story-gallery-track').boundingBox();
      expect(hero).toMatchObject({ x: 0, y: 0, width });
      await expect(reader.getByRole('button', { name: 'Đọc tiếp' })).toHaveCount(0);
      await expect(reader.locator('.opening-story-body p')).toHaveCount(6);
      await expect(reader.getByRole('heading', { level: 1 })).toHaveText('Machu Picchu');
      const close = await reader.getByRole('button', { name: 'Về Hôm nay' }).boundingBox();
      expect(close.width).toBeGreaterThanOrEqual(44);
      expect(close.x + close.width).toBeLessThanOrEqual(width);
      expect(await reader.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
      await page.screenshot({ path: shots + `cau-chuyen-${label}.png` });
      // Cuộn xuống đọc hết bài: cuối bài có nguồn và nút Vào Hôm nay.
      await reader.locator('.story-done').scrollIntoViewIfNeeded();
      await expect(reader.getByRole('link', { name: 'Nguồn câu chuyện' })).toBeVisible();
      await expect(reader.getByRole('button', { name: 'Về Hôm nay' })).toBeVisible();
      await page.screenshot({ path: shots + `cau-chuyen-cuoi-${label}.png` });
      await reader.getByRole('button', { name: 'Vào Hôm nay' }).click();
      await expect(reader).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Câu chuyện hôm nay' })).toBeVisible();
    });
  });
}
