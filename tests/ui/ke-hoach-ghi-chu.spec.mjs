import { expect, test, swipeOpen } from './existing-app.mjs';

// Kế hoạch gộp và Ghi chú (26/12/2026): tám ca kiểm đã thống nhất trước khi xây.
const NOW = new Date('2026-11-28T01:58:00Z'); // 8:58 sáng giờ Việt Nam.
const USER = '00000000-0000-4000-8000-000000000001';
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const modal = page => page.locator('#dialog');
const toast = page => page.locator('#toast');
const tab = (page, name) => page.getByRole('group', { name: 'Ngăn kế hoạch' }).getByRole('button', { name, exact: true });
const titles = page => page.locator('.roadmap h2');
const names = count => Array.from({ length: count }, (_, i) => `Việc ${i + 1}`);

async function demo(page, { workspace, data } = {}) {
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG = {};' }));
  await page.clock.install({ time: NOW });
  await page.addInitScript(({ workspace, data }) => {
    if (workspace && !localStorage.getItem('super-day:workspace:v1:demo')) localStorage.setItem('super-day:workspace:v1:demo', JSON.stringify(workspace));
    if (data && !localStorage.getItem('super-day:demo:v1')) localStorage.setItem('super-day:demo:v1', JSON.stringify({ profile: { timezone: 'Asia/Ho_Chi_Minh' }, days: [], tasks: [], reminders: [], ...data }));
  }, { workspace, data });
}

// A signed-in account with a server that remembers mutations like save_note does, and can go down.
async function account(page, { ideas = [], phases = [], micError = '' } = {}) {
  const user = { id: USER, aud: 'authenticated', role: 'authenticated', email: 'owner@example.test', user_metadata: {}, app_metadata: {} };
  const expiry = Math.floor(Date.now() / 1000) + 3600;
  const token = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub: USER, exp: expiry })).toString('base64url'), 'fixture'].join('.');
  const server = { down: false, loseReply: false, notes: new Map(), receipts: new Set(), calls: 0, lists: new Map([['ideas', { items: ideas, revision: 'r0' }], ['phases', { items: phases, revision: 'r0' }]]), voice: { fail: false, text: 'Đừng bao giờ giải thích' } };
  await page.addInitScript(({ session, micError }) => {
    if (!localStorage.getItem('super-day-auth')) localStorage.setItem('super-day-auth', JSON.stringify(session));
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => {
      if (micError) throw new DOMException('Denied', micError);
      return { getTracks: () => [{ stop() {} }] };
    } } });
    window.MediaRecorder = class {
      static isTypeSupported(type) { return type === 'audio/mp4'; }
      constructor(_stream, { mimeType }) { this.mimeType = mimeType; this.state = 'inactive'; }
      start() { this.state = 'recording'; }
      pause() { this.state = 'paused'; }
      resume() { this.state = 'recording'; }
      requestData() { this.ondataavailable({ data: new Blob(['chunk'], { type: this.mimeType }) }); }
      stop() { this.state = 'inactive'; queueMicrotask(() => { this.ondataavailable({ data: new Blob(['audio'], { type: this.mimeType }) }); this.onstop(); }); }
    };
  }, { micError, session: { access_token: token, refresh_token: 'fixture', expires_at: expiry, expires_in: 3600, token_type: 'bearer', user } });
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG={supabaseUrl:"https://notes-test.supabase.co",supabaseAnonKey:"fixture-anon",voiceApiUrl:"https://voice-test.example"};' }));
  await page.route('https://voice-test.example/**', route => {
    if (!route.request().url().includes('/transcribe')) return route.fulfill({ json: { polished: server.voice.text + '.' } });
    return server.voice.fail ? route.fulfill({ status: 400, json: { error: 'Chưa chép được.' } }) : route.fulfill({ json: { original: server.voice.text } });
  });
  await page.route('https://notes-test.supabase.co/**', route => {
    const url = new URL(route.request().url()), path = url.pathname;
    if (path === '/auth/v1/user') return route.fulfill({ json: user });
    if (path === '/rest/v1/profiles') return route.fulfill({ json: [{ timezone: 'Asia/Ho_Chi_Minh' }] });
    if (path === '/rest/v1/notes') return route.fulfill({ json: [...server.notes.values()] });
    if (path === '/rest/v1/workspace_lists') {
      if (server.down) return route.fulfill({ status: 503, json: { message: 'down' } });
      const row = server.lists.get(url.searchParams.get('collection').slice(3));
      return route.fulfill({ json: row ? [row] : [] });
    }
    if (path === '/rest/v1/rpc/write_workspace_list') {
      if (server.down) return route.fulfill({ status: 503, json: { message: 'down' } });
      const { p_items, p_collection } = route.request().postDataJSON(), revision = crypto.randomUUID();
      server.lists.set(p_collection, { items: p_items, revision });
      return route.fulfill({ json: revision });
    }
    if (path === '/rest/v1/rpc/save_note') {
      server.calls++;
      if (server.down) return route.abort();
      const { p_mutation_id, p_payload } = route.request().postDataJSON();
      if (!server.receipts.has(p_mutation_id)) {
        server.receipts.add(p_mutation_id);
        server.notes.set(p_payload.id, { id: p_payload.id, user_id: USER, label: '', starred: false, read_on: null, deleted: false, ...server.notes.get(p_payload.id), ...p_payload.patch });
      }
      // The server saved it but the answer never reached the phone.
      if (server.loseReply) { server.loseReply = false; return route.abort(); }
      return route.fulfill({ json: server.notes.get(p_payload.id) });
    }
    return route.fulfill({ json: [] });
  });
  return server;
}

