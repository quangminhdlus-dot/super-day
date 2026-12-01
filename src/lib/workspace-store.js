import { calendarReminderKey } from './calendar-reminders.js';

const syncedCollections = ['ideas', 'phases', 'events'];
const eventSchedule = ['date', 'time', 'timezone'];
const serverEventFields = new Set(['startAt', 'reminderVersion', 'dailySeenOn', 'upcomingSeen']);

function withEventSchedule(item, previous) {
  if (eventSchedule.every(field => item[field] === previous[field])) return item;
  return { ...item, startAt: null, reminderVersion: null, dailySeenOn: null, upcomingSeen: false };
}

export function ideaStatus(item) {
  return item.status === 'completed' || item.status === 'deleted' ? item.status : 'active';
}

function orderedPhases(phases) {
  return phases.filter(phase => !phase.removed).sort((a, b) => {
    if (Number.isInteger(a.position) && Number.isInteger(b.position)) return a.position - b.position;
    if (Number.isInteger(a.position)) return -1;
    if (Number.isInteger(b.position)) return 1;
    return (a.start || '').localeCompare(b.start || '');
  });
}

function normalize(kind, items) {
  if (kind !== 'phases') return items;
  const visible = items.filter(item => !item.removed).map((item, index) => ({ ...item, position: index + 1 }));
  return [...visible, ...items.filter(item => item.removed)];
}

export function workspaceChange(kind, before, after, id) {
  const previous = new Map(before.map(item => [item.id, item]));
  const next = new Set(after.map(item => item.id));
  const add = [], patches = [];
  for (const item of after) {
    const current = previous.get(item.id);
    if (!current) { add.push(item); continue; }
    const changed = Object.entries(item).filter(([field, value]) => field !== 'position' &&
      (kind !== 'events' || !serverEventFields.has(field)) && JSON.stringify(current[field]) !== JSON.stringify(value));
    if (changed.length) patches.push({ id: item.id, fields: Object.fromEntries(changed) });
  }
  const remove = before.filter(item => !next.has(item.id)).map(item => item.id);
  const beforeOrder = before.filter(item => next.has(item.id)).map(item => item.id);
  const afterOrder = after.filter(item => previous.has(item.id)).map(item => item.id);
  const order = kind === 'phases' && beforeOrder.some((id, index) => id !== afterOrder[index]) ? after.map(item => item.id) : [];
  return { id, add, patches, remove, order };
}

export function applyWorkspaceChanges(kind, base, changes) {
  let items = base;
  for (const change of changes) {
    const removed = new Set(change.remove);
    const patches = new Map(change.patches.map(patch => [patch.id, patch.fields]));
    items = items.map(item => {
      if ((kind === 'phases' || kind === 'events') && removed.has(item.id)) return { ...item, removed: true };
      if (item.removed || !patches.has(item.id)) return item;
      const updated = { ...item, ...patches.get(item.id) };
      return kind === 'events' ? withEventSchedule(updated, item) : updated;
    });
    const current = new Map(items.map(item => [item.id, item]));
    const added = change.add.filter(item => !current.has(item.id));
    items = kind === 'ideas' && !change.import ? [...added, ...items] : [...items, ...added];
    if (change.order.length) {
      const managed = new Set(change.order);
      const byId = new Map(items.map(item => [item.id, item]));
      const ordered = change.order.filter(id => byId.has(id) && !byId.get(id).removed).map(id => byId.get(id));
      let position = 0;
      items = items.map(item => managed.has(item.id) && !item.removed ? ordered[position++] : item);
    }
  }
  return normalize(kind, items);
}

