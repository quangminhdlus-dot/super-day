import { createVoiceRecorder } from './reflection-voice.js';

export const calendarTime = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
export function validCalendarDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const value = new Date(`${date}T12:00:00Z`);
  return Number.isFinite(+value) && value.toISOString().slice(0, 10) === date;
}

function checkedResult(response, timezone) {
  const event = response?.event;
  if (response?.purpose !== 'calendar_event' || !['ready','review'].includes(response.status) ||
    !['','missing','ambiguous','multiple','past_year'].includes(response.issue) || event?.timezone !== timezone ||
    [['title',120],['location',300],['note',5000]].some(([key,limit]) => typeof event[key] !== 'string' || event[key].length > limit) ||
    (event.date !== '' && !validCalendarDate(event.date)) || (event.time !== '' && !calendarTime.test(event.time)) ||
    (response.status === 'ready' && (response.issue || !event.title.trim() || !event.date || !event.time)))
    throw Error('Dữ liệu lịch trả về không hợp lệ. Bản ghi vẫn được giữ.');
  return response;
}

function reviewEvent(panel, signal, original, result) {
  const { event, issue } = result;
  const prompt = {
    missing: 'Bổ sung phần còn thiếu để lưu lịch.',
    ambiguous: 'Thời gian chưa rõ. Chọn ngày và giờ để xác nhận lịch.',
    past_year: 'Ngày trong năm hiện tại đã qua. Chọn ngày đúng hoặc xác nhận ngày đã nói.',
    multiple: 'Bản ghi có nhiều sự kiện. Chọn thông tin cho một sự kiện trước khi lưu. Có thể tạo các sự kiện còn lại bằng bản ghi riêng.',
  };
  const make = (tag, text) => { const el = document.createElement(tag); el.textContent = text || ''; return el; };
  const title = make('h2', 'Xác nhận lịch trình');
  const context = make('details');
  context.append(make('summary', 'Bản chép đầy đủ'), make('p', original));
  const form = make('form');
  form.className = 'calendar-review';
  const editable = issue === 'multiple' ? ['title', 'date', 'time', 'location', 'note'] :
    ['title', 'date', 'time'].filter(key => !event[key] || ((issue === 'ambiguous' || issue === 'past_year') && key !== 'title'));
  for (const [key, label, type, max] of [['title','Tiêu đề','text',120], ['date','Ngày','date'], ['time','Giờ','time'], ['location','Địa điểm','text',300], ['note','Ghi chú','text',5000]]) {
    if (!editable.includes(key)) {
      if (event[key]) form.append(make('p', `${label} · ${event[key]}`));
      continue;
    }
    const wrapper = make('label', label);
    const field = make(key === 'note' ? 'textarea' : 'input');
    if (key !== 'note') field.type = type;
    if (max) field.maxLength = max;
    field.name = key;
    field.value = event[key];
    field.required = ['title','date','time'].includes(key);
    wrapper.append(field);
    form.append(wrapper);
  }
  const save = make('button', issue === 'multiple' ? 'Chỉ lưu sự kiện này' : 'Xác nhận và lưu');
  save.className = 'primary-button';
  form.append(save);
  panel.append(title, make('p', prompt[issue] || prompt.missing), context, form);
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const abort = () => reject(signal.reason);
    signal.addEventListener('abort', abort, { once: true });
    form.addEventListener('submit', submit => {
      submit.preventDefault();
      const values = new FormData(form);
      const resolved = { ...event };
      for (const key of editable) resolved[key] = String(values.get(key) || '').trim();
      if (!resolved.title || !validCalendarDate(resolved.date) || !calendarTime.test(resolved.time)) return;
      signal.removeEventListener('abort', abort);
      resolve(resolved);
    }, { signal });
  });
}

export function createCalendarRecorder({ save, ...options }) {
  return createVoiceRecorder({
    ...options, id: 'calendar-voice-dialog', label: 'Ghi âm lịch trình', automaticRetry: false, sendAtLimit: false,
    async processTranscript({ capture, original, progress, request, checkpoint, commit, review }) {
      if (!progress.analysis) await checkpoint({ analysis: checkedResult(
        await request('calendar_event', { original, timezone: capture.timezone }), capture.timezone) });
      if (!progress.event) {
        const result = progress.analysis;
        const event = result.status === 'ready' ? result.event : await review((panel, signal) => reviewEvent(panel, signal, original, result));
        if (!event) return;
        await checkpoint({ event });
      }
      await commit(() => save(capture, progress.event));
    },
  });
}