test('1. Every old item keeps its state and order after the two lists become one plan', async ({ page }) => {
  // Same shape as the real account: 27 phases (14 current, 1 done, 2 deleted, 10 removed long ago) and 18 ideas (11 open, 3 done, 4 deleted, 1 of them started).
  const phases = [...names(14).map((title, i) => ({ id: 'p' + i, title, position: i + 1 })), { id: 'p-done', title: 'Đã xong từ trước', status: 'completed', position: 15 },
    ...[1, 2].map(i => ({ id: 'p-del' + i, title: `Việc đã xóa ${i}`, status: 'deleted', position: 15 + i })), ...Array.from({ length: 10 }, (_, i) => ({ id: 'gone' + i, title: 'Bỏ hẳn ' + i, removed: true }))];
  const ideas = [...Array.from({ length: 11 }, (_, i) => ({ id: 'i' + i, title: `Ý ${i + 1}`, note: 'Nội dung' })), { id: 'd1', title: 'Ý đã xong 1', status: 'completed' }, { id: 'd2', title: 'Ý đã xong 2', status: 'completed' },
    { id: 'started', title: 'Việc 3', status: 'completed', phaseId: 'p2' }, ...[1, 2, 3, 4].map(i => ({ id: 'x' + i, title: `Ý đã xóa ${i}`, status: 'deleted' }))];
  await demo(page, { workspace: { phases, ideas } });
  await page.goto('./?view=phases');
  await expect(titles(page)).toHaveText(names(14));
  await expect(page.locator('.roadmap-step[data-priority]')).toHaveCount(3);
  await expect(page.locator('.roadmap > .roadmap-divider')).toHaveText('Còn lại');
  // At least two items below the line are visible when the screen opens.
  const box = await page.locator('.roadmap-step').nth(4).boundingBox();
  expect(box.y + box.height).toBeLessThan((await page.locator('.sidebar').boundingBox()).y);
  await tab(page, 'Ý tưởng').tap();
  await expect(page.locator('.idea-card strong')).toHaveText(ideas.slice(0, 11).map(idea => idea.title));
  await tab(page, 'Xong').tap();
  await expect(page.locator('.phase-archive h2')).toHaveText(['Đã xong từ trước', 'Ý đã xong 1', 'Ý đã xong 2']);
  await page.getByRole('button', { name: 'Đã xóa' }).tap();
  await expect(page.locator('.phase-archive h2')).toHaveCount(9);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('super-day:workspace:v1:demo')));
  expect(stored).toEqual({ phases, ideas });
});

