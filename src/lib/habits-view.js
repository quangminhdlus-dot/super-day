// Nhịp sống (SPEC P1.1, P1.2, P1.3, P1.4; đợt A 12/12/2026; lát 1 hướng A1 13/12/2026): khối Nhịp sống hôm nay
// chia theo buổi, hai tầng sức (đang xây trong khe, việc nhẹ trong nhịp), trang Quản lý bốn vùng, bộ mẫu và tạo ba bước.
// Mọi thay đổi đi qua queue() của ứng dụng, nên được giữ khi mất mạng và gửi lại một lần qua RPC mutate.
import { WEEKDAYS, PARTS, daysLabel, habitsIn, daysBetween, habitLog, weekRate, rhythmDay } from './domain.js';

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
  { key: 'sleep', zone: 'slot', part_of_day: 'morning', day_order: 0, name: 'Nhịp ngủ và dậy', kind: 'build', days: EVERY_DAY, cue: 'Báo thức 5:30', full_version: 'Rời giường trong 15 phút sau 5:30, và tắt đèn lên giường lúc 21:45 đến 22:00', tiny_version: 'Dù đêm trước ngủ muộn vẫn rời giường lúc 5:30, bù bằng giấc trưa ngắn', reward: '', why: '' },
  { key: 'water', zone: 'foundation', part_of_day: 'morning', day_order: 1, name: 'Cốc nước ấm buổi sáng', kind: 'build', days: EVERY_DAY, cue: 'Ngay khi rời giường', full_version: '300 đến 500 ml nước ấm', tiny_version: 'Vài ngụm nước ấm', reward: '', why: '' },
  { key: 'breath', zone: 'rhythm', part_of_day: 'morning', day_order: 2, name: 'Hơi thở tỏa sáng 5 phút', kind: 'build', days: EVERY_DAY, cue: 'Sau khi uống cốc nước ấm', full_version: 'Ba vòng thở, khoảng 5 phút', tiny_version: 'Một vòng thở', reward: '', why: '' },
  { key: 'vision', zone: 'rhythm', part_of_day: 'morning', day_order: 3, name: 'Thiền tầm nhìn 13 phút', kind: 'build', days: EVERY_DAY, cue: 'Sau Hơi thở tỏa sáng', full_version: 'Thiền tầm nhìn 13 phút, kết thúc bằng việc chọn Việc số 1', tiny_version: '3 hơi thở và đọc câu tầm nhìn', reward: '', why: '' },
  { key: 'light', zone: 'rhythm', part_of_day: 'morning', day_order: 4, name: 'Ra ánh sáng 10 phút', kind: 'build', days: EVERY_DAY, cue: 'Khi trời sáng; lúc còn tối thì bật đèn sáng ngay khi dậy', full_version: 'Ra ban công hoặc ngoài trời ít nhất 10 phút', tiny_version: 'Mở cửa, đứng ở chỗ sáng 1 phút', reward: '', why: '' },
  { key: 'nap', zone: 'foundation', part_of_day: 'day', day_order: 10, name: 'Ngủ trưa 20 phút', kind: 'build', days: EVERY_DAY, cue: 'Sau bữa trưa', full_version: 'Ngủ trưa 20 phút trước 15:00', tiny_version: 'Nhắm mắt nghỉ 5 phút', reward: '', why: '' },
  { key: 'move', zone: 'slot', part_of_day: 'day', day_order: 11, name: 'Vận động 30 phút', kind: 'build', days: [1, 2, 3, 4, 5], cue: '', full_version: 'Thứ 2, 4, 6 chạy chậm đều 30 phút ở 132 đến 150 nhịp mỗi phút, hoặc đi bộ khoảng 50 phút. Thứ 3, 5 tập sáu bài cơ bắp, 2 đến 3 lượt', tiny_version: 'Đi bộ nhanh 10 phút', reward: 'Chỉ nghe sách nói hoặc nhạc yêu thích khi tập', why: '' },
  { key: 'plan', zone: 'queue', part_of_day: 'evening', day_order: 20, name: 'Viết Việc số 1 cho ngày mai', kind: 'build', days: EVERY_DAY, cue: 'Buổi tối, trước khi khép lại ngày', full_version: '', tiny_version: '', reward: '', why: '' },
  { key: 'english', zone: 'queue', part_of_day: 'evening', day_order: 21, name: 'Học tiếng Anh', kind: 'build', days: EVERY_DAY, cue: '', full_version: 'Tối kể bằng tiếng Việt cho Claude, sáng nói lại bằng tiếng Anh', tiny_version: '', reward: '', why: '' },
  { key: 'kind', zone: 'queue', part_of_day: 'evening', day_order: 21, name: 'Thiền tử tế với chính mình', kind: 'build', days: [2, 5], cue: 'Tối thứ 3 và thứ 6', full_version: 'Thiền khoảng 10 phút', tiny_version: '', reward: '', why: '' },
  { key: 'bath', zone: 'queue', part_of_day: 'evening', day_order: 22, name: 'Tắm nước ấm trước khi ngủ', kind: 'build', days: EVERY_DAY, cue: 'Khoảng 90 phút trước giờ ngủ', full_version: '', tiny_version: '', reward: '', why: '' },
  { key: 'phone', zone: 'slot', part_of_day: 'evening', day_order: 23, name: 'Điện thoại ngủ ngoài phòng', kind: 'break', days: EVERY_DAY, cue: '21:00, cắm sạc điện thoại ngoài phòng ngủ', full_version: 'Điện thoại nằm ngoài phòng ngủ cả đêm, dùng đồng hồ báo thức riêng', tiny_version: 'Đặt điện thoại xa giường, ngoài tầm với', reward: 'Một cuốn sách giấy cạnh giường', why: '' },
]);
const ZONE_TAG = { slot: 'Vào khe', rhythm: 'Vào nhịp', foundation: 'Nền đã có', queue: 'Hàng chờ' };
const ZONE_WHERE = { slot: 'Đang xây', rhythm: 'Việc nhẹ trong nhịp', foundation: 'Nền đã có', queue: 'Hàng chờ' };
const ZONE_TO = { slot: 'khe đang xây', rhythm: 'nhịp', foundation: 'Nền đã có', queue: 'Hàng chờ' };
const PART_LABEL = Object.fromEntries(PARTS);
const RHYTHM_SOFT_LIMIT = 8;
const CHOICES = {
  build: [['full', 'Đủ', 'làm bản đầy đủ'], ['tiny', 'Nhỏ', 'làm bản nhỏ nhất'], ['missed', 'Chưa', 'chưa làm']],
  break: [['kept', 'Giữ', 'giữ được hôm nay'], ['lapsed', 'Lỡ', 'lỡ hôm nay']],
};
const ZONE_INFO = {
  slot: ['Khe đang xây', 'Thói quen khó, cần vài tháng mới thành nếp. Mỗi khe một thói quen, có bản nhỏ nhất cho ngày tệ.'],
  rhythm: ['Việc nhẹ trong nhịp', 'Việc nhỏ gắn vào một buổi, chỉ cần nhớ là làm được. Không chiếm khe, tích một chạm trong Hôm nay.'],
  foundation: ['Nền đã có', 'Những thói quen đã thành nếp, chỉ cần theo dõi nhẹ.'],
  queue: ['Hàng chờ', 'Những việc để sau, chưa hiện ở Hôm nay. Đưa vào nhịp hoặc vào khe khi bạn sẵn sàng, theo thứ tự bạn sắp.'],
};

