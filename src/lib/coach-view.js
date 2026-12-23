// Trợ lý (anh chốt 23/12/2026): màn riêng, báo cáo AI có đề xuất bấm Áp dụng. AI chỉ đề xuất; mỗi đề xuất được kiểm lại
// trên máy (actionToChange) và đi qua cùng đường lưu với thẻ thói quen. Số liệu gửi đi do mã tính, không do AI tính.
import { coachFacts, localSignals, actionToChange } from './coach.js';
import { shiftDate } from './domain.js';
import * as api from './api.js';

const CONSENT_KEY = 'super-day:coach-consent:v1';
const dmy = date => date ? `${date.slice(8, 10)}/${date.slice(5, 7)}` : '';
const SEVERITY = { high: 'Cao', medium: 'Vừa', low: 'Nhẹ' };

export function createCoachView({ data, today, queue, icon, e, openDialog, dialog, toast, rerender, authorize, baseUrl, isDemo, pushReady = () => true, storage = localStorage }) {
  const state = { reports: [], loaded: false, loading: false, busy: false, busyScope: null, error: '', open: null };
  const consented = () => { try { return storage.getItem(CONSENT_KEY) === '1'; } catch { return false; } };
  const habitName = id => data().habits.find(h => h.id === id)?.name || '';

  async function ensureLoaded() {
    if (state.loaded || state.loading || isDemo()) return;
    state.loading = true;
    try { state.reports = await api.loadCoachReports(); state.loaded = true; }
    catch { state.loaded = true; }
    finally { state.loading = false; rerender(); }
  }
  const latest = scope => state.reports.find(r => r.scope === scope);

  function reportHtml(row, { compact = false } = {}) {
    const r = row.report || {};
    const list = (items, render) => items?.length ? items.map(render).join('') : '';
    const problems = list(r.problems, p => `<li class="coach-problem sev-${e(p.severity)}"><div><span class="sev-chip">${SEVERITY[p.severity] || ''}</span><strong>${e(p.title)}</strong></div><p>${e(p.evidence)}</p>${p.habit_id && habitName(p.habit_id) ? `<button type="button" class="text-button" data-habit-action="open" data-id="${e(p.habit_id)}">${e(habitName(p.habit_id))} ${icon('chevron')}</button>` : ''}</li>`);
    const actions = list(r.actions, (a, i) => {
      const applied = (row.applied || []).includes(i), check = actionToChange(data(), a, today());
      const button = applied ? `<span class="coach-applied">${icon('check')} Đã áp dụng</span>`
        : check.ok ? `<button type="button" class="secondary-button coach-apply" data-coach-action="apply" data-report="${e(row.id)}" data-index="${i}">Áp dụng</button>`
        : `<span class="coach-skip">${e(check.error)}</span>`;
      return `<li class="coach-action ${applied ? 'is-applied' : ''}"><div><strong>${e(a.title)}</strong>${a.text ? `<p class="coach-text">${e(a.text)}</p>` : ''}${a.why ? `<p>${e(a.why)}</p>` : ''}${habitName(a.habit_id) ? `<small>${e(habitName(a.habit_id))}</small>` : ''}</div>${button}</li>`;
    });
    return `<article class="coach-report ${compact ? 'compact' : ''}" data-report-id="${e(row.id)}">
      <header><time datetime="${e(row.created_at || '')}">${e(dmy(row.generated_on))}</time>${row.mode === 'ask' && row.question ? `<q>${e(row.question)}</q>` : ''}</header>
      ${r.answer ? `<p class="coach-answer">${e(r.answer)}</p>` : ''}${r.summary ? `<p class="coach-summary">${e(r.summary)}</p>` : ''}
      ${r.strengths?.length ? `<ul class="coach-strengths">${list(r.strengths, s => `<li>${icon('check')}<span>${e(s)}</span></li>`)}</ul>` : ''}
      ${r.problems?.length ? `<h3 class="review-group">Vấn đề</h3><ul class="coach-problems">${problems}</ul>` : ''}
      ${r.actions?.length ? `<h3 class="review-group">Đề xuất</h3><ul class="coach-actions">${actions}</ul>` : ''}
      ${r.question ? `<p class="coach-question">${icon('spark')} ${e(r.question)}</p>` : ''}</article>`;
  }

  // Khối báo cáo gần nhất của một thói quen, đặt cuối màn tiến trình.
  function reportFor(habitId) {
    ensureLoaded();
    const row = latest(habitId);
    const busy = state.busy && state.busyScope === habitId ? `<p class="coach-busy" role="status"><span class="coach-spin" aria-hidden="true"></span>Đang đọc số liệu…</p>` : '';
    if (!row && !busy) return '';
    return `<section class="panel detail-block coach-block" aria-labelledby="hd-coach"><div class="section-top"><h2 id="hd-coach">${icon('spark')} Trợ lý</h2></div>${busy}${row ? reportHtml(row, { compact: true }) : ''}${state.error && state.busyScope === habitId ? `<p class="coach-error" role="alert">${e(state.error)}</p>` : ''}</section>`;
  }

  // Nhắc báo cáo tuần: tối Chủ nhật 20:00, mặc định tắt. Nhắc chỉ mở Trợ lý, không tự gọi AI.
  function weekRow() {
    const r = isDemo() ? null : data().reminders.find(x => x.kind === 'coach_week');
    if (!r) return '';
    const hint = r.enabled && !pushReady() ? `<small class="coach-week-hint"><button type="button" class="text-button" data-nav="settings">Bật thông báo ở Cài đặt</button> để nhận nhắc.</small>` : '';
    return `<section class="panel coach-week" aria-label="Nhắc báo cáo tuần"><div class="reminder-row"><span class="reminder-icon">${icon('bell')}</span><div><strong>Nhắc báo cáo tuần</strong><small>Chủ nhật ${e(String(r.time).slice(0, 5))}. Chạm vào nhắc thì Trợ lý đọc tuần của anh.</small>${hint}</div><button type="button" class="toggle ${r.enabled ? 'on' : ''}" role="switch" aria-checked="${r.enabled}" aria-label="Bật tắt nhắc báo cáo tuần" data-reminder-toggle="coach_week"><span></span></button></div></section>`;
  }

  function render() {
    ensureLoaded();
    const signals = localSignals(data(), today());
    const [first, ...rest] = state.reports;
    const busy = state.busy && state.busyScope === 'all';
    const signalHtml = signals.length ? `<section class="panel coach-signals" aria-labelledby="coach-sig"><div class="section-top"><h2 id="coach-sig">Dấu hiệu</h2><span class="count-badge">${signals.length}</span></div><ul class="week-tips">${signals.map(s => `<li class="tip-${e(s.kind)} sev-${s.severity}"><p><strong>${e(s.title)}</strong> ${e(s.text)}</p>${s.habit_id ? `<button type="button" class="icon-button habit-icon" data-habit-action="open" data-id="${e(s.habit_id)}" aria-label="Xem ${e(habitName(s.habit_id))}" title="Xem tiến trình">${icon('chevron')}</button>` : ''}</li>`).join('')}</ul></section>` : '';
    return `<button type="button" class="text-button habits-back" data-nav="today">${icon('chevron', 'left')} Hôm nay</button>
      <div class="page-heading simple"><div><h1>Trợ lý</h1></div></div>
      <div class="coach-layout"><div class="coach-main">
        <section class="panel coach-ask" aria-label="Hỏi Trợ lý">
          <button type="button" class="primary-button coach-run" data-coach-action="run" ${state.busy ? 'disabled' : ''}>${icon('spark')} Phân tích lối sống</button>
          <form class="coach-form" data-coach-form><label class="sr-only" for="coach-q">Câu hỏi cho Trợ lý</label><input id="coach-q" name="q" maxlength="500" autocomplete="off" placeholder="Hỏi về thói quen của bạn" ${state.busy ? 'disabled' : ''}><button type="submit" class="icon-button coach-send" aria-label="Gửi câu hỏi" title="Gửi" ${state.busy ? 'disabled' : ''}>${icon('send')}</button></form>
          ${busy ? `<p class="coach-busy" role="status"><span class="coach-spin" aria-hidden="true"></span>Đang đọc số liệu của bạn…</p>` : ''}
          ${state.error && state.busyScope === 'all' ? `<p class="coach-error" role="alert">${e(state.error)}</p>` : ''}
        </section>
        ${first ? `<section class="panel coach-latest" aria-label="Báo cáo mới nhất">${reportHtml(first)}</section>` : ''}
        ${rest.length ? `<section class="panel coach-history" aria-labelledby="coach-hist"><div class="section-top"><h2 id="coach-hist">Trước đó</h2></div>${rest.map(r => `<details data-report-id="${e(r.id)}"><summary><time>${e(dmy(r.generated_on))}</time> ${e(r.mode === 'ask' ? r.question : (r.report?.summary || '').slice(0, 90))}</summary>${reportHtml(r, { compact: true })}</details>`).join('')}</section>` : ''}
      </div><div class="coach-side">${signalHtml}${weekRow()}<p class="coach-note">Do AI viết từ số liệu của bạn. Hãy đọc lại trước khi làm.</p></div></div>`;
  }

  function askConsent(next) {
    openDialog('Trợ lý', `<div class="coach-consent"><p class="dialog-copy">Trợ lý gửi điểm, lý do và ghi chú của các thói quen tới OpenAI qua máy chủ riêng của Super Day để phân tích. Không gửi email hay tên tài khoản. Máy chủ không lưu gì.</p>
      <div class="button-row"><button type="button" class="primary-button" data-coach-action="consent">Đồng ý và tiếp tục</button><button type="button" class="secondary-button" data-dialog-close>Để sau</button></div></div>`);
    pendingConsent = next;
  }
  let pendingConsent = null;

  async function run({ mode = 'review', scope = 'all', question = '' } = {}) {
    if (isDemo()) return toast('Đăng nhập để dùng Trợ lý.');
    if (state.busy) return;
    if (!consented()) return askConsent(() => run({ mode, scope, question }));
    if (!data().habits.some(h => h.zone !== 'queue') && !data().habits.length) return toast('Chưa có thói quen để phân tích.');
    Object.assign(state, { busy: true, busyScope: scope, error: '' });
    rerender();
    try {
      const token = await authorize();
      const facts = coachFacts(data(), today(), { scope });
      const response = await fetch(`${baseUrl}/api/coach`, {
        method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, question, facts }), signal: AbortSignal.timeout(100000),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw Error(body.error || 'Trợ lý chưa trả lời được. Thử lại sau.');
      const saved = await api.saveCoachReport({ scope, mode, question, model: body.model, report: body.report });
      state.reports = [saved, ...state.reports.filter(r => r.id !== saved.id)].slice(0, 20);
      state.loaded = true;
    } catch (error) {
      state.error = error?.name === 'TimeoutError' ? 'Trợ lý trả lời quá lâu. Thử lại sau.' : (error?.message || 'Trợ lý chưa trả lời được.');
    } finally {
      state.busy = false; rerender();
    }
  }

  // Mở từ nhắc tối Chủ nhật (?auto=week): phân tích một lần cho hôm nay rồi thôi. Đã có báo cáo tổng quan hôm nay thì không gọi lại.
  let autoDone = false;
  async function autoRun() {
    if (autoDone || isDemo()) return;
    autoDone = true;
    if (!state.loaded) { try { state.reports = await api.loadCoachReports(); } catch { /* Không tải được thì vẫn cho chạy. */ } state.loaded = true; }
    if (state.reports.some(r => r.scope === 'all' && r.mode === 'review' && r.generated_on === today())) return rerender();
    return run({ mode: 'review', scope: 'all' });
  }

  function apply(reportId, index) {
    const row = state.reports.find(r => r.id === reportId), action = row?.report?.actions?.[index];
    if (!row || !action) return;
    const change = actionToChange(data(), action, today());
    if (!change.ok) return toast(change.error);
    const h = change.habit, date = today();
    queue('habit', { id: h.id, today: date, patch: change.patch, expected: change.expected });
    row.applied = [...new Set([...(row.applied || []), index])];
    if (!isDemo()) api.markCoachApplied(row.id, index).catch(() => {});
    rerender();
    toast(`Đã áp dụng: ${action.title}`, [{ label: 'Hoàn tác', run: () => { queue('habit', { id: h.id, today: date, patch: change.expected, expected: change.patch }); row.applied = (row.applied || []).filter(i => i !== index); rerender(); } }]);
  }

  function handle(el) {
    const action = el.dataset.coachAction;
    if (action === 'run') return run({ mode: 'review', scope: 'all' });
    if (action === 'habit') return run({ mode: 'review', scope: el.dataset.id });
    if (action === 'apply') return apply(el.dataset.report, Number(el.dataset.index));
    if (action === 'consent') { try { storage.setItem(CONSENT_KEY, '1'); } catch { /* Trình duyệt chặn lưu: hỏi lại lần sau. */ } dialog.close(); const next = pendingConsent; pendingConsent = null; return next?.(); }
  }
  function submit(form) {
    const question = String(new FormData(form).get('q') || '').trim();
    if (!question) return;
    return run({ mode: 'ask', scope: 'all', question });
  }
  return { render, reportFor, handle, submit, ensureLoaded, state, run, apply, autoRun };
}
