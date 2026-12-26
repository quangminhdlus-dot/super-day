import { daysBetween, relativeDayLabel, dateLabel } from './domain.js';
import { chooseLightPolish, createVoiceRecorder, mergeReflection } from './reflection-voice.js';

// Ghi chú (26/12/2026): câu nói và bài học. Ghi trước, gắn nhãn sau; mỗi ngày gặp lại một ghi chú cũ và có thể biến nó thành việc.
export const NOTE_LABELS = Object.freeze({ quote: ['Câu nói', 'quote'], lesson: ['Bài học', 'book'] });
const FILTERS = Object.freeze({ all: 'Tất cả', quote: 'Câu nói', lesson: 'Bài học', starred: 'Sao', day: 'Cuối ngày' });
export const AGAIN_AFTER_DAYS = 7;
const PAGE = 80;

// "dung bao gio" finds "Đừng bao giờ".
export function fold(text) {
  return String(text || '').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();
}

function seeded(text) {
  let hash = 2166136261;
  for (const char of text) hash = Math.imul(hash ^ char.codePointAt(0), 16777619);
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
  return ((hash ^ (hash >>> 13)) >>> 0) / 4294967296;
}

// One note a day. Starred notes and notes unread for long weigh more, but every old note keeps a chance.
export function pickAgain(notes, today) {
  const live = notes.filter(note => !note.deleted);
  if (live.some(note => note.read_on === today)) return null;
  let best = null, top = -Infinity;
  for (const note of live) {
    if (daysBetween(note.date, today) < AGAIN_AFTER_DAYS) continue;
    const rested = daysBetween(note.read_on || note.date, today);
    const weight = (note.starred ? 3 : 1) * Math.max(.1, Math.min(rested, 90));
    const score = Math.log(Math.max(1e-9, seeded(`${today}:${note.id}`))) / weight;
    if (score > top) { top = score; best = note; }
  }
  return best;
}

export function noteEntries(notes, days, { term = '', filter = 'all', searching = false } = {}) {
  const query = fold(term);
  const own = filter === 'day' ? [] : notes.filter(note => !note.deleted && (filter === 'all' || (filter === 'starred' ? note.starred : note.label === filter)))
    .map(note => ({ kind: 'note', id: note.id, date: note.date, at: note.created_at || '', body: note.body, note }));
  // Dòng cuối ngày chỉ được tìm và mở lại, không chép sang bảng ghi chú.
  const journal = searching && ['all', 'day'].includes(filter) ? days.filter(day => day.reflection?.trim())
    .map(day => ({ kind: 'day', id: day.date, date: day.date, at: '', body: day.reflection.trim() })) : [];
  return [...own, ...journal].filter(entry => !query || fold(entry.body).includes(query))
    .sort((a, b) => b.date.localeCompare(a.date) || Date.parse(b.at || 0) - Date.parse(a.at || 0));
}