export function createHabitsView({ data, today, queue, icon, e, openDialog, dialog, toast }) {
  const habit = id => data().habits.find(h => h.id === id);
  const limit = () => Number(data().lifestyle.max_slots) || 3;
  const slotCount = () => habitsIn(data(), 'slot').length;
  const full = () => slotCount() >= limit();
  const fullNote = () => `Khe đang xây đã đủ ${limit()} thói quen. Muốn bắt đầu ngay, hãy chọn Đưa vào nhịp để làm như một việc nhẹ, hoặc đưa một thói quen đang xây sang Nền đã có trước.`;

  function button(action, label, id, attrs = '', cls = 'habit-action') {
    return `<button type="button" class="${cls}" data-habit-action="${action}" data-id="${e(id)}" ${attrs}>${label}</button>`;
  }

  function card(h, index, list) {
    const isSlot = h.zone === 'slot';
    const day = isSlot && h.slot_started_on ? daysBetween(h.slot_started_on, today()) + 1 : null;
    const scheduledToday = (h.days || []).includes(((new Date(today() + 'T12:00:00Z').getUTCDay() + 6) % 7) + 1);
    const meta = [daysLabel(h.days), PART_LABEL[h.part_of_day] || '', day > 0 ? `Ngày thứ ${day} trong khe` : '', (isSlot || h.zone === 'rhythm') && !scheduledToday ? 'Hôm nay nghỉ' : ''].filter(Boolean).join(' · ');
    const details = isSlot || h.zone === 'rhythm' ? [['Tín hiệu', h.cue], ['Bản nhỏ nhất', h.tiny_version]].filter(([, v]) => v) : [];
    const lock = full() ? `disabled aria-describedby="slot-full-note"` : '';
    const actions = {
      slot: [button('edit', 'Mở thẻ', h.id), button('move', 'Sang việc nhẹ', h.id, 'data-zone="rhythm"'), button('move', 'Sang Nền đã có', h.id, 'data-zone="foundation"'), button('move', 'Về hàng chờ', h.id, 'data-zone="queue"')],
      rhythm: [button('edit', 'Mở thẻ', h.id), button('move', 'Đưa vào khe', h.id, `data-zone="slot" ${lock}`), button('move', 'Sang Nền đã có', h.id, 'data-zone="foundation"'), button('move', 'Về hàng chờ', h.id, 'data-zone="queue"')],
      foundation: [button('edit', 'Mở thẻ', h.id), button('move', 'Đưa lại vào nhịp', h.id, 'data-zone="rhythm"'), button('move', 'Đưa lại vào khe', h.id, `data-zone="slot" ${lock}`), button('move', 'Về hàng chờ', h.id, 'data-zone="queue"')],
      queue: [
        button('order', icon('chevron', 'up'), h.id, `data-step="-1" aria-label="Đưa ${e(h.name)} lên trước" ${index === 0 ? 'disabled' : ''}`, 'icon-button habit-order'),
        button('order', icon('chevron', 'down'), h.id, `data-step="1" aria-label="Đưa ${e(h.name)} xuống sau" ${index === list.length - 1 ? 'disabled' : ''}`, 'icon-button habit-order'),
        button('move', 'Đưa vào nhịp', h.id, 'data-zone="rhythm"', 'habit-action habit-promote'),
        button('move', 'Đưa vào khe', h.id, `data-zone="slot" ${lock}`, 'habit-action habit-promote'),
        button('edit', 'Mở thẻ', h.id),
      ],
    }[h.zone] || [button('edit', 'Mở thẻ', h.id)];
    return `<li class="habit-card zone-${h.zone} kind-${h.kind}" data-habit-id="${e(h.id)}">
      <div class="habit-card-top">${h.zone === 'queue' ? `<span class="habit-rank" aria-hidden="true">${index + 1}</span>` : ''}<h3>${e(h.name)}</h3>${h.kind === 'break' ? '<span class="habit-kind">Bỏ</span>' : ''}</div>
      <p class="habit-meta">${e(meta)}</p>
      ${details.length ? `<dl class="habit-details">${details.map(([k, v]) => `<div><dt>${k}</dt><dd>${e(v)}</dd></div>`).join('')}</dl>` : ''}
      <div class="habit-actions">${actions.join('')}</div></li>`;
  }

  function zone(name) {
    const list = habitsIn(data(), name), [title, text] = ZONE_INFO[name];
    const empty = name === 'slot' ? Array.from({ length: Math.max(0, limit() - list.length) }, () =>
      `<li class="habit-card habit-empty"><strong>Khe trống</strong><p>Đưa một thói quen từ Hàng chờ vào đây.</p></li>`).join('')
      : list.length ? '' : `<li class="habit-none">${{ queue: 'Chưa có thói quen nào đang chờ.', rhythm: 'Chưa có việc nhẹ nào. Đưa một việc từ Hàng chờ vào nhịp, hoặc thêm mới.', foundation: 'Chưa có thói quen nào đã thành nếp.' }[name]}</li>`;
    const count = name === 'slot' ? `${list.length}/${limit()}` : String(list.length);
    return `<section class="panel habit-zone-panel zone-${name}" aria-labelledby="zone-${name}-title">
      <div class="section-top"><h2 id="zone-${name}-title">${title}</h2><span class="count-badge" aria-label="${name === 'slot' ? `${list.length} trên ${limit()} khe` : `${list.length} ${name === 'rhythm' ? 'việc' : 'thói quen'}`}">${count}</span></div>
      <p class="section-description">${text}</p>
      ${name === 'queue' && full() && list.length ? `<p class="habit-lock-note" id="slot-full-note">${icon('leaf')}<span>${fullNote()}</span></p>` : ''}
      <ol class="habit-list">${list.map(card).join('')}${empty}</ol></section>`;
  }


  // Khối "Nhịp sống hôm nay" trong màn Hôm nay, chia theo buổi (lát 1, hướng A1).
  // Hiện: đang xây và việc nhẹ có lịch hôm nay (tích được), nền đã có (chữ mờ, tích nếu muốn), việc không đến lịch (dòng nghỉ).
  // Ẩn: Hàng chờ. Tích một chạm, bấm lại để bỏ tích.
  function rhythmRow({ habit: h, type }, date) {
    const log = habitLog(data(), h.id, date), id = e(h.id), name = e(h.name);
    if (type === 'rest') return `<li class="rhythm-habit rest" data-habit-id="${id}"><button type="button" class="rhythm-name" data-habit-action="edit" data-id="${id}"><strong>${name}</strong><span>Nghỉ hôm nay · lịch ${e(daysLabel(h.days).toLowerCase())}</span></button></li>`;
    if (type === 'focus') {
      const rate = weekRate(data(), h, date);
      const choices = CHOICES[h.kind === 'break' ? 'break' : 'build'].map(([status, label, said]) =>
        `<button type="button" class="habit-check ${log?.status === status ? 'on status-' + status : ''}" data-habit-action="log" data-id="${id}" data-status="${status}" data-date="${date}" aria-pressed="${log?.status === status}" aria-label="${name}: ${said}">${label}</button>`).join('');
      return `<li class="rhythm-habit focus kind-${h.kind}" data-habit-id="${id}"><button type="button" class="rhythm-name" data-habit-action="edit" data-id="${id}"><strong>${name}</strong><span>${rate.planned ? `Tuần này ${rate.done}/${rate.planned}` : 'Tuần này: chưa tích'}${h.tiny_version ? ` · Nhỏ nhất: ${e(h.tiny_version)}` : ''}</span></button><div class="habit-checks" role="group" aria-label="Tích ${name}">${choices}</div></li>`;
    }
    const doneStatus = h.kind === 'break' ? 'kept' : 'full', on = log?.status === doneStatus;
    const rate = type === 'light' ? weekRate(data(), h, date) : null;
    const sub = type === 'light' ? (rate.planned ? `Tuần này ${rate.done}/${rate.planned}` : '') : '';
    return `<li class="rhythm-habit ${type}" data-habit-id="${id}"><button type="button" class="rhythm-tick ${on ? 'on' : ''}" data-habit-action="log" data-id="${id}" data-status="${doneStatus}" data-date="${date}" aria-pressed="${on}" aria-label="${name}: đã làm">${icon('check')}</button><button type="button" class="rhythm-name" data-habit-action="edit" data-id="${id}"><strong>${name}</strong>${sub ? `<span>${sub}</span>` : ''}</button>${type === 'base' ? '<span class="rhythm-tag">nền</span>' : ''}</li>`;
  }
  function todayBlock(date) {
    const day = rhythmDay(data(), date);
    const parts = day.parts.map(part => `<div class="rhythm-part part-${part.key}"><h3 class="rhythm-part-title">${part.label}</h3><ul class="rhythm-list">${part.rows.map(row => rhythmRow(row, date)).join('')}</ul></div>`).join('');
    const empty = !day.parts.length
      ? `<div class="rhythm-empty"><p>Chưa có việc nào trong nhịp. Bắt đầu từ bộ mẫu hoặc tự tạo một việc.</p></div>`
      : !day.due ? `<div class="rhythm-empty"><p>Hôm nay không có việc nào theo lịch. Nghỉ cũng là một phần của nhịp.</p></div>` : '';
    const dense = day.light > RHYTHM_SOFT_LIMIT ? `<p class="rhythm-note">Nhịp hôm nay đang dày, có ${day.light} việc nhẹ. Việc nào đã tự chạy, bạn có thể đưa sang Nền đã có ở trang Quản lý.</p>` : '';
    return `<section class="rhythm-today" aria-labelledby="rhythm-title-${date}"><div class="task-group-label rhythm-label"><span class="rhythm-heading"><span id="rhythm-title-${date}">Nhịp sống hôm nay</span><button type="button" class="rhythm-help" data-habit-action="help" aria-label="Vì sao hôm nay hiện những việc này">?</button></span>${day.due ? `<span class="rhythm-count">${day.done}/${day.due} đã làm</span>` : ''}</div>
      ${empty}${parts}${dense}
      <div class="rhythm-links"><button type="button" class="text-button" data-habit-action="add">${icon('plus')} Thêm vào nhịp sống</button><button type="button" class="text-button" data-nav="habits">Quản lý nhịp sống ${icon('chevron')}</button></div></section>`;
  }
  function openHelp() {
    openDialog('Vì sao hôm nay hiện những việc này', `<div class="rhythm-help-body"><ul>
      <li><strong>Đang xây</strong> (có nút Đủ, Nhỏ, Chưa; tối đa ${limit()}): thói quen khó, cần vài tháng mới thành nếp. Hiện khi hôm nay có lịch.</li>
      <li><strong>Việc nhẹ</strong> (ô tròn): việc nhỏ gắn vào một buổi, chỉ cần nhớ là làm được. Không chiếm khe. Hiện khi hôm nay có lịch.</li>
      <li><strong>Nền</strong> (chữ mờ): đã thành nếp, hiện để bạn thấy trọn nhịp. Không cần tích.</li>
      <li><strong>Nghỉ hôm nay</strong> (chữ xám): không đến lịch, vẫn hiện để bạn khỏi tưởng bị mất.</li>
      <li><strong>Hàng chờ</strong>: không hiện ở Hôm nay. Mở ở trang Quản lý nhịp sống.</li>
    </ul><p class="dialog-copy">Mỗi buổi là một chuỗi: việc sau nối ngay việc trước. Chỉ những việc đang xây và việc nhẹ được đếm vào con số "đã làm".</p></div>`);
  }

  const exists = name => data().habits.some(h => h.name.trim().toLowerCase() === name.trim().toLowerCase());
  function addTemplate(t) {
    if (exists(t.name)) return null;
    const zone = t.zone === 'slot' && full() ? 'queue' : t.zone;
    const { key, ...fields } = t;
    queue('habit', { id: crypto.randomUUID(), today: today(), patch: { ...fields, days: [...t.days], zone, ...(zone === 'slot' ? { slot_started_on: today() } : {}) } });
    return zone;
  }
  const byName = name => data().habits.find(h => h.name.trim().toLowerCase() === name.trim().toLowerCase());
  function openChooser() {
    const groups = PARTS.map(([part, label]) => {
      const rows = TEMPLATES.filter(t => t.part_of_day === part).map(t => {
        const have = byName(t.name), target = t.zone === 'slot' && full() ? 'queue' : t.zone;
        const where = have ? `${ZONE_WHERE[have.zone] || ''}${have.zone === 'queue' ? `, thứ ${habitsIn(data(), 'queue').findIndex(h => h.id === have.id) + 1}` : ''}` : [daysLabel(t.days), t.tiny_version ? 'Nhỏ nhất: ' + t.tiny_version : t.full_version].filter(Boolean).join(' · ');
        const right = !have
          ? `<button type="button" class="template-tag zone-${target}" data-habit-action="template" data-key="${t.key}" aria-label="Thêm ${e(t.name)} vào ${ZONE_TO[target]}">${ZONE_TAG[target]}</button>`
          : have.zone === 'queue'
            ? `<button type="button" class="template-tag zone-rhythm" data-habit-action="move" data-zone="rhythm" data-id="${e(have.id)}" aria-label="Đưa ${e(t.name)} vào nhịp">Đưa vào nhịp</button>`
            : `<span class="template-tag added">${have.zone === 'foundation' ? 'Đã có' : 'Đang ở Hôm nay'}</span>`;
        return `<li class="template-row${have ? ' have' : ''}"><div><strong>${e(t.name)}</strong><span>${e(where)}</span></div>${right}</li>`;
      }).join('');
      return `<li class="template-group"><h4>${label}</h4><ul class="template-list">${rows}</ul></li>`;
    }).join('');
    const remaining = TEMPLATES.filter(t => !exists(t.name)).length;
    openDialog('Thêm vào nhịp sống', `<div class="habit-chooser"><h3>Bắt đầu từ bộ mẫu</h3><p class="dialog-copy">Mẫu đã điền sẵn tín hiệu và bản nhỏ nhất, xếp theo buổi. Việc đã có thì hiện nơi nó đang ở; việc trong Hàng chờ đưa vào nhịp được ngay.</p>
      <ul class="template-groups">${groups}</ul>
      <div class="button-row">${remaining ? `<button type="button" class="primary-button" data-habit-action="template-all">Thêm cả bộ mẫu (${remaining})</button>` : ''}
      <button type="button" class="secondary-button" data-habit-action="create">${icon('plus')} Tự tạo việc mới</button></div></div>`);
  }

  // Tự tạo ba bước (lát 1): hỏi việc này nhẹ hay khó để đặt đúng chỗ, không còn ngõ cụt khi khe đầy.
  // Tín hiệu "sau khi… thì tôi…" luôn bắt buộc; bản nhỏ nhất bắt buộc với thói quen khó (ý định thực hiện, Gollwitzer và Sheeran 2006).
  function openWizard() {
    const slotFree = !full();
    const effort = [
      ['rhythm', 'Nhẹ, chỉ cần nhớ là làm được', 'Vào nhịp ngay hôm nay, tích một chạm. Không chiếm khe.', ''],
      ['slot', 'Khó, cần cố gắng vài tháng', `Dậy sớm, vận động, bỏ thói xấu. Vào khe đang xây (${slotCount()} trên ${limit()} khe), có bản nhỏ nhất.`, slotFree ? '' : 'disabled'],
      ['queue', 'Để sau', 'Vào Hàng chờ, đưa vào nhịp khi bạn sẵn sàng.', ''],
    ].map(([value, title, text, off], i) => `<label class="effort-choice${off ? ' off' : ''}"><input type="radio" name="zone" value="${value}" ${i === 0 ? 'checked' : ''} ${off}><span><strong>${title}</strong><small>${text}${off ? ' Khe đang đầy: chọn Nhẹ để bắt đầu ngay ở bản nhỏ, hoặc Để sau.' : ''}</small></span></label>`).join('');
    openDialog('Tự tạo việc mới', `<form id="habit-wizard" data-step="1" novalidate>
      <ol class="wizard-steps" aria-hidden="true"><li class="on"></li><li></li><li></li></ol>
      <fieldset data-wizard-step="1"><legend>Bước 1 trên 3: việc này là gì</legend>
        <label for="wizard-name">Tên việc</label><input id="wizard-name" name="name" maxlength="120" placeholder="Ví dụ: Đọc sách 20 phút">
        <fieldset class="habit-kind-choice"><legend>Kiểu</legend>
          <label><input type="radio" name="kind" value="build" checked> Xây (làm một việc)</label>
          <label><input type="radio" name="kind" value="break"> Bỏ (không làm một việc)</label></fieldset>
        <fieldset class="habit-days"><legend>Lịch trong tuần</legend><div>${WEEKDAYS.map(([value, label]) => `<label><input type="checkbox" name="days" value="${value}" checked><span>${label}</span></label>`).join('')}</div></fieldset></fieldset>
      <fieldset data-wizard-step="2" hidden><legend>Bước 2 trên 3: cần bao nhiêu sức, làm lúc nào</legend>
        <fieldset class="effort-choices"><legend>Với bạn lúc này, việc này thế nào?</legend>${effort}</fieldset>
        <fieldset class="part-choice"><legend>Làm vào buổi nào</legend><div>${PARTS.map(([value, label], i) => `<label><input type="radio" name="part_of_day" value="${value}" ${i === 0 ? 'checked' : ''}><span>${label}</span></label>`).join('')}</div></fieldset>
        <label for="wizard-cue">Tín hiệu: sau khi… thì tôi…</label><textarea id="wizard-cue" name="cue" rows="2" maxlength="1000" placeholder="Sau khi Hơi thở tỏa sáng thì tôi thiền tầm nhìn"></textarea>
        <label for="wizard-tiny">Phiên bản nhỏ nhất cho ngày tệ</label><textarea id="wizard-tiny" name="tiny_version" rows="2" maxlength="1000" placeholder="Nhỏ đến mức ngày tệ nhất vẫn làm được. Bắt buộc với việc khó."></textarea></fieldset>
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
    const zone = v.get('zone') === 'slot' ? (full() ? 'queue' : 'slot') : v.get('zone') === 'queue' ? 'queue' : 'rhythm';
    const part = PARTS.some(([key]) => key === v.get('part_of_day')) ? v.get('part_of_day') : 'day';
    const order = data().habits.filter(h => h.part_of_day === part).reduce((max, h) => Math.max(max, (h.day_order || 0) + 1), PARTS.findIndex(([key]) => key === part) * 10);
    return { name: text('name'), kind: v.get('kind') === 'break' ? 'break' : 'build', zone, part_of_day: part, day_order: order,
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
    if (step === 2) form.querySelector('[data-wizard-step="2"] input[name="zone"]:checked')?.focus();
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
      if (v.zone === 'slot' && !v.tiny_version) return (status.textContent = 'Hãy viết phiên bản nhỏ nhất, để ngày tệ vẫn giữ được nhịp.');
      return showStep(form, 3);
    }
    queue('habit', { id: crypto.randomUUID(), today: today(), patch: { ...v, ...(v.zone === 'slot' ? { slot_started_on: today() } : {}) } });
    dialog.close();
    toast(v.zone === 'slot' ? `“${v.name}” đã vào khe đang xây. Tích ngay trong Hôm nay.` : v.zone === 'rhythm' ? `“${v.name}” đã vào nhịp buổi ${PART_LABEL[v.part_of_day]}. Tích ngay trong Hôm nay.` : `“${v.name}” đã vào Hàng chờ.`);
  }

  function render() {
    return `<button type="button" class="text-button habits-back" data-nav="today">${icon('chevron', 'left')} Hôm nay</button>
      <div class="page-heading simple habits-heading"><div><h1>Quản lý nhịp sống</h1><p>Bốn vùng: đang xây, việc nhẹ, đã thành nền, đang chờ.</p></div>
      <button type="button" class="primary-button habit-add" data-habit-action="add">${icon('plus')} Thêm vào nhịp sống</button></div>
      <div class="habits-layout">${zone('slot')}${zone('rhythm')}${zone('foundation')}${zone('queue')}</div>
      <p class="habits-note">Thói quen khó cần vài tháng: 66 ngày là mốc kiểm tra, có người xong sớm, có người cần đến 5 tháng. Việc nhẹ thường thành nếp sau vài tuần. Lỡ một ngày không làm hỏng quá trình.</p>`;
  }

  function openEditor(h) {
    const kind = h?.kind || 'build';
    const days = h?.days || [1, 2, 3, 4, 5, 6, 7];
    const fields = FIELDS.map(([name, label, hint, max]) => `<label for="habit-${name}">${label}</label><textarea id="habit-${name}" name="${name}" rows="2" maxlength="${max}" placeholder="${e(kind === 'break' && BREAK_HINTS[name] || hint)}" data-hint-build="${e(hint)}" data-hint-break="${e(BREAK_HINTS[name] || hint)}">${e(h?.[name])}</textarea>`).join('');
    openDialog(h ? 'Thẻ thói quen' : 'Thêm thói quen', `<form id="habit-form" data-id="${e(h?.id)}">
      <label for="habit-name">Tên thói quen</label><input id="habit-name" name="name" required maxlength="120" value="${e(h?.name)}" placeholder="Ví dụ: Vận động 30 phút">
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
    const next = {
      name: String(values.get('name') || '').trim(), kind: values.get('kind') === 'break' ? 'break' : 'build',
      days: values.getAll('days').map(Number).filter(day => day >= 1 && day <= 7).sort((a, b) => a - b),
      part_of_day: PARTS.some(([key]) => key === values.get('part_of_day')) ? values.get('part_of_day') : (current?.part_of_day || 'day'),
    };
    for (const [name] of FIELDS) next[name] = String(values.get(name) || '').trim();
    const status = form.querySelector('.habit-form-status');
    if (!next.name) return (status.textContent = 'Hãy đặt tên cho thói quen.');
    if (!next.days.length) return (status.textContent = 'Hãy chọn ít nhất một ngày trong tuần.');
    if (!current) {
      queue('habit', { id: crypto.randomUUID(), patch: { ...next, zone: 'queue' } });
      dialog.close(); return toast('Đã thêm vào Hàng chờ.');
    }
    const patch = {}, expected = {};
    for (const [key, value] of Object.entries(next)) {
      if (JSON.stringify(current[key] ?? '') === JSON.stringify(value)) continue;
      patch[key] = value; expected[key] = current[key] ?? (key === 'days' ? [] : '');
    }
    dialog.close();
    if (Object.keys(patch).length) { queue('habit', { id: current.id, patch, expected }); toast('Đã lưu thẻ thói quen.'); }
  }

  function handle(el) {
    const action = el.dataset.habitAction, h = el.dataset.id ? habit(el.dataset.id) : null;
    if (action === 'add') return openChooser();
    if (action === 'help') return openHelp();
    if (action === 'create') return openWizard();
    if (action === 'wizard-back') { const form = el.closest('#habit-wizard'); return showStep(form, Math.max(1, Number(form.dataset.step) - 1)); }
    if (action === 'template') {
      const t = TEMPLATES.find(item => item.key === el.dataset.key); if (!t) return;
      const zone = addTemplate(t); openChooser();
      return toast(zone ? `Đã thêm “${t.name}” vào ${ZONE_TO[zone]}.` : 'Việc này đã có.');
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
    if (action === 'move') {
      const target = el.dataset.zone;
      if (target === 'slot' && full()) return toast(fullNote());
      queue('habit', { id: h.id, today: today(), patch: { zone: target }, expected: { zone: h.zone } });
      if (dialog.open && dialog.querySelector('.habit-chooser')) openChooser();
      return toast(target === 'slot' ? `“${h.name}” đã vào khe.` : target === 'rhythm' ? `“${h.name}” đã vào nhịp buổi ${PART_LABEL[h.part_of_day] || 'Trong ngày'}.` : target === 'foundation' ? `“${h.name}” đã sang Nền đã có.` : `“${h.name}” đã về Hàng chờ.`);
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

  return { render, todayBlock, handle, submit, submitWizard, onKindChange, full, limit, slotCount };
}
