import { expect, test } from './existing-app.mjs';

const voiceButton = page => page.getByRole('button', { name: 'Nhập ý tưởng bằng giọng nói' });
const recorder = page => page.getByRole('dialog', { name: 'Ghi âm ý tưởng' });
const body = 'Tôi muốn hướng dẫn người kinh doanh xây dựng thương hiệu cá nhân. Ví dụ, mỗi tuần họ có thể chia sẻ một bài học từ việc phục vụ khách hàng.';
const aiTitle = 'Xây dựng thương hiệu cá nhân cho người kinh doanh';

async function enableRecorder(page) {
  const user = { id: '00000000-0000-4000-8000-000000000079', aud: 'authenticated', role: 'authenticated', email: 'owner@example.test', user_metadata: {}, app_metadata: {} };
  const expiry = Math.floor(Date.now() / 1000) + 3600;
  const token = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub: user.id, exp: expiry })).toString('base64url'), 'fixture'].join('.');
  await page.addInitScript(session => {
    localStorage.setItem('super-day-auth', JSON.stringify(session));
    window.recordingEvents = [];
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: {
      getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }),
    } });
    window.MediaRecorder = class {
      static isTypeSupported(type) { return type === 'audio/mp4'; }
      constructor(_stream, { mimeType }) { this.mimeType = mimeType; this.state = 'inactive'; }
      start() { this.state = 'recording'; window.recordingEvents.push('start'); }
      pause() { this.state = 'paused'; window.recordingEvents.push('pause'); }
      resume() { this.state = 'recording'; window.recordingEvents.push('resume'); }
      stop() {
        window.recordingEvents.push('stop');
        this.state = 'inactive';
        queueMicrotask(() => {
          this.ondataavailable({ data: new Blob(['audio fixture'], { type: this.mimeType }) });
          this.onstop();
        });
      }
    };
  }, { access_token: token, refresh_token: 'fixture', expires_at: expiry, expires_in: 3600, token_type: 'bearer', user });
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG={supabaseUrl:"https://idea-test.supabase.co",supabaseAnonKey:"fixture-anon",voiceApiUrl:"https://voice-test.example"};' }));
  await page.route('https://idea-test.supabase.co/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/auth/v1/user') return route.fulfill({ json: user });
    if (path === '/rest/v1/profiles') return route.fulfill({ json: [{ timezone: 'Asia/Ho_Chi_Minh' }] });
    return route.fulfill({ json: [] });
  });
  return token;
}

