// Tiến trình từng thói quen và Trợ lý (anh chốt 23/12/2026).
// Mọi con số do mã tính ở đây, không do AI tính: AI chỉ nhận số liệu đã tính để diễn giải và đề xuất.
// Module thuần (không đụng giao diện) nên kiểm thử được bằng node --test.
import {
  shiftDate, daysBetween, isoWeekday, scheduledOn, habitLog, logScore, LOW_SCORE, isTraining, trainingStart, trainingDay, targetDays,
  difficultyOf, difficultyLabel, TARGET_DAYS, WEEKDAY_NAMES, weekDates, habitReviews, srbaiScore, DONE_STATUSES, trainingZone, PARTS,
} from './domain.js';

export const PLAN_MARK = '\nLần sau: ';
const f = n => n === null || n === undefined ? '–' : String(n).replace('.', ',');
const avg = list => list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length * 10) / 10 : null;
const ZONE_WORD = { slot: 'Đang rèn', rhythm: 'Đang rèn', foundation: 'Nhịp sống', queue: 'Chờ' };
const PART_WORD = Object.fromEntries(PARTS);

// Một thói quen được tính từ ngày bắt đầu rèn; thói quen ở Chờ hay Nhịp sống thì từ lần chấm đầu tiên.
function sinceOf(data, h) {
  const first = (data.habitLogs || []).filter(l => l.habit_id === h.id).map(l => l.date).sort()[0] || null;
  const start = trainingStart(h);
  if (isTraining(h)) return start && first ? (start < first ? start : first) : start || first;
  return first;
}
const dueOn = (h, date, since) => scheduledOn(h, date) && (!since || date >= since);

// Chi tiết một thói quen cho màn tiến trình: điểm 7 và 30 ngày, tám tuần, lưới nhiệt, ngày trong tuần, lý do, ghi chú.
export function habitProgress(data, h, today) {
  const since = sinceOf(data, h);
  const scoreOn = date => { const log = habitLog(data, h.id, date); return log ? logScore(log) : null; };
  const range = (from, to) => { const out = []; for (let d = from; d <= to; d = shiftDate(d, 1)) out.push(d); return out; };
  const stat = (from, to) => {
    const days = range(from, to).filter(d => d <= today), scores = [];
    let due = 0, blank = 0, done = 0;
    for (const d of days) {
      const n = scoreOn(d);
      if (n !== null) scores.push(n);
      if (!dueOn(h, d, since)) continue;
      due += 1;
      if (n === null && d < today) blank += 1;
      if (DONE_STATUSES.includes(habitLog(data, h.id, d)?.status) || (n !== null && n >= LOW_SCORE)) done += 1;
    }
    return { avg: avg(scores), scored: scores.length, due, blank, done };
  };
  const w7 = stat(shiftDate(today, -6), today), w30 = stat(shiftDate(today, -29), today), p30 = stat(shiftDate(today, -59), shiftDate(today, -30));
  const allScores = (data.habitLogs || []).filter(l => l.habit_id === h.id).map(logScore).filter(n => n !== null);
  // Tám tuần, mỗi tuần thứ Hai đến Chủ nhật, tuần cuối là tuần hiện tại.
  const thisMonday = weekDates(today)[0];
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const from = shiftDate(thisMonday, -7 * (7 - i)), to = shiftDate(from, 6), s = stat(from, to > today ? today : to);
    return { from, to, avg: s.avg, scored: s.scored, due: s.due };
  });
  // Lưới nhiệt: tám cột tuần, bảy hàng thứ Hai đến Chủ nhật; ngày ở tương lai để trống.
  const grid = weeks.map(w => Array.from({ length: 7 }, (_, i) => {
    const date = shiftDate(w.from, i);
    if (date > today) return { date, future: true };
    const log = habitLog(data, h.id, date);
    return { date, due: dueOn(h, date, since), score: scoreOn(date), tags: log?.reason_tags || [] };
  }));
  const dayStats = Array.from({ length: 7 }, () => ({ scores: [], due: 0 }));
  for (const d of range(shiftDate(today, -55), today)) {
    const n = scoreOn(d), i = isoWeekday(d) - 1;
    if (dueOn(h, d, since)) dayStats[i].due += 1;
    if (n !== null) dayStats[i].scores.push(n);
  }
  const weekdays = dayStats.map((x, i) => ({ day: i + 1, name: WEEKDAY_NAMES[i], avg: avg(x.scores), scored: x.scores.length }));
  const reasonCount = {};
  const notes = [];
  for (const log of [...(data.habitLogs || [])].filter(l => l.habit_id === h.id).sort((a, b) => b.date.localeCompare(a.date))) {
    const n = logScore(log);
    if (n !== null && n < LOW_SCORE) for (const tag of log.reason_tags || []) reasonCount[tag] = (reasonCount[tag] || 0) + 1;
    const [note, plan = ''] = String(log.note || '').split(PLAN_MARK);
    if ((note.trim() || plan.trim()) && notes.length < 6) notes.push({ date: log.date, score: n, note: note.trim(), plan: plan.trim() });
  }
  const reasons = Object.entries(reasonCount).sort((a, b) => b[1] - a[1]).map(([tag, count]) => ({ tag, count }));
  const day = isTraining(h) ? trainingDay(h, today) : null, target = targetDays(h);
  const review = habitReviews(data, h.id).filter(r => r.answers).pop();
  const auto = review ? { date: review.date, score: srbaiScore(review.answers) } : null;
  const delta = w30.avg !== null && p30.avg !== null ? Math.round((w30.avg - p30.avg) * 10) / 10 : null;
  let state = 'steady';
  if (w30.scored < 3) state = 'new';
  else if (w7.due >= 3 && w7.blank >= Math.max(3, w7.due - 1)) state = 'stalled';
  else if ((w7.avg !== null && w30.avg !== null && w7.avg <= w30.avg - 1.5) || (w7.avg !== null && w7.avg < LOW_SCORE)) state = 'slipping';
  else if (w7.avg !== null && w7.avg >= 8 && w30.due && w30.done / w30.due >= 0.8) state = 'strong';
  return {
    habit: h, since, day, target, left: day === null ? null : Math.max(0, target - day), pct: day === null ? null : Math.min(100, Math.round(day / target * 100)),
    w7, w30, p30, delta, overall: avg(allScores), loggedDays: allScores.length, weeks, grid, weekdays, reasons, notes, auto, state,
    rate30: w30.due ? Math.round(w30.done / w30.due * 100) : null,
  };
}

