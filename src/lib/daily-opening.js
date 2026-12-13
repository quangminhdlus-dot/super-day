import { dailyPlace, DAILY_PLACES } from './daily-places.js';
import { shatterPhoto } from './opening-shatter.js';
import { installOpeningStory, loadOpeningStory } from './opening-story.js';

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
    let reader;

    function openDialog() {
      if (current !== opening) return;
      if (!matches(opening) || (!manual && hasSeen(key)) || document.hidden) { close(opening); return; }
      document.body.append(dialog);
      dialog.showModal();
      background.inert = true;
      document.documentElement.classList.add('has-daily-opening');
    }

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
      if (opening.started) return;
      if (manual || !reader?.back()) {
        if (isStory) dismiss();
        else close(opening);
      }
    });

    if (!isStory) {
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
      return;
    }

    dialog.classList.add('daily-story-cover');
    paintPlace({ id: '', name: 'Câu chuyện hôm nay', country: '', address: '', keywords: [] });
    const status = document.createElement('p');
    status.className = 'opening-story-status';
    status.setAttribute('role', 'status');
    copy.append(status);
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'opening-story-trigger';
    retry.textContent = 'Thử lại';
    retry.hidden = true;
    // Mở app là thấy câu chuyện ngay (anh chốt 14/12/2026 6:43): một nút Đọc tiếp, chạm chỗ khác là vào Hôm nay.
    const lead = document.createElement('p');
    lead.className = 'opening-story-lead';
    lead.hidden = true;
    copy.append(lead, retry);
    openDialog();

    async function load() {
      if (current !== opening || opening.started || reader || retry.disabled) return;
      const request = new AbortController();
      opening.request = request;
      retry.disabled = true;
      status.hidden = false;
      status.textContent = '…';
      const timeout = setTimeout(() => request.abort(), STORY_REQUEST_TIMEOUT);
      try {
        const story = await loadOpeningStory(account, date, request.signal);
        if (current !== opening || opening.started) return;
        if (!story) throw new Error('No story available');
        const knownPlace = DAILY_PLACES.find(place => place.image === story.image_url);
        position = knownPlace?.position ?? [0.5, 0.5];
        paintPlace({
          id: story.id, name: knownPlace?.name || story.title,
          country: knownPlace?.country || story.location_or_lifespan || '', address: '', keywords: [],
        });
        dialog.dataset.story = story.id;
        status.hidden = true;
        retry.hidden = true;
        const first = story.story_markdown.split(/\n\s*\n/).map(part => part.replace(/\n/g, ' ').trim()).find(Boolean) || '';
        lead.textContent = first;
        lead.hidden = !first;
        reader = installOpeningStory(dialog, story, () => dismiss());
        if (manual) reader.open();
        else if (document.activeElement === retry) reader.trigger.focus();

        if (story.photo) {
          image.style.objectPosition = position.map(part => part * 100 + '%').join(' ');
          image.src = story.photo;
          image.decode().then(() => {
            if (current !== opening || opening.started) return;
            image.hidden = false;
            dialog.classList.add('has-story-photo');
          }).catch(() => {});
        }
      } catch {
        if (current !== opening || opening.started) return;
        status.textContent = navigator.onLine
          ? 'Chưa tải được câu chuyện.'
          : 'Đang ngoại tuyến.';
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
