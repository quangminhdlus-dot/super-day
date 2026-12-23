// Trợ lý và màn tiến trình thói quen (23/12/2026): mọi số do mã tính, đề xuất của AI được kiểm lại trên máy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankData, shiftDate, applyMutation, normalizeData } from '../src/lib/domain.js';
import { habitProgress, loadOverview, localSignals, coachFacts, actionToChange, ACTION_TYPES } from '../src/lib/coach.js';

const TODAY = '2026-12-23'; // thứ Tư
function habit(id, name, extra = {}) {
  return { id, name, kind: 'build', zone: 'slot', position: 0, cue: 'Sau khi đánh răng', full_version: '', tiny_version: 'Một phút', reward: '', why: '', days: [1, 2, 3, 4, 5, 6, 7], slot_started_on: shiftDate(TODAY, -40), part_of_day: 'day', day_order: 0, difficulty: 2, target_days: 66, level_2: '', graduated_on: null, ...extra };
}
function dataWith(habits, scoresBy = {}) {
  const data = blankData();
  data.habits = habits;
  for (const [id, scores] of Object.entries(scoresBy)) {
    scores.forEach((score, i) => { if (score !== null) data.habitLogs.push({ habit_id: id, date: shiftDate(TODAY, -(scores.length - 1 - i)), score, reason_tags: score < 5 ? ['Mệt'] : [], note: '' }); });
  }
  return normalizeData(data);
}
const run = (n, v) => Array(n).fill(v);

test('Tiến trình một thói quen tính điểm 7 ngày, 30 ngày và xu hướng bằng mã', () => {
  const h = habit('a', 'Đọc sách');
  const data = dataWith([h], { a: [...run(23, 6), ...run(7, 9)] });
  const p = habitProgress(data, data.habits[0], TODAY);
  assert.equal(p.w7.avg, 9);
  assert.ok(p.w30.avg > 6 && p.w30.avg < 9);
  assert.equal(p.weeks.length, 8);
  assert.equal(p.grid.length, 8);
  assert.ok(p.grid.every(week => week.length === 7));
  assert.equal(p.grid.flat().find(c => c.date === TODAY).score, 9);
  assert.ok(p.grid.flat().some(c => c.future), 'ngày chưa tới để trống');
});

test('Thói quen đang tụt điểm hoặc bỏ trống được nhận ra', () => {
  const slipping = dataWith([habit('s', 'Tập')], { s: [...run(20, 8), ...run(3, 4), ...run(7, 3)] });
  assert.ok(['slipping', 'stalled'].includes(habitProgress(slipping, slipping.habits[0], TODAY).state));
  const stalled = dataWith([habit('t', 'Thiền')], { t: [...run(22, 7), ...run(8, null)] });
  assert.equal(habitProgress(stalled, stalled.habits[0], TODAY).state, 'stalled');
  assert.ok(localSignals(stalled, TODAY).some(s => s.kind === 'stalled' && s.habit_id === 't'));
});

test('Lý do lặp lại hiện thành dấu hiệu và tín hiệu quá tải xuất hiện khi nhiều việc cùng thấp', () => {
  const ids = ['a', 'b', 'c', 'd'];
  const data = dataWith(ids.map((id, i) => habit(id, 'Việc ' + id, { position: i })), Object.fromEntries(ids.map(id => [id, [...run(18, 7), ...run(12, 3)]])));
  const signals = localSignals(data, TODAY);
  assert.ok(signals.some(s => s.kind === 'overload'), 'quá tải');
  assert.ok(signals.some(s => s.kind === 'reason'), 'lý do lặp lại');
  assert.ok(signals.length <= 8);
});

test('Không còn giới hạn: nhiều thói quen khó cùng rèn, máy chủ dữ liệu cục bộ vẫn nhận', () => {
  const data = blankData();
  for (let i = 0; i < 7; i++) applyMutation(data, { kind: 'habit', payload: { id: 'h' + i, today: TODAY, patch: { name: 'Việc ' + i, zone: i % 2 ? 'slot' : 'rhythm', difficulty: 3, target_days: 100, slot_started_on: TODAY } } });
  assert.equal(data.habits.filter(h => h.zone === 'slot' || h.zone === 'rhythm').length, 7);
  assert.equal(loadOverview(data, TODAY).total, 7);
  assert.equal(loadOverview(data, TODAY).counts.hard, 7);
});

