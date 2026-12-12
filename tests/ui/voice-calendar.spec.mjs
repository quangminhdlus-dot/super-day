import { randomUUID } from 'node:crypto';
import { expect, test } from './existing-app.mjs';

test.use({ viewport: { width: 440, height: 956 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
const owner = '00000000-0000-4000-8000-000000000079';
const transcript = '19 giờ ngày mùng 3 tháng 12 năm 2026 có cuộc hẹn đi ăn tối.';
const event = { title:'Cuộc hẹn đi ăn tối', date:'2026-12-03', time:'19:00', timezone:'Asia/Ho_Chi_Minh', location:'', note:'' };

async function sessionFor(page, remote, { failAnalysis = false, needsTime = false } = {}) {
  const user = { id: owner, aud: 'authenticated', role: 'authenticated', email: 'calendar@example.test', user_metadata: {}, app_metadata: {} };
  const clock = new Date('2026-12-03T08:00:00Z');
  const expiration = Math.floor(+clock / 1000) + 3 * 86400;
  const token = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub: owner, exp: expiration })).toString('base64url'), 'fixture'].join('.');
  await page.clock.setFixedTime(clock);
  await page.addInitScript(session => {
    localStorage.setItem('super-day-auth', JSON.stringify(session));
    localStorage.setItem('super-day:opening:v1:account:' + session.user.id + ':2026-12-03', '1');
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }) } });
    window.MediaRecorder = class {
      static isTypeSupported(type) { return type === 'audio/mp4'; }
      constructor(_stream, { mimeType }) { this.mimeType = mimeType; this.state = 'inactive'; }
      start() { this.state = 'recording'; }
      pause() { this.state = 'paused'; }
      resume() { this.state = 'recording'; }
      requestData() { this.ondataavailable({ data: new Blob(['chunk'], { type: this.mimeType }) }); }
      stop() { this.state = 'inactive'; queueMicrotask(() => {
        this.ondataavailable({ data: new Blob(['audio'], { type: this.mimeType }) }); this.onstop();
      }); }
    };
  }, { access_token: token, refresh_token: 'fixture', expires_at: expiration, expires_in: 3600, token_type: 'bearer', user });
  await page.route('**/config.js', route => route.fulfill({ contentType:'text/javascript', body:'window.SUPER_DAY_CONFIG={supabaseUrl:"https://calendar-test.supabase.co",supabaseAnonKey:"fixture",voiceApiUrl:"https://calendar-voice.example"};' }));
  await page.route('https://calendar-test.supabase.co/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/auth/v1/user') return route.fulfill({ json: user });
    if (path === '/rest/v1/profiles') return route.fulfill({ json: [{ timezone: 'Asia/Ho_Chi_Minh' }] });
    if (path.endsWith('/load_calendar_events')) {
      expect(route.request().postDataJSON().p_owner).toBe(owner);
      return route.fulfill({ json: { revision: remote.revision, items: remote.items } });
    }
    if (path.endsWith('/write_calendar_events')) {
      const { p_owner, p_revision, p_items } = route.request().postDataJSON();
      expect(p_owner).toBe(owner);
      if (p_revision !== remote.revision) return route.fulfill({ status:409, json:{ code:'40001' } });
      remote.revision = randomUUID();
      remote.items = p_items.map(item => ({ ...item, startAt: item.time ? `${item.date}T${item.time}:00+07:00` : null,
        pushStatus: item.removed || !item.time ? [] : [60,15].map(offset => ({ offset, status:'scheduled', at:'2026-12-03T11:45:00Z' })) }));
      return route.fulfill({ json: remote.revision });
    }
    if (path === '/functions/v1/reminders') return route.fulfill({ json: { accepted: true } });
    return route.fulfill({ json: [] });
  });
  const counts = { transcribe: 0, analysis: 0 };
  await page.route('https://calendar-voice.example/health', route => route.fulfill({ json: { status: 'ok' } }));
  await page.route('https://calendar-voice.example/api/voice/**', route => {
    const req = route.request();
    expect(req.headers().authorization).toBe('Bearer ' + token);
    if (req.url().endsWith('/transcribe')) {
      expect(req.headers()['content-type']).toBe('audio/mp4');
      counts.transcribe++;
      return route.fulfill({ json:{ original:transcript } });
    }
    expect(req.url()).toMatch(/\/calendar_event$/);
    expect(req.postDataJSON()).toEqual({ original:transcript, timezone:event.timezone });
    if (++counts.analysis === 1 && failAnalysis) return route.fulfill({ status:503, json:{ error:'Không nhận được kết quả phân tích.' } });
    return route.fulfill({ json:{ purpose:'calendar_event', status:needsTime ? 'review' : 'ready', issue:needsTime ? 'missing' : '',
      event: { ...event, time:needsTime ? '' : event.time } } });
  });
  return counts;
}

