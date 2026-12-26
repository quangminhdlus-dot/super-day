import { expect, test } from './existing-app.mjs';

const voiceButton = page => page.getByRole('button', { name: 'Nhập ý tưởng bằng giọng nói' });
const recorder = page => page.getByRole('dialog', { name: 'Ghi âm ý tưởng' });
const body = 'Tôi muốn hướng dẫn người kinh doanh xây dựng thương hiệu cá nhân. Ví dụ, mỗi tuần họ có thể chia sẻ một bài học từ việc phục vụ khách hàng.';
const aiTitle = 'Xây dựng thương hiệu cá nhân cho người kinh doanh';

async function enableRecorder(page, { failSync = () => false } = {}) {
  const user = { id: '00000000-0000-4000-8000-000000000079', aud: 'authenticated', role: 'authenticated', email: 'owner@example.test', user_metadata: {}, app_metadata: {} };
  const expiry = Math.floor(Date.now() / 1000) + 3600;
  const token = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub: user.id, exp: expiry })).toString('base64url'), 'fixture'].join('.');
  await page.addInitScript(session => {
    localStorage.setItem('super-day-auth', JSON.stringify(session));
    for (const offset of [-86400000, 0, 86400000]) {
      const date = new Date(Date.now() + offset).toISOString().slice(0, 10);
      localStorage.setItem(`super-day:opening:v1:account:${session.user.id}:${date}`, '1');
    }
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
      requestData() { this.ondataavailable({ data: new Blob(['saved chunk, '], { type: this.mimeType }) }); }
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
  const workspace = new Map();
  await page.route('https://idea-test.supabase.co/**', route => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === '/auth/v1/user') return route.fulfill({ json: user });
    if (path === '/rest/v1/profiles') return route.fulfill({ json: [{ timezone: 'Asia/Ho_Chi_Minh' }] });
    if (path === '/rest/v1/workspace_lists') {
      const collection = url.searchParams.get('collection').slice(3);
      const row = workspace.get(collection);
      return route.fulfill({ json: row ? [row] : [] });
    }
    if (path === '/rest/v1/rpc/write_workspace_list') {
      if (failSync()) return route.fulfill({ status: 503, json: { code: 'PGRST002', message: 'Offline fixture' } });
      const { p_items, p_collection } = route.request().postDataJSON();
      const revision = crypto.randomUUID();
      workspace.set(p_collection, { items: p_items, revision });
      return route.fulfill({ json: revision });
    }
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
      if (browserName === 'chromium') expect(request.postData()).toBe('saved chunk, audio fixture');
      return ++transcriptions <= 2
        ? route.fulfill({ status: 503, json: { error: 'Chưa chép được âm thanh.' } })
        : route.fulfill({ json: { original: body } });
    }
    expect(operation).toBe('title');
    expect(request.postDataJSON()).toEqual({ original: body, purpose: 'idea' });
    return ++titles === 1
      ? route.fulfill({ status: 502, json: { code: 'VOICE_MODEL', error: 'Chưa tạo được tiêu đề.' } })
      : route.fulfill({ json: { title: aiTitle, purpose: 'idea' } });
  });
  await page.goto('./?view=ideas');
  await expect(page.locator('[data-sync-status]')).toHaveText('Đã đồng bộ');
  await page.getByRole('button', { name: 'Tìm trong Kế hoạch' }).click();
  await page.getByRole('searchbox', { name: 'Tìm trong Kế hoạch' }).fill('Một từ khóa không trùng');
  await page.getByRole('searchbox', { name: 'Tìm trong Kế hoạch' }).blur();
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
  await expect(page.getByRole('searchbox', { name: 'Tìm trong Kế hoạch' })).toHaveValue('');
  await expect(page.locator('.idea-card')).toHaveCount(1);
  await expect(page.locator('.idea-card strong')).toHaveText(aiTitle);
  expect(await page.evaluate(() => window.recordingEvents)).toEqual(['start', 'pause', 'resume', 'stop']);
  expect({ transcriptions, titles }).toEqual({ transcriptions: 3, titles: 2 });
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

