// Màn Nếp sống (SPEC P1.1, P1.2): ba vùng Khe đang xây, Nền đã có, Hàng chờ và thẻ thói quen năm ô.
// Mọi thay đổi đi qua queue() của ứng dụng, nên được giữ khi mất mạng và gửi lại một lần qua RPC mutate.
import { WEEKDAYS, daysLabel, habitsIn, daysBetween } from './domain.js';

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
const ZONE_INFO = {
  slot: ['Khe đang xây', 'Những thói quen bạn đang tập trung xây. Mỗi khe một thói quen.'],
  foundation: ['Nền đã có', 'Những thói quen đã thành nếp, chỉ cần theo dõi nhẹ.'],
  queue: ['Hàng chờ', 'Những thói quen sẽ vào khe khi có chỗ trống, theo thứ tự bạn sắp.'],
};

export function createHabitsView({ data, today, queue, icon, e, openDialog, dialog, toast }) {
  const habit = id => data().habits.find(h => h.id === id);
  const limit = () => Number(data().lifestyle.max_slots) || 3;
  const slotCount = () => habitsIn(data(), 'slot').length;
  const full = () => slotCount() >= limit();
  const fullNote = () => `Khe đang xây đã đủ ${limit()} thói quen. Hãy đưa một thói quen sang Nền đã có hoặc về Hàng chờ trước khi đưa thói quen mới vào khe.`;

  function button(action, label, id, attrs = '', cls = 'habit-action') {
    return `<button type="button" class="${cls}" data-habit-action="${action}" data-id="${e(id)}" ${attrs}>${label}</button>`;
  }

  function card(h, index, list) {
    const isSlot = h.zone === 'slot';
    const day = isSlot && h.slot_started_on ? daysBetween(h.slot_started_on, today()) + 1 : null;
    const scheduledToday = (h.days || []).includes(((new Date(today() + 'T12:00:00Z').getUTCDay() + 6) % 7) + 1);
    const meta = [daysLabel(h.days), day > 0 ? `Ngày thứ ${day} trong khe` : '', isSlot && !scheduledToday ? 'Hôm nay nghỉ' : ''].filter(Boolean).join(' · ');
    const details = isSlot ? [['Tín hiệu', h.cue], ['Bản nhỏ nhất', h.tiny_version]].filter(([, v]) => v) : [];
    const lock = full() ? `disabled aria-describedby="slot-full-note"` : '';
    const actions = {
      slot: [button('edit', 'Mở thẻ', h.id), button('move', 'Về hàng chờ', h.id, 'data-zone="queue"'), button('move', 'Sang Nền đã có', h.id, 'data-zone="foundation"')],
      foundation: [button('edit', 'Mở thẻ', h.id), button('move', 'Đưa lại vào khe', h.id, `data-zone="slot" ${lock}`), button('move', 'Về hàng chờ', h.id, 'data-zone="queue"')],
      queue: [
        button('order', icon('chevron', 'up'), h.id, `data-step="-1" aria-label="Đưa ${e(h.name)} lên trước" ${index === 0 ? 'disabled' : ''}`, 'icon-button habit-order'),
        button('order', icon('chevron', 'down'), h.id, `data-step="1" aria-label="Đưa ${e(h.name)} xuống sau" ${index === list.length - 1 ? 'disabled' : ''}`, 'icon-button habit-order'),
        button('move', 'Đưa vào khe', h.id, `data-zone="slot" ${lock}`, 'habit-action habit-promote'),
        button('edit', 'Mở thẻ', h.id),
      ],
    }[h.zone];
    return `<li class="habit-card zone-${h.zone} kind-${h.kind}" data-habit-id="${e(h.id)}">
      <div class="habit-card-top">${h.zone === 'queue' ? `<span class="habit-rank" aria-hidden="true">${index + 1}</span>` : ''}<h3>${e(h.name)}</h3><span class="habit-kind">${h.kind === 'break' ? 'Bỏ' : 'Xây'}</span></div>
      <p class="habit-meta">${e(meta)}</p>
      ${details.length ? `<dl class="habit-details">${details.map(([k, v]) => `<div><dt>${k}</dt><dd>${e(v)}</dd></div>`).join('')}</dl>` : ''}
      <div class="habit-actions">${actions.join('')}</div></li>`;
  }

  function zone(name) {
    const list = habitsIn(data(), name), [title, text] = ZONE_INFO[name];
    const empty = name === 'slot' ? Array.from({ length: Math.max(0, limit() - list.length) }, () =>
      `<li class="habit-card habit-empty"><strong>Khe trống</strong><p>Đưa một thói quen từ Hàng chờ vào đây.</p></li>`).join('')
      : list.length ? '' : `<li class="habit-none">${name === 'queue' ? 'Chưa có thói quen nào đang chờ.' : 'Chưa có thói quen nào đã thành nếp.'}</li>`;
    const count = name === 'slot' ? `${list.length}/${limit()}` : String(list.length);
    return `<section class="panel habit-zone-panel zone-${name}" aria-labelledby="zone-${name}-title">
      <div class="section-top"><h2 id="zone-${name}-title">${title}</h2><span class="count-badge" aria-label="${name === 'slot' ? `${list.length} trên ${limit()} khe` : `${list.length} thói quen`}">${count}</span></div>
      <p class="section-description">${text}</p>
      ${name === 'queue' && full() && list.length ? `<p class="habit-lock-note" id="slot-full-note">${icon('leaf')}<span>${fullNote()}</span></p>` : ''}
      <ol class="habit-list">${list.map(card).join('')}${empty}</ol></section>`;
  }

  function render() {
    return `<div class="page-heading simple habits-heading"><div><h1>Nếp sống</h1><p>Phòng tập thói quen của bạn.</p></div>
      <button type="button" class="primary-button habit-add" data-habit-action="add">${icon('plus')} Thêm thói quen</button></div>
      <div class="habits-layout">${zone('slot')}${zone('foundation')}${zone('queue')}</div>
      <p class="habits-note">66 ngày là mốc kiểm tra, có người xong sớm, có người cần đến 5 tháng. Lỡ một ngày không làm hỏng quá trình.</p>`;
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
    if (action === 'add') return openEditor(null);
    if (!h) return;
    if (action === 'edit') return openEditor(h);
    if (action === 'delete') {
      if (!window.confirm(`Xóa thói quen “${h.name}”?`)) return;
      dialog.close(); queue('habit-delete', { id: h.id }); return toast('Đã xóa thói quen.');
    }
    if (action === 'move') {
      const target = el.dataset.zone;
      if (target === 'slot' && full()) return toast(fullNote());
      queue('habit', { id: h.id, today: today(), patch: { zone: target }, expected: { zone: h.zone } });
      return toast(target === 'slot' ? `“${h.name}” đã vào khe.` : target === 'foundation' ? `“${h.name}” đã sang Nền đã có.` : `“${h.name}” đã về Hàng chờ.`);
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

  return { render, handle, submit, onKindChange, full, limit, slotCount };
}
