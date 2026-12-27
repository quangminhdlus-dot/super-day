import { expect, test } from './existing-app.mjs';

// Tự lưu khi đang gõ (27/12/2026). "Killed" means the page dies with no pagehide, no visibilitychange and no close event, as iOS does.
const USER = '00000000-0000-4000-8000-000000000001';
const SIZES = [[390, 844], [320, 568], [1440, 900]];
const box = page => page.getByLabel('Ghi chú mới');
const cards = page => page.locator('.note-card');
const modal = page => page.locator('#dialog');
const bodies = server => [...server.notes.values()].filter(note => !note.deleted).map(note => note.body);
const shot = async (page, name) => { if (process.env.SHOTS) { await page.waitForTimeout(700); await page.screenshot({ path: `${process.env.SHOTS}/${name}-${page.viewportSize().width}.png` }); } };

async function server(context) {
  const user = { id: USER, aud: 'authenticated', role: 'authenticated', email: 'owner@example.test', user_metadata: {}, app_metadata: {} };
  const state = { user, down: false, notes: new Map(), calls: 0, slowAuth: 0 };
  await context.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG={supabaseUrl:"https://notes-test.supabase.co",supabaseAnonKey:"fixture-anon",voiceApiUrl:"https://voice-test.example"};' }));
  await context.route('https://voice-test.example/**', route => route.fulfill({ json: {} }));
  await context.route('https://notes-test.supabase.co/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/auth/v1/token') {
      if (state.slowAuth) await new Promise(resolve => setTimeout(resolve, state.slowAuth));
      return route.fulfill({ json: session(user, 3600) });
    }
    if (path === '/auth/v1/user') return route.fulfill({ json: user });
    if (path === '/rest/v1/profiles') return route.fulfill({ json: [{ timezone: 'Asia/Ho_Chi_Minh' }] });
    if (path === '/rest/v1/notes') return route.fulfill({ json: [...state.notes.values()] });
    if (path === '/rest/v1/rpc/write_workspace_list') return route.fulfill({ json: crypto.randomUUID() });
    if (path === '/rest/v1/rpc/save_note') {
      state.calls++;
      if (state.down) return route.abort();
      const { p_payload: { id, patch, expected } } = route.request().postDataJSON(), old = state.notes.get(id);
      if (old && patch.body !== undefined && expected?.body !== undefined && expected.body !== old.body) return route.fulfill({ status: 409, json: { code: '40001', message: 'CONFLICT' } });
      state.notes.set(id, { id, user_id: USER, label: '', starred: false, read_on: null, deleted: false, ...old, ...patch });
      return route.fulfill({ json: state.notes.get(id) });
    }
    return route.fulfill({ json: [] });
  });
  return state;
}
function session(user, lifetime) {
  const expires_at = Math.floor(Date.now() / 1000) + lifetime;
  const access_token = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub: user.id, exp: expires_at })).toString('base64url'), 'fixture'].join('.');
  return { access_token, refresh_token: 'fixture', expires_at, expires_in: lifetime, token_type: 'bearer', user };
}
const signIn = (context, value) => context.addInitScript(value => { if (!localStorage.getItem('super-day-auth')) localStorage.setItem('super-day-auth', JSON.stringify(value)); }, value);

// A tab of the same browser. The daily opening counts as already seen.
async function openApp(context, path) {
  const page = await context.newPage();
  await page.addInitScript(() => {
    for (const delta of [-1, 0, 1]) for (const id of ['demo', 'account:00000000-0000-4000-8000-000000000001'])
      localStorage.setItem(`super-day:opening:v1:${id}:${new Date(Date.now() + delta * 864e5).toISOString().slice(0, 10)}`, '1');
  });
  await page.goto(path);
  return page;
}
async function kill(page) {
  // Silence every goodbye event first, so only what was stored while typing can survive.
  await page.evaluate(() => { for (const name of ['pagehide', 'visibilitychange', 'beforeunload', 'focusout', 'blur']) window.addEventListener(name, event => event.stopImmediatePropagation(), { capture: true }); });
  await page.close({ runBeforeUnload: false });
}

