import { randomUUID } from 'node:crypto';
import { test, expect, swipeOpen } from './existing-app.mjs';

test.use({ viewport: { width: 440, height: 956 }, isMobile: true, hasTouch: true });

const titles = ['Nghiên cứu', 'Thiết kế', 'Ra mắt', 'Đánh giá'];
const demoKey = 'super-day:workspace:v1:demo';
const titleButton = (page, title) => page.getByRole('button', { name: title, exact: true });
const phase = (page, title) => page.locator('.roadmap-step').filter({ has: page.getByRole('heading', { name: title, exact: true }) });

async function openDemo(page, names = titles) {
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG={};' }));
  await page.addInitScript(({ key, names }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
      phases: names.map((title, i) => ({ id: String(i), title, note: i % 2 ? 'Nội dung dài hơn\nDòng thứ hai\nDòng thứ ba' : 'Nội dung', position: i + 1 })),
    }));
  }, { key: demoKey, names });
  await page.goto('./?view=phases');
}

const center = async locator => {
  const { x, y, width, height } = await locator.boundingBox();
  return { x: Math.round(x + width / 2), y: Math.round(y + height / 2) };
};

const cardFor = (page, title) => phase(page, title).locator('.roadmap-card');
async function blankPoint(page, title) {
  // Blank card space sits between the title and the right edge (where mouse users see the actions).
  const card = await cardFor(page, title).boundingBox();
  const label = await titleButton(page, title).boundingBox();
  return { x: Math.round(Math.min(label.x + label.width + 16, card.x + card.width - 18)), y: Math.round(card.y + card.height / 2) };
}

async function visualOrder(page) {
  return page.locator('.roadmap-step').evaluateAll(rows => rows
    .sort((a, b) => a.offsetTop - b.offsetTop)
    .map(row => row.querySelector('h2').textContent));
}

async function touchPointer(page, browserName) {
  if (browserName !== 'chromium') {
    return {
      start: async ({ x, y }) => { await page.mouse.move(x, y); await page.mouse.down(); },
      move: ({ x, y }) => page.mouse.move(x, y, { steps: 6 }),
      end: () => page.mouse.up(),
    };
  }
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, point) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] });
  return {
    start: async (point, hold = true) => {
      await touch('touchStart', point);
      if (hold) await expect(page.locator('.roadmap-lift')).toBeVisible();
    },
    move: point => touch('touchMove', point), end: () => touch('touchEnd') };
}

test('iPhone titles open the complete note, while swiping blank card space scrolls', async ({ page, browserName }) => {
  const longTitle = 'Thiết kế chương trình phát triển bản thân và xây dựng cộng đồng'.repeat(2);
  await openDemo(page, [longTitle, ...Array.from({ length: 15 }, (_, i) => 'Giai đoạn ' + (i + 1))]);
  const row = phase(page, longTitle);
  const heading = row.getByRole('heading');
  const card = row.locator('.roadmap-card');
  const headingBox = await heading.boundingBox();
  const cardBox = await card.boundingBox();
  expect(headingBox.width).toBeGreaterThan(cardBox.width - 25);
  await expect(card.locator('.workspace-description')).toHaveCount(0);
  // The title is the only control inside the card; the actions sit behind it until a swipe.
  await expect(card.getByRole('button')).toHaveCount(1);
  await expect(row.locator('.swipe-actions')).toHaveCSS('opacity', '0');

  await titleButton(page, longTitle).tap();
  const details = page.getByRole('dialog', { name: longTitle, exact: true });
  await expect(details).toContainText('Nội dung');
  await expect(page.locator('.roadmap-lift')).toHaveCount(0);
  await details.getByRole('button', { name: 'Đóng' }).tap();

  test.skip(browserName !== 'chromium', 'Native touch dispatch uses Chromium CDP');
  await swipeOpen(page, card);
  await expect(row.locator('[data-swipe-open]')).toHaveCount(1);
  await expect(row.locator('.swipe-actions')).toHaveCSS('opacity', '1');
  await expect(page.locator('.roadmap-lift')).toHaveCount(0);
  await row.getByRole('button', { name: 'Chỉnh sửa ' + longTitle, exact: true }).tap();
  await expect(page.getByRole('dialog').getByLabel('Nội dung')).toHaveValue('Nội dung');
  await page.getByRole('button', { name: 'Đóng', exact: true }).tap();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(row.locator('[data-swipe-open]')).toHaveCount(0);

  // A swipe that goes back to the right closes the card again.
  await swipeOpen(page, card);
  await expect(row.locator('[data-swipe-open]')).toHaveCount(1);
  await swipeOpen(page, card, -220);
  await expect(row.locator('[data-swipe-open]')).toHaveCount(0);

  const pointer = await touchPointer(page, browserName);
  const start = await blankPoint(page, 'Giai đoạn 4');
  await pointer.start(start, false);
  await pointer.move({ x: start.x, y: start.y - 40 });
  await pointer.move({ x: start.x, y: start.y - 150 });
  await pointer.end();
  await expect.poll(() => page.locator('main').evaluate(main => main.scrollTop)).toBeGreaterThan(30);
  await expect(page.locator('.roadmap-lift')).toHaveCount(0);
  await expect(page.locator('.roadmap h2').first()).toHaveText(longTitle);
});

