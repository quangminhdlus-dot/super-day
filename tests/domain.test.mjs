import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localDate, shiftDate, weekDates, monthDates, stats, outstanding, blankData, applyMutation, normalizeData, repeatedUndone, lifestyleScore, periodSummary, lifestyleSeries } from '../src/lib/domain.js';
import { notificationContent, notificationUrl } from '../supabase/functions/_shared/notifications.js';

test('A new day follows account timezone, including year and DST boundaries', () => {
  assert.equal(localDate(new Date('2026-12-31T18:00:00Z')), '2027-01-01');
  assert.equal(localDate(new Date('2026-12-31T18:00:00Z'), 'America/New_York'), '2026-12-31');
  assert.equal(localDate(new Date('2026-03-08T07:05:00Z'), 'America/New_York'), '2026-03-08');
  assert.equal(shiftDate('2028-03-01', -1), '2028-02-29');
});
test('Weeks start on Monday and months include leap days', () => {
  assert.deepEqual(weekDates('2026-11-01'), ['2026-10-26','2026-10-27','2026-10-28','2026-10-29','2026-10-30','2026-10-31','2026-11-01']);
  assert.equal(monthDates('2028-02-20').length, 29);
});
test('Reports divide by actual created tasks, including days with fewer than three', () => {
  assert.deepEqual(stats([{ completed: true },{ completed: false }]), { total: 2, done: 1, remaining: 1, rate: 50 });
  assert.equal(stats([]).rate, 0);
});
test('Unfinished list shows only the current end of a carry chain', () => {
  const tasks = [{ id: 'a', completed: false }, { id: 'b', previous_task_id: 'a', completed: false }, { id: 'c', previous_task_id: 'b', completed: false }, { id: 'd', completed: true }];
  assert.deepEqual(outstanding(tasks).map(x => x.id), ['c']);
});
test('Pending patches replay without replacing another field or another day', () => {
  const data = blankData();
  applyMutation(data, { kind: 'task', payload: { id: 'a', date: '2026-11-06', slot: 1, patch: { title: 'Đọc sách' } } });
  applyMutation(data, { kind: 'task', payload: { date: '2026-11-06', slot: 1, patch: { completed: true } } });
  applyMutation(data, { kind: 'day', payload: { date: '2026-11-05', patch: { reflection: 'Một ngày bình yên' } } });
  assert.equal(data.tasks[0].title, 'Đọc sách'); assert.equal(data.tasks[0].completed, true);
  assert.equal(data.days[0].date, '2026-11-05');
});
test('Notification links retain the GitHub Pages subdirectory and correct destination', () => {
  assert.equal(notificationUrl('https://example.github.io/super-day/', 'evening'), 'https://example.github.io/super-day/?view=today&focus=reflection');
  assert.equal(notificationUrl('https://example.github.io/super-day/', 'coach_week'), 'https://example.github.io/super-day/?view=coach&auto=week');
  assert.match(notificationContent('coach_week'), /Trợ lý/);
  assert.match(notificationContent('noon', 1, 2), /1\/2/);
  assert.doesNotMatch(notificationContent('morning'), /0\/3/);
});

test('relative day label counts calendar days, not hours', async () => {
  const { relativeDayLabel, daysBetween } = await import('../src/lib/domain.js');
  const today = '2026-12-08';
  assert.equal(relativeDayLabel('2026-12-08', today), 'Hôm nay');
  assert.equal(relativeDayLabel('2026-12-07', today), 'Hôm qua');
  assert.equal(relativeDayLabel('2026-12-09', today), 'Ngày mai');
  assert.equal(relativeDayLabel('2026-12-01', today), '1 tuần trước');
  assert.equal(relativeDayLabel('2026-11-30', today), '8 ngày trước');
  assert.equal(relativeDayLabel('2026-12-22', today), '2 tuần nữa');
  assert.equal(relativeDayLabel('2026-12-11', today), '3 ngày nữa');
  assert.equal(relativeDayLabel('2026-10-27', today), '42 ngày trước');
  assert.equal(daysBetween('2026-03-28', '2026-03-30'), 2);
  assert.equal(daysBetween('2025-12-31', '2026-01-01'), 1);
});

