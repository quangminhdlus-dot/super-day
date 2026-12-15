import { dailyPlace, DAILY_PLACES } from './daily-places.js';
import { shatterPhoto } from './opening-shatter.js';
import { fillStory, loadOpeningStory } from './opening-story.js';

const PREFIX = 'super-day:opening:v1:';
const STORY_REQUEST_TIMEOUT = 12000;

export function createDailyOpening({ background, getContext, enterToday, onClose }) {
  const seen = new Set();
  let current;

  function hasSeen(key) {
    if (seen.has(key)) return true;
    try { return localStorage.getItem(key) === '1'; }
    catch { return false; }
  }

  function close(opening) {
    if (current !== opening) return;
    current = null;
    clearTimeout(opening.timer);
    opening.request?.abort();
    opening.stop?.();
    background.inert = false;
    opening.dialog.close();
    opening.dialog.remove();
    document.documentElement.classList.remove('has-daily-opening');
    if (opening.manual) background.querySelector('[data-action="daily-story"]')?.focus({ preventScroll: true });
    onClose?.();
  }

  function matches(opening) {
    const context = getContext(opening.manual);
    return context?.account === opening.account && context.date === opening.date;
  }

  function show(manual = false) {
    const context = getContext(manual);
    if (!context || current || document.hidden) return;
    const { account, date } = context;
    const key = PREFIX + account + ':' + date;
    const isStory = account.startsWith('account:');
    if ((!manual && hasSeen(key)) || (manual && !isStory)) return;
    if (isStory) { showStory({ key, account, date, manual }); return; }

    const dialog = document.createElement('dialog');
    dialog.className = 'daily-opening';
    dialog.setAttribute('aria-labelledby', 'opening-place-name');
    dialog.dataset.date = date;
    dialog.innerHTML = `<button type="button" class="opening-surface" aria-label="Mở Hôm nay" autofocus><img class="opening-photo" alt="" hidden></button>
      <div class="opening-shade"></div><canvas class="opening-fragments" aria-hidden="true" hidden></canvas>
      <div class="opening-copy"><p class="opening-wordmark" aria-hidden="true">superday<span class="brand-seed"></span></p><h1 id="opening-place-name"></h1><p class="opening-country"></p>
      <p class="opening-address"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.7"/></svg><span></span></p><ul class="opening-keywords" aria-label="Đặc điểm địa danh"></ul></div>`;

    const opening = { dialog, key, account, date, manual, started: false };
    current = opening;
    const copy = dialog.querySelector('.opening-copy');
    const title = dialog.querySelector('h1');
    const country = dialog.querySelector('.opening-country');
    const address = dialog.querySelector('.opening-address');
    const keywords = dialog.querySelector('ul');
    const button = dialog.querySelector('.opening-surface');
    const canvas = dialog.querySelector('canvas');
    const image = dialog.querySelector('img');
    let position = [0.5, 0.5];

    function openDialog() { present(opening); }

    function paintPlace(place) {
      dialog.dataset.place = place.id;
      title.textContent = place.name;
      title.classList.toggle('long-name', place.name.length > 13);
      country.hidden = !place.country;
      country.textContent = place.country;
      address.hidden = !place.address;
      address.querySelector('span').textContent = place.address;
      keywords.replaceChildren();
      for (const text of place.keywords) {
        const item = document.createElement('li');
        item.textContent = text;
        keywords.append(item);
      }
    }

    function dismiss(event) {
      if (opening.started || current !== opening) return;
      opening.started = true;
      opening.request?.abort();
      seen.add(key);
      try { localStorage.setItem(key, '1'); } catch { /* In-memory fallback. */ }
      function finish() {
        if (current !== opening) return;
        close(opening);
        if (!manual) enterToday();
      }
      if (!event || image.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) { finish(); return; }
      const rect = button.getBoundingClientRect();
      const point = event.detail
        ? { x: event.clientX - rect.left, y: event.clientY - rect.top }
        : { x: rect.width / 2, y: rect.height / 2 };
      try { opening.stop = shatterPhoto(canvas, image, position, point, finish); }
      catch { finish(); return; }
      if (!opening.stop) { finish(); return; }
      canvas.hidden = false;
      dialog.classList.add('opening-is-breaking');
    }

    button.addEventListener('click', dismiss);
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      if (!opening.started) close(opening);
    });

    const place = dailyPlace(date);
    if (!place) { close(opening); return; }
    paintPlace(place);
    position = place.position;
    image.style.objectPosition = position.map(part => part * 100 + '%').join(' ');
    opening.timer = setTimeout(() => close(opening), 1600);
    image.src = new URL(place.image, document.baseURI);
    image.decode().then(() => {
      clearTimeout(opening.timer);
      image.hidden = false;
      openDialog();
    }).catch(() => close(opening));
  }

  function present(opening) {
    if (current !== opening) return false;
    if (!matches(opening) || (!opening.manual && hasSeen(opening.key)) || document.hidden) { close(opening); return false; }
    document.body.append(opening.dialog);
    opening.dialog.showModal();
    background.inert = true;
    document.documentElement.classList.add('has-daily-opening');
    return true;
  }

  // Câu chuyện hôm nay (15/12/2026): một trang đọc tràn viền, ảnh ở trên, toàn bộ chữ ở dưới, cuộn để đọc tiếp.
  // Không còn bìa cắt một khúc và nút Đọc tiếp. Nút đóng nổi ở góc trên, nút Vào Hôm nay ở cuối bài.
  function showStory({ key, account, date, manual }) {
    const dialog = document.createElement('dialog');
    dialog.className = 'daily-opening daily-story';
    dialog.setAttribute('aria-labelledby', 'opening-story-title');
    dialog.dataset.date = date;
    dialog.innerHTML = `<div class="story-sheet"><div class="story-hero"><div class="story-hero-blank"></div></div>
      <article class="story-article"><p class="story-kicker" hidden></p><h1 id="opening-story-title" tabindex="-1">Câu chuyện hôm nay</h1>
      <p class="story-subtitle" hidden></p><p class="opening-story-status" role="status"></p>
      <button type="button" class="story-retry" hidden>Thử lại</button><div class="opening-story-body"></div>
      <footer class="story-sources"></footer><button type="button" class="story-done" hidden>Vào Hôm nay</button></article></div>
      <button type="button" class="story-close" aria-label="Về Hôm nay" title="Về Hôm nay"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>`;
    const opening = { dialog, key, account, date, manual, started: false };
    current = opening;
    const status = dialog.querySelector('.opening-story-status');
    const retry = dialog.querySelector('.story-retry');
    const heading = dialog.querySelector('h1');

    function dismiss() {
      if (opening.started || current !== opening) return;
      opening.started = true;
      opening.request?.abort();
      seen.add(key);
      try { localStorage.setItem(key, '1'); } catch { /* In-memory fallback. */ }
      close(opening);
      if (!manual) enterToday();
    }
    dialog.querySelector('.story-close').addEventListener('click', dismiss);
    dialog.querySelector('.story-done').addEventListener('click', dismiss);
    dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
    if (!present(opening)) return;
    heading.focus({ preventScroll: true });

    async function load() {
      if (current !== opening || opening.started || dialog.dataset.story || retry.disabled) return;
      const request = new AbortController();
      opening.request = request;
      retry.disabled = true;
      retry.hidden = true;
      status.hidden = false;
      status.textContent = '…';
      const timeout = setTimeout(() => request.abort(), STORY_REQUEST_TIMEOUT);
      try {
        const story = await loadOpeningStory(account, date, request.signal);
        if (current !== opening || opening.started) return;
        if (!story) throw new Error('No story available');
        const knownPlace = DAILY_PLACES.find(place => place.image === story.image_url);
        dialog.dataset.story = story.id;
        status.hidden = true;
        fillStory(dialog, story, { name: knownPlace?.name, country: knownPlace?.country, position: knownPlace?.position });
      } catch {
        if (current !== opening || opening.started) return;
        status.textContent = navigator.onLine ? 'Chưa tải được câu chuyện.' : 'Đang ngoại tuyến.';
        retry.hidden = false;
      } finally {
        clearTimeout(timeout);
        retry.disabled = false;
      }
    }
    retry.addEventListener('click', load);
    void load();
  }

  return {
    show: () => show(),
    reopen: () => show(true),
    get active() { return Boolean(current); },
    reconcile() {
      if (!current) return;
      if (!matches(current) || (!current.manual && !current.started && hasSeen(current.key))) close(current);
    },
    onStorage(event) {
      if (current && !current.manual && !current.started && event.key === current.key && event.newValue === '1') close(current);
    },
  };
}