export function createNotesView({ owner, data, today, queue, persist, icon, e, openDialog, dialog, toast, rerender, plan, startVoice }) {
  let searching = false, term = '', filter = 'all', limit = PAGE;
  let editing = null; // { id, owner } while the note editor is open.
  const all = () => data().notes || [];
  const find = id => all().find(note => note.id === id && !note.deleted);
  const draftKey = () => 'super-day:note-draft:v1:' + owner();
  const againKey = () => 'super-day:note-again:v1:' + owner();
  const readDraft = () => { try { return JSON.parse(localStorage.getItem(draftKey())) || { text: '', voice: [] }; } catch { return { text: '', voice: [] }; } };
  function writeDraft(draft) {
    try {
      if (draft.text || draft.voice.length) localStorage.setItem(draftKey(), JSON.stringify(draft)); else localStorage.removeItem(draftKey());
      return true;
    } catch { return false; }
  }
  const patch = (id, fields, expected) => queue('note', { id, patch: fields, ...(expected ? { expected } : {}) });

  function put(id, body) {
    const text = body.trim();
    if (!text) return false;
    if (text.length > 20000) { toast('Ghi chú dài quá 20.000 ký tự. Hãy tách làm hai.'); return false; }
    // An id that was deleted by Hoàn tác comes back instead of being created twice.
    patch(id, all().some(note => note.id === id) ? { body: text, deleted: false } : { date: today(), body: text, created_at: new Date().toISOString() });
    return true;
  }
  const remove = id => patch(id, { deleted: true });

  function savedToast(id) {
    toast('Đã lưu.', Object.entries(NOTE_LABELS).map(([label, [name]]) => ({ label: name, run: () => { if (find(id)) patch(id, { label }); } })));
  }

  function again() {
    const day = today();
    let kept;
    try { kept = JSON.parse(localStorage.getItem(againKey())); } catch { /* Pick again. */ }
    // The choice of the day stays put even after it is starred or edited.
    const same = kept?.date === day && find(kept.id);
    if (same) return all().some(note => !note.deleted && note.read_on === day) ? null : same;
    const picked = pickAgain(all(), day);
    if (picked) try { localStorage.setItem(againKey(), JSON.stringify({ date: day, id: picked.id })); } catch { /* The pick is stable for the day anyway. */ }
    return picked;
  }

  const act = (name, label, extras = '', type = 'icon-button') => `<button type="button" class="${type}" data-note-action="${name}" ${extras}>${label}</button>`;
  const star = note => act('star', icon('star', note.starred ? 'filled' : ''), `data-id="${e(note.id)}" aria-pressed="${note.starred}" aria-label="Gắn sao" title="Gắn sao"`, 'icon-button note-star');

  function taskButton(note, type) {
    return plan.fromNote(note.id) ? act('view-task', 'Xem việc', `data-id="${e(note.id)}"`, type) : act('task', 'Tạo việc', `data-id="${e(note.id)}"`, type);
  }

  function renderAgain() {
    const note = again();
    if (!note) return '';
    return `<section class="panel note-again" aria-label="Gặp lại"><div class="note-again-top"><p class="note-again-when">${icon('undo')} Gặp lại · ${e(relativeDayLabel(note.date, today()).toLocaleLowerCase('vi'))}</p>${star(note)}</div>
      <blockquote>${e(note.body)}</blockquote>
      <div class="note-again-actions">${taskButton(note, 'text-button')}${act('read', `${icon('check')} Đã đọc`, `data-id="${e(note.id)}"`, 'secondary-button')}</div></section>`;
  }

  function row(entry) {
    if (entry.kind === 'day') return `<article class="panel note-card is-day"><button type="button" class="note-link" data-open-day="${entry.date}" aria-label="Mở ngày ${e(dateLabel(entry.date))}: ${e(entry.body.slice(0, 80))}">${icon('sun')}<span>${e(entry.body)}</span></button></article>`;
    const { note } = entry, id = `data-id="${e(note.id)}"`, short = e(note.body.slice(0, 60)), label = NOTE_LABELS[note.label];
    const swipe = (name, kind, glyph, text) => `<button type="button" class="swipe-action swipe-${kind}" data-note-action="${name}" ${id} aria-label="${text}: ${short}" title="${text}">${icon(glyph)}</button>`;
    return `<div class="swipe" data-swipe style="--swipe-count:2"><article class="panel note-card swipe-content ${note.label ? 'is-' + note.label : ''}">
      ${act('open', `${label ? icon(label[1]) : ''}<span>${e(note.body)}</span>`, `${id} ${label ? `title="${label[0]}"` : ''}`, 'note-link')}${star(note)}</article>
      <div class="swipe-actions">${swipe('task', 'edit', 'layers', 'Tạo việc')}${swipe('delete', 'delete', 'trash', 'Xóa')}</div></div>`;
  }

  function renderList() {
    const entries = noteEntries(all(), data().days, { term, filter, searching });
    if (!entries.length) return `<div class="panel workspace-empty-state">${icon(searching ? 'search' : 'note')}<h2>${searching ? 'Không tìm thấy' : 'Chưa có ghi chú'}</h2></div>`;
    let last;
    return entries.slice(0, limit).map(entry => {
      const head = entry.date === last ? '' : `<h2 class="note-day"><time datetime="${entry.date}">${e(daysBetween(entry.date, today()) < 2 ? relativeDayLabel(entry.date, today()) : dateLabel(entry.date, { weekday: 'long', year: entry.date.slice(0, 4) === today().slice(0, 4) ? undefined : 'numeric' }))}</time></h2>`;
      last = entry.date;
      return head + row(entry);
    }).join('') + (entries.length > limit ? act('more', 'Xem thêm', '', 'text-button plan-foot') : '');
  }

  function render() {
    const draft = readDraft().text;
    return `<div class="page-heading simple workspace-heading"><h1>Ghi chú</h1><div class="workspace-heading-actions">
      ${act('search', icon('search'), `aria-label="Tìm ghi chú" title="Tìm" aria-expanded="${searching}" aria-controls="note-results"`, `secondary-button workspace-add workspace-search-toggle${searching ? ' active' : ''}`)}</div></div>
      ${searching ? `<label class="workspace-search">${icon('search')}<span class="sr-only">Tìm ghi chú</span><input type="search" id="note-search" data-note-search placeholder="Tìm..." value="${e(term)}">
        ${act('search', icon('close'), 'aria-label="Đóng tìm kiếm" title="Đóng tìm kiếm"', 'icon-button workspace-search-close')}</label>
        <div class="note-filters" role="group" aria-label="Lọc ghi chú">${Object.entries(FILTERS).map(([value, label]) => act('filter', label, `data-value="${value}" aria-pressed="${value === filter}"`, 'note-filter')).join('')}</div>` :
      `<div class="panel note-compose ${draft.trim() ? 'has-text' : ''}"><label class="sr-only" for="note-compose">Ghi chú mới</label>
        <textarea id="note-compose" data-note-compose rows="1" maxlength="20000" placeholder="Câu nói, bài học…">${e(draft)}</textarea>
        ${act('save', `${icon('check')} Lưu`, '', 'secondary-button note-save')}
        ${act('voice', icon('mic'), 'aria-label="Ghi chú bằng giọng nói" title="Ghi âm"', 'primary-button note-mic')}</div>${renderAgain()}`}
      <div id="note-results">${renderList()}</div>`;
  }

  function fit(field = document.getElementById('note-compose')) {
    if (!field) return;
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight + 2}px`;
  }
  function refreshList() {
    const output = document.getElementById('note-results');
    if (output) output.innerHTML = renderList();
  }

  function input(field) {
    if (field.matches('[data-note-search]')) { term = field.value; limit = PAGE; return refreshList(); }
    if (!writeDraft({ ...readDraft(), text: field.value })) toast('Bộ nhớ thiết bị đã đầy. Hãy giữ ứng dụng mở và bấm Lưu.');
    field.closest('.note-compose')?.classList.toggle('has-text', !!field.value.trim());
    fit(field);
  }

  function open(id) {
    const note = find(id);
    if (!note) return;
    editing = { id, owner: owner() };
    openDialog('Ghi chú', `<form data-note-form data-id="${e(id)}"><label class="sr-only" for="note-body">Nội dung</label>
      <textarea id="note-body" name="body" rows="6" maxlength="20000">\n${e(note.body)}</textarea>
      <div class="note-tools"><div class="note-filters" role="group" aria-label="Nhãn">${Object.entries(NOTE_LABELS).map(([value, [name, glyph]]) =>
        act('label', `${icon(glyph)} ${name}`, `data-id="${e(id)}" data-value="${value}" aria-pressed="${note.label === value}"`, 'note-filter')).join('')}</div>${star(note)}</div>
      <p class="workspace-form-status" role="alert"></p>
      <div class="button-row"><button class="primary-button" type="submit">Lưu</button>${taskButton(note, 'secondary-button')}
        ${plan.fromNote(id) ? act('task', icon('plus'), `data-id="${e(id)}" aria-label="Tạo thêm việc" title="Tạo thêm việc"`) : ''}
        ${act('delete', icon('trash'), `data-id="${e(id)}" aria-label="Xóa ghi chú" title="Xóa"`, 'icon-button roadmap-delete')}</div></form>`);
    editing.form = dialog.querySelector('[data-note-form]');
  }

  function commitBody(form) {
    const note = find(form.dataset.id), text = form.elements.body.value.trim();
    if (!note || !text || text === note.body) return;
    patch(note.id, { body: text }, { body: note.body });
  }
  // Closing the editor keeps what was typed: a tap outside the sheet must not lose a sentence.
  dialog.addEventListener('close', () => {
    const current = editing;
    if (dialog.open && current?.form?.isConnected) return; // A late event from the previous sheet.
    editing = null;
    if (current?.owner === owner() && current.form) commitBody(current.form);
  });

  function openTask(id) {
    const note = find(id);
    if (!note) return;
    const title = note.body.split('\n')[0].trim().slice(0, 120);
    openDialog('Tạo việc', `<form data-note-task data-id="${e(id)}" data-owner="${e(owner())}"><label class="sr-only" for="note-task-title">Tên việc</label>
      <textarea id="note-task-title" name="title" rows="3" maxlength="120" required>${e(title)}</textarea>
      <div class="segmented" role="radiogroup" aria-label="Đưa vào"><label><input type="radio" name="place" value="active" checked><span>Đang làm</span></label><label><input type="radio" name="place" value="later"><span>Ý tưởng</span></label></div>
      <p class="workspace-form-status" role="alert"></p><div class="button-row"><button class="primary-button" type="submit">Tạo việc</button></div></form>`);
  }

  function submit(form) {
    if (form.matches('[data-note-form]')) {
      if (!form.elements.body.value.trim()) { form.querySelector('.workspace-form-status').textContent = 'Ghi chú đang trống.'; return; }
      return dialog.close();
    }
    const title = form.elements.title.value.replace(/\s+/g, ' ').trim(), later = form.elements.place.value === 'later';
    if (form.dataset.owner !== owner() || !find(form.dataset.id)) return dialog.close();
    if (!title) { form.querySelector('.workspace-form-status').textContent = 'Vui lòng nhập tên việc.'; return; }
    if (!plan.addFromNote(form.dataset.id, title, later)) return;
    dialog.close();
    toast(later ? 'Đã thêm vào Ý tưởng.' : 'Đã thêm vào Đang làm.', [{ label: 'Xem', run: () => plan.show(later ? 'later' : 'active') }]);
    rerender();
  }

  function handle(button) {
    const { noteAction: name, id, value } = button.dataset;
    if (name === 'voice') return startVoice();
    if (name === 'save') {
      const draft = readDraft(), noteId = crypto.randomUUID();
      if (!put(noteId, draft.text)) return;
      writeDraft({ text: '', voice: draft.voice });
      rerender();
      return savedToast(noteId);
    }
    if (name === 'search') {
      document.getElementById('toast')?.classList.remove('visible');
      searching = !searching; term = ''; filter = 'all'; limit = PAGE;
      rerender();
      return document.querySelector(searching ? '#note-search' : '.workspace-search-toggle')?.focus();
    }
    if (name === 'filter' && Object.hasOwn(FILTERS, value)) { filter = value; limit = PAGE; return rerender(); }
    if (name === 'more') { limit += PAGE; return refreshList(); }
    const note = find(id);
    if (!note) return;
    if (name === 'open') return open(id);
    if (name === 'task') return openTask(id);
    if (name === 'view-task') { const entry = plan.fromNote(id); return entry ? plan.view(entry) : rerender(); }
    if (name === 'star' || name === 'label') {
      const next = name === 'star' ? { starred: !note.starred } : { label: note.label === value ? '' : value };
      patch(id, next);
      if (dialog.open && dialog.contains(button)) {
        if (name === 'star') { button.setAttribute('aria-pressed', next.starred); button.querySelector('.icon').classList.toggle('filled', next.starred); }
        else button.parentElement.querySelectorAll('button').forEach(item => item.setAttribute('aria-pressed', item.dataset.value === next.label));
      }
      return;
    }
    if (name === 'read') {
      const before = note.read_on ?? null;
      patch(id, { read_on: today() });
      return toast('Mai gặp câu khác.', [{ label: 'Hoàn tác', run: () => patch(id, { read_on: before }) }]);
    }
    if (name === 'delete') {
      if (dialog.open) dialog.close();
      remove(id);
      toast('Đã xóa.', [{ label: 'Hoàn tác', run: () => patch(id, { deleted: false }) }]);
    }
  }

  // Speech becomes a note at once. While a draft is being typed, the words join that draft instead.
  function saveVoice(capture, text) {
    if (capture.owner !== owner()) throw Error('Tài khoản đã thay đổi. Ghi chú chưa được lưu.');
    const draft = readDraft();
    if (draft.voice.includes(capture.id)) return;
    if (capture.toDraft) {
      if (!writeDraft({ text: mergeReflection(draft.text, text).value, voice: [...draft.voice.slice(-9), capture.id] })) throw Error('Thiết bị chưa lưu được bản chép.');
      return rerender();
    }
    if (!all().some(note => note.id === capture.id)) put(capture.id, text);
    if (!persist()) throw Error('Thiết bị chưa lưu được ghi chú.');
  }
  function polishVoice(capture, original, polished) {
    if (capture.owner !== owner()) return;
    if (capture.toDraft) {
      const draft = readDraft();
      if (draft.text.includes(original) && writeDraft({ ...draft, text: draft.text.replace(original, () => polished) })) rerender();
      return;
    }
    const note = find(capture.id);
    if (note?.body === original) patch(note.id, { body: polished }, { body: original });
  }
  const recorder = options => createVoiceRecorder({
    ...options,
    id: 'note-voice-dialog', label: 'Ghi âm ghi chú', finishLabel: 'Xong',
    capture: () => ({ owner: owner(), id: crypto.randomUUID(), toDraft: !!readDraft().text.trim() }),
    async processTranscript({ capture, original, progress, request, checkpoint, commit, active }) {
      if (!progress.saved) {
        await commit(() => saveVoice(capture, original));
        await checkpoint({ saved: true });
      }
      // The transcript is already safe; punctuation is a bonus.
      try {
        const polished = chooseLightPolish(original, await request('polish', original));
        if (active() && polished !== original) await commit(() => polishVoice(capture, original, polished));
      } catch { /* Keep the original words. */ }
      if (!capture.toDraft && active()) savedToast(capture.id);
    },
  });

  return { render, handle, input, submit, fit, put, remove, recorder, open, has: id => !!find(id),
    isTyping: () => document.activeElement?.matches('[data-note-search], [data-note-compose]'),
    reset() { searching = false; term = ''; filter = 'all'; limit = PAGE; editing = null; } };
}