test('Ba việc ngang nhau: the report counts all three tasks', async () => {
  const { stats } = await import('../src/lib/domain.js');
  const tasks = [];
  for (let i = 0; i < 7; i++) tasks.push({ slot: 1, completed: i < 5 }, { slot: 2, completed: i >= 5 }, { slot: 3, completed: true });
  assert.deepEqual(stats(tasks), { total: 21, done: 14, remaining: 7, rate: 67 });
});

test('"1 + 2": carry keeps Việc số 1 in slot 1 and a small task in a small slot', async () => {
  const { carrySlot } = await import('../src/lib/domain.js');
  const day = '2026-12-12';
  assert.equal(carrySlot([], day, 1), 1);
  assert.equal(carrySlot([], day, 3), 2);
  assert.equal(carrySlot([{ date: day, slot: 2 }], day, 2), 3);
  assert.equal(carrySlot([{ date: day, slot: 2 }, { date: day, slot: 3 }], day, 2), 1);
  assert.equal(carrySlot([{ date: day, slot: 1 }], day, 1), 2);
  assert.equal(carrySlot([1, 2, 3].map(slot => ({ date: day, slot })), day, 1), undefined);
});

test('"1 + 2": new tasks start with an empty plan and no reminder time', () => {
  const data = blankData();
  applyMutation(data, { kind: 'task', payload: { id: 'x', date: '2026-12-12', slot: 2, patch: { title: 'Gọi mẹ' } } });
  assert.equal(data.tasks[0].if_then, '');
  assert.equal(data.tasks[0].remind_time, null);
  applyMutation(data, { kind: 'task', payload: { date: '2026-12-12', slot: 2, patch: { remind_time: '15:30:00' } } });
  assert.equal(data.tasks[0].remind_time, '15:30:00');
});

test('Nếp sống: a Monday–Friday habit is not scheduled on Saturday or Sunday', async () => {
  const { scheduledOn, daysLabel, isoWeekday } = await import('../src/lib/domain.js');
  const habit = { days: [1, 2, 3, 4, 5] };
  assert.equal(isoWeekday('2026-12-14'), 1);
  assert.equal(isoWeekday('2026-12-13'), 7);
  assert.deepEqual(['2026-12-14', '2026-12-18', '2026-12-19', '2026-12-20'].map(date => scheduledOn(habit, date)), [true, true, false, false]);
  assert.equal(daysLabel([5, 1, 2, 3, 4]), 'Thứ 2 đến thứ 6');
  assert.equal(daysLabel([1, 2, 3, 4, 5, 6, 7]), 'Hằng ngày');
  assert.equal(daysLabel([2, 4, 7]), 'T3, T5, CN');
});

test('Nếp sống: optimistic habit changes match the server rules', async () => {
  const { habitsIn, normalizeData } = await import('../src/lib/domain.js');
  const data = normalizeData({ profile: {}, days: [], tasks: [], reminders: [] });
  assert.equal(data.lifestyle.max_slots, 3);
  for (const [id, name] of [['a', 'Một'], ['b', 'Hai'], ['c', 'Ba']]) applyMutation(data, { kind: 'habit', payload: { id, patch: { name, zone: 'queue', days: [3, 1, 1] } } });
  assert.deepEqual(habitsIn(data, 'queue').map(h => h.name), ['Một', 'Hai', 'Ba']);
  assert.deepEqual(data.habits[0].days, [1, 3]);
  applyMutation(data, { kind: 'habit-order', payload: { zone: 'queue', ids: ['c', 'a', 'b'] } });
  assert.deepEqual(habitsIn(data, 'queue').map(h => h.name), ['Ba', 'Một', 'Hai']);
  applyMutation(data, { kind: 'habit', payload: { id: 'a', today: '2026-12-12', patch: { zone: 'slot' } } });
  assert.equal(data.habits.find(h => h.id === 'a').slot_started_on, '2026-12-12');
  applyMutation(data, { kind: 'habit-delete', payload: { id: 'b' } });
  applyMutation(data, { kind: 'lifestyle', payload: { patch: { max_slots: 2 } } });
  assert.deepEqual(data.habits.map(h => h.id).sort(), ['a', 'c']);
  assert.equal(data.lifestyle.max_slots, 2);
});