test('Idea mic opens the dedicated recorder, pauses without uploading, retries and autosaves once', async ({ page, browserName }) => {
  const token = await enableRecorder(page);
  const recorderUI = recorder(page);
  let transcriptions = 0, titles = 0;
  await page.route('https://voice-test.example/api/voice/**', route => {
    const request = route.request();
    const operation = new URL(request.url()).pathname.split('/').at(-1);
    expect(request.headers().authorization).toBe('Bearer ' + token);
    if (operation === 'transcribe') {
      expect(request.headers()['content-type']).toBe('audio/mp4');
      if (browserName === 'chromium') expect(request.postData()).toBe('audio fixture');
      return ++transcriptions === 1
        ? route.fulfill({ status: 503, json: { error: 'Chưa chép được âm thanh.' } })
        : route.fulfill({ json: { original: body } });
    }
    expect(operation).toBe('title');
    expect(request.postDataJSON()).toEqual({ original: body, purpose: 'idea' });
    return ++titles === 1
      ? route.fulfill({ status: 503, json: { error: 'Chưa tạo được tiêu đề.' } })
      : route.fulfill({ json: { title: aiTitle, purpose: 'idea' } });
  });
  await page.goto('./?view=ideas');
  await expect(page.locator('[data-sync-status]')).toHaveText('Đã đồng bộ');
  await page.getByRole('searchbox', { name: 'Tìm ý tưởng' }).fill('Một từ khóa không trùng');
  await page.getByRole('searchbox', { name: 'Tìm ý tưởng' }).blur();
  await voiceButton(page).click();
  await expect(recorderUI).toHaveAttribute('data-phase', 'recording');
  await expect(page.locator('[data-workspace-form=ideas]')).toHaveCount(0);
  await expect(recorderUI.getByLabel('Thời gian ghi âm')).toBeVisible();
  await recorderUI.getByRole('button', { name: 'Tạm dừng' }).click();
  await expect(recorderUI).toHaveAttribute('data-phase', 'paused');
  expect(transcriptions).toBe(0);
  await recorderUI.getByRole('button', { name: 'Tiếp tục' }).click();
  await expect(recorderUI).toHaveAttribute('data-phase', 'recording');
  await recorderUI.getByRole('button', { name: 'Gửi bản ghi' }).evaluate(button => { button.click(); button.click(); });
  await expect(recorderUI.getByRole('status')).toContainText('Chưa chép được âm thanh');
  await page.keyboard.press('Escape');
  await expect(recorderUI).toBeVisible();
  await expect(page.locator('.idea-card')).toHaveCount(0);

  await recorderUI.getByRole('button', { name: 'Thử lại' }).click();
  await expect(recorderUI.getByRole('status')).toContainText('Chưa tạo được tiêu đề');
  await expect(page.locator('.idea-card')).toHaveCount(0);
  await recorderUI.getByRole('button', { name: 'Thử lại' }).click();
  await expect(recorderUI).toHaveCount(0);
  await expect(page.getByRole('searchbox', { name: 'Tìm ý tưởng' })).toHaveValue('');
  await expect(page.locator('.idea-card')).toHaveCount(1);
  await expect(page.locator('.idea-card strong')).toHaveText(aiTitle);
  expect(await page.evaluate(() => window.recordingEvents)).toEqual(['start', 'pause', 'resume', 'stop']);
  expect({ transcriptions, titles }).toEqual({ transcriptions: 2, titles: 2 });
  await page.reload();
  await expect(page.locator('.idea-card')).toHaveCount(1);
  await page.locator('.idea-link').click();
  await expect(page.getByLabel('Nội dung', { exact: true })).toHaveValue(body);
});

test('Voice cancellation sends nothing and leaves the mobile navigation in place', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await enableRecorder(page);
  let requests = 0;
  await page.route('https://voice-test.example/api/voice/**', route => { requests++; return route.abort(); });
  await page.goto('./?view=ideas');
  await expect(page.locator('[data-sync-status]')).toHaveText('Đã đồng bộ');
  const nav = page.locator('.sidebar');
  await expect.poll(() => nav.boundingBox()).not.toBeNull();
  const initial = await nav.boundingBox();
  await voiceButton(page).click();
  await expect(recorder(page)).toHaveAttribute('data-phase', 'recording');
  await recorder(page).getByRole('button', { name: 'Xóa bản ghi' }).click();
  await expect(recorder(page)).toHaveCount(0);
  await expect(page.locator('.idea-card')).toHaveCount(0);
  expect(await nav.boundingBox()).toEqual(initial);
  expect(requests).toBe(0);
});

