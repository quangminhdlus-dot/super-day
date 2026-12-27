import { DEFAULT_ZONE, localDate, shiftDate, dateLabel, weekDates, monthDates, stats, carrySlot, difficultyOf, outstanding, repeatedUndone, blankData, demoData, normalizeData, applyMutation } from './lib/domain.js';
import { createHabitsView } from './lib/habits-view.js';
import { createHabitDetail } from './lib/habit-detail.js';
import { createCoachView } from './lib/coach-view.js';
import { configured, config, getClient, loadAccount, mutate, edge, loadWorkspaceList, writeWorkspaceList, confirmCalendarReminders } from './lib/api.js';
import { FONT_OPTIONS, readAppearance, storeAppearance, applyAppearance, saveAccountAppearance } from './lib/appearance.js';
import { signInPassword, changePassword, needsPasswordReauth, passwordErrorMessage } from './lib/auth.js';
import { preparePush, detachPush, inspectPush, registerPush, observePush, pushStateLabel, describePushError } from './lib/push.js';
import { installViewportGuard } from './lib/viewport.js';
import { createReflectionRecorder, mergeReflection } from './lib/reflection-voice.js';
import { barkKey, barkLinked, linkBark, musicResumeAvailable } from './lib/music-resume.js';
import { createIdeaRecorder } from './lib/idea-voice.js';
import { createRoadmapRecorder } from './lib/roadmap-voice.js';
import { createVoiceWarmup } from './lib/voice-warmup.js';
import { createCalendarRecorder } from './lib/calendar-voice.js';
import { installRoadmapDrag } from './lib/roadmap-drag.js';
import { installSwipeActions } from './lib/swipe-actions.js';
import { createDailyOpening } from './lib/daily-opening.js';
import { createWorkspace } from './lib/workspace.js';
import { createNotesView } from './lib/notes.js';
import { createFormDrafts } from './lib/form-drafts.js';
import { createCalendarReminders } from './lib/calendar-reminders.js';
import { createMotion, dayPart, hourIn } from './lib/motion.js';
import { createSound } from './lib/sound.js';

installViewportGuard(document);