test('Lift the phase on iPhone, preview the final slot and keep the sequence on reload', async ({ page, browserName }) => {
  await openDemo(page);
  const first = page.locator('.roadmap-step').first();
  await expect(first.getByRole('button', { name: 'Chỉnh sửa Nghiên cứu' })).toHaveText('');
  await expect(first.getByRole('button', { name: 'Xóa Nghiên cứu' })).toHaveText('');
  await expect(first.getByRole('button')).toHaveCount(4);
  const start = await blankPoint(page, titles[0]);
  const { y } = await center(phase(page, titles.at(-1)));
  const lifted = page.locator('.roadmap-lift > .roadmap-card');
  const pointer = await touchPointer(page, browserName);
  await page.evaluate(key => {
    const set = Storage.prototype.setItem;
    window.phaseWrites = 0;
    Storage.prototype.setItem = function (name, value) {
      if (this === localStorage && name === key) window.phaseWrites++;
      return set.call(this, name, value);
    };
  }, demoKey);
  await pointer.start(start);
  await pointer.move({ x: start.x, y: y + 4 });

  const expected = [...titles.slice(1), titles[0]];
  await expect.poll(() => visualOrder(page)).toEqual(expected);
  await expect(lifted).toBeVisible();
  await expect(lifted).toHaveCSS('opacity', '1');
  await expect(lifted).toHaveCSS('transform', 'matrix(1.018, 0, 0, 1.018, 0, 0)');
  await expect.poll(() => first.evaluate(row => getComputedStyle(row, '::after').borderTopStyle)).toBe('dashed');
  expect(await page.evaluate(() => window.phaseWrites)).toBe(0);
  await pointer.end();

  await expect(page.locator('.roadmap h2')).toHaveText(expected);
  await expect(lifted).toHaveCount(0);
  expect(await page.evaluate(() => window.phaseWrites)).toBe(1);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.roadmap h2')).toHaveText(expected);
  await expect(page.locator('.roadmap-number')).toHaveText(['01', '02', '03', '04']);
});

test('Keep the lifted phase under the finger while the mobile list scrolls', async ({ page, browserName }) => {
  const names = Array.from({ length: 20 }, (_, index) => 'Giai đoạn ' + (index + 1));
  await openDemo(page, names);
  const main = page.locator('main');
  const lift = page.locator('.roadmap-lift');
  const pointer = await touchPointer(page, browserName);
  const scroller = await main.boundingBox();
  const start = await blankPoint(page, names[0]);
  await pointer.start(start);
  await pointer.move({ x: start.x, y: Math.round(scroller.y + scroller.height - 8) });
  await expect(lift).toBeVisible();
  const { y } = await lift.boundingBox();
  await expect.poll(() => main.evaluate(node => node.scrollTop)).toBeGreaterThan(350);
  expect((await lift.boundingBox()).y).toBeCloseTo(y, 0);
  await expect.poll(() => visualOrder(page)).toEqual([...names.slice(1), names[0]]);
  await pointer.end();
  await expect(page.locator('.roadmap h2').last()).toHaveText(names[0]);
});