// Tải: trọng số Khó 3, Vừa 2, Dễ 1 trên từng ngày trong tuần, chỉ tính thói quen đang rèn.
export function loadOverview(data, today) {
  const active = (data.habits || []).filter(isTraining);
  const counts = { hard: 0, medium: 0, easy: 0 };
  for (const h of active) counts[['easy', 'medium', 'hard'][difficultyOf(h) - 1]] += 1;
  const days = Array.from({ length: 7 }, (_, i) => {
    const on = active.filter(h => (h.days || []).includes(i + 1));
    return { day: i + 1, name: WEEKDAY_NAMES[i], count: on.length, weight: on.reduce((s, h) => s + difficultyOf(h), 0) };
  });
  return { total: active.length, counts, days, heaviest: [...days].sort((a, b) => b.weight - a.weight)[0] || null };
}

// Dấu hiệu tự nhận ra bằng mã, không cần AI. Mỗi dấu hiệu có số liệu đi kèm; thứ tự theo mức nghiêm trọng.
export function localSignals(data, today) {
  const out = [];
  const training = (data.habits || []).filter(isTraining);
  const progress = new Map(training.map(h => [h.id, habitProgress(data, h, today)]));
  const put = (severity, kind, h, title, text) => out.push({ severity, kind, habit_id: h?.id || null, title, text });
  for (const h of training) {
    const p = progress.get(h.id), n = h.name;
    if (p.state === 'stalled') put(3, 'stalled', h, `${n}: bỏ trống ${p.w7.blank}/${p.w7.due} ngày gần đây.`, 'Chưa chấm thì chưa biết việc này đang ở đâu. Chấm bù, hoặc cho về Chờ nếu chưa phải lúc.');
    else if (p.state === 'slipping') put(2, 'slipping', h, `${n}: điểm 7 ngày ${f(p.w7.avg)}, thấp hơn mức 30 ngày ${f(p.w30.avg)}.`, 'Đang đi xuống. Thử bản nhỏ nhất vài ngày để giữ nhịp.');
    const top = p.reasons[0];
    if (top && top.count >= 3) put(2, 'reason', h, `${n}: “${top.tag}” lặp lại ${top.count} lần.`, 'Cùng một lý do lặp lại là chỗ đáng sửa bằng một kế hoạch cụ thể.');
    const days = p.weekdays.filter(x => x.avg !== null && x.scored >= 3), all = avg(days.flatMap(x => Array(x.scored).fill(x.avg)));
    const weak = days.sort((a, b) => a.avg - b.avg)[0];
    if (weak && all !== null && days.length >= 4 && weak.avg <= all - 2) put(1, 'weekday', h, `${n}: ${weak.name} thấp nhất (${f(weak.avg)}).`, 'Ngày này có thể cần một bản riêng.');
    if (difficultyOf(h) >= 2 && !String(h.tiny_version || '').trim()) put(1, 'tiny', h, `${n}: chưa có phiên bản nhỏ nhất.`, 'Việc Vừa và Khó cần một bản nhỏ cho ngày tệ.');
    if (!String(h.cue || '').trim()) put(1, 'cue', h, `${n}: chưa có tín hiệu “sau khi… thì…”.`, 'Gắn vào một việc đã có sẵn giúp việc này tự chạy.');
    if (p.day !== null && p.day >= p.target) put(2, 'milestone', h, `${n}: đã đến mốc ${p.target} ngày.`, 'Đã thành nếp chưa? Bấm vào việc để xem lại.');
    if (p.state === 'strong' && p.left !== null && p.left <= 14) put(1, 'ready', h, `${n}: điểm 7 ngày ${f(p.w7.avg)}, sắp đến mốc.`, 'Có thể sẵn sàng sang Nhịp sống.');
  }
  // Quá tải: nhiều việc cùng thấp trong cùng một ngày, từ 3 ngày trong 14 ngày gần nhất.
  let crowded = 0;
  for (let i = 0; i < 14; i++) {
    const d = shiftDate(today, -i);
    if (training.filter(h => { const n = logScoreOn(data, h, d); return n !== null && n < LOW_SCORE; }).length >= 3) crowded += 1;
  }
  if (crowded >= 3) put(3, 'overload', null, `${crowded} ngày trong 14 ngày gần đây có từ 3 việc cùng dưới 5.`, 'Có thể đang rèn nhiều hơn sức hiện tại. Thử giữ các việc quan trọng và hạ phần còn lại xuống bản nhỏ.');
  const load = loadOverview(data, today);
  if (load.heaviest && load.heaviest.count >= 6) put(1, 'load', null, `${load.heaviest.name} có ${load.heaviest.count} việc cùng lịch.`, 'Ngày nặng nhất trong tuần. Có thể dời bớt sang ngày nhẹ.');
  return out.sort((a, b) => b.severity - a.severity).slice(0, 8);
}
function logScoreOn(data, h, date) { const log = habitLog(data, h.id, date); return log ? logScore(log) : null; }

