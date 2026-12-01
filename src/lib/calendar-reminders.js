import { dateLabel, localDate } from './domain.js';

const hour = 60 * 60 * 1000;

export const calendarReminderKey = event =>
  JSON.stringify([event.id, event.reminderVersion || [event.date, event.time, event.timezone]]);

function localStart(event, zone) {
  const wallTime = Date.parse(event.date + 'T' + event.time + ':00Z');
  if (!Number.isFinite(wallTime)) return NaN;
  const format = new Intl.DateTimeFormat('sv-SE', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  const wallAt = instant => Date.parse(format.format(instant).replace(' ', 'T') + 'Z');
  // A demo event has no server timestamp. Try the offsets on both sides
  // of a possible DST change, ignoring local times skipped by that change.
  return Math.max(...[-24, 0, 24].map(hours => {
    const sample = wallTime + hours * hour;
    return wallTime - (wallAt(sample) - sample);
  }).filter(instant => wallAt(instant) === wallTime));
}

export function calendarReminderGroups(events, { now, zone, demo }) {
  const day = localDate(new Date(now), zone);
  const clock = new Intl.DateTimeFormat('vi-VN', {
    timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const daily = [], upcoming = [];
  let nextCheck = Infinity;

  for (const event of events) {
    if (event.removed || event.upcomingSeen || (!demo && !event.reminderVersion)) continue;
    const start = event.time
      ? (event.startAt ? Date.parse(event.startAt) : demo ? localStart(event, event.timezone || zone) : NaN)
      : NaN;
    const timed = Number.isFinite(start);
    const date = timed ? localDate(new Date(start), zone) : event.date;
    const time = timed ? clock.format(start) : event.time;
    const item = { ...event, date, time, start, key: calendarReminderKey(event) };
    if (timed && now >= start - hour && now < start) {
      upcoming.push(item);
      nextCheck = Math.min(nextCheck, start);
    } else {
      if (timed && now < start - hour) nextCheck = Math.min(nextCheck, start - hour);
      if (date === day && event.dailySeenOn !== day) daily.push(item);
    }
  }

  daily.sort((a, b) => (a.time || '24:00').localeCompare(b.time || '24:00') || a.id.localeCompare(b.id));
  upcoming.sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
  return { daily, upcoming, day, nextCheck };
}

export function createCalendarReminders({ getContext, sync, confirm, host, icon, e, toast }) {
  let foreground, timer, groups, pending;
  const dismissed = { daily: new Set(), upcoming: new Set() };

  function background() {
    foreground = null;
    clearTimeout(timer);
  }

  async function open() {
    const context = getContext();
    if (!context || document.hidden || foreground?.account === context.account) return;
    if (pending?.account !== context.account) pending = null;
    const opening = { account: context.account, ready: context.demo || !navigator.onLine };
    foreground = opening;
    dismissed.daily.clear();
    dismissed.upcoming.clear();
    paint();
    if (!opening.ready) {
      await sync();
      if (foreground !== opening) return;
      opening.ready = true;
      paint();
    }
  }

  function card(kind, title, items) {
    const button = (action, label, image) => `<button type="button" class="icon-button" data-calendar-reminder="${kind}" data-reminder-action="${action}" aria-label="${label}" title="${label}" ${pending ? 'disabled' : ''}>${icon(image)}</button>`;
    const scope = kind === 'daily' ? 'lịch hôm nay' : 'nhắc lịch sắp diễn ra';
    return `<section class="calendar-reminder panel" aria-labelledby="calendar-reminder-${kind}">
      <div class="calendar-reminder-heading">
        <h2 id="calendar-reminder-${kind}">${icon(kind === 'daily' ? 'calendar' : 'bell')}${title}</h2>
        <div class="calendar-reminder-actions">
          ${button('dismiss', 'Đóng ' + scope, 'close')}
          ${button('confirm', 'Xác nhận ' + scope, 'check')}
        </div>
      </div>
      <ul>${items.map(item => `<li><strong>${e(item.title)}</strong>
        <div class="calendar-reminder-time">${e(item.time || 'Cả ngày')} · <time datetime="${e(item.date)}">${e(dateLabel(item.date, { year: 'numeric' }))}</time></div>
        ${item.location ? `<div>${e(item.location)}</div>` : ''}
        ${item.note ? `<p>${e(item.note)}</p>` : ''}</li>`).join('')}</ul>
    </section>`;
  }

  function paint() {
    clearTimeout(timer);
    const element = host();
    const context = getContext();
    groups = null;
    let html = '';
    if (context && foreground?.ready && foreground.account === context.account && !document.hidden) {
      const now = Date.now();
      const { daily, upcoming, day, nextCheck } = calendarReminderGroups(context.events, { ...context, now });
      groups = {
        day,
        daily: context.today ? daily.filter(item => !dismissed.daily.has(item.key + day)) : [],
        upcoming: upcoming.filter(item => !dismissed.upcoming.has(item.key)),
      };
      if (!context.covered) {
        if (groups.upcoming.length) html += card('upcoming', 'Sắp diễn ra', groups.upcoming);
        if (groups.daily.length) html += card('daily', 'Lịch hôm nay', groups.daily);
      }
      if (Number.isFinite(nextCheck)) timer = setTimeout(paint, Math.min(nextCheck - now, 2147483647));
    }
    if (element && html !== element.reminderMarkup) {
      element.innerHTML = html;
      element.reminderMarkup = html;
    }
  }

  async function handle(button) {
    const { calendarReminder: kind, reminderAction: action } = button.dataset;
    const items = groups?.[kind];
    if (!items?.length || pending) return;
    const day = kind === 'daily' ? groups.day : null;
    if (action === 'dismiss') {
      for (const item of items) dismissed[kind].add(item.key + (day || ''));
      paint();
      return;
    }
    const account = foreground.account;
    const job = { account };
    pending = job;
    paint();
    try {
      await confirm(items, day);
    } catch {
      if (getContext()?.account === account) toast('Chưa lưu được xác nhận lịch. Hãy kiểm tra kết nối rồi thử lại.');
    } finally {
      if (pending === job) pending = null;
      paint();
    }
  }

  return { open, background, paint, handle };
}