test('Gói số liệu gửi AI không có email, tên tài khoản hay mã người dùng', () => {
  const data = dataWith([habit('a', 'Đọc sách')], { a: run(20, 7) });
  data.profile.display_name = 'Quang Minh';
  data.profile.email = 'a@example.com';
  const facts = coachFacts(data, TODAY, { scope: 'all' });
  const text = JSON.stringify(facts);
  assert.ok(!text.includes('Quang Minh') && !text.includes('example.com'));
  assert.equal(facts.habits[0].id, 'a');
  assert.equal(facts.habits[0].last_14_days.length, 14);
  assert.ok(text.length < 60000);
  assert.equal(coachFacts(data, TODAY, { scope: 'a' }).scope, 'one');
});

test('Ghi chú trong dữ liệu bị cắt ngắn để không phình gói gửi đi', () => {
  const data = dataWith([habit('a', 'Đọc sách')], { a: run(10, 3) });
  data.habitLogs.forEach(l => { l.note = 'x'.repeat(5000); });
  const facts = coachFacts(data, TODAY, { scope: 'all' });
  assert.ok(facts.habits[0].recent_notes.every(n => n.note.length <= 160));
  assert.ok(JSON.stringify(facts).length < 60000);
});

test('Mỗi loại đề xuất đổi thành đúng một thay đổi và có giá trị cũ để hoàn tác', () => {
  const data = dataWith([habit('a', 'Đọc sách', { difficulty: 3, target_days: 100, zone: 'slot' })], {});
  const cases = [
    [{ type: 'set_tiny_version', text: 'Đọc một trang' }, c => c.patch.tiny_version === 'Đọc một trang' && c.expected.tiny_version === 'Một phút'],
    [{ type: 'set_cue', text: 'Sau khi pha cà phê' }, c => c.patch.cue === 'Sau khi pha cà phê'],
    [{ type: 'set_difficulty', number: 2 }, c => c.patch.difficulty === 2 && c.patch.target_days === 66 && c.expected.difficulty === 3],
    [{ type: 'set_part_of_day', part: 'evening' }, c => c.patch.part_of_day === 'evening' && c.expected.part_of_day === 'day'],
    [{ type: 'set_days', days: [1, 3, 5] }, c => JSON.stringify(c.patch.days) === '[1,3,5]' && c.expected.days.length === 7],
    [{ type: 'move', to: 'queue' }, c => c.patch.zone === 'queue' && c.expected.zone === 'slot'],
    [{ type: 'move', to: 'life' }, c => c.patch.zone === 'foundation' && c.patch.graduated_on === TODAY && c.expected.graduated_on === null],
    [{ type: 'extend_target', number: 120 }, c => c.patch.target_days === 120 && c.expected.target_days === 100],
  ];
  for (const [action, check] of cases) {
    const change = actionToChange(data, { habit_id: 'a', ...action }, TODAY);
    assert.ok(change.ok, JSON.stringify(action) + ' ' + change.error);
    assert.ok(check(change), JSON.stringify(action));
  }
  assert.equal(ACTION_TYPES.length, 7);
});

test('Đề xuất không hợp lệ bị từ chối trên máy, không tới được dữ liệu', () => {
  const data = dataWith([habit('a', 'Đọc sách', { difficulty: 2 })], {});
  const bad = [
    { habit_id: 'khong-co', type: 'set_cue', text: 'x' },
    { habit_id: 'a', type: 'set_cue', text: '' },
    { habit_id: 'a', type: 'set_cue', text: 'x'.repeat(301) },
    { habit_id: 'a', type: 'set_difficulty', number: 9 },
    { habit_id: 'a', type: 'set_difficulty', number: 2 },
    { habit_id: 'a', type: 'set_part_of_day', part: 'midnight' },
    { habit_id: 'a', type: 'set_days', days: [] },
    { habit_id: 'a', type: 'set_days', days: [0, 8] },
    { habit_id: 'a', type: 'extend_target', number: 5 },
    { habit_id: 'a', type: 'move', to: 'moon' },
    { habit_id: 'a', type: 'delete_everything' },
  ];
  for (const action of bad) assert.equal(actionToChange(data, action, TODAY).ok, false, JSON.stringify(action));
});

test('Đề xuất chuyển sang rèn đặt ngày bắt đầu và vùng đúng độ khó', () => {
  const data = dataWith([habit('q', 'Chạy bộ', { zone: 'queue', difficulty: 1, slot_started_on: null })], {});
  const change = actionToChange(data, { habit_id: 'q', type: 'move', to: 'training' }, TODAY);
  assert.ok(change.ok);
  assert.equal(change.patch.zone, 'rhythm');
  assert.equal(change.patch.slot_started_on, TODAY);
});