// Lỗi anh báo 17/12/2026: tên dài phủ kín thẻ, giữ vào đâu cũng trúng chữ nên năm dòng cuối không kéo được.
test('Long titles at the end of the list lift from the title text or the number, and a tap still opens the phase', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Native touch dispatch uses Chromium CDP');
  const long = [
    'Xây dựng ứng dụng nhắc chăm sóc sức khỏe và hoạt động hằng ngày khi dùng máy tính',
    'Nghiên cứu công cụ tìm và kiểm tra thông tin trên Facebook',
    'Học cách nâng cấp bản thân, trải nghiệm và hội nhập văn hóa thế giới',
    'Tạo app kết nối máy ảnh nhanh chóng',
    'Xây dựng kho kiến thức dễ truy cập từ kho học có sẵn',
  ];
  const names = [...Array.from({ length: 10 }, (_, i) => 'Giai đoạn ' + (i + 1)), ...long];
  await openDemo(page, names);
  const main = page.locator('main');
  // Khung bọc danh sách trượt lên 10 điểm ảnh khi vào màn: đo trước khi nó dừng thì tọa độ thả bị lệch.
  await expect.poll(() => page.locator('main').evaluate(list => list.getAnimations({ subtree: true }).length)).toBe(0);
  await main.evaluate(node => { node.scrollTop = node.scrollHeight; });
  // iPhone Safari only honours the prefixed property: without it a long press selects the title and shows "Copy".
  const title = titleButton(page, long[2]);
  await expect(title).toHaveCSS('-webkit-user-select', 'none');
  const label = await title.boundingBox();
  const card = await cardFor(page, long[2]).boundingBox();
  expect(label.width).toBeGreaterThan(card.width - 40);

  const pointer = await touchPointer(page, browserName);
  const start = await center(title);
  const { y } = await center(phase(page, long[0]));
  await pointer.start(start);
  await pointer.move({ x: start.x, y: start.y - 12 });
  await pointer.move({ x: start.x, y: y - 10 });
  await expect.poll(() => visualOrder(page)).toEqual([...names.slice(0, 10), long[2], long[0], long[1], long[3], long[4]]);
  await pointer.end();
  await expect(page.locator('.roadmap h2').nth(10)).toHaveText(long[2]);
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Holding without moving lifts the card; letting go does not count as a tap on the title.
  await main.evaluate(node => { node.scrollTop = node.scrollHeight; });
  await pointer.start(await center(titleButton(page, long[4])));
  await pointer.end();
  await expect(page.locator('.roadmap-lift')).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // The round number is a grab spot too.
  const number = phase(page, long[4]).locator('.roadmap-number');
  const from = await center(number);
  const to = await center(phase(page, long[3]));
  await pointer.start(from);
  await pointer.move({ x: from.x, y: from.y - 12 });
  await pointer.move({ x: from.x, y: to.y - 10 });
  await pointer.end();
  await expect(page.locator('.roadmap h2').nth(13)).toHaveText(long[4]);
  await expect(page.locator('.roadmap-number').nth(13)).toHaveText('14');

  await titleButton(page, long[1]).tap();
  await expect(page.getByRole('dialog', { name: long[1], exact: true })).toBeVisible();
  await page.reload();
  await expect(page.locator('.roadmap h2').nth(10)).toHaveText(long[2]);
});

