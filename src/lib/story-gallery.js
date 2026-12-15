import { storyGalleryImages } from './story-gallery-data.js';

function sourceKey(url = '') {
  try {
    const path = new URL(url).pathname;
    return decodeURIComponent(path).normalize('NFC').replace(/_/g, ' ').toLowerCase();
  } catch { return url; }
}

function addCredit(caption, label, href) {
  if (!label) return;
  if (caption.childNodes.length) caption.append(' · ');
  if (!href) { caption.append(label); return; }
  try {
    if (new URL(href).protocol !== 'https:') throw new Error('Invalid credit URL');
  } catch { caption.append(label); return; }
  const link = document.createElement('a');
  link.href = href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = label;
  caption.append(link);
}

export function createStoryGallery(story, position) {
  const cover = story.photo && {
    image: story.photo, source: story.image_source, artist: story.image_credit,
    license: story.image_license, alt: story.title, position,
  };
  const sameSource = sourceKey(cover?.source || '');
  const extras = (storyGalleryImages[story.id] || []).filter(photo => sourceKey(photo.source) !== sameSource);
  // Keep a spare in the manifest so a story without a cover can still show five.
  const photos = cover ? [cover, ...extras] : extras;
  const gallery = document.createElement('section');
  gallery.className = 'story-gallery';
  gallery.setAttribute('aria-label', 'Ảnh câu chuyện');
  gallery.innerHTML = `<div class="story-gallery-track"></div>
    <div class="story-gallery-controls" hidden>
      <button type="button" aria-label="Ảnh trước">‹</button>
      <button type="button" aria-label="Ảnh sau">›</button>
    </div><div class="story-gallery-dots" aria-hidden="true"></div>`;
  const track = gallery.firstElementChild;
  const controls = track.nextElementSibling;
  const dots = gallery.lastElementChild;
  const [prev, next] = controls.children;

  function index() {
    return Math.max(0, Math.min(track.children.length - 1, Math.round(track.scrollLeft / (track.clientWidth || 1))));
  }

  function update() {
    const total = track.children.length;
    const current = index();
    Array.from(track.children).forEach((slide, i) => {
      slide.inert = i !== current;
      if (slide.inert) slide.setAttribute('aria-hidden', 'true');
      else slide.removeAttribute('aria-hidden');
    });
    gallery.hidden = total === 0;
    controls.hidden = total < 2;
    dots.hidden = total < 2;
    if (dots.children.length !== total) dots.replaceChildren(...Array.from({ length: total }, () => document.createElement('i')));
    Array.from(dots.children).forEach((dot, i) => dot.classList.toggle('on', i === current));
    prev.disabled = current === 0;
    next.disabled = current >= total - 1;
  }

  function goTo(position, animate = true) {
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.scrollTo({ left: position * track.clientWidth, behavior: animate && !reduceMotion ? 'smooth' : 'instant' });
  }

  function addPhoto(photo) {
    const slide = document.createElement('figure');
    slide.className = 'story-gallery-slide';
    const image = document.createElement('img');
    image.className = 'opening-story-illustration';
    image.alt = photo.caption || photo.alt;
    image.loading = track.children.length ? 'lazy' : 'eager';
    image.decoding = 'async';
    if (photo.position) image.style.objectPosition = photo.position.map(part => part * 100 + '%').join(' ');
    const caption = document.createElement('figcaption');
    addCredit(caption, photo.caption);
    addCredit(caption, photo.artist || (photo.source ? 'Nguồn ảnh' : ''), photo.source);
    addCredit(caption, photo.license ? 'Giấy phép ảnh' : '', photo.license);
    slide.append(image, caption);
    image.addEventListener('error', () => {
      const current = index();
      const removed = Array.from(track.children).indexOf(slide);
      slide.remove();
      if (photos.length) addPhoto(photos.shift());
      goTo(Math.max(0, Math.min(current - Number(removed < current), track.children.length - 1)), false);
      update();
    }, { once: true });
    track.append(slide);
    image.src = photo.image;
  }

  photos.splice(0, 5).forEach(addPhoto);
  track.addEventListener('scroll', update, { passive: true });
  prev.addEventListener('click', () => goTo(index() - 1));
  next.addEventListener('click', () => goTo(index() + 1));
  update();
  return { gallery, reset() { goTo(0, false); update(); } };
}