test('Nhịp sống: tích mỗi ngày và tỉ lệ tuần không phạt ngày chưa tích hôm nay', async () => {
  const { applyMutation, weekRate, normalizeData, blankData } = await import('../src/lib/domain.js');
  const data = normalizeData(blankData());
  // 2026-12-14 là thứ Hai; thói quen thứ 2 đến thứ 6, vào khe từ thứ Ba.
  data.habits.push({ id: 'h1', name: 'Vận động', kind: 'build', zone: 'slot', position: 0, days: [1, 2, 3, 4, 5], slot_started_on: '2026-12-15' });
  applyMutation(data, { kind: 'habit-log', payload: { habit_id: 'h1', date: '2026-12-15', status: 'tiny' } });
  applyMutation(data, { kind: 'habit-log', payload: { habit_id: 'h1', date: '2026-12-16', status: 'missed' } });
  // Thứ Năm chưa tích: mẫu số chỉ gồm thứ Ba và thứ Tư; bản nhỏ nhất vẫn tính đạt; thứ Hai trước ngày vào khe không tính.
  assert.deepEqual(weekRate(data, data.habits[0], '2026-12-17'), { done: 1, planned: 2 });
  applyMutation(data, { kind: 'habit-log', payload: { habit_id: 'h1', date: '2026-12-17', status: 'full' } });
  assert.deepEqual(weekRate(data, data.habits[0], '2026-12-17'), { done: 2, planned: 3 });
  // Bấm lại để bỏ tích thì dòng tích biến mất, không để lại trạng thái rỗng.
  applyMutation(data, { kind: 'habit-log', payload: { habit_id: 'h1', date: '2026-12-17', status: null } });
  assert.equal(data.habitLogs.filter(l => l.date === '2026-12-17').length, 0);
  // Xóa thói quen thì xóa luôn các lần tích của nó, giống ràng buộc ở cơ sở dữ liệu.
  applyMutation(data, { kind: 'habit-delete', payload: { id: 'h1' } });
  assert.equal(data.habitLogs.length, 0);
});

