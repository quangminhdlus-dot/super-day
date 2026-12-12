import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localDate, shiftDate, weekDates, monthDates, stats, outstanding, blankData, applyMutation } from '../src/lib/domain.js';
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

test('"1 + 2": the main report counts only Việc số 1, small tasks stay separate', async () => {
  const { firstTaskStats, smallTaskStats } = await import('../src/lib/domain.js');
  const tasks = [];
  for (let i = 0; i < 7; i++) tasks.push({ slot: 1, completed: i < 5 }, { slot: 2, completed: i >= 5 }, { slot: 3, completed: true });
  assert.deepEqual(firstTaskStats(tasks), { planned: 7, done: 5, remaining: 2, rate: 71 });
  assert.deepEqual(smallTaskStats(tasks), { total: 14, done: 9, remaining: 5, rate: 64 });
  assert.equal(firstTaskStats([{ slot: 2, completed: true }]).rate, 0);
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
