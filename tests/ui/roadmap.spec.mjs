import { randomUUID } from 'node:crypto';
import { test, expect } from './existing-app.mjs';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test('Drag the roadmap handle and keep the new sequence on reload', async ({ page, browserName }) => {
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG={};' }));
  await page.addInitScript(() => {
    if (!localStorage.getItem('super-day:workspace:v1:demo')) localStorage.setItem('super-day:workspace:v1:demo', JSON.stringify({
      phases: ['Nghiên cứu', 'Thiết kế', 'Ra mắt'].map((title, i) => ({ id: String(i), title, note: 'Nội dung', position: i + 1 })),
    }));
  });
  await page.goto('./?view=phases');
  const grip = page.getByRole('button', { name: 'Kéo để di chuyển Nghiên cứu' });
  const first = page.locator('.roadmap-step').first();
  await expect(first.getByRole('button', { name: 'Chỉnh sửa Nghiên cứu' })).toHaveText('');
  await expect(first.getByRole('button', { name: 'Xóa Nghiên cứu' })).toHaveText('');
  await expect(first.getByRole('button')).toHaveCount(3);
  const lower = page.locator('.roadmap-step').last();
  const a = await grip.boundingBox(), b = await lower.boundingBox();
  const x = Math.round(a.x + a.width / 2), start = Math.round(a.y + a.height / 2), end = Math.round(b.y + b.height / 2);
  if (browserName === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: start }] });
    for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: Math.round(start + (end - start) * i / 6) }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.mouse.move(x, start);
    await page.mouse.down();
    await page.mouse.move(x, end, { steps: 6 });
    await page.mouse.up();
  }
  await expect(page.locator('.roadmap h2')).toHaveText(['Thiết kế', 'Ra mắt', 'Nghiên cứu']);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.roadmap h2')).toHaveText(['Thiết kế', 'Ra mắt', 'Nghiên cứu']);
  await expect(page.locator('.roadmap-number')).toHaveText(['01', '02', '03']);
});

test('A second device loads legacy imports and sees reordered phases and idea status in the same account', async ({ page, browser }, testInfo) => {
  const account = '00000000-0000-4000-8000-000000000079';
  const user = { id: account, aud: 'authenticated', role: 'authenticated', email: 'test@example.com', user_metadata: {}, app_metadata: {} };
  const expiry = Math.floor(Date.now() / 1000) + 3600;
  const token = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub: account, exp: expiry })).toString('base64url'), 'fixture'].join('.');
  const session = { access_token: token, refresh_token: 'fixture', expires_at: expiry, expires_in: 3600, token_type: 'bearer', user };
  const remote = new Map();
  let conflicts = 0;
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
  await page.getByRole('button', { name: 'Kéo để di chuyển Mốc sau' }).press('ArrowUp');
  const expected = ['Mốc sau', 'Mốc đầu', 'Thêm ở máy khác'];
  await expect.poll(() => remote.get('phases')?.items.map(item => item.title)).toEqual(expected);

  const device = await browser.newContext({ baseURL: testInfo.project.use.baseURL, serviceWorkers: 'block', locale: 'vi-VN' });
  try {
    const other = await device.newPage();
    await syncDevice(other);
    await other.goto('./?view=phases');
    await expect(other.locator('.roadmap h2')).toHaveText(expected);
    await other.getByRole('navigation').getByRole('button', { name: 'Ý tưởng' }).tap();
    const card = other.locator('.idea-card');
    await expect(card).toContainText('Một ý tưởng');
    await card.locator('summary').tap();
    await card.getByRole('button', { name: 'Đánh dấu hoàn thành' }).tap();
    await expect.poll(() => remote.get('ideas').items[0]).toMatchObject({ status: 'completed', note: 'Nội dung giữ nguyên' });
    await page.goto('./?view=ideas');
    await page.getByRole('group', { name: 'Trạng thái ý tưởng' }).getByRole('button', { name: 'Hoàn thành', exact: true }).tap();
    await expect(page.locator('.idea-card')).toContainText('Một ý tưởng');
  } finally { await device.close(); }
});
