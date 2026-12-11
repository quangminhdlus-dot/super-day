import { dateLabel, localDate, monthDates, relativeDayLabel, DEFAULT_ZONE } from './domain.js';
import { vietnameseLunar } from './vn-lunar.js';
import { createWorkspaceStore, ideaStatus, ideaStatus as itemStatus } from './workspace-store.js';
import { calendarTime, validCalendarDate } from './calendar-voice.js';

const COLLECTIONS = ['events', 'phases', 'ideas'];
const KINDS = { event: 'Sự kiện', deadline: 'Hạn chót', note: 'Ghi chú' };
const SNOOZE_LIMIT = 3;
const ideaTabs = { active: 'Ý tưởng', completed: 'Hoàn thành', deleted: 'Xóa' };
const phaseTabs = { active: 'Đang làm', completed: 'Hoàn thành', deleted: 'Xóa' };
const lunarLabel = lunar => lunar ? lunar.day + '/' + lunar.month + (lunar.leap ? ' nhuận' : '') : '';
const dueTime = entry => entry.nextAt || (entry.remind && entry.time ? Date.parse(entry.date + 'T' + entry.time + ':00+07:00') : 0);
const byTime = (a, b) => (a.time || '').localeCompare(b.time || '');
export function createWorkspace({ owner, accountData, render, icon, e, showDialog, dialog, toast, goTo = () => {}, startIdeaVoice, startRoadmapVoice, startCalendarVoice, retryCalendarPush, cloud, cloudChanged }) {
  const zone = () => accountData().profile?.timezone || DEFAULT_ZONE;
  const calendarToday = () => localDate(new Date(), zone());
  const signedIn = () => owner().startsWith('account:');
  let calendarDate;
  let search = '';
  let ideaTab = 'active';
  let phaseTab = 'active';
  let searchOpen = false;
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
    calendarDate = undefined;
    search = '';
    ideaTab = 'active';
    phaseTab = 'active';
    searchOpen = false;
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

  function calendarEvents() {
    const currentZone = zone();
    const clock = new Intl.DateTimeFormat('vi-VN', { timeZone: currentZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    return snapshot().events.map(event => {
      const start = event.startAt && new Date(event.startAt);
      return start ? { ...event, date: localDate(start, currentZone), time: clock.format(start) } : event;
    });
  }

  dialog.addEventListener('input', event => {
    const form = event.target.form;
    if (!isCurrent() || form?.dataset.workspaceForm !== 'ideas') return;
    ideaDrafts.set(form.dataset.id, { title: form.elements.title.value, note: form.elements.note.value });
  });

  function renderCalendar() {
    const entries = calendarEvents();
    const today = calendarToday();
    const selectedDate = calendarDate || today;
    const events = entries.filter(entry => entry.date === selectedDate).sort(byTime);
    const data = accountData();
    const scheduled = new Set(entries.map(event => event.date));
    const planned = new Set(data.tasks.map(task => task.date));
    const noted = new Set(data.days.filter(day => day.reflection).map(day => day.date));
    const dates = monthDates(selectedDate);
    const pad = (new Date(dates[0] + 'T12:00Z').getUTCDay() + 6) % 7;
    const rangeLabel = dateLabel(selectedDate, { day: undefined, month: 'long', year: 'numeric' });
    const day = vietnameseLunar(selectedDate);
    return `<section class="workspace-calendar">
      ${signedIn() ? syncNotice('events') : ''}
      ${store.hasCalendarCancellation() ? `<p class="workspace-sync" role="status">Đã xóa lịch. Mốc nhắc cũ đang chờ hủy. ${action('retry-calendar-push', 'Thử lại', '', 'text-button')}</p>` : ''}
      <div class="workspace-pager">${action('calendar-shift', icon('chevron'), 'data-value="-1" aria-label="Khoảng lịch trước"', 'icon-button flip')}
        <strong>${e(rangeLabel)}</strong>${action('calendar-shift', icon('chevron'), 'data-value="1" aria-label="Khoảng lịch sau"', 'icon-button')}</div>
      <div class="panel lunar-grid">
        ${['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(label => `<span class="lunar-weekday">${label}</span>`).join('')}${'<span></span>'.repeat(pad)}
        ${dates.map(date => {
          const lunar = vietnameseLunar(date), lunarText = lunarLabel(lunar);
          const marks = [scheduled.has(date) && 'có lịch trình', planned.has(date) && 'có công việc', noted.has(date) && 'có ghi chép'].filter(Boolean);
          const aria = [dateLabel(date, { month: 'long', year: 'numeric' }), lunarText && 'âm lịch ' + lunarText, ...marks].filter(Boolean).join(', ');
          return action('calendar-date', `<strong>${+date.slice(8)}</strong><small>${lunar ? (lunar.day === 1 ? lunarText : lunar.day) : '—'}</small><i class="${marks.length ? 'marked' : ''}" aria-hidden="true"></i>`,
            `data-value="${date}" aria-label="${e(aria)}" aria-pressed="${date === selectedDate}" ${date === today ? 'aria-current="date"' : ''}`, 'lunar-cell');
        }).join('')}
        </div>
      <section class="panel agenda" aria-label="Lịch trình trong ngày">
        <div class="workspace-heading"><div><time datetime="${selectedDate}">${e(dateLabel(selectedDate, { weekday: 'long', year: 'numeric' }))}</time>
          <small>${day ? 'Âm lịch ' + lunarLabel(day) + '/' + day.year : 'Âm lịch hỗ trợ năm 2000–2100'} · ${e(zone() === DEFAULT_ZONE ? 'Giờ Việt Nam' : zone())}</small></div>
          ${selectedDate === today ? '<span class="agenda-relative">Hôm nay</span>' :
            action('calendar-today', e(relativeDayLabel(selectedDate, today)), 'aria-label="' + e(relativeDayLabel(selectedDate, today)) + ', về hôm nay" title="Về hôm nay"', 'text-button agenda-relative')}</div>
        ${events.length ? events.map(event => `<div class="workspace-row event-row">
          <span class="event-time">${event.time || 'Cả ngày'}</span>
          ${action('edit-event', `<strong>${e(event.title)}</strong><small>${KINDS[event.kind] || 'Sự kiện'}${event.location ? ' · ' + e(event.location) : ''}${event.note ? ' · ' + e(event.note) : ''}</small>`, 'data-id="' + e(event.id) + '"', 'workspace-item-link')}
          ${signedIn() ? reminderStatus(event) : event.remind ? `<span class="event-bell" title="${event.acknowledged ? 'Đã xác nhận' : 'Có nhắc'}">${icon(event.acknowledged ? 'check' : 'bell')}</span>` : ''}</div>`).join('') : '<p class="workspace-empty">Chưa có sự kiện, hạn chót hay ghi chú lịch.</p>'}
        ${data.reminders.length ? `<details class="workspace-details"><summary>Nhắc hằng ngày</summary><p>${data.reminders.filter(item => item.enabled).map(item => `${({ morning: 'Mục tiêu ngày mới', noon: 'Kiểm tra tiến độ', evening: 'Nhìn lại hôm nay' })[item.kind]} ${e(item.time.slice(0, 5))}`).join(' · ') || 'Đang tắt'}.</p></details>` : ''}
      </section></section>`;
  }

  function reminderStatus(event) {
    if (!event.time && !event.cancellingPush) return '';
    const jobs = event.pushStatus || [];
    const future = jobs.filter(job => Date.parse(job.at) > Date.now());
    const scheduledText = jobs.filter(job => job.status === 'scheduled').map(job => `${job.offset} phút`).join(' và ');
    const text = event.cancellingPush ? 'Đang chờ hủy nhắc cũ.' :
      future.some(job => job.status === 'no_device') ? 'Chưa có thiết bị nhận thông báo.' :
      future.some(job => job.status === 'failed' || job.status === 'pending') || (!event.startAt && !jobs.length) ? 'Nhắc lịch đang chờ thiết lập.' :
      scheduledText ? `Đã lên lịch nhắc trước ${scheduledText}.` : 'Không còn mốc nhắc trong tương lai.';
    const retry = event.cancellingPush || future.some(job => ['no_device','failed','pending'].includes(job.status));
    return `<div class="calendar-push-status"><small>${text}</small>${retry ? action('retry-calendar-push', 'Thử lại', '', 'text-button') : ''}</div>`;
  }

  function renderToday(date) {
    const events = calendarEvents().filter(event => event.date === date).sort(byTime);
    if (!events.length) return '';
    return `<section class="panel calendar-today" aria-label="Lịch trình hôm nay"><div class="section-title-icon">${icon('calendar')}<h2>Lịch trình hôm nay</h2></div>
      <ul>${events.map(event => `<li><span class="event-time">${e(event.time || 'Cả ngày')}</span><div>
        <strong>${e(event.title)}</strong>${event.location ? `<p>${e(event.location)}</p>` : ''}${event.note ? `<p>${e(event.note)}</p>` : ''}</div></li>`).join('')}</ul></section>`;
  }

  // One row that slides left on touch screens (or shows its buttons on hover) to reveal actions.
  function swipeRow(card, buttons, extraClass = '') {
    return `<div class="swipe ${extraClass}" data-swipe style="--swipe-count:${buttons.length}">
      ${card}<div class="swipe-actions">${buttons.join('')}</div></div>`;
  }

  function swipeButton(name, kind, label, text, extras) {
    const glyph = { edit: 'pencil', complete: 'check', delete: 'trash', restore: 'undo', phase: 'layers' }[kind];
    return `<button type="button" class="swipe-action swipe-${kind}" data-workspace-action="${name}" ${extras} aria-label="${label}" title="${label}">${icon(glyph)}</button>`;
  }

  function phaseButtons(phase) {
    const status = itemStatus(phase), title = e(phase.title), id = `data-id="${e(phase.id)}"`;
    if (status === 'deleted') return [swipeButton('phase-status', 'restore', `Khôi phục ${title}`, 'Khôi phục', `${id} data-value="active"`)];
    const buttons = status === 'active'
      ? [swipeButton('edit-phase', 'edit', `Chỉnh sửa ${title}`, 'Sửa', id), swipeButton('phase-status', 'complete', `Hoàn thành ${title}`, 'Xong', `${id} data-value="completed"`)]
      : [swipeButton('phase-status', 'restore', `Đưa lại ${title}`, 'Đưa lại', `${id} data-value="active"`)];
    return [...buttons, swipeButton('phase-status', 'delete', `Xóa ${title}`, 'Xóa', `${id} data-value="deleted"`)];
  }

  function renderPhases() {
    const all = snapshot().phases;
    const phases = all.filter(phase => itemStatus(phase) === phaseTab);
    const tabs = `<div class="segmented idea-tabs phase-tabs" role="group" aria-label="Trạng thái giai đoạn">${Object.entries(phaseTabs).map(([value, label]) =>
      action('phase-tab', label, `data-value="${value}" aria-pressed="${value === phaseTab}"`, value === phaseTab ? 'active' : '')).join('')}</div>`;
    const empty = { active: 'Chưa có giai đoạn', completed: 'Chưa có giai đoạn hoàn thành', deleted: 'Chưa có giai đoạn đã xóa' }[phaseTab];
    const titleButton = (phase, extras = '') => `<button type="button" class="roadmap-title-button" data-workspace-action="view-phase" data-id="${e(phase.id)}" ${extras}>${e(phase.title)}</button>`;
    let list;
    if (!phases.length) list = `<div class="panel workspace-empty-state">${icon(phaseTab === 'active' ? 'target' : phaseTab === 'completed' ? 'check' : 'trash')}<h2>${empty}</h2></div>`;
    else if (phaseTab === 'active') list = `<ol class="roadmap" role="list" aria-label="Lộ trình">${phases.map((phase, index) =>
      `<li class="roadmap-step" data-roadmap-phase="${e(phase.id)}"><span class="roadmap-number" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span>
        ${swipeRow(`<article class="panel roadmap-card swipe-content"><h2 class="roadmap-title">${titleButton(phase, 'aria-keyshortcuts="ArrowUp ArrowDown"')}</h2></article>`, phaseButtons(phase))}</li>`).join('')}</ol>`;
    else list = `<div class="workspace-list phase-archive" role="list" aria-label="${phaseTabs[phaseTab]}">${phases.map(phase =>
      `<div role="listitem">${swipeRow(`<article class="panel roadmap-card phase-archived swipe-content">${icon(phaseTab === 'completed' ? 'check' : 'trash')}<h2 class="roadmap-title">${titleButton(phase)}</h2></article>`, phaseButtons(phase))}</div>`).join('')}</div>`;
    return `<div class="page-heading simple workspace-heading"><h1>Giai đoạn</h1>
      ${action('edit-phase', icon('plus'), 'aria-label="Thêm giai đoạn" title="Thêm giai đoạn"', 'primary-button workspace-add')}</div>
      ${tabs}${syncNotice('phases')}${list}`;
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
    return results.length ? results.map(idea => swipeRow(`<article class="panel idea-card swipe-content">
      ${action(ideaTab === 'active' ? 'edit-idea' : 'view-idea', `${icon('bulb')}<span><strong>${e(idea.title)}</strong>${idea.note ? `<span class="idea-excerpt">${e(idea.note.slice(0, 140))}${idea.note.length > 140 ? '…' : ''}</span>` : ''}${idea.phaseId && ideaStatus(idea) === 'completed' ? `<span class="idea-badge">${icon('layers')}Đã thành giai đoạn</span>` : ''}</span>`, `data-id="${e(idea.id)}"`, 'idea-link')}</article>`,
      ideaSwipeButtons(idea))).join('') :
      `<div class="panel workspace-empty-state">${icon('bulb')}<h2>${term ? 'Không tìm thấy ý tưởng' : ideaTab === 'completed' ? 'Chưa có ý tưởng hoàn thành' : ideaTab === 'deleted' ? 'Chưa có ý tưởng đã xóa' : 'Chưa có ý tưởng'}</h2></div>`;
  }

  function ideaSwipeButtons(idea) {
    const status = ideaStatus(idea), title = e(idea.title), id = `data-id="${e(idea.id)}"`;
    if (status === 'deleted') return [swipeButton('idea-status', 'restore', `Khôi phục ${title}`, 'Khôi phục', `${id} data-value="active"`)];
    const buttons = status === 'active'
      ? [swipeButton('idea-to-phase', 'phase', `Chuyển thành giai đoạn: ${title}`, 'Giai đoạn', id), swipeButton('idea-status', 'complete', `Hoàn thành ${title}`, 'Xong', `${id} data-value="completed"`)]
      : [swipeButton('idea-status', 'restore', `Đưa lại ${title}`, 'Đưa lại', `${id} data-value="active"`)];
    return [...buttons, swipeButton('idea-status', 'delete', `Xóa ${title}`, 'Xóa', `${id} data-value="deleted"`)];
  }

  function ideaActionButtons(idea) {
    const status = ideaStatus(idea), id = `data-id="${e(idea.id)}"`;
    const first = status === 'active' ? ['completed', 'Đánh dấu hoàn thành'] : ['active', 'Khôi phục'];
    return action('idea-status', first[1], `${id} data-value="${first[0]}"`, 'text-button') + (status === 'deleted' ? '' :
      action('idea-status', `Chuyển vào mục ${ideaTabs.deleted}`, `${id} data-value="deleted"`, 'text-button roadmap-delete'));
  }

  // Same skeleton as Giai đoạn (heading, tabs, list): search hides behind a magnifier until needed.
  function renderIdeas() {
    const open = searchOpen || !!search;
    return `<div class="page-heading simple workspace-heading"><h1>Ý tưởng</h1><div class="workspace-heading-actions">
      ${action('toggle-search', icon('search'), `aria-label="Tìm ý tưởng" title="Tìm ý tưởng" aria-expanded="${open}" aria-controls="idea-search"`, `secondary-button workspace-add workspace-search-toggle${open ? ' active' : ''}`)}
      ${action('edit-idea', icon('plus'), 'aria-label="Thêm ý tưởng" title="Thêm ý tưởng"', 'primary-button workspace-add')}</div></div>
      ${open ? `<label class="workspace-search">${icon('search')}<span class="sr-only">Tìm ý tưởng</span><input type="search" id="idea-search" data-workspace-search placeholder="Tìm ý tưởng..." value="${e(search)}">
        ${action('close-search', icon('close'), 'aria-label="Đóng tìm kiếm" title="Đóng tìm kiếm"', 'icon-button workspace-search-close')}</label>` : ''}
      <div class="segmented idea-tabs" role="group" aria-label="Trạng thái ý tưởng">${Object.entries(ideaTabs).map(([value, label]) =>
        action('idea-tab', label, `data-value="${value}" aria-pressed="${value === ideaTab}"`, value === ideaTab ? 'active' : '')).join('')}</div>
      ${syncNotice('ideas')}<div class="workspace-list" id="idea-results">${renderIdeaList()}</div>`;
  }

  function refreshIdeaList() {
    const output = document.getElementById('idea-results');
    if (output) output.innerHTML = renderIdeaList();
  }

  function edit(collection, id, fromIdea) {
    const item = snapshot()[collection].find(entry => entry.id === id);
    const isIdea = collection === 'ideas';
    const draft = isIdea ? ideaDrafts.get(item?.id || '') : fromIdea && { title: fromIdea.title.slice(0, 120), note: fromIdea.note || '' };
    const title = { events: 'lịch trình', phases: 'giai đoạn', ideas: 'ý tưởng' }[collection];
    const select = (id, label, choices, value) => `<label for="${id}">${label}</label><select name="${id}" id="${id}">${choices.map(([key, name]) => `<option value="${e(key)}" ${key === value ? 'selected' : ''}>${e(name)}</option>`).join('')}</select>`;
    const input = (name, label, value, type = 'text', attrs = '') => `<label for="workspace-${name}">${label}</label><input name="${name}" id="workspace-${name}" type="${type}" value="${e(value)}" ${attrs}>`;
    const textarea = (name, label, value, attrs) => `<label for="workspace-${name}">${label}</label><textarea name="${name}" id="workspace-${name}" ${attrs}>\n${e(value)}</textarea>`;
    let fields = input('title', collection === 'events' ? 'Tên' : 'Tiêu đề', (draft || item)?.title, 'text', 'required maxlength="120"');
    if (collection === 'events') {
      fields += select('kind', 'Loại', Object.entries(KINDS), item?.kind);
      fields += input('date', 'Ngày', item?.date || calendarDate || calendarToday(), 'date', 'required');
      const eventZone = item?.timezone || zone();
      fields += input('time', eventZone === DEFAULT_ZONE ? 'Giờ Việt Nam' : `Giờ (${e(eventZone)})`, item?.time, 'time');
      fields += input('location', 'Địa điểm', item?.location, 'text', 'maxlength="300"');
      fields += signedIn() ? '<p class="field-hint">Lịch có giờ được nhắc trước 60 và 15 phút khi các mốc này còn ở tương lai.</p>' :
        `<label class="workspace-checkbox"><input type="checkbox" name="remind" ${item?.remind ? 'checked' : ''}> Nhắc trong ứng dụng</label><p class="field-hint">Nhắc khi Super Day đang mở. Cần có giờ để đặt nhắc.</p>`;
    }
    fields += textarea('note', 'Nội dung', (draft || item)?.note, collection === 'events' ? 'maxlength="5000" rows="3"' : 'rows="5"');
    open(fromIdea ? 'Chuyển thành giai đoạn' : (item ? 'Sửa ' : 'Thêm ') + title, `<form data-workspace-form="${collection}" data-id="${e(item?.id)}" ${fromIdea ? `data-from-idea="${e(fromIdea.id)}"` : ''}>${fields}
      <p class="workspace-form-status" role="alert"></p><div class="button-row">
      <button class="primary-button" type="submit">${isIdea ? 'Lưu ý tưởng' : fromIdea ? 'Thêm vào Giai đoạn' : 'Lưu'}</button>
      ${item && isIdea && ideaStatus(item) === 'active' ? action('idea-to-phase', icon('layers') + ' Chuyển thành giai đoạn', `data-id="${e(item.id)}"`, 'text-button idea-to-phase') : ''}
      ${item && collection === 'phases' ? action('phase-status', icon('trash'), `data-id="${e(item.id)}" data-value="deleted" aria-label="Xóa ${e(item.title)}" title="Xóa"`, 'icon-button roadmap-delete') : ''}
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
      if (!validCalendarDate(date) || ((time || remind) && !calendarTime.test(time))) return error('Chọn ngày hợp lệ và nhập giờ nếu muốn nhắc.');
      const unchanged = current && current.date === date && current.time === time && current.remind === remind;
      item = { ...current, ...item, date, time, timezone: current?.timezone || zone(), location: field('location'), remind, kind: field('kind'), snoozes: unchanged ? current.snoozes : 0,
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
    if (collection === 'phases' && !current && form.dataset.fromIdea) finishIdeaToPhase(form.dataset.fromIdea, item.id);
  }

  // The idea that became a phase moves to Completed, so the same work never sits in two lists.
  function finishIdeaToPhase(ideaId, phaseId) {
    const idea = snapshot().ideas.find(entry => entry.id === ideaId);
    if (!idea) return;
    ideaDrafts.delete(ideaId);
    const previous = { status: idea.status ?? 'active', phaseId: idea.phaseId ?? null };
    update('ideas', list => list.map(entry => entry.id === ideaId ? { ...entry, status: 'completed', phaseId } : entry));
    toast('Đã thêm vào Giai đoạn.', [
      { label: 'Hoàn tác', run: () => {
        update('phases', list => list.filter(entry => entry.id !== phaseId));
        update('ideas', list => list.map(entry => entry.id === ideaId ? { ...entry, ...previous } : entry));
        toast('Đã hoàn tác.');
      } },
      { label: 'Xem', run: () => { phaseTab = 'active'; goTo('phases'); } },
    ]);
  }

  // Change a phase or idea status, with a few seconds to undo a slip of the finger.
  function setStatus(collection, id, status) {
    const list = snapshot()[collection];
    const index = list.findIndex(entry => entry.id === id);
    if (index < 0) return false;
    const before = list[index], previous = before.status ?? 'active';
    if (itemStatus(before) === status) return false;
    const changed = update(collection, items => {
      const next = items.map(entry => entry.id === id ? { ...entry, status } : entry);
      // A phase brought back goes to the end of the current roadmap.
      if (collection !== 'phases' || status !== 'active') return next;
      const moved = next.find(entry => entry.id === id);
      return [...next.filter(entry => entry.id !== id), moved];
    });
    if (!changed) return false;
    const noun = collection === 'phases' ? 'giai đoạn' : 'ý tưởng';
    const message = status === 'completed' ? `Đã chuyển ${noun} vào mục Hoàn thành.` : status === 'deleted' ? `Đã chuyển ${noun} vào mục Xóa.` :
      before.status === 'deleted' ? `Đã khôi phục ${noun}.` : `Đã đưa ${noun} trở lại.`;
    toast(message, [{ label: 'Hoàn tác', run: () => {
      update(collection, items => {
        const current = items.find(entry => entry.id === id);
        if (!current) return items;
        const rest = items.filter(entry => entry.id !== id);
        rest.splice(Math.min(index, rest.length), 0, { ...current, status: previous });
        return rest;
      });
      toast('Đã hoàn tác.');
    } }]);
    return true;
  }

  function reminders() {
    const now = Date.now();
    return snapshot().events.filter(event => !event.acknowledged && event.remind && dueTime(event) && dueTime(event) >= now - 86400000)
      .sort((a, b) => dueTime(a) - dueTime(b));
  }

  function showReminders() {
    if (signedIn()) {
      const upcoming = calendarEvents().filter(event => event.time && event.date >= calendarToday()).sort((a,b) => a.date.localeCompare(b.date) || byTime(a,b));
      return open('Nhắc lịch', upcoming.length ? upcoming.map(event => `<div class="reminder-inbox-row"><div><strong>${e(event.title)}</strong><small>${e(event.time)} · ${e(dateLabel(event.date))}</small></div>${reminderStatus(event)}</div>`).join('') : '<p class="dialog-copy">Chưa có lịch sắp tới có giờ.</p>');
    }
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
    if (signedIn() || document.hidden || dialog.open || document.querySelector('.daily-opening[open], .voice-recorder-dialog[open]')) return;
    const ready = reminders().find(entry => dueTime(entry) <= Date.now() && entry.alertedAt !== dueTime(entry));
    if (!ready) return;
    if (update('events', list => list.map(entry => entry.id === ready.id ? { ...entry, alertedAt: dueTime(entry) } : entry))) showReminder(ready.id);
  }

  function handle(button) {
    const { workspaceAction: name, id, value } = button.dataset;
    if (!name) return;
    if (name === 'calendar-today') { calendarDate = calendarToday(); return render(); }
    if (name === 'calendar-date') { calendarDate = value; return render(); }
    if (name === 'calendar-shift') {
      const d = new Date((calendarDate || calendarToday()).slice(0, 7) + '-01T12:00Z');
      d.setUTCMonth(d.getUTCMonth() + Number(value));
      calendarDate = d.toISOString().slice(0, 10);
      return render();
    }
    if (name === 'edit-event') return edit('events', id);
    if (name === 'edit-phase') return edit('phases', id);
    if (name === 'view-phase') {
      const phase = snapshot().phases.find(item => item.id === id);
      if (phase) open(e(phase.title), `<p class="workspace-description roadmap-detail">${e(phase.note || 'Chưa có nội dung.')}</p>`);
      return;
    }
    if (name === 'edit-idea') return edit('ideas', id);
    if (name === 'voice-idea') return startIdeaVoice();
    if (name === 'voice-roadmap') return startRoadmapVoice();
    if (name === 'voice-calendar') return startCalendarVoice();
    if (name === 'sync-workspace' && ['ideas', 'phases', 'events'].includes(value)) return store.sync(value);
    if (name === 'retry-calendar-push' && signedIn()) return (async () => {
      try { await retryCalendarPush(); await store.sync('events'); if (dialog.open && dialog.contains(button)) showReminders(); }
      catch { toast('Chưa thiết lập được nhắc lịch. Hãy thử lại.'); }
    })();
    if (name === 'idea-tab' && Object.hasOwn(ideaTabs, value)) { ideaTab = value; return render(); }
    if (name === 'view-idea') {
      const item = snapshot().ideas.find(idea => idea.id === id);
      if (item) open(e(item.title), `<p class="workspace-description idea-full-note">${e(item.note)}</p><div class="button-row">${ideaActionButtons(item)}</div>`, { ideaEditor: true });
      return;
    }
    if (name === 'idea-status' && Object.hasOwn(ideaTabs, value)) {
      if (dialog.contains(button) && !isCurrent()) return;
      if (setStatus('ideas', id, value) && dialog.open && dialog.contains(button)) dialog.close();
      return;
    }
    if (name === 'phase-tab' && Object.hasOwn(phaseTabs, value)) { phaseTab = value; return render(); }
    if (name === 'toggle-search' || name === 'close-search') {
      const opening = name === 'toggle-search' && !(searchOpen || search);
      searchOpen = opening;
      if (!opening) search = '';
      render();
      if (opening) document.getElementById('idea-search')?.focus();
      else document.querySelector('.workspace-search-toggle')?.focus();
      return;
    }
    if (name === 'phase-status' && Object.hasOwn(phaseTabs, value)) {
      if (dialog.contains(button) && !isCurrent()) return;
      if (setStatus('phases', id, value) && dialog.open && dialog.contains(button)) dialog.close();
      return;
    }
    if (name === 'idea-to-phase') {
      if (dialog.contains(button) && !isCurrent()) return;
      const idea = snapshot().ideas.find(item => item.id === id);
      if (!idea) return;
      const form = dialog.contains(button) ? button.closest('form') : null;
      // Carry over unsaved edits from the open idea editor.
      const source = form ? { ...idea, title: form.elements.title.value.trim() || idea.title, note: form.elements.note.value.trim() || idea.note } : idea;
      return edit('phases', undefined, source);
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
      ?.querySelector('.roadmap-title-button')?.focus({ preventScroll: true });
  }

  async function saveVoiceCalendar(capture, event) {
    if (capture.owner !== key()) throw Error('Tài khoản đã thay đổi. Lịch trình chưa được lưu.');
    if (!store.contains('events', capture.id)) {
      calendarDate = event.date;
      if (!update('events', list => [...list, { ...event, id: capture.id, kind: 'event' }])) throw Error('Thiết bị chưa lưu được lịch trình.');
    }
    await confirmVoiceSync('events');
    if (capture.owner === key()) toast('Đã lưu lịch trình.');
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

  return { renderCalendar, renderToday, renderPhases, renderIdeas, handle, submit, snapshot, tick, reset, saveVoiceIdea, saveRoadmap, saveVoiceCalendar, movePhase, refreshIdeaList,
    sync: store.sync,
    recordReminderConfirmations: store.recordReminderConfirmations,
    captureVoiceIdea: () => ({ owner: key(), id: crypto.randomUUID() }),
    captureVoiceCalendar: () => ({ owner: key(), id: crypto.randomUUID(), timezone: zone() }),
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
