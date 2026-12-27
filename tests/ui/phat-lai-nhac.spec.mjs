import { expect, test } from './existing-app.mjs';

// Phát lại nhạc sau khi ghi âm (27/12/2026). Máy thử không có iPhone, nên ở đây chỉ kiểm phần của Super Day:
// đúng một lần gọi Bark, đúng lúc, sau khi micro đã tắt. Phần Phím tắt bắt thông báo của Bark phải thử trên iPhone thật.
const KEY = 'TestKeyTestKeyTestKey1';
const USER = '00000000-0000-4000-8000-000000000001';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Mobile/15E148 Safari/604.1';
const recorder = page => page.locator('.voice-recorder-dialog');
const musicButton = page => recorder(page).getByRole('button', { name: 'Phát lại nhạc sau khi ghi' });
const events = page => page.evaluate(() => window.musicEvents);

async function open(page, { linked = true, on = false, installed = true, micError = '', bark = 200, view = 'notes' } = {}) {
  const user = { id: USER, aud: 'authenticated', role: 'authenticated', email: 'owner@example.test', user_metadata: {}, app_metadata: {} };
  const expiry = Math.floor(Date.now() / 1000) + 3600;
  const token = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub: USER, exp: expiry })).toString('base64url'), 'fixture'].join('.');
  await page.addInitScript(({ session, key, on, installed, micError }) => {
    localStorage.setItem('super-day-auth', JSON.stringify(session));
    if (key) localStorage.setItem('super-day:bark:v1', key);
    if (on) localStorage.setItem('super-day:music-resume:v1', 'on');
    window.musicEvents = [];
    Object.defineProperty(navigator, 'standalone', { configurable: true, value: installed });
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => {
      if (micError) throw new DOMException('Denied', micError);
      window.musicEvents.push('mic-on');
      const track = Object.assign(new EventTarget(), { muted: false, stop() { window.musicEvents.push('mic-off'); } });
      window.muteMic = muted => { track.muted = muted; track.dispatchEvent(new Event(muted ? 'mute' : 'unmute')); };
      return { getTracks: () => [track] };
    } } });
    window.MediaRecorder = class {
      static isTypeSupported(type) { return type === 'audio/mp4'; }
      constructor(_stream, { mimeType }) { this.mimeType = mimeType; this.state = 'inactive'; }
      start() { this.state = 'recording'; }
      pause() { this.state = 'paused'; }
      resume() { this.state = 'recording'; }
      requestData() {}
      stop() { this.state = 'inactive'; queueMicrotask(() => { this.ondataavailable({ data: new Blob(['audio'], { type: this.mimeType }) }); this.onstop(); }); }
    };
  }, { key: linked ? KEY : '', on, installed, micError, session: { access_token: token, refresh_token: 'fixture', expires_at: expiry, expires_in: 3600, token_type: 'bearer', user } });
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG={supabaseUrl:"https://notes-test.supabase.co",supabaseAnonKey:"fixture-anon",voiceApiUrl:"https://voice-test.example"};' }));
  await page.route('https://api.day.app/**', async route => {
    const url = new URL(route.request().url());
    expect(url.pathname).toBe(`/${KEY}/${encodeURIComponent('Ghi xong')}/${encodeURIComponent('Phát lại nhạc')}`);
    expect(url.searchParams.get('sound')).toBe('silence');
    await page.evaluate(() => window.musicEvents.push('bark'));
    if (bark === 'offline') return route.abort();
    return route.fulfill({ status: bark, headers: { 'access-control-allow-origin': '*' }, json: { code: bark } });
  });
  await page.route('https://voice-test.example/**', route => route.fulfill({ json: { original: 'Một câu ghi thử', polished: 'Một câu ghi thử.' } }));
  await page.route('https://notes-test.supabase.co/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/auth/v1/user') return route.fulfill({ json: user });
    if (path === '/rest/v1/profiles') return route.fulfill({ json: [{ timezone: 'Asia/Ho_Chi_Minh' }] });
    if (path === '/rest/v1/rpc/save_note') return route.fulfill({ json: { user_id: USER, label: '', starred: false, read_on: null, deleted: false, ...route.request().postDataJSON().p_payload.patch, id: route.request().postDataJSON().p_payload.id } });
    return route.fulfill({ json: [] });
  });
  await page.goto(`./?view=${view}`);
  await expect(page.locator('[data-sync-status]')).toHaveText('Đã đồng bộ');
}
const mic = page => page.locator('#main, main').first().getByRole('button', { name: /ghi (âm|giọng)|giọng nói/i }).first();
const start = async page => { await mic(page).click(); await expect(recorder(page)).toHaveAttribute('data-phase', 'recording'); };
const finish = page => recorder(page).locator('[data-rv=send]').click();

