
import { devices, expect, test } from '@playwright/test';
import { DAILY_PLACES } from '../../src/lib/daily-places.js';
import { blankData } from '../../src/lib/domain.js';

const firstDay = new Date('2026-11-27T16:56:00Z');
const marker = 'super-day:opening:v1:';
test.use({
  viewport: devices['iPhone 16 Pro Max'].screen,
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 3,
});

test('full-screen opening breaks into fragments and stays seen across reloads, tabs and launches', async ({ page, context }, testInfo) => {
  await page.clock.setFixedTime(firstDay);
  await page.goto('./');
  const intro = page.locator('.daily-opening[open]');
  await expect(intro).toHaveAttribute('data-place', 'santorini');
  await expect(intro.getByRole('heading')).toHaveText('Santorini');
  await expect(intro.locator('.opening-keywords li')).toHaveCount(3);
  await expect(intro.getByRole('button')).toHaveCount(1);
  await expect(page.locator('#app')).toHaveAttribute('inert', '');
  expect(await page.evaluate(() => Boolean(document.elementFromPoint(220, 920)?.closest('.daily-opening')))).toBe(true);
  const box = await intro.boundingBox();
  expect(box).toEqual({ x: 0, y: 0, width: 440, height: 956 });
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe('hidden');
  expect(await page.evaluate(key => localStorage.getItem(key), marker + 'demo:2026-11-27')).toBeNull();
  if (process.env.SUPER_DAY_CAPTURE) {
    await page.screenshot({ path: testInfo.outputPath('iphone-16-pro-max-opening.png'), scale: 'css' });
  }

  await page.reload();
  await expect(intro).toHaveAttribute('data-place', 'santorini');
  const second = await context.newPage();
  await second.clock.setFixedTime(firstDay);
  await second.goto('./');
  await expect(second.locator('.daily-opening[open]')).toBeVisible();

  await page.bringToFront();
  await intro.getByRole('button').tap({ position: { x: 228, y: 595 } });
  await expect(intro).toHaveClass(/opening-is-breaking/);
  const canvas = intro.locator('canvas');
  await expect(canvas).toBeVisible();
  await expect.poll(async () => canvas.evaluate(node => {
    const ctx = node.getContext('2d');
    const { width, height } = node;
    if (width < 10 || height < 10) return false;
    const rgba = ctx.getImageData(0, 0, width, height).data;
    let transparent = 0;
    let colored = 0;
    for (let i = 3; i < rgba.length; i += 157 * 4) {
      if (rgba[i] < 10) transparent++;
      if (rgba[i] > 155) colored++;
    }
    return transparent > 10 && colored > 10;
  })).toBe(true);
  if (process.env.SUPER_DAY_CAPTURE && await intro.count()) {
    await page.screenshot({ path: testInfo.outputPath('iphone-16-pro-max-shatter.png'), scale: 'css', timeout: 2000 });
  }
  await expect(intro).toHaveCount(0);
  await expect(second.locator('.daily-opening[open]')).toHaveCount(0);
  await expect(page.locator('[data-task="1"]')).toHaveCount(1);
  expect(await page.evaluate(key => localStorage.getItem(key), marker + 'demo:2026-11-27')).toBe('1');

  await page.reload();
  await expect(page.locator('[data-task="1"]')).toHaveCount(1);
  await expect(intro).toHaveCount(0);
  await page.close();
  await second.reload();
  await expect(second.locator('[data-task]')).toHaveCount(3);
  await expect(second.locator('.daily-opening[open]')).toHaveCount(0);

  await second.clock.setFixedTime(new Date('2026-11-27T17:00:01Z'));
  await second.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  const next = second.locator('.daily-opening[open]');
  await expect(next).toHaveAttribute('data-date', '2026-11-28');
  await expect(next).toHaveAttribute('data-place', 'aoraki');
});

