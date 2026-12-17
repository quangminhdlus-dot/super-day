// Thói quen trong màn Hôm nay (anh chốt 13/12/2026 14:00): hai ô Thói quen rèn luyện và Nhịp sống, nhãn độ khó Dễ, Vừa, Khó,
// "Ngày N/mốc", trang Danh sách thói quen tích ô để đưa ra Hôm nay, giới hạn việc khó. Chia theo buổi giữ từ lát 1 hướng A1.
// Mọi thay đổi đi qua queue() của ứng dụng, nên được giữ khi mất mạng và gửi lại một lần qua RPC mutate.
import { WEEKDAYS, PARTS, DIFFICULTIES, TARGET_DAYS, REASONS, LOW_SCORE, daysLabel, habitsIn, habitLog, weekRate, rhythmDay, difficultyOf, difficultyLabel, targetDays, trainingDay, trainingZone, trainingCounts, isTraining, logScore, hasReason, dayScore, habitAverage, weekSummary, periodSummary, lifestyleSeries, habitReviews, milestoneDue, reviewSuggestion, shiftDate, dateLabel } from './domain.js';

const FIELDS = [
  ['cue', 'Tín hiệu', 'Sau khi… thì tôi…, hoặc một giờ cố định', 1000],
  ['full_version', 'Phiên bản đầy đủ', 'Mức 3: làm trọn khi ngày tốt', 1000],
  ['level_2', 'Phiên bản vừa', 'Mức 2: ngày bình thường làm được (không bắt buộc)', 1000],
  ['tiny_version', 'Phiên bản nhỏ nhất cho ngày tệ', 'Mức 1: nhỏ đến mức ngày tệ nhất vẫn làm được', 1000],
  ['reward', 'Niềm vui ngay lúc làm', 'Điều làm việc này dễ chịu ngay lúc đó', 1000],
  ['why', 'Lý do sâu', 'Vì sao thói quen này quan trọng với bạn', 2000],
];
const BREAK_HINTS = {
  cue: 'Lúc nào bạn hay làm điều muốn bỏ, và bạn sẽ làm gì thay',
  full_version: 'Giữ được trọn vẹn trông như thế nào',
  tiny_version: 'Bước nhỏ nhất để vẫn giữ được trong ngày tệ',
};

const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];
// Bộ mẫu khởi đầu, dựng từ danh sách thói quen trong SPEC.md. Người dùng sửa được mọi ô sau khi thêm.
export const TEMPLATES = Object.freeze([
  { key: 'sleep', difficulty: 3, zone: 'slot', part_of_day: 'morning', day_order: 0, name: 'Nhịp ngủ và dậy', kind: 'build', days: EVERY_DAY, cue: 'Báo thức 5:30', full_version: 'Rời giường trong 15 phút sau 5:30, và tắt đèn lên giường lúc 21:45 đến 22:00', tiny_version: 'Dù đêm trước ngủ muộn vẫn rời giường lúc 5:30, bù bằng giấc trưa ngắn', reward: '', why: '' },
  { key: 'water', difficulty: 1, zone: 'foundation', part_of_day: 'morning', day_order: 1, name: 'Cốc nước ấm buổi sáng', kind: 'build', days: EVERY_DAY, cue: 'Ngay khi rời giường', full_version: '300 đến 500 ml nước ấm', tiny_version: 'Vài ngụm nước ấm', reward: '', why: '' },
  { key: 'breath', difficulty: 1, zone: 'rhythm', part_of_day: 'morning', day_order: 2, name: 'Hơi thở tỏa sáng 5 phút', kind: 'build', days: EVERY_DAY, cue: 'Sau khi uống cốc nước ấm', full_version: 'Ba vòng thở, khoảng 5 phút', tiny_version: 'Một vòng thở', reward: '', why: '' },
  { key: 'vision', difficulty: 1, zone: 'rhythm', part_of_day: 'morning', day_order: 3, name: 'Thiền tầm nhìn 13 phút', kind: 'build', days: EVERY_DAY, cue: 'Sau Hơi thở tỏa sáng', full_version: 'Thiền tầm nhìn 13 phút, kết thúc bằng việc chọn ba việc quan trọng', tiny_version: '3 hơi thở và đọc câu tầm nhìn', reward: '', why: '' },
  { key: 'light', difficulty: 1, zone: 'rhythm', part_of_day: 'morning', day_order: 4, name: 'Ra ánh sáng 10 phút', kind: 'build', days: EVERY_DAY, cue: 'Khi trời sáng; lúc còn tối thì bật đèn sáng ngay khi dậy', full_version: 'Ra ban công hoặc ngoài trời ít nhất 10 phút', tiny_version: 'Mở cửa, đứng ở chỗ sáng 1 phút', reward: '', why: '' },
  { key: 'nap', difficulty: 1, zone: 'foundation', part_of_day: 'day', day_order: 10, name: 'Ngủ trưa 20 phút', kind: 'build', days: EVERY_DAY, cue: 'Sau bữa trưa', full_version: 'Ngủ trưa 20 phút trước 15:00', tiny_version: 'Nhắm mắt nghỉ 5 phút', reward: '', why: '' },
  { key: 'move', difficulty: 3, zone: 'slot', part_of_day: 'day', day_order: 11, name: 'Vận động 30 phút', kind: 'build', days: [1, 2, 3, 4, 5], cue: '', full_version: 'Thứ 2, 4, 6 chạy chậm đều 30 phút ở 132 đến 150 nhịp mỗi phút, hoặc đi bộ khoảng 50 phút. Thứ 3, 5 tập sáu bài cơ bắp, 2 đến 3 lượt', tiny_version: 'Đi bộ nhanh 10 phút', reward: 'Chỉ nghe sách nói hoặc nhạc yêu thích khi tập', why: '' },
  { key: 'plan', difficulty: 1, zone: 'queue', part_of_day: 'evening', day_order: 20, name: 'Viết ba việc cho ngày mai', kind: 'build', days: EVERY_DAY, cue: 'Buổi tối, trước khi khép lại ngày', full_version: '', tiny_version: '', reward: '', why: '' },
  { key: 'english', difficulty: 3, zone: 'queue', part_of_day: 'evening', day_order: 21, name: 'Học tiếng Anh', kind: 'build', days: EVERY_DAY, cue: '', full_version: 'Tối kể bằng tiếng Việt cho Claude, sáng nói lại bằng tiếng Anh', tiny_version: '', reward: '', why: '' },
  { key: 'kind', difficulty: 1, zone: 'queue', part_of_day: 'evening', day_order: 21, name: 'Thiền tử tế với chính mình', kind: 'build', days: [2, 5], cue: 'Tối thứ 3 và thứ 6', full_version: 'Thiền khoảng 10 phút', tiny_version: '', reward: '', why: '' },
  { key: 'bath', difficulty: 1, zone: 'queue', part_of_day: 'evening', day_order: 22, name: 'Tắm nước ấm trước khi ngủ', kind: 'build', days: EVERY_DAY, cue: 'Khoảng 90 phút trước giờ ngủ', full_version: '', tiny_version: '', reward: '', why: '' },
  { key: 'phone', difficulty: 2, zone: 'slot', part_of_day: 'evening', day_order: 23, name: 'Điện thoại ngủ ngoài phòng', kind: 'break', days: EVERY_DAY, cue: '21:00, cắm sạc điện thoại ngoài phòng ngủ', full_version: 'Điện thoại nằm ngoài phòng ngủ cả đêm, dùng đồng hồ báo thức riêng', tiny_version: 'Đặt điện thoại xa giường, ngoài tầm với', reward: 'Một cuốn sách giấy cạnh giường', why: '' },
]);
const PART_LABEL = Object.fromEntries(PARTS);
const SOFT_LIMIT = 8;
// Lát A (anh duyệt 14/12/2026): mọi thói quen rèn luyện chấm 1 đến 10 trên một thanh ngang, chạm là chấm, không đặt sẵn nút.
const PLAN_MARK = '\nLần sau: ';
const DIFF_HINT = { 1: 'Chỉ cần nhớ là làm được', 2: 'Cần cố gắng vài tuần', 3: 'Cần cố gắng nhiều tháng' };