const paths = {
  grip: '<path d="M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01" stroke-width="3"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z"/>',
  send: '<path d="M21 3 10 14M21 3l-7 18-4-7-7-4 18-7z"/>',
  pencil: '<path d="m15 5 4 4M4 20l1-5L16 4a2.8 2.8 0 0 1 4 4L9 19z"/>',
  trash: '<path d="M4 7h16m-10 4v6m4-6v6M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 4 9 5 9-5"/>',
  bulb: '<path d="M8 16c0-2-4-3.3-4-8a8 8 0 0 1 16 0c0 4.7-4 6-4 8m-7 4h6m-5 3h4m-5-7h6"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',
  quote: '<path d="M10 7H5v6h5V7Zm0 6c0 3-2 4-4 4M20 7h-5v6h5V7Zm0 6c0 3-2 4-4 4"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8Z"/>',
  note: '<path d="M5 3h14v12l-6 6H5V3Zm14 12h-6v6M9 8h6M9 12h4"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="2.5"/><path d="M16 8V5.5A2.5 2.5 0 0 0 13.5 3h-7A2.5 2.5 0 0 0 4 5.5v8A2.5 2.5 0 0 0 6.5 16H8"/>',
  person: '<circle cx="12" cy="8" r="3.5"/><path d="M4.5 21v-2a7.5 7.5 0 0 1 15 0v2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 11h18m-13 5h2m4 0h2"/>',
  settings: '<path d="m9 3-1 3-3 1 1 4-2 2 2 3 3-1 2 3h3l1-3 3-1-1-4 2-2-2-3-3 1-2-3z"/><circle cx="11.5" cy="10.5" r="3"/>',
  check: '<path d="m5 12 4 4L19 6"/>', undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>', arrow: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
  leaf: '<path d="M20 3C9 2 3 7 4 14c1 7 13 7 16-11Z"/><path d="M4 21 16 9"/>',
  book: '<path d="M12 5C8 2 4 3 2 4v16c4-2 7-1 10 1m0-16c4-3 8-2 10-1v16c-4-2-7-1-10 1V5Z"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>', chevron: '<path d="m9 5 7 7-7 7"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>', logout: '<path d="M9 3H4v18h5m5-14 5 5-5 5M9 12h10"/>',
  cloud: '<path d="M7 18a5 5 0 1 1 1-10 6 6 0 0 1 11 3 4 4 0 0 1-1 8H7Z"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  type: '<path d="M4 5h16M12 5v16M8 21h8M3 12h5m-2.5 0v9"/>', target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  mic: '<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8"/>',
  moon: '<path d="M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11Z"/>', sprout: '<path d="M12 21v-9"/><path d="M12 12c0-4.5 3-7.5 8-7.5 0 5-3 7.5-8 7.5Z"/><path d="M12 14.5C12 11 9.5 9 5 9c0 3.8 2.6 5.5 7 5.5Z"/>', heart: '<path d="M20 5c-4-4-8 1-8 1S8 1 4 5s0 9 8 15c8-6 12-11 8-15Z"/>'
};
const brand = `superday<span class="brand-seed" aria-hidden="true"></span>`;
const icon = (name, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.sun}</svg>`;
const e = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
function persist(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { toast('Bộ nhớ thiết bị đã đầy. Hãy xuất dữ liệu và giữ ứng dụng mở.'); return false; } }
const app = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
const initialUrl = new URL(location.href);
// Đường dẫn cũ ?view=ideas (trước 26/12/2026) mở đúng ngăn Ý tưởng trong Kế hoạch.
const requestedView = initialUrl.searchParams.get('view');
const initialView = requestedView === 'ideas' ? 'phases' : requestedView;
const viewLabels = { today: 'Hôm nay', habits: 'Nhịp sống', habit: 'Thói quen', coach: 'Trợ lý', journey: 'Hành trình', phases: 'Kế hoạch', notes: 'Ghi chú', settings: 'Cài đặt' };
let settingsBack = { view: 'today', panel: 'overview' };
const initialHabitId = initialUrl.searchParams.get('id') || null;
const state = { habitId: initialHabitId, habitBack: 'today', appearance: readAppearance(localStorage), data: normalizeData(read('super-day:demo:v1', null) || demoData()), demo: true, user: null, view: Object.hasOwn(viewLabels, initialView) ? initialView : 'today', journeyMode: initialUrl.searchParams.get('panel') === 'calendar' ? 'calendar' : 'overview', selectedDate: null, anchor: localDate(), range: 'week', outbox: [], syncing: false, syncError: '', loading: false, push: null, pushStatus: '', pushInfo: null, pushError: '', pushBusy: false, pushSending: false, booting: configured, authError: '' };
let syncPromise, loadPromise, toastTimer, stopPushObservation;
let pushInspection = 0;
let mutationRevision = 0;
let voiceInsertions = {};
let appearanceSync;
let reminderTimeEdit = null, renderAfterTimeEdit = false;
let reminderTimePointerOwner = null;
const storageKey = () => `super-day:account:${state.user?.id}`;
const today = () => localDate(new Date(), state.data.profile.timezone || DEFAULT_ZONE);
const voiceBaseUrl = config.voiceApiUrl || 'https://super-day-voice.quangminh-dlus.workers.dev';
const wakeVoice = createVoiceWarmup(voiceBaseUrl);
const workspace = createWorkspace({
  owner: () => state.user?.id ? 'account:' + state.user.id : 'demo',
  accountData: () => state.data,
  render, icon, e, showDialog: openDialog, dialog, toast, goTo: view => navigate(view),
  cloud: { load: loadWorkspaceList, write: writeWorkspaceList },
  cloudChanged: kind => {
    if (kind === 'events') calendarReminders.paint();
    const calendarVisible = state.view === 'today' || (state.view === 'journey' && state.journeyMode === 'calendar');
    if ((kind === 'events' ? !calendarVisible : state.view !== 'phases') || app.querySelector('[data-dragging]')) return;
    if (document.activeElement?.matches('[data-workspace-search]')) workspace.refreshPlan();
    else render();
  },
  startIdeaVoice: () => openWorkspaceRecorder(ideaRecorder),
  startRoadmapVoice: () => openWorkspaceRecorder(roadmapRecorder),
  startCalendarVoice: () => openWorkspaceRecorder(calendarRecorder),
  retryCalendarPush: () => edge('calendar', { retry: true }),
  tabChanged: () => updateLocation(),
  notes: { has: id => notes.has(id), put: (id, body) => notes.put(id, body), remove: id => notes.remove(id) },
});
workspace.showTab(requestedView === 'ideas' ? 'later' : initialUrl.searchParams.get('tab'));
if (requestedView === 'ideas') updateLocation();
const notes = createNotesView({
  owner: () => state.user?.id ? 'account:' + state.user.id : 'demo',
  ready: () => !state.booting && !state.loading && !state.authError,
  fresh: () => !state.booting && !state.loading && !state.authError && !state.entering,
  pending: id => state.outbox.some(op => op.kind === 'note' && op.payload.id === id),
  data: () => state.data, today: () => today(), queue: (kind, payload, repaint) => queue(kind, payload, repaint), persist: () => saveLocal(),
  icon, e, openDialog, dialog, toast, rerender: () => render(),
  plan: {
    fromNote: workspace.fromNote, addFromNote: workspace.addFromNote,
    view: ({ collection, item }) => workspace.viewPlan(collection, item.id),
    show: tab => { workspace.showTab(tab); navigate('phases'); },
  },
  startVoice: () => openWorkspaceRecorder(noteRecorder),
});
const formDrafts = createFormDrafts({ dialog, owner: () => state.user?.id ? 'account:' + state.user.id : 'demo', full: () => toast('Bộ nhớ thiết bị đã đầy. Hãy giữ ứng dụng mở và bấm Lưu.') });
installRoadmapDrag(document, workspace.movePhase);
installSwipeActions(document);
const sound = createSound(window);
const motion = createMotion(window, { sound });
// Âm thanh khi thao tác (17/12/2026): đổi thẻ, vuốt thẻ, mời xem lại mốc, từng nấc khi kéo thanh điểm.
document.addEventListener('click', event => {
  const at = selector => event.target?.closest?.(selector);
  if (at('.swipe-action')) sound.play('swipe');
  else if (at('[data-habit-action="milestone"]')) sound.play('milestone');
  else if (at('[data-habit-action="tab"], .segmented button')) sound.play('tab');
}, { capture: true });
document.addEventListener('score-tick', event => sound.play('tick', event.detail));
let motionDir = 0; // Hướng của lần vẽ lại kế tiếp: 1 là tiến (màn bên phải, khoảng sau), -1 là lùi.
const habits = createHabitsView({ data: () => state.data, today: () => today(), queue: (kind, payload) => queue(kind, payload), icon, e, openDialog, dialog, toast, rerender: () => render(), openHabit: id => openHabit(id) });
const coach = createCoachView({ data: () => state.data, today: () => today(), queue: (kind, payload) => queue(kind, payload), icon, e, openDialog, dialog, toast, rerender: () => render(), authorize: () => authorizeVoice(), baseUrl: voiceBaseUrl, isDemo: () => state.demo, pushReady: () => !!state.pushInfo?.ready });
const habitDetail = createHabitDetail({ data: () => state.data, today: () => today(), icon, e, reportFor: id => coach.reportFor(id) });
function openHabit(id) {
  if (!state.data.habits.some(h => h.id === id)) return;
  state.habitBack = ['today', 'habits', 'journey', 'coach'].includes(state.view) ? state.view : 'today';
  state.habitId = id;
  navigate('habit');
}
const opening = createDailyOpening({
  background: app,
  getContext(manual = false) {
    if (state.booting || state.loading || state.authError ||
      state.view !== 'today' || state.selectedDate || dialog.open ||
      (!manual && new URL(location.href).searchParams.has('focus'))) return null;
    return { account: state.user?.id ? 'account:' + state.user.id : 'demo', date: localDate() };
  },
  enterToday() {
    render();
    scrollToTop();
    enterPage();
    const heading = app.querySelector('.greeting-name');
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({ preventScroll: true });
  },
  onClose: () => calendarReminders.paint(),
});
const reminderHost = '<div class="calendar-reminders" data-calendar-reminders aria-live="polite"></div>';
const calendarReminders = createCalendarReminders({
  getContext() {
    if (state.booting || state.loading || state.authError) return null;
    return {
      account: state.user?.id || 'demo', demo: state.demo, today: state.view === 'today',
      covered: opening.active || dialog.open, zone: state.data.profile.timezone || DEFAULT_ZONE,
      events: workspace.snapshot().events,
    };
  },
  sync: () => workspace.sync('events'),
  async confirm(items, day) {
    const account = state.user?.id;
    const saved = account && await confirmCalendarReminders(items, day);
    if (state.user?.id !== account) return;
    workspace.recordReminderConfirmations(saved ? items.filter(item => saved.has(item.id)) : items, day);
    if (saved && saved.size !== items.length) await workspace.sync('events');
  },
  host: () => app.querySelector('[data-calendar-reminders]'),
  icon, e, toast,
});

const celebratedDays = new Set();
let activeCelebration;

function celebrateClosedDayOnce(date) {
  const key = 'super-day:celebrated:v1:' + (state.user?.id || 'demo') + ':' + date;
  if (celebratedDays.has(key)) return;
  try { if (localStorage.getItem(key) === '1') return; } catch { /* Continue in memory. */ }
  celebratedDays.add(key);
  try { localStorage.setItem(key, '1'); } catch { /* Continue in memory. */ }
  celebrate('day', window.innerWidth * .5, window.innerHeight * .49);
  sound.play('closeDay');
}

function celebrate(kind, x, y) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  activeCelebration?.remove();
  const layer = document.createElement('div');
  layer.className = 'celebration-layer';
  layer.dataset.celebration = kind;
  layer.setAttribute('aria-hidden', 'true');
  layer.style.setProperty('--x', x + 'px');
  layer.style.setProperty('--y', y + 'px');
  const full = kind === 'day';
  const duration = full ? 1040 : 730;
  layer.style.setProperty('--duration', duration + 'ms');
  const halo = document.createElement('i');
  halo.className = 'celebration-halo';
  layer.append(halo);
  for (let i = 0; i < (full ? 28 : 12); i++) {
    const particle = document.createElement('i');
    const glint = i % 3 === 0;
    const angle = i * 2.399963;
    const distance = (full ? Math.min(290, window.innerWidth * .57) : 117) * (.34 + (i % 7) / 10);
    particle.className = 'celebration-particle' + (glint ? ' glint' : '');
    particle.style.setProperty('--dx', Math.cos(angle) * distance + 'px');
    particle.style.setProperty('--dy', Math.sin(angle) * distance + (full ? -20 : -10) + 'px');
    particle.style.setProperty('--turn', (i % 2 ? -1 : 1) * (70 + i * 7) + 'deg');
    particle.style.setProperty('--size', (glint ? 3 + i % 3 : 5 + i % 4) + 'px');
    particle.style.setProperty('--color', glint || i % 4 === 0 ? '#d5a45d' : '#91a77c');
    particle.style.setProperty('--delay', 24 * (i % 5) + 'ms');
    layer.append(particle);
  }
  document.body.append(layer);
  activeCelebration = layer;
  setTimeout(() => {
    layer.remove();
    if (activeCelebration === layer) activeCelebration = null;
  }, duration + 130);
}

function toast(message, actions = []) {
  const t = document.querySelector('#toast');
  t.textContent = message;
  t.classList.toggle('has-actions', actions.length > 0);
  if (actions.length) {
    const row = document.createElement('span');
    row.className = 'toast-actions';
    for (const { label, run } of actions) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'toast-action';
      button.textContent = label;
      button.addEventListener('click', () => { t.classList.remove('visible'); clearTimeout(toastTimer); run(); }, { once: true });
      row.append(button);
    }
    t.append(row);
  }
  t.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('visible'), actions.length ? 6000 : 5000);
}
function saveLocal() { if (state.demo) return persist('super-day:demo:v1', state.data); return persist(storageKey(), { data: state.data, outbox: state.outbox, voiceInsertions }); }
function updateLocation() {
  const url = new URL(location.href);
  url.searchParams.set('view', state.view);
  if (state.view === 'habit' && state.habitId) url.searchParams.set('id', state.habitId); else url.searchParams.delete('id');
  if (state.view === 'journey' && state.journeyMode === 'calendar') url.searchParams.set('panel', 'calendar');
  else url.searchParams.delete('panel');
  if (state.view === 'phases' && workspace.tab() !== 'active') url.searchParams.set('tab', workspace.tab()); else url.searchParams.delete('tab');
  if (state.view !== 'today') url.searchParams.delete('focus');
  if (state.view !== 'coach') url.searchParams.delete('auto');
  history.replaceState(null, '', url);
}
function scrollToTop() {
  mainScroller().scrollTo({ top: 0, behavior: 'instant' });
}
function mainScroller() {
  return window.matchMedia('(max-width: 1023px)').matches && app.querySelector('main') || window;
}
function navigate(view, panel = 'overview') {
  if (!Object.hasOwn(viewLabels, view)) return;
  if (view === 'settings' && state.view !== 'settings') settingsBack = { view: state.view, panel: state.journeyMode };
  const from = state.view;
  state.view = view;
  state.journeyMode = panel;
  state.selectedDate = null;
  updateLocation();
  motionDir = motion.direction(from, view);
  if (from !== view) sound.play('nav');
  motion.transition(() => { render(); scrollToTop(); }, from, view);
  syncWorkspaceView();
}
function syncWorkspaceView() {
  if (state.view === 'phases' || state.view === 'notes') { workspace.sync('ideas'); workspace.sync('phases'); }
  if (state.view === 'today' || (state.view === 'journey' && state.journeyMode === 'calendar')) workspace.sync('events');
}
function queue(kind, payload, repaint = true) {
  mutationRevision++;
  const op = { id: crypto.randomUUID(), kind, payload };
  applyMutation(state.data, op);
  if (!state.demo) state.outbox.push(op);
  saveLocal(); if (repaint) render(); else renderStatus(); if (!state.demo) flush();
}
async function flush() {
  if (syncPromise) return syncPromise;
  if (state.demo || !state.user || state.syncError || !state.outbox.length) return;
  const uid = state.user.id;
  syncPromise = (async () => {
    state.syncing = true; renderStatus();
    try {
      while (state.outbox.length && state.user?.id === uid) {
        const op = state.outbox[0];
        try { await mutate(op); } catch (err) { if (state.user?.id === uid && splitNote(op, err)) continue; throw err; }
        if (state.user?.id !== uid || state.demo) return;
        state.outbox.shift(); saveLocal(); renderStatus();
      }
    } catch (err) { state.syncError = err.message || 'Chưa đồng bộ được. Bản nháp vẫn ở trên thiết bị này.'; render(); }
    finally { state.syncing = false; syncPromise = null; renderStatus(); }
  })(); return syncPromise;
}
// Notes save themselves, so two devices can meet without anyone pressing a button: keep both versions instead of asking.
function splitNote(op, err) {
  const from = op.payload.id, note = state.data.notes.find(item => item.id === from);
  if (op.kind !== 'note' || !op.payload.patch.body || !op.payload.expected || !note || !String(err.message).includes('CONFLICT')) return false;
  const id = crypto.randomUUID(), { date, label, starred } = note;
  state.outbox = state.outbox.map(item => item.kind === 'note' && item.payload.id === from ? { ...item, payload: { ...item.payload, id } } : item);
  state.outbox[0] = { id: crypto.randomUUID(), kind: 'note', payload: { id, patch: { date, label, starred, created_at: new Date().toISOString(), ...op.payload.patch } } };
  state.data.notes.push({ ...note, id });
  mutationRevision++;
  notes.moved(from, id); saveLocal(); repaint();
  setTimeout(refresh, 0); // Brings back the other device's version.
  return true;
}
async function refresh() {
  if (state.demo || !state.user || loadPromise || state.syncError || editingReminderTime()) return;
  const uid = state.user.id;
  loadPromise = (async () => {
    await flush(); if (state.outbox.length) return;
    const revision = mutationRevision;
    try { const data = await loadAccount(); if (state.user?.id !== uid || state.outbox.length || revision !== mutationRevision || textDrafts.size || editingReminderTime()) return; state.data = data; saveLocal(); repaint(); }
    catch (err) { state.syncError = err.message; render(); }
  })();
  try { await loadPromise; } finally { loadPromise = null; }
}
// Replacing the note box while someone types would break Telex and the iPhone keyboard; only what surrounds it is refreshed.
function repaint() { if (state.view === 'notes' && notes.isTyping()) { notes.refreshList(); renderStatus(); } else render(); }
function statusText() { return state.demo ? 'Bản trải nghiệm' : editingReminderTime() ? 'Đang chọn giờ…' : state.syncError ? 'Có thay đổi chưa đồng bộ' : state.outbox.length ? `Đang lưu ${state.outbox.length} thay đổi…` : 'Đã đồng bộ'; }
function renderStatus() { document.querySelectorAll('[data-sync-status]').forEach(el => { el.textContent = statusText(); }); }
function shell(content) {
  const demoBanner = state.demo ? `<div class="demo-banner"><span>${icon('leaf')} Bạn đang trải nghiệm. Dữ liệu chỉ lưu trên thiết bị này.</span><button data-action="login">${state.booting ? 'Đang kiểm tra phiên…' : 'Đăng nhập'} ${icon('arrow')}</button></div>` : '';
  // Một chỗ duy nhất cho nút thu âm ở mọi màn: góc phải dưới, ngay trên thanh điều hướng.
  const voice = state.view === 'notes' ? ['data-note-action="voice"', 'Ghi chú bằng giọng nói']
    : state.view === 'phases' && { idea: ['data-workspace-action="voice-idea"', 'Nhập ý tưởng bằng giọng nói'], roadmap: ['data-workspace-action="voice-roadmap"', 'Ghi âm lộ trình'] }[workspace.voiceKind()];
  const calendar = state.view === 'journey' && state.journeyMode === 'calendar' && !state.loading && !state.booting;
  return `<div class="app-dock"><aside class="sidebar"><a class="brand" href="./" aria-label="Super Day, trang chủ">${brand}</a>
    <nav aria-label="Điều hướng chính">${[['today','sun'],['journey','target'],['phases','layers'],['notes','note']].map(([id, ic]) => { const on = (['habits', 'habit', 'coach'].includes(state.view) ? 'today' : state.view) === id; return `<button data-nav="${id}" class="nav-item ${on ? 'active' : ''}" ${state.view === id ? 'aria-current="page"' : ''}>${icon(ic)}<span>${viewLabels[id]}</span>${on ? '<span class="nav-dot"></span>' : ''}</button>`; }).join('')}</nav>
    <div class="sidebar-bottom"><button class="account" data-action="${state.demo ? 'login' : 'account'}"><span class="avatar">${state.demo ? icon('sun') : e((state.data.profile.display_name || state.user.email)[0].toUpperCase())}</span><span><strong>${state.demo ? 'Không gian của bạn' : e(state.data.profile.display_name || 'Tài khoản của bạn')}</strong><small>${state.demo ? 'Đăng nhập để bắt đầu' : e(state.user.email)}</small></span>${icon('chevron')}</button></div></aside>
    ${voice ? `<button type="button" class="primary-button voice-launch" ${voice[0]} aria-label="${voice[1]}" title="${voice[1]}">${icon('mic')}</button>` : ''}
    ${calendar ? `<div class="calendar-launch" role="group" aria-label="Tạo lịch trình"><button type="button" class="primary-button" data-workspace-action="edit-event" aria-label="Thêm lịch trình" title="Thêm lịch trình">${icon('plus')}</button><button type="button" class="primary-button" data-workspace-action="voice-calendar" aria-label="Ghi âm lịch trình" title="Ghi âm lịch trình">${icon('mic')}</button></div>` : ''}</div>
    <div class="page page-${state.view}"><header class="topbar"><a class="mobile-brand" href="./" aria-label="Super Day">${brand}</a><span class="breadcrumb"><strong>${viewLabels[state.view]}</strong></span><div class="topbar-right"><span class="save-state"><span class="status-dot ${state.syncError ? 'warning' : ''}"></span><span data-sync-status>${statusText()}</span></span><button class="icon-button workspace-bell" data-workspace-action="reminder-inbox" aria-label="Nhắc lịch">${icon('bell')}</button>
