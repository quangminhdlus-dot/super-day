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
// Ba việc ngang nhau (SPEC P1.10, 13/12/2026): a carried task keeps its own slot when free, otherwise takes the first free one.
// Slots 2 and 3 are tried first for a task from slot 2 or 3 because only those slots may carry a reminder.
export function carrySlot(tasks, date, fromSlot) {
  const order = fromSlot === 1 ? [1, 2, 3] : [2, 3, 1];
  return order.find(slot => !tasks.some(t => t.date === date && t.slot === slot));
}
// Nếp sống (SPEC P1.1, P1.2). Days use ISO numbering: 1 = thứ Hai … 7 = Chủ nhật.
export const WEEKDAYS = Object.freeze([[1, 'T2'], [2, 'T3'], [3, 'T4'], [4, 'T5'], [5, 'T6'], [6, 'T7'], [7, 'CN']]);
export const ZONES = Object.freeze(['slot', 'foundation', 'queue']);
export function defaultLifestyle() { return { max_slots: 3, max_hard: 2, wake_time: null, graduation_score: 5.5, graduation_days_per_week: 5, label_forming_from: 3, label_near_from: 5.5 }; }
export function isoWeekday(date) { const day = new Date(date + 'T12:00:00Z').getUTCDay(); return day === 0 ? 7 : day; }
export function scheduledOn(habit, date) { return (habit.days || []).includes(isoWeekday(date)); }
export function daysLabel(days = []) {
  const set = [...new Set(days)].sort((a, b) => a - b);
  if (set.length === 7) return 'Hằng ngày';
  if (set.join() === '1,2,3,4,5') return 'Thứ 2 đến thứ 6';
  if (set.join() === '6,7') return 'Cuối tuần';
  return set.map(day => WEEKDAYS[day - 1][1]).join(', ');
}
// Lát 1 Nhịp sống (hướng A1, 13/12/2026): ba buổi trong ngày, việc sau nối việc trước.
export const PARTS = Object.freeze([['morning', 'Sáng'], ['day', 'Trong ngày'], ['evening', 'Tối']]);
const PART_KEYS = PARTS.map(([key]) => key);
// Thói quen lưu trước lát 1 chưa có buổi: đoán theo tên bộ mẫu, giống migration 20261213033305.
const PART_BY_NAME = { 'Nhịp ngủ và dậy': ['morning', 0], 'Cốc nước ấm buổi sáng': ['morning', 1], 'Ngủ trưa 20 phút': ['day', 10], 'Vận động 30 phút': ['day', 11], 'Viết Việc số 1 cho ngày mai': ['evening', 20], 'Viết ba việc cho ngày mai': ['evening', 20], 'Học tiếng Anh': ['evening', 21], 'Thiền tử tế với chính mình': ['evening', 21], 'Tắm nước ấm trước khi ngủ': ['evening', 22], 'Điện thoại ngủ ngoài phòng': ['evening', 23] };
export function habitsIn(data, zone) { return (data.habits || []).filter(h => h.zone === zone).sort((a, b) => a.position - b.position || String(a.created_at || '').localeCompare(String(b.created_at || ''))); }
// Accounts and devices cached before đợt 3 have no Nếp sống fields yet.
export function normalizeData(data) {
  data.habits ||= [];
  data.habitLogs ||= [];
  data.habitReviews ||= [];
  for (const habit of data.habits) {
    const guess = PART_BY_NAME[habit.name];
    if (!PART_KEYS.includes(habit.part_of_day)) habit.part_of_day = guess?.[0] || 'day';
    if (!Number.isInteger(habit.day_order)) habit.day_order = guess?.[1] ?? 0;
  }
  data.lifestyle = { ...defaultLifestyle(), ...(data.lifestyle || {}) };
  return data;
}
// Hôm nay mới (anh chốt 13/12/2026 14:00): thói quen có độ khó Dễ, Vừa, Khó thay cho chữ "khe" và "việc nhẹ".
// Bên trong vẫn giữ bốn vùng: Khó và Vừa đang rèn nằm ở 'slot' (tối đa max_slots), Dễ đang rèn ở 'rhythm',
// Nhịp sống là 'foundation', Chờ là 'queue'. Nhờ vậy dữ liệu cũ không phải chuyển chỗ.
export const DIFFICULTIES = Object.freeze([[1, 'Dễ'], [2, 'Vừa'], [3, 'Khó']]);
export const TARGET_DAYS = Object.freeze({ 1: 30, 2: 66, 3: 100 });
const DIFFICULTY_BY_NAME = { 'Nhịp ngủ và dậy': 3, 'Vận động 30 phút': 3, 'Học tiếng Anh': 3, 'Điện thoại ngủ ngoài phòng': 2 };
export function difficultyOf(habit) {
  if ([1, 2, 3].includes(Number(habit?.difficulty))) return Number(habit.difficulty);
  return DIFFICULTY_BY_NAME[habit?.name] || (habit?.zone === 'slot' ? 3 : habit?.zone === 'rhythm' ? 1 : 2);
}
export function difficultyLabel(habit) { return DIFFICULTIES[difficultyOf(habit) - 1][1]; }
export function targetDays(habit) { return Number(habit?.target_days) || TARGET_DAYS[difficultyOf(habit)]; }
export const ACTIVE_ZONES = Object.freeze(['slot', 'rhythm']);
export function isTraining(habit) { return ACTIVE_ZONES.includes(habit?.zone); }
export function trainingZone(difficulty) { return Number(difficulty) >= 2 ? 'slot' : 'rhythm'; }
export function trainingStart(habit) { return habit?.slot_started_on || (habit?.created_at ? localDate(new Date(habit.created_at)) : null); }
// Ngày thứ mấy trên mốc: đếm theo ngày lịch từ ngày bắt đầu rèn, lỡ ngày không đếm lại.
export function trainingDay(habit, date) { const start = trainingStart(habit); return start ? Math.max(1, daysBetween(start, date) + 1) : 1; }
export function trainingCounts(data) {
  const active = (data.habits || []).filter(isTraining);
  return { hard: active.filter(h => difficultyOf(h) === 3).length, heavy: active.filter(h => h.zone === 'slot').length, total: active.length };
}

