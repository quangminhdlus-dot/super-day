// Chữ đang gõ trong các hộp nhập (27/12/2026): giữ ngay trên thiết bị theo từng phím, để iPhone đóng ứng dụng giữa chừng cũng không mất.
// Form nào cần giữ thì mang data-draft="<tên riêng>". Mở lại đúng hộp đó thì chữ hiện lại; lưu xong thì bản nháp được xóa.
const LIMIT = 30;

function fields(form) {
  return [...form.elements].filter(el => el.name && el.matches('textarea, select, input:not([type="hidden"], [type="password"])'));
}
const choice = el => el.type === 'checkbox' || el.type === 'radio';
export function readForm(form) {
  const values = {};
  for (const el of fields(form)) {
    if (!choice(el)) values[el.name] = el.value;
    else { values[el.name] ??= []; if (el.checked) values[el.name].push(el.value); }
  }
  return values;
}
function fillForm(form, values) {
  for (const el of fields(form)) {
    const value = values[el.name];
    if (value === undefined) continue;
    if (!choice(el)) { el.value = value; continue; }
    const checked = value.includes(el.value);
    if (el.checked === checked) continue;
    el.checked = checked;
    if (checked) el.dispatchEvent(new Event('change', { bubbles: true })); // Some choices also change the rest of the form.
  }
}

export function createFormDrafts({ dialog, owner, full }) {
  const key = account => 'super-day:form-draft:v1:' + account;
  let current = null, filling = false; // current: { form, name, owner, base }
  const read = account => { try { return JSON.parse(localStorage.getItem(key(account))) || {}; } catch { return {}; } };
  function write(account, name, values) {
    const { [name]: _, ...rest } = read(account);
    const kept = Object.entries(rest).slice(values ? 1 - LIMIT : -LIMIT);
    const next = Object.fromEntries(values ? [...kept, [name, values]] : kept);
    try {
      if (Object.keys(next).length) localStorage.setItem(key(account), JSON.stringify(next)); else localStorage.removeItem(key(account));
    } catch { full(); }
  }

  // Call right after the dialog's content is replaced.
  function opened() {
    const form = dialog.querySelector('form[data-draft]');
    current = form && { form, name: form.dataset.draft, owner: owner(), base: JSON.stringify(readForm(form)) };
    const saved = current && read(current.owner)[current.name];
    if (!saved) return;
    filling = true;
    try { fillForm(form, saved); } finally { filling = false; }
  }
  function changed(event) {
    if (filling || !current || event.target.form !== current.form || current.owner !== owner()) return;
    const values = readForm(current.form);
    write(current.owner, current.name, JSON.stringify(values) === current.base ? null : values);
  }
  // A submit or a button inside the form that closed the dialog has dealt with the text. Closing with ✕ or a tap outside keeps it.
  function settle(target, submitted) {
    const at = current;
    if (!at || !at.form.contains(target)) return;
    setTimeout(() => { if (!dialog.open || (submitted && !at.form.isConnected)) write(at.owner, at.name, null); }, 0);
  }
  dialog.addEventListener('input', changed);
  dialog.addEventListener('change', changed);
  dialog.addEventListener('submit', event => settle(event.target, true), { capture: true });
  dialog.addEventListener('click', event => { const button = event.target.closest?.('button[type="button"]'); if (button) settle(button, false); }, { capture: true });
  return { opened };
}
