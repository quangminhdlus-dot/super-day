import { MAX_BYTES, MAX_MS, postVoice, supportedType } from './reflection-voice.js';

const joinSpeech = (...parts) => parts.filter(Boolean).join(' ');

export function suggestIdeaTitle(text) {
  const clean = text.normalize('NFC').trim().replace(/\s+/g, ' ');
  const topic = clean.replace(/^(?:(?:ừm+|ờ+|à|ý tưởng (?:của (?:tôi|mình|em) )?là|(?:tôi|mình|em) (?:đang nghĩ đến(?: việc)?|đang nghĩ là|muốn|dự định|nghĩ rằng|có ý tưởng(?: là)?))(?:\s*[:,–-]\s*|\s+))+/iu, '') || clean;
  const sentence = topic.split(/[!?;]+|\.(?=\s|$)/u).find(part => /[\p{L}\p{N}]/u.test(part))?.trim() || '';
  const outcome = sentence.match(/\bgiúp\s+(.+?)\s+có thể\s+(.+)/iu);
  const keyClause = value => value.split(/,\s+|\s+(?=để\s|nhằm\s|bằng cách\s)/iu)[0];
  const clause = keyClause(sentence);
  const audience = outcome?.[1].replace(/^(?:những|các)\s+/iu, '').replace(/\bngười đang\s+/iu, 'người ');
  const phrase = outcome ? `${keyClause(outcome[2])} cho ${audience}` : clause.split(' ').length >= 4 ? clause : sentence;
  const title = phrase.split(' ').slice(0, 14).join(' ').slice(0, 120).replace(/\s+(?:và|cho|của|với|để|nhằm|từ|trong|có|được)$/iu, '').replace(/[^\p{L}\p{N})»”]+$/u, '');
  return title ? title[0].toLocaleUpperCase('vi') + title.slice(1) : '';
}

function recognitionError(code) {
  switch (code) {
    case 'not-allowed': return 'Chưa có quyền dùng micro. Hãy kiểm tra quyền micro.';
    case 'audio-capture': return 'Trình duyệt chưa truy cập được micro.';
    case 'no-speech': return 'Chưa nhận được lời nói.';
    case 'network': return 'Kết nối nhận diện bị gián đoạn.';
    default: return 'Trình duyệt chưa nhận diện được giọng nói.';
  }
}