test('2. Bắt đầu, Để sau and Hoàn tác survive a server that keeps failing', async ({ page }) => {
  const server = await account(page, { ideas: [{ id: 'i1', title: 'Chuỗi video', note: 'Ba mươi ngày' }], phases: [{ id: 'p1', title: 'Việc cũ', position: 1 }] });
  await page.goto('./?view=ideas');
  await expect(page.locator('.idea-card')).toHaveCount(1);
  server.down = true;
  await page.getByRole('button', { name: 'Bắt đầu Chuỗi video' }).tap();
  await expect(page.locator('.idea-card')).toHaveCount(0);
  await tab(page, 'Đang làm').tap();
  await page.getByRole('button', { name: 'Chuỗi video', exact: true }).tap();
  await modal(page).getByRole('button', { name: 'Để sau' }).tap();
  await expect(titles(page)).toHaveText(['Việc cũ']);
  await toast(page).getByRole('button', { name: 'Hoàn tác' }).tap();
  await expect(titles(page)).toHaveText(['Việc cũ', 'Chuỗi video']);
  await page.reload();
  await expect(titles(page)).toHaveText(['Việc cũ', 'Chuỗi video']);
  server.down = false;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(() => server.lists.get('phases').items.map(item => [item.id, item.status ?? 'active'])).toEqual([['p1', 'active'], ['i1', 'active']]);
  expect(server.lists.get('phases').items[1].note).toBe('Ba mươi ngày');
  await tab(page, 'Ý tưởng').tap();
  await expect(page.locator('.idea-card')).toHaveCount(0);
});

test('3. Item 24 goes to the top, one priority is finished, and the order holds after reload', async ({ page }) => {
  await demo(page, { workspace: { phases: names(24).map((title, i) => ({ id: 'p' + i, title, position: i + 1 })) } });
  await page.goto('./?view=phases');
  await page.getByRole('button', { name: 'Việc 24', exact: true }).tap();
  await modal(page).getByRole('button', { name: 'Đưa lên đầu' }).tap();
  await expect(titles(page).first()).toHaveText('Việc 24');
  await toast(page).getByRole('button', { name: 'Hoàn tác' }).tap();
  await expect(titles(page)).toHaveText(names(24));
  await page.getByRole('button', { name: 'Việc 24', exact: true }).tap();
  await modal(page).getByRole('button', { name: 'Đưa lên đầu' }).tap();
  // The keyboard crosses the "Còn lại" line in both directions.
  await page.getByRole('button', { name: 'Việc 2', exact: true }).press('ArrowDown');
  await expect(titles(page)).toHaveText(['Việc 24', 'Việc 1', 'Việc 3', 'Việc 2', ...names(23).slice(3)]);
  await swipeOpen(page, page.locator('.roadmap-card').nth(1));
  await page.getByRole('button', { name: 'Hoàn thành Việc 1', exact: true }).tap();
  const expected = ['Việc 24', 'Việc 3', 'Việc 2', ...names(23).slice(3)];
  await expect(titles(page)).toHaveText(expected);
  await page.reload();
  await expect(titles(page)).toHaveText(expected);
});

test('4. The review invites once, can stop and resume, and undoes a choice', async ({ page }) => {
  await demo(page, { workspace: { phases: names(9).map((title, i) => ({ id: 'p' + i, title, position: i + 1 })) } });
  await page.goto('./?view=phases');
  await page.getByRole('button', { name: 'Rà lại 9 việc' }).tap();
  const pick = name => modal(page).getByRole('button', { name, exact: true }).tap();
  await pick('Giữ');
  await expect(modal(page).locator('h3')).toHaveText('Việc 2');
  await pick('Để sau');
  await pick('Xong');
  await expect(modal(page)).toContainText('Còn 6 việc');
  await modal(page).getByRole('button', { name: 'Hoàn tác' }).tap();
  await expect(modal(page).locator('h3')).toHaveText('Việc 3');
  await modal(page).getByRole('button', { name: 'Đóng' }).tap();
  await expect(titles(page)).toHaveText(['Việc 1', ...names(9).slice(2)]);
  await page.reload();
  await expect(page.locator('.plan-review-invite')).toHaveCount(0);
  await page.getByRole('button', { name: 'Rà lại', exact: true }).tap();
  await expect(modal(page).locator('h3')).toHaveText('Việc 3');
  for (let i = 0; i < 7; i++) await pick('Giữ');
  await expect(modal(page)).toContainText('Đã rà xong');
});

test('4b. Dismissing the invitation is final', async ({ page }) => {
  await demo(page, { workspace: { phases: names(8).map((title, i) => ({ id: 'p' + i, title, position: i + 1 })) } });
  await page.goto('./?view=phases');
  await page.getByRole('button', { name: 'Bỏ qua lời mời rà lại' }).tap();
  await page.reload();
  await expect(titles(page)).toHaveCount(8);
  await expect(page.locator('.plan-review-invite')).toHaveCount(0);
});

const mic = page => page.getByRole('button', { name: 'Ghi chú bằng giọng nói' });
const recorder = page => page.getByRole('dialog', { name: 'Ghi âm ghi chú' });