const clip = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
// Gói số liệu gửi cho AI. Chỉ gồm điều AI cần: không email, không tên tài khoản, không ghi chú ngoài sáu dòng gần nhất.
export function coachFacts(data, today, { scope = 'all' } = {}) {
  const all = data.habits || [];
  const focus = scope === 'all' ? all.filter(h => isTraining(h) || h.zone === 'foundation') : all.filter(h => h.id === scope);
  const point = h => {
    const p = habitProgress(data, h, today);
    return {
      id: h.id, name: clip(h.name, 120), kind: h.kind, difficulty: difficultyLabel(h), where: ZONE_WORD[h.zone] || '', part_of_day: PART_WORD[h.part_of_day] || '',
      schedule: (h.days || []).map(d => WEEKDAY_NAMES[d - 1]),
      cue: clip(h.cue, 200), tiny_version: clip(h.tiny_version, 200), full_version: clip(h.full_version, 200), why: clip(h.why, 200),
      day: p.day, target_days: p.target, state: p.state,
      avg_7_days: p.w7.avg, avg_30_days: p.w30.avg, avg_previous_30_days: p.p30.avg, scored_days_30: p.w30.scored, due_days_30: p.w30.due, blank_days_30: p.w30.blank, rate_30_percent: p.rate30,
      weekday_avg: p.weekdays.filter(x => x.avg !== null).map(x => ({ day: x.name, avg: x.avg, n: x.scored })),
      low_reasons: p.reasons.slice(0, 5), recent_notes: p.notes.slice(0, 4).map(n => ({ date: n.date, score: n.score, note: clip(n.note, 160), next_time: clip(n.plan, 160) })),
      last_14_days: Array.from({ length: 14 }, (_, i) => logScoreOn(data, h, shiftDate(today, -13 + i))),
      automaticity: p.auto,
    };
  };
  const others = scope === 'all' ? [] : all.filter(h => h.id !== scope && isTraining(h)).map(h => ({ name: clip(h.name, 80), difficulty: difficultyLabel(h), avg_30_days: habitProgress(data, h, today).w30.avg }));
  const waiting = all.filter(h => h.zone === 'queue').slice(0, 12).map(h => ({ id: h.id, name: clip(h.name, 100), difficulty: difficultyLabel(h), kind: h.kind }));
  const monthStart = shiftDate(today, -29), prevStart = shiftDate(today, -59);
  const inRange = (from, to) => (data.habitLogs || []).filter(l => l.date >= from && l.date <= to).map(logScore).filter(n => n !== null);
  const load = loadOverview(data, today);
  return {
    today, weekday: WEEKDAY_NAMES[isoWeekday(today) - 1], scope: scope === 'all' ? 'all' : 'one',
    meaning: 'Điểm 1 đến 10 mỗi ngày: 1 là không làm, 5 là bản nhỏ, 10 là trọn vẹn. Dưới 5 có lý do. Null là chưa chấm.',
    lifestyle: { avg_7_days: avg(inRange(shiftDate(today, -6), today)), avg_30_days: avg(inRange(monthStart, today)), avg_previous_30_days: avg(inRange(prevStart, shiftDate(today, -30))) },
    load: { training_total: load.total, ...load.counts, per_weekday: load.days.map(d => ({ day: d.name, habits: d.count, weight: d.weight })) },
    habits: focus.map(point), other_training: others, waiting,
    signals: localSignals(data, today).map(s => ({ kind: s.kind, habit_id: s.habit_id, text: s.title })),
  };
}

