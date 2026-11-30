import test from 'node:test';
import assert from 'node:assert/strict';
import { applyWorkspaceChanges, ideaStatus, workspaceChange } from '../src/lib/workspace-store.js';

test('calendar imports preserve newer server values and do not revive deleted events', () => {
  const local = { id: 'local', title: 'Lịch cũ' };
  const initial = { id: 'shared', title: 'Bản cũ' };
  const remote = { id: 'shared', title: 'Bản mới' };
  const archived = { id: 'archived', title: 'Đã xóa', removed: true };
  const imported = { id: 'import', import: true, add: [initial, local, archived], patches: [], remove: [], order: [] };
  const merged = applyWorkspaceChanges('events', [remote, archived], [imported, imported]);
  assert.deepEqual(merged, [remote, archived, local]);
  const removed = workspaceChange('events', [remote, local], [local], 'remove');
  assert.equal(applyWorkspaceChanges('events', merged, [removed, imported]).find(item => item.id === 'shared').removed, true);
});

test('Legacy ideas stay active and an offline status update preserves a remote content edit', () => {
  const old = { id: 'a', title: 'Ý tưởng cũ', note: 'Bản đầu', category: 'Sản phẩm' };
  assert.equal(ideaStatus(old), 'active');
  const toTrash = workspaceChange('ideas', [old], [{ ...old, status: 'deleted' }], 'one');
  const remote = { ...old, note: 'Bản sửa ở thiết bị khác' };
  assert.deepEqual(applyWorkspaceChanges('ideas', [remote], [toTrash, toTrash]), [{ ...remote, status: 'deleted' }]);
});

test('Reordering a known roadmap keeps other devices’ additions and a legacy import cannot revive a removed phase', () => {
  const a = { id: 'a', title: 'A', note: 'A', position: 1 };
  const b = { id: 'b', title: 'B', note: 'B', position: 2 };
  const c = { id: 'c', title: 'C', note: 'C', position: 3 };
  const reorder = workspaceChange('phases', [a, b], [b, a], 'move');
  const ordered = applyWorkspaceChanges('phases', [a, b, c], [reorder]);
  assert.deepEqual(ordered.map(item => [item.id, item.position]), [['b', 1], ['a', 2], ['c', 3]]);
  const remove = workspaceChange('phases', ordered, ordered.slice(1), 'remove');
  const removed = applyWorkspaceChanges('phases', ordered, [remove]);
  const importOld = { id: 'legacy', import: true, add: [a, b], patches: [], remove: [], order: [] };
  const end = applyWorkspaceChanges('phases', removed, [importOld]);
  assert.deepEqual(end.filter(item => !item.removed).map(item => [item.id, item.position]), [['a', 1], ['c', 2]]);
  assert.equal(end.find(item => item.id === 'b').removed, true);
});