for (const [name, viewport] of [['390', { width: 390, height: 844 }], ['320', { width: 320, height: 640 }], ['1440', { width: 1440, height: 900 }]]) {
  test.describe(name, () => {
    test.use({ viewport, userAgent: IPHONE, hasTouch: true });

    test('One Bark call after the mic is off', async ({ page }) => {
      await open(page);
      await start(page);
      await expect(musicButton(page)).toHaveAttribute('aria-pressed', 'false');
      const box = await musicButton(page).boundingBox(), frame = await recorder(page).boundingBox();
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      expect(box.x + box.width).toBeLessThanOrEqual(frame.x + frame.width);
      await musicButton(page).click();
      await expect(musicButton(page)).toHaveAttribute('aria-pressed', 'true');
      if (process.env.SHOT_DIR) await page.waitForTimeout(400), await page.screenshot({ path: `${process.env.SHOT_DIR}/ghi-am-${name}.png` });
      await finish(page);
      await expect.poll(() => events(page)).toEqual(['mic-on', 'mic-off', 'bark']);
      await expect(recorder(page)).toHaveCount(0);
      await page.waitForTimeout(700);
      expect(await events(page)).toEqual(['mic-on', 'mic-off', 'bark']);
    });

    test('Pasting the Bark link in Settings links it, turns it on and sends one try', async ({ page }) => {
      await open(page, { linked: false, view: 'settings' });
      const field = page.getByLabel('Phát lại nhạc sau khi ghi âm');
      await expect(field).toHaveAttribute('placeholder', 'Dán đường dẫn Bark');
      await field.scrollIntoViewIfNeeded();
      const box = await field.boundingBox();
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
      if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/cai-dat-${name}.png` });
      await field.fill(`https://api.day.app/${KEY}/Push%20content`);
      await expect(page.locator('#toast')).toContainText('Đã nối Bark và gửi thử');
      await expect(field).toHaveValue('');
      await expect(field).toHaveAttribute('placeholder', 'Đã nối Bark');
      expect(await events(page)).toEqual(['bark']);
      expect(await page.evaluate(() => [localStorage.getItem('super-day:bark:v1'), localStorage.getItem('super-day:music-resume:v1')])).toEqual([KEY, 'on']);
    });
  });
}