test('Roadmap voice only appends, even when an older API returns a replacement request', async ({ page }) => {
  await enableRecorder(page);
  const original = 'Ừm, đầu tiên nghiên cứu thị trường. Sau đó xây dựng sản phẩm.';
  const phases = [{ title: 'Nghiên cứu thị trường', note: 'Ừm, đầu tiên nghiên cứu thị trường.' },
    { title: 'Xây dựng sản phẩm', note: 'Sau đó xây dựng sản phẩm.' }];
  let call = 0;
  await page.route('https://voice-test.example/api/voice/**', async route => {
    const request = route.request();
    if (request.url().endsWith('/transcribe')) return route.fulfill({ json: { original } });
    expect(new URL(request.url()).pathname).toBe('/api/voice/title');
    expect(request.postDataJSON()).toEqual({ original, purpose: 'roadmap' });
    call++;
    return route.fulfill({ json: call === 1 ? { purpose: 'roadmap', status: 'ready', intent: 'append', phases } :
      call === 2 ? { purpose: 'roadmap', status: 'review', intent: 'append', phases: [{ title: 'Mở rộng', note: 'Nội dung mở rộng' }] } :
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
  await expect(page.locator('.roadmap .workspace-description')).toHaveCount(0);
  await page.getByRole('button', { name: 'Chỉnh sửa Nghiên cứu thị trường', exact: true }).click();
  await expect(page.getByRole('dialog').getByLabel('Nội dung')).toHaveValue('Đầu tiên nghiên cứu thị trường.');
  await page.keyboard.press('Escape');
  await record();
  await expect(page.locator('.roadmap h2')).toHaveText([...phases.map(phase => phase.title), 'Mở rộng']);
  await record();
  await expect(roadmap.getByRole('heading', { name: 'Xem lại lộ trình' })).toBeVisible();
  await expect(roadmap.getByLabel('Nội dung')).toHaveValue(original);
  await expect(page.locator('.roadmap h2')).toHaveCount(3);
  await expect(roadmap.getByRole('button', { name: 'Thêm vào cuối lộ trình' })).toBeVisible();
  await roadmap.getByLabel('Tiêu đề').fill('Lộ trình đã xem lại');
  await expect(roadmap.getByRole('checkbox')).toHaveCount(0);
  await roadmap.getByRole('button', { name: 'Thêm vào cuối lộ trình' }).click();
  await expect(page.locator('.roadmap h2')).toHaveText([...phases.map(phase => phase.title), 'Mở rộng', 'Lộ trình đã xem lại']);
  await expect(page.locator('.roadmap .workspace-description')).toHaveCount(0);
  await page.getByRole('button', { name: 'Chỉnh sửa Lộ trình đã xem lại', exact: true }).click();
  await expect(page.getByRole('dialog').getByLabel('Nội dung')).toHaveValue(original);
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
  const scroller = page.locator('main');
  await scroller.evaluate(main => { main.scrollTop = 900; });
  const scroll = await scroller.evaluate(main => main.scrollTop);
  expect(scroll).toBeGreaterThan(0);
  await existing.click();
  await dialog.getByLabel('Nội dung', { exact: true }).focus();
  await page.evaluate(() => window.useFakeKeyboard(true));
  await expect(page.locator('html')).toHaveAttribute('data-nav-keyboard', '');
  const note = dialog.getByLabel('Nội dung', { exact: true });
  const draft = 'Nội dung sau khi sửa.\n' + 'Một đoạn dài với nhiều ý.\n'.repeat(80).trimEnd();
  await note.fill(draft);
  const editor = await dialog.boundingBox();
  expect(editor.y + editor.height).toBeLessThanOrEqual(await page.evaluate(() => visualViewport.height + visualViewport.offsetTop));
  expect(await note.evaluate(field => field.scrollHeight > field.clientHeight)).toBe(true);
  await dialog.getByRole('button', { name: 'Đóng' }).click();
  await page.evaluate(() => window.useFakeKeyboard(false));
  await expect.poll(() => scroller.evaluate(main => main.scrollTop)).toBe(scroll);
  await expect.poll(() => nav.boundingBox()).toEqual(bounds);

  await existing.click();
  await expect(note).toHaveValue(draft);
  await dialog.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(existing).toContainText('Nội dung sau khi sửa.');
  await expect.poll(() => scroller.evaluate(main => main.scrollTop)).toBe(scroll);
  await expect.poll(() => nav.boundingBox()).toEqual(bounds);
  await existing.click();
  await expect(note).toHaveValue(draft);
});

test('Reload resumes at the failed stage and one ordered batch reaches the cloud even if saving first fails', async ({ page }) => {
  let failSync = true;
  await enableRecorder(page, { failSync: () => failSync });
  let transcriptions = 0, analyses = 0;
  const original = 'Đầu tiên khảo sát khách hàng. Sau đó thử sản phẩm với nhóm nhỏ.';
  const phases = [{ title: 'Khảo sát khách hàng', note: 'Đầu tiên khảo sát khách hàng.' },
    { title: 'Thử sản phẩm', note: 'Sau đó thử sản phẩm với nhóm nhỏ.' }];
  await page.route('https://voice-test.example/api/voice/**', async route => {
    if (route.request().url().endsWith('/transcribe')) {
      transcriptions++;
      return route.fulfill({ json: { original } });
    }
    if (++analyses === 1) return route.fulfill({ status: 502, json: { code: 'VOICE_MODEL', error: 'Mô hình gặp lỗi.' } });
    return route.fulfill({ json: { purpose: 'roadmap', status: 'ready', intent: 'append', phases } });
  });
  await page.goto('./?view=phases');
  const mic = page.getByRole('button', { name: 'Ghi âm lộ trình' });
  const panel = page.getByRole('dialog', { name: 'Ghi âm lộ trình' });
  const send = panel.getByRole('button', { name: 'Gửi bản ghi' });
  await expect(page.locator('[data-sync-status]')).toHaveText('Đã đồng bộ');
  await mic.click();
  await expect(panel).toHaveAttribute('data-phase', 'recording');
  await send.click();
  await expect(panel.getByRole('status')).toContainText('Bản ghi đã được lưu');
  await page.reload();
  await expect(page.locator('[data-sync-status]')).toHaveText('Đã đồng bộ');
  await mic.click();
  await expect(panel.getByRole('status')).toContainText('Đã tìm thấy bản ghi');
  expect(await page.evaluate(() => window.recordingEvents)).toEqual([]);
  await send.click();
  await expect(panel.getByRole('status')).toContainText('chờ đồng bộ');
  await expect(page.locator('.roadmap h2')).toHaveText(phases.map(phase => phase.title));
  await page.reload();
  await expect(page.locator('[data-sync-status]')).toHaveText('Đã đồng bộ');
  failSync = false;
  await mic.click();
  await expect(panel).toHaveAttribute('data-phase', 'ready');
  await send.evaluate(button => { button.click(); button.click(); });
  await expect(panel).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.roadmap h2')).toHaveText(phases.map(phase => phase.title));
  expect({ transcriptions, analyses }).toEqual({ transcriptions: 1, analyses: 2 });
});

test('A partially recorded clip survives reload, and an offline send resumes on reconnect', async ({ page }) => {
  await enableRecorder(page);
  let transcriptions = 0;
  await page.route('https://voice-test.example/api/voice/**', route => {
    if (route.request().url().endsWith('/transcribe')) {
      transcriptions++;
      return route.fulfill({ json: { original: body } });
    }
    return route.fulfill({ json: { purpose: 'idea', title: aiTitle } });
  });
  await page.goto('./?view=ideas');
  await expect(page.locator('[data-sync-status]')).toHaveText('Đã đồng bộ');
  await voiceButton(page).click();
  const panel = recorder(page);
  await panel.getByRole('button', { name: 'Tạm dừng' }).click();
  await expect.poll(() => page.evaluate(async () => {
    const { voiceDrafts } = await import('./src/lib/voice-drafts.js');
    const draft = await voiceDrafts.get('00000000-0000-4000-8000-000000000079:idea-voice-dialog');
    return (await voiceDrafts.parts(draft.id)).length;
  })).toBe(1);
  await page.reload();
  await expect(page.locator('[data-sync-status]')).toHaveText('Đã đồng bộ');
  await voiceButton(page).click();
  await expect(panel.getByRole('status')).toContainText('Đã phục hồi phần âm thanh');
  await page.evaluate(() => Object.defineProperty(navigator, 'onLine', { configurable: true, value: false }));
  await panel.getByRole('button', { name: 'Gửi bản ghi' }).click();
  await expect(panel.getByRole('status')).toHaveText('Bản ghi đã được lưu. Bạn có thể thử lại khi có kết nối.');
  expect(transcriptions).toBe(0);
  await page.evaluate(() => { delete navigator.onLine; dispatchEvent(new Event('online')); });
  await expect(panel).toHaveCount(0);
  await expect(page.locator('.idea-card')).toHaveCount(1);
  expect(transcriptions).toBe(1);
});

// 17/12/2026: trên iPhone, tiếng thao tác đặt phiên âm thanh "ambient" làm Safari từ chối mở micro
// ("AudioSession category is not compatible with audio capture") và hộp thoại lỗi hiện ra ở màn Ý tưởng.
test('UI sounds never block the mic: recording takes the audio session and the app stays silent meanwhile', async ({ page }) => {
  await enableRecorder(page);
  await page.addInitScript(() => {
    window.sessionTypes = [];
    let type = 'auto';
    Object.defineProperty(navigator, 'audioSession', { configurable: true, value: {
      get type() { return type; },
      set type(value) { type = value; window.sessionTypes.push(value); },
    } });
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: {
      getUserMedia: async () => {
        if (navigator.audioSession.type === 'ambient') throw new DOMException('AudioSession category is not compatible with audio capture.', 'InvalidStateError');
        return { getTracks: () => [{ stop() { window.recordingEvents.push('track-stop'); } }] };
      },
    } });
    window.oscillatorStarts = 0;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) { window.oscillatorStarts++; return start.apply(this, args); };
  });
  await page.goto('./?view=ideas');
  await expect(page.locator('[data-sync-status]')).toHaveText('Đã đồng bộ');
  // Một lần chạm trước đó để bộ âm thanh mở khóa và đặt phiên "ambient", đúng như trên máy thật.
  await page.getByRole('button', { name: 'Tìm trong Kế hoạch' }).click();
  await expect.poll(() => page.evaluate(() => navigator.audioSession.type)).toBe('ambient');
  await voiceButton(page).click();
  const recorderUI = recorder(page);
  await expect(recorderUI).toHaveAttribute('data-phase', 'recording');
  await expect(recorderUI).not.toContainText('AudioSession');
  expect(await page.evaluate(() => navigator.audioSession.type)).toBe('auto');
  const before = await page.evaluate(() => window.oscillatorStarts);
  await recorderUI.getByRole('button', { name: 'Tạm dừng' }).click();
  await recorderUI.getByRole('button', { name: 'Tiếp tục' }).click();
  await expect(recorderUI).toHaveAttribute('data-phase', 'recording');
  expect(await page.evaluate(() => navigator.audioSession.type)).toBe('auto');
  expect(await page.evaluate(() => window.oscillatorStarts)).toBe(before);
  await recorderUI.getByRole('button', { name: 'Hủy bản ghi' }).or(recorderUI.locator('[data-rv=discard]')).first().click();
  await expect(recorderUI).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.recordingEvents.includes('track-stop'))).toBe(true);
  // Micro đã tắt: chạm tiếp thì tiếng thao tác trở lại kiểu "ambient".
  await page.getByRole('link', { name: 'Hôm nay' }).or(page.getByRole('button', { name: 'Hôm nay' })).first().click();
  await expect.poll(() => page.evaluate(() => navigator.audioSession.type)).toBe('ambient');
});
