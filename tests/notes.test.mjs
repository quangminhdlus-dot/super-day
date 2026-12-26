import test from 'node:test';
import assert from 'node:assert/strict';
import { fold, noteEntries, pickAgain } from '../src/lib/notes.js';
import { shiftDate } from '../src/lib/domain.js';

const today = '2026-12-26';
const note = (id, ago, extra = {}) => ({ id, date: shiftDate(today, -ago), body: 'Ghi chú ' + id, label: '', starred: false, read_on: null, deleted: false, created_at: '', ...extra });

test('Search text ignores Vietnamese accents and case', () => {
  assert.equal(fold(' Đừng bao GIỜ '), 'dung bao gio');
  assert.equal(fold('đ'.normalize('NFD') + 'ường'), 'duong');
});

test('A note comes back from its seventh day, never deleted ones, and only one a day', () => {
  assert.equal(pickAgain([note('a', 6)], today), null);
  assert.equal(pickAgain([note('a', 7)], today).id, 'a');
  assert.equal(pickAgain([note('a', 9, { deleted: true })], today), null);
  assert.equal(pickAgain([note('a', 9, { read_on: today }), note('b', 9)], today), null);
});

test('The pick is stable within a day; starred notes return more often but every note gets its turn', () => {
  const notes = Array.from({ length: 10 }, (_, i) => note('n' + i, 30, { starred: i === 0 }));
  assert.equal(pickAgain(notes, today).id, pickAgain([...notes].reverse(), today).id);
  const seen = {};
  for (let day = 0; day < 2000; day++) { const { id } = pickAgain(notes, shiftDate(today, day)); seen[id] = (seen[id] || 0) + 1; }
  assert.equal(Object.keys(seen).length, 10);
  assert.ok(seen.n0 > 2 * seen.n1, JSON.stringify(seen));
});

test('End of day text appears only while searching and is never treated as a note', () => {
  const days = [{ date: '2026-12-20', reflection: ' Bình tĩnh hơn. ' }, { date: '2026-12-21', reflection: '' }];
  const notes = [note('a', 0, { label: 'quote' }), note('b', 10)];
  assert.deepEqual(noteEntries(notes, days).map(entry => entry.id), ['a', 'b']);
  assert.deepEqual(noteEntries(notes, days, { searching: true }).map(entry => entry.id), ['a', '2026-12-20', 'b']);
  assert.deepEqual(noteEntries(notes, days, { searching: true, term: 'binh tinh' }).map(entry => entry.kind), ['day']);
  assert.deepEqual(noteEntries(notes, days, { searching: true, filter: 'quote' }).map(entry => entry.id), ['a']);
});