test('Lát 1 Nhịp sống: chia theo buổi, việc nhẹ không chiếm khe, nền mờ, dòng nghỉ và con số chỉ đếm khe với việc nhẹ', async () => {
  const { applyMutation, rhythmDay, weekRate, normalizeData, blankData } = await import('../src/lib/domain.js');
  const data = normalizeData(blankData());
  data.lifestyle.max_slots = 1;
  // 2026-12-19 là thứ Bảy.
  data.habits.push(
    { id: 's1', name: 'Vận động 30 phút', kind: 'build', zone: 'slot', position: 0, days: [1, 2, 3, 4, 5], slot_started_on: '2026-12-14' },
    { id: 'f1', name: 'Cốc nước ấm buổi sáng', kind: 'build', zone: 'foundation', position: 0, days: [1, 2, 3, 4, 5, 6, 7] },
    { id: 'q1', name: 'Học tiếng Anh', kind: 'build', zone: 'queue', position: 0, days: [1, 2, 3, 4, 5, 6, 7] });
  const before = normalizeData(data);
  // Tên trong bộ mẫu được đoán đúng buổi khi dữ liệu cũ chưa có cột buổi.
  assert.equal(before.habits.find(h => h.id === 'f1').part_of_day, 'morning');
  assert.equal(before.habits.find(h => h.id === 's1').part_of_day, 'day');
  // Khe đã đủ (1/1) vẫn thêm được việc nhẹ vào nhịp.
  applyMutation(before, { kind: 'habit', payload: { id: 'r1', today: '2026-12-19', patch: { name: 'Hơi thở tỏa sáng 5 phút', zone: 'rhythm', part_of_day: 'morning', day_order: 2 } } });
  const r1 = before.habits.find(h => h.id === 'r1');
  assert.equal(r1.zone, 'rhythm');
  assert.equal(r1.slot_started_on, null);
  const day = rhythmDay(before, '2026-12-19');
  assert.deepEqual(day.parts.map(p => p.key), ['morning', 'day']);
  assert.deepEqual(day.parts[0].rows.map(r => [r.habit.id, r.type]), [['f1', 'base'], ['r1', 'light']]);
  // Thứ Bảy không đến lịch Vận động: hiện dòng nghỉ, không đếm vào con số.
  assert.deepEqual(day.parts[1].rows.map(r => [r.habit.id, r.type]), [['s1', 'rest']]);
  assert.equal(day.due, 1);
  assert.equal(day.light, 1);
  // Hàng chờ không hiện.
  assert.ok(!day.parts.flatMap(p => p.rows).some(r => r.habit.id === 'q1'));
  applyMutation(before, { kind: 'habit-log', payload: { habit_id: 'r1', date: '2026-12-19', status: 'full' } });
  applyMutation(before, { kind: 'habit-log', payload: { habit_id: 'f1', date: '2026-12-19', status: 'full' } });
  assert.equal(rhythmDay(before, '2026-12-19').done, 1);
  // Tỉ lệ tuần của việc nhẹ chỉ đếm từ ngày tạo, không biến những ngày chưa có việc thành ngày lỡ.
  assert.deepEqual(weekRate(before, { ...r1, created_at: '2026-12-18T23:00:00Z' }, '2026-12-19'), { done: 1, planned: 1 });
});

// Hôm nay mới (13/12/2026): độ khó, mốc, ngày rèn, sức chứa.
import { difficultyOf, targetDays, trainingDay, trainingCounts, trainingZone } from '../src/lib/domain.js';
test('độ khó: giá trị đã lưu thắng, rồi theo tên mẫu, rồi theo vùng cũ', () => {
  assert.equal(difficultyOf({ difficulty: 1, name: 'Vận động 30 phút', zone: 'slot' }), 1);
  assert.equal(difficultyOf({ name: 'Điện thoại ngủ ngoài phòng', zone: 'slot' }), 2);
  assert.equal(difficultyOf({ name: 'Việc lạ', zone: 'slot' }), 3);
  assert.equal(difficultyOf({ name: 'Việc lạ', zone: 'rhythm' }), 1);
  assert.equal(difficultyOf({ name: 'Việc lạ', zone: 'queue' }), 2);
  assert.equal(trainingZone(3), 'slot'); assert.equal(trainingZone(2), 'slot'); assert.equal(trainingZone(1), 'rhythm');
});
test('mốc theo độ khó 30, 66, 100 và mốc tự chọn', () => {
  assert.equal(targetDays({ difficulty: 1 }), 30); assert.equal(targetDays({ difficulty: 2 }), 66); assert.equal(targetDays({ difficulty: 3 }), 100);
  assert.equal(targetDays({ difficulty: 3, target_days: 66 }), 66);
});
test('ngày rèn đếm theo lịch từ ngày bắt đầu, không đếm lại khi lỡ', () => {
  assert.equal(trainingDay({ slot_started_on: '2026-12-12' }, '2026-12-12'), 1);
  assert.equal(trainingDay({ slot_started_on: '2026-12-12' }, '2027-03-21'), 100);
});
test('sức chứa đếm việc khó và việc khó cộng vừa đang rèn', () => {
  const c = trainingCounts({ habits: [
    { name: 'a', zone: 'slot', difficulty: 3 }, { name: 'b', zone: 'slot', difficulty: 2 }, { name: 'c', zone: 'rhythm', difficulty: 1 },
    { name: 'd', zone: 'queue', difficulty: 3 }, { name: 'e', zone: 'foundation', difficulty: 3 }] });
  assert.deepEqual(c, { hard: 1, heavy: 2, total: 3 });
});