test('5. A refused microphone or a hidden page never leaves the recorder stuck', async ({ page }) => {
  await account(page, { micError: 'NotAllowedError' });
  await page.goto('./?view=notes');
  await mic(page).tap();
  await expect(recorder(page)).toContainText('Chưa có quyền dùng micro');
  await recorder(page).getByRole('button', { name: 'Đóng' }).tap();
  await expect(recorder(page)).toHaveCount(0);
  await page.getByLabel('Ghi chú mới').fill('Vẫn gõ được');
  await page.getByRole('button', { name: 'Lưu', exact: true }).tap();
  await expect(page.locator('.note-card')).toHaveText(['Vẫn gõ được']);
});

test('5b. Speech is saved as a note, joins a draft in progress, and a failed transcript can be retried', async ({ page }) => {
  const server = await account(page);
  await page.goto('./?view=notes');
  await mic(page).tap();
  await expect(recorder(page)).toHaveAttribute('data-phase', 'recording');
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await expect(recorder(page)).toHaveAttribute('data-phase', 'paused');
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: false }); });
  await recorder(page).getByRole('button', { name: 'Tiếp tục' }).tap();
  server.voice.fail = true;
  await recorder(page).getByRole('button', { name: 'Xong' }).tap();
  await expect(recorder(page)).toContainText('Bản ghi đã được lưu trên thiết bị.');
  server.voice.fail = false;
  await recorder(page).getByRole('button', { name: 'Thử lại' }).tap();
  await expect(recorder(page)).toHaveCount(0);
  await expect(page.locator('.note-card')).toHaveText(['Đừng bao giờ giải thích.']);
  await toast(page).getByRole('button', { name: 'Câu nói' }).tap();
  await expect.poll(() => [...server.notes.values()].map(note => [note.body, note.label])).toEqual([['Đừng bao giờ giải thích.', 'quote']]);

  await page.getByLabel('Ghi chú mới').fill('Đang gõ dở');
  server.voice.text = 'phần nói thêm';
  await mic(page).tap();
  await recorder(page).getByRole('button', { name: 'Xong' }).tap();
  await expect(recorder(page)).toHaveCount(0);
  await expect(page.getByLabel('Ghi chú mới')).toHaveValue('Đang gõ dở\nphần nói thêm.');
  await expect(page.locator('.note-card')).toHaveCount(1);
});

test('6. A note written offline, or whose reply was lost, is saved exactly once', async ({ page }) => {
  const server = await account(page);
  await page.goto('./?view=notes');
  await expect(page.getByRole('heading', { name: 'Chưa có ghi chú' })).toBeVisible();
  await page.getByLabel('Ghi chú mới').fill('Chưa bấm lưu');
  await page.reload();
  await expect(page.getByLabel('Ghi chú mới')).toHaveValue('Chưa bấm lưu');
  server.down = true;
  await page.getByRole('button', { name: 'Lưu', exact: true }).tap();
  await expect(page.locator('.note-card')).toHaveText(['Chưa bấm lưu']);
  await expect.poll(() => server.calls).toBeGreaterThan(0);
  await page.reload();
  await expect(page.locator('.note-card')).toHaveText(['Chưa bấm lưu']);
  server.down = false;
  server.loseReply = true;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(() => server.notes.size).toBe(1);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.locator('[data-sync-status]').first()).toHaveText('Đã đồng bộ');
  expect(server.notes.size).toBe(1);
  await page.reload();
  await expect(page.locator('.note-card')).toHaveText(['Chưa bấm lưu']);
});

const note = (id, date, body, extra = {}) => ({ id, date, body, label: '', starred: false, read_on: null, deleted: false, created_at: date + 'T01:00:00Z', ...extra });

