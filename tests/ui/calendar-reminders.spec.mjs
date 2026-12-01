import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  reducedMotion: 'reduce', timezoneId: 'America/Los_Angeles' });

const owner = '00000000-0000-4000-8000-000000000092';
const day = '2026-12-03';
const instant = time => new Date(day + 'T' + time + ':00+07:00');
const event = (id, title, time, date = day) => ({
  id, title, date, time, timezone: 'Asia/Ho_Chi_Minh', kind: 'event',
  startAt: time ? date + 'T' + time + ':00+07:00' : null,
  reminderVersion: randomUUID(), dailySeenOn: null, upcomingSeen: false,
});
const daily = page => page.getByRole('region', { name: 'Lịch hôm nay', exact: true });
const upcoming = page => page.getByRole('region', { name: 'Sắp diễn ra', exact: true });

async function visit(page, remote, time, { showOpening = false, view = 'today' } = {}) {
  const user = { id: owner, aud: 'authenticated', role: 'authenticated', email: 'calendar@example.test', user_metadata: {}, app_metadata: {} };
  const expires = Math.floor(+instant(time) / 1000) + 86400;
  const token = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub: owner, exp: expires })).toString('base64url'), 'fixture'].join('.');
  await page.clock.setFixedTime(instant(time));
  await page.addInitScript(({ session, showOpening, day }) => {
    localStorage.setItem('super-day-auth', JSON.stringify(session));
    if (!showOpening) localStorage.setItem('super-day:opening:v1:account:' + session.user.id + ':' + day, '1');
    window.setAppHidden = hidden => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => hidden ? 'hidden' : 'visible' });
      document.dispatchEvent(new Event('visibilitychange'));
      if (!hidden) {
        window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
        window.dispatchEvent(new Event('focus'));
      }
    };
  }, { session: { access_token: token, refresh_token: 'fixture', expires_at: expires, expires_in: 86400, token_type: 'bearer', user }, showOpening, day });
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript',
    body: 'window.SUPER_DAY_CONFIG={supabaseUrl:"https://reminder-test.supabase.co",supabaseAnonKey:"fixture"};' }));
  await page.route('https://reminder-test.supabase.co/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/auth/v1/user') return route.fulfill({ json: user });
    if (path === '/rest/v1/profiles') return route.fulfill({ json: [{ timezone: 'Asia/Tokyo' }] });
    if (path.endsWith('/load_calendar_events')) return route.fulfill({ json: { revision: remote.revision, items: remote.items } });
    if (path.endsWith('/confirm_calendar_in_app_reminders')) {
      const body = route.request().postDataJSON();
      remote.calls.push(body);
      if (remote.fail) return route.fulfill({ status: 503, json: { message: 'Unavailable' } });
      const confirmed = remote.items.filter(item => !item.removed &&
        body.p_events.some(requested => requested.id === item.id && requested.version === item.reminderVersion));
      for (const item of confirmed) {
        if (body.p_day) item.dailySeenOn = body.p_day;
        else item.upcomingSeen = true;
      }
      return route.fulfill({ json: confirmed.map(item => item.id) });
    }
    if (path.startsWith('/functions/')) remote.pushRequests++;
    return route.fulfill({ json: [] });
  });
  await page.goto('./?view=' + view);
}

async function reopen(page, time) {
  await page.evaluate(() => window.setAppHidden(true));
  if (time) await page.clock.setFixedTime(instant(time));
  await page.evaluate(() => window.setAppHidden(false));
}

