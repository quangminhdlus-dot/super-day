import { getClient } from './api.js';

function linkTo(value, relative = false) {
  if (!value) return null;
  try {
    const url = new URL(value, relative ? document.baseURI : undefined);
    if (url.protocol === 'https:' || (relative && url.origin === location.origin)) return url.href;
  } catch { /* Ignore malformed URLs. */ }
  return null;
}

export async function loadOpeningStory(date, signal) {
  const db = await getClient();
  const { data, error } = await db.rpc('daily_story_for_date', { p_day: date }).abortSignal(signal).maybeSingle();
  if (error) throw error;
  const photo = linkTo(data?.image_url, true);
  return photo && data.story_markdown ? { ...data, photo } : null;
}

export function installOpeningStory(dialog, story) {
  const copy = dialog.querySelector('.opening-copy');
  const surface = dialog.querySelector('.opening-surface');
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'opening-story-trigger';
  trigger.textContent = 'Đọc câu chuyện';
  copy.append(trigger);

  const panel = document.createElement('section');
  panel.className = 'opening-story';
  panel.hidden = true;
  panel.innerHTML = `<button type="button" class="opening-story-back">‹ Quay lại ảnh</button>
    <article><h2 id="opening-story-title" tabindex="-1"></h2><div class="opening-story-body"></div>
    <footer></footer></article>`;
  dialog.append(panel);

  const heading = panel.querySelector('h2');
  heading.textContent = story.subtitle || story.title;
  const body = panel.querySelector('.opening-story-body');
  for (const part of [story.story_markdown, story.afterthought]) {
    for (const paragraph of part?.split(/\n\s*\n/) ?? []) {
      const element = document.createElement('p');
      element.textContent = paragraph.replace(/\n/g, ' ');
      body.append(element);
    }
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

  trigger.addEventListener('click', () => {
    panel.hidden = false;
    panel.scrollTop = 0;
    surface.inert = true;
    copy.inert = true;
    dialog.setAttribute('aria-labelledby', heading.id);
    heading.focus({ preventScroll: true });
  });
  panel.querySelector('button').addEventListener('click', back);
  return back;
}