export function bindIdeaVoice(form, fallback, remember) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const { title, note } = form.elements;
  const status = form.querySelector('[data-idea-voice-status]');
  const buttons = Object.fromEntries([...form.querySelectorAll('[data-idea-mic]')].map(button => [button.dataset.ideaMic, button]));
  const save = form.querySelector('[type=submit]');
  const canRecord = Boolean(fallback && isSecureContext && navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
  let session;
  let pendingAudio;
  let generatedTitle = '';
  const draft = () => remember({ title: title.value, note: note.value });
  const current = s => session === s && form.isConnected && form.closest('dialog')?.open;
  const fallbackHint = ' Có thể nhập trực tiếp hoặc dùng đọc chính tả trên bàn phím nếu có.';

  function display(phase, message, allowFallback = false) {
    const busy = Boolean(session);
    form.dataset.voicePhase = phase;
    status.textContent = message;
    title.readOnly = note.readOnly = save.disabled = busy;
    buttons.start.hidden = busy || !Recognition || !isSecureContext;
    buttons.start.lastChild.textContent = note.value.trim() ? ' Nói tiếp' : ' Bắt đầu nói';
    buttons.fallback.hidden = busy || !allowFallback || !canRecord;
    buttons.fallback.textContent = pendingAudio ? 'Thử chuyển lại' : 'Ghi âm qua dịch vụ';
    buttons.stop.hidden = phase !== 'listening';
    buttons.stop.textContent = session?.recorder ? 'Dừng và chuyển văn bản' : 'Dừng';
    buttons.cancel.hidden = !busy;
  }

  function release(s) {
    clearTimeout(s.timer);
    s.controller?.abort();
    try { s.recognition?.abort(); } catch { /* Already stopped. */ }
    if (s.recorder?.state === 'recording') {
      try { s.recorder.stop(); } catch { /* Already stopped. */ }
    }
    s.stream?.getTracks().forEach(track => track.stop());
  }

  function finish(s, { confirmed = '', interim = '', error = '', canceled = false } = {}) {
    if (!current(s)) return;
    const next = joinSpeech(confirmed, interim);
    note.value = s.base + (s.base && next ? '\n' : '') + next;
    if (confirmed && (!title.value.trim() || title.value === generatedTitle)) {
      generatedTitle = suggestIdeaTitle(note.value);
      title.value = generatedTitle;
    }
    session = undefined;
    release(s);
    draft();
    if (canceled) return display('ready', next ? 'Đã hủy ghi. Phần văn bản đã nhận vẫn ở đây.' : 'Đã hủy ghi. Sẵn sàng.', s.kind === 'service');
    if (error) return display('error', error + (next ? ' Phần văn bản đã nhận vẫn ở đây.' : '') + fallbackHint, true);
    display('complete', interim ? 'Hoàn thành. Hãy kiểm tra phần văn bản cuối trước khi lưu.' : 'Hoàn thành. Bạn có thể chỉnh sửa trước khi lưu.');
  }

  function start() {
    if (session) return;
    if (!Recognition || !isSecureContext) {
      return display('error', 'Trình duyệt chưa hỗ trợ nhận diện giọng nói tại đây.' + fallbackHint, true);
    }
    let recognition;
    try { recognition = new Recognition(); }
    catch { return display('error', recognitionError() + fallbackHint, true); }
    const s = { kind: 'browser', base: note.value, recognition, confirmed: '', interim: '' };
    session = s;
    recognition.lang = 'vi-VN';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onstart = () => {
      if (!current(s) || s.stopping) return;
      clearTimeout(s.timer);
      display('listening', 'Đang nghe…');
      buttons.stop.focus();
    };
    recognition.onresult = event => {
      if (!current(s)) return;
      const confirmed = [], interim = [];
      for (const result of Array.from(event.results)) {
        const words = result[0]?.transcript?.trim();
        if (words) (result.isFinal ? confirmed : interim).push(words);
      }
      s.confirmed = confirmed.join(' ');
      s.interim = interim.join(' ');
      const spoken = joinSpeech(s.confirmed, s.interim);
      note.value = s.base + (s.base && spoken ? '\n' : '') + spoken;
      draft();
    };
    recognition.onerror = event => {
      const error = s.confirmed && event.error === 'no-speech' ? '' : recognitionError(event.error);
      finish(s, { ...s, error });
    };
    recognition.onend = () => finish(s, { ...s, error: s.confirmed ? '' : 'Chưa nhận được bản chép hoàn chỉnh.' });
    display('ready', 'Sẵn sàng. Đang mở micro…');
    buttons.cancel.focus();
    s.timer = setTimeout(() => finish(s, { ...s, error: 'Micro chưa phản hồi.' }), 25_000);
    try { recognition.start(); }
    catch (error) { finish(s, { error: recognitionError(error.name === 'NotAllowedError' ? 'not-allowed' : '') }); }
  }

  async function transcribe(s, audio) {
    if (!current(s)) return;
    s.controller = new AbortController();
    pendingAudio = audio;
    display('processing', 'Đang chuyển lời nói thành văn bản…');
    buttons.cancel.focus();
    try {
      const token = await fallback.authorize();
      if (!current(s)) return;
      const confirmed = await postVoice(fallback.baseUrl, token, 'transcribe', audio, s.controller.signal);
      if (!current(s)) return;
      pendingAudio = undefined;
      finish(s, { confirmed });
    } catch (error) {
      finish(s, { error: (error.message || 'Chưa chuyển được ghi âm.') + ' Bản ghi vẫn ở đây để thử lại.' });
    }
  }

  async function startFallback() {
    if (session || !canRecord) return;
    if (!navigator.onLine) return display('error', 'Cần kết nối Internet để chuyển ghi âm thành văn bản.' + fallbackHint, true);
    const s = { kind: 'service', base: note.value, bytes: 0, chunks: [] };
    session = s;
    if (pendingAudio) return transcribe(s, pendingAudio);
    display('ready', 'Sẵn sàng. Đang mở micro…');
    buttons.cancel.focus();
    s.timer = setTimeout(() => finish(s, { error: 'Micro chưa phản hồi.' }), 25_000);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!current(s)) { stream.getTracks().forEach(track => track.stop()); return; }
      s.stream = stream;
      clearTimeout(s.timer);
      const mimeType = supportedType();
      const recorder = s.recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorder.ondataavailable = ({ data }) => {
        if (!current(s) || !data?.size) return;
        s.bytes += data.size;
        if (s.bytes > MAX_BYTES) return finish(s, { error: 'Bản ghi quá 8 MB. Hãy chia thành các đoạn ngắn hơn.' });
        s.chunks.push(data);
      };
      recorder.onerror = () => finish(s, { error: 'Ghi âm bị gián đoạn. Hãy thử lại.' });
      recorder.onstop = () => {
        if (!current(s)) return;
        clearTimeout(s.timer);
        stream.getTracks().forEach(track => track.stop());
        if (!s.bytes) return finish(s, { error: 'Bản ghi trống.' });
        const audio = new Blob(s.chunks, { type: recorder.mimeType || s.chunks[0].type });
        void transcribe(s, audio);
      };
      recorder.start(1_000);
      s.timer = setTimeout(stop, MAX_MS);
      display('listening', 'Đang nghe… Bản ghi sẽ được gửi đến dịch vụ khi bạn dừng.');
      buttons.stop.focus();
    } catch (error) {
      finish(s, { error: recognitionError(error.name === 'NotAllowedError' ? 'not-allowed' : 'audio-capture') });
    }
  }

  function stop() {
    const s = session;
    if (!s || s.stopping) return;
    s.stopping = true;
    clearTimeout(s.timer);
    display('processing', 'Đang xử lý…');
    buttons.cancel.focus();
    const timeout = () => finish(s, { ...s, error: 'Nhận diện bị gián đoạn khi dừng.' });
    s.timer = setTimeout(timeout, 5_000);
    try { (s.recognition || s.recorder).stop(); }
    catch { timeout(); }
  }

  buttons.start.addEventListener('click', start);
  buttons.fallback.addEventListener('click', startFallback);
  buttons.stop.addEventListener('click', stop);
  buttons.cancel.addEventListener('click', () => {
    if (session) finish(session, { ...session, canceled: true });
  });
  title.addEventListener('input', draft);
  note.addEventListener('input', draft);

  return {
    start,
    active: () => Boolean(session),
    dispose() {
      const s = session;
      session = pendingAudio = undefined;
      if (s) release(s);
    },
  };
}
