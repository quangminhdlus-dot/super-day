import { getClient } from './api.js';

const STORY_CACHE = 'super-day:daily-story:v1';

function linkTo(value, relative = false) {
  if (!value) return null;
  try {
    const url = new URL(value, relative ? document.baseURI : undefined);
    if (url.protocol === 'https:' || (relative && url.origin === location.origin)) return url.href;
  } catch { /* Ignore malformed URLs. */ }
  return null;
}

export async function loadOpeningStory(account, date, signal) {
  let cached;
  try {
    const entry = JSON.parse(localStorage.getItem(STORY_CACHE));
    if (entry?.account === account && entry.date === date) cached = entry.data;
  } catch { /* The network can still serve a story. */ }

  let data;
  try {
    if (navigator.onLine === false) throw new Error('Offline');
    const db = await getClient();
    const response = await db.rpc('daily_story_for_date', { p_day: date }).abortSignal(signal).maybeSingle();
    if (response.error) throw response.error;
    data = response.data;
    try {
      if (data) localStorage.setItem(STORY_CACHE, JSON.stringify({ account, date, data }));
      else if (cached) localStorage.removeItem(STORY_CACHE);
    } catch { /* Reading does not require local storage. */ }
  } catch (error) {
    if (!cached) throw error;
    data = cached;
  }
  return data?.story_markdown ? { ...data, photo: linkTo(data.image_url, true) } : null;
}

export function installOpeningStory(dialog, story, onExit) {
  const copy = dialog.querySelector('.opening-copy');
  const surface = dialog.querySelector('.opening-surface');
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'opening-story-trigger';
  trigger.textContent = 'Đọc câu chuyện';
  copy.insertBefore(trigger, copy.querySelector('.opening-story-skip'));

  const panel = document.createElement('section');
  panel.className = 'opening-story';
  panel.hidden = true;
  panel.innerHTML = `<button type="button" class="opening-story-back">‹ Quay lại ảnh</button>
    <article><img class="opening-story-illustration" alt="" hidden><p class="opening-story-context"></p>
    <h2 id="opening-story-title" tabindex="-1"></h2><div class="opening-story-body"></div>
    <footer></footer></article>`;
  dialog.append(panel);

  const heading = panel.querySelector('h2');
  heading.textContent = story.subtitle || story.title;
  const context = panel.querySelector('.opening-story-context');
  context.textContent = [story.title, story.location_or_lifespan]
    .filter((value, index) => value && (index === 0 || !story.title.includes(value))).join(' · ');
  const photo = panel.querySelector('img');
  const body = panel.querySelector('.opening-story-body');
  for (const paragraph of story.story_markdown.split(/\n\s*\n/)) {
    const element = document.createElement('p');
    element.textContent = paragraph.replace(/\n/g, ' ');
    body.append(element);
  }
  if (story.afterthought) {
    const afterthought = document.createElement('p');
    afterthought.className = 'opening-story-afterthought';
    afterthought.textContent = story.afterthought.replace(/\n/g, ' ');
    body.append(afterthought);
  }

  const footer = panel.querySelector('footer');
  function addLink(label, value) {
    const href = linkTo(value);
    if (!href) return;
    const link = document.createElement('a');
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = label;
    footer.append(link);
  }
  story.sources.forEach((url, i) => addLink(story.sources.length === 1 ? 'Nguồn câu chuyện' : `Nguồn ${i + 1}`, url));
  addLink(story.image_credit, story.image_source);
  addLink('Giấy phép ảnh', story.image_license);

  function back() {
    if (panel.hidden) return false;
    panel.hidden = true;
    surface.inert = false;
    copy.inert = false;
    dialog.setAttribute('aria-labelledby', 'opening-place-name');
    trigger.focus();
    return true;
  }

  function open() {
    panel.hidden = false;
    panel.scrollTop = 0;
    surface.inert = true;
    copy.inert = true;
    dialog.setAttribute('aria-labelledby', heading.id);
    heading.focus({ preventScroll: true });
  }
  const backButton = panel.querySelector('button');
  if (onExit) backButton.textContent = '‹ Về Hôm nay';
  trigger.addEventListener('click', open);
  backButton.addEventListener('click', onExit || back);
  return { open, back, trigger, showPhoto() { photo.src = story.photo; photo.hidden = false; } };
}