// Đề xuất của Trợ lý chỉ là bản nháp. Hàm này kiểm lại từng đề xuất trên máy trước khi cho bấm Áp dụng,
// và đổi nó thành đúng một thay đổi thói quen đi qua RPC mutate (cùng đường với thẻ thói quen).
export const ACTION_TYPES = Object.freeze(['set_tiny_version', 'set_cue', 'set_difficulty', 'set_part_of_day', 'set_days', 'move', 'extend_target']);
export function actionToChange(data, action, today) {
  const h = (data.habits || []).find(x => x.id === action?.habit_id);
  if (!h) return { ok: false, error: 'Thói quen không còn.' };
  const patch = {};
  const text = String(action.text || '').trim();
  if (action.type === 'set_tiny_version') { if (!text || text.length > 300) return { ok: false, error: 'Nội dung không hợp lệ.' }; patch.tiny_version = text; }
  else if (action.type === 'set_cue') { if (!text || text.length > 300) return { ok: false, error: 'Nội dung không hợp lệ.' }; patch.cue = text; }
  else if (action.type === 'set_difficulty') {
    const d = Number(action.number);
    if (![1, 2, 3].includes(d)) return { ok: false, error: 'Độ khó không hợp lệ.' };
    if (d === difficultyOf(h)) return { ok: false, error: 'Độ khó đã như vậy.' };
    patch.difficulty = d;
    if (!h.target_days || Number(h.target_days) === TARGET_DAYS[difficultyOf(h)]) patch.target_days = TARGET_DAYS[d];
    if (isTraining(h) && trainingZone(d) !== h.zone) patch.zone = trainingZone(d);
  } else if (action.type === 'set_part_of_day') {
    if (!PARTS.some(([key]) => key === action.part)) return { ok: false, error: 'Buổi không hợp lệ.' };
    if (action.part === h.part_of_day) return { ok: false, error: 'Buổi đã như vậy.' };
    patch.part_of_day = action.part;
  } else if (action.type === 'set_days') {
    const days = [...new Set((action.days || []).map(Number).filter(d => d >= 1 && d <= 7))].sort((a, b) => a - b);
    if (!days.length) return { ok: false, error: 'Lịch không hợp lệ.' };
    patch.days = days;
  } else if (action.type === 'move') {
    if (action.to === 'queue') patch.zone = 'queue';
    else if (action.to === 'training') { if (isTraining(h)) return { ok: false, error: 'Đang rèn rồi.' }; patch.zone = trainingZone(difficultyOf(h)); patch.slot_started_on = today; }
    else if (action.to === 'life') { patch.zone = 'foundation'; patch.graduated_on = today; }
    else return { ok: false, error: 'Vùng không hợp lệ.' };
    if (patch.zone === h.zone) return { ok: false, error: 'Đã ở đó rồi.' };
  } else if (action.type === 'extend_target') {
    const n = Number(action.number);
    if (!Number.isInteger(n) || n < 30 || n > 365) return { ok: false, error: 'Mốc không hợp lệ.' };
    patch.target_days = n;
  } else return { ok: false, error: 'Loại đề xuất chưa hỗ trợ.' };
  const expected = {};
  for (const key of Object.keys(patch)) expected[key] = h[key] ?? (key === 'days' ? [] : ['difficulty', 'target_days', 'slot_started_on', 'graduated_on'].includes(key) ? null : '');
  if (Object.keys(patch).every(key => JSON.stringify(h[key] ?? null) === JSON.stringify(patch[key]))) return { ok: false, error: 'Không có gì thay đổi.' };
  return { ok: true, habit: h, patch, expected };
}

// Giá trị cũ của đúng những trường vừa đổi, để Hoàn tác đưa về như trước.
export const undoPatch = change => ({ ...change.expected });