test('7. Search ignores accents, covers the end of day text, and never edits it', async ({ page }) => {
  const days = [{ date: '2026-11-20', reflection: 'Hôm nay đừng bao giờ vội.', closed_at: null }];
  await demo(page, { data: { days, notes: [note('n1', '2026-11-28', 'Đừng bao giờ giải thích.', { label: 'quote' }), note('n2', '2026-11-27', 'Tập trung vào việc chính.', { label: 'lesson', starred: true })] } });
  await page.goto('./?view=notes');
  await expect(page.locator('.note-card')).toHaveCount(2);
  await page.getByRole('button', { name: 'Tìm ghi chú' }).tap();
  await expect(page.locator('.note-card')).toHaveCount(3);
  await page.getByRole('searchbox').fill('dung bao gio');
  await expect(page.locator('.note-card')).toHaveText(['Đừng bao giờ giải thích.', 'Hôm nay đừng bao giờ vội.']);
  const filter = name => page.getByRole('group', { name: 'Lọc ghi chú' }).getByRole('button', { name, exact: true }).tap();
  await filter('Câu nói');
  await expect(page.locator('.note-card')).toHaveCount(1);
  await page.getByRole('searchbox').fill('');
  await filter('Sao');
  await expect(page.locator('.note-card')).toHaveText(['Tập trung vào việc chính.']);
  await filter('Cuối ngày');
  await expect(page.locator('.note-card')).toHaveText(['Hôm nay đừng bao giờ vội.']);
  await page.locator('.note-card button').tap();
  await expect(page.locator('#reflection-2026-11-20')).toHaveValue('Hôm nay đừng bao giờ vội.');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('super-day:demo:v1')) || {});
  expect(stored.days).toEqual(days);
  expect(stored.notes).toHaveLength(2);
});

test('8. A seven day old note comes back, becomes a task, and rests until tomorrow', async ({ page }) => {
  await demo(page, { data: { notes: [note('n7', '2026-11-21', 'Việc quan trọng làm trước.\nChi tiết.'), note('n6', '2026-11-22', 'Mới sáu ngày.')] }, workspace: { phases: [] } });
  await page.goto('./?view=notes');
  const again = page.getByRole('region', { name: 'Gặp lại' });
  await expect(again).toContainText('Việc quan trọng làm trước.');
  await expect(again).toContainText('1 tuần trước');
  await again.getByRole('button', { name: 'Tạo việc' }).tap();
  await expect(modal(page).getByLabel('Tên việc')).toHaveValue('Việc quan trọng làm trước.');
  await modal(page).getByLabel('Tên việc').fill('Chọn việc quan trọng mỗi sáng');
  await modal(page).getByRole('button', { name: 'Tạo việc' }).tap();
  await expect(again.getByRole('button', { name: 'Xem việc' })).toBeVisible();
  await again.getByRole('button', { name: 'Xem việc' }).tap();
  await modal(page).getByRole('button', { name: 'Ghi chú gốc' }).tap();
  await expect(modal(page).getByLabel('Nội dung')).toHaveValue('Việc quan trọng làm trước.\nChi tiết.');
  await modal(page).getByRole('button', { name: 'Đóng' }).tap();
  await again.getByRole('button', { name: 'Đã đọc' }).tap();
  await expect(again).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.note-card')).toHaveCount(2);
  await expect(again).toHaveCount(0);
  await page.clock.setSystemTime(new Date('2026-11-28T17:05:00Z')); // Past midnight in Việt Nam.
  await page.reload();
  await expect(again).toHaveCount(1);
  await page.getByRole('button', { name: 'Kế hoạch' }).tap();
  await expect(titles(page)).toHaveText(['Chọn việc quan trọng mỗi sáng']);
});

test('Notes keep an edit when the sheet is closed, undo a delete, and an idea can move to Ghi chú', async ({ page }) => {
  await demo(page, { data: { notes: [note('n1', '2026-11-28', 'Bản đầu')] }, workspace: { ideas: [{ id: '11111111-1111-4111-8111-111111111111', title: 'Một câu hay', note: 'Phần giải thích' }] } });
  await page.goto('./?view=notes');
  const card = page.locator('.note-card');
  await card.locator('.note-link').tap();
  await modal(page).getByLabel('Nội dung').fill('Bản đã sửa');
  await modal(page).getByRole('button', { name: 'Bài học' }).tap();
  await modal(page).getByRole('button', { name: 'Đóng' }).tap();
  await expect(card).toHaveText(['Bản đã sửa']);
  await expect(card).toHaveClass(/is-lesson/);
  await swipeOpen(page, card);
  await page.getByRole('button', { name: 'Xóa: Bản đã sửa' }).tap();
  await expect(card).toHaveCount(0);
  await toast(page).getByRole('button', { name: 'Hoàn tác' }).tap();
  await expect(card).toHaveCount(1);
  await page.goto('./?view=ideas');
  await page.locator('.idea-link').tap();
  await modal(page).getByRole('button', { name: 'Chuyển sang Ghi chú' }).tap();
  await expect(page.locator('.idea-card')).toHaveCount(0);
  await toast(page).getByRole('button', { name: 'Xem' }).tap();
  await expect(card).toHaveText(['Một câu hay\nPhần giải thích', 'Bản đã sửa']);
});
