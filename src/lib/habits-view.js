// Thói quen trong màn Hôm nay (anh chốt 13/12/2026 14:00): hai ô Thói quen rèn luyện và Nhịp sống, nhãn độ khó Dễ, Vừa, Khó,
// "Ngày N/mốc", trang Danh sách thói quen tích ô để đưa ra Hôm nay, giới hạn việc khó. Chia theo buổi giữ từ lát 1 hướng A1.
// Mọi thay đổi đi qua queue() của ứng dụng, nên được giữ khi mất mạng và gửi lại một lần qua RPC mutate.
import { WEEKDAYS, PARTS, DIFFICULTIES, TARGET_DAYS, REASONS, LOW_SCORE, daysLabel, habitsIn, habitLog, weekRate, rhythmDay, difficultyOf, difficultyLabel, targetDays, trainingDay, trainingZone, trainingCounts, isTraining, logScore, hasReason, dayScore, habitAverage, weekSummary, habitReviews, weeklyReviewDate, milestoneDue, reviewSuggestion, shiftDate, dateLabel } from './domain.js';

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
  const hourNow = () => Number(new Intl.DateTimeFormat('en-US', { timeZone: data().profile?.timezone || 'Asia/Ho_Chi_Minh', hour: 'numeric', hourCycle: 'h23' }).format(new Date())) % 24;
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
  const fourWeeks = h => habitAverage(data(), h, shiftDate(today(), -27), today());
  const dmy = date => date ? `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}` : '';

  // Trang Danh sách thói quen (anh chốt 14/12/2026): Chờ có ô tích và thanh hành động Chuyển sang rèn luyện, Xóa;
  // Đang rèn luyện và Nhịp sống ở dưới. Thói quen mới từ nút "+" luôn vào Chờ.
  function row(h, index, list, kind) {
    const date = today();
    if (kind === 'queue') {
      const meta = [PART_LABEL[h.part_of_day] || '', daysLabel(h.days)].filter(Boolean).join(' · ');
      return `<li class="habit-row row-queue ${selected.has(h.id) ? 'is-picked' : ''}" data-habit-id="${e(h.id)}">${pick(h, selected.has(h.id))}
        <div class="habit-row-body"><h3>${chip(h)}${e(h.name)}${h.kind === 'break' ? ' <span class="habit-kind">Bỏ</span>' : ''}</h3><p class="habit-meta">${e(meta)}</p>
        <div class="habit-actions habit-row-tools">${button('order', icon('chevron', 'up'), h.id, `data-step="-1" aria-label="Đưa ${e(h.name)} lên trước" ${index === 0 ? 'disabled' : ''}`, 'icon-button habit-order')}${button('order', icon('chevron', 'down'), h.id, `data-step="1" aria-label="Đưa ${e(h.name)} xuống sau" ${index === list.length - 1 ? 'disabled' : ''}`, 'icon-button habit-order')}${button('edit', 'Mở thẻ', h.id, `aria-label="Mở thẻ ${e(h.name)}"`)}</div></div></li>`;
    }
    if (kind === 'training') {
      const avg4 = fourWeeks(h);
      const meta = [`Ngày ${trainingDay(h, date)}/${targetDays(h)}`, avg4 === null ? 'chưa có điểm' : `điểm 4 tuần ${fmt(avg4)}`, PART_LABEL[h.part_of_day] || ''].filter(Boolean).join(' · ');
      return `<li class="habit-row row-training" data-habit-id="${e(h.id)}"><div class="habit-row-body"><h3>${chip(h)}${e(h.name)}</h3><p class="habit-meta">${e(meta)}</p>
        <div class="habit-actions">${button('graduate', 'Đã thành nếp', h.id, `aria-label="${e(h.name)} đã thành nếp, chuyển sang Nhịp sống"`)}${button('to-queue', 'Về Chờ', h.id, `aria-label="Đưa ${e(h.name)} về Chờ"`)}${button('edit', 'Mở thẻ', h.id, `aria-label="Mở thẻ ${e(h.name)}"`)}</div></div></li>`;
    }
    return `<li class="habit-row row-life" data-habit-id="${e(h.id)}"><div class="habit-row-body"><h3>${e(h.name)}</h3><p class="habit-meta habit-graduated">${h.graduated_on ? `Hoàn thành rèn luyện ${dmy(h.graduated_on)}` : 'Đã thành nếp'}</p>
      <div class="habit-actions">${button('toggle', 'Rèn lại', h.id, `aria-label="Rèn lại ${e(h.name)}"`)}${button('edit', 'Mở thẻ', h.id, `aria-label="Mở thẻ ${e(h.name)}"`)}</div></div></li>`;
  }
  function list(kind) {
    const all = data().habits;
    const items = kind === 'training' ? all.filter(isTraining).sort((a, b) => (a.day_order || 0) - (b.day_order || 0)) : habitsIn(data(), kind === 'queue' ? 'queue' : 'foundation');
    const empty = { training: 'Chưa có thói quen nào đang rèn. Tích một thói quen ở mục Chờ rồi bấm Chuyển sang rèn luyện.', queue: 'Chưa có thói quen nào đang chờ. Bấm nút + để thêm.', life: 'Chưa có thói quen nào thành nếp. Đến mốc, hoặc khi bạn thấy việc đã tự chạy, bấm Đã thành nếp.' }[kind];
    return `<ol class="habit-list">${items.map((h, i, l) => row(h, i, l, kind)).join('') || `<li class="habit-none">${empty}</li>`}</ol>`;
  }
  function render() {
    const c = trainingCounts(data()), queueList = habitsIn(data(), 'queue');
    for (const id of [...selected]) if (!queueList.some(h => h.id === id)) selected.delete(id);
    const actions = selected.size ? `<div class="habit-bulk" role="region" aria-label="Thao tác với thói quen đã chọn"><span>Đã chọn ${selected.size}</span><button type="button" class="primary-button" data-habit-action="bulk-move">Chuyển sang rèn luyện</button><button type="button" class="secondary-button habit-bulk-delete" data-habit-action="bulk-delete">Xóa</button></div>` : '';
    return `<button type="button" class="text-button habits-back" data-nav="today">${icon('chevron', 'left')} Hôm nay</button>
      <div class="page-heading simple habits-heading"><div><h1>Danh sách thói quen</h1><p>Tích thói quen trong Chờ rồi chọn Chuyển sang rèn luyện hoặc Xóa.</p></div>
      <button type="button" class="habit-plus" data-habit-action="add" aria-label="Thêm thói quen">${icon('plus')}</button></div>
      <div class="habits-layout">
        <section class="panel habit-zone-panel zone-queue" aria-labelledby="list-queue"><div class="section-top"><h2 id="list-queue">Chờ</h2><span class="count-badge">${queueList.length}</span></div>${list('queue')}${actions}</section>
        <section class="panel habit-zone-panel zone-training" aria-labelledby="list-training"><div class="section-top"><h2 id="list-training">Đang rèn luyện</h2><span class="count-badge">${c.total} · ${c.hard}/${hardLimit()} khó</span></div><p class="section-description">Hiện ở màn Hôm nay. Tối đa ${hardLimit()} việc khó và ${limit()} việc khó cộng vừa cùng lúc.</p>${list('training')}</section>
        <section class="panel habit-zone-panel zone-life" aria-labelledby="list-life"><div class="section-top"><h2 id="list-life">Nhịp sống</h2><span class="count-badge">${habitsIn(data(), 'foundation').length}</span></div><p class="section-description">Những việc đã rèn xong, hiện ở ô Nhịp sống trong Hôm nay.</p>${list('life')}</section>
      </div>
      <p class="habits-note">Thói quen rèn luyện nào cũng có mốc: Dễ ${TARGET_DAYS[1]} ngày, Vừa ${TARGET_DAYS[2]} ngày, Khó ${TARGET_DAYS[3]} ngày. Mốc là ngày dừng lại xem xét, không phải vạch đích. Lỡ một ngày không bị đếm lại.</p>`;
  }

  // Màn Hôm nay: hai ô Thói quen rèn luyện và Nhịp sống (trên máy tính nằm cạnh nhau), chia theo buổi.
  // Thanh điểm: role slider, chạm hoặc kéo để chấm, phím mũi tên cũng chấm được. Chưa chấm thì hiện mười vạch xám.
  const pct = v => ((v - 1) / 9 * 100).toFixed(1);
  function scoreBar(h, log, date) {
    const v = logScore(log), id = e(h.id), name = e(h.name), low = v !== null && v < LOW_SCORE;
    const anchor = h.kind === 'break' ? '1 là lỡ hẳn · 5 là giữ được một phần · 10 là giữ trọn' : '1 là không làm · 5 là làm bản nhỏ · 10 là trọn vẹn';
    const reason = log && v !== null && v < LOW_SCORE ? `<p class="score-reason">${hasReason(log) ? `<b>Lý do:</b> ${e([...(log.reason_tags || []), String(log.note || '').split(PLAN_MARK)[0].trim()].filter(Boolean).join(' · '))}` : 'Chưa ghi lý do.'} <button type="button" class="text-button" data-habit-action="score-open" data-id="${id}" data-date="${date}">${hasReason(log) ? 'Sửa' : 'Ghi lý do'}</button></p>` : '';
    return `<div class="score-row"><div class="score-bar ${v === null ? 'empty' : ''} ${low ? 'low' : ''}" role="slider" tabindex="0" aria-label="Điểm ${name}" aria-valuemin="1" aria-valuemax="10" ${v === null ? '' : `aria-valuenow="${v}"`} aria-valuetext="${v === null ? 'Chưa chấm' : v + ' điểm'}" data-score-id="${id}" data-date="${date}" style="--p:${v === null ? 0 : pct(v)}%">
        <span class="score-rail"><span class="score-low-zone"></span><span class="score-fill"></span><span class="score-knob"></span></span><span class="score-ticks" aria-hidden="true">${'<i></i>'.repeat(10)}</span></div>
      <button type="button" class="score-value ${v === null ? 'none' : low ? 'low' : ''}" data-habit-action="score-open" data-id="${id}" data-date="${date}" aria-label="${v === null ? 'Chấm điểm' : 'Ghi chú hoặc bỏ điểm'} ${name}">${v === null ? 'Chạm để chấm' : v}</button></div>
      ${v === null ? `<p class="score-hint">${anchor}</p>` : ''}${reason}`;
  }
  const milestoneLine = (h, date) => !backfill && milestoneDue(h, date) ? `<button type="button" class="milestone-call" data-habit-action="milestone" data-id="${e(h.id)}">${icon('sprout')} Đã đến mốc ${targetDays(h)} ngày. Xem lại thói quen này</button>` : '';
  function todayRow({ habit: h, type }, date) {
    const log = habitLog(data(), h.id, date), id = e(h.id), name = e(h.name);
    if (type === 'rest') return `<li class="rhythm-habit rest" data-habit-id="${id}"><button type="button" class="rhythm-name" data-habit-action="edit" data-id="${id}"><strong>${chip(h)}${name}</strong><span>Nghỉ hôm nay · lịch ${e(daysLabel(h.days).toLowerCase())}</span></button></li>`;
    if (type === 'focus' || type === 'light') {
      return `<li class="rhythm-habit focus scored kind-${h.kind}" data-habit-id="${id}"><div class="rhythm-head"><button type="button" class="rhythm-name" data-habit-action="edit" data-id="${id}"><strong>${chip(h)}${name}</strong></button>${dayBadge(h, date)}</div>${scoreBar(h, log, date)}${milestoneLine(h, date)}</li>`;
    }
    const doneStatus = h.kind === 'break' ? 'kept' : 'full', on = log?.status === doneStatus;
    const sub = h.cue ? e(h.cue) : '';
    return `<li class="rhythm-habit ${type}" data-habit-id="${id}"><button type="button" class="rhythm-tick ${on ? 'on' : ''}" data-habit-action="log" data-id="${id}" data-status="${doneStatus}" data-date="${date}" aria-pressed="${on}" aria-label="${name}: đã làm">${icon('check')}</button><button type="button" class="rhythm-name" data-habit-action="edit" data-id="${id}"><strong>${name}</strong>${sub ? `<span>${sub}</span>` : ''}</button></li>`;
  }
  const groups = (parts, date) => parts.map(part => `<div class="rhythm-part part-${part.key}"><h4 class="rhythm-part-title">${part.label}</h4><ul class="rhythm-list">${part.rows.map(r => todayRow(r, date)).join('')}</ul></div>`).join('');
  // Tổng kết tuần (lát A): mở từ 17 giờ Chủ nhật đến hết thứ Hai. Thói quen rèn luyện không phải trả lời gì,
  // gợi ý tự tính từ điểm và lý do; Nhịp sống trả lời "tuần này còn giữ không".
  const reviewed = (h, date) => habitReviews(data(), h.id, 'weekly').find(r => r.date === date && typeof r.kept === 'boolean');
  function weeklyCard(date) {
    const rdate = weeklyReviewDate(date, hourNow());
    if (!rdate) return '';
    const life = habitsIn(data(), 'foundation');
    if (!data().habits.some(isTraining) && !life.length) return '';
    const sum = weekSummary(data(), rdate), pending = life.filter(h => !reviewed(h, rdate)).length;
    return `<div class="weekly-card ${pending ? '' : 'done'}"><div><strong>Tổng kết tuần</strong><p>${sum.lifestyle === null ? 'Tuần này chưa có điểm.' : `Điểm lối sống ${fmt(sum.lifestyle)}${sum.delta === null ? '' : `, ${sum.delta >= 0 ? '+' : ''}${fmt(sum.delta)} so với tuần trước`}.`} ${sum.tips.length ? `Có ${sum.tips.length} gợi ý cho tuần tới.` : ''}${pending ? ` Còn ${pending} câu Nhịp sống.` : ''}</p></div><button type="button" class="${pending ? 'primary-button' : 'secondary-button'}" data-habit-action="weekly" data-date="${rdate}">Xem tổng kết</button></div>`;
  }
  function todayBlock(date) {
    const tdate = backfill ? shiftDate(date, -1) : date;
    const tday = rhythmDay(data(), tdate), lday = rhythmDay(data(), date);
    const split = (day, keep) => day.parts.map(p => ({ ...p, rows: p.rows.filter(r => keep(r.type)) })).filter(p => p.rows.length);
    const training = split(tday, t => t !== 'base'), life = split(lday, t => t === 'base');
    const pts = dayScore(data(), tdate);
    const nTraining = data().habits.filter(isTraining).length, nLife = habitsIn(data(), 'foundation').length;
    const dense = nTraining > SOFT_LIMIT ? `<p class="rhythm-note">Đang rèn ${nTraining} thói quen cùng lúc, hơi nhiều. Việc nào đã tự chạy, hãy chuyển sang Nhịp sống ở Danh sách thói quen.</p>` : '';
    const trainingEmpty = !training.length ? `<div class="rhythm-empty"><p>Chưa có thói quen nào đang rèn. Mở Danh sách thói quen để thêm, rồi chuyển sang rèn luyện.</p></div>`
      : !tday.due ? `<div class="rhythm-empty"><p>${backfill ? 'Hôm qua không có thói quen nào theo lịch.' : 'Hôm nay không có thói quen nào theo lịch. Nghỉ cũng là một phần của nhịp.'}</p></div>` : '';
    const lifeEmpty = !life.length ? `<div class="rhythm-empty"><p>${nLife ? 'Hôm nay không có việc nào trong Nhịp sống theo lịch.' : 'Chưa có việc nào thành nếp. Khi một thói quen đã tự chạy, chuyển nó sang Nhịp sống.'}</p></div>` : '';
    const tabBtn = (key, label, n) => `<button type="button" role="tab" id="habit-tab-${key}" class="habit-tab ${tab === key ? 'on' : ''}" aria-selected="${tab === key}" aria-controls="habit-panel-${key}" data-habit-action="tab" data-tab="${key}">${label} <span>${n}</span></button>`;
    const score = pts.due ? `<span class="habit-points" aria-label="Điểm ${pts.avg === null ? 'chưa có' : fmt(pts.avg) + ' trên 10'}, ${pts.scored} trên ${pts.due} đã chấm">Điểm ${backfill ? 'hôm qua' : 'hôm nay'} <b>${pts.avg === null ? '–' : fmt(pts.avg)}</b>/10 · ${pts.scored}/${pts.due} đã chấm</span>` : '';
    const banner = backfill ? `<div class="backfill-banner" role="status"><span>Đang chấm bù cho hôm qua, ${e(dateLabel(tdate, { weekday: 'long' }).replace(/^T/, 't'))}.</span><button type="button" class="text-button" data-habit-action="backfill" data-on="0">Về hôm nay</button></div>` : '';
    const backfillLink = !backfill && nTraining ? `<button type="button" class="text-button" data-habit-action="backfill" data-on="1">Chấm bù hôm qua</button>` : '';
    return `<section class="rhythm-today habit-panels ${backfill ? 'is-backfill' : ''}" data-tab="${tab}" aria-label="Thói quen hôm nay">
      ${backfill ? '' : weeklyCard(date)}
      <div class="habit-tabs" role="tablist" aria-label="Thói quen">${tabBtn('training', 'Thói quen rèn luyện', nTraining)}${tabBtn('life', 'Nhịp sống', nLife)}</div>
      <div class="habit-panel panel-training" id="habit-panel-training" role="tabpanel" aria-labelledby="habit-tab-training">
        <div class="habit-panel-top"><h3>Thói quen rèn luyện</h3><span class="rhythm-count">${score}<button type="button" class="rhythm-help" data-habit-action="help" aria-label="Thói quen rèn luyện và Nhịp sống hoạt động thế nào">?</button></span></div>
        ${banner}${trainingEmpty}${groups(training, tdate)}${dense}
        <div class="rhythm-links"><button type="button" class="text-button habit-list-link" data-nav="habits">Danh sách thói quen ${icon('chevron')}</button>${backfillLink}</div></div>
      <div class="habit-panel panel-life" id="habit-panel-life" role="tabpanel" aria-labelledby="habit-tab-life">
        <div class="habit-panel-top"><h3>Nhịp sống</h3></div>
        <p class="habit-panel-intro">Những việc đã rèn xong. Không chấm điểm hằng ngày, tối Chủ nhật chỉ hỏi tuần này còn giữ không.</p>
        ${lifeEmpty}${groups(life, date)}
        <div class="rhythm-links"><button type="button" class="text-button" data-nav="habits">Danh sách thói quen ${icon('chevron')}</button></div></div></section>`;
  }
  // Tấm ghi điểm: dưới 5 hỏi "Điều gì cản trở hôm nay?" và bắt buộc một lý do; từ 5 chỉ là ghi chú không bắt buộc.
  function openScore(h, date, value) {
    const log = habitLog(data(), h.id, date), v = value ?? logScore(log);
    if (v === null) return;
    const low = v < LOW_SCORE, tags = log && logScore(log) === v || log && value === undefined ? (log.reason_tags || []) : (log?.reason_tags || []);
    const [note, plan = ''] = String(log?.note || '').split(PLAN_MARK);
    openDialog(low ? 'Điều gì cản trở hôm nay?' : 'Ghi chú cho điểm hôm nay', `<form id="habit-score-form" class="score-form" data-id="${e(h.id)}" data-date="${date}" data-score="${v}" novalidate>
      <p class="dialog-copy"><strong>${e(h.name)}</strong>: ${v} điểm${date !== today() ? ', hôm qua' : ''}. ${low ? 'Điểm dưới 5 bắt buộc ghi lý do. Chọn nhanh một hoặc vài ô, viết thêm nếu muốn.' : 'Ghi chú không bắt buộc.'}</p>
      ${low ? `<fieldset class="reason-chips"><legend class="sr-only">Lý do</legend>${REASONS.map(r => `<label><input type="checkbox" name="reason" value="${e(r)}" ${tags.includes(r) ? 'checked' : ''}><span>${e(r)}</span></label>`).join('')}</fieldset>` : ''}
      <label for="score-note">${low ? 'Viết thêm' : 'Ghi chú'}</label><textarea id="score-note" name="note" rows="2" maxlength="300" placeholder="${low ? 'Ví dụ: họp đến 19 giờ, chỉ đi bộ 10 phút' : 'Điều gì giúp hôm nay tốt?'}">${e(note.trim())}</textarea>
      ${low ? `<label for="score-plan">Lần sau gặp lại điều này, mình sẽ… <span class="field-optional">(không bắt buộc)</span></label><input id="score-plan" name="plan" maxlength="150" value="${e(plan.trim())}" placeholder="Ví dụ: đi bộ 10 phút ngay sau bữa trưa">` : ''}
      <p class="habit-form-status" role="alert"></p>
      <div class="button-row"><button class="primary-button" type="submit">Lưu điểm ${v}</button>${log ? `<button type="button" class="text-button" data-habit-action="score-clear" data-id="${e(h.id)}" data-date="${date}">Bỏ chấm</button>` : ''}</div></form>`);
    if (low) dialog.querySelector('.reason-chips input')?.focus();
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
    const box = bar.parentElement.querySelector('.score-value'); if (box) { box.textContent = v; box.classList.remove('none'); box.classList.toggle('low', v < LOW_SCORE); }
  }
  function pointerDown(event) {
    const bar = event.target.closest?.('.score-bar'); if (!bar || event.button > 0) return false;
    event.preventDefault(); bar.focus({ preventScroll: true });
    try { bar.setPointerCapture(event.pointerId); } catch { /* Old Safari: move events still reach the document. */ }
    let v = valueAt(bar, event.clientX); paint(bar, v); bar.classList.add('dragging');
    const move = ev => { v = valueAt(bar, ev.clientX); paint(bar, v); };
    const up = ev => {
      bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up); bar.removeEventListener('pointercancel', up); bar.classList.remove('dragging');
      if (ev.type === 'pointercancel') return rerender();
      // Nuốt cú click ngay sau khi thả tay, để tấm lý do vừa mở không bị đóng bởi chính cú chạm này.
      const swallow = e2 => { e2.stopPropagation(); e2.preventDefault(); };
      document.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => { document.removeEventListener('click', swallow, { capture: true }); commitScore(habit(bar.dataset.scoreId), bar.dataset.date, v); }, 0);
    };
    bar.addEventListener('pointermove', move); bar.addEventListener('pointerup', up); bar.addEventListener('pointercancel', up);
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
    if (tip.kind === 'blank') return button('to-queue', 'Đưa về Chờ', tip.habit.id, '', 'text-button');
    if (tip.kind === 'ready' && milestoneDue(tip.habit, today())) return button('graduate', 'Chuyển sang Nhịp sống', tip.habit.id, '', 'text-button');
    if (tip.kind === 'retrain') return button('toggle', 'Rèn lại', tip.habit.id, '', 'text-button');
    return button('edit', 'Mở thẻ', tip.habit.id, `aria-label="Mở thẻ ${e(tip.habit.name)}"`, 'text-button');
  }
  function openWeekly(rdate) {
    const sum = weekSummary(data(), rdate), life = habitsIn(data(), 'foundation');
    const retrain = life.filter(h => reviewSuggestion(data(), h, rdate) === 'retrain').map(h => ({ kind: 'retrain', habit: h, title: `${h.name} hai tuần liền chưa giữ được.`, text: 'Có thể đưa lại vào rèn luyện một thời gian.' }));
    const tips = [...sum.tips, ...retrain].slice(0, 5);
    const kpi = (n, label) => `<div class="week-kpi"><b>${n}</b><span>${label}</span></div>`;
    const rows = sum.rows.map(r => `<li><span class="week-name">${e(r.habit.name)}</span><span class="week-bar" aria-hidden="true"><i class="${r.avg !== null && r.avg < LOW_SCORE ? 'low' : ''}" style="width:${r.avg === null ? 0 : r.avg * 10}%"></i></span><b>${r.avg === null ? '–' : fmt(r.avg)}</b><span class="week-trend trend-${r.trend}" aria-label="${TREND[r.trend][1]}">${TREND[r.trend][0]}</span></li>`).join('');
    const lifeBlocks = life.map(h => { const old = reviewed(h, rdate); return `<fieldset class="review-habit kept-q"><legend>${e(h.name)}</legend><div class="kept-choice"><label><input type="radio" name="k-${e(h.id)}" value="1" ${old?.kept === true ? 'checked' : ''}><span>Còn giữ</span></label><label><input type="radio" name="k-${e(h.id)}" value="0" ${old?.kept === false ? 'checked' : ''}><span>Chưa giữ</span></label></div></fieldset>`; }).join('');
    openDialog('Tổng kết tuần', `<form id="habit-weekly-form" data-date="${rdate}" class="review-form week-summary">
      <p class="dialog-copy">${e(dateLabel(sum.monday))} đến ${e(dateLabel(rdate))}.</p>
      <div class="week-kpis">${kpi(sum.lifestyle === null ? '–' : fmt(sum.lifestyle), 'Điểm lối sống')}${kpi(sum.delta === null ? '–' : (sum.delta >= 0 ? '+' : '') + fmt(sum.delta), 'So với tuần trước')}${kpi(`${sum.scored}/${sum.due}`, 'Lần đã chấm')}</div>
      ${rows ? `<h3 class="review-group">Từng thói quen</h3><ul class="week-rows">${rows}</ul>` : ''}
      <h3 class="review-group">Gợi ý cho tuần tới</h3>
      ${tips.length ? `<ul class="week-tips">${tips.map(t => `<li class="tip-${t.kind}"><p><strong>${e(t.title)}</strong> ${e(t.text)}</p>${tipButton(t)}</li>`).join('')}</ul>` : '<p class="dialog-copy">Chưa thấy quy luật nào cần đổi. Cứ giữ nhịp, càng chấm đều thì gợi ý càng đúng.</p>'}
      ${lifeBlocks ? `<h3 class="review-group">Nhịp sống: tuần này còn giữ không?</h3>${lifeBlocks}` : ''}
      <p class="habit-form-status" role="alert"></p>
      <div class="button-row"><button class="primary-button" type="submit">${lifeBlocks ? 'Lưu tổng kết' : 'Xong'}</button></div></form>`);
  }
  function submitWeekly(form) {
    if (!dialog.open || !dialog.contains(form)) return;
    const rdate = form.dataset.date, life = habitsIn(data(), 'foundation'), v = new FormData(form), out = [];
    for (const h of life) { const k = v.get('k-' + h.id); if (k === null) return (form.querySelector('.habit-form-status').textContent = `Hãy chọn còn giữ hay chưa cho “${h.name}”.`); out.push({ habit_id: h.id, date: rdate, kind: 'weekly', kept: k === '1' }); }
    out.forEach(payload => queue('habit-review', payload));
    dialog.close(); if (out.length) toast('Đã lưu tổng kết tuần.');
  }
  function openHelp() {
    openDialog('Thói quen rèn luyện và Nhịp sống', `<div class="rhythm-help-body"><ul>
      <li><strong>Thói quen rèn luyện</strong>: những việc bạn đang cam kết rèn, hiện khi hôm nay có lịch. Mỗi thói quen chấm từ 1 đến 10 trên thanh ngang: 1 là không làm, 5 là làm bản nhỏ, 10 là trọn vẹn. Dưới 5 thì ghi lý do, chọn nhanh một ô là đủ.</li>
      <li><strong>Ngày N/mốc</strong>: đếm theo ngày lịch từ ngày bắt đầu rèn. Mốc Dễ ${TARGET_DAYS[1]}, Vừa ${TARGET_DAYS[2]}, Khó ${TARGET_DAYS[3]} ngày là ngày dừng lại xem xét: đến mốc, ứng dụng hỏi việc đã thành nếp chưa rồi để bạn chọn sang Nhịp sống hay rèn tiếp. Lỡ một ngày không bị đếm lại.</li>
      <li><strong>Giới hạn</strong>: tối đa ${hardLimit()} việc khó và ${limit()} việc khó cộng vừa cùng lúc. Việc dễ không giới hạn.</li>
      <li><strong>Nhịp sống</strong>: những việc đã rèn xong, không chấm điểm hằng ngày. Bấm Đã thành nếp ở Danh sách thói quen bất cứ lúc nào bạn thấy việc đã tự chạy.</li>
      <li><strong>Chờ</strong>: không hiện ở Hôm nay. Ở Danh sách thói quen, tích rồi bấm Chuyển sang rèn luyện hoặc Xóa.</li>
    </ul><p class="dialog-copy">Mỗi buổi là một chuỗi: việc sau nối ngay việc trước. Điểm hôm nay là trung bình các thói quen đã chấm, không cộng dồn qua các ngày. Quên chấm thì bấm Chấm bù hôm qua. Từ 17 giờ Chủ nhật có tổng kết tuần với gợi ý từ điểm và lý do của bạn.</p></div>`);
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
          ? `<button type="button" class="template-tag zone-${target}" data-habit-action="template" data-key="${t.key}" aria-label="Thêm ${e(t.name)} vào ${zoneWord(target)}">Thêm vào Chờ</button>`
          : `<span class="template-tag added">${isTraining(have) ? 'Đang rèn' : have.zone === 'foundation' ? 'Đã có' : 'Đang chờ'}</span>`;
        return `<li class="template-row${have ? ' have' : ''}"><div><strong>${e(t.name)}</strong><span>${e(where)}</span></div>${right}</li>`;
      }).join('');
      return `<li class="template-group"><h4>${label}</h4><ul class="template-list">${items}</ul></li>`;
    }).join('');
    const remaining = TEMPLATES.filter(t => !exists(t.name)).length;
    openDialog('Thêm thói quen', `<div class="habit-chooser"><h3>Bắt đầu từ bộ mẫu</h3><p class="dialog-copy">Mẫu đã điền sẵn độ khó, tín hiệu và bản nhỏ nhất, xếp theo buổi. Mẫu thêm vào Chờ, rồi bạn tích để chuyển sang rèn luyện.</p>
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
      <fieldset class="target-choice"><legend>Mốc rèn luyện</legend><div>${Object.values(TARGET_DAYS).map(value => `<label><input type="radio" name="target_days" value="${value}" ${value === target ? 'checked' : ''}><span>${value} ngày</span></label>`).join('')}</div><p class="field-hint">Mốc là ngày dừng lại xem xét, không phải vạch đích. Lỡ một ngày không bị đếm lại.</p></fieldset>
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
    if (action === 'weekly') return openWeekly(el.dataset.date);
    if (action === 'create') return openWizard();
    if (action === 'tab') {
      tab = el.dataset.tab === 'life' ? 'life' : 'training';
      const section = el.closest('.habit-panels'); if (!section) return;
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
    if (action === 'score-open') { const log = habitLog(data(), h.id, el.dataset.date); return log ? openScore(h, el.dataset.date) : document.querySelector(`.score-bar[data-score-id="${CSS.escape(h.id)}"]`)?.focus(); }
    if (action === 'score-clear') { dialog.close(); return queue('habit-log', { habit_id: h.id, date: el.dataset.date, status: null }); }
    if (action === 'select') { if (selected.has(h.id)) selected.delete(h.id); else selected.add(h.id); rerender(); return requestAnimationFrame(() => document.querySelector(`[data-habit-id="${CSS.escape(h.id)}"] .habit-box`)?.focus()); }
    if (action === 'graduate') { dialog.close(); return graduate(h); }
    if (action === 'to-queue') { if (dialog.open && dialog.querySelector('#habit-weekly-form')) dialog.close(); queue('habit', { id: h.id, today: today(), patch: { zone: 'queue' }, expected: { zone: h.zone } }); return toast(`“${h.name}” đã về Chờ. Lịch sử vẫn giữ.`); }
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
      if (dialog.open && dialog.querySelector('#habit-weekly-form')) dialog.close();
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

  return { render, todayBlock, handle, submit, submitWizard, submitMilestone, submitWeekly, submitScore, pointerDown, keyDown, onKindChange, full, limit, hardLimit, slotCount };
}
