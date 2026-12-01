
import { dailyPlace, DAILY_PLACES } from './daily-places.js';
import { shatterPhoto } from './opening-shatter.js';
import { installOpeningStory, loadOpeningStory } from './opening-story.js';

const PREFIX = 'super-day:opening:v1:';
const PHOTO_PREVIEW_DELAY = 900;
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
    clearTimeout(opening.loadTimer);
    clearTimeout(opening.storyTimer);
    opening.request?.abort();
    opening.stop?.();
    background.inert = false;
    opening.dialog?.close();
    opening.dialog?.remove();
    document.documentElement.classList.remove('has-daily-opening');
    onClose?.();
  }

  function show() {
    const context = getContext();
    if (!context || current || document.hidden) return;
    const { account, date } = context;
    const key = PREFIX + account + ':' + date;
    if (hasSeen(key)) return;
    const opening = { key, account, date, started: false };
    current = opening;
    if (!account.startsWith('account:') || navigator.onLine === false) {
      render(opening, null);
      return;
    }
    const request = new AbortController();
    opening.request = request;
    opening.loadTimer = setTimeout(() => render(opening, null), PHOTO_PREVIEW_DELAY);
    opening.storyTimer = setTimeout(() => request.abort(), STORY_REQUEST_TIMEOUT);
    loadOpeningStory(date, request.signal).then(async story => {
      if (!story || request.signal.aborted) return null;
      const image = new Image();
      image.src = story.photo;
      await image.decode();
      return { story, image };
    }).catch(() => null).then(result => {
      clearTimeout(opening.storyTimer);
      if (current !== opening || opening.started || request.signal.aborted) return;
      if (!opening.dialog) {
        render(opening, result);
      } else if (result && opening.dialog.open) {
        opening.showStory(result);
      } else if (result) {
        render(opening, result);
      }
    });
  }

  function render(opening, preparedStory) {
    if (current !== opening) return;
    clearTimeout(opening.loadTimer);
    const { key, account, date } = opening;
    let place = dailyPlace(date);
    if (!place) { close(opening); return; }

    const dialog = document.createElement('dialog');
    dialog.className = 'daily-opening';
    dialog.setAttribute('aria-labelledby', 'opening-place-name');
    dialog.dataset.date = date;
    dialog.innerHTML = `<button type="button" class="opening-surface" aria-label="Mở Hôm nay" autofocus><img class="opening-photo" alt=""></button>
      <div class="opening-shade"></div><canvas class="opening-fragments" aria-hidden="true" hidden></canvas>
      <div class="opening-copy"><p class="opening-wordmark" aria-hidden="true">superday<span class="brand-seed"></span></p><h1 id="opening-place-name"></h1><p class="opening-country"></p>
      <p class="opening-address"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.7"/></svg><span></span></p><ul class="opening-keywords" aria-label="Đặc điểm địa danh"></ul></div>`;

    const title = dialog.querySelector('h1');
    const country = dialog.querySelector('.opening-country');
    const address = dialog.querySelector('.opening-address');
    const keywords = dialog.querySelector('ul');
    const button = dialog.querySelector('.opening-surface');
    const canvas = dialog.querySelector('canvas');
    let image = dialog.querySelector('img');
    let backFromStory;

    function paintPlace() {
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
      image.style.objectPosition = place.position.map(part => part * 100 + '%').join(' ');
    }

    function showStory({ story, image: storyImage }) {
      place = DAILY_PLACES.find(item => item.image === story.image_url) || {
        id: story.id, name: story.title, country: '', address: '', keywords: [], position: [0.5, 0.5],
      };
      storyImage.className = image.className;
      storyImage.alt = image.alt;
      image.replaceWith(storyImage);
      image = storyImage;
      paintPlace();
      dialog.dataset.story = story.id;
      backFromStory = installOpeningStory(dialog, story);
    }

    opening.dialog = dialog;
    opening.showStory = showStory;
    if (preparedStory) showStory(preparedStory);
    else {
      paintPlace();
      image.src = new URL(place.image, document.baseURI);
    }

    function finish() {
      if (current !== opening) return;
      close(opening);
      enterToday();
    }

    button.addEventListener('click', event => {
      if (opening.started || current !== opening) return;
      opening.started = true;
      seen.add(key);
      try { localStorage.setItem(key, '1'); } catch { /* In-memory fallback for this page. */ }
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) { finish(); return; }
      const rect = button.getBoundingClientRect();
      const point = event.detail
        ? { x: event.clientX - rect.left, y: event.clientY - rect.top }
        : { x: rect.width / 2, y: rect.height / 2 };
      try {
        opening.stop = shatterPhoto(canvas, image, place.position, point, finish);
      } catch { finish(); return; }
      if (!opening.stop) { finish(); return; }
      canvas.hidden = false;
      dialog.classList.add('opening-is-breaking');
    });

    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      if (!opening.started && !backFromStory?.()) close(opening);
    });
    function imageUnavailable() {
      if (current !== opening || opening.dialog !== dialog) return;
      if (preparedStory) render(opening, null);
      else close(opening);
    }
    opening.loadTimer = setTimeout(imageUnavailable, 1600);
    image.decode().then(() => {
      if (current !== opening || opening.dialog !== dialog) return;
      const latest = getContext();
      if (!latest || latest.account !== account || latest.date !== date || hasSeen(key) || document.hidden) {
        close(opening);
        return;
      }
      clearTimeout(opening.loadTimer);
      document.body.append(dialog);
      dialog.showModal();
      background.inert = true;
      document.documentElement.classList.add('has-daily-opening');
    }).catch(imageUnavailable);
  }

  return {
    show,
    get active() { return Boolean(current); },
    reconcile() {
      if (!current) return;
      const context = getContext();
      if (!context || context.account !== current.account || context.date !== current.date ||
        (!current.started && hasSeen(current.key))) close(current);
    },
    onStorage(event) {
      if (current && !current.started && event.key === current.key && event.newValue === '1') close(current);
    },
  };
}
