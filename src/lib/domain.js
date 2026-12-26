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
  data.notes ||= [];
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
// Lát A (anh duyệt 14/12/2026 5:51): mỗi thói quen rèn luyện chấm điểm 1 đến 10 mỗi ngày; dưới 5 bắt buộc lý do.
// Dòng nghĩa: 1 là không làm, 5 là làm bản nhỏ, 10 là trọn vẹn. Lần tích cũ quy đổi theo đúng dòng nghĩa đó
// (giống migration 20261213231156): Mức 1 hoặc Nhỏ thành 5, Mức 2 thành 7, Mức 3 hoặc Đủ hoặc Giữ thành 10, Lỡ hoặc Chưa thành 1.
export const REASONS = Object.freeze(['Thiếu thời gian', 'Mệt, thiếu ngủ', 'Quên', 'Lịch thay đổi', 'Ốm, đau', 'Không muốn làm', 'Đi xa', 'Khác']);
export const LOW_SCORE = 5;
export function logScore(log) {
  if (!log) return null;
  const score = Number(log.score);
  if (Number.isInteger(score) && score >= 1 && score <= 10) return score;
  const level = Number(log.level);
  if (level === 1) return 5; if (level === 2) return 7; if (level === 3) return 10;
  return { tiny: 5, full: 10, kept: 10, missed: 1, lapsed: 1 }[log.status] ?? null;
}
// Trạng thái suy ra từ điểm, để tỉ lệ tuần và nhắc nhở cũ vẫn đúng. Máy chủ suy ra giống hệt.
export function scoreStatus(kind, score) {
  if (kind === 'break') return score >= LOW_SCORE ? 'kept' : 'lapsed';
  return score >= 7 ? 'full' : score >= LOW_SCORE ? 'tiny' : 'missed';
}
export function hasReason(log) { return Boolean((log?.reason_tags || []).length || String(log?.note || '').trim()); }
const avg = list => list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length * 10) / 10 : null;
// Điểm hôm nay = trung bình điểm các thói quen rèn luyện có lịch hôm nay đã chấm. Nhịp sống không chấm điểm.
export function dayScore(data, date) {
  const due = (data.habits || []).filter(h => isTraining(h) && scheduledOn(h, date) && (!trainingStart(h) || trainingStart(h) <= date));
  const scores = due.map(h => logScore(habitLog(data, h.id, date))).filter(n => n !== null);
  return { avg: avg(scores), scored: scores.length, due: due.length };
}
// Điểm trung bình của một thói quen trong khoảng ngày [from, to].
export function habitAverage(data, habit, from, to) {
  const scores = [];
  for (let day = from; day <= to; day = shiftDate(day, 1)) { const n = logScore(habitLog(data, habit.id, day)); if (n !== null) scores.push(n); }
  return avg(scores);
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
// Nhịp sống hai tuần liền "chưa giữ" thì gợi ý rèn lại (P2.1). Chỉ gợi ý, người dùng tự bấm.
export function reviewSuggestion(data, habit, date) {
  if (habit.zone !== 'foundation') return null;
  // Mỗi tuần lấy câu trả lời mới nhất (Hành trình ghi ngày trả lời, không phải luôn là Chủ nhật).
  const byWeek = new Map();
  for (const r of habitReviews(data, habit.id, 'weekly')) if (r.date <= date && typeof r.kept === 'boolean') byWeek.set(weekDates(r.date)[0], r);
  const weekly = [...byWeek.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-2);
  return weekly.length === 2 && daysBetween(weekly[0][0], weekly[1][0]) === 7 && weekly.every(([, r]) => r.kept === false) ? 'retrain' : null;
}
// Tổng kết tuần (lát A, anh duyệt 14/12/2026): tự tìm quy luật trong điểm và lý do, tối đa bốn gợi ý.
// Các ngưỡng là thiết kế ban đầu, chưa có nghiên cứu đặt đúng các con số này; chỉnh sau vài tuần dùng thật.
export const WEEKDAY_NAMES = Object.freeze(['thứ Hai', 'thứ Ba', 'thứ Tư', 'thứ Năm', 'thứ Sáu', 'thứ Bảy', 'Chủ nhật']);
const REASON_ADVICE = {
  'Thiếu thời gian': 'Thử dời sang buổi khác vào những ngày này, hoặc đặt bản 10 phút làm mức đạt cho ngày bận.',
  'Mệt, thiếu ngủ': 'Giấc ngủ đang kéo việc này xuống. Giữ giờ ngủ trước, và cho phép bản nhỏ vào ngày mệt.',
  'Quên': 'Gắn việc này ngay sau một việc bạn đã làm hằng ngày, hoặc đặt nhắc đúng giờ.',
  'Lịch thay đổi': 'Viết sẵn phương án dự phòng: nếu lịch đổi thì làm bản nhỏ ở đâu, lúc nào.',
  'Ốm, đau': 'Lúc ốm thì nghỉ là đúng. Khỏe lại thì bắt đầu bằng bản nhỏ vài ngày.',
  'Không muốn làm': 'Có thể việc này đang quá sức hoặc thiếu niềm vui. Thử bản nhỏ hơn, hoặc ghép với điều bạn thích.',
  'Đi xa': 'Viết một bản dùng khi đi xa, ví dụ 10 phút ở nơi ở.',
  'Khác': 'Đọc lại ghi chú của những ngày đó để tìm điểm chung.',
};
const fmt1 = n => String(n).replace('.', ',');
export function weekSummary(data, sunday) {
  const monday = shiftDate(sunday, -6), habits = (data.habits || []).filter(isTraining).sort((a, b) => (a.day_order || 0) - (b.day_order || 0));
  const scoreOf = (h, day) => (!trainingStart(h) || trainingStart(h) <= day) ? logScore(habitLog(data, h.id, day)) : null;
  const weekAvg = (h, end) => habitAverage(data, h, shiftDate(end, -6), end);
  const allScores = (from, to) => { const out = []; for (let d = from; d <= to; d = shiftDate(d, 1)) for (const h of habits) { const n = scoreOf(h, d); if (n !== null) out.push(n); } return out; };
  let due = 0, scored = 0;
  for (let d = monday; d <= sunday; d = shiftDate(d, 1)) for (const h of habits) {
    if (!scheduledOn(h, d) || (trainingStart(h) && trainingStart(h) > d)) continue;
    due += 1; if (scoreOf(h, d) !== null) scored += 1;
  }
  const lifestyle = avg(allScores(monday, sunday)), previous = avg(allScores(shiftDate(monday, -7), shiftDate(sunday, -7)));
  const rows = habits.map(h => {
    const now = weekAvg(h, sunday), before = weekAvg(h, shiftDate(sunday, -7));
    const trend = now === null || before === null ? 'flat' : now - before >= 0.5 ? 'up' : now - before <= -0.5 ? 'down' : 'flat';
    return { habit: h, avg: now, trend };
  }).sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1));
  const tips = [];
  // 1. Lý do lặp lại từ 3 lần trong tuần.
  for (const h of habits) {
    const count = {}, days = {};
    for (let d = monday; d <= sunday; d = shiftDate(d, 1)) {
      const log = habitLog(data, h.id, d); if (!log || logScore(log) >= LOW_SCORE) continue;
      for (const tag of log.reason_tags || []) { count[tag] = (count[tag] || 0) + 1; (days[tag] ||= []).push(isoWeekday(d)); }
    }
    const top = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
    if (top && top[1] >= 3) {
      const names = [...new Set(days[top[0]])].sort((a, b) => a - b).map(n => WEEKDAY_NAMES[n - 1]);
      tips.push({ kind: 'reason', habit: h, title: `${h.name}: “${top[0]}” lặp lại ${top[1]} lần.`, text: `Rơi vào ${names.join(', ')}. ${REASON_ADVICE[top[0]] || REASON_ADVICE['Khác']}` });
    }
  }
  // 2. Đi xuống hai tuần liền.
  for (const h of habits) {
    const w0 = weekAvg(h, sunday), w1 = weekAvg(h, shiftDate(sunday, -7)), w2 = weekAvg(h, shiftDate(sunday, -14));
    if (w0 !== null && w1 !== null && w2 !== null && w2 > w1 && w1 > w0 && w0 < 7)
      tips.push({ kind: 'down', habit: h, title: `${h.name} đi xuống hai tuần liền (${fmt1(w2)}, ${fmt1(w1)}, ${fmt1(w0)}).`, text: 'Tuần tới thử hạ xuống bản nhỏ hơn, giữ được nhịp quan trọng hơn làm trọn rồi bỏ hẳn.' });
  }
  // 3. Thói quen đi cùng nhau trong 28 ngày: ngày A dưới 5 thì B thấp hơn hẳn ngày thường.
  const from28 = shiftDate(sunday, -27);
  for (const a of habits) for (const b of habits) {
    if (a === b) continue;
    const low = [], other = [];
    for (let d = from28; d <= sunday; d = shiftDate(d, 1)) { const x = scoreOf(a, d), y = scoreOf(b, d); if (x === null || y === null) continue; (x < LOW_SCORE ? low : other).push(y); }
    const mLow = avg(low), mOther = avg(other);
    if (low.length >= 2 && other.length >= 2 && mOther - mLow >= 2 && !tips.some(t => t.kind === 'pair' && t.habit === b))
      tips.push({ kind: 'pair', habit: a, title: `Những ngày ${a.name} dưới 5, ${b.name} chỉ đạt trung bình ${fmt1(mLow)}.`, text: `Ngày khác đạt ${fmt1(mOther)}. Hai việc đang đi cùng nhau, chưa chắc là nguyên nhân. Giữ ${a.name} có thể kéo cả ${b.name} lên.` });
  }
  // 4. Ngày yếu nhất trong tuần (28 ngày gần nhất).
  const byDay = Array.from({ length: 7 }, () => ({ scores: [], dates: new Set() }));
  for (let d = from28; d <= sunday; d = shiftDate(d, 1)) for (const h of habits) { const n = scoreOf(h, d); if (n !== null) { byDay[isoWeekday(d) - 1].scores.push(n); byDay[isoWeekday(d) - 1].dates.add(d); } }
  const overall = avg(byDay.flatMap(x => x.scores)), ranked = byDay.map((x, i) => ({ i, m: avg(x.scores), n: x.dates.size })).filter(x => x.m !== null && x.n >= 2).sort((a, b) => a.m - b.m);
  if (overall !== null && ranked.length >= 3 && ranked[0].m <= overall - 1.5)
    tips.push({ kind: 'weekday', title: `${WEEKDAY_NAMES[ranked[0].i][0].toUpperCase() + WEEKDAY_NAMES[ranked[0].i].slice(1)} là ngày thấp nhất (${fmt1(ranked[0].m)}).`, text: `Trung bình các ngày là ${fmt1(overall)}. Lịch ngày này có thể khác ngày thường, thử viết một bản riêng cho ngày này.` });
  // 5. Sẵn sàng chuyển sang Nhịp sống: bốn tuần liền từ 8 và còn tối đa 14 ngày đến mốc.
  for (const h of habits) {
    const weeks = [0, 7, 14, 21].map(n => weekAvg(h, shiftDate(sunday, -n)));
    const left = targetDays(h) - trainingDay(h, sunday);
    if (weeks.every(w => w !== null && w >= 8) && left <= 14)
      tips.push({ kind: 'ready', habit: h, title: `${h.name} đạt từ 8 bốn tuần liền.`, text: left > 0 ? `Còn ${left} ngày đến mốc. Đến mốc ứng dụng sẽ hỏi bạn có chuyển sang Nhịp sống không.` : 'Đã đến mốc. Bạn có thể chuyển sang Nhịp sống ngay.' });
  }
  // 6. Bỏ trống nhiều ngày.
  for (const h of habits) {
    let missing = 0;
    for (let d = monday; d <= sunday; d = shiftDate(d, 1)) if (scheduledOn(h, d) && (!trainingStart(h) || trainingStart(h) <= d) && scoreOf(h, d) === null) missing += 1;
    if (missing >= 3) tips.push({ kind: 'blank', habit: h, title: `${h.name} bỏ trống ${missing} ngày.`, text: 'Còn muốn rèn việc này không? Nếu chưa phải lúc, đưa về Chờ cũng là một lựa chọn tốt.' });
  }
  return { monday, sunday, lifestyle, previous, delta: lifestyle !== null && previous !== null ? Math.round((lifestyle - previous) * 10) / 10 : null, scored, due, rows, tips: tips.slice(0, 4) };
}
// Hành trình (anh chốt 14/12/2026 6:43): điểm lối sống theo khoảng ngày bất kỳ, tính trên mọi điểm đã chấm
// (kể cả thói quen nay đã sang Nhịp sống hay về Chờ), để đường cong không gãy khi một việc đổi vùng.
const scoresIn = (data, from, to) => (data.habitLogs || []).filter(l => l.date >= from && l.date <= to).map(logScore).filter(n => n !== null);
export function lifestyleScore(data, from, to) { return avg(scoresIn(data, from, to)); }
export function monthStart(date) { return date.slice(0, 7) + '-01'; }
export function monthEnd(date) { return shiftDate(shiftDate(monthStart(date), 32).slice(0, 7) + '-01', -1); }
export function shiftMonth(date, n) { const y = +date.slice(0, 4), m = +date.slice(5, 7) - 1 + n; return `${Math.floor(y + Math.floor(m / 12))}-${String((m % 12 + 12) % 12 + 1).padStart(2, '0')}-01`; }
// Khoảng [from, to] của Hành trình: điểm, so với khoảng trước cùng độ dài, từng thói quen có điểm, số lần đã chấm.
export function periodSummary(data, from, to, unit = 'week') {
  const prevFrom = unit === 'month' ? shiftMonth(from, -1) : shiftDate(from, -7), prevTo = unit === 'month' ? monthEnd(prevFrom) : shiftDate(to, -7);
  const lifestyle = lifestyleScore(data, from, to), previous = lifestyleScore(data, prevFrom, prevTo);
  const scoredIds = new Set((data.habitLogs || []).filter(l => l.date >= from && l.date <= to && logScore(l) !== null).map(l => l.habit_id));
  const habits = (data.habits || []).filter(h => isTraining(h) || scoredIds.has(h.id)).sort((a, b) => (a.day_order || 0) - (b.day_order || 0));
  let due = 0, scored = 0;
  for (let d = from; d <= to; d = shiftDate(d, 1)) for (const h of habits.filter(isTraining)) {
    if (!scheduledOn(h, d) || (trainingStart(h) && trainingStart(h) > d)) continue;
    due += 1; if (logScore(habitLog(data, h.id, d)) !== null) scored += 1;
  }
  const rows = habits.map(h => {
    const now = habitAverage(data, h, from, to), before = habitAverage(data, h, prevFrom, prevTo);
    const trend = now === null || before === null ? 'flat' : now - before >= 0.5 ? 'up' : now - before <= -0.5 ? 'down' : 'flat';
    return { habit: h, avg: now, trend };
  }).filter(r => r.avg !== null || isTraining(r.habit)).sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1));
  return { from, to, lifestyle, previous, delta: lifestyle !== null && previous !== null ? Math.round((lifestyle - previous) * 10) / 10 : null, scored, due, rows };
}
// Đường cong lối sống (anh chốt 17/12/2026 7:52): nhìn dài hạn, kết thúc ở ngày end (cuối khoảng đang xem, hoặc hôm nay
// nếu khoảng chưa hết). Mục Tuần: mỗi điểm một ngày, 30 ngày gần nhất. Mục Tháng: mỗi điểm một tuần thứ Hai đến Chủ nhật,
// 52 tuần gần nhất (khoảng một năm). Ngày hay tuần chưa chấm là null.
export const CURVE_POINTS = { week: 30, month: 52 };
export function lifestyleSeries(data, end, unit = 'week', n = CURVE_POINTS[unit] || 30) {
  const out = [];
  for (let i = n - 1; i >= 0; i -= 1) {
    const from = unit === 'month' ? shiftDate(weekDates(end)[0], -7 * i) : shiftDate(end, -i);
    const to = unit === 'month' ? shiftDate(from, 6) : from;
    out.push({ from, to, value: lifestyleScore(data, from, to) });
  }
  // Anh chọn 17/12/2026: chưa đủ lịch sử thì bỏ phần trống trước ngày chấm đầu tiên để đường cong trải hết bề ngang,
  // bắt đầu đúng từ ngày (hay tuần) chấm đầu tiên, tối thiểu 2 điểm để có đường. Đủ lịch sử thì giữ đúng n điểm.
  const first = (data.habitLogs || []).filter(l => logScore(l) !== null).reduce((m, l) => (m && m <= l.date ? m : l.date), null);
  if (!first) return out;
  const keep = Math.max(CURVE_MIN[unit] || 7, out.length - out.findIndex(p => p.to >= first));
  return out.findIndex(p => p.to >= first) < 0 ? out : out.slice(Math.max(0, out.length - keep));
}
export const CURVE_MIN = { week: 2, month: 2 };
// "Còn dang dở" ở Hành trình: việc ghi đi ghi lại từ hai ngày trước hôm nay mà chưa lần nào xong.
// Gom theo tên (bỏ hoa thường, khoảng trắng, dấu câu cuối). Việc của riêng hôm nay không tính.
const taskKey = title => String(title || '').toLowerCase().normalize('NFC').replace(/\s+/g, ' ').replace(/[\s.,;:!?…-]+$/u, '').trim();
export function repeatedUndone(tasks, today, from = '0000-01-01', to = '9999-12-31') {
  const groups = new Map();
  for (const t of tasks || []) {
    const key = taskKey(t.title); if (!key) continue;
    (groups.get(key) || groups.set(key, []).get(key)).push(t);
  }
  const out = [];
  for (const list of groups.values()) {
    if (list.some(t => t.completed)) continue;
    const days = [...new Set(list.filter(t => t.date < today).map(t => t.date))].sort();
    if (days.length < 2 || !list.some(t => t.date >= from && t.date <= to)) continue;
    const latest = [...list].sort((a, b) => b.date.localeCompare(a.date) || (b.slot || 0) - (a.slot || 0))[0];
    const reason = [...list].reverse().find(t => String(t.reason || '').trim())?.reason || '';
    out.push({ title: latest.title, count: days.length, first: days[0], last: days[days.length - 1], latest, reason });
  }
  return out.sort((a, b) => b.count - a.count || b.last.localeCompare(a.last));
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
export function blankData() { return { profile: { display_name: '', timezone: DEFAULT_ZONE }, days: [], tasks: [], habits: [], habitLogs: [], habitReviews: [], notes: [], lifestyle: defaultLifestyle(), reminders: [{ kind: 'morning', time: '06:00', enabled: true }, { kind: 'noon', time: '13:00', enabled: true }, { kind: 'evening', time: '20:30', enabled: true }] }; }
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
  data.notes = [
    ['demo-note-1', 0, 'Ưu tiên phần cốt lõi trước, phần khác tối ưu khi có thời gian.', 'lesson', false],
    ['demo-note-2', 1, 'Tập trung vào những việc mình làm được.', '', false],
    ['demo-note-3', 12, 'Đừng bao giờ giải thích. Hãy để kết quả nói thay.', 'quote', true],
  ].map(([id, ago, body, label, starred]) => ({ id, date: shiftDate(today, -ago), body, label, starred, read_on: null, deleted: false, created_at: `${shiftDate(today, -ago)}T09:00:00+07:00` }));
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
    const habit = data.habits.find(h => h.id === p.habit_id);
    if (Number.isInteger(p.score)) data.habitLogs.push({ habit_id: p.habit_id, date: p.date, status: scoreStatus(habit?.kind, p.score), level: null, score: p.score, reason_tags: (p.reason_tags || []).map(t => String(t).trim()).filter(Boolean), note: String(p.note || '').trim() });
    else if (p.status) data.habitLogs.push({ habit_id: p.habit_id, date: p.date, status: p.status, ...(p.level ? { level: p.level } : {}) });
  } else if (op.kind === 'habit-review') {
    normalizeData(data);
    data.habitReviews = data.habitReviews.filter(r => !(r.habit_id === p.habit_id && r.date === p.date && r.kind === p.kind));
    data.habitReviews.push({ habit_id: p.habit_id, date: p.date, kind: p.kind, answers: p.answers || null, kept: typeof p.kept === 'boolean' ? p.kept : null });
  } else if (op.kind === 'habit-order') {
    normalizeData(data); p.ids.forEach((id, index) => { const habit = data.habits.find(h => h.id === id && h.zone === p.zone); if (habit) habit.position = index; });
  } else if (op.kind === 'lifestyle') {
    normalizeData(data); Object.assign(data.lifestyle, p.patch);
  } else if (op.kind === 'note') {
    normalizeData(data);
    const note = data.notes.find(n => n.id === p.id);
    if (note) Object.assign(note, p.patch);
    else data.notes.push({ id: p.id, label: '', starred: false, read_on: null, deleted: false, ...p.patch });
  } else if (op.kind === 'profile') Object.assign(data.profile, p.patch);
  else if (op.kind === 'reminder') Object.assign(data.reminders.find(x => x.kind === p.kind), p.patch);
}
