import { getClient } from './api.js';
import { createStoryGallery } from './story-gallery.js';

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

// Đổ câu chuyện vào trang đọc: dải ảnh tràn viền ở trên, tên, tiêu đề phụ, toàn bộ bài và nguồn ở dưới.
export function fillStory(dialog, story, place = {}) {
  const title = place.name || story.title;
  dialog.querySelector('h1').textContent = title;
  const kicker = dialog.querySelector('.story-kicker');
  kicker.textContent = place.country || story.location_or_lifespan || '';
  kicker.hidden = !kicker.textContent;
  const subtitle = dialog.querySelector('.story-subtitle');
  subtitle.textContent = story.subtitle && story.subtitle !== title ? story.subtitle : '';
  subtitle.hidden = !subtitle.textContent;

  const hero = dialog.querySelector('.story-hero');
  const { gallery } = createStoryGallery(story, place.position);
  hero.replaceChildren(gallery);
  const sync = () => dialog.classList.toggle('no-story-photo', gallery.hidden);
  sync();
  new MutationObserver(sync).observe(gallery, { attributes: true, attributeFilter: ['hidden'] });

  const body = dialog.querySelector('.opening-story-body');
  body.replaceChildren();
  for (const paragraph of story.story_markdown.split(/\n\s*\n/)) {
    const text = paragraph.replace(/\n/g, ' ').trim();
    if (!text) continue;
    const element = document.createElement('p');
    element.textContent = text;
    body.append(element);
  }
  if (story.afterthought) {
    const afterthought = document.createElement('p');
    afterthought.className = 'opening-story-afterthought';
    afterthought.textContent = story.afterthought.replace(/\n/g, ' ');
    body.append(afterthought);
  }

  const footer = dialog.querySelector('.story-sources');
  footer.replaceChildren();
  story.sources.forEach((url, i) => {
    const href = linkTo(url);
    if (!href) return;
    const link = document.createElement('a');
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = story.sources.length === 1 ? 'Nguồn câu chuyện' : `Nguồn ${i + 1}`;
    footer.append(link);
  });
  dialog.querySelector('.story-done').hidden = false;
}