test('calendar launches directly into recording, retries without recording again, then syncs edits and deletion', async ({ page, browser }, info) => {
  const remote = { items:[], revision:null };
  const counts = await sessionFor(page, remote, { failAnalysis:true });
  await page.goto('./?view=journey');
  const mic = page.getByRole('button', { name:'Ghi âm lịch trình' });
  await expect(mic).toHaveCount(0);
  await page.getByRole('button', { name:'Lịch', exact:true }).click();
  await page.getByRole('button', { name:'Thêm lịch trình' }).click();
  await expect(page.getByRole('dialog', { name:'Thêm lịch trình' })).toBeVisible();
  await page.getByRole('button', { name:'Đóng', exact:true }).click();
  await mic.click();
  const modal = page.getByRole('dialog', { name:'Ghi âm lịch trình' });
  await expect(modal).toHaveAttribute('data-phase','recording');
  await modal.getByRole('button', { name:'Tạm dừng' }).click();
  await expect(modal).toHaveAttribute('data-phase','paused');
  await modal.getByRole('button', { name:'Tiếp tục' }).click();
  await modal.getByRole('button', { name:'Gửi bản ghi' }).click();
  await expect(modal.getByRole('status')).toContainText('Không nhận được kết quả phân tích.');
  expect(counts).toEqual({ transcribe:1, analysis:1 });
  await modal.getByRole('button', { name:'Thử lại' }).click();
  await expect(modal).toBeHidden();
  await expect(page.locator('.agenda')).toContainText('Cuộc hẹn đi ăn tối');
  await expect(page.locator('.agenda')).toContainText('Đã lên lịch nhắc trước 60 phút và 15 phút.');
  expect(counts).toEqual({ transcribe:1, analysis:2 });
  expect(remote.items).toHaveLength(1);
  const desktop = await browser.newContext({ baseURL:info.project.use.baseURL, serviceWorkers:'block' });
  try {
    const other = await desktop.newPage();
    await sessionFor(other, remote);
    await other.goto('./?view=today');
    await expect(other.getByRole('region', { name:'Lịch trình hôm nay' })).toContainText(event.title);
    await other.goto('./?view=journey&panel=calendar');
    await other.getByRole('button', { name:/Cuộc hẹn đi ăn tối/ }).click();
    await other.getByLabel('Giờ Việt Nam').fill('20:00');
    await other.getByRole('button', { name:'Lưu', exact:true }).click();
    await expect.poll(() => remote.items[0]?.time).toBe('20:00');
    await page.reload();
    await expect(page.locator('.agenda')).toContainText('20:00');
    await other.getByRole('button', { name:/Cuộc hẹn đi ăn tối/ }).click();
    await other.getByRole('button', { name:'Xóa', exact:true }).click();
    await other.getByRole('dialog').getByRole('button', { name:'Xóa', exact:true }).click();
    await expect.poll(() => remote.items[0]?.removed).toBe(true);
    await page.reload();
    await expect(page.locator('.agenda')).not.toContainText(event.title);
  } finally { await desktop.close(); }
});

test('calendar asks only for the missing time and saves after confirmation', async ({ page }) => {
  const remote = { items:[], revision:null };
  await sessionFor(page, remote, { needsTime:true });
  await page.goto('./?view=journey&panel=calendar');
  await page.getByRole('button', { name:'Ghi âm lịch trình' }).click();
  const modal = page.getByRole('dialog', { name:'Ghi âm lịch trình' });
  await modal.getByRole('button', { name:'Gửi bản ghi' }).click();
  await expect(modal).toHaveAttribute('data-phase','review');
  await expect(modal.locator('input')).toHaveCount(1);
  expect(remote.items).toHaveLength(0);
  await modal.getByLabel('Giờ').fill('19:00');
  await modal.getByRole('button', { name:'Xác nhận và lưu' }).click();
  await expect(modal).toBeHidden();
  expect(remote.items[0]?.time).toBe('19:00');
});

test('Today displays only the account-day events in time order and refreshes the next day', async ({ page }) => {
  const remote = { revision:randomUUID(), items:[
    { ...event, id:'late', startAt:'2026-12-03T12:00:00Z', location:'Hà Nội', note:'Đặt bàn trước.' },
    { ...event, id:'early', title:'Đi bộ', time:'07:00', startAt:'2026-12-03T00:00:00Z' },
    { ...event, id:'tomorrow', title:'Lịch ngày sau', startAt:'2026-12-04T00:00:00Z' },
  ] };
  await sessionFor(page, remote);
  await page.goto('./?view=today');
  const today = page.getByRole('region', { name:'Lịch trình hôm nay' });
  await expect(today.locator('li strong')).toHaveText(['Đi bộ', event.title]);
  await expect(today).toContainText('Hà Nội');
  await expect(today).toContainText('Đặt bàn trước.');
  await expect(page.getByRole('region', { name:'Việc số 1 và việc nhỏ' })).toBeVisible();
  await page.evaluate(account => localStorage.setItem('super-day:opening:v1:account:' + account + ':2026-12-04', '1'), owner);
  await page.clock.setFixedTime(new Date('2026-12-03T18:00:00Z'));
  await page.reload();
  await expect(today.locator('li strong')).toHaveText(['Lịch ngày sau']);
});