test('Lát A: điểm 1 đến 10, quy đổi lần tích cũ, điểm hôm nay, ngày tổng kết và gợi ý Nhịp sống', async () => {
  const { logScore, scoreStatus, hasReason, dayScore, applyMutation, weeklyReviewDate, milestoneDue, reviewSuggestion } = await import('../src/lib/domain.js');
  assert.equal(logScore(null), null);
  assert.equal(logScore({ status: 'full', score: 8 }), 8);
  assert.equal(logScore({ status: 'tiny', level: 1 }), 5);
  assert.equal(logScore({ status: 'full', level: 2 }), 7);
  assert.equal(logScore({ status: 'full' }), 10);
  assert.equal(logScore({ status: 'lapsed' }), 1);
  assert.deepEqual([1, 4, 5, 6, 7, 10].map(n => scoreStatus('build', n)), ['missed', 'missed', 'tiny', 'tiny', 'full', 'full']);
  assert.deepEqual([4, 5].map(n => scoreStatus('break', n)), ['lapsed', 'kept']);
  assert.equal(hasReason({ reason_tags: [], note: '  ' }), false);
  assert.equal(hasReason({ reason_tags: ['Quên'] }), true);
  const h = (id, zone, extra = {}) => ({ id, name: id, kind: 'build', zone, days: [1, 2, 3, 4, 5, 6, 7], slot_started_on: '2026-11-01', ...extra });
  const data = { habits: [h('a', 'slot', { difficulty: 3 }), h('b', 'rhythm', { difficulty: 1 }), h('c', 'slot', { kind: 'break', difficulty: 2 }), h('f', 'foundation')],
    habitLogs: [{ habit_id: 'a', date: '2026-12-10', status: 'full', score: 8 }, { habit_id: 'b', date: '2026-12-10', status: 'tiny', score: 5 }, { habit_id: 'f', date: '2026-12-10', status: 'full' }], habitReviews: [] };
  assert.deepEqual(dayScore(data, '2026-12-10'), { avg: 6.5, scored: 2, due: 3 }); // Nhịp sống không tính
  applyMutation(data, { kind: 'habit-log', payload: { habit_id: 'c', date: '2026-12-10', score: 3, reason_tags: ['Quên', ' '], note: ' Đi tiệc ' } });
  assert.deepEqual(data.habitLogs.find(l => l.habit_id === 'c'), { habit_id: 'c', date: '2026-12-10', status: 'lapsed', level: null, score: 3, reason_tags: ['Quên'], note: 'Đi tiệc' });
  assert.deepEqual(dayScore(data, '2026-12-10'), { avg: 5.3, scored: 3, due: 3 });
  assert.equal(weeklyReviewDate('2026-12-13', 16), null);
  assert.equal(weeklyReviewDate('2026-12-13', 17), '2026-12-13');
  assert.equal(weeklyReviewDate('2026-12-14', 9), '2026-12-13');
  assert.equal(weeklyReviewDate('2026-12-15', 20), null);
  assert.equal(milestoneDue(h('x', 'slot', { difficulty: 3, slot_started_on: '2026-09-02' }), '2026-12-10'), true);
  assert.equal(milestoneDue(h('x', 'slot', { difficulty: 3, slot_started_on: '2026-09-03' }), '2026-12-10'), false);
  assert.equal(milestoneDue(h('x', 'foundation', { slot_started_on: '2026-01-01' }), '2026-12-10'), false);
  const g = { habits: [h('a', 'slot', { difficulty: 3 }), h('f', 'foundation')], habitLogs: [],
    habitReviews: [{ habit_id: 'f', date: '2026-11-29', kind: 'weekly', kept: false }, { habit_id: 'f', date: '2026-12-13', kind: 'weekly', kept: false }] };
  assert.equal(reviewSuggestion(g, g.habits[0], '2026-12-13'), null); // rèn luyện không còn gợi ý theo bốn câu
  assert.equal(reviewSuggestion(g, g.habits[1], '2026-12-13'), null); // hai lần không liền tuần
  g.habitReviews.push({ habit_id: 'f', date: '2026-12-06', kind: 'weekly', kept: false });
  assert.equal(reviewSuggestion(g, g.habits[1], '2026-12-13'), 'retrain');
});

