import { expect, test } from './existing-app.mjs';

// Super Day phải gọi máy chủ giọng nói riêng của mình, không còn mượn máy chủ Render của Super-Content.
const OWN_SERVER = 'https://super-day-voice.quangminh-dlus.workers.dev';
const body = 'Tôi muốn hướng dẫn người kinh doanh xây dựng thương hiệu cá nhân.';
const aiTitle = 'Xây dựng thương hiệu cá nhân cho người kinh doanh';
const shots = process.env.SHOTS_DIR;

async function setup(page) {
  const user = { id: '00000000-0000-4000-8000-000000000081', aud: 'authenticated', role: 'authenticated', email: 'owner@example.test', user_metadata: {}, app_metadata: {} };
  const expiry = Math.floor(Date.now() / 1000) + 3600;
  const token = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub: user.id, exp: expiry })).toString('base64url'), 'fixture'].join('.');
  await page.addInitScript(session => {
    localStorage.setItem('super-day-auth', JSON.stringify(session));
    for (const offset of [-86400000, 0, 86400000]) {
      const date = new Date(Date.now() + offset).toISOString().slice(0, 10);
      localStorage.setItem(`super-day:opening:v1:account:${session.user.id}:${date}`, '1');
    }
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }) } });
    window.MediaRecorder = class {
      static isTypeSupported(type) { return type === 'audio/mp4'; }
      constructor(_stream, { mimeType }) { this.mimeType = mimeType; this.state = 'inactive'; }
      start() { this.state = 'recording'; }
      pause() { this.state = 'paused'; }
      resume() { this.state = 'recording'; }
      requestData() {}
      stop() {
        this.state = 'inactive';
        queueMicrotask(() => { this.ondataavailable({ data: new Blob(['audio fixture'], { type: this.mimeType }) }); this.onstop(); });
      }
    };
  }, { access_token: token, refresh_token: 'fixture', expires_at: expiry, expires_in: 3600, token_type: 'bearer', user });
  // Không đặt voiceApiUrl: ứng dụng phải dùng địa chỉ mặc định của chính nó.
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG={supabaseUrl:"https://endpoint-test.supabase.co",supabaseAnonKey:"fixture-anon"};' }));
  const workspace = new Map();
  await page.route('https://endpoint-test.supabase.co/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/auth/v1/user') return route.fulfill({ json: user });
    if (url.pathname === '/rest/v1/profiles') return route.fulfill({ json: [{ timezone: 'Asia/Ho_Chi_Minh' }] });
    if (url.pathname === '/rest/v1/workspace_lists') { const row = workspace.get(url.searchParams.get('collection').slice(3)); return route.fulfill({ json: row ? [row] : [] }); }
    if (url.pathname === '/rest/v1/rpc/write_workspace_list') {
      const { p_items, p_collection } = route.request().postDataJSON();
      const revision = crypto.randomUUID(); workspace.set(p_collection, { items: p_items, revision });
      return route.fulfill({ json: revision });
    }
    return route.fulfill({ json: [] });
  });
  return token;
}

for (const [name, viewport] of [['may-tinh-1440x900', { width: 1440, height: 900 }], ['dien-thoai-390x844', { width: 390, height: 844 }]]) {
  test(`Ghi âm ý tưởng gọi máy chủ giọng nói riêng của Super Day (${name})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const token = await setup(page);
    const calls = [];
    page.on('request', request => { if (request.url().includes('onrender.com')) calls.push('RENDER ' + request.url()); });
    await page.route(`${OWN_SERVER}/api/voice/**`, route => {
      const request = route.request();
      const operation = new URL(request.url()).pathname.split('/').at(-1);
      calls.push(operation);
      expect(request.headers().authorization).toBe('Bearer ' + token);
      return operation === 'transcribe' ? route.fulfill({ json: { original: body } }) : route.fulfill({ json: { title: aiTitle, purpose: 'idea' } });
    });
    await page.goto('./?view=ideas');
    await expect(page.locator('[data-sync-status]')).toHaveText('Đã đồng bộ');
    await page.getByRole('button', { name: 'Nhập ý tưởng bằng giọng nói' }).click();
    const recorder = page.getByRole('dialog', { name: 'Ghi âm ý tưởng' });
    await expect(recorder).toHaveAttribute('data-phase', 'recording');
    if (shots) await page.screenshot({ path: `${shots}/${name}-1-dang-ghi-am.png` });
    await recorder.getByRole('button', { name: 'Gửi bản ghi' }).click();
    await expect(recorder).toHaveCount(0);
    await expect(page.locator('.idea-card strong')).toHaveText(aiTitle);
    if (shots) await page.screenshot({ path: `${shots}/${name}-2-ket-qua.png` });
    expect(calls).toEqual(['transcribe', 'title']);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}