test('Roadmap voice appends multiple stages, then one more, and replacement only after review', async ({ page }) => {
  await enableRecorder(page);
  const original = 'Đầu tiên nghiên cứu thị trường. Sau đó xây dựng sản phẩm.';
  const phases = [{ title: 'Nghiên cứu thị trường', note: 'Đầu tiên nghiên cứu thị trường.' },
    { title: 'Xây dựng sản phẩm', note: 'Sau đó xây dựng sản phẩm.' }];
  let call = 0;
  await page.route('https://voice-test.example/api/voice/**', async route => {
    const request = route.request();
    if (request.url().endsWith('/transcribe')) return route.fulfill({ json: { original } });
    expect(new URL(request.url()).pathname).toBe('/api/voice/title');
    expect(request.postDataJSON()).toEqual({ original, purpose: 'roadmap' });
    call++;
    return route.fulfill({ json: call === 1 ? { purpose: 'roadmap', status: 'ready', intent: 'append', phases } :
      call === 2 ? { purpose: 'roadmap', status: 'ready', intent: 'append', phases: [{ title: 'Mở rộng', note: 'Nội dung mở rộng' }] } :
      { purpose: 'roadmap', status: 'review', intent: 'replace', phases: [] } });
  });
  await page.goto('./?view=phases');
  await expect(page.locator('[data-sync-status]')).toHaveText('Đã đồng bộ');
  const roadmap = page.getByRole('dialog', { name: 'Ghi âm lộ trình' });
  const record = async () => {
    await page.getByRole('button', { name: 'Ghi âm lộ trình' }).click();
    await expect(roadmap).toHaveAttribute('data-phase', 'recording');
    await roadmap.getByRole('button', { name: 'Gửi bản ghi' }).click();
  };
  await record();
  await expect(page.locator('.roadmap h2')).toHaveText(phases.map(phase => phase.title));
  await record();
  await expect(page.locator('.roadmap h2')).toHaveText([...phases.map(phase => phase.title), 'Mở rộng']);
  await record();
  await expect(roadmap.getByRole('heading', { name: 'Xem lại lộ trình' })).toBeVisible();
  await expect(roadmap.getByLabel('Nội dung')).toHaveValue(original);
  await expect(page.locator('.roadmap h2')).toHaveCount(3);
  await expect(roadmap.getByRole('button', { name: 'Thêm vào cuối lộ trình' })).toBeVisible();
  await roadmap.getByLabel('Tiêu đề').fill('Lộ trình đã xem lại');
  await roadmap.getByRole('checkbox', { name: 'Xác nhận thay thế toàn bộ lộ trình hiện tại' }).check();
  await roadmap.getByRole('button', { name: 'Thay thế lộ trình' }).click();
  await expect(page.locator('.roadmap h2')).toHaveText(['Lộ trình đã xem lại']);
  await expect(page.locator('.roadmap .workspace-description')).toHaveText(original);
});

test('Manual editor restores the scroll position and navigation after keyboard, close and save', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    const ideas = Array.from({ length: 30 }, (_, i) => ({ id: 'old-' + i, title: 'Bản ghi ' + i, note: 'Nội dung đã lưu.' }));
    if (!localStorage.getItem('super-day:workspace:v1:demo')) localStorage.setItem('super-day:workspace:v1:demo', JSON.stringify({ ideas }));
    const viewport = window.visualViewport;
    let normal;
    window.useFakeKeyboard = open => {
      normal ??= viewport.height;
      Object.defineProperty(viewport, 'height', { configurable: true, value: normal - (open ? 300 : 0) });
      viewport.dispatchEvent(new Event('resize'));
    };
  });
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG={};' }));
  await page.goto('./?view=ideas');
  const dialog = page.locator('#dialog');
  const nav = page.locator('.sidebar');
  const bounds = await nav.boundingBox();
  const add = page.getByRole('button', { name: 'Thêm ý tưởng' });
  await add.click();
  await dialog.getByRole('button', { name: 'Đóng' }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => nav.boundingBox()).toEqual(bounds);

  const existing = page.getByRole('button', { name: /^Bản ghi 12\b/ });
  await expect.poll(() => page.locator('html.idea-editor-open').count()).toBe(0);
  await page.evaluate(() => window.scrollTo({ top: 900, behavior: 'instant' }));
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
  const scroll = await page.evaluate(() => scrollY);
  await existing.click();
  await dialog.getByLabel('Nội dung', { exact: true }).focus();
  await page.evaluate(() => window.useFakeKeyboard(true));
  await expect(dialog).toHaveAttribute('data-keyboard', '');
  await dialog.getByRole('button', { name: 'Đóng' }).click();
  await page.evaluate(() => window.useFakeKeyboard(false));
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(scroll);
  await expect.poll(() => nav.boundingBox()).toEqual(bounds);

  await existing.click();
  await dialog.getByLabel('Nội dung', { exact: true }).fill('Nội dung sau khi sửa.');
  await dialog.getByRole('button', { name: 'Lưu ý tưởng' }).click();
  await expect(dialog).toBeHidden();
  await expect(existing).toContainText('Nội dung sau khi sửa.');
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(scroll);
  await expect.poll(() => nav.boundingBox()).toEqual(bounds);
});