test('Lát A: tổng kết tuần tìm lý do lặp lại, đi xuống, đi cùng nhau, ngày yếu, sẵn sàng và bỏ trống', async () => {
  const { weekSummary, shiftDate } = await import('../src/lib/domain.js');
  const h = (id, extra = {}) => ({ id, name: id, kind: 'build', zone: 'slot', difficulty: 2, days: [1, 2, 3, 4, 5, 6, 7], slot_started_on: '2026-10-01', ...extra });
  const sunday = '2026-12-13', logs = [];
  const put = (id, date, score, tags = []) => logs.push({ habit_id: id, date, status: 'full', score, reason_tags: tags, note: '' });
  // Ngủ: thấp vào thứ Ba, thứ Năm của cả bốn tuần; Vận động thấp đúng những ngày đó (đi cùng nhau), lý do "Thiếu thời gian".
  for (let i = 0; i < 28; i++) {
    const d = shiftDate(sunday, -i), wd = new Date(d + 'T12:00:00Z').getUTCDay();
    const bad = wd === 2 || wd === 4;
    put('Ngủ', d, bad ? 3 : 8, bad ? ['Mệt, thiếu ngủ'] : []);
    put('Vận động', d, bad ? 2 : 8, bad ? ['Thiếu thời gian'] : []);
    put('Ánh sáng', d, 9);
  }
  const data = { habits: [h('Ngủ'), h('Vận động'), h('Ánh sáng', { difficulty: 1, zone: 'rhythm', slot_started_on: '2026-11-15' }), h('Đọc', { slot_started_on: '2026-12-01' })], habitLogs: logs, habitReviews: [] };
  const sum = weekSummary(data, sunday);
  assert.equal(sum.monday, '2026-12-07');
  assert.equal(sum.scored, 21);
  assert.equal(sum.due, 28);
  assert.equal(sum.rows[0].habit.name, 'Ánh sáng');
  assert.equal(sum.lifestyle, 7.3);
  assert.equal(sum.delta, 0);
  assert.deepEqual(sum.tips.map(t => t.kind), ['pair', 'weekday', 'ready', 'blank']);
  assert.match(sum.tips[0].title, /Những ngày Ngủ dưới 5, Vận động chỉ đạt trung bình 2\./);
  assert.match(sum.tips[0].text, /chưa chắc là nguyên nhân/);
  assert.match(sum.tips[1].title, /^Thứ Ba là ngày thấp nhất/);
  assert.match(sum.tips[2].text, /Còn 1 ngày đến mốc/);
  assert.match(sum.tips[3].title, /Đọc bỏ trống 7 ngày/);
  // Lý do lặp lại chỉ cần 3 lần trong tuần: thêm một thói quen chỉ có lý do.
  const one = { habits: [h('Viết')], habitLogs: ['2026-12-08', '2026-12-10', '2026-12-12'].map(d => ({ habit_id: 'Viết', date: d, status: 'missed', score: 3, reason_tags: ['Quên'], note: '' })), habitReviews: [] };
  const tip = weekSummary(one, sunday).tips.find(t => t.kind === 'reason');
  assert.match(tip.title, /“Quên” lặp lại 3 lần/);
  assert.match(tip.text, /thứ Ba, thứ Năm, thứ Bảy/);
  assert.ok(weekSummary(one, sunday).tips.some(t => t.kind === 'blank'));
});