for (const [width, height] of SIZES) test.describe(`${width}`, () => {
  test.use({ viewport: { width, height }, isMobile: width < 1000, hasTouch: width < 1000 });

  test('A note never saved by hand survives a killed app, reaches the account, and can be continued', async ({ context }) => {
    const db = await server(context);
    await signIn(context, session(db.user, 3600));
    let page = await openApp(context, './?view=notes');
    await expect(page.getByRole('heading', { name: 'Chưa có ghi chú' })).toBeVisible();
    await box(page).pressSequentially('Kỷ luật là tự do');
    await shot(page, '1-dang-go');
    await kill(page); // Straight after the last key: only this device has it.
    expect(db.notes.size).toBe(0);
    page = await openApp(context, './?view=notes');
    await expect(box(page)).toHaveValue('Kỷ luật là tự do');
    await expect.poll(() => bodies(db)).toEqual(['Kỷ luật là tự do']);
    await shot(page, '2-mo-lai');
    await expect(cards(page)).toHaveCount(0); // Shown once: in the box.
    await box(page).focus();
    await page.keyboard.press('End');
    await page.keyboard.type(', viết tiếp');
    await expect.poll(() => bodies(db), { timeout: 8000 }).toEqual(['Kỷ luật là tự do, viết tiếp']); // Pausing is enough.
    await expect(box(page)).toBeFocused();
    await page.getByRole('button', { name: 'Lưu', exact: true }).click();
    await expect(box(page)).toHaveValue('');
    await expect(cards(page)).toHaveText(['Kỷ luật là tự do, viết tiếp']);
    await shot(page, '3-da-luu');
    await kill(page);
    page = await openApp(context, './?view=notes');
    await expect(cards(page)).toHaveText(['Kỷ luật là tự do, viết tiếp']);
    await expect(box(page)).toHaveValue('');
    expect(db.notes.size).toBe(1);
  });

  test('An old note being edited survives a killed app', async ({ context }) => {
    const db = await server(context);
    db.notes.set('n1', { id: 'n1', user_id: USER, date: '2026-12-26', body: 'Bản đầu', label: '', starred: false, read_on: null, deleted: false, created_at: '2026-12-26T01:00:00Z' });
    await signIn(context, session(db.user, 3600));
    let page = await openApp(context, './?view=notes');
    await cards(page).locator('.note-link').click();
    await modal(page).getByLabel('Nội dung').fill('Bản đầu, thêm một đoạn dài');
    await shot(page, '4-sua-ghi-chu');
    await kill(page);
    page = await openApp(context, './?view=notes');
    await expect(cards(page)).toHaveText(['Bản đầu, thêm một đoạn dài']);
    await expect.poll(() => bodies(db)).toEqual(['Bản đầu, thêm một đoạn dài']);
    await shot(page, '5-sua-mo-lai');
  });

  test('An idea, a habit and an event typed halfway come back when their sheet is opened again', async ({ context }) => {
    const db = await server(context);
    await signIn(context, session(db.user, 3600));
    let page = await openApp(context, './?view=ideas');
    await page.getByRole('button', { name: 'Thêm ý tưởng' }).click();
    await modal(page).getByLabel('Tiêu đề').fill('Chuỗi video buổi sáng');
    await modal(page).getByLabel('Nội dung').fill('Ba mươi ngày');
    await kill(page);
    page = await openApp(context, './?view=ideas');
    await page.getByRole('button', { name: 'Thêm ý tưởng' }).click();
    await expect(modal(page).getByLabel('Tiêu đề')).toHaveValue('Chuỗi video buổi sáng');
    await expect(modal(page).getByLabel('Nội dung')).toHaveValue('Ba mươi ngày');
    await shot(page, '6-y-tuong-mo-lai');
    await modal(page).getByRole('button', { name: 'Lưu' }).click();
    await expect(page.locator('.idea-card')).toHaveCount(1);
    await page.getByRole('button', { name: 'Thêm ý tưởng' }).click();
    await expect(modal(page).getByLabel('Tiêu đề')).toHaveValue(''); // Saved: the next one starts empty.
    await modal(page).getByRole('button', { name: 'Đóng' }).click();
    await page.goto('./?view=journey&panel=calendar');
    await page.getByRole('button', { name: 'Thêm lịch trình' }).click();
    await modal(page).getByLabel('Tên').fill('Gặp học viên');
    await modal(page).getByLabel('Loại').selectOption('deadline');
    await kill(page);
    page = await openApp(context, './?view=journey&panel=calendar');
    await page.getByRole('button', { name: 'Thêm lịch trình' }).click();
    await expect(modal(page).getByLabel('Tên')).toHaveValue('Gặp học viên');
    await expect(modal(page).getByLabel('Loại')).toHaveValue('deadline');
  });
});

