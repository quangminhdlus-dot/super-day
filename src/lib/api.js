import { blankData, normalizeData } from './domain.js';
const config = window.SUPER_DAY_CONFIG || {};
export const configured = Boolean(config.supabaseUrl && config.supabaseAnonKey);
let client;
export async function getClient() {
  if (!configured) throw Error('Ứng dụng chưa được kết nối Supabase.');
  if (!client) {
    // Official Supabase SDK, loaded only for real accounts. No custom authentication system.
    const { createClient } = await import('../../vendor/supabase.js');
    client = createClient(config.supabaseUrl, config.supabaseAnonKey, { db: { schema: 'super_day' }, auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'super-day-auth' } });
  }
  return client;
}
async function rows(table) {
  const db = await getClient(); let result = [];
  for (let start = 0; ; start += 500) {
    const order = { profiles: 'id', reminder_settings: 'kind', habits: 'created_at', lifestyle_settings: 'user_id', notes: 'created_at' }[table] || 'date';
    const { data, error } = await db.from(table).select('*').order(order).range(start, start + 499);
    if (error) throw error; result.push(...data); if (data.length < 500) return result;
  }
}
export async function loadAccount() {
  const [profiles, days, tasks, reminders, habits, lifestyle, habitLogs, habitReviews, notes] = await Promise.all(['profiles', 'days', 'tasks', 'reminder_settings', 'habits', 'lifestyle_settings', 'habit_logs', 'habit_reviews', 'notes'].map(rows));
  return normalizeData({ profile: profiles[0] || blankData().profile, days, tasks, reminders, habits, lifestyle: lifestyle[0], habitLogs: habitLogs.map(({ user_id, ...log }) => log), habitReviews: habitReviews.map(({ user_id, ...review }) => review), notes: notes.map(({ user_id, updated_at, ...note }) => note) });
}
export async function loadWorkspaceList(owner, kind) {
  const db = await getClient();
  if (kind === 'events') {
    const { data, error } = await db.rpc('load_calendar_events', { p_owner: owner });
    if (error) throw error;
    if (!Array.isArray(data?.items)) throw Error('Chưa nhận được lịch trình từ máy chủ.');
    return data;
  }
  const { data, error } = await db.from('workspace_lists').select('items,revision').eq('user_id', owner).eq('collection', kind).maybeSingle();
  if (error) throw error;
  return data || { items: [], revision: null };
}
export async function writeWorkspaceList(owner, kind, revision, items) {
  const db = await getClient();
  if (kind === 'events') {
    const { data, error } = await db.rpc('write_calendar_events', { p_owner: owner, p_revision: revision, p_items: items });
    if (error) throw error;
    if (typeof data !== 'string') throw Error('Chưa xác nhận được lịch trình trên máy chủ.');
    await edge('calendar').catch(() => {}); // The server queue retains pending reminders if push is unavailable.
    return (await loadWorkspaceList(owner, kind).catch(() => null))?.items;
  }
  const { data, error } = await db.rpc('write_workspace_list', { p_owner: owner, p_collection: kind, p_revision: revision, p_items: items });
  if (error) throw error;
  if (typeof data !== 'string') throw Error('Chưa xác nhận được bản đồng bộ.');
}
export async function confirmCalendarReminders(items, day) {
  const db = await getClient();
  const { data, error } = await db.rpc('confirm_calendar_in_app_reminders', {
    p_events: items.map(item => ({ id: item.id, version: item.reminderVersion })),
    p_day: day,
  });
  if (error) throw error;
  if (!Array.isArray(data)) throw Error('Chưa nhận được xác nhận lịch từ máy chủ.');
  return new Set(data);
}
export async function loadCoachReports() {
  const db = await getClient();
  const { data, error } = await db.from('coach_reports').select('*').order('created_at', { ascending: false }).limit(20);
  if (error) throw error;
  return data || [];
}
export async function saveCoachReport({ scope, mode, question, model, report }) {
  const db = await getClient();
  const { data, error } = await db.rpc('save_coach_report', { p_scope: scope, p_mode: mode, p_question: question || '', p_model: model || '', p_report: report });
  if (error) throw error;
  return data;
}
export async function markCoachApplied(id, index) {
  const db = await getClient();
  const { data, error } = await db.rpc('mark_coach_applied', { p_id: id, p_index: index });
  if (error) throw error;
  return data;
}
export async function mutate(op) {
  const db = await getClient();
  const { data, error } = op.kind === 'delete-task'
    ? await db.rpc('delete_unfinished_task', { p_mutation_id: op.id, p_task_id: op.payload.id })
    : op.kind === 'note' ? await db.rpc('save_note', { p_mutation_id: op.id, p_payload: op.payload })
    : await db.rpc('mutate', { p_mutation_id: op.id, p_kind: op.kind, p_payload: op.payload });
  if (error) throw error; return data;
}
export async function edge(action, options = {}) {
  const db = await getClient(); const { data, error } = await db.functions.invoke('reminders', { body: { action, ...options } });
  if (error || data?.error) {
    let message = data?.error;
    if (!message && error?.context) try { message = (await error.context.json()).error; } catch {}
    throw Error(message || 'Chưa thể kết nối hệ thống thông báo. Kiểm tra cấu hình và thử lại.');
  }
  return data;
}
export { config };