export function createWorkspaceStore({ owner, cloud, changed }) {
  const pending = new Map();
  const errors = new Map();
  const storageKey = () => 'super-day:workspace:v1:' + owner();
  function read(key) {
    try { return JSON.parse(localStorage.getItem(key)) || {}; }
    catch { return {}; }
  }
  function list(data, kind) {
    const items = Array.isArray(data[kind]) ? data[kind] : [];
    return kind === 'phases' ? orderedPhases(items) : kind === 'events' ? items.filter(item => !item.removed) : items;
  }
  function prepare(data, kind) {
    data.sync ??= {};
    if (Array.isArray(data.sync[kind])) return;
    const add = list(data, kind);
    data.sync[kind] = add.length ? [{ id: crypto.randomUUID(), add, import: true, patches: [], remove: [], order: [] }] : [];
  }
  function snapshot() {
    const data = read(storageKey());
    return Object.fromEntries(syncedCollections.map(kind => [kind, list(data, kind)]));
  }
  function update(kind, updater) {
    const key = storageKey(), data = read(key), before = list(data, kind);
    let after = updater(before);
    if (kind === 'events') {
      const previous = new Map(before.map(item => [item.id, item]));
      after = after.map(item => previous.has(item.id) ? withEventSchedule(item, previous.get(item.id)) : item);
    }
    if (!syncedCollections.includes(kind)) {
      data[kind] = after;
      try { localStorage.setItem(key, JSON.stringify(data)); return true; } catch { return false; }
    }
    const op = workspaceChange(kind, before, after, crypto.randomUUID());
    if (owner().startsWith('account:')) {
      prepare(data, kind);
      if (op.add.length || op.patches.length || op.remove.length || op.order.length) data.sync[kind].push(op);
    }
    const keepRemoved = kind === 'phases' || (kind === 'events' && owner().startsWith('account:'));
    const archived = keepRemoved ? (data[kind] || []).filter(item => item.removed) : [];
    data[kind] = normalize(kind, keepRemoved ? [...after, ...archived,
      ...before.filter(item => op.remove.includes(item.id)).map(item => ({ ...item, removed: true }))] : after);
    try { localStorage.setItem(key, JSON.stringify(data)); } catch { return false; }
    void sync(kind);
    return true;
  }
  async function exchange(key, account, kind) {
    const cached = read(key);
    if (!cached.sync?.[kind]) {
      prepare(cached, kind);
      localStorage.setItem(key, JSON.stringify(cached));
    }
    for (let attempt = 0; attempt < 5 && storageKey() === key; attempt++) {
      const remote = await cloud.load(account, kind);
      if (storageKey() !== key) return;
      const synced = read(key).sync[kind];
      let items = applyWorkspaceChanges(kind, remote.items, synced);
      if (synced.length) {
        try { items = await cloud.write(account, kind, remote.revision, items) || items; }
        catch (error) { if (error.code === '40001' && attempt < 4) continue; throw error; }
      }
      if (storageKey() !== key) return;
      const current = read(key);
      const completed = new Set(synced.map(op => op.id));
      current.sync[kind] = current.sync[kind].filter(op => !completed.has(op.id));
      let next = applyWorkspaceChanges(kind, items, current.sync[kind]);
      if (kind === 'events') {
        // A read that was already in flight may finish after a confirmation.
        const currentFlags = new Map((current.events || []).map(item => [item.reminderVersion, item]));
        next = next.map(item => {
          const previous = item.reminderVersion && currentFlags.get(item.reminderVersion);
          if (!previous) return item;
          return { ...item, dailySeenOn: item.dailySeenOn ?? previous.dailySeenOn,
            upcomingSeen: item.upcomingSeen || previous.upcomingSeen };
        });
      }
      const listChanged = JSON.stringify(current[kind] || []) !== JSON.stringify(next);
      current[kind] = next;
      localStorage.setItem(key, JSON.stringify(current));
      const errorCleared = errors.delete(key + kind);
      if (listChanged || errorCleared || synced.length) changed(kind);
      if (!current.sync[kind].length) return;
    }
    if (storageKey() === key) throw Error('Danh sách vẫn có thay đổi chờ đồng bộ.');
  }
  function sync(kind) {
    const account = owner();
    if (!account.startsWith('account:') || !navigator.onLine || !cloud) return;
    const key = storageKey(), id = key + kind;
    if (pending.has(id)) return pending.get(id);
    const job = exchange(key, account.slice(8), kind).catch(() => {
      if (storageKey() !== key || errors.has(id)) return;
      errors.set(id, true);
      changed(kind);
    }).finally(() => pending.delete(id));
    pending.set(id, job);
    return job;
  }
  function recordReminderConfirmations(items, day) {
    const key = storageKey(), data = read(key);
    const confirmed = new Set(items.map(item => item.key));
    data.events = (data.events || []).map(item => {
      if (item.removed || !confirmed.has(calendarReminderKey(item))) return item;
      return { ...item, ...(day ? { dailySeenOn: day } : { upcomingSeen: true }) };
    });
    localStorage.setItem(key, JSON.stringify(data));
  }
  return { snapshot, update, sync, storageKey, recordReminderConfirmations, syncError: kind => errors.has(storageKey() + kind),
    contains: (kind, id) => read(storageKey())[kind]?.some(item => item.id === id),
    hasCalendarCancellation: () => read(storageKey()).events?.some(item => item.removed && item.cancellingPush),
    hasPending: kind => Boolean(read(storageKey()).sync?.[kind]?.length) };
}
