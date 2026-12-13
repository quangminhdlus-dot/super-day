// Thói quen trong màn Hôm nay (anh chốt 13/12/2026 14:00): hai ô Thói quen rèn luyện và Nhịp sống, nhãn độ khó Dễ, Vừa, Khó,
// "Ngày N/mốc", trang Danh sách thói quen tích ô để đưa ra Hôm nay, giới hạn việc khó. Chia theo buổi giữ từ lát 1 hướng A1.
// Mọi thay đổi đi qua queue() của ứng dụng, nên được giữ khi mất mạng và gửi lại một lần qua RPC mutate.
import { WEEKDAYS, PARTS, DIFFICULTIES, TARGET_DAYS, daysLabel, habitsIn, habitLog, weekRate, rhythmDay, difficultyOf, difficultyLabel, targetDays, trainingDay, trainingZone, trainingCounts, isTraining } from './domain.js';

const FIELDS = [
  ['cue', 'Tín hiệu', 'Sau khi… thì tôi…, hoặc một giờ cố định', 1000],
  ['full_version', 'Phiên bản đầy đủ', 'Làm trọn khi ngày bình thường', 1000],
  ['tiny_version', 'Phiên bản nhỏ nhất cho ngày tệ', 'Việc nhỏ đến mức ngày tệ nhất vẫn làm được', 1000],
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
const CHOICES = {
  build: [['full', 'Đủ', 'làm bản đầy đủ'], ['tiny', 'Nhỏ', 'làm bản nhỏ nhất'], ['missed', 'Chưa', 'chưa làm']],
  break: [['kept', 'Giữ', 'giữ được hôm nay'], ['lapsed', 'Lỡ', 'lỡ hôm nay']],
};
const DIFF_HINT = { 1: 'Chỉ cần nhớ là làm được', 2: 'Cần cố gắng vài tuần', 3: 'Cần cố gắng nhiều tháng' };

export function createHabitsView({ data, today, queue, icon, e, openDialog, dialog, toast }) {
  const habit = id => data().habits.find(h => h.id === id);
  const limit = () => Number(data().lifestyle.max_slots) || 3;
  const hardLimit = () => Math.min(limit(), Number(data().lifestyle.max_hard) || 2);
  const slotCount = () => habitsIn(data(), 'slot').length;
  const full = () => slotCount() >= limit();
  let tab = 'training';

  // Lý do không đưa được thói quen ra Hôm nay với độ khó d (null là đưa được). Bỏ qua chính nó khi đổi độ khó.
  function blocked(h, d = difficultyOf(h)) {
    const others = data().habits.filter(x => isTraining(x) && x.id !== h?.id);
    if (d === 3 && others.filter(x => difficultyOf(x) === 3).length >= hardLimit()) return `Đã đủ ${hardLimit()} việc khó. Bắt đầu bằng một bản dễ hơn, hoặc chờ một việc khó chuyển sang Nhịp sống.`;
    if (d >= 2 && others.filter(x => x.zone === 'slot').length >= limit()) return `Đã đủ ${limit()} việc khó và vừa. Bắt đầu bằng một bản dễ, hoặc chờ một việc chuyển sang Nhịp sống.`;
    return null;
  }
  const chip = h => `<span class="diff-chip diff-${difficultyOf(h)}">${difficultyLabel(h)}</span>`;
  const dayBadge = (h, date) => { const n = trainingDay(h, date), t = targetDays(h); return `<span class="habit-day" aria-label="Ngày ${n} trên ${t}"><b>Ngày ${n}</b>/${t}</span>`; };
  const bar = (h, date) => `<span class="habit-bar" aria-hidden="true"><i style="width:${Math.min(100, trainingDay(h, date) / targetDays(h) * 100).toFixed(1)}%"></i></span>`;

  function button(action, label, id, attrs = '', cls = 'habit-action') {
    return `<button type="button" class="${cls}" data-habit-action="${action}" data-id="${e(id)}" ${attrs}>${label}</button>`;
  }
  const box = (h, on, reason) => `<button type="button" class="habit-box ${on ? 'on' : ''}" role="checkbox" aria-checked="${on}" data-habit-action="toggle" data-id="${e(h.id)}" aria-label="${on ? 'Cho về Chờ' : 'Đưa ra Hôm nay để rèn'}: ${e(h.name)}" ${reason ? 'aria-disabled="true"' : ''}>${on ? icon('check') : ''}</button>`;

  // Trang Danh sách thói quen: một ô vuông thay cho bốn nút chuyển vùng.
  function row(h, index, list, kind) {
    const date = today(), reason = kind === 'queue' ? blocked(h) : null;
    const meta = [kind === 'training' ? `Ngày ${trainingDay(h, date)}/${targetDays(h)}` : '', PART_LABEL[h.part_of_day] || '', daysLabel(h.days)].filter(Boolean).join(' · ');
    const tools = kind === 'training' ? [button('move', 'Sang Nhịp sống', h.id, 'data-zone="foundation"'), button('edit', 'Mở thẻ', h.id)]
      : kind === 'queue' ? [
        button('order', icon('chevron', 'up'), h.id, `data-step="-1" aria-label="Đưa ${e(h.name)} lên trước" ${index === 0 ? 'disabled' : ''}`, 'icon-button habit-order'),
        button('order', icon('chevron', 'down'), h.id, `data-step="1" aria-label="Đưa ${e(h.name)} xuống sau" ${index === list.length - 1 ? 'disabled' : ''}`, 'icon-button habit-order'),
        button('edit', 'Mở thẻ', h.id)]
      : [button('toggle', 'Rèn lại', h.id), button('edit', 'Mở thẻ', h.id)];
    return `<li class="habit-row row-${kind}" data-habit-id="${e(h.id)}">${kind === 'life' ? '' : box(h, kind === 'training', reason)}
      <div class="habit-row-body"><h3>${kind === 'life' ? '' : chip(h)}${e(h.name)}${h.kind === 'break' ? ' <span class="habit-kind">Bỏ</span>' : ''}</h3><p class="habit-meta">${e(meta)}</p>${reason ? `<p class="habit-lock">${e(reason)}</p>` : ''}
      <div class="habit-actions">${tools.join('')}</div></div></li>`;
  }
  function list(kind) {
    const all = data().habits;
    const items = kind === 'training' ? all.filter(isTraining).sort((a, b) => (a.day_order || 0) - (b.day_order || 0)) : habitsIn(data(), kind === 'queue' ? 'queue' : 'foundation');
    const empty = { training: 'Chưa có thói quen nào đang rèn. Tích một ô ở mục Chờ để bắt đầu.', queue: 'Chưa có thói quen nào đang chờ.', life: 'Chưa có thói quen nào thành nếp. Khi một việc đã tự chạy, bấm Sang Nhịp sống.' }[kind];
    return `<ol class="habit-list">${items.map((h, i, l) => row(h, i, l, kind)).join('') || `<li class="habit-none">${empty}</li>`}</ol>`;
  }
  function render() {
    const c = trainingCounts(data());
    const tile = (n, max, label) => `<div class="cap-tile ${max && n >= max ? 'full' : ''}"><b>${n}${max ? '/' + max : ''}</b><span>${label}</span></div>`;
    return `<button type="button" class="text-button habits-back" data-nav="today">${icon('chevron', 'left')} Hôm nay</button>
      <div class="page-heading simple habits-heading"><div><h1>Danh sách thói quen</h1><p>Tích ô vuông là đưa thói quen ra màn Hôm nay để rèn. Bỏ tích là cho về Chờ, lịch sử vẫn giữ.</p></div>
      <button type="button" class="primary-button habit-add" data-habit-action="add">${icon('plus')} Thêm thói quen</button></div>
      <div class="cap-tiles" aria-label="Sức chứa">${tile(c.hard, hardLimit(), 'việc khó')}${tile(c.heavy, limit(), 'khó và vừa')}${tile(c.total, 0, 'đang rèn')}</div>
      <div class="habits-layout">
        <section class="panel habit-zone-panel zone-training" aria-labelledby="list-training"><div class="section-top"><h2 id="list-training">Đang rèn luyện</h2><span class="count-badge">${c.total}</span></div><p class="section-description">Hiện ở màn Hôm nay, ô Thói quen rèn luyện.</p>${list('training')}</section>
        <section class="panel habit-zone-panel zone-queue" aria-labelledby="list-queue"><div class="section-top"><h2 id="list-queue">Chờ</h2><span class="count-badge">${habitsIn(data(), 'queue').length}</span></div><p class="section-description">Chưa hiện ở Hôm nay. Xếp theo thứ tự bạn muốn bắt đầu.</p>${list('queue')}</section>
        <section class="panel habit-zone-panel zone-life" aria-labelledby="list-life"><div class="section-top"><h2 id="list-life">Nhịp sống</h2><span class="count-badge">${habitsIn(data(), 'foundation').length}</span></div><p class="section-description">Những việc đã thành nếp, hiện ở ô Nhịp sống trong Hôm nay.</p>${list('life')}</section>
      </div>
      <p class="habits-note">Mốc là ngày dừng lại xem xét, không phải vạch đích: Dễ ${TARGET_DAYS[1]} ngày, Vừa ${TARGET_DAYS[2]} ngày, Khó ${TARGET_DAYS[3]} ngày. Lỡ một ngày không bị đếm lại. Việc đã tự chạy thì chuyển sang Nhịp sống sớm cũng được.</p>`;
  }

  // Màn Hôm nay: hai ô Thói quen rèn luyện và Nhịp sống (trên máy tính nằm cạnh nhau), chia theo buổi.
  function checks(h, log, date) {
    const id = e(h.id), name = e(h.name);
    return CHOICES[h.kind === 'break' ? 'break' : 'build'].map(([status, label, said]) =>
      `<button type="button" class="habit-check ${log?.status === status ? 'on status-' + status : ''}" data-habit-action="log" data-id="${id}" data-status="${status}" data-date="${date}" aria-pressed="${log?.status === status}" aria-label="${name}: ${said}">${label}</button>`).join('');
  }
  function todayRow({ habit: h, type }, date) {
    const log = habitLog(data(), h.id, date), id = e(h.id), name = e(h.name);
    if (type === 'rest') return `<li class="rhythm-habit rest" data-habit-id="${id}"><button type="button" class="rhythm-name" data-habit-action="edit" data-id="${id}"><strong>${chip(h)}${name}</strong><span>Nghỉ hôm nay · lịch ${e(daysLabel(h.days).toLowerCase())}</span></button></li>`;
    if (type === 'focus') {
      const rate = weekRate(data(), h, date);
      return `<li class="rhythm-habit focus kind-${h.kind}" data-habit-id="${id}"><div class="rhythm-head"><button type="button" class="rhythm-name" data-habit-action="edit" data-id="${id}"><strong>${chip(h)}${name}</strong><span>${rate.planned ? `Tuần này ${rate.done}/${rate.planned}` : 'Tuần này: chưa tích'}${h.tiny_version ? ` · Nhỏ nhất: ${e(h.tiny_version)}` : ''}</span></button>${dayBadge(h, date)}</div>${bar(h, date)}<div class="habit-checks" role="group" aria-label="Tích ${name}">${checks(h, log, date)}</div></li>`;
    }
    const doneStatus = h.kind === 'break' ? 'kept' : 'full', on = log?.status === doneStatus;
    const rate = type === 'light' ? weekRate(data(), h, date) : null;
    const sub = type === 'light' ? (rate.planned ? `Tuần này ${rate.done}/${rate.planned}` : '') : h.cue ? e(h.cue) : '';
    return `<li class="rhythm-habit ${type}" data-habit-id="${id}"><button type="button" class="rhythm-tick ${on ? 'on' : ''}" data-habit-action="log" data-id="${id}" data-status="${doneStatus}" data-date="${date}" aria-pressed="${on}" aria-label="${name}: đã làm">${icon('check')}</button><button type="button" class="rhythm-name" data-habit-action="edit" data-id="${id}"><strong>${type === 'light' ? chip(h) : ''}${name}</strong>${sub ? `<span>${sub}</span>` : ''}</button>${type === 'light' ? dayBadge(h, date) : ''}</li>`;
  }
  const groups = (parts, date) => parts.map(part => `<div class="rhythm-part part-${part.key}"><h4 class="rhythm-part-title">${part.label}</h4><ul class="rhythm-list">${part.rows.map(r => todayRow(r, date)).join('')}</ul></div>`).join('');
  function todayBlock(date) {
    const day = rhythmDay(data(), date);
    const split = keep => day.parts.map(p => ({ ...p, rows: p.rows.filter(r => keep(r.type)) })).filter(p => p.rows.length);
    const training = split(t => t !== 'base'), life = split(t => t === 'base');
    const nTraining = data().habits.filter(isTraining).length, nLife = habitsIn(data(), 'foundation').length;
    const dense = nTraining > SOFT_LIMIT ? `<p class="rhythm-note">Đang rèn ${nTraining} thói quen cùng lúc, hơi nhiều. Việc nào đã tự chạy, hãy chuyển sang Nhịp sống ở Danh sách thói quen.</p>` : '';
    const trainingEmpty = !training.length ? `<div class="rhythm-empty"><p>Chưa có thói quen nào đang rèn. Thêm từ bộ mẫu, hoặc tích một việc đang chờ ở Danh sách thói quen.</p></div>`
      : !day.due ? `<div class="rhythm-empty"><p>Hôm nay không có thói quen nào theo lịch. Nghỉ cũng là một phần của nhịp.</p></div>` : '';
    const lifeEmpty = !life.length ? `<div class="rhythm-empty"><p>${nLife ? 'Hôm nay không có việc nào trong Nhịp sống theo lịch.' : 'Chưa có việc nào thành nếp. Khi một thói quen đã tự chạy, chuyển nó sang Nhịp sống.'}</p></div>` : '';
    const tabBtn = (key, label, n) => `<button type="button" role="tab" id="habit-tab-${key}" class="habit-tab ${tab === key ? 'on' : ''}" aria-selected="${tab === key}" aria-controls="habit-panel-${key}" data-habit-action="tab" data-tab="${key}">${label} <span>${n}</span></button>`;
    return `<section class="rhythm-today habit-panels" data-tab="${tab}" aria-label="Thói quen hôm nay">
      <div class="habit-tabs" role="tablist" aria-label="Thói quen">${tabBtn('training', 'Thói quen rèn luyện', nTraining)}${tabBtn('life', 'Nhịp sống', nLife)}</div>
      <div class="habit-panel panel-training" id="habit-panel-training" role="tabpanel" aria-labelledby="habit-tab-training">
        <div class="habit-panel-top"><h3>Thói quen rèn luyện</h3><span class="rhythm-count">${day.due ? `${day.done}/${day.due} đã làm` : ''}<button type="button" class="rhythm-help" data-habit-action="help" aria-label="Thói quen rèn luyện và Nhịp sống hoạt động thế nào">?</button></span></div>
        ${trainingEmpty}${groups(training, date)}${dense}
        <div class="rhythm-links"><button type="button" class="text-button" data-habit-action="add">${icon('plus')} Thêm thói quen</button><button type="button" class="text-button" data-nav="habits">Danh sách thói quen ${icon('chevron')}</button></div></div>
      <div class="habit-panel panel-life" id="habit-panel-life" role="tabpanel" aria-labelledby="habit-tab-life">
        <div class="habit-panel-top"><h3>Nhịp sống</h3></div>
        <p class="habit-panel-intro">Những việc đã thành nếp. Không tính vào con số, chạm nếu muốn ghi lại.</p>
        ${lifeEmpty}${groups(life, date)}
        <div class="rhythm-links"><button type="button" class="text-button" data-nav="habits">Danh sách thói quen ${icon('chevron')}</button></div></div></section>`;
  }
  function openHelp() {
    openDialog('Thói quen rèn luyện và Nhịp sống', `<div class="rhythm-help-body"><ul>
      <li><strong>Thói quen rèn luyện</strong>: những việc bạn đang cam kết rèn, hiện khi hôm nay có lịch. Thói quen Khó và Vừa có nút Đủ, Nhỏ, Chưa (thói quen kiểu bỏ thì Giữ, Lỡ); thói quen Dễ chỉ có một ô tròn.</li>
      <li><strong>Ngày N/mốc</strong>: đếm theo ngày lịch từ ngày bắt đầu rèn. Mốc Dễ ${TARGET_DAYS[1]}, Vừa ${TARGET_DAYS[2]}, Khó ${TARGET_DAYS[3]} ngày là ngày dừng lại xem xét. Lỡ một ngày không bị đếm lại.</li>
      <li><strong>Giới hạn</strong>: tối đa ${hardLimit()} việc khó và ${limit()} việc khó cộng vừa cùng lúc. Việc dễ không giới hạn.</li>
      <li><strong>Nhịp sống</strong>: những việc đã thành nếp, không tính vào con số. Chuyển sang đây bất cứ lúc nào bạn thấy việc đã tự chạy.</li>
      <li><strong>Chờ</strong>: không hiện ở Hôm nay. Mở ở Danh sách thói quen.</li>
    </ul><p class="dialog-copy">Mỗi buổi là một chuỗi: việc sau nối ngay việc trước. Con số "đã làm" chỉ đếm thói quen rèn luyện có lịch hôm nay.</p></div>`);
  }

  const exists = name => data().habits.some(h => h.name.trim().toLowerCase() === name.trim().toLowerCase());
  const byName = name => data().habits.find(h => h.name.trim().toLowerCase() === name.trim().toLowerCase());
  const templateZone = t => t.zone === 'foundation' || t.zone === 'queue' ? t.zone : blocked(null, t.difficulty) ? 'queue' : trainingZone(t.difficulty);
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
          ? `<button type="button" class="template-tag zone-${target}" data-habit-action="template" data-key="${t.key}" aria-label="Thêm ${e(t.name)} vào ${zoneWord(target)}">${isTraining({ zone: target }) ? 'Rèn ngay' : target === 'foundation' ? 'Nhịp sống' : 'Để chờ'}</button>`
          : have.zone === 'queue' && !blocked(have)
            ? `<button type="button" class="template-tag zone-rhythm" data-habit-action="toggle" data-id="${e(have.id)}" aria-label="Đưa ${e(t.name)} ra Hôm nay">Rèn ngay</button>`
            : `<span class="template-tag added">${isTraining(have) ? 'Đang rèn' : have.zone === 'foundation' ? 'Đã có' : 'Đang chờ'}</span>`;
        return `<li class="template-row${have ? ' have' : ''}"><div><strong>${e(t.name)}</strong><span>${e(where)}</span></div>${right}</li>`;
      }).join('');
      return `<li class="template-group"><h4>${label}</h4><ul class="template-list">${items}</ul></li>`;
    }).join('');
    const remaining = TEMPLATES.filter(t => !exists(t.name)).length;
    openDialog('Thêm thói quen', `<div class="habit-chooser"><h3>Bắt đầu từ bộ mẫu</h3><p class="dialog-copy">Mẫu đã điền sẵn độ khó, tín hiệu và bản nhỏ nhất, xếp theo buổi. Khi đã đủ việc khó, mẫu khó sẽ vào Chờ.</p>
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
        <fieldset class="start-choice"><legend>Bắt đầu</legend><label><input type="radio" name="start" value="now" checked> Rèn ngay hôm nay</label><label><input type="radio" name="start" value="later"> Để chờ</label></fieldset>
        <fieldset class="part-choice"><legend>Làm vào buổi nào</legend><div>${PARTS.map(([value, label], i) => `<label><input type="radio" name="part_of_day" value="${value}" ${i === 0 ? 'checked' : ''}><span>${label}</span></label>`).join('')}</div></fieldset>
        <label for="wizard-cue">Tín hiệu: sau khi… thì tôi…</label><textarea id="wizard-cue" name="cue" rows="2" maxlength="1000" placeholder="Sau khi Hơi thở tỏa sáng thì tôi thiền tầm nhìn"></textarea>
        <label for="wizard-tiny">Phiên bản nhỏ nhất cho ngày tệ</label><textarea id="wizard-tiny" name="tiny_version" rows="2" maxlength="1000" placeholder="Nhỏ đến mức ngày tệ nhất vẫn làm được. Bắt buộc với việc Vừa và Khó."></textarea></fieldset>
      <fieldset data-wizard-step="3" hidden><legend>Bước 3 trên 3: điều giữ bạn đi tiếp (không bắt buộc)</legend>
        <label for="wizard-full">Phiên bản đầy đủ</label><textarea id="wizard-full" name="full_version" rows="2" maxlength="1000" placeholder="Làm trọn khi ngày bình thường"></textarea>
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
    return { name: text('name'), kind: v.get('kind') === 'break' ? 'break' : 'build', difficulty, start: v.get('start') === 'later' ? 'later' : 'now', part_of_day: part, day_order: order,
      days: v.getAll('days').map(Number).filter(d => d >= 1 && d <= 7).sort((a, b) => a - b),
      cue: text('cue'), tiny_version: text('tiny_version'), full_version: text('full_version'), reward: text('reward'), why: text('why') };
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
      const current = habitLog(data(), h.id, el.dataset.date)?.status;
      return queue('habit-log', { habit_id: h.id, date: el.dataset.date, status: current === el.dataset.status ? null : el.dataset.status });
    }
    if (action === 'edit') return openEditor(h);
    if (action === 'delete') {
      if (!window.confirm(`Xóa thói quen “${h.name}”?`)) return;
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

  // Placeholders follow the chosen kind so a "Bỏ" habit reads naturally.
  function onKindChange(input) {
    const form = input.closest('#habit-form'); if (!form) return;
    form.querySelectorAll('textarea[data-hint-build]').forEach(area => { area.placeholder = input.value === 'break' ? area.dataset.hintBreak : area.dataset.hintBuild; });
  }

  return { render, todayBlock, handle, submit, submitWizard, onKindChange, full, limit, hardLimit, slotCount };
}
