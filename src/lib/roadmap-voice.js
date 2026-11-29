import { createVoiceRecorder } from './reflection-voice.js';

function reviewRoadmap(panel, signal, original, result) {
  const document = panel.ownerDocument;
  const make = (tag, text, className) => {
    const node = document.createElement(tag);
    node.textContent = text || '';
    if (className) node.className = className;
    return node;
  };
  const button = (text, style) => {
    const el = make('button', text, style);
    el.type = 'button';
    return el;
  };
  const title = make('h2', 'Xem lại lộ trình');
  const source = make('details');
  source.open = true;
  source.append(make('summary', 'Bản chép đầy đủ'), make('p', original));
  const form = make('form', '', 'roadmap-review-form');
  const entries = make('div', '', 'roadmap-review-fields');
  const add = button('Thêm giai đoạn', 'text-button');
  const save = make('button', 'Thêm vào cuối lộ trình', 'primary-button');
  save.type = 'submit';
  const cancel = button('Bỏ bản ghi', 'text-button');
  cancel.dataset.rv = 'abandon';
  const actions = make('div', '', 'button-row');
  actions.append(save, cancel);

  const replace = document.createElement('input');
  replace.type = 'checkbox';
  if (result.intent === 'replace') {
    const label = make('label', '', 'roadmap-replace');
    label.append(replace, document.createTextNode(' Xác nhận thay thế toàn bộ lộ trình hiện tại'));
    replace.addEventListener('change', () => { save.textContent = replace.checked ? 'Thay thế lộ trình' : 'Thêm vào cuối lộ trình'; });
    form.append(entries, add, label, actions);
  } else form.append(entries, add, actions);

  function addPhase(phase = { title: '', note: '' }) {
    if (entries.children.length >= 30) return;
    const row = make('fieldset');
    row.append(make('legend', 'Giai đoạn'));
    const fields = [['Tiêu đề', 'input', phase.title, 'title'], ['Nội dung', 'textarea', phase.note, 'note']];
    for (const [labelText, tag, value, key] of fields) {
      const label = make('label', labelText);
      const field = document.createElement(tag);
      field.name = key;
      field.value = value;
      if (key === 'title') { field.required = true; field.maxLength = 120; }
      else field.rows = 3;
      label.append(field);
      row.append(label);
    }
    const remove = button('Bỏ giai đoạn này', 'text-button');
    remove.addEventListener('click', () => { row.remove(); if (!entries.children.length) addPhase(); });
    row.append(remove);
    entries.append(row);
  }

  if (result.phases.length) result.phases.forEach(addPhase);
  else addPhase({ title: '', note: original });
  add.addEventListener('click', () => addPhase());
  panel.replaceChildren(title, source, form);
  title.tabIndex = -1;
  title.focus({ preventScroll: true });

  return new Promise(resolve => {
    const abort = () => resolve(null);
    signal.addEventListener('abort', abort, { once: true });
    form.addEventListener('submit', event => {
      event.preventDefault();
      const phases = [...entries.children].map(row => ({
        title: row.querySelector('[name=title]').value.trim(),
        note: row.querySelector('[name=note]').value.trim(),
      }));
      const invalid = phases.findIndex(phase => !phase.title);
      if (invalid >= 0) { entries.children[invalid].querySelector('[name=title]').focus(); return; }
      signal.removeEventListener('abort', abort);
      resolve({ phases, replace: replace.checked });
    });
  });
}

export function createRoadmapRecorder({ save, ...options }) {
  return createVoiceRecorder({
    ...options, id: 'roadmap-voice-dialog', label: 'Ghi âm lộ trình', sendAtLimit: false,
    async processTranscript({ capture, original, progress, request, active, review }) {
      const result = progress.result ??= await request('roadmap', original);
      if (!active()) return;
      progress.accepted ??= result.status === 'ready' && result.intent !== 'replace' ? { phases: result.phases, replace: false } :
        await review((panel, signal) => reviewRoadmap(panel, signal, original, result));
      if (active() && progress.accepted) save(capture, progress.accepted);
    },
  });
}