test('Leaving for another app sends the note at once; typing offline keeps one note, not many', async ({ context }) => {
  const db = await server(context);
  await signIn(context, session(db.user, 3600));
  const page = await openApp(context, './?view=notes');
  await box(page).fill('Vuốt sang app khác');
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await expect.poll(() => bodies(db), { timeout: 1500 }).toEqual(['Vuốt sang app khác']);
  db.down = true;
  for (const text of ['Một', 'Một hai', 'Một hai ba']) { await box(page).fill(text); await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); }
  const queued = () => page.evaluate(id => JSON.parse(localStorage.getItem('super-day:account:' + id)).outbox.length, USER);
  expect(await queued()).toBe(1);
  db.down = false;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(() => bodies(db), { timeout: 10000 }).toEqual(['Một hai ba']);
  expect(db.notes.size).toBe(1);
});

test('A draft whose note changed on another device never overwrites it', async ({ context }) => {
  const db = await server(context);
  await signIn(context, session(db.user, 3600));
  let page = await openApp(context, './?view=notes');
  await box(page).fill('Câu gốc');
  await expect.poll(() => bodies(db), { timeout: 8000 }).toEqual(['Câu gốc']);
  await expect(page.locator('[data-sync-status]').first()).toHaveText('Đã đồng bộ');
  await box(page).fill('Câu gốc, điện thoại thêm');
  await kill(page);
  const [note] = db.notes.values();
  note.body = 'Câu gốc, máy tính sửa';
  page = await openApp(context, './?view=notes');
  await expect.poll(() => bodies(db).sort(), { timeout: 8000 }).toEqual(['Câu gốc, máy tính sửa', 'Câu gốc, điện thoại thêm'].sort());
  await expect(cards(page)).toHaveText(['Câu gốc, máy tính sửa']);
  await expect(box(page)).toHaveValue('Câu gốc, điện thoại thêm');
});

test('Deleting inside the editor, and emptying the box, leave no stray copy', async ({ context }) => {
  const db = await server(context);
  await signIn(context, session(db.user, 3600));
  const page = await openApp(context, './?view=notes');
  await box(page).fill('Sẽ xóa');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await cards(page).locator('.note-link').click();
  await modal(page).getByLabel('Nội dung').fill('Sẽ xóa, vừa sửa');
  await modal(page).getByRole('button', { name: 'Xóa ghi chú' }).click();
  await expect(cards(page)).toHaveCount(0);
  await box(page).fill('Viết rồi bỏ');
  await expect.poll(() => bodies(db), { timeout: 8000 }).toEqual(['Viết rồi bỏ']);
  await box(page).fill('');
  await expect.poll(() => bodies(db), { timeout: 8000 }).toEqual([]);
  expect(db.notes.size).toBe(2);
});

test('While a saved session is being checked, nothing can be typed into the trial space, and words caught there move to the account', async ({ context }) => {
  const db = await server(context);
  db.slowAuth = 1500;
  await signIn(context, session(db.user, -60)); // Expired, as after a night away.
  await context.addInitScript(() => { if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem('super-day:note-draft:v1:demo', JSON.stringify({ text: 'Gõ lúc chưa vào tài khoản', voice: [] })); } });
  const page = await openApp(context, './?view=notes');
  await expect(page.getByText('Đang mở không gian của bạn…')).toBeVisible();
  await expect(box(page)).toHaveCount(0);
  await expect(box(page)).toHaveValue('Gõ lúc chưa vào tài khoản');
  await expect.poll(() => bodies(db), { timeout: 8000 }).toEqual(['Gõ lúc chưa vào tài khoản']);
  expect(await page.evaluate(() => localStorage.getItem('super-day:note-draft:v1:demo'))).toBeNull();
});

test('An autosave that meets a newer version on the server keeps both, without a conflict notice', async ({ context }) => {
  const db = await server(context);
  await signIn(context, session(db.user, 3600));
  const page = await openApp(context, './?view=notes');
  await box(page).fill('Câu gốc');
  await expect.poll(() => bodies(db), { timeout: 8000 }).toEqual(['Câu gốc']);
  await expect(page.locator('[data-sync-status]').first()).toHaveText('Đã đồng bộ');
  [...db.notes.values()][0].body = 'Câu gốc, máy tính sửa';
  await box(page).fill('Câu gốc, điện thoại thêm');
  await expect.poll(() => bodies(db).sort(), { timeout: 8000 }).toEqual(['Câu gốc, máy tính sửa', 'Câu gốc, điện thoại thêm'].sort());
  await box(page).blur();
  await expect(cards(page)).toHaveText(['Câu gốc, máy tính sửa']);
  await expect(box(page)).toHaveValue('Câu gốc, điện thoại thêm');
  await expect(page.locator('.notice.error')).toHaveCount(0);
});