${state.view === 'settings' ? `<button class="topbar-avatar" data-action="settings-back" aria-label="Đóng cài đặt" title="${e(state.data.profile.display_name || state.user?.email || 'Tài khoản')}">${icon('close')}</button>` :
  `<button class="topbar-avatar" data-nav="settings" aria-label="Mở cài đặt" title="${e(state.data.profile.display_name || state.user?.email || 'Tài khoản')}">${icon('settings')}</button>`}</div></header>
    <main id="main">${state.authError ? `<div class="notice error">${e(state.authError)}</div>` : ''}${state.syncError ? `<div class="notice error" role="alert"><strong>Thay đổi đang được giữ trên thiết bị.</strong><p>${e(state.syncError)}</p><div class="button-row"><button class="text-button" data-action="retry">Thử đồng bộ lại</button><button class="text-button" data-action="resolve">Xử lý bản nháp</button><button class="text-button" data-action="export">Xuất dữ liệu</button></div></div>` : ''}${state.loading ? '<p class="loading">Đang mở không gian của bạn…</p>' : (state.view === 'today' ? '' : reminderHost) + content}${demoBanner}</main>
    </div>`;
}
function dailyEditor(date, historical = false) {
  // Ba việc quan trọng ngang nhau (anh chốt 13/12/2026 14:00, thay kiểu "1 + 2"). Ngày trọn vẹn khi khép ngày và xong cả ba việc đã có.
  const tasks = state.data.tasks.filter(t => t.date === date), st = stats(tasks), day = state.data.days.find(d => d.date === date) || { reflection: '', closed_at: null };
  const completeDay = !!day.closed_at && st.total > 0 && st.done === st.total;
  const children = new Map(state.data.tasks.filter(t => t.previous_task_id).map(t => [t.previous_task_id, t]));
  const row = slot => {
    const t = tasks.find(x => x.slot === slot), moved = t && children.get(t.id), name = 'việc ' + slot;
    const time = t?.remind_time?.slice(0, 5) || '';
    // Câu "nếu… thì…" cũ của ô 1 vẫn hiện để không mất dữ liệu; ô mới không còn hỏi câu này.
    const extra = slot === 1 && t?.if_then ? `<div class="if-then"><label class="sr-only" for="if-then-${date}">Nếu… thì… cho việc 1</label><textarea id="if-then-${date}" data-if-then="1" data-edit-date="${date}" rows="1" maxlength="1000" autocomplete="off" placeholder="Nếu… thì…">${e(t.if_then)}</textarea></div>` : '';
    // Giờ nhắc chỉ có ở ô 2 và 3 (ràng buộc trong cơ sở dữ liệu từ đợt 2).
    const reminder = slot === 1 ? '' : `<div class="task-reminder ${time ? 'has-time' : ''}"><span class="task-time-chip" aria-hidden="true">${icon('bell')}${time ? `<span>${e(time)}</span>` : ''}</span><input type="time" id="task-time-${date}-${slot}" data-task-time="${slot}" data-edit-date="${date}" value="${e(time)}" step="60" aria-label="Giờ nhắc ${name}" title="Giờ nhắc" ${!t ? 'disabled' : ''}>${time ? `<button type="button" class="task-time-clear" data-clear-task-time="${slot}" data-edit-date="${date}" aria-label="Bỏ giờ nhắc ${name}" title="Bỏ giờ nhắc">${icon('close')}</button>` : ''}</div>`;
    return `<div class="task task-equal ${t?.completed ? 'is-complete' : ''} ${!t ? 'is-empty' : ''}" data-slot="${slot}"><div class="task-main"><button class="task-check" data-complete="${slot}" data-edit-date="${date}" aria-label="${t?.completed ? 'Bỏ đánh dấu' : 'Hoàn thành'} ${name}" aria-pressed="${!!t?.completed}" ${!t ? 'disabled' : ''}>${t?.completed ? icon('check') : ''}</button><div class="task-content"><label for="task-${date}-${slot}" class="sr-only">Việc quan trọng ${slot}</label><textarea id="task-${date}-${slot}" data-task="${slot}" data-edit-date="${date}" rows="1" maxlength="500" autocomplete="off" placeholder="Việc quan trọng ${slot}">${e(t?.title)}</textarea>${extra}${!t?.completed && (moved || t?.carry_canceled || t?.carry_count) ? `<div class="task-meta">${moved ? `<button class="inline-link" data-open-day="${moved.date}">Đã chuyển đến ${e(dateLabel(moved.date, { month: 'numeric' }))} ${icon('arrow')}</button>` : `<span class="carry-label">${t.carry_canceled ? 'Đã xóa việc chuyển tiếp' : 'Đã chuyển ' + t.carry_count + ' lần'}</span>`}</div>` : ''}</div>${reminder}</div>${t && t.carry_count >= 2 && !t.completed ? `<details class="attention-note" ${document.getElementById('reason-' + t.id)?.closest('details')?.open ? 'open' : ''}><summary>Đã chuyển ngày nhiều lần</summary><div><p>Điều gì đang khiến bạn chưa thực hiện được?</p><label class="sr-only" for="reason-${t.id}">Điều khiến bạn chưa thực hiện</label><textarea id="reason-${t.id}" data-reason="${slot}" data-edit-date="${date}" rows="2" maxlength="5000" placeholder="Điều gì đang khiến bạn chưa bắt đầu?">${e(t.reason)}</textarea></div></details>` : ''}${t && !t.completed && !moved && !t.carry_canceled && date < today() ? `<button class="carry-button" data-carry="${t.id}">Chuyển sang hôm nay ${icon('arrow')}</button>` : ''}</div>`;
  };

  return `<div class="day-editor ${completeDay ? 'is-complete-day' : ''} ${!historical && !day.closed_at && st.total > 0 && st.done === st.total ? 'all-done' : ''}"><section class="priorities" aria-label="Ba việc quan trọng">
    <div class="tasks"><p class="task-group-label three-label" id="three-label-${date}"><span>Ba việc quan trọng</span><span class="three-count" data-pop="three">${st.done}/3 xong</span></p>${row(1)}${row(2)}${row(3)}</div>
    <div class="daily-progress"><div class="progress-summary"><strong data-pop="progress">${st.done}/3<span> việc</span></strong></div>
    <div class="progress-track" role="progressbar" aria-label="Tiến độ ba việc" aria-valuenow="${st.done}" aria-valuemin="0" aria-valuemax="3"><span style="width:${st.done / 3 * 100}%"></span></div></div>
    ${historical ? '' : habits.todayBlock(date)}</section>
    <section class="reflection panel" id="reflection"><div class="section-top"><div class="section-title-icon">${icon('book')}<h2>Một chút ghi lại hôm nay...</h2></div></div><label class="sr-only" for="reflection-${date}">Ghi chép ngày ${date}</label><div class="reflection-input-wrap"><textarea id="reflection-${date}" data-reflection="${date}" maxlength="100000" placeholder="Hôm nay bạn cảm thấy thế nào?">${e(day.reflection)}</textarea><button type="button" class="reflection-mic-button" data-reflection-record="${date}" aria-label="Ghi âm một chút nhìn lại" title="Ghi âm">${icon("mic")}</button></div>${historical ? `<div class="reflection-bottom"><span>${(day.reflection || '').length.toLocaleString('vi-VN')} ký tự</span></div>` : ''}</section>
    ${completeDay ? `<section class="completed-message" aria-label="Đã khép lại ngày" aria-live="polite"><span class="completed-mark">${icon('check')}</span><div><h2>Một ngày trọn vẹn.</h2><p>Bạn đã giữ lời với chính mình.</p></div></section>` : ''}
    <div class="end-day"><button class="secondary-button" data-close-day="${date}">${icon(day.closed_at ? 'sun' : 'check')} ${day.closed_at ? 'Mở lại ngày' : 'Khép lại ngày'}</button></div></div>`;
}

function todayPage() {
  const date = today();
  return `<div class="page-heading today-heading"><div class="today-intro">
    <div class="date-line"><time datetime="${date}">${e(dateLabel(date, { weekday: 'long', year: 'numeric' }))}</time></div>
    <h1 class="greeting-name">Hôm nay,<br><span>bạn tập trung vào điều gì?</span></h1>
    ${state.user ? `<button type="button" class="today-story-button" data-action="daily-story">${icon('book')} Câu chuyện hôm nay</button>` : ''}
    </div></div>${reminderHost}<div class="today-layout">${dailyEditor(date)}${workspace.renderToday(date)}</div>`;
}
function journeyPage() {
  const heading = '<div class="page-heading simple journey-heading"><div><h1>Hành trình</h1></div></div>';
  const modes = renderJourneyMode();
  if (state.journeyMode === 'calendar') return heading + modes + workspace.renderCalendar();
  const dates = state.range === 'week' ? weekDates(state.anchor) : monthDates(state.anchor);
  // Ba việc ngang nhau (13/12/2026): tỉ lệ chính là số việc xong trên số việc đã đặt trong khoảng.
  const tasks = state.data.tasks.filter(t => dates.includes(t.date)), st = stats(tasks);
  const plannedDays = new Set(tasks.map(task => task.date)).size, fullDays = dates.filter(d => { const s = stats(tasks.filter(t => t.date === d)); return s.total && s.done === s.total; }).length;
  // Còn dang dở (anh chốt 14/12/2026 6:43): chỉ những việc ghi đi ghi lại từ hai ngày mà chưa lần nào xong; việc của riêng hôm nay không tính.
  const repeated = repeatedUndone(state.data.tasks, today(), dates[0], dates[dates.length - 1]);
  const selected = state.selectedDate;
  const monthStart = dates[0], pad = state.range === 'month' ? (new Date(monthStart + 'T12:00Z').getUTCDay() + 6) % 7 : 0;
  const periodLabel = state.range === 'week' ? `${dateLabel(dates[0], { month: 'numeric' })} – ${dateLabel(dates[6], { month: 'numeric', year: 'numeric' })}` : dateLabel(monthStart, { day: undefined, month: 'long', year: 'numeric' });
  return `${heading}${modes}<div class="journey-toolbar"><button class="icon-button flip" data-period="-1" aria-label="Khoảng trước">${icon('chevron')}</button><div class="segmented" role="group" aria-label="Khoảng báo cáo"><button data-range="week" class="${state.range === 'week' ? 'active' : ''}" aria-pressed="${state.range === 'week'}">Theo tuần</button><button data-range="month" class="${state.range === 'month' ? 'active' : ''}" aria-pressed="${state.range === 'month'}">Theo tháng</button></div><button class="icon-button" data-period="1" aria-label="Khoảng sau">${icon('chevron')}</button></div>

    <section class="panel journey-overview" aria-label="Tổng quan tiến độ">
      <div class="journey-ring" style="--rate:${st.rate}%" role="img" aria-label="Tỷ lệ hoàn thành: ${st.rate}%, ${st.done} trên ${st.total} việc">
        <div><strong>${st.rate}%</strong><small>${st.done}/${st.total} việc</small></div>
      </div>
      <div class="journey-overview-copy"><h2>Ba việc ${state.range === 'week' ? 'trong tuần' : 'trong tháng'}</h2>
        <p class="journey-period">${e(periodLabel)}</p>
        <dl><div><dt>Tổng số</dt><dd>${st.total}</dd></div><div><dt>Đã xong</dt><dd>${st.done}</dd></div><div><dt>Còn lại</dt><dd>${st.remaining}</dd></div></dl>
      </div>
    </section>
    <section class="panel calendar-panel"><div class="journey-rhythm"><h2>Nhịp thực hiện</h2><span>${fullDays}/${plannedDays} ngày xong hết việc</span></div><div class="calendar-grid">${['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(x => `<span class="calendar-weekday">${x}</span>`).join('')}${'<span></span>'.repeat(pad)}${dates.map(date => {
      const ts = state.data.tasks.filter(t => t.date === date), s = stats(ts), hasDay = state.data.days.find(d => d.date === date);
      const progress = !s.total ? '' : s.done === s.total ? 'complete' : 'planned';
      return `<button data-open-day="${date}" aria-label="${e(dateLabel(date))}, ${s.total ? `${s.done}/${s.total} việc` : 'chưa có kế hoạch'}${hasDay?.reflection ? ', có ghi chép' : ''}" class="calendar-day ${selected === date ? 'selected' : ''} ${date === today() ? 'is-today' : ''} ${progress}" ${date > today() ? 'disabled' : ''}><strong>${+date.slice(8)}</strong><span class="calendar-progress" aria-hidden="true">${progress === 'complete' ? icon('check') : s.total ? `${s.done}/${s.total}` : ''}</span>${hasDay?.reflection ? '<i aria-label="Có ghi chép"></i>' : ''}</button>`;
    }).join('')}</div><div class="calendar-legend" aria-label="Trạng thái kế hoạch" role="group"><span class="legend-dot" role="img" aria-label="Có kế hoạch"></span><span class="legend-dot done" role="img" aria-label="Xong hết việc"></span><span class="legend-dot unplanned" role="img" aria-label="Chưa có kế hoạch"></span></div></section>
    ${selected ? `<div class="history-label detail-heading"><h2>${e(dateLabel(selected, { weekday: 'long', year: 'numeric' }))}</h2><button class="icon-button" data-action="close-detail" aria-label="Đóng chi tiết">${icon('close')}</button></div>${dailyEditor(selected, true)}` : ''}
    ${habits.journeyBlock(dates[0], dates[dates.length - 1], state.range)}
    <section class="panel journey-undone"><div class="section-top"><h2>Còn dang dở</h2><span class="count-badge">${repeated.length}</span></div>${repeated.length ? repeated.map(r => `<div class="history-task repeated-task"><div><strong>${e(r.title)}</strong><small>${r.count} lần · ${e(dateLabel(r.first, { month: 'numeric' }))} – ${e(dateLabel(r.last, { month: 'numeric' }))}</small>${r.reason ? `<p>${e(r.reason)}</p>` : ''}</div><button class="icon-button" data-open-day="${r.latest.date}" aria-label="Xem ${e(r.title)}">${icon('arrow')}</button></div>`).join('') : '<div class="empty-state">Không có.</div>'}${outstanding(state.data.tasks).some(task => task.date < today()) ? `<button class="text-button" data-action="leftovers">Việc cũ chưa xong ${icon('arrow')}</button>` : ''}</section>
    <details class="panel journal-list" ${document.querySelector('.journal-list')?.open ? 'open' : ''}><summary class="section-title-icon">${icon('book')}<h2>Những dòng để nhớ</h2>${icon('chevron')}</summary>${state.data.days.filter(d => dates.includes(d.date) && d.reflection).sort((a,b) => b.date.localeCompare(a.date)).map(d => `<button class="journal-item" data-open-day="${d.date}"><span>${e(dateLabel(d.date, { weekday: 'short' }))}</span><p>${e(d.reflection.slice(0, 240))}${d.reflection.length > 240 ? '…' : ''}</p>${icon('arrow')}</button>`).join('') || '<div class="empty-state">Một vài dòng khi bạn muốn. Những ghi chép của bạn sẽ ở đây.</div>'}</details>`;
}

function renderJourneyMode() {
  return `<div class="segmented workspace-segments journey-mode" role="group" aria-label="Chế độ Hành trình">
    ${[['overview','Hành trình'],['calendar','Lịch']].map(([id, label]) =>
      `<button class="${state.journeyMode === id ? 'active' : ''}" data-journey-mode="${id}" aria-pressed="${state.journeyMode === id}">${label}</button>`).join('')}
    </div>`;
}

async function updatePushInfo(userId) {
  const sdk = state.push, inspection = ++pushInspection;
  if (!sdk || state.user?.id !== userId) return;
  const info = await inspectPush(sdk, userId);
  if (inspection !== pushInspection || state.push !== sdk || state.user?.id !== userId) return;
  const changed = JSON.stringify(state.pushInfo) !== JSON.stringify(info);
  state.pushInfo = info;
  if (!state.pushBusy) state.pushStatus = pushStateLabel(info);
  if (info.ready && state.pushError.startsWith('[PUSH_')) state.pushError = '';
  if (changed) render();
}
async function connectPush(userId) {
  const sdk = await preparePush(userId);
  if (state.user?.id !== userId) return;
  stopPushObservation?.(); state.push = sdk;
  stopPushObservation = observePush(sdk, () => { updatePushInfo(userId); });
  await updatePushInfo(userId);
}
function pushDiagnostics() {
  const info = state.pushInfo;
  if (!info && !state.pushError) return '';
  const rows = info ? [
    ['Quyền trình duyệt', info.permission], ['Quyền OneSignal', String(info.sdkPermission)],
    ['Subscription ID', info.id || 'chưa có'], ['Push Token', info.tokenPresent ? 'đã có' : 'chưa có'],
    ['optedIn', String(info.optedIn)], ['Liên kết tài khoản', info.linked ? 'đúng tài khoản' : 'chưa xác nhận'],
    ['Scope OneSignal cần dùng', info.expectedScope], ['Scope thực tế', info.workerScope || 'chưa tìm thấy'],
    ['Worker đang hoạt động', info.workerScript || 'chưa có'], ['Worker hợp lệ', String(info.workerActive)],
    ['Web Push của trình duyệt', info.nativeTokenPresent ? 'đã có' : 'chưa có'],
    ...(info.requestResult !== undefined ? [['Kết quả đăng ký từ SDK', String(info.requestResult)]] : []),
    ...(info.workerError ? [['Lỗi Service Worker', info.workerError]] : []),
  ] : [];
  return `${state.pushError ? `<p class="push-error" role="alert">${e(state.pushError)}</p>` : ''}<details class="push-diagnostics" ${state.pushError ? 'open' : ''}><summary>Chi tiết đăng ký thông báo</summary><dl>${rows.map(([label, value]) => `<div><dt>${e(label)}</dt><dd>${e(value)}</dd></div>`).join('')}</dl></details>`;
}
function settingsPage() {
  const reminders = ['morning', 'noon', 'evening'].map(kind => state.data.reminders.find(reminder => reminder.kind === kind)).filter(Boolean);
  const pushLabel = state.demo ? 'Đăng nhập để nhận nhắc nhở' : state.pushStatus || 'Đang chuẩn bị kết nối…';
  return `<div class="page-heading simple settings-heading"><div><h1>Cài đặt</h1></div></div><div class="settings-layout"><div class="main-column"><section class="panel settings-section account-section"><div class="section-title-icon"><span class="profile-emblem">${icon('person')}</span><h2 class="sr-only">Tài khoản</h2></div><div class="profile-fields"><div class="setting-row profile-email"><span>Email</span><strong>${state.demo ? 'Chưa đăng nhập' : e(state.user.email)}</strong></div><label class="setting-row profile-name" for="display-name"><span>Tên</span><input id="display-name" data-profile="display_name" maxlength="80" value="${e(state.data.profile.display_name)}" placeholder="Bạn muốn được gọi là gì?"></label></div><details class="account-options" ${document.querySelector('.account-options[open]') ? 'open' : ''}><summary>Tuỳ chọn tài khoản</summary><label class="setting-row" for="timezone"><span>Múi giờ</span><select id="timezone" data-profile="timezone">${[...new Set([DEFAULT_ZONE, state.data.profile.timezone, 'Asia/Bangkok', 'Asia/Tokyo', 'Asia/Singapore', 'Europe/London', 'Europe/Paris', 'America/New_York', 'America/Los_Angeles', 'Australia/Sydney', 'UTC'])].map(z => `<option ${z === state.data.profile.timezone ? 'selected' : ''} value="${z}">${z === DEFAULT_ZONE ? 'Việt Nam (GMT+7)' : z.replaceAll('_', ' ')}</option>`).join('')}</select></label></details>${state.demo ? '<button class="primary-button" data-action="login">Đăng nhập bằng email '+icon('arrow')+'</button>' : '<div class="password-settings"><button class="secondary-button" data-action="change-password">Thiết lập hoặc thay đổi mật khẩu</button></div>'}</section>
    <section class="panel settings-section appearance-section"><div class="section-title-icon">${icon('type')}<h2>Cỡ chữ</h2></div><div class="font-options" role="group" aria-label="Cỡ chữ">${FONT_OPTIONS.map(option => `<button id="font-size-${option.value}" class="font-option ${state.appearance.fontSize === option.value ? 'selected' : ''}" data-font-size="${option.value}" aria-pressed="${state.appearance.fontSize === option.value}"><span>${option.label}</span></button>`).join('')}</div><div class="setting-row sound-row"><span id="sound-label">Âm thanh</span><button class="toggle ${sound.enabled ? 'on' : ''}" role="switch" aria-checked="${sound.enabled}" aria-labelledby="sound-label" data-action="toggle-sound"><span></span></button></div>${musicResumeAvailable() ? `<label class="setting-row" for="bark-link"><span>Phát lại nhạc sau khi ghi âm</span><input id="bark-link" data-bark type="text" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${barkLinked() ? 'Đã nối Bark' : 'Dán đường dẫn Bark'}"></label>` : ''}</section>
    <section class="panel settings-section"><div class="section-title-icon">${icon('bell')}<h2>Thông báo hằng ngày</h2></div>${reminders.map(r => `<div class="reminder-row"><span class="reminder-icon">${icon({ morning: 'sun', noon: 'leaf', evening: 'moon' }[r.kind])}</span><div><strong>${{ morning: 'Mục tiêu ngày mới', noon: 'Kiểm tra tiến độ', evening: 'Nhìn lại hôm nay' }[r.kind]}</strong></div><label class="sr-only" for="time-${r.kind}">Giờ ${r.kind === 'morning' ? 'sáng' : r.kind === 'noon' ? 'trưa' : 'tối'}</label><div class="reminder-time-control"><input type="time" id="time-${r.kind}" data-reminder-time="${r.kind}" value="${e(r.time.slice(0, 5))}" step="60" required><button id="time-done-${r.kind}" class="text-button time-done" data-reminder-done="${r.kind}" aria-label="Xong giờ ${r.kind === 'morning' ? 'Mục tiêu ngày mới' : r.kind === 'noon' ? 'Kiểm tra tiến độ' : 'Nhìn lại hôm nay'}" hidden>Xong</button></div><button class="toggle ${r.enabled ? 'on' : ''}" role="switch" aria-checked="${r.enabled}" aria-label="Bật tắt ${r.kind === 'morning' ? 'nhắc sáng' : r.kind === 'noon' ? 'nhắc trưa' : 'nhắc tối'}" data-reminder-toggle="${r.kind}"><span></span></button></div>`).join('')}<div class="notification-state"><span class="status-dot ${state.pushInfo?.ready ? '' : 'warning'}"></span>${e(pushLabel)}</div><div class="button-row"><button class="primary-button" data-action="enable-push" ${state.pushBusy || state.pushSending || (!state.demo && !config.oneSignalAppId) ? 'disabled' : ''}>${icon('bell')} ${state.pushBusy ? 'Đang đăng ký…' : !state.demo && !state.push ? 'Kết nối lại thông báo' : 'Cho phép thông báo'}</button><button class="secondary-button" data-action="test-push" ${state.demo || !state.pushInfo?.ready || state.pushBusy || state.pushSending ? 'disabled' : ''}>${state.pushSending ? 'Đang gửi…' : 'Gửi thông báo thử'}</button></div>${state.demo ? '' : pushDiagnostics()}</section>
    <section class="panel settings-section"><div class="section-title-icon">${icon('download')}<h2>Dữ liệu cá nhân</h2></div><div class="button-row"><button class="secondary-button" data-action="export">${icon('download')} Xuất dữ liệu cá nhân</button>${!state.demo ? '<button class="text-button logout-button" data-action="logout">'+icon('logout')+' Đăng xuất</button>' : '<button class="text-button" data-action="reset-demo">Đặt lại bản trải nghiệm</button>'}</div></section><section class="panel settings-section"><div class="section-title-icon">${icon('leaf')}<h2>Giới thiệu &amp; hỗ trợ</h2></div><a class="text-button" href="https://github.com/quangminhdlus-dot/super-day/issues" target="_blank" rel="noopener">Gửi góp ý ${icon('arrow')}</a></section></div>
    </div>`;
}
function resizeTaskFields() {
  document.querySelectorAll('textarea[data-task], textarea[data-if-then], textarea[data-reason]').forEach(input => {
    input.style.height = 'auto'; input.style.height = `${input.scrollHeight + 2}px`;
  });
}
function receiveAppearance(user) {
  state.appearance = readAppearance(localStorage, user);
  storeAppearance(localStorage, user?.id, state.appearance);
  if (!editingReminderTime()) applyAppearance(document.documentElement, state.appearance);
}
function syncAppearance() {
  if (appearanceSync || !state.user || !state.appearance.pending) return;
  const userId = state.user.id;
  appearanceSync = (async () => {
    try {
      while (state.user?.id === userId && state.appearance.pending) {
        const preference = { ...state.appearance };
        const db = await getClient();
        if (state.user?.id !== userId) return;
        await saveAccountAppearance(db.auth, userId, preference);
        if (state.user?.id !== userId) return;
        if (state.appearance.updatedAt === preference.updatedAt) {
          state.appearance.pending = false; storeAppearance(localStorage, userId, state.appearance);
        }
      }
    } catch { /* The selected size remains on this device and retries when online. */ }
    finally { appearanceSync = null; if (state.user && state.user.id !== userId) syncAppearance(); }
  })();
}
function chooseFontSize(fontSize) {
  if (!FONT_OPTIONS.some(option => option.value === fontSize)) return;
  state.appearance = { fontSize, updatedAt: Math.max(Date.now(), state.appearance.updatedAt + 1), pending: !state.demo };
  if (!storeAppearance(localStorage, state.user?.id, state.appearance)) toast('Chưa lưu được cỡ chữ trên thiết bị. Bộ nhớ có thể đã đầy.');
  applyAppearance(document.documentElement, state.appearance); render(); syncAppearance();
}
function render() {
  opening.reconcile();
  // A native iOS picker belongs to its input DOM node. Replacing that node closes
  // the picker even if focus is restored afterwards. Apply background UI changes
  // only after this edit ends; account changes must still replace private content.
  if (editingReminderTime() || (reminderTimePointerOwner !== null && reminderTimePointerOwner === reminderTimeOwner())) { renderAfterTimeEdit = true; renderStatus(); return; }
  renderAfterTimeEdit = false;
  applyAppearance(document.documentElement, state.appearance);
  const focused = document.activeElement, id = focused?.id, selection = typeof focused?.selectionStart === 'number' ? [focused.selectionStart, focused.selectionEnd] : null;
  const content = ({ today: todayPage, habits: habits.render, habit: () => habitDetail.render(state.habitId, state.habitBack), coach: coach.render, journey: journeyPage, phases: workspace.renderPlan, notes: notes.render, settings: settingsPage })[state.view]();
  const scroll = app.querySelector(`.page-${state.view} main`)?.scrollTop;
  if (document.documentElement) document.documentElement.dataset.daypart = dayPart(hourIn(state.data.profile.timezone || DEFAULT_ZONE));
  motion.before(app, state.view);
  app.innerHTML = shell(content);
  motion.after(app, state.view, { dir: motionDir });
  motionDir = 0;
  syncScrolled();
  if (!pageEntered && !state.loading && !state.booting) { pageEntered = true; enterPage(); }
  calendarReminders.paint();
  if (scroll) app.querySelector('main').scrollTop = scroll;
  for (const [draftId, draft] of textDrafts) { const input = document.getElementById(draftId); if (input) { input.value = draft.value; textDrafts.set(draftId, input); } }
  resizeTaskFields();
  if (state.view === 'notes') notes.fit();
  if (id) { const input = document.getElementById(id); if (input) { input.focus({ preventScroll: true }); if (selection && input.setSelectionRange) try { input.setSelectionRange(...selection); } catch {} } }
}
// Lần đầu mở ứng dụng (hoặc vừa đọc xong câu chuyện): các khối Hôm nay hiện lần lượt, chỉ một lần.
let pageEntered = false;
function enterPage() {
  motion.enter(app);
}
// Cuộn xuống thì thanh trên cùng có viền mảnh và nền mờ (trên điện thoại phần cuộn là thẻ main).
function syncScrolled() {
  const page = app.querySelector('.page'), main = page?.querySelector('main');
  if (page) page.classList.toggle('is-scrolled', (main?.scrollTop || 0) > 4 || window.scrollY > 4);
}
document.addEventListener('scroll', event => { if (event.target === document || event.target?.matches?.('main')) syncScrolled(); }, { capture: true, passive: true });
function openDialog(title, content, { ideaEditor = false, phaseEditor = false } = {}) {
  sound.play('open');
  dialog.innerHTML = `<div class="dialog-header"><h2 id="dialog-title">${title}</h2><button class="icon-button" data-dialog-close aria-label="Đóng" ${ideaEditor || phaseEditor ? 'autofocus' : ''}>${icon('close')}</button></div>${content}`;
  dialog.classList.toggle('idea-editor-dialog', ideaEditor);
  dialog.classList.toggle('phase-editor-dialog', phaseEditor);
  formDrafts.opened();
  dialog.showModal();
}
function showLogin(mode = 'password') {
  if (state.booting) return toast('Đang kiểm tra phiên đăng nhập, vui lòng chờ một chút.');
  if (!configured) { openDialog('Không gian thật đang được chuẩn bị', '<p class="dialog-copy">Bản này đang ở chế độ trải nghiệm. Đăng nhập và đồng bộ sẽ được mở sau khi chủ ứng dụng kết nối dịch vụ tài khoản.</p><button class="primary-button" data-dialog-close>Tiếp tục trải nghiệm</button>'); return; }
  if (mode === 'email') {
    openDialog('Đăng nhập bằng email', `<p class="dialog-copy">Nhận liên kết đăng nhập qua email như trước đây.</p><form id="login-form"><label for="login-email">Email của bạn</label><input id="login-email" name="email" type="email" autocomplete="email" placeholder="ban@example.com" required><button class="primary-button" type="submit">Gửi email đăng nhập ${icon('arrow')}</button><p id="auth-message" role="status"></p></form><button class="text-button" data-action="login">Đăng nhập bằng mật khẩu</button>`);
    return;
  }
  openDialog('Chào bạn đến với Super Day', `<p class="dialog-copy">Đăng nhập bằng email và mật khẩu của tài khoản hiện có.</p><form id="password-login-form"><label for="login-email">Email của bạn</label><input id="login-email" name="email" type="email" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="ban@example.com" required><label for="login-password">Mật khẩu</label><input id="login-password" name="password" type="password" autocomplete="current-password" required><button class="primary-button" type="submit">Đăng nhập ${icon('arrow')}</button><p id="auth-message" role="status" aria-live="polite"></p></form><p class="field-hint">Chưa có mật khẩu? Trên máy tính đang đăng nhập, mở Cài đặt → Thiết lập hoặc thay đổi mật khẩu.</p><button class="text-button" data-action="email-login">Đăng nhập bằng liên kết email</button>`);
}
function showPasswordChange() {
  if (state.demo || !state.user) return showLogin();
  openDialog('Thiết lập hoặc thay đổi mật khẩu', `<p class="dialog-copy">Thiết lập mật khẩu cho tài khoản <strong>${e(state.user.email)}</strong>. Sau đó dùng cùng email và mật khẩu này trên iPhone.</p><form id="password-change-form"><label for="new-password">Mật khẩu mới</label><input id="new-password" name="password" type="password" autocomplete="new-password" minlength="8" required><label for="confirm-password">Nhập lại mật khẩu mới</label><input id="confirm-password" name="confirmation" type="password" autocomplete="new-password" minlength="8" required><div id="password-reauth" hidden><p class="field-hint">Đây là bước xác thực bổ sung do Supabase yêu cầu cho lần đổi mật khẩu này. Nếu thiết lập lần đầu, bạn cũng có thể dùng liên kết email hiện có để tạo phiên đăng nhập mới, rồi quay lại Cài đặt.</p><button class="text-button" type="button" data-action="password-reauth">Gửi mã xác thực lại</button><label for="password-nonce">Mã xác thực trong email</label><input id="password-nonce" name="nonce" inputmode="numeric" autocomplete="one-time-code" placeholder="Nhập mã xác thực lại"></div><button class="primary-button" type="submit">Cập nhật mật khẩu ${icon('check')}</button><p id="auth-message" role="status" aria-live="polite"></p></form><p class="field-hint">Dùng ít nhất 8 ký tự và đáp ứng quy tắc bảo mật của tài khoản. Mật khẩu được gửi trực tiếp đến Supabase Auth.</p>`);
}

function exportData() {
  const blob = new Blob([JSON.stringify({ product: 'Super Day', schema_version: 1, exported_at: new Date().toISOString(), mode: state.demo ? 'demo' : 'account', email: state.user?.email || null, ...state.data, pending_changes: state.outbox, local_workspace: workspace.snapshot() }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `super-day-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); toast('Đã xuất dữ liệu của bạn.');
}
function openDay(date) { state.selectedDate = date; state.view = 'journey'; state.journeyMode = 'overview'; state.anchor = date; updateLocation(); render(); document.querySelector('.detail-heading')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
function showLeftovers() {
  const list = outstanding(state.data.tasks).filter(t => t.date < today());
  openDialog('Việc cũ chưa xong', `<div class="leftovers-list">${list.map(t => `<div class="history-task leftover-task"><div><strong>${e(t.title)}</strong><small>${e(dateLabel(t.date))}${t.carry_count ? ` · Đã chuyển ${t.carry_count} lần` : ''}</small></div><div class="leftover-actions"><button class="icon-button" data-carry="${e(t.id)}" aria-label="Chuyển ${e(t.title)} sang hôm nay" title="Chuyển sang hôm nay">${icon('arrow')}</button><button class="icon-button leftover-delete" data-delete-leftover="${e(t.id)}" aria-label="Xóa ${e(t.title)}" title="Xóa">${icon('trash')}</button></div></div>`).join('') || '<p class="dialog-copy">Không còn công việc dang dở.</p>'}</div>`);
}
function deleteLeftover(id) {
  const task = outstanding(state.data.tasks).find(item => item.id === id && item.date < today());
  if (!task || !window.confirm(`Xóa công việc “${task.title}”?`)) return;
  queue('delete-task', { id });
  showLeftovers();
  (dialog.querySelector('[data-delete-leftover]') || dialog.querySelector('[data-dialog-close]'))?.focus();
}
async function carry(id) {
  const t = outstanding(state.data.tasks).find(x => x.id === id && x.date < today()); if (!t) return;
  const slot = carrySlot(state.data.tasks, today(), t.slot);
  if (!slot) return toast('Hôm nay đã kín cả ba ô. Hãy dành chỗ trước khi chuyển.');
  if (state.demo) {
    state.data.tasks.push({ ...t, id: crypto.randomUUID(), date: today(), slot, previous_task_id: t.id, carry_count: t.carry_count + 1, if_then: slot === 1 ? t.if_then || '' : '', remind_time: null }); saveLocal();
  } else {
    await flush(); if (state.outbox.length) return toast('Hãy đồng bộ các thay đổi trước khi chuyển công việc.');
    try { const uid = state.user.id; const task = await mutate({ id: crypto.randomUUID(), kind: 'carry', payload: { id, target: today() } }); if (state.user?.id !== uid) return; state.data.tasks.push(task); saveLocal(); }
    catch (err) { toast(err.message); return; }
  }
  dialog.close(); state.selectedDate = null; navigate('today'); toast('Đã chuyển việc này sang hôm nay.');
}
async function handleAction(action) {
  if (action === 'daily-story') return opening.reopen();
  if (action === 'login') return showLogin();
  if (action === 'email-login') return showLogin('email');
  if (action === 'change-password') return showPasswordChange();
  if (action === 'password-reauth') {
    const form = dialog.querySelector('#password-change-form'); if (!form || state.demo || !state.user) return;
    const button = form.querySelector('[data-action="password-reauth"]'), message = form.querySelector('#auth-message');
    button.disabled = true; message.textContent = 'Đang yêu cầu mã xác thực lại…';
    try {
      const db = await getClient(); const { error } = await db.auth.reauthenticate(); if (error) throw error;
      message.textContent = 'Đã yêu cầu gửi mã xác thực lại đến email tài khoản. Nhập mã rồi bấm Cập nhật mật khẩu.';
      form.elements.nonce.focus();
    } catch (err) { message.textContent = passwordErrorMessage(err, true); }
    finally { button.disabled = false; }
  }
  if (action === 'account') return navigate('settings');
  if (action === 'settings-back') return navigate(settingsBack.view, settingsBack.panel);
  if (action === 'close-detail') { state.selectedDate = null; render(); }
  if (action === 'export') exportData();
  if (action === 'toggle-sound') { sound.setEnabled(!sound.enabled); render(); }
  if (action === 'reset-demo') { state.data = demoData(); saveLocal(); render(); toast('Đã đặt lại dữ liệu trải nghiệm.'); }
  if (action === 'retry') { state.syncError = ''; await flush(); await refresh(); render(); }
  if (action === 'resolve') openDialog('Chọn cách giữ thay đổi', '<p class="dialog-copy">Bản nháp trên thiết bị có thể khác dữ liệu đã lưu. Bạn có thể xuất dữ liệu trước khi chọn.</p><div class="dialog-actions"><button class="primary-button" data-action="force-drafts">Dùng thay đổi của tôi</button><button class="secondary-button" data-action="discard-drafts">Bỏ bản nháp, tải lại dữ liệu đã lưu</button><button class="text-button" data-action="export">Xuất dữ liệu trước</button></div>');
  if (action === 'force-drafts') { for (const op of state.outbox) { op.payload.expected = {}; } state.syncError = ''; saveLocal(); dialog.close(); await flush(); await refresh(); render(); }
  if (action === 'discard-drafts') { try { const data = await loadAccount(); state.data = data; state.outbox = []; state.syncError = ''; saveLocal(); dialog.close(); render(); } catch (err) { toast('Chưa tải được dữ liệu. Bản nháp vẫn được giữ.'); } }
  if (action === 'leftovers') return showLeftovers();
  if (action === 'enable-push') {
    if (state.demo) return showLogin();
    if (state.pushBusy) return;
    const userId = state.user.id;
    state.pushBusy = true; state.pushError = ''; state.pushStatus = 'Đang tạo Push Token và đăng ký thiết bị…'; render();
    try {
      if (!state.push) {
        await connectPush(userId);
        if (state.user?.id === userId) toast('Kết nối đã sẵn sàng. Hãy bấm Cho phép thông báo để đăng ký từ thao tác của bạn.');
      } else {
        const info = await registerPush(state.push, userId, {
          isCurrentUser: () => state.user?.id === userId,
          onProgress: info => {
            if (state.user?.id !== userId) return;
            ++pushInspection;
            if (JSON.stringify(state.pushInfo) !== JSON.stringify(info)) { state.pushInfo = info; render(); }
          },
        });
        if (state.user?.id === userId) { state.pushInfo = info; toast('Đã có Push Token và đăng ký nhận thông báo hợp lệ.'); }
      }
    } catch (error) {
      if (state.user?.id === userId) {
        if (error.pushDetails) state.pushInfo = error.pushDetails;
        state.pushError = describePushError(error);
      }
    } finally {
      if (state.user?.id === userId) {
        state.pushBusy = false;
        state.pushStatus = state.push ? pushStateLabel(state.pushInfo) : 'Chưa kết nối được hệ thống thông báo';
        render();
      }
    }
  }
  if (action === 'test-push') {
    if (!state.push || state.pushSending || state.pushBusy) return;
    const userId = state.user.id;
    state.pushSending = true; state.pushError = ''; render();
    try {
      const info = await inspectPush(state.push, userId);
      if (state.user?.id !== userId) return;
      state.pushInfo = info; state.pushStatus = pushStateLabel(info);
      if (!info.ready) { state.pushError = 'Thiết bị chưa đăng ký đầy đủ. Hãy bấm Cho phép thông báo và xem Chi tiết đăng ký bên dưới.'; return; }
      await edge('test');
      if (state.user?.id === userId) toast('Hệ thống đã chấp nhận gửi. Hãy kiểm tra thông báo thực tế trên iPhone.');
    } catch (error) { if (state.user?.id === userId) state.pushError = `Gửi thông báo thử: ${describePushError(error)}`; }
    finally { if (state.user?.id === userId) { state.pushSending = false; render(); } }
  }
  if (action === 'logout') {
    await flush(); if (state.outbox.length) return toast('Hãy đồng bộ hoặc xử lý bản nháp trước khi đăng xuất.');
    try { await detachPush(); } catch { return toast('Chưa gỡ được liên kết thông báo trên thiết bị. Hãy kết nối mạng rồi thử lại.'); }
    const db = await getClient(); const { error } = await db.auth.signOut({ scope: 'local' }); if (error) toast('Chưa đăng xuất được. Hãy thử lại.');
  }
}
async function authorizeVoice() {
  if (state.demo || !state.user) throw Error('Đăng nhập để chuyển ghi âm thành văn bản.');
  const userId = state.user.id;
  const db = await getClient();
  const { data, error } = await db.auth.getSession();
  if (error || data.session?.user?.id !== userId || state.user?.id !== userId) throw Error('Phiên đăng nhập chưa sẵn sàng. Hãy đăng nhập lại.');
  return data.session.access_token;
}

async function openWorkspaceRecorder(recorder) {
  if (state.demo) return toast('Đăng nhập để ghi âm và lưu nội dung bằng giọng nói.');
  try { await recorder.open(); }
  catch (error) { toast(error.message || 'Chưa mở được micro.'); }
}

const ideaRecorder = createIdeaRecorder({
  baseUrl: voiceBaseUrl,
  owner: () => state.user?.id,
  authorize: authorizeVoice,
  capture: workspace.captureVoiceIdea,
  save: workspace.saveVoiceIdea,
});

const roadmapRecorder = createRoadmapRecorder({
  baseUrl: voiceBaseUrl,
  owner: () => state.user?.id,
  authorize: authorizeVoice,
  capture: workspace.captureVoiceIdea,
  save: workspace.saveRoadmap,
});

const calendarRecorder = createCalendarRecorder({
  baseUrl: voiceBaseUrl,
  owner: () => state.user?.id,
  authorize: authorizeVoice,
  capture: workspace.captureVoiceCalendar,
  save: workspace.saveVoiceCalendar,
});

const noteRecorder = notes.recorder({ baseUrl: voiceBaseUrl, owner: () => state.user?.id, authorize: authorizeVoice });

const reflectionRecorder = createReflectionRecorder({
  baseUrl: voiceBaseUrl,
  owner: () => state.user?.id,
  authorize: authorizeVoice,
  capture: () => {
    const date = state.selectedDate || today();
    const textarea = document.getElementById('reflection-' + date);
    if (!textarea) throw Error('Không tìm thấy ô Một chút nhìn lại.');
    return {
      date, owner: state.demo ? 'demo' : state.user?.id,
      base: textarea.value,
      cursor: textarea.selectionStart ?? textarea.value.length,
    };
  },
  save: async ({ capture, text, mode, checkpoint }) => {
    const owner = state.demo ? 'demo' : state.user?.id;
    if (capture.owner !== owner) throw Error('Tài khoản đã thay đổi. Không ghi đè dữ liệu của người khác.');
    flushText('reflection-' + capture.date);
    const day = state.data.days.find(d => d.date === capture.date);
    const current = day?.reflection || '';
    let value, position;
    if (mode === 'initial') {
      const prior = voiceInsertions[capture.id];
      if (prior) {
        await flush();
        if (state.outbox.some(op => op.id === capture.id)) throw Error('Bản chép đang chờ đồng bộ.');
        return { start: prior.start, original: text };
      }
      const safeCursor = current === capture.base ? capture.cursor : current.length;
      const merged = mergeReflection(current, text, safeCursor);
      value = merged.value;
      position = merged.start;
    } else if (mode === 'polish') {
      if (!checkpoint || current.slice(checkpoint.start, checkpoint.start + checkpoint.original.length) !== checkpoint.original)
        return checkpoint; // A concurrent edit takes precedence over optional polishing.
      value = current.slice(0, checkpoint.start) + text + current.slice(checkpoint.start + checkpoint.original.length);
      position = checkpoint.start;
    } else throw Error('Bước lưu ghi âm không hợp lệ.');
    if (value.length > 100000) throw Error('Ghi chép đã đạt giới hạn ký tự. Hãy rút ngắn bản ghi.');
    const op = { id: mode === 'initial' ? capture.id : crypto.randomUUID(), kind: 'day', payload: {
      date: capture.date, patch: { reflection: value }, expected: { reflection: current },
    } };
    const data = structuredClone(state.data);
    applyMutation(data, op);
    const outbox = [...state.outbox, op];
    const insertions = mode === 'initial' ? Object.fromEntries([...Object.entries(voiceInsertions).slice(-31), [capture.id, { start: position }]]) : voiceInsertions;
    if (!persist(storageKey(), { data, outbox, voiceInsertions: insertions })) throw Error('Thiết bị chưa lưu được bản chép.');
    mutationRevision++;
    state.data = data;
    state.outbox = outbox;
    voiceInsertions = insertions;
    renderStatus();
    // Keep the visible textarea and its character counter in sync without replacing the editor DOM.
    const input = document.getElementById('reflection-' + capture.date);
    if (input && (!textDrafts.has(input.id))) {
      input.value = value;
      const counter = input.closest('.reflection')?.querySelector('.reflection-bottom>span:last-child');
      if (counter) counter.textContent = value.length.toLocaleString('vi-VN') + ' ký tự';
    }
    await flush();
    if (mode === 'initial' && state.outbox.some(pending => pending.id === op.id)) throw Error('Bản chép đang chờ đồng bộ.');
    return mode === 'initial' ? { start: position, original: text } : checkpoint;
  },
});

// Commit text after a short pause; flush when leaving a field. Expected field values protect edits on another device.
const textTimers = new Map();
const textDrafts = new Map();
const reminderTimeOwner = () => state.demo ? 'demo' : state.user?.id;
const validReminderTime = value => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
function editingReminderTime() {
  if (reminderTimeEdit && (reminderTimeEdit.owner !== reminderTimeOwner() || !reminderTimeEdit.element.isConnected)) reminderTimeEdit = null;
  return reminderTimeEdit;
}
function beginReminderTime(el) {
  if (!el.dataset.taskTime && !state.data.reminders.some(reminder => reminder.kind === el.dataset.reminderTime)) return;
  const current = editingReminderTime();
  if (current?.element === el) return;
  if (current) finishReminderTime(current.element);
  reminderTimeEdit = { owner: reminderTimeOwner(), element: el };
  const done = el.dataset.reminderTime && document.getElementById(`time-done-${el.dataset.reminderTime}`);
  if (done) done.hidden = false;
  renderStatus();
}
// Giờ nhắc của Việc nhỏ (đợt 2 chỉ lưu giờ; thông báo theo giờ này làm ở đợt 5).
// Stored as HH:mm:00, the same text PostgreSQL returns, so later edits never see a false conflict.
function saveTaskTime(el, reportInvalid = false) {
  const date = el.dataset.editDate, slot = +el.dataset.taskTime;
  const task = state.data.tasks.find(t => t.date === date && t.slot === slot);
  if (!task || slot === 1) return false;
  if (el.value && (!validReminderTime(el.value) || !el.validity.valid)) {
    if (reportInvalid) { el.value = task.remind_time?.slice(0, 5) || ''; toast('Hãy chọn đầy đủ giờ và phút. Giờ đã lưu được giữ nguyên.'); }
    return false;
  }
  const value = el.value ? el.value + ':00' : null;
  if (value === (task.remind_time ?? null)) return false;
  queue('task', { date, slot, id: task.id, patch: { remind_time: value }, expected: { remind_time: task.remind_time ?? null } }, false);
  return true;
}
function saveReminderTime(el, reportInvalid = false) {
  if (!el?.isConnected) return;
  if (reminderTimeEdit?.element === el && reminderTimeEdit.owner !== reminderTimeOwner()) return;
  if (el.dataset.taskTime) { if (saveTaskTime(el, reportInvalid)) renderAfterTimeEdit = true; return; }
  const reminder = state.data.reminders.find(reminder => reminder.kind === el.dataset.reminderTime);
  if (!reminder) return;
  // Native controls expose HH:mm in both 12-hour and 24-hour device locales.
  // Keep this as account-local wall time: never parse it through Date/UTC.
  if (!validReminderTime(el.value) || !el.validity.valid) {
    if (reportInvalid) { el.value = reminder.time.slice(0, 5); toast('Hãy chọn đầy đủ giờ và phút. Giờ đã lưu được giữ nguyên.'); }
    return;
  }
  if (el.value !== reminder.time.slice(0, 5)) queue('reminder', { kind: reminder.kind, patch: { time: el.value } }, false);
}
function finishReminderTime(el = editingReminderTime()?.element) {
  if (!el?.isConnected) return;
  saveReminderTime(el, true);
  if (reminderTimeEdit?.element === el) reminderTimeEdit = null;
  const done = el.dataset.reminderTime && document.getElementById(`time-done-${el.dataset.reminderTime}`);
  if (done) done.hidden = true;
  renderStatus();
  // Let the next control receive its click/focus before any deferred repaint.
  renderAfterReminderTime();
}
function renderAfterReminderTime() {
  if (renderAfterTimeEdit) setTimeout(() => {
    if (renderAfterTimeEdit && reminderTimePointerOwner === null) render();
  }, 0);
}
// A blur caused by pointer-down must not repaint away the button before its
// pointer-up/click, especially during a longer tap on iPhone.
document.addEventListener('pointerdown', event => {
  if (event.target.closest('button,a') && (editingReminderTime() || renderAfterTimeEdit)) reminderTimePointerOwner = reminderTimeOwner();
}, { capture: true, passive: true });
for (const name of ['pointerup', 'pointercancel']) document.addEventListener(name, () => {
  reminderTimePointerOwner = null; renderAfterReminderTime();
}, { passive: true });
document.addEventListener('focusin', event => { if (event.target.matches('[data-reminder-time],[data-task-time]')) beginReminderTime(event.target); });
// The task time input is transparent over its chip; desktop browsers need an explicit picker call.
document.addEventListener('click', event => { const input = event.target.closest?.('input[data-task-time]'); if (input && !input.disabled) try { input.showPicker?.(); } catch { /* Focus still allows typing. */ } });
// Thanh điểm 1 đến 10 của thói quen (lát A): chạm, kéo hoặc phím mũi tên.
document.addEventListener('pointerdown', event => { if (event.target.closest?.('.score-bar')) habits.pointerDown(event); });
document.addEventListener('keydown', event => { if (event.target.closest?.('.score-bar')) habits.keyDown(event); });
document.addEventListener('keydown', event => {
  if (event.target.matches('[data-reminder-time],[data-task-time]') && event.key === 'Enter') { event.preventDefault(); finishReminderTime(event.target); event.target.blur(); }
});
function commitText(el) {
  const date = el.dataset.editDate;
  if (el.dataset.task) {
    const slot = +el.dataset.task, task = state.data.tasks.find(t => t.date === date && t.slot === slot), value = el.value.trim();
    if ((task?.title || '') === value) return;
    queue('task', { date, slot, id: task?.id || crypto.randomUUID(), patch: { title: value }, expected: { title: task?.title || '' } }, false);
    const row = document.getElementById(el.id)?.closest('.task'); if (row) { row.classList.toggle('is-empty', !value); row.querySelectorAll('.task-check,[data-if-then],[data-task-time]').forEach(control => { control.disabled = !value; }); }
  } else if (el.dataset.ifThen) {
    const task = state.data.tasks.find(t => t.date === date && t.slot === 1), value = el.value.trim();
    if (!task || (task.if_then || '') === value) return;
    queue('task', { date, slot: 1, id: task.id, patch: { if_then: value }, expected: { if_then: task.if_then || '' } }, false);
  } else if (el.dataset.reason) {
    const slot = +el.dataset.reason, task = state.data.tasks.find(t => t.date === date && t.slot === slot); if (!task || task.reason === el.value) return;
    queue('task', { date, slot, id: task.id, patch: { reason: el.value }, expected: { reason: task.reason } }, false);
  } else if (el.dataset.reflection) {
    const d = state.data.days.find(d => d.date === el.dataset.reflection); if ((d?.reflection || '') === el.value) return;
    queue('day', { date: el.dataset.reflection, patch: { reflection: el.value }, expected: { reflection: d?.reflection || '' } }, false);
    const counter = document.getElementById(el.id)?.closest('.reflection')?.querySelector('.reflection-bottom>span:last-child'); if (counter) counter.textContent = `${el.value.length.toLocaleString('vi-VN')} ký tự`;
  } else if (el.dataset.profile) { const field = el.dataset.profile; if (state.data.profile[field] !== el.value) queue('profile', { patch: { [field]: el.value } }, false); }
}
function flushText(id) { const draft = textDrafts.get(id); if (!draft) return; clearTimeout(textTimers.get(id)); textTimers.delete(id); textDrafts.delete(id); commitText(draft); }
function flushAllText() { for (const id of [...textDrafts.keys()]) flushText(id); }
async function connectBark(input, done = false) {
  if (!barkKey(input.value)) { if (done) toast('Đây chưa phải đường dẫn của Bark.'); return; }
  const link = input.value;
  input.value = '';
  input.blur();
  const result = await linkBark(link);
  if (result === 'full') return toast('Bộ nhớ thiết bị đã đầy.');
  if (barkLinked()) input.placeholder = 'Đã nối Bark';
  toast({ sent: 'Đã nối Bark và gửi thử. Nhạc sẽ phát lại sau vài giây.', rejected: 'Bark không nhận đường dẫn này. Hãy sao chép lại.', unknown: 'Đã nối Bark. Nếu nhạc chưa phát lại, hãy kiểm tra mạng.' }[result]);
}
document.addEventListener('input', event => {
  const el = event.target;
  if (el.matches('[data-workspace-search]')) return workspace.setSearch(el.value);
  if (el.matches('[data-note-search],[data-note-compose]')) return notes.input(el);
  // Gõ tay từng chữ thì chờ gõ xong (sự kiện change); dán thì nối ngay.
  if (el.matches('[data-bark]')) { if (event.data?.length !== 1) void connectBark(el); return; }
  if (!el.matches('[data-task],[data-if-then],[data-reason],[data-reflection],[data-profile="display_name"]')) return;
  if (el.matches('textarea[data-task],textarea[data-if-then],textarea[data-reason]')) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px`; }
  clearTimeout(textTimers.get(el.id)); textDrafts.set(el.id, el); textTimers.set(el.id, setTimeout(() => flushText(el.id), 650));
});
document.addEventListener('focusout', event => {
  if (textDrafts.has(event.target.id)) flushText(event.target.id);
  if (event.target.matches('[data-reminder-time],[data-task-time]')) finishReminderTime(event.target);
});
document.addEventListener('change', event => {
  const el = event.target;
  if (el.matches('select[data-profile]')) queue('profile', { patch: { [el.dataset.profile]: el.value } });
  if (el.matches('[data-bark]') && el.value.trim()) void connectBark(el, true);
  if (el.matches('#habit-form input[name="kind"]')) habits.onKindChange(el);
  if (el.dataset.reminderTime || el.dataset.taskTime) {
    if (document.activeElement === el) beginReminderTime(el);
    else saveReminderTime(el, true);
  }
});
document.addEventListener('click', async event => {
  const el = event.target.closest('button,[data-nav]'); if (!el || el.disabled) return;
  if (el.dataset.calendarReminder) return calendarReminders.handle(el);
  flushAllText();
  const timeInput = editingReminderTime()?.element;
  if (timeInput) { finishReminderTime(timeInput); timeInput.blur(); }
  if (el.dataset.reminderDone) return;
  if (el.dataset.reflectionRecord) {
    if (state.demo) { toast('Đăng nhập để sử dụng ghi âm và chuyển thành văn bản.'); return; }
    try { await reflectionRecorder.open(); } catch (error) { toast(error.message || 'Chưa mở được micro.'); }
    return;
  }
  if (el.hasAttribute('data-dialog-close')) { dialog.close(); return; }
  if (el.dataset.fontSize) { chooseFontSize(el.dataset.fontSize); return; }
  if (el.dataset.nav) return navigate(el.dataset.nav);
  if (el.dataset.journeyMode) return navigate('journey', el.dataset.journeyMode);
  if (el.dataset.workspaceAction) return workspace.handle(el);
  if (el.dataset.noteAction) return notes.handle(el);
  if (el.dataset.coachAction) return coach.handle(el);
  if (el.dataset.habitAction) return habits.handle(el);
  if (el.dataset.openDay) openDay(el.dataset.openDay);
  if (el.dataset.range) { state.range = el.dataset.range; state.selectedDate = null; render(); }
  if (el.dataset.period) { motionDir = Math.sign(+el.dataset.period); state.anchor = shiftDate(state.anchor, state.range === 'week' ? +el.dataset.period * 7 : +el.dataset.period * (el.dataset.period === '1' ? monthDates(state.anchor).length - (+state.anchor.slice(8) - 1) : +state.anchor.slice(8))); state.selectedDate = null; render(); }
  if (el.dataset.clearTaskTime) {
    const date = el.dataset.editDate, slot = +el.dataset.clearTaskTime, t = state.data.tasks.find(t => t.date === date && t.slot === slot);
    if (t?.remind_time) queue('task', { date, slot, id: t.id, patch: { remind_time: null }, expected: { remind_time: t.remind_time } });
  }
  if (el.dataset.complete) {
    const slot = +el.dataset.complete, date = el.dataset.editDate, t = state.data.tasks.find(t => t.date === date && t.slot === slot);
    if (t) {
      const isToday = state.view === 'today' && date === today();
      const completed = !t.completed;
      const origin = isToday ? el.getBoundingClientRect() : null;
      queue('task', { date, slot, id: t.id, patch: { completed }, expected: { completed: t.completed } });
      // Xong cả ba việc đã đặt là thắng lợi chính của ngày (ba việc ngang nhau, 13/12/2026).
      const allDone = completed && state.data.tasks.filter(x => x.date === date).every(x => x.completed);
      if (origin && allDone) {
        app.querySelector(`.priorities .task[data-slot="${slot}"]`)?.classList.add('celebrating-task');
        celebrate('task', origin.x + origin.width / 2, origin.y + origin.height / 2);
      }
    }
  }
  if (el.dataset.closeDay) {
    const date = el.dataset.closeDay;
    const wasClosed = !!state.data.days.find(day => day.date === date)?.closed_at;
    const dayTasks = state.data.tasks.filter(task => task.date === date), isComplete = dayTasks.length > 0 && dayTasks.every(task => task.completed);
    queue('day', { date, patch: { closed_at: wasClosed ? null : new Date().toISOString() } });
    if (!wasClosed) {
      if (!isComplete) toast('Cảm ơn bạn đã dành thời gian cho ngày hôm nay.');
      if (isComplete && date === today()) celebrateClosedDayOnce(date);
    }
  }
  if (el.dataset.reminderToggle) { const r = state.data.reminders.find(r => r.kind === el.dataset.reminderToggle); queue('reminder', { kind: r.kind, patch: { enabled: !r.enabled } }); }
  if (el.dataset.carry) await carry(el.dataset.carry);
  if (el.dataset.deleteLeftover) deleteLeftover(el.dataset.deleteLeftover);
  if (el.dataset.action) await handleAction(el.dataset.action);
});
dialog.addEventListener('click', event => { if (event.target === dialog) { const r = dialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close(); } });
// Keep secrets only in password inputs while this dialog is open, never in saved drafts or app state.
dialog.addEventListener('close', () => {
  dialog.querySelectorAll('input[type="password"], input[name="nonce"]').forEach(input => { input.value = ''; });
  if (dialog.querySelector('#habit-score-form')) render(); // Hủy tấm lý do thì thanh điểm trở về điểm đã lưu.
  calendarReminders.paint();
});
document.addEventListener('submit', event => {
  if (event.target.matches?.('[data-coach-form]')) { event.preventDefault(); return coach.submit(event.target); }
  if (event.target.id === 'habit-wizard') { event.preventDefault(); return habits.submitWizard(event.target); }
  if (event.target.id === 'habit-milestone-form') { event.preventDefault(); return habits.submitMilestone(event.target, event.submitter); }
  if (event.target.id === 'habit-score-form') { event.preventDefault(); return habits.submitScore(event.target); }
  if (event.target.id !== 'habit-form') return;
  event.preventDefault();
  habits.submit(event.target);
});
document.addEventListener('submit', event => {
  if (event.target.matches?.('[data-note-form],[data-note-task]')) { event.preventDefault(); return notes.submit(event.target); }
  if (!event.target.matches?.('[data-workspace-form]')) return;
  event.preventDefault();
  workspace.submit(event.target);
});
document.addEventListener('submit', async event => {
  const form = event.target;
  if (!['password-login-form', 'password-change-form'].includes(form.id)) return;
  event.preventDefault();
  const changing = form.id === 'password-change-form';
  if (changing && (state.demo || !state.user)) return;
  const button = form.querySelector('button[type="submit"]'), message = form.querySelector('#auth-message');
  if (button.disabled) return;
  button.disabled = true; message.textContent = changing ? 'Đang cập nhật mật khẩu…' : 'Đang đăng nhập…';
  try {
    const db = await getClient();
    if (changing) {
      const { user } = await changePassword(db.auth, { password: form.elements.password.value, confirmation: form.elements.confirmation.value, nonce: form.elements.nonce.value });
      if (state.user?.id === user.id) state.user = user;
      form.reset(); form.querySelector('#password-reauth').hidden = true;
      message.textContent = 'Đã cập nhật mật khẩu. Bạn có thể dùng email và mật khẩu này để đăng nhập trên iPhone và máy tính.';
    } else {
      await signInPassword(db.auth, form.elements.email.value, form.elements.password.value);
      form.reset(); dialog.close();
    }
  } catch (err) {
    message.textContent = passwordErrorMessage(err, changing);
    if (changing && needsPasswordReauth(err)) form.querySelector('#password-reauth').hidden = false;
  } finally { button.disabled = false; }
});
document.addEventListener('submit', async event => {
  if (event.target.id !== 'login-form' && event.target.id !== 'otp-form') return;
  event.preventDefault(); const form = event.target, button = form.querySelector('button[type="submit"]'); button.disabled = true;
  const message = document.querySelector('#auth-message'); message.textContent = 'Đang gửi…';
  try {
    const db = await getClient(); const email = form.elements.email.value.trim();
    if (form.id === 'login-form') {
      const { error } = await db.auth.signInWithOtp({ email, options: { emailRedirectTo: new URL('../', import.meta.url).href } }); if (error) throw error;
      openDialog('Kiểm tra hộp thư của bạn', `<p class="dialog-copy">Email đăng nhập đã được gửi đến <strong>${e(email)}</strong>. Nhấn liên kết trong email hoặc nhập mã nếu email có mã xác nhận.</p><form id="otp-form"><input name="email" type="hidden" value="${e(email)}"><label for="otp-code">Mã xác nhận</label><input id="otp-code" name="token" inputmode="numeric" pattern="[0-9]{6,8}" maxlength="8" autocomplete="one-time-code" required placeholder="Nhập mã trong email"><button class="primary-button" type="submit">Mở không gian của tôi ${icon('arrow')}</button><p id="auth-message" role="status"></p></form><button class="text-button" data-action="email-login">Dùng email khác hoặc gửi lại</button>`);
    } else {
      const { error } = await db.auth.verifyOtp({ email, token: form.elements.token.value, type: 'email' }); if (error) throw error; dialog.close();
    }
  } catch { message.textContent = 'Chưa thực hiện được. Kiểm tra email, mã xác nhận và kết nối rồi thử lại.'; button.disabled = false; }
});
async function enterAccount(user) {
  if (state.user?.id === user.id) return;
  for (const recorder of [ideaRecorder, roadmapRecorder, calendarRecorder, noteRecorder, reflectionRecorder]) recorder.close({ preserve: true });
  stopPushObservation?.(); stopPushObservation = null; ++pushInspection;
  workspace.reset(); notes.reset();
  state.user = user; state.entering = true; notes.adopt(); receiveAppearance(user); state.demo = false; state.syncError = ''; state.push = null; state.pushInfo = null; state.pushError = ''; state.pushBusy = false; state.pushSending = false; state.pushStatus = 'Đang chuẩn bị kết nối…';
  const cached = read(storageKey(), null); state.data = normalizeData(cached?.data || blankData()); state.outbox = cached?.outbox || []; voiceInsertions = cached?.voiceInsertions || {}; state.loading = !cached?.data; render();
  workspace.sync('ideas'); workspace.sync('phases'); workspace.sync('events');
  await refresh();
  if (state.user?.id !== user.id) return;
  state.loading = false; state.booting = false; state.entering = false; notes.resume(); render(); opening.show(); void calendarReminders.open(); syncAppearance();
  if (config.oneSignalAppId) {
    try { await connectPush(user.id); if (state.user?.id !== user.id) return; state.pushStatus = pushStateLabel(state.pushInfo); }
    catch (error) { if (state.user?.id === user.id) { state.pushStatus = 'Chưa chuẩn bị được đăng ký thông báo'; state.pushError = describePushError(error); } }
  } else state.pushStatus = 'Hệ thống thông báo chưa được kết nối';
  render();
  if (document.fonts) document.fonts.ready.then(resizeTaskFields);
  if (state.view === 'coach' && new URL(location.href).searchParams.get('auto') === 'week') { const u = new URL(location.href); u.searchParams.delete('auto'); history.replaceState(null, '', u); void coach.autoRun(); }
  if (new URL(location.href).searchParams.get('focus') === 'reflection' && state.view === 'today') requestAnimationFrame(() => document.querySelector('#reflection')?.scrollIntoView({ block: 'start' }));
}
async function boot() {
  // Còn phiên đăng nhập trên máy thì không mở bản trải nghiệm trong lúc chờ, để chữ gõ vội không rơi vào nhầm chỗ.
  state.loading = configured && !!read('super-day-auth', null);
  render();
  if (document.fonts) document.fonts.ready.then(resizeTaskFields);
  if (new URL(location.href).searchParams.get('focus') === 'reflection') requestAnimationFrame(() => document.querySelector('#reflection')?.scrollIntoView({ block: 'start' }));
  if ('serviceWorker' in navigator) navigator.serviceWorker.register(new URL('../sw.js', import.meta.url), {
    scope: new URL('../', import.meta.url).pathname, updateViaCache: 'none',
  }).then(registration => {
    let lastCheck = Date.now();
    const checkUpdate = () => {
      if (document.hidden || !navigator.onLine || Date.now() - lastCheck < 30000) return;
      lastCheck = Date.now();
      // A fresh navigation takes the new shell without interrupting an open draft.
      void registration.update().catch(() => {});
    };
    window.addEventListener('pageshow', checkUpdate);
    document.addEventListener('visibilitychange', checkUpdate);
  }).catch(() => toast('Chưa chuẩn bị được chế độ mở ứng dụng khi ngoại tuyến.'));
  if (configured) {
    try {
      const db = await getClient();
      db.auth.onAuthStateChange((event, session) => {
        if (session?.user) setTimeout(() => {
          if (state.user?.id !== session.user.id) { dialog.close(); enterAccount(session.user); }
          else {
            state.user = session.user; receiveAppearance(session.user); repaint();
            // USER_UPDATED and token refreshes must leave the password-change form and its result visible.
            if (event === 'SIGNED_IN' && dialog.querySelector('#password-login-form, #login-form, #otp-form')) dialog.close();
          }
        }, 0);
        else if (event === 'SIGNED_OUT') {
          for (const recorder of [ideaRecorder, roadmapRecorder, calendarRecorder, noteRecorder, reflectionRecorder]) recorder.close({ preserve: true });
          stopPushObservation?.(); stopPushObservation = null; ++pushInspection;
          state.pushInfo = null; state.pushError = ''; state.pushBusy = false; state.pushSending = false;
          dialog.close();
          workspace.reset(); notes.reset();
          const previousKey = storageKey(), hadDrafts = state.outbox.length > 0;
          if (!hadDrafts) {
            if (Object.keys(voiceInsertions).length) persist(previousKey, { voiceInsertions });
            else localStorage.removeItem(previousKey);
          }
          voiceInsertions = {};
          state.user = null; state.entering = false; receiveAppearance(null); state.demo = true; state.data = normalizeData(read('super-day:demo:v1', null) || demoData()); state.outbox = []; state.syncError = ''; state.push = null; state.loading = false; state.booting = false; render();
          void calendarReminders.open();
        }
      });
      const { data, error } = await db.auth.getSession(); if (error) throw error;
      if (data.session) await enterAccount(data.session.user); else state.loading = false;
    } catch { state.loading = false; state.authError = 'Chưa kiểm tra được phiên đăng nhập. Hãy kiểm tra kết nối và tải lại trang.'; }
    state.booting = false; render();
  }
  notes.resume();
  opening.show();
  void calendarReminders.open();
  setInterval(() => { if (!state.loading && !state.booting && !state.authError) workspace.tick(); }, 6000);
}
window.addEventListener('online', async () => { workspace.sync('ideas'); workspace.sync('phases'); workspace.sync('events'); if (!state.syncError.includes('CONFLICT')) state.syncError = ''; await flush(); await refresh(); syncAppearance(); render(); });
window.addEventListener('focus', () => { void calendarReminders.open(); syncWorkspaceView(); refresh(); });
window.addEventListener('resize', () => requestAnimationFrame(resizeTaskFields));
window.addEventListener('pagehide', () => { calendarReminders.background(); saveReminderTime(editingReminderTime()?.element); flushAllText(); saveLocal(); notes.autosave(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { calendarReminders.background(); saveReminderTime(editingReminderTime()?.element); flushAllText(); saveLocal(); notes.autosave(); }
  else { wakeVoice(); opening.reconcile(); opening.show(); void calendarReminders.open(); if (!state.loading && !state.booting) workspace.tick(); syncWorkspaceView(); refresh(); }
});
window.addEventListener('pageshow', event => { if (event.persisted) { wakeVoice(); opening.reconcile(); opening.show(); void calendarReminders.open(); } });
window.addEventListener('storage', opening.onStorage);
window.addEventListener('storage', workspace.onStorage);
setInterval(() => {
  if (today() !== lastDate) { flushAllText(); state.selectedDate = null; lastDate = today(); render(); }
  if (document.visibilityState === 'visible') { syncWorkspaceView(); refresh(); }
}, 60000);
let lastDate = today();
wakeVoice();
boot();
