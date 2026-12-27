import { daysBetween, relativeDayLabel, dateLabel } from './domain.js';
import { copyText } from './copy-text.js';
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

const PAUSE = 3000; // Nghỉ gõ chừng này thì chữ được gửi lên tài khoản; trên máy thì giữ theo từng phím.

export function createNotesView({ owner, ready, fresh, pending, data, today, queue, persist, icon, e, openDialog, dialog, toast, rerender, plan, startVoice }) {
  let searching = false, term = '', filter = 'all', limit = PAGE;
  let editing = null; // { id, owner, form, base, sent } while the note editor is open.
  let timer;
  const all = () => data().notes || [];
  const find = id => all().find(note => note.id === id && !note.deleted);
  const draftKey = (account = owner()) => 'super-day:note-draft:v1:' + account;
  const editKey = () => 'super-day:note-edit:v1:' + owner();
  const againKey = () => 'super-day:note-again:v1:' + owner();
  // { text, voice, id, sent }: once typing pauses, the draft is also a real note `id` whose saved words are `sent`.
  const readDraft = account => { try { return JSON.parse(localStorage.getItem(draftKey(account))) || { text: '', voice: [] }; } catch { return { text: '', voice: [] }; } };
  function writeDraft(draft) {
    try {
      if (draft.text || draft.id || draft.voice.length) localStorage.setItem(draftKey(), JSON.stringify(draft)); else localStorage.removeItem(draftKey());
      return true;
    } catch { return false; }
  }
  const patch = (id, fields, expected, repaint = true) => queue('note', { id, patch: fields, ...(expected ? { expected } : {}) }, repaint);

  function put(id, body, { expected, repaint } = {}) {
    const text = body.trim();
    if (!text) return false;
    if (text.length > 20000) { toast('Ghi chú dài quá 20.000 ký tự. Hãy tách làm hai.'); return false; }
    // An id that was deleted by Hoàn tác comes back instead of being created twice.
    patch(id, all().some(note => note.id === id) ? { body: text, deleted: false } : { date: today(), body: text, created_at: new Date().toISOString() }, expected, repaint);
    return true;
  }
  const remove = id => patch(id, { deleted: true });

  // Tự lưu (27/12/2026): chữ trong ô ghi là một ghi chú thật ngay khi ngừng gõ, dù chưa bấm Lưu. Bấm Lưu chỉ là khép ô lại để viết câu mới.
  const later = () => { clearTimeout(timer); timer = setTimeout(autosave, PAUSE); };
  function currentDraft() {
    const draft = readDraft();
    const note = ready() && draft.id && all().find(item => item.id === draft.id);
    if (!note || (!note.deleted && (note.body === draft.sent || note.body === draft.text.trim()))) return draft;
    // The note was changed or deleted elsewhere. Words not saved yet become a note of their own; otherwise the other device wins.
    const next = { text: draft.text.trim() === draft.sent ? '' : draft.text, voice: draft.voice };
    writeDraft(next);
    return next;
  }
  // Returns the id of the note that now holds the draft. Without `force` it waits for the previous save, so a slow network never piles up copies.
  function keepDraft(force) {
    // On its own it waits until the account's latest notes are here, so an edit from another device is noticed first.
    if (!(force ? ready() : fresh())) { if (readDraft().text.trim()) later(); return; }
    const draft = currentDraft(), text = draft.text.trim();
    const saved = all().some(note => note.id === draft.id);
    if (text === (draft.sent || '') && (saved || !text)) return draft.id;
    if (!text) { writeDraft({ text: draft.text, voice: draft.voice }); patch(draft.id, { deleted: true }, null, false); return; }
    if (!force && draft.id && pending(draft.id)) { later(); return; }
    const id = draft.id || crypto.randomUUID();
    writeDraft({ ...draft, id }); // The id first: if the app dies here, the next try reuses it.
    if (!put(id, text, { expected: saved && draft.sent ? { body: draft.sent } : null, repaint: false })) return;
    writeDraft({ ...draft, id, sent: text });
    return id;
  }
  function finishDraft() {
    const id = keepDraft(true);
    if (id) writeDraft({ text: '', voice: readDraft().voice });
    return id;
  }

  // The open editor saves the same way. `closing` also settles an edit that met a newer version: both versions stay.
  function keepEdit(edit, closing) {
    const note = find(edit.id), text = edit.body.trim();
    if (text && text !== edit.base && text !== note?.body) {
      if (note?.body === edit.base) {
        if (!closing && pending(note.id)) return later();
        patch(note.id, { body: text }, { body: note.body }, false);
        edit.sent = true;
      } else if (closing) { put(crypto.randomUUID(), text, { repaint: false }); edit.sent = true; }
      else return;
    }
    if (text) edit.base = text;
    try { localStorage.removeItem(editKey()); } catch { /* Nothing was stored. */ }
  }
  const editOf = current => ({ ...current, body: current.form.elements.body.value });
  function keepOpenEdit(closing = false) {
    if (!editing?.form || editing.owner !== owner() || !(closing ? ready() : fresh())) return;
    const edit = editOf(editing);
    keepEdit(edit, closing);
    Object.assign(editing, { base: edit.base, sent: edit.sent });
  }
  // The words now live in another note: the box and the open editor follow them.
  function moved(from, id) {
    const draft = readDraft();
    if (draft.id === from) writeDraft({ ...draft, id });
    if (editing?.id !== from) return;
    editing.id = id;
    for (const el of [editing.form, ...editing.form.querySelectorAll(`[data-id="${CSS.escape(from)}"]`)]) el.dataset.id = id;
  }
  function autosave() { clearTimeout(timer); keepDraft(false); keepOpenEdit(); }

  // After opening the app: words typed before the account was known, then an edit that was cut off.
  function adopt() {
    const typed = readDraft('demo');
    if (owner() === 'demo' || !typed.text.trim() || typed.text.trim() === typed.sent) return;
    const own = readDraft();
    if (writeDraft({ ...own, text: own.text.trim() ? own.text + '\n\n' + typed.text : typed.text })) localStorage.removeItem(draftKey('demo'));
  }
  function resume() {
    if (!fresh()) return;
    if (!editing) {
      let edit;
      try { edit = JSON.parse(localStorage.getItem(editKey())); } catch { /* Unreadable: nothing to bring back. */ }
      if (edit?.id && typeof edit.body === 'string') keepEdit(edit, true);
    }
    keepDraft(false);
  }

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

  const copy = note => act('copy', icon('copy'), `data-id="${e(note.id)}" aria-label="Sao chép ghi chú" title="Sao chép"`, 'icon-button note-copy');
  const corner = note => `<div class="note-corner">${star(note)}${copy(note)}</div>`;

  function taskButton(note, type) {
    return plan.fromNote(note.id) ? act('view-task', 'Xem việc', `data-id="${e(note.id)}"`, type) : act('task', 'Tạo việc', `data-id="${e(note.id)}"`, type);
  }

  function renderAgain() {
    const note = again();
    if (!note) return '';
    return `<section class="panel note-again" aria-label="Gặp lại"><div class="note-again-top"><p class="note-again-when">${icon('undo')} Gặp lại · ${e(relativeDayLabel(note.date, today()).toLocaleLowerCase('vi'))}</p><div class="note-corner">${copy(note)}${star(note)}</div></div>
      <blockquote>${e(note.body)}</blockquote>
      <div class="note-again-actions">${taskButton(note, 'text-button')}${act('read', `${icon('check')} Đã đọc`, `data-id="${e(note.id)}"`, 'secondary-button')}</div></section>`;
  }

  function row(entry) {
    if (entry.kind === 'day') return `<article class="panel note-card is-day"><button type="button" class="note-link" data-open-day="${entry.date}" aria-label="Mở ngày ${e(dateLabel(entry.date))}: ${e(entry.body.slice(0, 80))}">${icon('sun')}<span>${e(entry.body)}</span></button></article>`;
    const { note } = entry, id = `data-id="${e(note.id)}"`, short = e(note.body.slice(0, 60)), label = NOTE_LABELS[note.label];
    const swipe = (name, kind, glyph, text) => `<button type="button" class="swipe-action swipe-${kind}" data-note-action="${name}" ${id} aria-label="${text}: ${short}" title="${text}">${icon(glyph)}</button>`;
    return `<div class="swipe" data-swipe style="--swipe-count:2"><article class="panel note-card swipe-content ${note.label ? 'is-' + note.label : ''}">
      ${act('open', `${label ? icon(label[1]) : ''}<span>${e(note.body)}</span>`, `${id} ${label ? `title="${label[0]}"` : ''}`, 'note-link')}${corner(note)}</article>
      <div class="swipe-actions">${swipe('task', 'edit', 'layers', 'Tạo việc')}${swipe('delete', 'delete', 'trash', 'Xóa')}</div></div>`;
  }

  function renderList() {
    // While its words are in the box above, the note is not listed a second time.
    const writing = !searching && currentDraft().id;
    const entries = noteEntries(all().filter(note => note.id !== writing), data().days, { term, filter, searching });
    if (!entries.length) return `<div class="panel workspace-empty-state">${icon(searching ? 'search' : 'note')}<h2>${searching ? 'Không tìm thấy' : 'Chưa có ghi chú'}</h2></div>`;
    let last;
    return entries.slice(0, limit).map(entry => {
      const head = entry.date === last ? '' : `<h2 class="note-day"><time datetime="${entry.date}">${e(daysBetween(entry.date, today()) < 2 ? relativeDayLabel(entry.date, today()) : dateLabel(entry.date, { weekday: 'long', year: entry.date.slice(0, 4) === today().slice(0, 4) ? undefined : 'numeric' }))}</time></h2>`;
      last = entry.date;
      return head + row(entry);
    }).join('') + (entries.length > limit ? act('more', 'Xem thêm', '', 'text-button plan-foot') : '');
  }

  function render() {
    const draft = currentDraft().text;
    return `<div class="page-heading simple workspace-heading"><h1>Ghi chú</h1><div class="workspace-heading-actions">
      ${act('search', icon('search'), `aria-label="Tìm ghi chú" title="Tìm" aria-expanded="${searching}" aria-controls="note-results"`, `secondary-button workspace-add workspace-search-toggle${searching ? ' active' : ''}`)}
      ${act('new', icon('plus'), 'aria-label="Thêm ghi chú" title="Thêm ghi chú"', 'primary-button workspace-add')}</div></div>
      ${searching ? `<label class="workspace-search">${icon('search')}<span class="sr-only">Tìm ghi chú</span><input type="search" id="note-search" data-note-search placeholder="Tìm..." value="${e(term)}">
        ${act('search', icon('close'), 'aria-label="Đóng tìm kiếm" title="Đóng tìm kiếm"', 'icon-button workspace-search-close')}</label>
        <div class="note-filters" role="group" aria-label="Lọc ghi chú">${Object.entries(FILTERS).map(([value, label]) => act('filter', label, `data-value="${value}" aria-pressed="${value === filter}"`, 'note-filter')).join('')}</div>` :
      `<div class="panel note-compose ${draft.trim() ? 'has-text' : ''}"><label class="sr-only" for="note-compose">Ghi chú mới</label>
        <textarea id="note-compose" data-note-compose rows="1" maxlength="20000" placeholder="Câu nói, bài học…">${e(draft)}</textarea>
        ${act('save', `${icon('check')} Lưu`, '', 'secondary-button note-save')}</div>${renderAgain()}`}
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
    if (!writeDraft({ ...currentDraft(), text: field.value })) toast('Bộ nhớ thiết bị đã đầy. Hãy giữ ứng dụng mở và bấm Lưu.');
    later();
    field.closest('.note-compose')?.classList.toggle('has-text', !!field.value.trim());
    fit(field);
  }

  function open(id) {
    const note = find(id);
    if (!note) return;
    editing = { id, owner: owner(), base: note.body };
    openDialog('Ghi chú', `<form data-note-form data-id="${e(id)}"><label class="sr-only" for="note-body">Nội dung</label>
      <textarea id="note-body" name="body" rows="6" maxlength="20000">\n${e(note.body)}</textarea>
      <div class="note-tools"><div class="note-filters" role="group" aria-label="Nhãn">${Object.entries(NOTE_LABELS).map(([value, [name, glyph]]) =>
        act('label', `${icon(glyph)} ${name}`, `data-id="${e(id)}" data-value="${value}" aria-pressed="${note.label === value}"`, 'note-filter')).join('')}</div><div class="note-corner">${copy(note)}${star(note)}</div></div>
      <p class="workspace-form-status" role="alert"></p>
      <div class="button-row"><button class="primary-button" type="submit">Lưu</button>${taskButton(note, 'secondary-button')}
        ${plan.fromNote(id) ? act('task', icon('plus'), `data-id="${e(id)}" aria-label="Tạo thêm việc" title="Tạo thêm việc"`) : ''}
        ${act('delete', icon('trash'), `data-id="${e(id)}" aria-label="Xóa ghi chú" title="Xóa"`, 'icon-button roadmap-delete')}</div></form>`);
    editing.form = dialog.querySelector('[data-note-form]');
  }

  dialog.addEventListener('input', event => {
    if (event.target.name !== 'body' || event.target.form !== editing?.form || editing.owner !== owner()) return;
    try { localStorage.setItem(editKey(), JSON.stringify({ id: editing.id, base: editing.base, body: event.target.value })); }
    catch { toast('Bộ nhớ thiết bị đã đầy. Hãy giữ ứng dụng mở và bấm Lưu.'); }
    later();
  });
  // Closing the editor keeps what was typed: a tap outside the sheet must not lose a sentence.
  dialog.addEventListener('close', () => {
    const current = editing;
    if (dialog.open && current?.form?.isConnected) return; // A late event from the previous sheet.
    keepOpenEdit(true);
    editing = null;
    if (current?.sent && current.owner === owner()) rerender();
  });

  function openTask(id) {
    const note = find(id);
    if (!note) return;
    const title = note.body.split('\n')[0].trim().slice(0, 120);
    openDialog('Tạo việc', `<form data-note-task data-draft="note-task:${e(id)}" data-id="${e(id)}" data-owner="${e(owner())}"><label class="sr-only" for="note-task-title">Tên việc</label>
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

  // The words as they stand on the screen, also those not saved yet.
  function wordsOf(id) {
    if (editing?.id === id && editing.form?.isConnected) return editing.form.elements.body.value.trim();
    const draft = readDraft();
    return draft.id === id && draft.text.trim() || find(id)?.body || '';
  }
  async function copyNote(button, id) {
    const text = wordsOf(id);
    if (!text) return;
    const done = await copyText(text), status = button.closest('form')?.querySelector('.workspace-form-status');
    const message = done ? 'Đã sao chép.' : 'Chưa sao chép được. Hãy mở ghi chú rồi giữ vào chữ để chép.';
    // A toast would sit behind an open sheet.
    if (status) status.textContent = done ? '' : message; else toast(message);
    if (!done) return;
    button.innerHTML = icon('check');
    button.setAttribute('aria-label', 'Đã sao chép');
    clearTimeout(button.copied);
    button.copied = setTimeout(() => { button.innerHTML = icon('copy'); button.setAttribute('aria-label', 'Sao chép ghi chú'); }, 1600);
  }

  // Dấu cộng dùng chính ô ghi đầu màn, nên chữ gõ vào đi theo đúng đường tự lưu; chữ dở đang có thì viết tiếp.
  function startTyping() {
    if (searching) { searching = false; term = ''; filter = 'all'; limit = PAGE; rerender(); }
    const field = document.getElementById('note-compose');
    if (!field) return;
    field.focus(); // Ngay trong lần chạm thì iPhone mới bật bàn phím.
    field.setSelectionRange(field.value.length, field.value.length);
  }

  function handle(button) {
    const { noteAction: name, id, value } = button.dataset;
    if (name === 'copy') return copyNote(button, id);
    if (name === 'new') return startTyping();
    keepOpenEdit(!['label', 'star'].includes(name)); // These two leave the editor open.
    if (id && id === readDraft().id) finishDraft(); // Found through search: it leaves the box and is handled like any other note.
    if (name === 'voice') {
      if (searching) { searching = false; term = ''; filter = 'all'; limit = PAGE; rerender(); } // The new note must be seen where it lands.
      return startVoice();
    }
    if (name === 'save') {
      if (!ready()) return toast('Chưa mở được tài khoản. Chữ đã được giữ trên máy.');
      const noteId = finishDraft();
      if (!noteId) return;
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
      if (editing) editing.sent = false; // The list behind has just been drawn again.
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
    const draft = currentDraft();
    if (draft.voice.includes(capture.id)) return;
    if (capture.toDraft) {
      later();
      if (!writeDraft({ ...draft, text: mergeReflection(draft.text, text).value, voice: [...draft.voice.slice(-9), capture.id] })) throw Error('Thiết bị chưa lưu được bản chép.');
      return rerender();
    }
    if (!all().some(note => note.id === capture.id)) put(capture.id, text);
    if (!persist()) throw Error('Thiết bị chưa lưu được ghi chú.');
  }
  function polishVoice(capture, original, polished) {
    if (capture.owner !== owner()) return;
    if (capture.toDraft) {
      const draft = currentDraft();
      later();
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

  return { render, handle, input, submit, fit, put, remove, recorder, open, adopt, resume, autosave, moved, refreshList, has: id => !!find(id),
    isTyping: () => !!document.activeElement?.matches('[data-note-search], [data-note-compose]'),
    reset() { searching = false; term = ''; filter = 'all'; limit = PAGE; editing = null; clearTimeout(timer); } };
}