test('Hành trình: Còn dang dở chỉ gom việc ghi lại từ hai ngày trước hôm nay mà chưa lần nào xong', () => {
  const tasks = [
    { id: 'a1', title: 'Gọi khách hàng A', date: '2026-12-10', slot: 1 },
    { id: 'a2', title: 'gọi  khách hàng a.', date: '2026-12-11', slot: 2, reason: 'Ngại' },
    { id: 'a3', title: 'Gọi khách hàng A', date: '2026-12-14', slot: 1 },
    { id: 'b1', title: 'Viết báo cáo', date: '2026-12-10', slot: 1, completed: true },
    { id: 'b2', title: 'Viết báo cáo', date: '2026-12-11', slot: 1 },
    { id: 'c1', title: 'Chỉ hôm nay', date: '2026-12-14', slot: 3 },
    { id: 'c2', title: 'Chỉ hôm nay', date: '2026-12-13', slot: 3 },
  ];
  const out = repeatedUndone(tasks, '2026-12-14');
  assert.deepEqual(out.map(r => [r.count, r.first, r.last, r.reason]), [[2, '2026-12-10', '2026-12-11', 'Ngại']]);
  assert.equal(out[0].latest.id, 'a3');
  assert.equal(repeatedUndone(tasks, '2026-12-14', '2026-12-01', '2026-12-09').length, 0);
});

test('Hành trình: điểm lối sống theo tuần và tháng, đường cong 12 điểm', () => {
  const data = normalizeData({ ...blankData(), habits: [{ id: 'h', name: 'Đi bộ', zone: 'slot', difficulty: 2, days: [1, 2, 3, 4, 5, 6, 7], slot_started_on: '2026-10-01' }],
    habitLogs: [{ habit_id: 'h', date: '2026-12-07', score: 6 }, { habit_id: 'h', date: '2026-12-08', score: 8 }, { habit_id: 'h', date: '2026-12-01', score: 4 }, { habit_id: 'h', date: '2026-11-20', score: 2 }] });
  assert.equal(lifestyleScore(data, '2026-12-07', '2026-12-13'), 7);
  const week = periodSummary(data, '2026-12-07', '2026-12-13', 'week');
  assert.deepEqual([week.lifestyle, week.previous, week.delta, week.scored], [7, 4, 3, 2]);
  const month = periodSummary(data, '2026-12-01', '2026-12-31', 'month');
  assert.deepEqual([month.lifestyle, month.previous], [6, 2]);
  // Anh chốt 17/12/2026 7:52: mục Tuần 30 ngày gần nhất (mỗi điểm một ngày), mục Tháng 52 tuần gần nhất (mỗi điểm một tuần).
  const days = lifestyleSeries(data, '2026-12-13', 'week');
  // Lịch sử bắt đầu 20/11 nên đường cong bỏ phần trống trước đó (anh chọn 17/12/2026).
  assert.equal(days.length, 24);
  assert.deepEqual([days[0].from, days.at(-1).from, days.at(-1).to], ['2026-11-20', '2026-12-13', '2026-12-13']);
  assert.equal(lifestyleSeries(data, '2026-12-31', 'week').length, 30);
  assert.equal(lifestyleSeries(data, '2026-11-21', 'week').length, 2);
  assert.deepEqual(days.filter(p => p.value !== null).map(p => [p.from, p.value]), [['2026-11-20', 2], ['2026-12-01', 4], ['2026-12-07', 6], ['2026-12-08', 8]]);
  const weeks = lifestyleSeries(data, '2026-12-13', 'month');
  assert.equal(weeks.length, 4);
  assert.deepEqual([weeks[0].from, weeks.at(-1).from, weeks.at(-1).to], ['2026-11-16', '2026-12-07', '2026-12-13']);
  const year = normalizeData({ ...data, habitLogs: [...data.habitLogs, { habit_id: 'h', date: '2025-06-02', score: 5 }] });
  assert.equal(lifestyleSeries(year, '2026-12-13', 'month').length, 52);
  assert.deepEqual(weeks.filter(p => p.value !== null).map(p => [p.from, p.value]), [['2026-11-16', 2], ['2026-11-30', 4], ['2026-12-07', 7]]);
});