test.describe('Desktop roadmap', () => {
  test.use({ viewport: { width: 1280, height: 960 }, isMobile: false, hasTouch: false });

  test('Mouse users see Edit, Complete and Delete on hover instead of swiping', async ({ page }) => {
    await openDemo(page);
    const row = phase(page, 'Thiết kế');
    const actions = row.locator('.swipe-actions');
    await expect(actions).toHaveCSS('opacity', '0');
    await row.locator('.roadmap-card').hover();
    await expect(actions).toHaveCSS('opacity', '1');
    const title = await titleButton(page, 'Thiết kế').boundingBox();
    const box = await actions.boundingBox();
    expect(box.x).toBeGreaterThan(title.x + title.width);
    await row.getByRole('button', { name: 'Hoàn thành Thiết kế' }).click();
    await expect(page.locator('.roadmap h2')).toHaveText(['Nghiên cứu', 'Ra mắt', 'Đánh giá']);
    await page.locator('#toast').getByRole('button', { name: 'Hoàn tác' }).click();
    await expect(page.locator('.roadmap h2')).toHaveText(titles);
    // Keyboard users reach the same buttons with Tab.
    await titleButton(page, 'Ra mắt').focus();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Chỉnh sửa Ra mắt' })).toBeFocused();
    await expect(phase(page, 'Ra mắt').locator('.swipe-actions')).toHaveCSS('opacity', '1');
  });

  async function moveMouse(page, source, target, side) {
    await expect.poll(() => page.locator('main').evaluate(list => list.getAnimations({ subtree: true }).length)).toBe(0);
    const start = await blankPoint(page, source);
    const { y } = await center(phase(page, target));
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x, y + (side === 'after' ? 8 : -8), { steps: 5 });
  }

  test('Preview upward and downward swaps with the pointer, then use the keyboard', async ({ page }) => {
    await openDemo(page);
    await page.evaluate(() => {
      const animate = Element.prototype.animate;
      window.roadmapMotion = [];
      Element.prototype.animate = function (...args) {
        if (this.matches('.roadmap-step, .roadmap-card')) window.roadmapMotion.push(this.classList.contains('roadmap-step') ? 'slide' : 'land');
        return animate.apply(this, args);
      };
    });
    const orders = [
      [titles[3], titles[0], 'before', [titles[3], titles[0], titles[1], titles[2]]],
      [titles[1], titles[0], 'before', [titles[3], titles[1], titles[0], titles[2]]],
      [titles[1], titles[0], 'after', [titles[3], titles[0], titles[1], titles[2]]],
    ];
    for (const [source, target, side, expected] of orders) {
      await moveMouse(page, source, target, side);
      await expect.poll(() => visualOrder(page)).toEqual(expected);
      await expect(phase(page, source)).toHaveAttribute('data-dragging', '');
      await page.mouse.up();
      await expect(page.locator('.roadmap h2')).toHaveText(expected);
      await expect(titleButton(page, source)).toBeFocused();
    }
    expect(await page.evaluate(() => window.roadmapMotion)).toEqual(expect.arrayContaining(['slide', 'land']));
    await titleButton(page, titles[1]).press('ArrowDown');
    await expect(page.locator('.roadmap h2')).toHaveText([titles[3], titles[0], titles[2], titles[1]]);
    await titleButton(page, titles[1]).press('ArrowUp');
    await expect(page.locator('.roadmap h2')).toHaveText(orders.at(-1)[3]);
  });

  test('Restore the initial order after Escape, pointercancel or losing pointer capture', async ({ page }) => {
    await openDemo(page);
    const original = await page.evaluate(key => localStorage.getItem(key), demoKey);
    await cardFor(page, titles[0]).evaluate(handle => handle.addEventListener('pointerdown', event => {
      handle.dataset.testPointer = event.pointerId;
    }));
    for (const reason of ['Escape', 'pointercancel', 'lostpointercapture']) {
      await moveMouse(page, titles[0], titles[2], 'after');
      await expect.poll(() => visualOrder(page)).toEqual([titles[1], titles[2], titles[0], titles[3]]);
      if (reason === 'Escape') await page.keyboard.press(reason);
      else await cardFor(page, titles[0]).evaluate((handle, reason) => {
        const pointerId = Number(handle.dataset.testPointer);
        if (reason === 'lostpointercapture') handle.releasePointerCapture(pointerId);
        else handle.dispatchEvent(new PointerEvent(reason, { pointerId, bubbles: true }));
      }, reason);
      // The browser delivers lostpointercapture before the next pointer event.
      await page.mouse.up();
      await expect(page.locator('.roadmap-lift')).toHaveCount(0);
      await expect.poll(() => visualOrder(page)).toEqual(titles);
      await expect(page.locator('.roadmap-number')).toHaveText(['01', '02', '03', '04']);
      expect(await page.evaluate(key => localStorage.getItem(key), demoKey)).toBe(original);
    }
  });

  test('Drag a phase by its title with the mouse, while a click on the title still opens it', async ({ page }) => {
    await openDemo(page);
    await expect.poll(() => page.locator('main').evaluate(list => list.getAnimations({ subtree: true }).length)).toBe(0);
    const start = await center(titleButton(page, titles[3]));
    const { y } = await center(phase(page, titles[0]));
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x, y - 8, { steps: 6 });
    await page.mouse.up();
    await expect(page.locator('.roadmap h2')).toHaveText([titles[3], ...titles.slice(0, 3)]);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await titleButton(page, titles[1]).click();
    await expect(page.getByRole('dialog', { name: titles[1], exact: true })).toBeVisible();
  });

  test('Keep the live order and omit motion when the system prefers reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openDemo(page);
    await moveMouse(page, titles[2], titles[1], 'before');
    const expected = [titles[0], titles[2], titles[1], titles[3]];
    await expect.poll(() => visualOrder(page)).toEqual(expected);
    await expect(page.locator('.roadmap-lift > .roadmap-card')).toHaveCSS('transform', 'none');
    expect(await page.locator('.roadmap').evaluate(list => list.getAnimations({ subtree: true }).length)).toBe(0);
    await page.mouse.up();
    await expect(page.locator('.roadmap h2')).toHaveText(expected);
    expect(await page.locator('.roadmap').evaluate(list => list.getAnimations({ subtree: true }).length)).toBe(0);
  });
});

