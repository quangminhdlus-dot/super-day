// Màn tiến trình của MỘT thói quen (anh chốt 23/12/2026): mỗi thói quen có chỗ riêng để quan sát điểm, nhịp tuần,
// ngày yếu, lý do và ghi chú. Chỉ vẽ lại số liệu do coach.js tính; không ghi gì vào dữ liệu.
import { isTraining, difficultyLabel, difficultyOf, daysLabel, WEEKDAYS, PARTS, LOW_SCORE } from './domain.js';
import { habitProgress, localSignals } from './coach.js';

const fmt = n => n === null || n === undefined ? '–' : String(n).replace('.', ',');
const level = score => score === null || score === undefined ? 0 : score < LOW_SCORE ? 1 : score < 7 ? 2 : score < 9 ? 3 : 4;
const dm = date => `${+date.slice(8, 10)}/${+date.slice(5, 7)}`;
const dmy = date => date ? `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}` : '';
const PART_WORD = Object.fromEntries(PARTS);
const STATE = {
  new: ['new', 'Mới bắt đầu'], steady: ['steady', 'Đều'], strong: ['strong', 'Rất tốt'], slipping: ['slipping', 'Đang đi xuống'], stalled: ['stalled', 'Đang bỏ trống'],
};

export function createHabitDetail({ data, today, icon, e, reportFor = () => '' }) {
  const delta = value => value === null ? '' : `<span class="life-delta ${value > 0 ? 'up' : value < 0 ? 'down' : ''}" aria-label="${value >= 0 ? 'Tăng' : 'Giảm'} ${fmt(Math.abs(value))} so với 30 ngày trước đó">${value > 0 ? '▲' : value < 0 ? '▼' : '■'} ${fmt(Math.abs(value))}</span>`;

  function heat(p) {
    const cols = p.grid.map(week => `<div class="heat-col">${week.map(cell => {
      if (cell.future) return '<i class="heat-cell future"></i>';
      const label = `${dm(cell.date)}: ${cell.score === null ? (cell.due ? 'chưa chấm' : 'nghỉ') : cell.score + ' điểm'}`;
      return `<i class="heat-cell ${cell.score !== null ? 'lv-' + level(cell.score) : cell.due ? 'blank' : 'off'}" title="${label}"></i>`;
    }).join('')}</div>`).join('');
    const scored = p.grid.flat().filter(c => c.score !== null && c.score !== undefined).length;
    return `<section class="panel detail-block" aria-labelledby="hd-heat"><div class="section-top"><h2 id="hd-heat">8 tuần</h2><span class="heat-legend" aria-hidden="true"><i class="heat-cell lv-1"></i><i class="heat-cell lv-2"></i><i class="heat-cell lv-3"></i><i class="heat-cell lv-4"></i></span></div>
      <div class="heat" role="img" aria-label="Lưới 8 tuần gần nhất: ${scored} ngày đã chấm, điểm trung bình 30 ngày ${fmt(p.w30.avg)}"><div class="heat-days" aria-hidden="true">${WEEKDAYS.map(([, l]) => `<span>${l}</span>`).join('')}</div><div class="heat-grid">${cols}</div></div></section>`;
  }
  function weeks(p) {
    const bars = p.weeks.map((w, i) => `<li><span class="wk-bar"><i class="${w.avg !== null && w.avg < LOW_SCORE ? 'low' : ''}" style="height:${w.avg === null ? 0 : w.avg * 10}%"></i></span><b>${fmt(w.avg)}</b><small>${dm(w.from)}</small></li>`).join('');
    return `<section class="panel detail-block" aria-labelledby="hd-weeks"><div class="section-top"><h2 id="hd-weeks">Điểm theo tuần</h2></div><ul class="wk-bars" aria-label="Điểm trung bình 8 tuần gần nhất">${bars}</ul></section>`;
  }
  function weekdays(p) {
    const real = p.weekdays.filter(x => x.avg !== null && x.scored >= 2);
    const weak = real.length >= 4 ? [...real].sort((a, b) => a.avg - b.avg)[0] : null;
    return `<section class="panel detail-block" aria-labelledby="hd-days"><div class="section-top"><h2 id="hd-days">Ngày trong tuần</h2></div><ul class="wd-row">${p.weekdays.map((x, i) => `<li class="${weak && weak.day === x.day ? 'weak' : ''}"><span class="wd-bar"><i style="height:${x.avg === null ? 0 : x.avg * 10}%"></i></span><b>${fmt(x.avg)}</b><small>${WEEKDAYS[i][1]}</small></li>`).join('')}</ul></section>`;
  }
  function reasons(p) {
    if (!p.reasons.length && !p.notes.length) return '';
    const chips = p.reasons.length ? `<ul class="reason-list" aria-label="Lý do điểm dưới 5">${p.reasons.map(r => `<li><span>${e(r.tag)}</span><b>${r.count}</b></li>`).join('')}</ul>` : '';
    const notes = p.notes.length ? `<ul class="note-list">${p.notes.map(n => `<li><time>${dm(n.date)}${n.score !== null ? ` · ${n.score}` : ''}</time><p>${e(n.note)}${n.plan ? `<span class="note-plan">Lần sau: ${e(n.plan)}</span>` : ''}</p></li>`).join('')}</ul>` : '';
    return `<section class="panel detail-block" aria-labelledby="hd-why"><div class="section-top"><h2 id="hd-why">Điều cản trở</h2></div>${chips}${notes}</section>`;
  }
  function plan(h) {
    const rows = [['Tín hiệu', h.cue], ['Bản nhỏ nhất', h.tiny_version], ['Bản vừa', h.level_2], ['Bản đầy đủ', h.full_version], ['Niềm vui', h.reward], ['Lý do sâu', h.why]].filter(([, v]) => String(v || '').trim());
    return `<section class="panel detail-block" aria-labelledby="hd-plan"><div class="section-top"><h2 id="hd-plan">Kế hoạch</h2><button type="button" class="icon-button" data-habit-action="edit" data-id="${e(h.id)}" aria-label="Sửa thẻ ${e(h.name)}" title="Sửa thẻ">${icon('pencil')}</button></div>
      ${rows.length ? `<dl class="plan-list">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${e(v)}</dd></div>`).join('')}</dl>` : '<p class="detail-empty">Chưa có.</p>'}</section>`;
  }

  function render(id, back = 'today') {
    const h = data().habits.find(x => x.id === id);
    const backBtn = `<button type="button" class="text-button habits-back" data-nav="${e(back)}">${icon('chevron', 'left')} ${back === 'habits' ? 'Danh sách' : back === 'coach' ? 'Trợ lý' : back === 'journey' ? 'Hành trình' : 'Hôm nay'}</button>`;
    if (!h) return `${backBtn}<div class="panel detail-block"><p class="detail-empty">Không tìm thấy thói quen này.</p></div>`;
    const now = today(), p = habitProgress(data(), h, now);
    const where = isTraining(h) ? 'Đang rèn' : h.zone === 'foundation' ? 'Nhịp sống' : 'Chờ';
    const [stateKey, stateWord] = STATE[p.state];
    const progress = p.day !== null
      ? `<div class="detail-progress"><div class="detail-progress-top"><span><b>Ngày ${p.day}</b>/${p.target}</span><span>${p.left > 0 ? `còn ${p.left} ngày` : 'đã đến mốc'}</span></div><span class="habit-bar" aria-hidden="true"><i style="width:${p.pct}%"></i></span></div>`
      : h.graduated_on ? `<p class="detail-since">${icon('check')} ${dmy(h.graduated_on)}</p>` : '';
    const signals = localSignals(data(), now).filter(s => s.habit_id === h.id);
    const signalList = signals.length ? `<section class="panel detail-block" aria-labelledby="hd-sig"><div class="section-top"><h2 id="hd-sig">Dấu hiệu</h2></div><ul class="week-tips">${signals.map(s => `<li class="tip-${s.kind}"><p><strong>${e(s.title)}</strong> ${e(s.text)}</p></li>`).join('')}</ul></section>` : '';
    const ai = reportFor(h.id);
    const auto = p.auto ? `<span class="detail-auto" title="Điểm mức tự động ${fmt(p.auto.score)} trên 7, ${dmy(p.auto.date)}">Tự động ${fmt(p.auto.score)}/7</span>` : '';
    return `${backBtn}
      <div class="page-heading simple habit-detail-heading"><div><h1>${e(h.name)}</h1><p class="detail-chips"><span class="diff-chip diff-${difficultyOf(h)}">${difficultyLabel(h)}</span><span class="detail-where">${where}</span><span class="detail-where">${e(PART_WORD[h.part_of_day] || '')} · ${e(daysLabel(h.days))}</span>${auto}</p></div>
        <div class="detail-tools"><button type="button" class="icon-button" data-coach-action="habit" data-id="${e(h.id)}" aria-label="Hỏi Trợ lý về ${e(h.name)}" title="Hỏi Trợ lý">${icon('spark')}</button><button type="button" class="icon-button" data-habit-action="edit" data-id="${e(h.id)}" aria-label="Sửa thẻ ${e(h.name)}" title="Sửa thẻ">${icon('pencil')}</button></div></div>
      <section class="panel detail-hero state-${stateKey}" aria-label="Tổng quan">
        <div class="detail-tiles"><div class="detail-tile"><small>7 ngày</small><b>${fmt(p.w7.avg)}</b></div><div class="detail-tile"><small>30 ngày</small><b>${fmt(p.w30.avg)}</b>${delta(p.delta)}</div><div class="detail-tile"><small>Đạt</small><b>${p.rate30 === null ? '–' : p.rate30 + '%'}</b></div></div>
        <p class="detail-state"><span class="state-dot" aria-hidden="true"></span>${stateWord}${p.w30.blank ? ` · ${p.w30.blank} ngày chưa chấm` : ''}</p>${progress}</section>
      ${signalList}
      <div class="detail-grid">${heat(p)}${weeks(p)}${weekdays(p)}${reasons(p)}${plan(h)}</div>
      ${ai}`;
  }
  return { render };
}