export function createHabitsView({ data, today, queue, icon, e, openDialog, dialog, toast, rerender = () => {} }) {
  const habit = id => data().habits.find(h => h.id === id);
  const limit = () => Number(data().lifestyle.max_slots) || 3;
  const hardLimit = () => Math.min(limit(), Number(data().lifestyle.max_hard) || 2);
  const slotCount = () => habitsIn(data(), 'slot').length;
  const full = () => slotCount() >= limit();
  let tab = 'training';
  let backfill = false; // Chấm bù hôm qua: ô rèn luyện tạm hiện ngày hôm qua.
  const selected = new Set(); // Trang Danh sách thói quen: thói quen đang tích trong mục Chờ.
  const fmt = n => String(n).replace('.', ',');

  // Lý do không đưa được thói quen ra Hôm nay với độ khó d (null là đưa được). Bỏ qua chính nó khi đổi độ khó.
  function blocked(h, d = difficultyOf(h)) {
    const others = data().habits.filter(x => isTraining(x) && x.id !== h?.id);
    if (d === 3 && others.filter(x => difficultyOf(x) === 3).length >= hardLimit()) return `Đã đủ ${hardLimit()} việc khó. Bắt đầu bằng một bản dễ hơn, hoặc chờ một việc khó chuyển sang Nhịp sống.`;
    if (d >= 2 && others.filter(x => x.zone === 'slot').length >= limit()) return `Đã đủ ${limit()} việc khó và vừa. Bắt đầu bằng một bản dễ, hoặc chờ một việc chuyển sang Nhịp sống.`;
    return null;
  }
  const chip = h => chipHtml(h);
  const chipHtml = h => `<span class="diff-chip diff-${difficultyOf(h)}">${difficultyLabel(h)}</span>`;
  const dayBadge = (h, date) => { const n = trainingDay(h, date), t = targetDays(h); return `<span class="habit-day" aria-label="Ngày ${n} trên ${t}"><b>Ngày ${n}</b>/${t}</span>`; };
  const bar = (h, date) => `<span class="habit-bar" aria-hidden="true"><i style="width:${Math.min(100, trainingDay(h, date) / targetDays(h) * 100).toFixed(1)}%"></i></span>`;

  function button(action, label, id, attrs = '', cls = 'habit-action') {
    return `<button type="button" class="${cls}" data-habit-action="${action}" data-id="${e(id)}" ${attrs}>${label}</button>`;
  }
  const pick = (h, on) => `<button type="button" class="habit-box ${on ? 'on' : ''}" role="checkbox" aria-checked="${on}" data-habit-action="select" data-id="${e(h.id)}" aria-label="Chọn ${e(h.name)}">${on ? icon('check') : ''}</button>`;
  const nameBtn = (h, inner) => `<button type="button" class="habit-name-button" data-habit-action="edit" data-id="${e(h.id)}" aria-label="Mở thẻ ${e(h.name)}">${inner}</button>`;
  const iconBtn = (action, glyph, h, label, cls = '') => `<button type="button" class="icon-button habit-icon ${cls}" data-habit-action="${action}" data-id="${e(h.id)}" aria-label="${e(label)}" title="${e(label)}">${icon(glyph)}</button>`;
  const fourWeeks = h => habitAverage(data(), h, shiftDate(today(), -27), today());
  const dmy = date => date ? `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}` : '';

  // Trang Danh sách thói quen (anh chốt 14/12/2026): Chờ có ô tích và thanh hành động Chuyển sang rèn luyện, Xóa;
  // Đang rèn luyện và Nhịp sống ở dưới. Thói quen mới từ nút "+" luôn vào Chờ.
  function row(h, index, list, kind) {
    const date = today();
    if (kind === 'queue') {
      const meta = [PART_LABEL[h.part_of_day] || '', daysLabel(h.days)].filter(Boolean).join(' · ');
      return `<li class="habit-row row-queue ${selected.has(h.id) ? 'is-picked' : ''}" data-habit-id="${e(h.id)}">${pick(h, selected.has(h.id))}
        <div class="habit-row-body"><h3>${nameBtn(h, `${chip(h)}${e(h.name)}${h.kind === 'break' ? ' <span class="habit-kind">Bỏ</span>' : ''}`)}</h3><p class="habit-meta">${e(meta)}</p>
        <div class="habit-actions habit-row-tools">${button('order', icon('chevron', 'up'), h.id, `data-step="-1" aria-label="Đưa ${e(h.name)} lên trước" ${index === 0 ? 'disabled' : ''}`, 'icon-button habit-order')}${button('order', icon('chevron', 'down'), h.id, `data-step="1" aria-label="Đưa ${e(h.name)} xuống sau" ${index === list.length - 1 ? 'disabled' : ''}`, 'icon-button habit-order')}</div></div></li>`;
    }
    if (kind === 'training') {
      const avg4 = fourWeeks(h);
      const meta = [`Ngày ${trainingDay(h, date)}/${targetDays(h)}`, avg4 === null ? 'chưa có điểm' : `điểm 4 tuần ${fmt(avg4)}`, PART_LABEL[h.part_of_day] || ''].filter(Boolean).join(' · ');
      return `<li class="habit-row row-training" data-habit-id="${e(h.id)}"><div class="habit-row-body"><h3>${nameBtn(h, `${chip(h)}${e(h.name)}`)}</h3><p class="habit-meta">${e(meta)}</p></div>
        <div class="habit-actions habit-icons">${iconBtn('graduate', 'sprout', h, `${h.name} đã thành nếp, chuyển sang Nhịp sống`)}${iconBtn('to-queue', 'undo', h, `Đưa ${h.name} về Chờ`)}</div></li>`;
    }
    return `<li class="habit-row row-life" data-habit-id="${e(h.id)}"><div class="habit-row-body"><h3>${nameBtn(h, e(h.name))}</h3><p class="habit-meta habit-graduated">${h.graduated_on ? `${icon('check')} ${dmy(h.graduated_on)}` : icon('check')}</p></div>
      <div class="habit-actions habit-icons">${iconBtn('toggle', 'undo', h, `Rèn lại ${h.name}`)}</div></li>`;
  }
  function list(kind) {
    const all = data().habits;
    const items = kind === 'training' ? all.filter(isTraining).sort((a, b) => (a.day_order || 0) - (b.day_order || 0)) : habitsIn(data(), kind === 'queue' ? 'queue' : 'foundation');
    const empty = { training: 'Chưa có.', queue: 'Chưa có.', life: 'Chưa có.' }[kind];
    return `<ol class="habit-list">${items.map((h, i, l) => row(h, i, l, kind)).join('') || `<li class="habit-none">${empty}</li>`}</ol>`;
  }
  function render() {
    const c = trainingCounts(data()), queueList = habitsIn(data(), 'queue');
    for (const id of [...selected]) if (!queueList.some(h => h.id === id)) selected.delete(id);
    const actions = selected.size ? `<div class="habit-bulk" role="region" aria-label="Thao tác với ${selected.size} thói quen đã chọn"><span class="habit-bulk-count" aria-hidden="true">${icon('check')} ${selected.size}</span><button type="button" class="habit-bulk-icon habit-bulk-move" data-habit-action="bulk-move" aria-label="Chuyển sang rèn luyện" title="Chuyển sang rèn luyện">${icon('plus')}</button><button type="button" class="habit-bulk-icon habit-bulk-delete" data-habit-action="bulk-delete" aria-label="Xóa" title="Xóa">${icon('trash')}</button></div>` : '';
    return `<button type="button" class="text-button habits-back" data-nav="today">${icon('chevron', 'left')} Hôm nay</button>
      <div class="page-heading simple habits-heading"><div><h1>Danh sách thói quen</h1></div>
      <button type="button" class="habit-plus" data-habit-action="add" aria-label="Thêm thói quen">${icon('plus')}</button></div>
      <div class="habits-layout">
        <section class="panel habit-zone-panel zone-queue" aria-labelledby="list-queue"><div class="section-top"><h2 id="list-queue">Chờ</h2><span class="count-badge">${queueList.length}</span></div>${list('queue')}${actions}</section>
        <section class="panel habit-zone-panel zone-training" aria-labelledby="list-training"><div class="section-top"><h2 id="list-training">Đang rèn luyện</h2><span class="count-badge">${c.total} · ${c.hard}/${hardLimit()} khó</span></div>${list('training')}</section>
        <section class="panel habit-zone-panel zone-life" aria-labelledby="list-life"><div class="section-top"><h2 id="list-life">Nhịp sống</h2><span class="count-badge">${habitsIn(data(), 'foundation').length}</span></div>${list('life')}</section>
      </div>`;
  }

  // Màn Hôm nay: hai ô Thói quen rèn luyện và Nhịp sống (trên máy tính nằm cạnh nhau), chia theo buổi.
  // Thanh điểm (chống chạm nhầm 15/12/2026): trên màn cảm ứng chỉ kéo được từ núm tròn, lướt dọc luôn là cuộn trang;
  // chạm vào ô số để chọn điểm bằng một chạm; chuột chạm đâu trên thanh cũng được; phím mũi tên và phím số vẫn chấm.
  const pct = v => ((v - 1) / 9 * 100).toFixed(1);
  function scoreBar(h, log, date) {
    const v = logScore(log), id = e(h.id), name = e(h.name), low = v !== null && v < LOW_SCORE;
    const reason = log && v !== null && v < LOW_SCORE ? `<p class="score-reason">${hasReason(log) ? `${e([...(log.reason_tags || []), String(log.note || '').split(PLAN_MARK)[0].trim()].filter(Boolean).join(' · '))}` : ''} <button type="button" class="icon-button score-reason-edit" data-habit-action="score-open" data-id="${id}" data-date="${date}" aria-label="${hasReason(log) ? 'Sửa lý do' : 'Ghi lý do'} ${name}" title="${hasReason(log) ? 'Sửa lý do' : 'Ghi lý do'}">${icon('pencil')}</button></p>` : '';
    return `<div class="score-row"><div class="score-bar ${v === null ? 'empty' : ''} ${low ? 'low' : ''}" role="slider" tabindex="0" aria-label="Điểm ${name}" aria-valuemin="1" aria-valuemax="10" ${v === null ? '' : `aria-valuenow="${v}"`} aria-valuetext="${v === null ? 'Chưa chấm' : v + ' điểm'}" data-score-id="${id}" data-date="${date}" data-saved="${v ?? ''}" style="--p:${v === null ? pct(5) : pct(v)}%">
        <span class="score-rail"><span class="score-low-zone"></span><span class="score-fill"></span><span class="score-ticks" aria-hidden="true">${'<i></i>'.repeat(10)}</span><span class="score-knob"></span></span></div>
      <button type="button" class="score-value ${v === null ? 'none' : low ? 'low' : ''}" data-habit-action="score-open" data-id="${id}" data-date="${date}" aria-label="${v === null ? 'Chấm điểm' : 'Đổi điểm, ghi chú hoặc bỏ điểm'} ${name}">${v === null ? '–' : v}</button></div>${reason}`;
  }
  const milestoneLine = (h, date) => !backfill && milestoneDue(h, date) ? `<button type="button" class="milestone-call" data-habit-action="milestone" data-id="${e(h.id)}">${icon('sprout')} Đã đến mốc ${targetDays(h)} ngày. Xem lại thói quen này</button>` : '';
  function todayRow({ habit: h, type }, date) {
    const log = habitLog(data(), h.id, date), id = e(h.id), name = e(h.name);
    if (type === 'rest') return `<li class="rhythm-habit rest" data-habit-id="${id}"><button type="button" class="rhythm-name" data-habit-action="edit" data-id="${id}"><strong>${chip(h)}${name}</strong><span>Nghỉ hôm nay · lịch ${e(daysLabel(h.days).toLowerCase())}</span></button></li>`;
    if (type === 'focus' || type === 'light') {
      return `<li class="rhythm-habit focus scored kind-${h.kind}" data-habit-id="${id}"><div class="rhythm-head"><button type="button" class="rhythm-name" data-habit-action="edit" data-id="${id}"><strong>${chip(h)}${name}</strong></button>${dayBadge(h, date)}</div>${scoreBar(h, log, date)}${milestoneLine(h, date)}</li>`;
    }
    // Nhịp sống chỉ để xem (anh chốt 14/12/2026 6:43): vuốt từ phải sang trái hiện hai nút Rèn lại và Xóa.
    const sub = h.cue ? e(h.cue) : '';
    return `<li class="rhythm-habit ${type}" data-habit-id="${id}"><div class="swipe" data-swipe style="--swipe-count:2"><div class="swipe-content life-row"><span class="life-dot" aria-hidden="true"></span><span class="rhythm-name"><strong>${name}</strong>${sub ? `<span>${sub}</span>` : ''}</span></div><div class="swipe-actions"><button type="button" class="swipe-action swipe-restore" data-habit-action="toggle" data-id="${id}" aria-label="Rèn lại ${name}" title="Rèn lại">${icon('undo')}</button><button type="button" class="swipe-action swipe-delete" data-habit-action="delete" data-id="${id}" aria-label="Xóa ${name}" title="Xóa">${icon('trash')}</button></div></div></li>`;
  }
  const groups = (parts, date) => parts.map(part => `<div class="rhythm-part part-${part.key}"><h4 class="rhythm-part-title">${part.label}</h4><ul class="rhythm-list">${part.rows.map(r => todayRow(r, date)).join('')}</ul></div>`).join('');
  function todayBlock(date) {
    const tdate = backfill ? shiftDate(date, -1) : date;
    const tday = rhythmDay(data(), tdate), lday = rhythmDay(data(), date);
    const split = (day, keep) => day.parts.map(p => ({ ...p, rows: p.rows.filter(r => keep(r.type)) })).filter(p => p.rows.length);
    const training = split(tday, t => t !== 'base'), life = split(lday, t => t === 'base');
    const pts = dayScore(data(), tdate);
    const nTraining = data().habits.filter(isTraining).length, nLife = habitsIn(data(), 'foundation').length;
    const dense = nTraining > SOFT_LIMIT ? `<p class="rhythm-note">Đang rèn ${nTraining} việc cùng lúc, hơi nhiều.</p>` : '';
    const trainingEmpty = !training.length ? `<div class="rhythm-empty"><p>Chưa có.</p></div>`
      : !tday.due ? `<div class="rhythm-empty"><p>${backfill ? 'Hôm qua nghỉ.' : 'Hôm nay nghỉ.'}</p></div>` : '';
    const lifeEmpty = !life.length ? `<div class="rhythm-empty"><p>${nLife ? 'Hôm nay nghỉ.' : 'Chưa có.'}</p></div>` : '';
    const tabBtn = (key, label, n) => `<button type="button" role="tab" id="habit-tab-${key}" class="habit-tab ${tab === key ? 'on' : ''}" aria-selected="${tab === key}" aria-controls="habit-panel-${key}" data-habit-action="tab" data-tab="${key}">${label} <span>${n}</span></button>`;
    const score = pts.due ? `<span class="habit-points" data-pop="habit-points" aria-label="Điểm ${pts.avg === null ? 'chưa có' : fmt(pts.avg) + ' trên 10'}, ${pts.scored} trên ${pts.due} đã chấm"><b>${pts.avg === null ? '–' : fmt(pts.avg)}</b>/10 · ${pts.scored}/${pts.due}</span>` : '';
    const banner = backfill ? `<div class="backfill-banner" role="status"><span>${e(dateLabel(tdate, { weekday: 'long' }))}</span><button type="button" class="text-button" data-habit-action="backfill" data-on="0">Về hôm nay</button></div>` : '';
    const backfillLink = !backfill && nTraining ? `<button type="button" class="text-button" data-habit-action="backfill" data-on="1" aria-label="Chấm bù hôm qua">${icon('undo')} Hôm qua</button>` : '';
    return `<section class="rhythm-today habit-panels ${backfill ? 'is-backfill' : ''}" data-tab="${tab}" aria-label="Thói quen hôm nay">
      <div class="habit-tabs" role="tablist" aria-label="Thói quen">${tabBtn('training', 'Thói quen rèn luyện', nTraining)}${tabBtn('life', 'Nhịp sống', nLife)}</div>
      <div class="habit-panel panel-training" id="habit-panel-training" role="tabpanel" aria-labelledby="habit-tab-training">
        <div class="habit-panel-top"><h3>Thói quen rèn luyện</h3><span class="rhythm-count">${score}<button type="button" class="rhythm-help" data-habit-action="help" aria-label="Thói quen rèn luyện và Nhịp sống hoạt động thế nào">?</button></span></div>
        ${banner}${trainingEmpty}${groups(training, tdate)}${dense}
        <div class="rhythm-links"><button type="button" class="text-button habit-list-link" data-nav="habits">Danh sách thói quen ${icon('chevron')}</button>${backfillLink}</div></div>
      <div class="habit-panel panel-life" id="habit-panel-life" role="tabpanel" aria-labelledby="habit-tab-life">
        <div class="habit-panel-top"><h3>Nhịp sống</h3></div>
        ${lifeEmpty}${groups(life, date)}</div></section>`;
  }
  // Tấm ghi điểm: hàng số 1 đến 10 để chấm bằng một chạm (thay cho kéo, theo WCAG 2.5.7);
  // dưới 5 hỏi "Điều gì cản trở hôm nay?" và bắt buộc một lý do; từ 5 chỉ là ghi chú không bắt buộc.
  function openScore(h, date, value) {
    const log = habitLog(data(), h.id, date), v = value ?? logScore(log);
    const low = v !== null && v < LOW_SCORE, tags = log?.reason_tags || [];
    const [note, plan = ''] = String(log?.note || '').split(PLAN_MARK);
    const picker = `<div class="score-picker" role="radiogroup" aria-label="Điểm ${e(h.name)}">${Array.from({ length: 10 }, (_, i) => i + 1).map(n => `<button type="button" role="radio" class="score-pick ${n < LOW_SCORE ? 'low' : ''} ${n === v ? 'on' : ''}" aria-checked="${n === v}" data-habit-action="score-pick" data-id="${e(h.id)}" data-date="${date}" data-score="${n}">${n}</button>`).join('')}</div>`;
    const title = v === null ? 'Chấm điểm' : low ? 'Điều gì cản trở hôm nay?' : 'Ghi chú cho điểm hôm nay';
    openDialog(title, `<form id="habit-score-form" class="score-form" data-id="${e(h.id)}" data-date="${date}" data-score="${v ?? ''}" novalidate>
      <p class="dialog-copy"><strong>${e(h.name)}</strong>${v === null ? '' : `: ${v} điểm`}${date !== today() ? ', hôm qua' : ''}.</p>
      ${picker}
      ${v === null ? '' : `${low ? `<fieldset class="reason-chips"><legend class="sr-only">Lý do</legend>${REASONS.map(r => `<label><input type="checkbox" name="reason" value="${e(r)}" ${tags.includes(r) ? 'checked' : ''}><span>${e(r)}</span></label>`).join('')}</fieldset>` : ''}
      <label for="score-note">${low ? 'Viết thêm' : 'Ghi chú'}</label><textarea id="score-note" name="note" rows="2" maxlength="300" placeholder="${low ? 'Ví dụ: họp đến 19 giờ, chỉ đi bộ 10 phút' : 'Điều gì giúp hôm nay tốt?'}">${e(note.trim())}</textarea>
      ${low ? `<label for="score-plan">Lần sau mình sẽ…</label><input id="score-plan" name="plan" maxlength="150" value="${e(plan.trim())}" placeholder="Ví dụ: đi bộ 10 phút ngay sau bữa trưa">` : ''}
      <p class="habit-form-status" role="alert"></p>
      <div class="button-row"><button class="primary-button" type="submit">Lưu điểm ${v}</button>${log ? `<button type="button" class="text-button" data-habit-action="score-clear" data-id="${e(h.id)}" data-date="${date}">Bỏ chấm</button>` : ''}</div>`}</form>`);
    if (low) dialog.querySelector('.reason-chips input')?.focus();
    else dialog.querySelector('.score-pick.on, .score-pick:nth-child(5)')?.focus();
  }
  // Chọn một số trong tấm ghi điểm: từ 5 lưu ngay (giữ ghi chú đang gõ), dưới 5 mở phần lý do ngay trong tấm.
  function pickScore(h, date, n) {
    const form = dialog.querySelector('#habit-score-form');
    if (n < LOW_SCORE) return openScore(h, date, n);
    const typed = form?.querySelector('#score-note');
    const log = habitLog(data(), h.id, date);
    const note = typed ? typed.value.trim() : String(log?.note || '').split(PLAN_MARK)[0].trim();
    dialog.close();
    if (log?.score === n && note === String(log?.note || '').split(PLAN_MARK)[0].trim()) return;
    queue('habit-log', { habit_id: h.id, date, score: n, reason_tags: [], note });
  }
  function submitScore(form) {
    if (!dialog.open || !dialog.contains(form)) return;
    const h = habit(form.dataset.id); if (!h) { dialog.close(); return; }
    const v = new FormData(form), score = Number(form.dataset.score), reason_tags = v.getAll('reason').map(String);
    const note = String(v.get('note') || '').trim(), plan = String(v.get('plan') || '').trim();
    if (score < LOW_SCORE && !reason_tags.length && !note) return (form.querySelector('.habit-form-status').textContent = 'Điểm dưới 5 cần ít nhất một lý do: chọn một ô hoặc viết vài chữ.');
    queue('habit-log', { habit_id: h.id, date: form.dataset.date, score, reason_tags, note: (note + (plan ? PLAN_MARK + plan : '')).slice(0, 500) });
    dialog.close();
  }
  // Chấm một điểm: từ 5 lưu ngay (giữ ghi chú cũ), dưới 5 mở tấm hỏi lý do và chỉ lưu khi có lý do.
  function commitScore(h, date, value) {
    if (!h || !(value >= 1 && value <= 10)) return;
    const log = habitLog(data(), h.id, date);
    if (value < LOW_SCORE) return openScore(h, date, value);
    if (logScore(log) === value && log?.score) return;
    queue('habit-log', { habit_id: h.id, date, score: value, reason_tags: [], note: String(log?.note || '').split(PLAN_MARK)[0].trim() });
  }
  const valueAt = (bar, x) => { const r = bar.querySelector('.score-rail').getBoundingClientRect(); return Math.max(1, Math.min(10, Math.round((x - r.left) / Math.max(1, r.width) * 9) + 1)); };
  function paint(bar, v) {
    bar.classList.remove('empty'); bar.classList.toggle('low', v < LOW_SCORE); bar.style.setProperty('--p', pct(v) + '%');
    bar.setAttribute('aria-valuenow', v); bar.setAttribute('aria-valuetext', v + ' điểm');
    const box = bar.parentElement.querySelector('.score-value');
    if (box) {
      const changed = box.textContent !== String(v);
      box.textContent = v; box.classList.remove('none'); box.classList.toggle('low', v < LOW_SCORE);
      // Mỗi nấc điểm đổi thì ô số nảy rất nhẹ, như tiếng "tách" của núm vặn.
      if (changed) { box.classList.remove('tick'); void box.offsetWidth; box.classList.add('tick');  bar.dispatchEvent(new CustomEvent('score-tick', { bubbles: true, detail: v })); }
    }
  }
  // Chống chạm nhầm khi cuộn (15/12/2026). Thanh để touch-action: pan-y nên lướt dọc luôn là cuộn trang,
  // và trình duyệt tự gửi pointercancel khi cuộn bắt đầu. Trên màn cảm ứng chỉ núm tròn (vùng chạm 44 px) mới kéo được,
  // và chỉ bắt đầu kéo khi ngón tay đi ngang rõ ràng, hoặc giữ yên trên núm một nhịp ngắn. Chạm chỗ khác trên thanh: không làm gì.
  const DRAG_SLOP = 8, HOLD_MS = 280;
  let activeDrag = null;
  function onKnob(bar, event) {
    const knob = bar.querySelector('.score-knob').getBoundingClientRect();
    const cx = knob.left + knob.width / 2, cy = knob.top + knob.height / 2;
    return Math.abs(event.clientX - cx) <= 24 && Math.abs(event.clientY - cy) <= 24;
  }
  // Khi đang kéo thật thì chặn cuộn trang nếu ngón tay trôi lên xuống (iPhone cần touchmove không thụ động).
  if (typeof document !== 'undefined') document.addEventListener('touchmove', event => { if (activeDrag?.live) event.preventDefault(); }, { passive: false });
  function pointerDown(event) {
    const bar = event.target.closest?.('.score-bar'); if (!bar || event.button > 0 || !event.isPrimary) return false;
    const mouse = event.pointerType === 'mouse';
    if (!mouse && !onKnob(bar, event)) return false;
    if (mouse) event.preventDefault();
    const start = { x: event.clientX, y: event.clientY }, saved = bar.dataset.saved === '' ? null : Number(bar.dataset.saved);
    let v = saved, live = false, timer = 0;
    const drag = { bar, live: false }; activeDrag = drag;
    const goLive = () => {
      if (live) return; live = drag.live = true; clearTimeout(timer);
      try { bar.setPointerCapture(event.pointerId); } catch { /* Old Safari: move events still reach the document. */ }
      bar.focus({ preventScroll: true }); bar.classList.add('dragging');
    };
    bar.classList.add('pressing');
    if (mouse) { goLive(); v = valueAt(bar, event.clientX); paint(bar, v); }
    else timer = setTimeout(goLive, HOLD_MS); // Giữ yên trên núm một nhịp: núm to lên báo đã nhận, rồi kéo đi đâu cũng được.
    const move = ev => {
      if (ev.pointerId !== event.pointerId) return;
      if (!live) {
        const dx = Math.abs(ev.clientX - start.x), dy = Math.abs(ev.clientY - start.y);
        if (dy > DRAG_SLOP && dy >= dx) return end(ev, true); // Đi dọc trước: đó là cuộn trang, bỏ qua.
        if (dx < DRAG_SLOP || dx < dy * 1.2) return;
        goLive();
      }
      bar.classList.add('moving'); v = valueAt(bar, ev.clientX); paint(bar, v);
    };
    const end = (ev, cancel = ev.type === 'pointercancel') => {
      clearTimeout(timer);
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end);
      bar.classList.remove('pressing', 'dragging', 'moving');
      if (activeDrag === drag) activeDrag = null;
      if (cancel || !live || v === null || v === saved) { if (live && v !== saved) rerender(); return; }
      // Nuốt cú click ngay sau khi thả tay, để tấm lý do vừa mở không bị đóng bởi chính cú chạm này.
      const swallow = e2 => { e2.stopPropagation(); e2.preventDefault(); };
      document.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => { document.removeEventListener('click', swallow, { capture: true }); commitScore(habit(bar.dataset.scoreId), bar.dataset.date, v); }, 0);
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
    return true;
  }
  function keyDown(event) {
    const bar = event.target.closest?.('.score-bar'); if (!bar) return false;
    const now = Number(bar.getAttribute('aria-valuenow')) || 0, k = event.key;
    const next = k === 'ArrowRight' || k === 'ArrowUp' ? Math.min(10, (now || 4) + 1) : k === 'ArrowLeft' || k === 'ArrowDown' ? Math.max(1, (now || 6) - 1) : k === 'Home' ? 1 : k === 'End' ? 10 : /^[0-9]$/.test(k) ? (Number(k) || 10) : null;
    if (next === null) return false;
    event.preventDefault(); paint(bar, next); commitScore(habit(bar.dataset.scoreId), bar.dataset.date, next);
    requestAnimationFrame(() => document.querySelector(`.score-bar[data-score-id="${CSS.escape(bar.dataset.scoreId)}"]`)?.focus({ preventScroll: true }));
    return true;
  }
  // Đến mốc (anh chốt 14/12/2026): chỉ hỏi một câu "Đã thành nếp chưa?", kèm điểm bốn tuần.
  function openMilestone(h) {
    const date = today(), avg4 = fourWeeks(h);
    openDialog('Đã đến mốc', `<form id="habit-milestone-form" data-id="${e(h.id)}" class="review-form">
      <p class="dialog-copy"><strong>${e(h.name)}</strong> đã rèn ${trainingDay(h, date)} ngày, mốc là ${targetDays(h)} ngày. ${avg4 === null ? 'Chưa có điểm trong bốn tuần qua.' : `Điểm trung bình bốn tuần qua là ${fmt(avg4)}/10.`}</p>
      <p class="milestone-question">Việc này đã thành nếp chưa, tức là bạn làm mà không cần cố nhắc mình?</p>
      <div class="button-row"><button class="primary-button" type="submit" name="choice" value="graduate">Đã thành nếp, chuyển sang Nhịp sống</button><button class="secondary-button" type="submit" name="choice" value="continue">Chưa, rèn tiếp 30 ngày</button></div></form>`);
  }
  function submitMilestone(form, submitter) {
    if (!dialog.open || !dialog.contains(form)) return;
    const h = habit(form.dataset.id); if (!h) { dialog.close(); return; }
    const date = today(), choice = submitter?.value === 'graduate' ? 'graduate' : 'continue';
    queue('habit-review', { habit_id: h.id, date, kind: 'milestone', kept: choice === 'graduate' });
    dialog.close();
    if (choice === 'graduate') return graduate(h);
    queue('habit', { id: h.id, today: date, patch: { target_days: Math.min(365, trainingDay(h, date) + 30) }, expected: { target_days: h.target_days ?? null } });
    toast(`Rèn tiếp đến ngày ${Math.min(365, trainingDay(h, date) + 30)}.`);
  }
  function graduate(h) {
    queue('habit', { id: h.id, today: today(), patch: { zone: 'foundation', graduated_on: today() }, expected: { zone: h.zone } });
    toast(`“${h.name}” đã sang Nhịp sống. Chúc mừng bạn.`);
  }
  const TREND = { up: ['▲', 'đi lên'], down: ['▼', 'đi xuống'], flat: ['■', 'đứng yên'] };
  function tipButton(tip) {
    if (!tip.habit) return '';
    if (tip.kind === 'blank') return iconBtn('to-queue', 'undo', tip.habit, `Đưa ${tip.habit.name} về Chờ`);
    if (tip.kind === 'ready' && milestoneDue(tip.habit, today())) return iconBtn('graduate', 'sprout', tip.habit, `${tip.habit.name} đã thành nếp, chuyển sang Nhịp sống`);
    if (tip.kind === 'retrain') return iconBtn('toggle', 'undo', tip.habit, `Rèn lại ${tip.habit.name}`);
    return iconBtn('edit', 'pencil', tip.habit, `Mở thẻ ${tip.habit.name}`);
  }
  // Hành trình, mục Lối sống (anh chốt 14/12/2026 6:43): thay tổng kết tuần ở Hôm nay. Xem theo tuần hoặc tháng
  // theo thanh chọn khoảng của Hành trình: điểm, đường cong (tuần: 30 ngày, mỗi ngày một điểm; tháng: 52 tuần, mỗi tuần một điểm), từng thói quen, gợi ý, Nhịp sống còn giữ.
  const keptReview = (h, from, to) => habitReviews(data(), h.id, 'weekly').filter(r => r.date >= from && r.date <= to && typeof r.kept === 'boolean').pop();
  // Đường cong dài hạn: 30 ngày (mục Tuần) hoặc 52 tuần (mục Tháng). Đường nối qua ngày chưa chấm để không vụn thành
  // nhiều mảnh; chấm chỉ ở điểm có điểm số. Dải nhạt đánh dấu khoảng đang xem [from, to].
  const dm = d => `${+d.slice(8, 10)}/${+d.slice(5, 7)}`;
  function curve(points, unit, from, to) {
    const W = 320, H = 132, L = 22, R = 8, T = 10, B = 22, step = (W - L - R) / Math.max(1, points.length - 1), x = i => L + i * step, y = v => T + (10 - v) / 9 * (H - T - B);
    const dense = points.length > 14;
    // Ít điểm thì ghi nhãn từng điểm; nhiều điểm thì mỗi 7 ngày (mục Tuần) hoặc đầu mỗi tháng (mục Tháng).
    const tickAt = points.length <= 8 ? p => dm(p.from) : unit === 'month'
      ? (p, i) => i > 0 && p.from.slice(5, 7) !== points[i - 1].from.slice(5, 7) ? `T${+p.from.slice(5, 7)}` : ''
      : (p, i) => (points.length - 1 - i) % 7 === 0 ? dm(p.from) : '';
    const ticks = points.map((p, i) => { const t = tickAt(p, i); return t ? `<text x="${x(i).toFixed(1)}" y="${H - 6}" text-anchor="middle">${t}</text>` : ''; }).join('');
    const grid = [1, 5, 10].map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text x="${L - 6}" y="${(y(v) + 3.5).toFixed(1)}" text-anchor="end">${v}</text>`).join('');
    const inView = points.map((p, i) => p.to >= from && p.from <= to ? i : -1).filter(i => i >= 0);
    const focus = inView.length ? (() => { const a = Math.max(L, x(inView[0]) - step / 2), b = Math.min(W - R, x(inView[inView.length - 1]) + step / 2); return `<rect class="curve-focus" x="${a.toFixed(1)}" y="${T}" width="${(b - a).toFixed(1)}" height="${(H - T - B).toFixed(1)}"/>`; })() : '';
    const pts = points.map((p, i) => [p, i]).filter(([p]) => p.value !== null);
    const last = pts.length ? pts[pts.length - 1][0] : null;
    const desc = pts.map(([p]) => `${dm(p.from)}: ${fmt(p.value)}`).join(', ') || 'chưa có điểm';
    return `<svg class="life-curve${dense ? ' dense' : ''}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Đường cong lối sống ${unit === 'month' ? `${points.length} tuần` : `${points.length} ngày`}: ${e(desc)}">
      <rect class="curve-low" x="${L}" y="${y(5).toFixed(1)}" width="${W - L - R}" height="${(y(1) - y(5)).toFixed(1)}"/>${focus}<g class="curve-grid">${grid}</g><g class="curve-ticks">${ticks}</g>
      ${pts.length > 1 ? (() => { const line = pts.map(([p, i]) => `${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' '), base = y(1).toFixed(1); return `<polygon class="curve-area" points="${x(pts[0][1]).toFixed(1)},${base} ${line} ${x(pts[pts.length - 1][1]).toFixed(1)},${base}"/><polyline pathLength="1" points="${line}"/>`; })() : ''}
      ${pts.map(([p, i]) => `<circle cx="${x(i).toFixed(1)}" cy="${y(p.value).toFixed(1)}" r="${p === last ? (dense ? 3.4 : 4) : (dense ? 1.6 : 2.6)}" class="${p === last ? 'is-last' : ''} ${p.value < LOW_SCORE ? 'low' : ''}"/>`).join('')}</svg>`;
  }
  function journeyBlock(from, to, unit) {
    const life = habitsIn(data(), 'foundation');
    if (!data().habits.length) return '';
    const now = today(), end = to < now ? to : now;
    const sum = periodSummary(data(), from, to, unit), series = lifestyleSeries(data(), end, unit);
    const tipSum = from <= now ? weekSummary(data(), end) : null;
    const retrain = life.filter(h => reviewSuggestion(data(), h, end) === 'retrain').map(h => ({ kind: 'retrain', habit: h, title: `${h.name} hai tuần liền chưa giữ.`, text: 'Có thể rèn lại một thời gian.' }));
    const tips = [...(tipSum?.tips || []), ...retrain].slice(0, 5);
    const delta = sum.delta === null ? '' : `<span class="life-delta ${sum.delta > 0 ? 'up' : sum.delta < 0 ? 'down' : ''}" aria-label="${sum.delta >= 0 ? 'Tăng' : 'Giảm'} ${fmt(Math.abs(sum.delta))} so với ${unit === 'month' ? 'tháng' : 'tuần'} trước">${sum.delta > 0 ? '▲' : sum.delta < 0 ? '▼' : '■'} ${fmt(Math.abs(sum.delta))}</span>`;
    const rows = sum.rows.map(r => `<li><span class="week-name">${e(r.habit.name)}</span><span class="week-bar" aria-hidden="true"><i class="${r.avg !== null && r.avg < LOW_SCORE ? 'low' : ''}" style="width:${r.avg === null ? 0 : r.avg * 10}%"></i></span><b>${r.avg === null ? '–' : fmt(r.avg)}</b><span class="week-trend trend-${r.trend}" aria-label="${TREND[r.trend][1]}">${TREND[r.trend][0]}</span></li>`).join('');
    const toggle = (h, r) => { const id = e(h.id), name = e(h.name), b = (v, glyph, word, cls) => `<button type="button" class="${cls} ${r?.kept === v ? 'on' : ''}" data-habit-action="kept" data-id="${id}" data-from="${from}" data-to="${to}" data-kept="${v ? 1 : 0}" aria-pressed="${r?.kept === v}" aria-label="${name}: ${word}" title="${word[0].toUpperCase() + word.slice(1)}">${icon(glyph)}</button>`; return `<span class="kept-toggle">${b(true, 'check', 'còn giữ', 'kept-yes')}${b(false, 'close', 'chưa giữ', 'kept-no')}</span>`; };
    const kept = unit === 'week' && from <= now && life.length ? `<h3 class="review-group">Nhịp sống</h3><ul class="kept-list">${life.map(h => `<li><span>${e(h.name)}</span>${toggle(h, keptReview(h, from, to))}</li>`).join('')}</ul>` : '';
    return `<section class="panel journey-life" aria-labelledby="journey-life-title">
      <div class="section-top"><h2 id="journey-life-title">Lối sống</h2><span class="life-score"><b>${sum.lifestyle === null ? '–' : fmt(sum.lifestyle)}</b><small>/10</small>${delta}</span></div>
      ${curve(series, unit, from, to)}
      ${rows ? `<ul class="week-rows">${rows}</ul>` : ''}
      ${tips.length ? `<h3 class="review-group">Gợi ý</h3><ul class="week-tips">${tips.map(t => `<li class="tip-${t.kind}"><p><strong>${e(t.title)}</strong> ${e(t.text)}</p>${tipButton(t)}</li>`).join('')}</ul>` : ''}
      ${kept}</section>`;
  }
  function openHelp() {
    openDialog('Thói quen', `<div class="rhythm-help-body"><ul>
      <li><strong>Rèn luyện</strong>: chấm 1 đến 10. 1 là không làm, 5 là bản nhỏ, 10 là trọn vẹn. Dưới 5 ghi lý do.</li>
      <li><strong>Mốc</strong>: Dễ ${TARGET_DAYS[1]}, Vừa ${TARGET_DAYS[2]}, Khó ${TARGET_DAYS[3]} ngày. Tối đa ${hardLimit()} việc khó, ${limit()} việc khó và vừa.</li>
      <li><strong>Nhịp sống</strong>: việc đã thành nếp. Vuốt sang trái để rèn lại hoặc xóa.</li>
      <li><strong>Tổng kết</strong>: ở Hành trình, theo tuần và tháng.</li>
    </ul></div>`);
  }


  const exists = name => data().habits.some(h => h.name.trim().toLowerCase() === name.trim().toLowerCase());
  const byName = name => data().habits.find(h => h.name.trim().toLowerCase() === name.trim().toLowerCase());
  const templateZone = () => 'queue'; // Thêm từ nút "+" luôn vào Chờ (anh chốt 14/12/2026).
  const WHERE = h => isTraining(h) ? 'Đang rèn' : h.zone === 'foundation' ? 'Nhịp sống' : 'Chờ';
  function addTemplate(t) {
    if (exists(t.name)) return null;
    const zone = templateZone(t);
    const { key, ...fields } = t;
    queue('habit', { id: crypto.randomUUID(), today: today(), patch: { ...fields, days: [...t.days], zone, ...(isTraining({ zone }) ? { slot_started_on: today() } : {}) } });
    return zone;
  }
  const zoneWord = zone => isTraining({ zone }) ? 'Thói quen rèn luyện' : zone === 'foundation' ? 'Nhịp sống' : 'Chờ';
  function openChooser() {
    const rows = PARTS.map(([part, label]) => {
      const items = TEMPLATES.filter(t => t.part_of_day === part).map(t => {
        const have = byName(t.name), target = templateZone(t);
        const where = have ? WHERE(have) : [DIFFICULTIES[t.difficulty - 1][1], daysLabel(t.days), t.tiny_version ? 'Nhỏ nhất: ' + t.tiny_version : t.full_version].filter(Boolean).join(' · ');
        const right = !have
          ? `<button type="button" class="template-tag zone-${target}" data-habit-action="template" data-key="${t.key}" aria-label="Thêm ${e(t.name)} vào ${zoneWord(target)}" title="Thêm vào Chờ">${icon('plus')}</button>`
          : `<span class="template-tag added">${isTraining(have) ? 'Đang rèn' : have.zone === 'foundation' ? 'Đã có' : 'Đang chờ'}</span>`;
        return `<li class="template-row${have ? ' have' : ''}"><div><strong>${e(t.name)}</strong><span>${e(where)}</span></div>${right}</li>`;
      }).join('');
      return `<li class="template-group"><h4>${label}</h4><ul class="template-list">${items}</ul></li>`;
    }).join('');
    const remaining = TEMPLATES.filter(t => !exists(t.name)).length;
    openDialog('Thêm thói quen', `<div class="habit-chooser"><h3>Bộ mẫu</h3>
      <ul class="template-groups">${rows}</ul>
      <div class="button-row">${remaining ? `<button type="button" class="primary-button" data-habit-action="template-all">Thêm cả bộ mẫu (${remaining})</button>` : ''}
      <button type="button" class="secondary-button" data-habit-action="create">${icon('plus')} Tự tạo việc mới</button></div></div>`);
  }

  // Tự tạo ba bước: bước hai hỏi độ khó và có bắt đầu rèn ngay không.
  // Tín hiệu "sau khi… thì tôi…" luôn bắt buộc; bản nhỏ nhất bắt buộc với việc Vừa và Khó (Gollwitzer và Sheeran 2006).
  const diffChoices = (current = 1, name = 'difficulty') => DIFFICULTIES.map(([value, label]) => `<label class="diff-choice"><input type="radio" name="${name}" value="${value}" ${value === current ? 'checked' : ''}><span><strong>${label}</strong><small>${DIFF_HINT[value]}</small></span></label>`).join('');
  function openWizard() {
    openDialog('Tự tạo việc mới', `<form id="habit-wizard" data-step="1" novalidate>
      <ol class="wizard-steps" aria-hidden="true"><li class="on"></li><li></li><li></li></ol>
      <fieldset data-wizard-step="1"><legend>Bước 1 trên 3: việc này là gì</legend>
        <label for="wizard-name">Tên việc</label><input id="wizard-name" name="name" maxlength="120" placeholder="Ví dụ: Đọc sách 20 phút">
        <fieldset class="habit-kind-choice"><legend>Kiểu</legend>
          <label><input type="radio" name="kind" value="build" checked> Xây (làm một việc)</label>
          <label><input type="radio" name="kind" value="break"> Bỏ (không làm một việc)</label></fieldset>
        <fieldset class="habit-days"><legend>Lịch trong tuần</legend><div>${WEEKDAYS.map(([value, label]) => `<label><input type="checkbox" name="days" value="${value}" checked><span>${label}</span></label>`).join('')}</div></fieldset></fieldset>
      <fieldset data-wizard-step="2" hidden><legend>Bước 2 trên 3: độ khó, làm lúc nào</legend>
        <fieldset class="diff-choices"><legend>Với bạn lúc này, việc này thế nào?</legend><div>${diffChoices(1)}</div></fieldset>
        <fieldset class="part-choice"><legend>Làm vào buổi nào</legend><div>${PARTS.map(([value, label], i) => `<label><input type="radio" name="part_of_day" value="${value}" ${i === 0 ? 'checked' : ''}><span>${label}</span></label>`).join('')}</div></fieldset>
        <label for="wizard-cue">Tín hiệu: sau khi… thì tôi…</label><textarea id="wizard-cue" name="cue" rows="2" maxlength="1000" placeholder="Sau khi Hơi thở tỏa sáng thì tôi thiền tầm nhìn"></textarea>
        <label for="wizard-tiny">Phiên bản nhỏ nhất cho ngày tệ</label><textarea id="wizard-tiny" name="tiny_version" rows="2" maxlength="1000" placeholder="Mức 1: nhỏ đến mức ngày tệ nhất vẫn làm được. Bắt buộc với việc Vừa và Khó."></textarea></fieldset>
      <fieldset data-wizard-step="3" hidden><legend>Bước 3 trên 3: điều giữ bạn đi tiếp (không bắt buộc)</legend>
        <label for="wizard-full">Phiên bản đầy đủ</label><textarea id="wizard-full" name="full_version" rows="2" maxlength="1000" placeholder="Mức 3: làm trọn khi ngày tốt"></textarea>
        <label for="wizard-level2">Phiên bản vừa</label><textarea id="wizard-level2" name="level_2" rows="2" maxlength="1000" placeholder="Mức 2: ngày bình thường làm được"></textarea>
        <label for="wizard-reward">Niềm vui ngay lúc làm</label><textarea id="wizard-reward" name="reward" rows="2" maxlength="1000" placeholder="Điều làm việc này dễ chịu ngay lúc đó"></textarea>
        <label for="wizard-why">Lý do sâu</label><textarea id="wizard-why" name="why" rows="2" maxlength="2000" placeholder="Vì sao việc này quan trọng với bạn"></textarea></fieldset>
      <p class="habit-form-status" role="alert"></p>
      <div class="button-row wizard-buttons"><button type="button" class="secondary-button" data-habit-action="wizard-back" hidden>Quay lại</button><button type="submit" class="primary-button wizard-next">Tiếp</button></div></form>`);
    dialog.querySelector('#wizard-name')?.focus();
  }
  function wizardValues(form) {
    const v = new FormData(form);
    const text = name => String(v.get(name) || '').trim();
    const difficulty = [1, 2, 3].includes(Number(v.get('difficulty'))) ? Number(v.get('difficulty')) : 1;
    const part = PARTS.some(([key]) => key === v.get('part_of_day')) ? v.get('part_of_day') : 'day';
    const order = data().habits.filter(h => h.part_of_day === part).reduce((max, h) => Math.max(max, (h.day_order || 0) + 1), PARTS.findIndex(([key]) => key === part) * 10);
    return { name: text('name'), kind: v.get('kind') === 'break' ? 'break' : 'build', difficulty, start: 'later', part_of_day: part, day_order: order,
      days: v.getAll('days').map(Number).filter(d => d >= 1 && d <= 7).sort((a, b) => a - b),
      cue: text('cue'), tiny_version: text('tiny_version'), level_2: text('level_2'), full_version: text('full_version'), reward: text('reward'), why: text('why') };
  }
  function showStep(form, step) {
    form.dataset.step = String(step);
    form.querySelectorAll('[data-wizard-step]').forEach(set => { set.hidden = set.dataset.wizardStep !== String(step); });
    form.querySelectorAll('.wizard-steps li').forEach((dot, i) => dot.classList.toggle('on', i < step));
    form.querySelector('[data-habit-action="wizard-back"]').hidden = step === 1;
    form.querySelector('.wizard-next').textContent = step === 3 ? 'Lưu thói quen' : 'Tiếp';
    form.querySelector('.habit-form-status').textContent = '';
    form.querySelector(`[data-wizard-step="${step}"] input:not([type=radio]):not([type=checkbox]), [data-wizard-step="${step}"] textarea`)?.focus();
    if (step === 2) form.querySelector('[data-wizard-step="2"] input[name="difficulty"]:checked')?.focus();
  }
  function submitWizard(form) {
    if (!dialog.open || !dialog.contains(form)) return;
    const step = Number(form.dataset.step), v = wizardValues(form), status = form.querySelector('.habit-form-status');
    if (step === 1) {
      if (!v.name) return (status.textContent = 'Hãy đặt tên cho thói quen.');
      if (exists(v.name)) return (status.textContent = 'Đã có thói quen cùng tên.');
      if (!v.days.length) return (status.textContent = 'Hãy chọn ít nhất một ngày trong tuần.');
      return showStep(form, 2);
    }
    if (step === 2) {
      if (!v.cue) return (status.textContent = 'Hãy viết tín hiệu "sau khi… thì tôi…". Đây là phần giúp việc này tự chạy.');
      if (v.difficulty >= 2 && !v.tiny_version) return (status.textContent = 'Hãy viết phiên bản nhỏ nhất, để ngày tệ vẫn giữ được nhịp.');
      return showStep(form, 3);
    }
    const { start, ...fields } = v, reason = start === 'now' ? blocked(null, v.difficulty) : null;
    const zone = start === 'now' && !reason ? trainingZone(v.difficulty) : 'queue';
    queue('habit', { id: crypto.randomUUID(), today: today(), patch: { ...fields, zone, ...(zone !== 'queue' ? { slot_started_on: today() } : {}) } });
    dialog.close();
    toast(zone !== 'queue' ? `“${v.name}” đã vào Thói quen rèn luyện, buổi ${PART_LABEL[v.part_of_day]}.` : reason ? `“${v.name}” đã vào Chờ. ${reason}` : `“${v.name}” đã vào Chờ.`);
  }

  function openEditor(h) {
    const kind = h?.kind || 'build';
    const days = h?.days || [1, 2, 3, 4, 5, 6, 7];
    const d = h ? difficultyOf(h) : 1, target = h ? targetDays(h) : TARGET_DAYS[d];
    const fields = FIELDS.map(([name, label, hint, max]) => `<label for="habit-${name}">${label}</label><textarea id="habit-${name}" name="${name}" rows="2" maxlength="${max}" placeholder="${e(kind === 'break' && BREAK_HINTS[name] || hint)}" data-hint-build="${e(hint)}" data-hint-break="${e(BREAK_HINTS[name] || hint)}">${e(h?.[name])}</textarea>`).join('');
    openDialog(h ? 'Thẻ thói quen' : 'Thêm thói quen', `<form id="habit-form" data-id="${e(h?.id)}">
      <label for="habit-name">Tên thói quen</label><input id="habit-name" name="name" required maxlength="120" value="${e(h?.name)}" placeholder="Ví dụ: Vận động 30 phút">
      <fieldset class="diff-choices"><legend>Độ khó</legend><div>${diffChoices(d)}</div></fieldset>
      <fieldset class="target-choice"><legend>Mốc rèn luyện</legend><div>${Object.values(TARGET_DAYS).map(value => `<label><input type="radio" name="target_days" value="${value}" ${value === target ? 'checked' : ''}><span>${value} ngày</span></label>`).join('')}</div></fieldset>
      <fieldset class="habit-kind-choice"><legend>Kiểu</legend>
        <label><input type="radio" name="kind" value="build" ${kind === 'build' ? 'checked' : ''}> Xây (làm một việc)</label>
        <label><input type="radio" name="kind" value="break" ${kind === 'break' ? 'checked' : ''}> Bỏ (không làm một việc)</label></fieldset>
      <fieldset class="habit-days"><legend>Lịch trong tuần</legend><div>${WEEKDAYS.map(([value, label]) =>
        `<label><input type="checkbox" name="days" value="${value}" ${days.includes(value) ? 'checked' : ''}><span>${label}</span></label>`).join('')}</div></fieldset>
      <fieldset class="part-choice"><legend>Buổi</legend><div>${PARTS.map(([value, label]) =>
        `<label><input type="radio" name="part_of_day" value="${value}" ${(h?.part_of_day || 'day') === value ? 'checked' : ''}><span>${label}</span></label>`).join('')}</div></fieldset>
      ${fields}
      <p class="habit-form-status" role="alert"></p>
      <div class="button-row"><button class="primary-button" type="submit">Lưu thói quen</button>
      ${h ? button('delete', 'Xóa thói quen', h.id, '', 'text-button habit-delete') : ''}</div></form>`);
  }

  function submit(form) {
    if (!dialog.open || !dialog.contains(form)) return;
    const values = new FormData(form), current = form.dataset.id ? habit(form.dataset.id) : null;
    if (form.dataset.id && !current) { dialog.close(); return toast('Thói quen này không còn trên thiết bị.'); }
    const difficulty = [1, 2, 3].includes(Number(values.get('difficulty'))) ? Number(values.get('difficulty')) : (current ? difficultyOf(current) : 1);
    const next = {
      name: String(values.get('name') || '').trim(), kind: values.get('kind') === 'break' ? 'break' : 'build', difficulty,
      target_days: Object.values(TARGET_DAYS).includes(Number(values.get('target_days'))) ? Number(values.get('target_days')) : TARGET_DAYS[difficulty],
      days: values.getAll('days').map(Number).filter(day => day >= 1 && day <= 7).sort((a, b) => a - b),
      part_of_day: PARTS.some(([key]) => key === values.get('part_of_day')) ? values.get('part_of_day') : (current?.part_of_day || 'day'),
    };
    for (const [name] of FIELDS) next[name] = String(values.get(name) || '').trim();
    const status = form.querySelector('.habit-form-status');
    if (!next.name) return (status.textContent = 'Hãy đặt tên cho thói quen.');
    if (!next.days.length) return (status.textContent = 'Hãy chọn ít nhất một ngày trong tuần.');
    if (!current) {
      queue('habit', { id: crypto.randomUUID(), patch: { ...next, zone: 'queue' } });
      dialog.close(); return toast('Đã thêm vào Chờ.');
    }
    // Thói quen đang rèn đổi độ khó thì đổi vùng bên trong (Khó, Vừa ở 'slot'; Dễ ở 'rhythm'), vẫn giữ giới hạn.
    if (isTraining(current) && trainingZone(difficulty) !== current.zone) {
      const reason = blocked(current, difficulty);
      if (reason) return (status.textContent = reason);
      next.zone = trainingZone(difficulty);
    } else if (isTraining(current) && difficulty === 3 && difficultyOf(current) !== 3) {
      const reason = blocked(current, 3);
      if (reason) return (status.textContent = reason);
    }
    const patch = {}, expected = {};
    for (const [key, value] of Object.entries(next)) {
      if (JSON.stringify(current[key] ?? '') === JSON.stringify(value)) continue;
      patch[key] = value; expected[key] = current[key] ?? (key === 'days' ? [] : key === 'difficulty' || key === 'target_days' ? null : '');
    }
    dialog.close();
    if (Object.keys(patch).length) { queue('habit', { id: current.id, today: today(), patch, expected }); toast('Đã lưu thẻ thói quen.'); }
  }

  function handle(el) {
    const action = el.dataset.habitAction, h = el.dataset.id ? habit(el.dataset.id) : null;
    if (action === 'add') return openChooser();
    if (action === 'help') return openHelp();
    if (action === 'backfill') { backfill = el.dataset.on === '1'; tab = 'training'; return rerender(); }
    if (action === 'bulk-move') return bulkMove();
    if (action === 'bulk-delete') return bulkDelete();
    if (action === 'create') return openWizard();
    if (action === 'tab') {
      tab = el.dataset.tab === 'life' ? 'life' : 'training';
      const section = el.closest('.habit-panels'); if (!section) return;
      if (section.dataset.tab !== tab) { section.classList.remove('tab-moved'); void section.offsetWidth; section.classList.add('tab-moved'); }
      section.dataset.tab = tab;
      section.querySelectorAll('.habit-tab').forEach(btn => { const on = btn.dataset.tab === tab; btn.classList.toggle('on', on); btn.setAttribute('aria-selected', String(on)); });
      return;
    }
    if (action === 'wizard-back') { const form = el.closest('#habit-wizard'); return showStep(form, Math.max(1, Number(form.dataset.step) - 1)); }
    if (action === 'template') {
      const t = TEMPLATES.find(item => item.key === el.dataset.key); if (!t) return;
      const zone = addTemplate(t); openChooser();
      return toast(zone ? `Đã thêm “${t.name}” vào ${zoneWord(zone)}.` : 'Việc này đã có.');
    }
    if (action === 'template-all') {
      const added = TEMPLATES.map(addTemplate).filter(Boolean).length;
      dialog.close(); return toast(`Đã thêm ${added} thói quen từ bộ mẫu.`);
    }
    if (!h) return;
    if (action === 'log') {
      // Nhịp sống: một chạm để ghi lại, chạm lại để bỏ. Thói quen rèn luyện chấm bằng thanh điểm.
      const current = habitLog(data(), h.id, el.dataset.date)?.status;
      return queue('habit-log', { habit_id: h.id, date: el.dataset.date, status: current === el.dataset.status ? null : el.dataset.status });
    }
    if (action === 'kept') {
      // Ghi ngày trả lời là ngày cuối tuần hoặc hôm nay nếu tuần chưa hết (máy chủ không nhận ngày tương lai).
      const date = el.dataset.to < today() ? el.dataset.to : today(), old = keptReview(h, el.dataset.from, el.dataset.to), want = el.dataset.kept === '1';
      if (old?.kept === want && old.date === date) return;
      return queue('habit-review', { habit_id: h.id, date, kind: 'weekly', kept: want });
    }
    if (action === 'score-open') return openScore(h, el.dataset.date);
    if (action === 'score-pick') return pickScore(h, el.dataset.date, Number(el.dataset.score));
    if (action === 'score-clear') { dialog.close(); return queue('habit-log', { habit_id: h.id, date: el.dataset.date, status: null }); }
    if (action === 'select') { if (selected.has(h.id)) selected.delete(h.id); else selected.add(h.id); rerender(); return requestAnimationFrame(() => document.querySelector(`[data-habit-id="${CSS.escape(h.id)}"] .habit-box`)?.focus()); }
    if (action === 'graduate') { dialog.close(); return graduate(h); }
    if (action === 'to-queue') { queue('habit', { id: h.id, today: today(), patch: { zone: 'queue' }, expected: { zone: h.zone } }); return toast(`“${h.name}” đã về Chờ. Lịch sử vẫn giữ.`); }
    if (action === 'start-medium') {
      dialog.close(); const reason = blocked(h, 2); if (reason) return toast(reason);
      selected.delete(h.id);
      queue('habit', { id: h.id, today: today(), patch: { difficulty: 2, target_days: TARGET_DAYS[2], zone: 'slot', slot_started_on: today() }, expected: { zone: h.zone } });
      return toast(`“${h.name}” bắt đầu bằng bản Vừa. Ngày 1/${TARGET_DAYS[2]}.`);
    }
    if (action === 'edit') return openEditor(h);
    if (action === 'milestone') return openMilestone(h);
    if (action === 'delete') {
      if (!window.confirm(`Xóa thói quen “${h.name}”? Lịch sử chấm điểm của nó cũng bị xóa.`)) return;
      selected.delete(h.id);
      dialog.close(); queue('habit-delete', { id: h.id }); return toast('Đã xóa thói quen.');
    }
    if (action === 'toggle') {
      if (isTraining(h)) { queue('habit', { id: h.id, today: today(), patch: { zone: 'queue' }, expected: { zone: h.zone } }); return toast(`“${h.name}” đã về Chờ. Lịch sử vẫn giữ.`); }
      const reason = blocked(h); if (reason) return toast(reason);
      queue('habit', { id: h.id, today: today(), patch: { zone: trainingZone(difficultyOf(h)), slot_started_on: today() }, expected: { zone: h.zone } });
      if (dialog.open && dialog.querySelector('.habit-chooser')) openChooser();
      return toast(`“${h.name}” đã vào Thói quen rèn luyện. Ngày 1/${targetDays(h)}.`);
    }
    if (action === 'move') {
      const target = el.dataset.zone; if (!['foundation', 'queue'].includes(target)) return;
      queue('habit', { id: h.id, today: today(), patch: { zone: target }, expected: { zone: h.zone } });
      return toast(target === 'foundation' ? `“${h.name}” đã sang Nhịp sống.` : `“${h.name}” đã về Chờ.`);
    }
    if (action === 'order') {
      const ids = habitsIn(data(), h.zone).map(item => item.id), from = ids.indexOf(h.id), to = from + Number(el.dataset.step);
      if (to < 0 || to >= ids.length) return;
      [ids[from], ids[to]] = [ids[to], ids[from]];
      queue('habit-order', { zone: h.zone, ids });
      requestAnimationFrame(() => document.querySelector(`[data-habit-id="${CSS.escape(h.id)}"] [data-step="${el.dataset.step}"]:not(:disabled)`)?.focus());
    }
  }

  // Chuyển các thói quen đã tích sang rèn luyện theo thứ tự trong Chờ. Việc khó vượt giới hạn thì hỏi có bắt đầu bằng bản Vừa không.
  function bulkMove() {
    const picked = habitsIn(data(), 'queue').filter(h => selected.has(h.id)), moved = [], held = [];
    for (const h of picked) {
      const reason = blocked(h);
      if (reason) { held.push([h, reason]); continue; }
      queue('habit', { id: h.id, today: today(), patch: { zone: trainingZone(difficultyOf(h)), slot_started_on: today() }, expected: { zone: h.zone } });
      selected.delete(h.id); moved.push(h);
    }
    rerender();
    const first = held[0];
    if (first && difficultyOf(first[0]) === 3 && !blocked(first[0], 2)) {
      return openDialog('Đã đủ việc khó', `<div class="habit-hold"><p class="dialog-copy">${moved.length ? `Đã chuyển ${moved.length} thói quen. ` : ''}Bạn đang rèn đủ ${hardLimit()} việc khó. Bắt đầu <strong>${e(first[0].name)}</strong> bằng bản Vừa, mốc ${TARGET_DAYS[2]} ngày?</p>
        <div class="button-row"><button type="button" class="primary-button" data-habit-action="start-medium" data-id="${e(first[0].id)}">Bắt đầu bằng bản Vừa</button><button type="button" class="secondary-button" data-dialog-close>Để lại trong Chờ</button></div></div>`);
    }
    if (held.length) return toast(`${moved.length ? `Đã chuyển ${moved.length}. ` : ''}“${first[0].name}” chưa chuyển: ${first[1]}`);
    toast(moved.length === 1 ? `“${moved[0].name}” đã vào Thói quen rèn luyện. Ngày 1/${targetDays(moved[0])}.` : `Đã chuyển ${moved.length} thói quen sang rèn luyện.`);
  }
  function bulkDelete() {
    const picked = habitsIn(data(), 'queue').filter(h => selected.has(h.id)); if (!picked.length) return;
    if (!window.confirm(picked.length === 1 ? `Xóa thói quen “${picked[0].name}”?` : `Xóa ${picked.length} thói quen đã chọn?`)) return;
    picked.forEach(h => { queue('habit-delete', { id: h.id }); selected.delete(h.id); });
    rerender(); toast(picked.length === 1 ? 'Đã xóa thói quen.' : `Đã xóa ${picked.length} thói quen.`);
  }

  // Placeholders follow the chosen kind so a "Bỏ" habit reads naturally.
  function onKindChange(input) {
    const form = input.closest('#habit-form'); if (!form) return;
    form.querySelectorAll('textarea[data-hint-build]').forEach(area => { area.placeholder = input.value === 'break' ? area.dataset.hintBreak : area.dataset.hintBuild; });
  }

  return { render, todayBlock, handle, submit, submitWizard, submitMilestone, submitScore, journeyBlock, pointerDown, keyDown, onKindChange, full, limit, hardLimit, slotCount };
}
