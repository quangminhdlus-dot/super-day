import { expect, test } from './existing-app.mjs';

// Dấu cộng và nút sao chép ở Ghi chú (28/12/2026).
const LONG = 'Dòng đầu có “ngoặc” & <b>ký hiệu</b>\n\n' + Array.from({ length: 14 }, (_, i) => `Ý thứ ${i + 1}, đủ dấu tiếng Việt.`).join('\n');
const notes = [['ngan', 'Một câu ngắn', 'quote'], ['dai', LONG, ''], ['vua', 'Một ý đủ dài để xuống hai dòng trên điện thoại cho dễ nhìn.', 'lesson']]
  .map(([id, body, label], i) => ({ id, date: '2026-11-28', body, label, starred: i === 2, read_on: null, deleted: false, created_at: `2026-11-28T00:1${i}:00Z` }));
notes.push({ id: 'cu', date: '2026-11-10', body: 'Câu cũ gặp lại', label: '', starred: false, read_on: null, deleted: false, created_at: '2026-11-10T00:00:00Z' });
const box = page => page.getByLabel('Ghi chú mới');
const card = (page, text) => page.locator('.note-card').filter({ hasText: text });
const plus = page => page.getByRole('button', { name: 'Thêm ghi chú', exact: true });
const copyIn = place => place.getByRole('button', { name: 'Sao chép ghi chú' });
const copied = page => page.evaluate(() => window.copied);
// Where a button rests once the page has finished gliding in.
const rest = async button => {
  await expect(button).toBeVisible();
  await button.evaluate(() => Promise.allSettled(document.getAnimations({ subtree: true }).filter(a => a.effect?.getComputedTiming().iterations !== Infinity).map(a => a.finished)));
  const { x, y, width, height } = await button.boundingBox();
  return [x, y, width, height].map(Math.round);
};
const shot = async (page, name) => { if (process.env.SHOT_DIR) { await page.waitForTimeout(700); await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}-${page.viewportSize().width}.png` }); } };

// mode: how the browser treats the Clipboard API.
async function open(page, mode = 'works') {
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.SUPER_DAY_CONFIG = {};' }));
  await page.clock.install({ time: new Date('2026-11-28T01:58:00Z') });
  await page.addInitScript(({ notes, mode }) => {
    if (!localStorage.getItem('super-day:demo:v1')) localStorage.setItem('super-day:demo:v1', JSON.stringify({ profile: { timezone: 'Asia/Ho_Chi_Minh' }, days: [], tasks: [], reminders: [], notes }));
    const writeText = async text => { if (mode !== 'works') throw new DOMException('Denied', 'NotAllowedError'); window.copied = text; };
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: mode === 'missing' ? undefined : { writeText } });
    if (mode === 'broken') document.execCommand = () => false;
    else document.addEventListener('copy', () => { const el = document.activeElement; window.copied = el.value.slice(el.selectionStart, el.selectionEnd); });
  }, { notes, mode });
  await page.goto('./?view=notes');
}

for (const size of [{ width: 390, height: 844 }, { width: 320, height: 640 }, { width: 1440, height: 900 }]) {
  const phone = size.width < 1024;
  test.describe(`${size.width}`, () => {
    test.use({ viewport: size, isMobile: phone, hasTouch: phone });

    test('The plus sits where Ý tưởng has it and leads straight to typing, which keeps itself', async ({ page }) => {
      await open(page);
      const here = await rest(plus(page));
      await shot(page, 'ghi-chu');
      await plus(page).click();
      await expect(box(page)).toBeFocused();
      await page.keyboard.type('Gõ tay một ý');
      await shot(page, 'dang-go');
      await page.reload(); // Never saved by hand.
      await expect(box(page)).toHaveValue('Gõ tay một ý');
      await plus(page).click();
      await page.keyboard.type(', viết tiếp');
      await expect(box(page)).toHaveValue('Gõ tay một ý, viết tiếp');
      await page.getByRole('button', { name: 'Lưu', exact: true }).click();
      await expect(card(page, 'Gõ tay một ý, viết tiếp')).toHaveCount(1);
      await page.getByRole('button', { name: 'Tìm ghi chú' }).click();
      await plus(page).click(); // Searching gives way to writing.
      await expect(page.locator('[data-note-search]')).toHaveCount(0);
      await expect(box(page)).toBeFocused();
      await page.goto('./?view=ideas');
      const there = await rest(page.getByRole('button', { name: 'Thêm ý tưởng' }));
      if (!phone) { here.shift(); there.shift(); } // On a wide screen the two pages have slightly different widths.
      expect(here).toEqual(there);
    });

    test('One tap copies the whole note, from the list, from Gặp lại and from the open note', async ({ page }) => {
      await open(page);
      await copyIn(card(page, 'Dòng đầu')).click();
      await expect(page.locator('#toast')).toHaveText('Đã sao chép.');
      expect(await copied(page)).toBe(LONG);
      await expect(page.locator('#dialog')).not.toBeVisible();
      await expect(card(page, 'Dòng đầu').getByRole('button', { name: 'Đã sao chép' })).toBeVisible();
      await shot(page, 'da-chep');
      await page.clock.runFor(1700);
      await expect(copyIn(card(page, 'Dòng đầu'))).toBeVisible();
      await copyIn(page.locator('.note-again')).click();
      expect(await copied(page)).toBe('Câu cũ gặp lại');
      for (const item of await page.locator('.note-card').all()) {
        const outer = await item.boundingBox(), button = await item.locator('.note-copy').boundingBox();
        expect(button.width).toBeGreaterThanOrEqual(44);
        expect(button.height).toBeGreaterThanOrEqual(44);
        expect(button.y + button.height).toBeLessThanOrEqual(outer.y + outer.height + 1);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

      if (!phone) { // The buttons that appear on hover stand beside the star and the copy button, not on top of them.
        await card(page, 'Dòng đầu').hover();
        const corner = await card(page, 'Dòng đầu').locator('.note-corner').boundingBox();
        const extra = await page.locator('.swipe').filter({ has: card(page, 'Dòng đầu') }).getByRole('button', { name: /^Xóa/ }).boundingBox();
        expect(extra.x + extra.width).toBeLessThanOrEqual(corner.x);
        await shot(page, 're-chuot');
      }
      await card(page, 'Một câu ngắn').locator('.note-link').click();
      const sheet = page.locator('#dialog');
      await sheet.getByLabel('Nội dung').fill('Một câu ngắn, vừa sửa');
      await copyIn(sheet).click();
      expect(await copied(page)).toBe('Một câu ngắn, vừa sửa');
      await expect(sheet).toBeVisible();
      await shot(page, 'trong-ghi-chu');
    });
  });
}

for (const mode of ['refused', 'missing']) test(`Copying still works when the Clipboard API is ${mode}`, async ({ page }) => {
  await open(page, mode);
  await copyIn(card(page, 'Dòng đầu')).click();
  await expect(page.locator('#toast')).toHaveText('Đã sao chép.');
  expect(await copied(page)).toBe(LONG);
  await card(page, 'Một câu ngắn').locator('.note-link').click();
  await copyIn(page.locator('#dialog')).click();
  await expect.poll(() => copied(page)).toBe('Một câu ngắn');
  await expect(page.locator('textarea[aria-hidden]')).toHaveCount(0);
});

test('When nothing can be copied, it says so instead of claiming success', async ({ page }) => {
  await open(page, 'broken');
  await copyIn(card(page, 'Dòng đầu')).click();
  await expect(page.locator('#toast')).toContainText('Chưa sao chép được');
  await expect(page.getByRole('button', { name: 'Đã sao chép' })).toHaveCount(0);
});