test('reduced motion goes straight to Today and a failed photograph never blocks it', async ({ page }) => {
  await page.clock.setFixedTime(firstDay);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await expect(page.locator('.daily-opening[open]')).toBeVisible();
  await page.getByRole('button', { name: 'Mở Hôm nay' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.daily-opening')).toHaveCount(0);
  await expect(page.locator('[data-task="1"]')).toHaveCount(1);

  await page.clock.setFixedTime(new Date('2026-11-28T17:01:00Z'));
  await page.route('**/photos/opening/*.webp', route => route.abort());
  const failure = page.waitForEvent('requestfailed', request => request.url().includes('machu-picchu'));
  await page.reload();
  await failure;
  await expect(page.locator('.daily-opening')).toHaveCount(0);
  await expect(page.locator('[data-task="1"]')).toHaveCount(1);
  expect(await page.evaluate(key => localStorage.getItem(key), marker + 'demo:2026-11-29')).toBeNull();
});

test('the Vietnam daily story can retry, be reopened and be read on a second device', async ({ page, browser, browserName }) => {
  const user = { id: '00000000-0000-4000-8000-000000000009', aud: 'authenticated', role: 'authenticated', email: 'owner@example.test', user_metadata: {}, app_metadata: {} };
  const validUntil = Math.floor(firstDay.valueOf() / 1000) + 7200;
  const token = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub: user.id, exp: validUntil })).toString('base64url'), 'fixture'].join('.');
  const session = { access_token: token, refresh_token: 'fixture', expires_at: validUntil, expires_in: 7200, token_type: 'bearer', user };
  const fixture = blankData();
  const story = {
    id: 'DL-06',
    title: 'Machu Picchu',
    subtitle: 'Một thành phố giữa dãy Andes',
    story_markdown: 'Đoạn thứ nhất.\n\nĐoạn thứ hai.',
    afterthought: 'Dư âm câu chuyện.',
    sources: ['https://whc.unesco.org/en/list/274/'],
    image_url: 'photos/opening/machu-picchu.webp',
    image_source: 'https://commons.wikimedia.org/wiki/File:Machu_Picchu,_Peru.jpg',
    image_credit: 'Pedro Szekely',
    image_license: 'https://creativecommons.org/licenses/by-sa/2.0/',
  };
  fixture.profile.timezone = 'Asia/Tokyo';
  fixture.profile.display_name = 'Tài khoản thử';
  await page.clock.setFixedTime(firstDay); // Nov 27 in Vietnam, Nov 28 in Tokyo.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG={supabaseUrl:"https://opening-fixture.supabase.co",supabaseAnonKey:"fixture-anon"};' }));
  await page.route('https://thumb.wikimedia.org/**', route => route.fulfill({
    contentType: 'image/webp', path: 'public/photos/opening/machu-picchu.webp',
  }));
  let releaseStory;
  const firstStoryResponse = new Promise(resolve => { releaseStory = resolve; });
  let storyRequests = 0;
  await page.route('https://opening-fixture.supabase.co/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/auth/v1/token') return route.fulfill({ json: session });
    if (path === '/auth/v1/user') return route.fulfill({ json: user });
    if (path === '/auth/v1/logout') return route.fulfill({ status: 204 });
    if (path === '/rest/v1/rpc/daily_story_for_date') {
      expect(route.request().postDataJSON()).toEqual({ p_day: '2026-11-27' });
      storyRequests++;
      await firstStoryResponse;
      if (storyRequests === 1) return route.fulfill({ status: 503, json: { message: 'Temporary error' } });
      return route.fulfill({ json: story });
    }
    const tables = { profiles: [fixture.profile], days: [], tasks: [], reminder_settings: fixture.reminders };
    return route.fulfill({ json: tables[path.split('/').at(-1)] || [] });
  });
  await page.goto('./');
  const intro = page.locator('.daily-opening[open]');
  await expect(intro).toHaveAttribute('data-date', '2026-11-27');
  await intro.getByRole('button').tap();
  const signIn = async () => {
    await page.locator('main .demo-banner button').tap();
    await page.locator('#login-email').fill(user.email);
    await page.locator('#login-password').fill('fixture-password');
    await page.locator('#password-login-form button[type=submit]').tap();
    await expect(page.locator('.topbar-avatar')).toHaveAttribute('title', 'Tài khoản thử');
  };
  await signIn();
  await expect(intro).toHaveAttribute('data-date', '2026-11-27');
  await expect(intro.getByRole('status')).toHaveText('…');
  await expect(intro.locator('.opening-photo')).toBeHidden();
  releaseStory();
  await expect(intro.getByRole('status')).toContainText('Chưa tải được câu chuyện');
  await intro.getByRole('button', { name: 'Thử lại' }).tap();
  await expect(intro).toHaveAttribute('data-story', 'DL-06');
  await expect(intro.locator('.opening-photo')).toHaveAttribute('src', /machu-picchu\.webp$/);
  await page.reload();
  await expect(intro).toHaveAttribute('data-story', 'DL-06');
  // Mở app là thấy câu chuyện (anh chốt 14/12/2026 6:43): đoạn đầu hiện ngay, chỉ một nút Đọc tiếp.
  await expect(intro.locator('.opening-story-lead')).toHaveText('Đoạn thứ nhất.');
  await expect(intro.locator('.opening-copy button:visible')).toHaveText(['Đọc tiếp']);
  await page.screenshot({ path: 'work/screenshots/tinh-gian/mo-dau-390.png' });
  const readStory = intro.getByRole('button', { name: 'Đọc tiếp' });
  await readStory.tap();
  await expect(intro.getByRole('heading', { name: story.subtitle })).toBeFocused();
  await expect(intro.locator('.opening-story-body p')).toHaveText(['Đoạn thứ nhất.', 'Đoạn thứ hai.', 'Dư âm câu chuyện.']);
  await expect(intro.getByRole('link', { name: 'Giấy phép ảnh' })).toHaveAttribute('href', story.image_license);
  const gallery = intro.getByRole('region', { name: 'Ảnh câu chuyện' });
  await expect(gallery.getByRole('img', { name: 'Machu Picchu' })).toBeVisible();
  await expect(gallery.getByText(/^Ảnh \d+\s*\/\s*\d+$/)).toHaveCount(0);
  if (browserName === 'chromium') {
    const track = await gallery.locator('.story-gallery-track').boundingBox();
    const y = Math.round(track.y + track.height / 2);
    const x = Math.round(track.x + track.width - 25);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let step = 1; step <= 8; step++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - 38 * step, y }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(gallery.getByRole('img', { name: 'Khu nhà đá bên trong Machu Picchu' })).toBeVisible();
  } else {
    await gallery.getByRole('button', { name: 'Ảnh sau' }).press('Enter');
    await expect(gallery.getByRole('img', { name: 'Khu nhà đá bên trong Machu Picchu' })).toBeVisible();
  }
  await expect(gallery.getByRole('link', { name: 'Giấy phép ảnh' })).toBeVisible();
  await expect(gallery.getByText('Khu nhà đá bên trong Machu Picchu', { exact: false })).toBeVisible();
  await gallery.getByRole('button', { name: 'Ảnh trước' }).press('Enter');
  await expect(gallery.getByRole('img', { name: 'Machu Picchu', exact: true })).toBeVisible();
  await intro.getByRole('button', { name: 'Về Hôm nay' }).tap();
  await expect(intro).toHaveCount(0);
  await page.getByRole('button', { name: 'Câu chuyện hôm nay' }).tap();
  await expect(intro.getByRole('heading', { name: story.subtitle })).toBeVisible();
  await intro.getByRole('button', { name: 'Về Hôm nay' }).tap();
  await expect(intro).toHaveCount(0);
  await page.context().setOffline(true);
  await page.getByRole('button', { name: 'Câu chuyện hôm nay' }).tap();
  await expect(intro.getByRole('heading', { name: story.subtitle })).toBeVisible();
  await intro.getByRole('button', { name: 'Về Hôm nay' }).tap();
  await page.context().setOffline(false);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Câu chuyện hôm nay' })).toBeVisible();
  await expect(intro).toHaveCount(0);

  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const other = await desktop.newPage();
    await other.clock.setFixedTime(firstDay);
    await other.addInitScript(value => localStorage.setItem('super-day-auth', JSON.stringify(value)), session);
    await other.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG={supabaseUrl:"https://opening-fixture.supabase.co",supabaseAnonKey:"fixture-anon"};' }));
    await other.route('https://opening-fixture.supabase.co/**', route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/auth/v1/user') return route.fulfill({ json: user });
      if (path === '/rest/v1/rpc/daily_story_for_date') {
        expect(route.request().postDataJSON()).toEqual({ p_day: '2026-11-27' });
        return route.fulfill({ json: { ...story, image_url: null, image_credit: null, image_source: null, image_license: null } });
      }
      return route.fulfill({ json: path.endsWith('/profiles') ? [fixture.profile] : [] });
    });
    await other.route('https://thumb.wikimedia.org/**', route => route.fulfill({
      contentType: 'image/webp', path: 'public/photos/opening/machu-picchu.webp',
    }));
    await other.goto(new URL('./', page.url()).href);
    const otherIntro = other.locator('.daily-opening[open]');
    await expect(otherIntro).toHaveAttribute('data-story', 'DL-06');
    await otherIntro.getByRole('button', { name: 'Đọc tiếp' }).click();
    await expect(otherIntro.getByRole('heading', { name: story.subtitle })).toBeVisible();
    await expect(otherIntro.getByRole('img', { name: 'Khu nhà đá bên trong Machu Picchu' })).toBeVisible();
    await expect(otherIntro.getByRole('link', { name: 'Nguồn câu chuyện' })).toHaveAttribute('href', story.sources[0]);
  } finally { await desktop.close(); }

  await page.locator('.topbar [data-nav=settings]').tap();
  await page.locator('[data-action=logout]').tap();
  await expect(page.locator('.save-state')).toContainText('Bản trải nghiệm');
  await page.locator('.sidebar [data-nav=today]').tap();
  await signIn();
  await expect(intro).toHaveCount(0);
  expect(await page.evaluate(keys => keys.map(key => localStorage.getItem(key)), [
    marker + 'demo:2026-11-27', marker + 'account:' + user.id + ':2026-11-27',
  ])).toEqual(['1', '1']);
});

test('each place in the opening rotation has an image and a source', async ({ request }) => {
  expect(DAILY_PLACES).toHaveLength(8);
  expect(new Set(DAILY_PLACES.map(place => place.id)).size).toBe(8);
  for (const place of DAILY_PLACES) {
    expect(place.country).not.toBe('Việt Nam');
    expect(place.keywords).toHaveLength(3);
    expect(place.photo).toMatch(/^https:/);
    expect(place.license).toMatch(/^https:/);
    const res = await request.get('./' + place.image);
    expect(res.ok(), place.id).toBe(true);
    expect((await res.body()).toString('ascii', 8, 12)).toBe('WEBP');
  }
});