test.describe('rules', () => {
  test.use({ viewport: { width: 390, height: 844 }, userAgent: IPHONE, hasTouch: true });

  test('Off by default: recording sends nothing', async ({ page }) => {
    await open(page);
    await start(page); await finish(page);
    await expect(recorder(page)).toHaveCount(0);
    await page.waitForTimeout(900);
    expect(await events(page)).toEqual(['mic-on', 'mic-off']);
  });

  test('Several recordings in a row: each one resumes, and discarding resumes too', async ({ page }) => {
    await open(page, { on: true });
    for (let i = 1; i <= 3; i++) {
      await start(page);
      await expect(musicButton(page)).toHaveAttribute('aria-pressed', 'true');
      if (i === 3) await recorder(page).locator('[data-rv=discard]').click(); else await finish(page);
      await expect(recorder(page)).toHaveCount(0);
      await expect.poll(async () => (await events(page)).filter(e => e === 'bark').length).toBe(i);
    }
  });

  test('Recording again at once never plays music over the new recording', async ({ page }) => {
    await open(page, { on: true });
    await start(page);
    await page.evaluate(() => document.querySelector('.voice-recorder-dialog [data-rv=discard]').click());
    await expect(recorder(page)).toHaveCount(0, { timeout: 400 });
    await mic(page).evaluate(button => button.click());
    await expect(recorder(page)).toHaveAttribute('data-phase', 'recording');
    await page.waitForTimeout(900);
    expect(await events(page)).toEqual(['mic-on', 'mic-off', 'mic-on']);
    await finish(page);
    await expect.poll(async () => (await events(page)).filter(e => e === 'bark').length).toBe(1);
  });

  test('A new recording waits for the music that was just started, then opens the mic', async ({ page }) => {
    await open(page, { on: true });
    await start(page);
    await recorder(page).locator('[data-rv=discard]').click();
    await expect.poll(async () => (await events(page)).at(-1)).toBe('bark');
    const sent = Date.now();
    await mic(page).evaluate(button => button.click());
    await expect(recorder(page)).toHaveAttribute('data-phase', 'preparing');
    await expect.poll(async () => (await events(page)).at(-1), { intervals: [50] }).toBe('mic-on');
    expect(Date.now() - sent).toBeGreaterThan(1900);
    await expect(recorder(page)).toHaveAttribute('data-phase', 'recording');
  });

  test('Another app taking the mic pauses the recording, and it goes on by itself afterwards', async ({ page }) => {
    await open(page);
    await start(page);
    // Mất micro trong chớp mắt thì bỏ qua.
    await page.evaluate(() => { window.muteMic(true); window.muteMic(false); });
    await page.waitForTimeout(600);
    await expect(recorder(page)).toHaveAttribute('data-phase', 'recording');
    await page.evaluate(() => window.muteMic(true));
    await expect(recorder(page)).toHaveAttribute('data-phase', 'paused');
    await expect(recorder(page)).toContainText('Ứng dụng khác đang chiếm micro');
    if (process.env.SHOT_DIR) await page.waitForTimeout(400), await page.screenshot({ path: `${process.env.SHOT_DIR}/mat-micro.png` });
    await recorder(page).locator('[data-rv=pause]').click();
    await expect(recorder(page)).toHaveAttribute('data-phase', 'paused');
    await page.evaluate(() => window.muteMic(false));
    await expect(recorder(page)).toHaveAttribute('data-phase', 'recording');
    await expect(recorder(page)).not.toContainText('chiếm micro');
    // Mất micro lần nữa thì vẫn gửi được phần đã nói.
    await page.evaluate(() => window.muteMic(true));
    await expect(recorder(page)).toHaveAttribute('data-phase', 'paused');
    await finish(page);
    await expect(recorder(page)).toHaveCount(0);
    expect(await events(page)).toEqual(['mic-on', 'mic-off']);
  });

  test('A pause made by hand is never undone by the mic coming back', async ({ page }) => {
    await open(page);
    await start(page);
    await recorder(page).locator('[data-rv=pause]').click();
    await page.evaluate(() => window.muteMic(true));
    await page.waitForTimeout(600);
    await page.evaluate(() => window.muteMic(false));
    await expect(recorder(page)).toHaveAttribute('data-phase', 'paused');
  });

  test('Ten recordings in a row: every one is saved, one resume each', async ({ page }) => {
    test.setTimeout(110000);
    let saved = 0;
    page.on('request', request => { if (request.url().endsWith('/rpc/save_note')) saved++; });
    await open(page, { on: true });
    for (let i = 1; i <= 10; i++) { await start(page); await finish(page); await expect(recorder(page)).toHaveCount(0); }
    await expect.poll(async () => (await events(page)).filter(e => e === 'bark').length).toBe(10);
    const log = (await events(page));
    // Không lần phát nhạc nào rơi vào giữa lúc micro đang mở.
    expect(log).toEqual(Array.from({ length: 10 }, () => ['mic-on', 'mic-off', 'bark']).flat());
    expect(saved).toBeGreaterThanOrEqual(10);
  });

  test('A refused mic sends nothing', async ({ page }) => {
    await open(page, { on: true, micError: 'NotAllowedError' });
    await mic(page).click();
    await expect(recorder(page)).toHaveAttribute('data-phase', 'error');
    await page.waitForTimeout(900);
    expect(await events(page)).toEqual([]);
  });

  test('Without Bark the note stays off and says where to link it', async ({ page }) => {
    await open(page, { linked: false, on: true });
    await start(page);
    await musicButton(page).click();
    await expect(recorder(page)).toContainText('Hãy nối Bark trong Cài đặt trước.');
    await expect(musicButton(page)).toHaveAttribute('aria-pressed', 'false');
    await finish(page);
    await expect(recorder(page)).toHaveCount(0);
    await page.waitForTimeout(700);
    expect(await events(page)).toEqual(['mic-on', 'mic-off']);
  });

  test('A wrong link is refused and never replaces the working one', async ({ page }) => {
    await open(page, { view: 'settings', on: true, bark: 400 });
    const field = page.getByLabel('Phát lại nhạc sau khi ghi âm');
    await field.fill('https://example.com/abc');
    await field.blur();
    await expect(page.locator('#toast')).toContainText('chưa phải đường dẫn của Bark');
    expect(await events(page)).toEqual([]);
    await page.evaluate(() => localStorage.setItem('super-day:bark:v1', 'WorkingWorkingWorking1'));
    await field.fill(`curl "https://api.day.app/${KEY}/Hello"`);
    await expect(page.locator('#toast')).toContainText('Bark không nhận đường dẫn này');
    expect(await page.evaluate(() => localStorage.getItem('super-day:bark:v1'))).toBe('WorkingWorkingWorking1');
  });

  test('Typing the link by hand waits until it is finished', async ({ page }) => {
    await open(page, { linked: false, view: 'settings' });
    const field = page.getByLabel('Phát lại nhạc sau khi ghi âm');
    await field.pressSequentially(`https://api.day.app/${KEY}/`);
    expect(await events(page)).toEqual([]);
    await field.press('Enter');
    await expect(page.locator('#toast')).toContainText('Đã nối Bark');
    expect(await events(page)).toEqual(['bark']);
    expect(await page.evaluate(() => localStorage.getItem('super-day:bark:v1'))).toBe(KEY);
  });

  test('Bark being unreachable never disturbs the recording', async ({ page }) => {
    let saved = 0;
    page.on('request', request => { if (request.url().endsWith('/rpc/save_note')) saved++; });
    await open(page, { on: true, bark: 'offline' });
    await start(page); await finish(page);
    await expect(recorder(page)).toHaveCount(0);
    await expect.poll(async () => (await events(page)).at(-1)).toBe('bark');
    expect(saved).toBeGreaterThanOrEqual(1);
  });

  test('Hidden outside the installed iPhone app', async ({ page }) => {
    await open(page, { installed: false });
    await start(page);
    await expect(musicButton(page)).toHaveCount(0);
  });
});
