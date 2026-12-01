import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calendarReminderGroups } from '../src/lib/calendar-reminders.js';

test('uses the account day for daily reminders and can remind across midnight', () => {
  const events = [
    { id: 'overnight', date: '2026-12-02', time: '15:30', startAt: '2026-12-02T15:30:00Z', reminderVersion: '1' },
    { id: 'no-time', date: '2026-12-03', time: '', reminderVersion: '2' },
    { id: 'yesterday', date: '2026-12-02', time: '', reminderVersion: '3' },
  ];
  const check = time => calendarReminderGroups(events, { now: Date.parse(time), zone: 'Asia/Tokyo', demo: false });
  const beforeMidnight = check('2026-12-02T14:30:00Z');
  assert.equal(beforeMidnight.day, '2026-12-02');
  assert.deepEqual(beforeMidnight.daily.map(item => item.id), ['yesterday']);
  assert.deepEqual(beforeMidnight.upcoming.map(item => [item.date, item.time]), [['2026-12-03', '00:30']]);
  const afterStart = check('2026-12-02T15:30:00Z');
  assert.equal(afterStart.day, '2026-12-03');
  assert.deepEqual(afterStart.daily.map(item => item.id), ['overnight', 'no-time']);
  assert.deepEqual(afterStart.upcoming, []);
});

test('resolves cached demo times in the event timezone, including DST gaps and overlaps', () => {
  const event = { id: 'demo', date: '2026-12-03', time: '09:00', timezone: 'Asia/Ho_Chi_Minh' };
  const check = (entry, time) => calendarReminderGroups([entry], { now: Date.parse(time), zone: 'Asia/Tokyo', demo: true });
  assert.equal(check(event, '2026-12-03T01:00:00Z').upcoming[0]?.time, '11:00');
  assert.deepEqual(check({ ...event, date: '2026-03-08', time: '02:30', timezone: 'America/New_York' }, '2026-03-08T06:45:00Z').upcoming, []);
  assert.equal(check({ ...event, date: '2026-11-01', time: '01:30', timezone: 'America/New_York' }, '2026-11-01T05:45:00Z').upcoming[0]?.start, Date.parse('2026-11-01T06:30:00Z'));
});
