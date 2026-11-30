import { dateLabel, localDate, monthDates } from './domain.js';
import { vietnameseLunar } from './vn-lunar.js';
import { createWorkspaceStore, ideaStatus } from './workspace-store.js';

const COLLECTIONS = ['events', 'phases', 'ideas'];
const KINDS = { event: 'Sự kiện', deadline: 'Hạn chót', note: 'Ghi chú' };
const SNOOZE_LIMIT = 3;
const ideaTabs = { active: 'Ý tưởng', completed: 'Hoàn thành', deleted: 'Xóa' };
const lunarLabel = lunar => lunar ? lunar.day + '/' + lunar.month + (lunar.leap ? ' nhuận' : '') : '';
const dueTime = entry => entry.nextAt || (entry.remind && entry.time ? Date.parse(entry.date + 'T' + entry.time + ':00+07:00') : 0);
const byTime = (a, b) => a.time.localeCompare(b.time);
function validDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const value = new Date(date + 'T00:00:00Z');
  return Number.isFinite(+value) && value.toISOString().slice(0, 10) === date;
}

export function createWorkspace({ owner, accountData, render, icon, e, showDialog, dialog, toast, startIdeaVoice, startRoadmapVoice, cloud, cloudChanged }) {
  let calendarDate = localDate();
  let search = '';
  let ideaTab = 'active';
  let dialogOwner;
  const ideaDrafts = new Map();
  const store = createWorkspaceStore({ owner, cloud, changed: cloudChanged });
  const { snapshot, storageKey: key } = store;
  const isCurrent = () => dialogOwner === key();

  function update(collection, updater) {
    if (!store.update(collection, updater)) { toast('Thiết bị chưa lưu được thay đổi. Vui lòng thử lại.'); return false; }
    render();
    return true;
  }

  function reset() {
    calendarDate = localDate();
    search = '';
    ideaTab = 'active';
    ideaDrafts.clear();
    if (dialog.open && dialogOwner) dialog.close();
    dialogOwner = undefined;
  }

  function open(title, content, options) {
    dialogOwner = key();
    if (dialog.open) dialog.close();
    showDialog(title, content, options);
  }

  function action(name, label, extras = '', type = 'secondary-button') {
    return `<button type="button" class="${type}" data-workspace-action="${name}" ${extras}>${label}</button>`;
  }

  dialog.addEventListener('input', event => {
    const form = event.target.form;
    if (!isCurrent() || form?.dataset.workspaceForm !== 'ideas') return;
    ideaDrafts.set(form.dataset.id, { title: form.elements.title.value, note: form.elements.note.value });
  });

  function renderCalendar() {
    const model = snapshot();
    const today = localDate();
    const events = model.events.filter(entry => entry.date === calendarDate).sort(byTime);
    const data = accountData();
    const scheduled = new Set(model.events.map(event => event.date));
    const planned = new Set(data.tasks.map(task => task.date));
    const noted = new Set(data.days.filter(day => day.reflection).map(day => day.date));
    const dates = monthDates(calendarDate);
    const pad = (new Date(dates[0] + 'T12:00Z').getUTCDay() + 6) % 7;
    const rangeLabel = dateLabel(calendarDate, { day: undefined, month: 'long', year: 'numeric' });
    const day = vietnameseLunar(calendarDate);
    return `<section class="workspace-calendar">
      <div class="workspace-pager">${action('calendar-shift', icon('chevron'), 'data-value="-1" aria-label="Khoảng lịch trước"', 'icon-button flip')}
        <strong>${e(rangeLabel)}</strong>${action('calendar-shift', icon('chevron'), 'data-value="1" aria-label="Khoảng lịch sau"', 'icon-button')}</div>
      <div class="panel lunar-grid">
        ${['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(label => `<span class="lunar-weekday">${label}</span>`).join('')}${'<span></span>'.repeat(pad)}
        ${dates.map(date => {
          const lunar = vietnameseLunar(date), lunarText = lunarLabel(lunar);
          const marks = [scheduled.has(date) && 'có lịch trình', planned.has(date) && 'có công việc', noted.has(date) && 'có ghi chép'].filter(Boolean);
          const aria = [dateLabel(date, { month: 'long', year: 'numeric' }), lunarText && 'âm lịch ' + lunarText, ...marks].filter(Boolean).join(', ');
          return action('calendar-date', `<strong>${+date.slice(8)}</strong><small>${lunar ? (lunar.day === 1 ? lunarText : lunar.day) : '—'}</small><i class="${marks.length ? 'marked' : ''}" aria-hidden="true"></i>`,
            `data-value="${date}" aria-label="${e(aria)}" aria-pressed="${date === calendarDate}" ${date === today ? 'aria-current="date"' : ''}`, 'lunar-cell');
        }).join('')}
        </div>
      <section class="panel agenda" aria-label="Lịch trình trong ngày">
        <div class="workspace-heading"><div><time datetime="${calendarDate}">${e(dateLabel(calendarDate, { weekday: 'long', year: 'numeric' }))}</time>
          <small>${day ? 'Âm lịch ' + lunarLabel(day) + '/' + day.year : 'Âm lịch hỗ trợ năm 2000–2100'} · Giờ Việt Nam</small></div>
          ${action('calendar-today', 'Hôm nay', '', 'text-button')}</div>
        ${events.length ? events.map(event => `<div class="workspace-row event-row">
          <span class="event-time">${event.time || 'Cả ngày'}</span>
          ${action('edit-event', `<strong>${e(event.title)}</strong><small>${KINDS[event.kind] || 'Sự kiện'}${event.note ? ' · ' + e(event.note) : ''}</small>`, 'data-id="' + e(event.id) + '"', 'workspace-item-link')}
          ${event.remind ? `<span class="event-bell" title="${event.acknowledged ? 'Đã xác nhận' : 'Có nhắc'}">${icon(event.acknowledged ? 'check' : 'bell')}</span>` : ''}</div>`).join('') : '<p class="workspace-empty">Chưa có sự kiện, hạn chót hay ghi chú lịch.</p>'}
        ${data.reminders.length ? `<details class="workspace-details"><summary>Nhắc hằng ngày</summary><p>${data.reminders.filter(item => item.enabled).map(item => `${({ morning: 'Mục tiêu ngày mới', noon: 'Kiểm tra tiến độ', evening: 'Nhìn lại hôm nay' })[item.kind]} ${e(item.time.slice(0, 5))}`).join(' · ') || 'Đang tắt'}.</p></details>` : ''}
      </section>
      ${action('edit-event', icon('plus') + ' Thêm lịch trình', '', 'primary-button workspace-add')}</section>`;
  }

  function renderPhases() {
    const phases = snapshot().phases;
    return `<div class="page-heading simple workspace-heading"><h1>Giai đoạn</h1>
      ${action('edit-phase', icon('plus'), 'aria-label="Thêm giai đoạn" title="Thêm giai đoạn"', 'primary-button workspace-add')}</div>
      ${syncNotice('phases')}
      ${phases.length ? `<ol class="roadmap" role="list" aria-label="Lộ trình">${phases.map((phase, index) => {
        const id = `data-id="${e(phase.id)}"`;
        const title = e(phase.title);
        return `<li class="roadmap-step" data-roadmap-phase="${e(phase.id)}"><span class="roadmap-number" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span>
          <article class="panel roadmap-card"><div class="roadmap-heading"><h2>${title}</h2><button type="button" class="icon-button roadmap-grip" data-phase-grip aria-label="Kéo để di chuyển ${title}" aria-keyshortcuts="ArrowUp ArrowDown" title="Kéo hoặc dùng phím lên xuống để đổi thứ tự">${icon('grip')}</button></div>
          ${phase.note ? `<p class="workspace-description">${e(phase.note)}</p>` : ''}
          <div class="roadmap-actions">
            ${action('edit-phase', icon('pencil'), `${id} aria-label="Chỉnh sửa ${title}" title="Chỉnh sửa"`, 'icon-button')}
            ${action('confirm-delete', icon('trash'), `${id} data-value="phases" aria-label="Xóa ${title}" title="Xóa"`, 'icon-button roadmap-delete')}
          </div></article></li>`;
      }).join('')}</ol>` : `<div class="panel workspace-empty-state">${icon('target')}<h2>Chưa có giai đoạn</h2></div>`}`;
  }

  function syncNotice(kind) {
    if (store.syncError(kind)) return `<div class="workspace-sync" role="status">Chưa đồng bộ được danh sách. Các thay đổi vẫn ở thiết bị.
      ${action('sync-workspace', 'Thử lại', `data-value="${kind}"`, 'text-button')}</div>`;
    return store.hasPending(kind) ? `<div class="workspace-sync" role="status">${navigator.onLine ? 'Đang đồng bộ danh sách…' : 'Thay đổi đang chờ kết nối để đồng bộ.'}</div>` : '';
  }

  function renderIdeaList() {
    const all = snapshot().ideas.filter(idea => ideaStatus(idea) === ideaTab);
    const term = search.trim().toLocaleLowerCase('vi');
    const results = all.filter(idea => !term || (idea.title + ' ' + (idea.note || '')).toLocaleLowerCase('vi').includes(term));
    return results.length ? results.map(idea => `<article class="panel idea-card">
      ${action(ideaTab === 'active' ? 'edit-idea' : 'view-idea', `${icon('bulb')}<span><strong>${e(idea.title)}</strong>${idea.note ? `<span class="idea-excerpt">${e(idea.note.slice(0, 140))}${idea.note.length > 140 ? '…' : ''}</span>` : ''}</span>`, `data-id="${e(idea.id)}"`, 'idea-link')}
      <details class="idea-actions"><summary aria-label="Thao tác cho ${e(idea.title)}" title="Thao tác">${icon('more')}</summary><div class="idea-action-list">${ideaActionButtons(idea)}</div></details></article>`).join('') :
      `<div class="panel workspace-empty-state">${icon('bulb')}<h2>${term ? 'Không tìm thấy ý tưởng' : ideaTab === 'completed' ? 'Chưa có ý tưởng hoàn thành' : ideaTab === 'deleted' ? 'Chưa có ý tưởng đã xóa' : 'Chưa có ý tưởng'}</h2></div>`;
  }

  function ideaActionButtons(idea) {
    const status = ideaStatus(idea), id = `data-id="${e(idea.id)}"`;
    const first = status === 'active' ? ['completed', 'Đánh dấu hoàn thành'] : ['active', 'Khôi phục'];
    return action('idea-status', first[1], `${id} data-value="${first[0]}"`, 'text-button') + (status === 'deleted' ? '' :
      action('idea-status', `Chuyển vào mục ${ideaTabs.deleted}`, `${id} data-value="deleted"`, 'text-button roadmap-delete'));
  }

  function renderIdeas() {
    return `<div class="page-heading simple workspace-heading"><h1>Ý tưởng</h1>${action('edit-idea', icon('plus'), 'aria-label="Thêm ý tưởng" title="Thêm ý tưởng"', 'primary-button workspace-add')}</div>
      <label class="workspace-search">${icon('search')}<span class="sr-only">Tìm ý tưởng</span><input type="search" id="idea-search" data-workspace-search placeholder="Tìm ý tưởng..." value="${e(search)}"></label>
      <div class="segmented idea-tabs" role="group" aria-label="Trạng thái ý tưởng">${Object.entries(ideaTabs).map(([value, label]) =>
        action('idea-tab', label, `data-value="${value}" aria-pressed="${value === ideaTab}"`, value === ideaTab ? 'active' : '')).join('')}</div>
      ${syncNotice('ideas')}<div class="workspace-list" id="idea-results">${renderIdeaList()}</div>`;
  }

  function refreshIdeaList() {
    const output = document.getElementById('idea-results');
    if (output) output.innerHTML = renderIdeaList();
  }

  function edit(collection, id) {
    const item = snapshot()[collection].find(entry => entry.id === id);
    const isIdea = collection === 'ideas';
    const draft = isIdea ? ideaDrafts.get(item?.id || '') : undefined;
    const title = { events: 'lịch trình', phases: 'giai đoạn', ideas: 'ý tưởng' }[collection];
    const select = (id, label, choices, value) => `<label for="${id}">${label}</label><select name="${id}" id="${id}">${choices.map(([key, name]) => `<option value="${e(key)}" ${key === value ? 'selected' : ''}>${e(name)}</option>`).join('')}</select>`;
    const input = (name, label, value, type = 'text', attrs = '') => `<label for="workspace-${name}">${label}</label><input name="${name}" id="workspace-${name}" type="${type}" value="${e(value)}" ${attrs}>`;
    const textarea = (name, label, value, attrs) => `<label for="workspace-${name}">${label}</label><textarea name="${name}" id="workspace-${name}" ${attrs}>\n${e(value)}</textarea>`;
    let fields = input('title', collection === 'events' ? 'Tên' : 'Tiêu đề', (draft || item)?.title, 'text', 'required maxlength="120"');
    if (collection === 'events') {
      fields += select('kind', 'Loại', Object.entries(KINDS), item?.kind);
      fields += input('date', 'Ngày', item?.date || calendarDate, 'date', 'required');
      fields += input('time', 'Giờ Việt Nam', item?.time, 'time');
      fields += `<label class="workspace-checkbox"><input type="checkbox" name="remind" ${item?.remind ? 'checked' : ''}> Nhắc trong ứng dụng</label><p class="field-hint">Nhắc khi Super Day đang mở. Cần có giờ để đặt nhắc.</p>`;
    }
    fields += textarea('note', 'Nội dung', (draft || item)?.note, collection === 'events' ? 'maxlength="5000" rows="3"' : 'rows="5"');
    open((item ? 'Sửa ' : 'Thêm ') + title, `<form data-workspace-form="${collection}" data-id="${e(item?.id)}">${fields}
      <p class="workspace-form-status" role="alert"></p><div class="button-row">
      <button class="primary-button" type="submit">${isIdea ? 'Lưu ý tưởng' : 'Lưu'}</button>
      ${item && collection === 'phases' ? action('confirm-delete', icon('trash'), `data-id="${e(item.id)}" data-value="phases" aria-label="Xóa ${e(item.title)}" title="Xóa"`, 'icon-button roadmap-delete') : ''}
      ${item && collection === 'events' ? action('confirm-delete', 'Xóa', `data-id="${e(item.id)}" data-value="events"`, 'text-button') : ''}</div></form>`, { ideaEditor: isIdea, phaseEditor: collection === 'phases' });
  }

  function submit(form) {
    if (!isCurrent() || !dialog.open || !dialog.contains(form)) return;
    const collection = form.dataset.workspaceForm;
    if (!COLLECTIONS.includes(collection)) return;
    const current = snapshot()[collection].find(item => item.id === form.dataset.id);
    if (form.dataset.id && !current) return;
    const values = new FormData(form);
    const field = name => String(values.get(name) || '').trim();
    let item = { id: current?.id || crypto.randomUUID(), title: field('title'), note: field('note') };
    const error = message => { form.querySelector('.workspace-form-status').textContent = message; };
    if (!item.title) return error(collection === 'ideas' ? 'Vui lòng nhập tiêu đề.' : 'Vui lòng nhập tên.');
    if (collection === 'events') {
      const date = field('date'), time = field('time'), remind = values.has('remind');
      if (!validDate(date) || (remind && !/^\d\d:\d\d$/.test(time))) return error('Chọn ngày hợp lệ và nhập giờ nếu muốn nhắc.');
      const unchanged = current && current.date === date && current.time === time && current.remind === remind;
      item = { ...item, date, time, remind, kind: field('kind'), snoozes: unchanged ? current.snoozes : 0,
        nextAt: unchanged ? current.nextAt : 0, acknowledged: unchanged && current.acknowledged, alertedAt: unchanged ? current.alertedAt : 0 };
      calendarDate = date;
    }
    if (collection === 'phases') item = { ...current, ...item };
    if (collection === 'ideas') {
      if (!item.note && (!current || current.note?.trim())) return error('Vui lòng nhập nội dung ý tưởng.');
      item = { ...current, ...item };
    }
    const previousTab = ideaTab, previousSearch = search;
    if (collection === 'ideas' && !current) { ideaTab = 'active'; search = ''; }
    if (!update(collection, list => current ? list.map(entry => entry.id === item.id ? item : entry) :
      collection === 'phases' ? [...list, item] : [item, ...list])) {
      ideaTab = previousTab; search = previousSearch;
      return error('Chưa lưu được. Nội dung vẫn ở đây.');
    }
    if (collection === 'ideas') ideaDrafts.delete(form.dataset.id);
    dialog.close();
  }

  function reminders() {
    const now = Date.now();
    return snapshot().events.filter(event => !event.acknowledged && event.remind && dueTime(event) && dueTime(event) >= now - 86400000)
      .sort((a, b) => dueTime(a) - dueTime(b));
  }

  function showReminders() {
    const list = reminders();
    open('Nhắc lịch', list.length ? list.map(entry => `<div class="reminder-inbox-row"><div><strong>${e(entry.title)}</strong><small>${e(entry.time)} · ${e(dateLabel(entry.date))}${entry.nextAt ? ' · Đã hẹn nhắc lại' : ''}</small></div>
      ${action('show-reminder', 'Mở', 'data-id="' + e(entry.id) + '"', 'text-button')}</div>`).join('') :
      '<p class="dialog-copy">Chưa có nhắc lịch. Anh có thể đặt nhắc khi thêm sự kiện trong Lịch.</p>');
  }

  function showReminder(id) {
    const entry = reminders().find(item => item.id === id);
    if (!entry) return showReminders();
    const due = dueTime(entry) <= Date.now();
    open(due ? 'Đã đến giờ!' : 'Nhắc lịch', `<div class="reminder-message">${icon('bell')}<h3>${e(entry.title)}</h3><p>${e(entry.time)} · ${e(dateLabel(entry.date, { weekday: 'long', year: 'numeric' }))}</p></div>
      ${due && entry.snoozes < SNOOZE_LIMIT ? `<div class="reminder-snooze"><h3>Nhắc lại sau</h3><div class="button-row">${[5, 10, 15].map(min => action('snooze', min + ' phút', `data-id="${e(id)}" data-value="${min}"`)).join('')}</div></div>` : ''}
      ${due ? action('acknowledge', icon('check') + ' Đã xem', 'data-id="' + e(id) + '"', 'primary-button') : ''}`);
  }

  function tick() {
    if (document.hidden || dialog.open || document.querySelector('.daily-opening[open], .voice-recorder-dialog[open]')) return;
    const ready = reminders().find(entry => dueTime(entry) <= Date.now() && entry.alertedAt !== dueTime(entry));
    if (!ready) return;
    if (update('events', list => list.map(entry => entry.id === ready.id ? { ...entry, alertedAt: dueTime(entry) } : entry))) showReminder(ready.id);
  }

  function handle(button) {
    const { workspaceAction: name, id, value } = button.dataset;
    if (!name) return;
    if (name === 'calendar-today') { calendarDate = localDate(); return render(); }
    if (name === 'calendar-date') { calendarDate = value; return render(); }
    if (name === 'calendar-shift') {
      const d = new Date(calendarDate.slice(0, 7) + '-01T12:00Z');
      d.setUTCMonth(d.getUTCMonth() + Number(value));
      calendarDate = d.toISOString().slice(0, 10);
      return render();
    }
    if (name === 'edit-event') return edit('events', id);
    if (name === 'edit-phase') return edit('phases', id);
    if (name === 'edit-idea') return edit('ideas', id);
    if (name === 'voice-idea') return startIdeaVoice();
    if (name === 'voice-roadmap') return startRoadmapVoice();
    if (name === 'sync-workspace' && ['ideas', 'phases'].includes(value)) return store.sync(value);
    if (name === 'idea-tab' && Object.hasOwn(ideaTabs, value)) { ideaTab = value; return render(); }
    if (name === 'view-idea') {
      const item = snapshot().ideas.find(idea => idea.id === id);
      if (item) open(e(item.title), `<p class="workspace-description idea-full-note">${e(item.note)}</p><div class="button-row">${ideaActionButtons(item)}</div>`, { ideaEditor: true });
      return;
    }
    if (name === 'idea-status' && Object.hasOwn(ideaTabs, value)) {
      if (dialog.contains(button) && !isCurrent()) return;
      if (update('ideas', list => list.map(item => item.id === id ? { ...item, status: value } : item))) {
        if (dialog.open && dialog.contains(button)) dialog.close();
        toast(value === 'active' ? 'Đã khôi phục ý tưởng.' : value === 'completed' ? 'Đã đánh dấu hoàn thành.' : `Đã chuyển ý tưởng vào mục ${ideaTabs.deleted}.`);
      }
      return;
    }
    if (name === 'reminder-inbox') return showReminders();
    if (name === 'confirm-delete' && ['phases', 'events'].includes(value)) {
      if (dialog.contains(button) && !isCurrent()) return;
      const item = snapshot()[value].find(entry => entry.id === id);
      if (item) open('Xóa mục này?', `<p class="dialog-copy">${e(item.title)}</p><div class="button-row">${action('delete-item','Xóa','data-id="' + e(id) + '" data-value="' + value + '"','primary-button')}<button class="secondary-button" data-dialog-close>Hủy</button></div>`);
      return;
    }
    if (!isCurrent()) return;
    if (name === 'delete-item' && ['phases', 'events'].includes(value) && update(value, list => list.filter(item => item.id !== id))) dialog.close();
    if (name === 'show-reminder') return showReminder(id);
    if (name === 'snooze' || name === 'acknowledge') {
      const entry = reminders().find(item => item.id === id);
      if (!entry || dueTime(entry) > Date.now()) return;
      const min = Number(value);
      if (name === 'snooze' && (![5, 10, 15].includes(min) || entry.snoozes >= SNOOZE_LIMIT)) return;
      if (update('events', list => list.map(item => item.id !== id ? item : name === 'acknowledge'
        ? { ...item, acknowledged: true } : { ...item, nextAt: Date.now() + min * 60000, snoozes: item.snoozes + 1 }))) {
        dialog.close();
        toast(name === 'acknowledge' ? 'Đã xác nhận lời nhắc.' : 'Sẽ nhắc lại sau ' + min + ' phút.');
      }
    }
  }

  async function confirmVoiceSync(kind) {
    await store.sync(kind);
    if (store.hasPending(kind)) throw Error('Kết quả đang chờ đồng bộ. Có thể thử lại mà không tạo thêm mục.');
  }

  async function saveVoiceIdea(capture, idea) {
    if (capture.owner !== key()) throw Error('Tài khoản đã thay đổi. Ý tưởng chưa được lưu.');
    const { id } = capture;
    if (snapshot().ideas.some(entry => entry.id === id)) return confirmVoiceSync('ideas');
    const previousSearch = search;
    const previousTab = ideaTab;
    search = '';
    ideaTab = 'active';
    if (!update('ideas', list => [{ id, ...idea }, ...list])) {
      search = previousSearch;
      ideaTab = previousTab;
      throw Error('Thiết bị chưa lưu được ý tưởng. Bản ghi vẫn ở đây để thử lại.');
    }
    await confirmVoiceSync('ideas');
    if (capture.owner === key()) toast('Đã lưu ý tưởng.');
  }

  function movePhase(id, target) {
    if (!target || id === target) return;
    const moved = update('phases', list => {
      const from = list.findIndex(item => item.id === id), to = list.findIndex(item => item.id === target);
      if (from < 0 || to < 0) return list;
      const reordered = [...list];
      reordered.splice(to, 0, ...reordered.splice(from, 1));
      return reordered;
    });
    if (moved) [...document.querySelectorAll('[data-roadmap-phase]')].find(row => row.dataset.roadmapPhase === id)
      ?.querySelector('[data-phase-grip]')?.focus({ preventScroll: true });
  }

  async function saveRoadmap(capture, phases) {
    if (capture.owner !== key()) throw Error('Tài khoản đã thay đổi. Bản ghi chưa được lưu.');
    const additions = phases.map((phase, i) => ({ ...phase, id: `${capture.id}-${i}` }));
    const missing = additions.filter(phase => !store.contains('phases', phase.id));
    if (missing.length && !update('phases', list => [...list, ...missing])) {
      throw Error('Thiết bị chưa lưu được lộ trình. Bản ghi vẫn ở đây để thử lại.');
    }
    await confirmVoiceSync('phases');
    if (capture.owner === key()) toast(`Đã lưu ${additions.length} giai đoạn.`);
  }

  return { renderCalendar, renderPhases, renderIdeas, handle, submit, snapshot, tick, reset, saveVoiceIdea, saveRoadmap, movePhase, refreshIdeaList,
    sync: store.sync,
    captureVoiceIdea: () => ({ owner: key(), id: crypto.randomUUID() }),
    setSearch(value) {
      search = value;
      refreshIdeaList();
    },
    onStorage(event) {
      if (event.key !== key()) return;
      if (document.activeElement?.matches('[data-workspace-search]')) refreshIdeaList();
      else if (!document.querySelector('[data-dragging]')) render();
    } };
}
