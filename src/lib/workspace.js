import { dateLabel, localDate, monthDates, relativeDayLabel, DEFAULT_ZONE } from './domain.js';
import { vietnameseLunar } from './vn-lunar.js';
import { fold } from './notes.js';
import { createWorkspaceStore, ideaStatus, ideaStatus as itemStatus } from './workspace-store.js';
import { calendarTime, validCalendarDate } from './calendar-voice.js';

const COLLECTIONS = ['events', 'phases', 'ideas'];
const KINDS = { event: 'Sự kiện', deadline: 'Hạn chót', note: 'Ghi chú' };
const SNOOZE_LIMIT = 3;
// Kế hoạch (26/12/2026) gộp Giai đoạn và Ý tưởng: ba ngăn cho người dùng, bên dưới vẫn là hai danh sách 'phases' và 'ideas' như cũ.
const planTabs = { active: 'Đang làm', later: 'Ý tưởng', completed: 'Xong' };
const STATUSES = ['active', 'later', 'completed', 'deleted'];
const REVIEW_FROM = 8;
// Việc 'later' là việc đang làm được để sang bên: nó hiện trong ngăn Ý tưởng nhưng vẫn là cùng một mục, nên không thể mất hay trùng.
const phaseStatus = phase => phase.status === 'later' ? 'later' : itemStatus(phase);
const lunarLabel = lunar => lunar ? lunar.day + '/' + lunar.month + (lunar.leap ? ' nhuận' : '') : '';
const dueTime = entry => entry.nextAt || (entry.remind && entry.time ? Date.parse(entry.date + 'T' + entry.time + ':00+07:00') : 0);
const byTime = (a, b) => (a.time || '').localeCompare(b.time || '');
export function createWorkspace({ owner, accountData, render, icon, e, showDialog, dialog, toast, goTo = () => {}, startIdeaVoice, startRoadmapVoice, startCalendarVoice, retryCalendarPush, cloud, cloudChanged, notes, tabChanged = () => {} }) {
  const zone = () => accountData().profile?.timezone || DEFAULT_ZONE;
  const calendarToday = () => localDate(new Date(), zone());
  const signedIn = () => owner().startsWith('account:');
  let calendarDate;
  let search = '';
  let planTab = 'active';
  let trashOpen = false;
  let reviewUndo = [];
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
    trashOpen = false;
    reviewUndo = [];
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
        ${data.reminders.length ? `<details class="workspace-details"><summary>Nhắc hằng ngày</summary><p>${data.reminders.filter(item => item.enabled && item.kind !== 'coach_week').map(item => `${({ morning: 'Mục tiêu ngày mới', noon: 'Kiểm tra tiến độ', evening: 'Nhìn lại hôm nay' })[item.kind]} ${e(item.time.slice(0, 5))}`).join(' · ') || 'Đang tắt'}.</p></details>` : ''}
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
    const glyph = { edit: 'pencil', complete: 'check', delete: 'trash', restore: 'undo' }[kind];
    return `<button type="button" class="swipe-action swipe-${kind}" data-workspace-action="${name}" ${extras} aria-label="${label}" title="${label}">${icon(glyph)}</button>`;
  }

  // An idea that was started lives on as the phase with the same id (older ones: phaseId), so it is listed once.
  function planEntries(tab) {
    const { phases, ideas } = snapshot();
    const byId = new Map(phases.map(phase => [phase.id, phase]));
    const twin = idea => byId.get(idea.id) || (idea.phaseId && byId.get(idea.phaseId));
    const inTab = phases.filter(phase => phaseStatus(phase) === tab).map(item => ({ collection: 'phases', item }));
    if (tab === 'active') return inTab;
    if (tab !== 'later') return [...inTab, ...ideas.filter(idea => !twin(idea) && ideaStatus(idea) === tab).map(item => ({ collection: 'ideas', item }))];
    // A postponed idea returns to the place it had in the list of ideas.
    const placed = new Set();
    const list = ideas.flatMap(idea => {
      const phase = twin(idea);
      if (!phase) return ideaStatus(idea) === 'active' ? [{ collection: 'ideas', item: idea }] : [];
      if (phaseStatus(phase) !== 'later' || placed.has(phase.id)) return [];
      placed.add(phase.id);
      return [{ collection: 'phases', item: phase }];
    });
    return [...inTab.filter(entry => !placed.has(entry.item.id)), ...list];
  }

  const activePhases = () => snapshot().phases.filter(phase => phaseStatus(phase) === 'active');
  const target = ({ collection, item }) => `data-id="${e(item.id)}" data-collection="${collection}"`;

  function planButtons(entry, tab) {
    const title = e(entry.item.title), to = (kind, label, status) => swipeButton('plan-status', kind, `${label} ${title}`, label, `${target(entry)} data-value="${status}"`);
    if (tab === 'deleted') return [to('restore', 'Khôi phục', 'active')];
    const remove = to('delete', 'Xóa', 'deleted');
    if (tab === 'completed') return [to('restore', 'Đưa lại', 'active'), remove];
    return [swipeButton('plan-edit', 'edit', `Chỉnh sửa ${title}`, 'Sửa', target(entry)), to('complete', 'Hoàn thành', 'completed'), remove];
  }

  function roadmapStep(phase, index) {
    const title = `<button type="button" class="roadmap-title-button" data-workspace-action="plan-view" ${target({ collection: 'phases', item: phase })} aria-keyshortcuts="ArrowUp ArrowDown">${e(phase.title)}</button>`;
    return `<li class="roadmap-step" data-roadmap-phase="${e(phase.id)}" ${index < 3 ? 'data-priority' : ''}><span class="roadmap-number" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span>
      ${swipeRow(`<article class="panel roadmap-card swipe-content"><h2 class="roadmap-title">${title}</h2></article>`, planButtons({ collection: 'phases', item: phase }, 'active'))}</li>`;
  }

  function planRow(entry, tab) {
    const { item } = entry;
    const card = tab === 'later' ? `<article class="panel idea-card swipe-content">
      ${action('plan-edit', `${icon('bulb')}<span><strong>${e(item.title)}</strong>${item.note ? `<span class="idea-excerpt">${e(item.note.slice(0, 140))}${item.note.length > 140 ? '…' : ''}</span>` : ''}</span>`, target(entry), 'idea-link')}
      ${action('plan-start', 'Bắt đầu', `${target(entry)} aria-label="Bắt đầu ${e(item.title)}"`, 'text-button idea-start')}</article>` :
      `<article class="panel roadmap-card phase-archived swipe-content">${icon(tab === 'completed' ? 'check' : tab === 'deleted' ? 'trash' : 'layers')}<h2 class="roadmap-title">${action('plan-view', e(item.title), target(entry), 'roadmap-title-button')}</h2></article>`;
    return `<div role="listitem">${swipeRow(card, planButtons(entry, tab))}</div>`;
  }

  const planList = (entries, tab, label) => `<div class="workspace-list phase-archive" role="list" aria-label="${label}">${entries.map(entry => planRow(entry, tab)).join('')}</div>`;
  const planEmpty = (glyph, text) => `<div class="panel workspace-empty-state">${icon(glyph)}<h2>${text}</h2></div>`;

  function renderPlanBody() {
    const term = fold(search);
    if (term) {
      const groups = Object.entries({ ...planTabs, deleted: 'Đã xóa' }).map(([tab, label]) => [tab, label,
        planEntries(tab).filter(({ item }) => fold(`${item.title} ${item.note || ''}`).includes(term))]).filter(([, , entries]) => entries.length);
      return groups.length ? groups.map(([tab, label, entries]) => `<h2 class="plan-label">${label}</h2>${planList(entries, tab, label)}`).join('') : planEmpty('search', 'Không tìm thấy');
    }
    const entries = planEntries(planTab);
    const tabs = `<div class="segmented idea-tabs" role="group" aria-label="Ngăn kế hoạch">${Object.entries(planTabs).map(([value, label]) =>
      action('plan-tab', label, `data-value="${value}" aria-pressed="${value === planTab}"`, value === planTab ? 'active' : '')).join('')}</div>`;
    let list;
    if (planTab === 'active') list = !entries.length ? planEmpty('target', 'Chưa có việc đang làm') :
      `${reviewInvite(entries.length)}${entries.length > 3 ? '<p class="roadmap-divider roadmap-first"><span>Ưu tiên</span></p>' : ''}<ol class="roadmap" role="list" aria-label="Đang làm">${entries.slice(0, 3).map(({ item }, index) => roadmapStep(item, index)).join('')}
        ${entries.length > 3 ? '<li class="roadmap-divider" data-roadmap-divider><span>Còn lại</span></li>' : ''}
        ${entries.slice(3).map(({ item }, index) => roadmapStep(item, index + 3)).join('')}</ol>
        ${entries.length > 3 && reviewState().dismissed ? action('review-open', `${icon('layers')} Rà lại`, '', 'text-button plan-foot') : ''}`;
    else list = entries.length ? planList(entries, planTab, planTabs[planTab]) :
      planTab === 'later' ? planEmpty('bulb', 'Chưa có ý tưởng') : planEmpty('check', 'Chưa có việc đã xong');
    if (planTab === 'completed') {
      const trash = planEntries('deleted');
      if (trash.length) list += `${action('toggle-trash', `${icon('trash')} Đã xóa`, `aria-expanded="${trashOpen}"`, 'text-button plan-foot')}${trashOpen ? planList(trash, 'deleted', 'Đã xóa') : ''}`;
    }
    return tabs + list;
  }

  // Search hides behind a magnifier until needed and looks through all three tabs at once.
  function renderPlan() {
    const open = searchOpen || !!search, adding = planTab === 'later' ? 'Thêm ý tưởng' : 'Thêm việc';
    return `<div class="page-heading simple workspace-heading"><h1>Kế hoạch</h1><div class="workspace-heading-actions">
      ${action('toggle-search', icon('search'), `aria-label="Tìm trong Kế hoạch" title="Tìm" aria-expanded="${open}" aria-controls="plan-body"`, `secondary-button workspace-add workspace-search-toggle${open ? ' active' : ''}`)}
      ${action('plan-add', icon('plus'), `aria-label="${adding}" title="${adding}"`, 'primary-button workspace-add')}</div></div>
      ${open ? `<label class="workspace-search">${icon('search')}<span class="sr-only">Tìm trong Kế hoạch</span><input type="search" id="idea-search" data-workspace-search placeholder="Tìm..." value="${e(search)}">
        ${action('close-search', icon('close'), 'aria-label="Đóng tìm kiếm" title="Đóng tìm kiếm"', 'icon-button workspace-search-close')}</label>` : ''}
      ${syncNotice('phases') || syncNotice('ideas')}<div id="plan-body">${renderPlanBody()}</div>`;
  }

  function refreshPlan() {
    const output = document.getElementById('plan-body');
    if (output) output.innerHTML = renderPlanBody();
  }

  // Rà lại: a one-time invitation to keep, postpone or finish each current item. Progress stays on this device.
  const reviewKey = () => 'super-day:plan-review:v1:' + owner();
  function reviewState() {
    try { return { dismissed: false, seen: [], ...JSON.parse(localStorage.getItem(reviewKey())) }; }
    catch { return { dismissed: false, seen: [] }; }
  }
  function saveReview(patch) {
    try { localStorage.setItem(reviewKey(), JSON.stringify({ ...reviewState(), ...patch })); } catch { /* Only a convenience: the list itself is safe. */ }
  }
  function reviewInvite(count) {
    if (count < REVIEW_FROM || reviewState().dismissed) return '';
    return `<div class="panel plan-review-invite">${action('review-open', `${icon('layers')} Rà lại ${count} việc`, '', 'text-button')}
      ${action('review-dismiss', icon('close'), 'aria-label="Bỏ qua lời mời rà lại" title="Bỏ qua"', 'icon-button')}</div>`;
  }
  function openReview() {
    const seen = new Set(reviewState().seen);
    saveReview({ dismissed: true, ...(activePhases().every(phase => seen.has(phase.id)) ? { seen: [] } : {}) });
    reviewUndo = [];
    open('Rà lại', '<div class="plan-review" id="plan-review"></div>');
    paintReview();
    render();
  }
  function paintReview() {
    const box = document.getElementById('plan-review');
    if (!box) return;
    const seen = new Set(reviewState().seen), left = activePhases().filter(phase => !seen.has(phase.id)), phase = left[0];
    const undo = reviewUndo.length ? action('review-undo', `${icon('undo')} Hoàn tác`, '', 'text-button') : '';
    box.innerHTML = phase ? `<p class="plan-review-count">Còn ${left.length} việc</p><h3>${e(phase.title)}</h3>${phase.note ? `<p class="plan-review-note">${e(phase.note)}</p>` : ''}
      <div class="plan-review-actions">${action('review-pick', 'Giữ', `data-id="${e(phase.id)}" data-value="active"`, 'primary-button')}
        ${action('review-pick', 'Để sau', `data-id="${e(phase.id)}" data-value="later"`)}${action('review-pick', 'Xong', `data-id="${e(phase.id)}" data-value="completed"`)}</div>${undo}` :
      `<div class="workspace-empty-state">${icon('check')}<h3>Đã rà xong</h3></div>${undo}`;
  }
  function pickReview(id, status) {
    const index = snapshot().phases.findIndex(phase => phase.id === id);
    if (index < 0) return;
    const previous = snapshot().phases[index].status ?? 'active';
    if (status !== 'active' && !update('phases', list => list.map(phase => phase.id === id ? { ...phase, status } : phase))) return;
    reviewUndo.push({ id, previous });
    saveReview({ seen: [...new Set([...reviewState().seen, id])] });
    paintReview();
  }
  function undoReview() {
    const last = reviewUndo.pop();
    if (!last) return;
    const phase = snapshot().phases.find(item => item.id === last.id);
    if (phase && (phase.status ?? 'active') !== last.previous) update('phases', list => list.map(item => item.id === last.id ? { ...item, status: last.previous } : item));
    saveReview({ seen: reviewState().seen.filter(id => id !== last.id) });
    paintReview();
  }

  function viewPlan(collection, id) {
    const item = snapshot()[collection]?.find(entry => entry.id === id);
    if (!item) return;
    const entry = { collection, item }, status = collection === 'phases' ? phaseStatus(item) : ideaStatus(item);
    const to = (label, value, type) => action('plan-status', label, `${target(entry)} data-value="${value}"`, type);
    const remove = action('plan-status', icon('trash'), `${target(entry)} data-value="deleted" aria-label="Xóa ${e(item.title)}" title="Xóa"`, 'icon-button roadmap-delete');
    const buttons = status === 'deleted' ? to('Khôi phục', 'active') : status === 'completed' ? to('Đưa lại', 'active') + remove :
      (activePhases()[0]?.id === id ? '' : action('plan-top', 'Đưa lên đầu', target(entry))) + to('Để sau', 'later') + to('Xong', 'completed') +
      action('plan-edit', icon('pencil'), `${target(entry)} aria-label="Sửa ${e(item.title)}" title="Sửa"`, 'icon-button') + remove;
    open(e(item.title), `${item.note ? `<p class="workspace-description roadmap-detail">${e(item.note)}</p>` : '<span class="roadmap-detail" hidden></span>'}
      ${item.noteId && notes.has(item.noteId) ? `<button type="button" class="text-button" data-note-action="open" data-id="${e(item.noteId)}">${icon('note')} Ghi chú gốc</button>` : ''}
      <div class="button-row plan-detail-actions">${buttons}</div>`);
  }

  function syncNotice(kind) {
    if (store.syncError(kind)) return `<div class="workspace-sync" role="status">Chưa đồng bộ được danh sách. Các thay đổi vẫn ở thiết bị.
      ${action('sync-workspace', 'Thử lại', `data-value="${kind}"`, 'text-button')}</div>`;
    return store.hasPending(kind) ? `<div class="workspace-sync" role="status">${navigator.onLine ? 'Đang đồng bộ danh sách…' : 'Thay đổi đang chờ kết nối để đồng bộ.'}</div>` : '';
  }

  function edit(collection, id) {
    const item = snapshot()[collection].find(entry => entry.id === id);
    const isIdea = collection === 'ideas';
    const isLater = isIdea || (!!item && collection === 'phases' && phaseStatus(item) === 'later');
    const draft = isIdea ? ideaDrafts.get(item?.id || '') : undefined;
    const title = { events: 'lịch trình', phases: isLater ? 'ý tưởng' : 'việc', ideas: 'ý tưởng' }[collection];
    const select = (id, label, choices, value) => `<label for="${id}">${label}</label><select name="${id}" id="${id}">${choices.map(([key, name]) => `<option value="${e(key)}" ${key === value ? 'selected' : ''}>${e(name)}</option>`).join('')}</select>`;
    const input = (name, label, value, type = 'text', attrs = '') => `<label for="workspace-${name}">${label}</label><input name="${name}" id="workspace-${name}" type="${type}" value="${e(value)}" ${attrs}>`;
    const textarea = (name, label, value, attrs) => `<label for="workspace-${name}">${label}</label><textarea name="${name}" id="workspace-${name}" ${attrs}>\n${e(value)}</textarea>`;
    // Tên việc và ý tưởng thường dài: ô hai dòng để đọc được trọn tên khi sửa.
    let fields = collection === 'events' ? input('title', 'Tên', item?.title, 'text', 'required maxlength="120"') :
      `<label for="workspace-title">Tiêu đề</label><textarea name="title" id="workspace-title" class="plan-title-input" rows="2" maxlength="120" required>${e((draft || item)?.title)}</textarea>`;
    if (collection === 'events') {
      fields += select('kind', 'Loại', Object.entries(KINDS), item?.kind);
      fields += input('date', 'Ngày', item?.date || calendarDate || calendarToday(), 'date', 'required');
      const eventZone = item?.timezone || zone();
      fields += input('time', eventZone === DEFAULT_ZONE ? 'Giờ Việt Nam' : `Giờ (${e(eventZone)})`, item?.time, 'time');
      fields += input('location', 'Địa điểm', item?.location, 'text', 'maxlength="300"');
      fields += signedIn() ? '' :
        `<label class="workspace-checkbox"><input type="checkbox" name="remind" ${item?.remind ? 'checked' : ''}> Nhắc trong ứng dụng</label>`;
    }
    fields += textarea('note', 'Nội dung', (draft || item)?.note, collection === 'events' ? 'maxlength="5000" rows="3"' : 'rows="5"');
    const entry = item && { collection, item };
    open((item ? 'Sửa ' : 'Thêm ') + title, `<form data-workspace-form="${collection}" data-id="${e(item?.id)}">${fields}
      <p class="workspace-form-status" role="alert"></p><div class="button-row">
      <button class="primary-button" type="submit">Lưu</button>
      ${item && isLater ? action('plan-start', 'Bắt đầu', target(entry)) + action('plan-to-note', `${icon('note')} Chuyển sang Ghi chú`, target(entry), 'text-button') : ''}
      ${item && collection !== 'events' ? action('plan-status', icon('trash'), `${target(entry)} data-value="deleted" aria-label="Xóa ${e(item.title)}" title="Xóa"`, 'icon-button roadmap-delete') : ''}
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
    let item = { id: current?.id || crypto.randomUUID(), title: field('title').replace(/\s+/g, ' '), note: field('note') };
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
    if (collection !== 'events') item = { ...current, ...item };
    const previousTab = planTab, previousSearch = search;
    if (collection !== 'events' && !current) { planTab = collection === 'ideas' ? 'later' : 'active'; search = ''; }
    if (!update(collection, list => current ? list.map(entry => entry.id === item.id ? item : entry) :
      collection === 'phases' ? [...list, item] : [item, ...list])) {
      planTab = previousTab; search = previousSearch;
      return error('Chưa lưu được. Nội dung vẫn ở đây.');
    }
    if (collection === 'ideas') ideaDrafts.delete(form.dataset.id);
    dialog.close();
    if (collection === 'phases' && !current && activePhases().length > 1) toast('Đã thêm vào cuối danh sách.', [{ label: 'Đưa lên đầu', run: () => moveTop(item.id) }]);
  }

  // Starting an idea adds one phase with the idea's own id. The idea itself is untouched, so a failed or repeated step cannot lose or double it.
  function startIdea(idea) {
    let id = idea.id;
    if (store.contains('phases', id)) id = crypto.randomUUID();
    const phase = { id, title: idea.title, note: idea.note || '', ...(idea.noteId ? { noteId: idea.noteId } : {}) };
    if (!update('phases', list => [...list, phase])) return false;
    if (id !== idea.id) update('ideas', list => list.map(entry => entry.id === idea.id ? { ...entry, status: 'completed', phaseId: id } : entry));
    ideaDrafts.delete(idea.id);
    return id;
  }

  function start(collection, id, form) {
    const item = snapshot()[collection]?.find(entry => entry.id === id);
    if (!item) return;
    // Carry over edits that are still in the open editor.
    const edited = form ? { ...item, title: form.elements.title.value.replace(/\s+/g, ' ').trim() || item.title, note: form.elements.note.value.trim() } : item;
    const started = collection === 'ideas' ? startIdea(edited) :
      update('phases', list => [...list.filter(entry => entry.id !== id), { ...edited, status: 'active' }]) && id;
    if (!started) return;
    if (form && dialog.open) dialog.close();
    toast('Đã chuyển vào Đang làm.', [
      { label: 'Hoàn tác', run: () => { setRaw('phases', started, 'later'); toast('Đã hoàn tác.'); } },
      { label: 'Đưa lên đầu', run: () => moveTop(started) },
    ]);
  }

  const setRaw = (collection, id, status) => update(collection, list => list.map(entry => entry.id === id ? { ...entry, status } : entry));

  function moveTop(id) {
    const list = snapshot().phases, from = list.findIndex(item => item.id === id), first = activePhases()[0];
    if (from < 0 || !first || first.id === id) return;
    const next = list[from + 1]?.id;
    movePhase(id, first.id);
    toast('Đã đưa lên đầu.', [{ label: 'Hoàn tác', run: () => update('phases', items => {
      const moved = items.find(item => item.id === id), rest = items.filter(item => item.id !== id);
      if (!moved) return items;
      const at = next ? rest.findIndex(item => item.id === next) : rest.length;
      rest.splice(at < 0 ? rest.length : at, 0, moved);
      return rest;
    }) }]);
  }

  // Change the status of a plan item, with a few seconds to undo a slip of the finger.
  function setStatus(collection, id, status) {
    const list = snapshot()[collection];
    const index = list?.findIndex(entry => entry.id === id) ?? -1;
    if (index < 0) return false;
    const before = list[index], previous = before.status ?? 'active';
    if ((collection === 'phases' ? phaseStatus(before) : itemStatus(before)) === status) return false;
    const changed = update(collection, items => {
      const next = items.map(entry => entry.id === id ? { ...entry, status } : entry);
      // A phase brought back goes to the end of the current roadmap.
      if (collection !== 'phases' || status !== 'active') return next;
      const moved = next.find(entry => entry.id === id);
      return [...next.filter(entry => entry.id !== id), moved];
    });
    if (!changed) return false;
    const message = { completed: 'Đã xong.', deleted: 'Đã xóa.', later: 'Đã chuyển về Ý tưởng.', active: 'Đã đưa trở lại.' }[status];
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

  // The note keeps the idea's id, so pressing twice or losing the network never makes a second note. The idea goes to Đã xóa, not away.
  function toNote(collection, id, form) {
    const item = snapshot()[collection]?.find(entry => entry.id === id);
    if (!item) return;
    const title = form?.elements.title.value.trim() || item.title, note = form ? form.elements.note.value.trim() : item.note || '';
    const previous = item.status ?? 'active';
    if (!notes.put(id, note ? `${title}\n${note}` : title) || !setRaw(collection, id, 'deleted')) return;
    ideaDrafts.delete(id);
    if (dialog.open) dialog.close();
    toast('Đã chuyển sang Ghi chú.', [
      { label: 'Hoàn tác', run: () => { setRaw(collection, id, previous); notes.remove(id); toast('Đã hoàn tác.'); } },
      { label: 'Xem', run: () => goTo('notes') },
    ]);
  }

  // Tạo việc từ một ghi chú: mục mới giữ noteId để hai bên mở được nhau.
  function addFromNote(noteId, title, later) {
    const item = { id: crypto.randomUUID(), title, note: '', noteId };
    return update(later ? 'ideas' : 'phases', list => later ? [item, ...list] : [...list, item]);
  }
  function fromNote(noteId) {
    return ['active', 'later', 'completed'].flatMap(tab => planEntries(tab).map(entry => ({ ...entry, tab }))).find(({ item }) => item.noteId === noteId);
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
    if (name === 'plan-tab' && Object.hasOwn(planTabs, value)) { planTab = value; tabChanged(); return render(); }
    if (name === 'plan-add') return edit(planTab === 'later' ? 'ideas' : 'phases');
    if (name === 'toggle-trash') { trashOpen = !trashOpen; return render(); }
    if (name === 'review-dismiss') { saveReview({ dismissed: true }); return render(); }
    if (name === 'review-open') return openReview();
    if (name.startsWith('plan-') || name.startsWith('review-')) {
      const { collection } = button.dataset, inDialog = dialog.contains(button);
      if (inDialog && !isCurrent()) return;
      const form = inDialog ? button.closest('form') : null;
      if (name === 'review-pick' && STATUSES.includes(value)) return pickReview(id, value);
      if (name === 'review-undo') return undoReview();
      if (!['phases', 'ideas'].includes(collection)) return;
      if (name === 'plan-view') return viewPlan(collection, id);
      if (name === 'plan-edit') return edit(collection, id);
      if (name === 'plan-start') return start(collection, id, form);
      if (name === 'plan-to-note') return toNote(collection, id, form);
      if (name === 'plan-top') { if (dialog.open) dialog.close(); return moveTop(id); }
      if (name === 'plan-status' && STATUSES.includes(value) && setStatus(collection, id, value) && inDialog && dialog.open) dialog.close();
      return;
    }
    if (name === 'voice-idea') return startIdeaVoice();
    if (name === 'voice-roadmap') return startRoadmapVoice();
    if (name === 'voice-calendar') return startCalendarVoice();
    if (name === 'sync-workspace' && ['ideas', 'phases', 'events'].includes(value)) return store.sync(value);
    if (name === 'retry-calendar-push' && signedIn()) return (async () => {
      try { await retryCalendarPush(); await store.sync('events'); if (dialog.open && dialog.contains(button)) showReminders(); }
      catch { toast('Chưa thiết lập được nhắc lịch. Hãy thử lại.'); }
    })();
    if (name === 'toggle-search' || name === 'close-search') {
      const opening = name === 'toggle-search' && !(searchOpen || search);
      searchOpen = opening;
      if (!opening) search = '';
      render();
      if (opening) document.getElementById('idea-search')?.focus();
      else document.querySelector('.workspace-search-toggle')?.focus();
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
    const previousTab = planTab;
    search = '';
    planTab = 'later';
    if (!update('ideas', list => [{ id, ...idea }, ...list])) {
      search = previousSearch;
      planTab = previousTab;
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
    if (capture.owner === key()) toast(`Đã lưu ${additions.length} việc.`);
  }

  return { renderCalendar, renderToday, renderPlan, addFromNote, fromNote, viewPlan, handle, submit, snapshot, tick, reset, saveVoiceIdea, saveRoadmap, saveVoiceCalendar, movePhase, refreshPlan,
    // The microphone follows the open tab: a plan of several items in Đang làm, one idea in Ý tưởng.
    voiceKind: () => planTab === 'later' ? 'idea' : planTab === 'active' ? 'roadmap' : null,
    tab: () => planTab,
    showTab(tab) { if (Object.hasOwn(planTabs, tab)) planTab = tab; },
    sync: store.sync,
    recordReminderConfirmations: store.recordReminderConfirmations,
    captureVoiceIdea: () => ({ owner: key(), id: crypto.randomUUID() }),
    captureVoiceCalendar: () => ({ owner: key(), id: crypto.randomUUID(), timezone: zone() }),
    setSearch(value) {
      search = value;
      refreshPlan();
    },
    onStorage(event) {
      if (event.key !== key()) return;
      if (document.activeElement?.matches('[data-workspace-search]')) refreshPlan();
      else if (!document.querySelector('[data-dragging]')) render();
    } };
}