test('opens after the daily photo and saves only the displayed events to the account', async ({ page, browser }, info) => {
  const remote = { revision: randomUUID(), calls: [], pushRequests: 0, items: [
    { ...event('trip', 'Về quê', '09:00'), location: 'Ga Hà Nội', note: 'Mang theo vé.' },
    event('all-day', 'Gửi thiệp', ''), event('walk', 'Đi bộ', '06:00'), event('later', 'Lịch ngày sau', '10:00', '2026-12-04'),
  ] };
  await visit(page, remote, '07:45', { showOpening: true });
  await expect(page.getByRole('button', { name: 'Mở Hôm nay' })).toBeVisible();
  await expect(daily(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Mở Hôm nay' }).click();
  await expect(daily(page).locator('li strong')).toHaveText(['Đi bộ', 'Về quê', 'Gửi thiệp']);
  await expect(daily(page)).toContainText('11:00');
  await expect(daily(page)).toContainText('Ga Hà Nội');
  await expect(daily(page)).toContainText('Mang theo vé.');
  await expect(daily(page)).toContainText('Cả ngày');
  expect(await page.locator('.page-today main').evaluate(main =>
    !!(main.querySelector('[data-calendar-reminders]').compareDocumentPosition(main.querySelector('.priorities')) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  await page.screenshot({ path: info.outputPath('daily-iphone.png') });

  await daily(page).getByRole('button', { name: 'Đóng lịch hôm nay' }).click();
  await page.getByRole('button', { name: 'Giai đoạn', exact: true }).click();
  await page.getByRole('button', { name: 'Hôm nay', exact: true }).click();
  await expect(daily(page)).toHaveCount(0);
  expect(remote.calls).toHaveLength(0);
  await reopen(page);
  await expect(daily(page)).toHaveCount(1);
  await daily(page).getByRole('button', { name: 'Đóng lịch hôm nay' }).click();
  await page.reload();
  await daily(page).getByRole('button', { name: 'Xác nhận lịch hôm nay' }).click();
  await expect(daily(page)).toHaveCount(0);
  expect(remote.calls).toHaveLength(1);
  expect(remote.calls[0].p_day).toBe(day);
  expect(remote.calls[0].p_events.map(item => item.id)).toEqual(['walk', 'trip', 'all-day']);
  expect(remote.pushRequests).toBe(0);

  const other = await browser.newContext({ baseURL: info.project.use.baseURL, serviceWorkers: 'block' });
  try {
    const second = await other.newPage();
    await visit(second, remote, '07:45');
    await expect(second.getByRole('region', { name: 'Lịch trình hôm nay' })).toContainText('Về quê');
    await expect(daily(second)).toHaveCount(0);
  } finally { await other.close(); }
});

test('reminds from 08:00 through 08:59 after dismissal and stops at 09:00', async ({ page }, info) => {
  const trip = { ...event('trip', 'Về quê', '09:00'), dailySeenOn: day };
  const also = event('also', 'Gặp gia đình', '09:00');
  const remote = { revision: randomUUID(), items: [trip, also, event('untimed', 'Cả ngày ở quê', '')], calls: [], pushRequests: 0 };
  await visit(page, remote, '07:59');
  await expect(daily(page).locator('li strong')).toHaveText(['Gặp gia đình', 'Cả ngày ở quê']);
  await expect(upcoming(page)).toHaveCount(0);
  await reopen(page, '08:00');
  await expect(upcoming(page).locator('li strong')).toHaveText(['Gặp gia đình', 'Về quê']);
  await expect(daily(page).locator('li strong')).toHaveText(['Cả ngày ở quê']);
  await page.screenshot({ path: info.outputPath('upcoming-iphone.png') });
  for (const time of ['08:15', '08:30', '08:59']) {
    await upcoming(page).getByRole('button', { name: 'Đóng nhắc lịch sắp diễn ra' }).click();
    await expect(upcoming(page)).toHaveCount(0);
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(upcoming(page)).toHaveCount(0);
    await reopen(page, time);
    await expect(upcoming(page)).toContainText('Về quê');
  }
  expect(remote.calls).toHaveLength(0);
  await reopen(page, '09:00');
  await expect(upcoming(page)).toHaveCount(0);
  await expect(daily(page).locator('li strong')).toHaveText(['Gặp gia đình', 'Cả ngày ở quê']);
});

test('upcoming confirmation survives reload and a second device, while a new schedule is eligible', async ({ page, browser }, info) => {
  const remote = { revision: randomUUID(), items: [event('trip', 'Về quê', '09:00')], calls: [], pushRequests: 0, fail: true };
  await visit(page, remote, '08:30', { view: 'journey' });
  await upcoming(page).getByRole('button', { name: 'Xác nhận nhắc lịch sắp diễn ra' }).click();
  await expect(page.getByRole('status')).toContainText('Chưa lưu được xác nhận lịch');
  await expect(upcoming(page)).toBeVisible();
  remote.fail = false;
  await upcoming(page).getByRole('button', { name: 'Xác nhận nhắc lịch sắp diễn ra' }).click();
  await expect(upcoming(page)).toHaveCount(0);
  expect(remote.calls.at(-1).p_day).toBeNull();
  expect(remote.items[0].dailySeenOn).toBeNull();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Hành trình' })).toBeVisible();
  await expect(upcoming(page)).toHaveCount(0);

  const other = await browser.newContext({ baseURL: info.project.use.baseURL, serviceWorkers: 'block' });
  try {
    const second = await other.newPage();
    await visit(second, remote, '08:45');
    await expect(second.getByRole('region', { name: 'Lịch trình hôm nay' })).toContainText('Về quê');
    await expect(upcoming(second)).toHaveCount(0);
    await expect(daily(second)).toHaveCount(0);

    remote.items = [event('trip', 'Về quê', '09:30')];
    await reopen(second, '08:45');
    await expect(upcoming(second)).toContainText('11:30');
    remote.items[0].removed = true;
    await reopen(second);
    await expect(upcoming(second)).toHaveCount(0);
    await expect(daily(second)).toHaveCount(0);
  } finally { await other.close(); }
});
