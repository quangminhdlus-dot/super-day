export const DEFAULT_ZONE = 'Asia/Ho_Chi_Minh';
export function localDate(now = new Date(), zone = DEFAULT_ZONE) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
export function shiftDate(date, n) { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
export function dateLabel(date, options = {}) { return new Intl.DateTimeFormat('vi-VN', { timeZone: 'UTC', day: 'numeric', month: 'long', ...options }).format(new Date(date + 'T12:00:00Z')); }
export function daysBetween(from, to) { const utc = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)); return Math.round((utc(to) - utc(from)) / 86400000); }
export function relativeDayLabel(date, today) {
  const n = daysBetween(today, date), abs = Math.abs(n);
  if (n === 0) return 'Hôm nay';
  if (n === -1) return 'Hôm qua';
  if (n === 1) return 'Ngày mai';
  const span = abs % 7 === 0 && abs <= 28 ? `${abs / 7} tuần` : `${abs} ngày`;
  return n < 0 ? `${span} trước` : `${span} nữa`;
}
export function weekDates(date) { const day = new Date(date + 'T12:00:00Z').getUTCDay(); const start = shiftDate(date, -(day === 0 ? 6 : day - 1)); return Array.from({ length: 7 }, (_, i) => shiftDate(start, i)); }
export function monthDates(date) { const first = date.slice(0, 7) + '-01'; const days = new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7), 0)).getUTCDate(); return Array.from({ length: days }, (_, i) => shiftDate(first, i)); }
export function stats(tasks) { const done = tasks.filter(t => t.completed).length; return { total: tasks.length, done, remaining: tasks.length - done, rate: tasks.length ? Math.round(done / tasks.length * 100) : 0 }; }
// "1 + 2" (SPEC P1.10): the main report counts only Việc số 1 (slot 1), one per planned day.
export function firstTaskStats(tasks) {
  const firsts = tasks.filter(t => t.slot === 1), done = firsts.filter(t => t.completed).length;
  return { planned: firsts.length, done, remaining: firsts.length - done, rate: firsts.length ? Math.round(done / firsts.length * 100) : 0 };
}
export function smallTaskStats(tasks) { return stats(tasks.filter(t => t.slot !== 1)); }
// Việc số 1 keeps slot 1 when it is carried; a small task fills a small slot first.
export function carrySlot(tasks, date, fromSlot) {
  const order = fromSlot === 1 ? [1, 2, 3] : [2, 3, 1];
  return order.find(slot => !tasks.some(t => t.date === date && t.slot === slot));
}
// Nếp sống (SPEC P1.1, P1.2). Days use ISO numbering: 1 = thứ Hai … 7 = Chủ nhật.
export const WEEKDAYS = Object.freeze([[1, 'T2'], [2, 'T3'], [3, 'T4'], [4, 'T5'], [5, 'T6'], [6, 'T7'], [7, 'CN']]);
export const ZONES = Object.freeze(['slot', 'foundation', 'queue']);
export function defaultLifestyle() { return { max_slots: 3, wake_time: null, graduation_score: 5.5, graduation_days_per_week: 5, label_forming_from: 3, label_near_from: 5.5 }; }
export function isoWeekday(date) { const day = new Date(date + 'T12:00:00Z').getUTCDay(); return day === 0 ? 7 : day; }
export function scheduledOn(habit, date) { return (habit.days || []).includes(isoWeekday(date)); }
export function daysLabel(days = []) {
  const set = [...new Set(days)].sort((a, b) => a - b);
  if (set.length === 7) return 'Hằng ngày';
  if (set.join() === '1,2,3,4,5') return 'Thứ 2 đến thứ 6';
  if (set.join() === '6,7') return 'Cuối tuần';
  return set.map(day => WEEKDAYS[day - 1][1]).join(', ');
}
export function habitsIn(data, zone) { return (data.habits || []).filter(h => h.zone === zone).sort((a, b) => a.position - b.position || String(a.created_at || '').localeCompare(String(b.created_at || ''))); }
// Accounts and devices cached before đợt 3 have no Nếp sống fields yet.
export function normalizeData(data) {
  data.habits ||= [];
  data.habitLogs ||= [];
  data.lifestyle = { ...defaultLifestyle(), ...(data.lifestyle || {}) };
  return data;
}
// Đợt A: tích mỗi ngày. Bản nhỏ nhất và "giữ được" đều tính là đạt (SPEC P1.3).
export const DONE_STATUSES = Object.freeze(['full', 'tiny', 'kept']);
export function habitLog(data, habitId, date) { return (data.habitLogs || []).find(l => l.habit_id === habitId && l.date === date) || null; }
// Tỉ lệ tuần (SPEC P1.4): mẫu số là số ngày có lịch từ thứ Hai đến hôm qua, cộng hôm nay nếu đã tích,
// và chỉ tính từ ngày thói quen vào khe. Không dùng chuỗi ngày liên tục.
export function weekRate(data, habit, date) {
  const start = shiftDate(date, -(isoWeekday(date) - 1));
  let planned = 0, done = 0;
  for (let day = start; day <= date; day = shiftDate(day, 1)) {
    if (!scheduledOn(habit, day) || (habit.slot_started_on && day < habit.slot_started_on)) continue;
    const log = habitLog(data, habit.id, day);
    if (day === date && !log) continue;
    planned += 1; if (log && DONE_STATUSES.includes(log.status)) done += 1;
  }
  return { done, planned };
}
export function outstanding(tasks) { const parents = new Set(tasks.map(t => t.previous_task_id).filter(Boolean)); return tasks.filter(t => !t.completed && !t.carry_canceled && !parents.has(t.id)); }
export function blankData() { return { profile: { display_name: '', timezone: DEFAULT_ZONE }, days: [], tasks: [], habits: [], habitLogs: [], lifestyle: defaultLifestyle(), reminders: [{ kind: 'morning', time: '06:00', enabled: true }, { kind: 'noon', time: '13:00', enabled: true }, { kind: 'evening', time: '20:30', enabled: true }] }; }
export function demoData(today = localDate()) {
  const data = blankData(); data.profile.display_name = 'bạn';
  const titles = ['Hoàn thành bản đề xuất đang ấp ủ', 'Dành 30 phút đọc sách', 'Đi bộ và trò chuyện cùng người thân'];
  data.tasks = titles.map((title, i) => ({ id: `demo-today-${i}`, date: today, slot: i + 1, title, completed: i === 0, carry_count: 0, reason: '', previous_task_id: null,
    if_then: i === 0 ? 'Nếu 9 giờ chưa bắt đầu thì làm ngay 10 phút đầu tiên' : '', remind_time: i === 1 ? '20:30:00' : null }));
  for (let i = 1; i <= 10; i++) {
    const date = shiftDate(today, -i);
    if (i === 3 || i === 7) continue;
    data.days.push({ date, reflection: i === 1 ? 'Một buổi chiều chậm rãi. Mình nhận ra rằng dành trọn sự chú ý cho một việc cũng là một cách tiến về phía trước.' : '', closed_at: null });
    for (let slot = 1; slot <= (i % 3 === 0 ? 2 : 3); slot++) data.tasks.push({ id: `demo-${i}-${slot}`, date, slot, title: ['Viết ra ý tưởng cho dự án mới', 'Vận động 30 phút', 'Dành thời gian cho gia đình'][slot - 1], completed: slot !== 3 || i % 2 === 0, carry_count: 0, reason: '', previous_task_id: null });
  }
  const parent = data.tasks.find(t => t.date === shiftDate(today, -2) && t.slot === 3);
  const child = data.tasks.find(t => t.date === shiftDate(today, -1) && t.slot === 3);
  data.habits = [
    { id: 'demo-habit-1', name: 'Vận động 30 phút', kind: 'build', zone: 'slot', position: 0, cue: 'Sau khi đánh răng buổi tối thì thay đồ tập', full_version: '30 phút chạy chậm hoặc tập cơ', tiny_version: 'Đi bộ nhanh 10 phút', reward: 'Chỉ nghe nhạc yêu thích khi tập', why: 'Khỏe để đi đường dài', days: [1, 2, 3, 4, 5], slot_started_on: shiftDate(today, -12) },
    { id: 'demo-habit-2', name: 'Điện thoại ngủ ngoài phòng', kind: 'break', zone: 'slot', position: 1, cue: '21:00, cắm sạc ở phòng khách', full_version: 'Điện thoại nằm ngoài phòng ngủ cả đêm', tiny_version: 'Úp điện thoại xa giường', reward: 'Một cuốn sách giấy cạnh giường', why: 'Ngủ sâu để sáng dậy khỏe', days: [1, 2, 3, 4, 5, 6, 7], slot_started_on: shiftDate(today, -5) },
    { id: 'demo-habit-3', name: 'Cốc nước ấm buổi sáng', kind: 'build', zone: 'foundation', position: 0, cue: 'Ngay khi rời giường', full_version: '300 đến 500 ml nước ấm', tiny_version: 'Vài ngụm nước', reward: '', why: '', days: [1, 2, 3, 4, 5, 6, 7], slot_started_on: null },
    { id: 'demo-habit-4', name: 'Học tiếng Anh', kind: 'build', zone: 'queue', position: 0, cue: '', full_version: '', tiny_version: '', reward: '', why: '', days: [1, 2, 3, 4, 5, 6, 7], slot_started_on: null },
    { id: 'demo-habit-5', name: 'Viết Việc số 1 cho ngày mai', kind: 'build', zone: 'queue', position: 1, cue: 'Sau khi khép lại ngày', full_version: '', tiny_version: '', reward: '', why: '', days: [1, 2, 3, 4, 5, 6, 7], slot_started_on: null },
  ];
  // Vài lần tích mẫu từ thứ Hai tuần này đến hôm qua, để bản trải nghiệm hiện được tỉ lệ tuần.
  data.habitLogs = [];
  for (let day = shiftDate(today, -(isoWeekday(today) - 1)); day < today; day = shiftDate(day, 1)) {
    for (const habit of data.habits.filter(h => h.zone === 'slot' && scheduledOn(h, day))) {
      const status = habit.kind === 'break' ? (isoWeekday(day) === 3 ? 'lapsed' : 'kept') : (isoWeekday(day) === 2 ? 'tiny' : 'full');
      data.habitLogs.push({ habit_id: habit.id, date: day, status });
    }
  }
  if (parent && child) { parent.completed = false; child.title = parent.title; child.previous_task_id = parent.id; child.carry_count = 1; data.tasks[2].title = parent.title; data.tasks[2].previous_task_id = child.id; data.tasks[2].carry_count = 2; }
  return data;
}
// Same optimistic rules in demo and the account-specific outbox; the database validates every real mutation.
export function applyMutation(data, op) {
  const p = op.payload;
  if (op.kind === 'task') {
    let t = data.tasks.find(x => x.date === p.date && x.slot === p.slot);
    if (!t) { t = { id: p.id, date: p.date, slot: p.slot, title: '', completed: false, carry_count: 0, reason: '', if_then: '', remind_time: null, previous_task_id: null }; data.tasks.push(t); }
    Object.assign(t, p.patch);
    if (!t.title.trim()) data.tasks = data.tasks.filter(x => x !== t);
  } else if (op.kind === 'delete-task') {
    const task = data.tasks.find(item => item.id === p.id);
    const previous = task?.previous_task_id && data.tasks.find(item => item.id === task.previous_task_id);
    if (previous) previous.carry_canceled = true;
    data.tasks = data.tasks.filter(task => task.id !== p.id);
  } else if (op.kind === 'day') {
    let d = data.days.find(x => x.date === p.date); if (!d) { d = { date: p.date, reflection: '', closed_at: null }; data.days.push(d); } Object.assign(d, p.patch);
  } else if (op.kind === 'habit') {
    normalizeData(data);
    let habit = data.habits.find(h => h.id === p.id);
    const patch = { ...p.patch };
    if (!habit) {
      const zone = patch.zone || 'queue';
      habit = { id: p.id, name: '', kind: 'build', zone, position: habitsIn(data, zone).length, cue: '', full_version: '', tiny_version: '', reward: '', why: '', days: [1, 2, 3, 4, 5, 6, 7], slot_started_on: null };
      data.habits.push(habit);
    } else if (patch.zone && patch.zone !== habit.zone && patch.position === undefined) patch.position = habitsIn(data, patch.zone).reduce((max, h) => Math.max(max, h.position + 1), 0);
    if (patch.zone === 'slot' && habit.zone !== 'slot' && patch.slot_started_on === undefined) patch.slot_started_on = p.today || localDate();
    if (patch.days) patch.days = [...new Set(patch.days.map(Number))].sort((a, b) => a - b);
    Object.assign(habit, patch);
  } else if (op.kind === 'habit-delete') {
    normalizeData(data); data.habits = data.habits.filter(h => h.id !== p.id); data.habitLogs = data.habitLogs.filter(l => l.habit_id !== p.id);
  } else if (op.kind === 'habit-log') {
    normalizeData(data);
    data.habitLogs = data.habitLogs.filter(l => !(l.habit_id === p.habit_id && l.date === p.date));
    if (p.status) data.habitLogs.push({ habit_id: p.habit_id, date: p.date, status: p.status });
  } else if (op.kind === 'habit-order') {
    normalizeData(data); p.ids.forEach((id, index) => { const habit = data.habits.find(h => h.id === id && h.zone === p.zone); if (habit) habit.position = index; });
  } else if (op.kind === 'lifestyle') {
    normalizeData(data); Object.assign(data.lifestyle, p.patch);
  } else if (op.kind === 'profile') Object.assign(data.profile, p.patch);
  else if (op.kind === 'reminder') Object.assign(data.reminders.find(x => x.kind === p.kind), p.patch);
}