test('A second device loads legacy imports and sees reordered phases and idea status in the same account', async ({ page, browser, browserName }, testInfo) => {
  const account = '00000000-0000-4000-8000-000000000079';
  const user = { id: account, aud: 'authenticated', role: 'authenticated', email: 'test@example.com', user_metadata: {}, app_metadata: {} };
  const expiry = Math.floor(Date.now() / 1000) + 3600;
  const token = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub: account, exp: expiry })).toString('base64url'), 'fixture'].join('.');
  const session = { access_token: token, refresh_token: 'fixture', expires_at: expiry, expires_in: 3600, token_type: 'bearer', user };
  const remote = new Map();
  let conflicts = 0;
  let reorderWrites = 0;
  async function syncDevice(device, seed) {
    await device.addInitScript(({ session, seed }) => {
      localStorage.setItem('super-day-auth', JSON.stringify(session));
      const key = 'super-day:workspace:v1:account:' + session.user.id;
      if (seed && !localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(seed));
    }, { session, seed });
    await device.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG={supabaseUrl:"https://roadmap-test.supabase.co",supabaseAnonKey:"fixture-anon"};' }));
    await device.route('https://roadmap-test.supabase.co/**', async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/auth/v1/user') return route.fulfill({ json: user });
      if (url.pathname === '/rest/v1/profiles') return route.fulfill({ json: [{ timezone: 'Asia/Ho_Chi_Minh' }] });
      if (url.pathname === '/rest/v1/workspace_lists') {
        expect(url.searchParams.get('user_id')).toBe('eq.' + account);
        const row = remote.get(url.searchParams.get('collection').slice(3));
        return route.fulfill({ json: row ? [row] : [] });
      }
      if (url.pathname === '/rest/v1/rpc/write_workspace_list') {
        const p = route.request().postDataJSON();
        expect(p.p_owner).toBe(account);
        const row = remote.get(p.p_collection);
        if (p.p_revision !== (row?.revision ?? null)) return route.fulfill({ status: 409, json: { code: '40001' } });
        if (p.p_collection === 'phases' && p.p_revision && !conflicts++) {
          remote.set('phases', { revision: randomUUID(), items: [...row.items, { id: 'concurrent', title: 'Thêm ở máy khác', position: 3 }] });
          return route.fulfill({ status: 409, json: { code: '40001' } });
        }
        if (p.p_collection === 'phases' && p.p_revision) reorderWrites++;
        const revision = randomUUID();
        remote.set(p.p_collection, { revision, items: p.p_items });
        return route.fulfill({ json: revision });
      }
      return route.fulfill({ json: [] });
    });
  }
  await syncDevice(page, { ideas: [{ id: 'a', title: 'Một ý tưởng', note: 'Nội dung giữ nguyên' }], phases: [
    { id: 'first', title: 'Mốc đầu', start: '2026-11-01' }, { id: 'second', title: 'Mốc sau', start: '2026-11-02' },
  ] });
  await page.goto('./?view=phases');
  await expect.poll(() => remote.get('phases')?.items.length).toBe(2);
  await expect.poll(() => remote.get('ideas')?.items.length).toBe(1);
  const pointer = await touchPointer(page, browserName);
  const start = await blankPoint(page, 'Mốc sau');
  const { y } = await center(phase(page, 'Mốc đầu'));
  await pointer.start(start);
  await pointer.move({ x: start.x, y: y - 8 });
  await expect.poll(() => visualOrder(page)).toEqual(['Mốc sau', 'Mốc đầu']);
  expect(reorderWrites).toBe(0);
  await pointer.end();
  const expected = ['Mốc sau', 'Mốc đầu', 'Thêm ở máy khác'];
  await expect.poll(() => remote.get('phases')?.items.map(item => item.title)).toEqual(expected);
  expect(reorderWrites).toBe(1);

  const device = await browser.newContext({ baseURL: testInfo.project.use.baseURL, serviceWorkers: 'block', locale: 'vi-VN', viewport: { width: 440, height: 956 }, isMobile: true, hasTouch: true });
  try {
    const other = await device.newPage();
    await syncDevice(other);
    await other.goto('./?view=phases');
    await expect(other.locator('.roadmap h2')).toHaveText(expected);
    await other.getByRole('navigation').getByRole('button', { name: 'Kế hoạch' }).tap();
    await other.getByRole('group', { name: 'Ngăn kế hoạch' }).getByRole('button', { name: 'Ý tưởng' }).tap();
    const card = other.locator('.idea-card');
    await expect(card).toContainText('Một ý tưởng');
    await swipeOpen(other, card);
    await other.getByRole('button', { name: 'Hoàn thành Một ý tưởng' }).tap();
    await expect.poll(() => remote.get('ideas').items[0]).toMatchObject({ status: 'completed', note: 'Nội dung giữ nguyên' });
    await page.goto('./?view=ideas');
    await page.getByRole('group', { name: 'Ngăn kế hoạch' }).getByRole('button', { name: 'Xong', exact: true }).tap();
    await expect(page.locator('.phase-archive')).toContainText('Một ý tưởng');
  } finally { await device.close(); }
});