// Đợt A: tích mỗi ngày. Bản nhỏ nhất và "giữ được" đều tính là đạt (SPEC P1.3).
export const DONE_STATUSES = Object.freeze(['full', 'tiny', 'kept']);
export function habitLog(data, habitId, date) { return (data.habitLogs || []).find(l => l.habit_id === habitId && l.date === date) || null; }
// Tỉ lệ tuần (SPEC P1.4): mẫu số là số ngày có lịch từ thứ Hai đến hôm qua, cộng hôm nay nếu đã tích,
// và chỉ tính từ ngày thói quen vào khe. Không dùng chuỗi ngày liên tục.
export function weekRate(data, habit, date) {
  const start = shiftDate(date, -(isoWeekday(date) - 1));
  // Chỉ đếm từ ngày bắt đầu: ngày vào khe, hoặc ngày tạo với việc nhẹ và nền (không tính ngày chưa có việc thành ngày lỡ).
  const since = habit.slot_started_on || (habit.created_at ? localDate(new Date(habit.created_at)) : null);
  let planned = 0, done = 0;
  for (let day = start; day <= date; day = shiftDate(day, 1)) {
    if (!scheduledOn(habit, day) || (since && day < since)) continue;
    const log = habitLog(data, habit.id, day);
    if (day === date && !log) continue;
    planned += 1; if (log && DONE_STATUSES.includes(log.status)) done += 1;
  }
  return { done, planned };
}
// Lát 2 (anh duyệt 13/12/2026): ba mức có điểm. Mức 1 = bản nhỏ nhất (status tiny), mức 2 và 3 lưu status full.
// Lần tích cũ không có mức: Đủ hiểu là mức 3, Nhỏ là mức 1. Việc Dễ tích một chạm và thói quen kiểu bỏ "Giữ được" đều đủ 3 điểm.
export const LEVEL_STATUS = Object.freeze({ 1: 'tiny', 2: 'full', 3: 'full' });
export function logLevel(log) {
  if (!log) return 0;
  if ([1, 2, 3].includes(Number(log.level))) return Number(log.level);
  return log.status === 'full' || log.status === 'kept' ? 3 : log.status === 'tiny' ? 1 : 0;
}
// Điểm hôm nay chỉ đếm thói quen rèn luyện có lịch hôm nay; Nhịp sống không tính điểm. Điểm không cộng dồn (Mazeas 2022).
export function dayPoints(data, date) {
  let points = 0, max = 0, done = 0, due = 0;
  for (const habit of (data.habits || []).filter(h => isTraining(h) && scheduledOn(h, date))) {
    const log = habitLog(data, habit.id, date), level = habit.zone === 'rhythm' ? (log?.status === 'full' || log?.status === 'kept' ? 3 : 0) : logLevel(log);
    max += 3; due += 1; points += level; if (level > 0) done += 1;
  }
  return { points, max, done, due };
}
// Bốn câu mức tự động (SRBAI, Gardner 2012), mỗi câu 1 đến 7.
export const SRBAI = Object.freeze(['Việc này là việc tôi làm một cách tự động.', 'Việc này là việc tôi làm mà không cần cố nhớ.', 'Việc này là việc tôi làm mà không cần suy nghĩ.', 'Việc này là việc tôi bắt đầu làm trước khi kịp nhận ra mình đang làm.']);
export function srbaiScore(answers) { return Array.isArray(answers) && answers.length === 4 ? Math.round(answers.reduce((a, b) => a + Number(b), 0) / 4 * 10) / 10 : null; }
export function habitReviews(data, habitId, kind) { return (data.habitReviews || []).filter(r => r.habit_id === habitId && (!kind || r.kind === kind)).sort((a, b) => a.date.localeCompare(b.date)); }
// Rà soát tuần: mở từ 17 giờ tối Chủ nhật đến hết thứ Hai, luôn ghi vào ngày Chủ nhật của tuần đó.
export function weeklyReviewDate(date, hour) {
  const weekday = isoWeekday(date);
  if (weekday === 7 && hour >= 17) return date;
  if (weekday === 1) return shiftDate(date, -1);
  return null;
}
// Đến mốc: ngày rèn đã chạm mốc. "Rèn tiếp 30 ngày" nâng mốc nên lời mời tự ẩn; không bao giờ tự chuyển.
export function milestoneDue(habit, date) { return isTraining(habit) && trainingDay(habit, date) >= targetDays(habit); }
// Tỉ lệ 4 tuần gần nhất tính trên 7 ngày, chỉ từ ngày bắt đầu rèn (P1.7: từ 5 trên 7 trở lên).
export function fourWeekRate(data, habit, date) {
  const since = trainingStart(habit); let planned = 0, done = 0;
  for (let i = 0; i < 28; i++) {
    const day = shiftDate(date, -i);
    if (!scheduledOn(habit, day) || (since && day < since)) continue;
    planned += 1; if (DONE_STATUSES.includes(habitLog(data, habit.id, day)?.status)) done += 1;
  }
  return planned ? Math.round(done / planned * 7 * 10) / 10 : 0;
}
// Gợi ý sau rà soát tuần (P1.7): rèn luyện đạt điểm tự động từ ngưỡng hai tuần liền và tỉ lệ 4 tuần từ ngưỡng thì gợi ý sang Nhịp sống;
// Nhịp sống hai tuần liền "chưa giữ" thì gợi ý rèn lại. Chỉ gợi ý, người dùng tự bấm.
export function reviewSuggestion(data, habit, date) {
  const weekly = habitReviews(data, habit.id, 'weekly').filter(r => r.date <= date).slice(-2);
  const consecutive = weekly.length === 2 && daysBetween(weekly[0].date, weekly[1].date) === 7;
  if (!consecutive) return null;
  if (habit.zone === 'foundation') return weekly.every(r => r.kept === false) ? 'retrain' : null;
  if (!isTraining(habit)) return null;
  const s = data.lifestyle || defaultLifestyle();
  return weekly.every(r => (srbaiScore(r.answers) ?? 0) >= Number(s.graduation_score || 5.5)) && fourWeekRate(data, habit, date) >= Number(s.graduation_days_per_week || 5) ? 'graduate' : null;
}
// Lát 1: những gì khối Nhịp sống hôm nay hiện, theo buổi. Hàng chờ không hiện.
// focus = đang xây (khe), light = việc nhẹ trong nhịp, base = nền đã có (chữ mờ), rest = không đến lịch hôm nay.
const ZONE_RANK = { slot: 0, rhythm: 1, foundation: 2 };
export function rhythmDay(data, date) {
  const shown = (data.habits || []).filter(h => h.zone in ZONE_RANK)
    .sort((a, b) => (a.day_order || 0) - (b.day_order || 0) || ZONE_RANK[a.zone] - ZONE_RANK[b.zone] || a.position - b.position);
  const parts = PARTS.map(([key, label]) => ({ key, label, rows: [] }));
  let due = 0, done = 0;
  for (const habit of shown) {
    const today = scheduledOn(habit, date);
    if (!today && habit.zone === 'foundation') continue;
    const type = !today ? 'rest' : habit.zone === 'slot' ? 'focus' : habit.zone === 'rhythm' ? 'light' : 'base';
    if (type === 'focus' || type === 'light') { due += 1; if (DONE_STATUSES.includes(habitLog(data, habit.id, date)?.status)) done += 1; }
    parts[Math.max(0, PART_KEYS.indexOf(habit.part_of_day))].rows.push({ habit, type });
  }
  return { parts: parts.filter(part => part.rows.length), due, done, light: parts.reduce((n, part) => n + part.rows.filter(r => r.type === 'light').length, 0) };
}
export function outstanding(tasks) { const parents = new Set(tasks.map(t => t.previous_task_id).filter(Boolean)); return tasks.filter(t => !t.completed && !t.carry_canceled && !parents.has(t.id)); }
export function blankData() { return { profile: { display_name: '', timezone: DEFAULT_ZONE }, days: [], tasks: [], habits: [], habitLogs: [], habitReviews: [], lifestyle: defaultLifestyle(), reminders: [{ kind: 'morning', time: '06:00', enabled: true }, { kind: 'noon', time: '13:00', enabled: true }, { kind: 'evening', time: '20:30', enabled: true }] }; }
export function demoData(today = localDate()) {
  const data = blankData(); data.profile.display_name = 'bạn';
  const titles = ['Hoàn thành bản đề xuất đang ấp ủ', 'Dành 30 phút đọc sách', 'Đi bộ và trò chuyện cùng người thân'];
  data.tasks = titles.map((title, i) => ({ id: `demo-today-${i}`, date: today, slot: i + 1, title, completed: i === 0, carry_count: 0, reason: '', previous_task_id: null,
    if_then: '', remind_time: i === 1 ? '20:30:00' : null }));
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
    { id: 'demo-habit-6', name: 'Hơi thở tỏa sáng 5 phút', kind: 'build', zone: 'rhythm', position: 0, cue: 'Sau khi uống cốc nước ấm', full_version: 'Ba vòng thở, khoảng 5 phút', tiny_version: '', reward: '', why: '', days: [1, 2, 3, 4, 5, 6, 7], slot_started_on: null, created_at: `${shiftDate(today, -1)}T06:00:00+07:00`, part_of_day: 'morning', day_order: 2 },
    { id: 'demo-habit-4', name: 'Học tiếng Anh', kind: 'build', zone: 'queue', position: 0, cue: '', full_version: '', tiny_version: '', reward: '', why: '', days: [1, 2, 3, 4, 5, 6, 7], slot_started_on: null },
    { id: 'demo-habit-5', name: 'Viết ba việc cho ngày mai', kind: 'build', zone: 'queue', position: 1, cue: 'Sau khi khép lại ngày', full_version: '', tiny_version: '', reward: '', why: '', days: [1, 2, 3, 4, 5, 6, 7], slot_started_on: null },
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
  return normalizeData(data);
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
      habit = { id: p.id, name: '', kind: 'build', zone, position: habitsIn(data, zone).length, cue: '', full_version: '', tiny_version: '', reward: '', why: '', days: [1, 2, 3, 4, 5, 6, 7], slot_started_on: null, created_at: new Date().toISOString(), part_of_day: 'day', day_order: data.habits.reduce((max, h) => Math.max(max, (h.day_order || 0) + 1), 0) };
      data.habits.push(habit);
    } else if (patch.zone && patch.zone !== habit.zone && patch.position === undefined) patch.position = habitsIn(data, patch.zone).reduce((max, h) => Math.max(max, h.position + 1), 0);
    // Bắt đầu một lần rèn mới khi đưa ra Hôm nay từ Chờ hoặc Nhịp sống; đổi giữa Dễ và Vừa, Khó không đếm lại.
    if (ACTIVE_ZONES.includes(patch.zone) && !ACTIVE_ZONES.includes(habit.zone) && patch.slot_started_on === undefined) patch.slot_started_on = p.today || localDate();
    if (patch.days) patch.days = [...new Set(patch.days.map(Number))].sort((a, b) => a - b);
    Object.assign(habit, patch);
  } else if (op.kind === 'habit-delete') {
    normalizeData(data); data.habits = data.habits.filter(h => h.id !== p.id); data.habitLogs = data.habitLogs.filter(l => l.habit_id !== p.id); data.habitReviews = data.habitReviews.filter(r => r.habit_id !== p.id);
  } else if (op.kind === 'habit-log') {
    normalizeData(data);
    data.habitLogs = data.habitLogs.filter(l => !(l.habit_id === p.habit_id && l.date === p.date));
    if (p.status) data.habitLogs.push({ habit_id: p.habit_id, date: p.date, status: p.status, ...(p.level ? { level: p.level } : {}) });
  } else if (op.kind === 'habit-review') {
    normalizeData(data);
    data.habitReviews = data.habitReviews.filter(r => !(r.habit_id === p.habit_id && r.date === p.date && r.kind === p.kind));
    data.habitReviews.push({ habit_id: p.habit_id, date: p.date, kind: p.kind, answers: p.answers || null, kept: typeof p.kept === 'boolean' ? p.kept : null });
  } else if (op.kind === 'habit-order') {
    normalizeData(data); p.ids.forEach((id, index) => { const habit = data.habits.find(h => h.id === id && h.zone === p.zone); if (habit) habit.position = index; });
  } else if (op.kind === 'lifestyle') {
    normalizeData(data); Object.assign(data.lifestyle, p.patch);
  } else if (op.kind === 'profile') Object.assign(data.profile, p.patch);
  else if (op.kind === 'reminder') Object.assign(data.reminders.find(x => x.kind === p.kind), p.patch);
}
