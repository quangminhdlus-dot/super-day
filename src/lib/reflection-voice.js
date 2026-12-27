import { lockVoice, voiceDrafts } from "./voice-drafts.js";
import { holdCapture } from "./audio-session.js";
import { musicResumeAvailable, musicResumeOn, musicSettled, resumeMusic, setMusicResume } from "./music-resume.js";
const MAX_MS = 10 * 60 * 1000;
const MAX_BYTES = 8 * 1024 * 1024;
const MAX_CHARS = 20000;
const MUTED = 'Ứng dụng khác đang chiếm micro. Phần đã nói vẫn giữ.';

export function mergeReflection(original, spoken, cursor = original.length) {
  const base = String(original || "");
  const addition = String(spoken || "").trim();
  const at = Math.max(0, Math.min(base.length, cursor));
  if (!addition) return { value: base, start: at, end: at };
  const left = base.slice(0, at), right = base.slice(at);
  const prefix = left && !/\s$/.test(left) ? "\n" : "";
  const suffix = right && !/^\s/.test(right) ? "\n" : "";
  const start = left.length + prefix.length;
  return { value: left + prefix + addition + suffix + right, start, end: start + addition.length };
}

// Only accept gentle corrections, never paraphrases or significant shortening.
export function chooseLightPolish(original, candidate) {
  const source = String(original || "").trim();
  const edited = String(candidate || "").trim();
  if (!source || !edited) return source;
  if (edited.length > source.length * 1.24 || edited.length < source.length * 0.78) return source;
  const normalize = text => text.toLocaleLowerCase("vi")
    .normalize("NFC").replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  const from = normalize(source), to = normalize(edited);
  if (!from.length) return source;
  const counts = new Map();
  for (const word of from) counts.set(word, (counts.get(word) || 0) + 1);
  let shared = 0;
  for (const word of to) {
    if ((counts.get(word) || 0) > 0) { shared++; counts.set(word, counts.get(word) - 1); }
  }
  return shared / from.length >= 0.87 ? edited : source;
}

const svg = (path, fill = "none") =>
  '<svg viewBox="0 0 24 24" width="25" height="25" fill="' + fill + '" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + '</svg>';

const symbols = {
  close: svg('<path d="M5 5l14 14M19 5 5 19"/>'),
  pause: svg('<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>', "currentColor"),
  play: svg('<path d="M8 5l11 7-11 7z"/>'),
  send: svg('<path d="M21 3 10 14m11-11-6 18-4-8-8-4z"/>'),
  music: svg('<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>'),
  check: svg('<path d="m5 12 4 4L19 6"/>'),
  cloud: svg('<path d="M4 17a4 4 0 0 1 1-7.7A7 7 0 0 1 19 10a4 4 0 0 1 1 7M12 10v9m-3-3 3 3 3-3"/>'),
};

function mediaRecorder(stream) {
  // Conservatively encode speech at 64 kbps (~4.8 MB for 10 minutes).
  for (const mimeType of ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus', '']) {
    if (mimeType && !MediaRecorder.isTypeSupported?.(mimeType)) continue;
    try { return new MediaRecorder(stream, { audioBitsPerSecond: 64000, ...(mimeType && { mimeType }) }); }
    catch { /* Try the next container or let the browser pick. */ }
  }
  return new MediaRecorder(stream);
}

function uploadAudio(url, headers, blob, signal, uploaded) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    xhr.open('POST', url);
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);
    xhr.upload.onload = uploaded;
    xhr.onerror = () => reject(new TypeError('Kết nối tải lên bị gián đoạn.'));
    xhr.onabort = () => reject(signal.reason || new DOMException('Aborted', 'AbortError'));
    xhr.onloadend = () => signal.removeEventListener('abort', abort);
    // Parse non-JSON proxy replies as HTTP errors, including during server startup.
    xhr.onload = () => {
      let data;
      try { data = JSON.parse(xhr.responseText); } catch { /* See HTTP status below. */ }
      resolve({ status: xhr.status, data });
    };
    signal.addEventListener('abort', abort, { once: true });
    xhr.send(blob);
  });
}

async function postVoice(base, token, operation, input, signal, uploaded) {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(95000)]);
  const transcribe = operation === 'transcribe';
  const endpoint = operation === 'roadmap' ? 'title' : operation;
  const url = `${base}/api/voice/${endpoint}`;
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': transcribe ? input.type : 'application/json' };
  let status, data;
  try {
    if (transcribe) ({ status, data } = await uploadAudio(url, headers, input, deadline, uploaded));
    else {
      const body = operation === 'calendar_event' ? input : { original: input };
      if (operation === 'title' || operation === 'roadmap') body.purpose = operation === 'title' ? 'idea' : 'roadmap';
      const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: deadline });
      status = response.status;
      data = await response.json().catch(() => null);
    }
  } catch (error) {
    if (signal.aborted) throw error;
    const issue = new Error(deadline.aborted ? 'Dịch vụ phản hồi quá thời gian.' : 'Kết nối bị gián đoạn.');
    // A timed-out request might already be billed. Let the user choose whether to send it again.
    issue.retryable = !deadline.aborted && error instanceof TypeError;
    throw issue;
  }
  if (status < 200 || status >= 300) {
    const error = new Error(data?.error || 'Dịch vụ ghi âm tạm thời không phản hồi.');
    error.retryable = [408, 500, 502, 503, 504].includes(status) &&
      !['VOICE_MODEL', 'VOICE_CONFIG', 'VOICE_RESPONSE', 'VOICE_TITLE', 'VOICE_QUOTA', 'VOICE_NETWORK'].includes(data?.code);
    throw error;
  }
  if (operation === 'calendar_event') return data;
  if (operation === 'roadmap') {
    if (data?.purpose !== 'roadmap' || !['ready', 'review'].includes(data.status) || !Array.isArray(data.phases) || data.phases.length > 30 ||
      data.phases.some(item => typeof item?.title !== 'string' || !item.title.trim() || item.title.length > 120 || typeof item.note !== 'string' || !item.note.trim() || item.note.length > MAX_CHARS) ||
      (data.status === 'ready' && !data.phases.length)) throw Error('Chưa nhận được lộ trình hợp lệ.');
    return data;
  }
  const value = transcribe ? data?.original : operation === 'title' ? data?.title : data?.polished;
  if (operation === 'title' && (data?.purpose !== 'idea' || typeof value !== 'string' || !value.trim() || value.length > 110 || /[\r\n]/.test(value)))
    throw Error('Chưa nhận được tiêu đề hợp lệ từ AI.');
  if (typeof value !== 'string' || !value.trim() || value.length > MAX_CHARS) throw Error('Bản chép trả về không hợp lệ.');
  return value.trim();
}

function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const timer = setTimeout(() => { signal.removeEventListener('abort', cancel); resolve(); }, ms);
    function cancel() { clearTimeout(timer); reject(signal.reason); }
    signal.addEventListener('abort', cancel, { once: true });
  });
}

const steps = {
  storage: 'Đang lưu bản ghi…',
  upload: 'Đang gửi âm thanh…',
  transcribe: 'Đang chuyển giọng nói thành văn bản…',
  roadmap: 'Đang tách thành từng việc…',
  calendar_event: 'Đang xác định lịch trình…',
  title: 'Đang đặt tiêu đề ý tưởng…',
  polish: 'Đang chỉnh nhẹ bản chép…',
  save: 'Đang lưu kết quả…',
};
const errors = {
  storage: 'Chưa lưu được bản ghi trên thiết bị.',
  upload: 'Chưa gửi được âm thanh.',
  transcribe: 'Chưa chuyển được giọng nói thành văn bản.',
  roadmap: 'Chưa tách được thành từng việc.',
  calendar_event: 'Chưa phân tích được lịch trình.',
  title: 'Chưa tạo được tiêu đề ý tưởng.',
  save: 'Chưa lưu xong kết quả.',
};
const measure = (step, start) => performance.measure(`super-day:voice:${step}`, { start, end: performance.now() });

export function createReflectionRecorder({ save, ...options } = {}) {
  return createVoiceRecorder({ ...options, async processTranscript({ capture, original, progress, request, checkpoint, commit, active }) {
    if (!progress.inserted) {
      const inserted = await commit(() => save({ capture, text: original, mode: 'initial' }));
      await checkpoint({ inserted });
    }
    // Optional polish must never put an already saved transcript at risk.
    try {
      const polished = chooseLightPolish(original, await request('polish', original));
      if (active() && polished !== original) await commit(() => save({ capture, text: polished, mode: 'polish', checkpoint: progress.inserted }));
    } catch { /* The original was saved first. */ }
  } });
}

export function createVoiceRecorder({
  authorize, owner, capture, processTranscript, baseUrl,
  request = postVoice, root = document.body,
  id = 'reflection-voice-dialog', label = 'Ghi âm một chút nhìn lại', sendAtLimit = true, automaticRetry = true, finishLabel,
} = {}) {
  const modal = document.createElement('dialog');
  modal.id = id;
  modal.className = 'voice-recorder-dialog';
  modal.setAttribute('aria-label', label);
  modal.innerHTML = '<div class="rv-heading"><h2>Ghi âm</h2>' +
      '<button type="button" class="rv-music" data-rv="music" aria-label="Phát lại nhạc sau khi ghi" title="Phát lại nhạc sau khi ghi" hidden>' + symbols.music + '</button></div>' +
    '<div class="rv-recording"><div class="rv-orbit" aria-hidden="true">' +
      '<span class="rv-orbit-ring"></span>' +
      '<span class="rv-mic">' + svg('<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8"/>') + '</span></div>' +
      '<span class="rv-clock" aria-label="Thời gian ghi âm">0:00</span>' +
      '<div class="rv-controls">' +
        '<button type="button" data-rv="discard" aria-label="Xóa bản ghi" title="Xóa bản ghi" autofocus>' + symbols.close + '</button>' +
        '<button type="button" data-rv="pause" aria-label="Tạm dừng" title="Tạm dừng">' + symbols.pause + '</button>' +
        '<button type="button" data-rv="send" aria-label="Gửi bản ghi" title="Gửi bản ghi">' + symbols.send + '</button>' +
      '</div></div>' +
    '<div class="rv-processing" aria-hidden="true" hidden>' + symbols.cloud + '<span class="rv-spinner"></span></div>' +
    '<div class="rv-review" hidden></div>' +
    '<div class="rv-message" role="status" aria-live="polite"></div>' +
    '<button type="button" class="rv-retry" data-rv="retry" hidden>Thử lại</button>' +
    '<div class="rv-draft-actions">' +
      '<button type="button" class="text-button" data-rv="later" hidden>Xử lý sau</button>' +
      '<button type="button" class="text-button" data-rv="download" hidden>Tải âm thanh</button>' +
      '<button type="button" class="text-button rv-abandon" data-rv="abandon" hidden>Bỏ bản ghi</button>' +
    '</div>';
  const find = selector => modal.querySelector(selector);
  if (finishLabel) {
    const done = find('[data-rv=send]');
    done.innerHTML = symbols.check;
    done.title = finishLabel;
    done.setAttribute('aria-label', finishLabel);
  }
  const music = find('[data-rv=music]');
  const paintMusic = () => {
    music.hidden = !musicResumeAvailable();
    music.setAttribute('aria-pressed', String(musicResumeOn()));
  };
  let session = null;
  const active = s => session === s && !s.discarding && owner() === s.owner;
  const status = message => { find('.rv-message').textContent = message || ''; };
  const time = ms => Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0');
  function setPhase(phase) {
    modal.dataset.phase = phase;
    find('.rv-processing').hidden = phase !== 'processing';
    find('.rv-review').hidden = phase !== 'review';
    const recording = ['recording', 'paused'].includes(phase);
    const pause = find('[data-rv=pause]');
    pause.disabled = !recording;
    pause.innerHTML = phase === 'paused' ? symbols.play : symbols.pause;
    pause.title = phase === 'paused' ? 'Tiếp tục' : 'Tạm dừng';
    pause.setAttribute('aria-label', pause.title);
    find('[data-rv=send]').disabled = !recording && phase !== 'ready';
    find('[data-rv=later]').hidden = !(['ready', 'error', 'review'].includes(phase) && session?.durable);
    find('[data-rv=download]').hidden = !(['ready', 'error'].includes(phase) && session?.draft?.audio?.size);
    find('[data-rv=abandon]').hidden = phase !== 'error' || !(session?.draft?.finalized || session?.draft?.audio?.size);
  }
  function showStep(s, step) {
    s.step = step;
    if (active(s)) {
      modal.dataset.step = step;
      status(steps[step]);
    }
  }
  function showError(message, retry = 'Thử lại') {
    setPhase('error');
    status(message);
    find('.rv-retry').textContent = retry;
    find('.rv-retry').hidden = false;
    find('.rv-retry').focus({ preventScroll: true });
  }
  function stopTracks(s) {
    const opened = Boolean(s.stream);
    for (const track of s.stream?.getTracks?.() || []) track.stop();
    s.stream = null;
    s.releaseAudio?.();
    s.releaseAudio = null;
    if (opened) resumeMusic();
  }
  function clearClock(s) {
    clearInterval(s.clockTimer);
    clearTimeout(s.endTimer);
  }
  function elapsed(s) {
    return s.elapsed + (s.recorder?.state === 'recording' ? Date.now() - s.startedAt : 0);
  }
  function clockStart(s) {
    clearClock(s);
    s.clockTimer = setInterval(() => {
      if (active(s)) find('.rv-clock').textContent = time(elapsed(s));
    }, 400);
    s.endTimer = setTimeout(() => finish(s, sendAtLimit), Math.max(0, MAX_MS - elapsed(s)));
  }
  function dismiss(s) {
    if (session !== s) return;
    session = null;
    if (modal.open) modal.close();
    modal.remove();
  }
  function close({ preserve = false } = {}) {
    const s = session;
    if (!s) return true;
    if (!preserve && !(s.durable && ['ready', 'review', 'error'].includes(modal.dataset.phase))) return false;
    if (s.recorder && s.recorder.state !== 'inactive') finish(s, false);
    s.controller.abort();
    dismiss(s);
    if (!s.stopping && !s.processing && !s.finalizing) { stopTracks(s); s.release?.(); }
    return true;
  }
  async function discard(s) {
    if (s.discarding) return;
    s.discarding = true;
    try {
      await s.chunkWrites;
      if (s.draft) await voiceDrafts.remove(s.draft);
      if (s.recorder?.state !== 'inactive') { try { s.recorder?.stop(); } catch { /* Already stopped. */ } }
      clearClock(s);
      stopTracks(s);
      s.controller.abort();
      dismiss(s);
      s.release?.();
    } catch {
      s.discarding = false;
      if (active(s)) status('Chưa xóa được bản ghi trên thiết bị. Hãy thử lại.');
    }
  }
  function pause(s) {
    if (s.recorder?.state !== 'recording') return;
    s.elapsed = elapsed(s);
    s.recorder.pause();
    clearClock(s);
    try { s.recorder.requestData?.(); } catch { /* Final chunk still arrives on stop. */ }
    setPhase('paused');
  }
  function resume(s) {
    if (s.recorder?.state !== 'paused') return;
    s.recorder.resume();
    s.startedAt = Date.now();
    setPhase('recording');
    status('');
    clockStart(s);
  }
  // Ứng dụng khác (nhạc, cuộc gọi) chiếm mất micro: iPhone không báo lỗi mà chỉ trả về im lặng, đồng hồ vẫn chạy.
  // Dừng lại và nói rõ để không ai nói vào khoảng trống; có micro lại thì tự ghi tiếp.
  function watchMute(s, track) {
    track.addEventListener?.('mute', () => {
      clearTimeout(s.muteTimer);
      s.muteTimer = setTimeout(() => {
        if (!active(s) || !track.muted || s.recorder?.state !== 'recording') return;
        pause(s);
        s.muted = true;
        status(MUTED);
      }, 400);
    });
    track.addEventListener?.('unmute', () => {
      clearTimeout(s.muteTimer);
      if (!s.muted) return;
      s.muted = false;
      if (active(s) && !document.hidden) resume(s);
    });
  }
  function finish(s, send = true) {
    if (!s.recorder || s.stopping || s.processing || s.discarding) return;
    if (!['recording', 'paused'].includes(s.recorder.state)) return;
    s.stopping = true;
    s.sendRequested = send;
    s.elapsed = elapsed(s);
    clearClock(s);
    if (active(s)) { setPhase('processing'); showStep(s, 'storage'); }
    try { s.recorder.stop(); }
    catch {
      s.stopping = false;
      if (active(s)) showError('Chưa dừng được micro. Hãy thử lại.');
    }
  }
  async function ensureAudio(s) {
    if (s.durable) return;
    showStep(s, 'storage');
    const start = performance.now();
    await voiceDrafts.finalize(s.draft);
    s.draft.finalized = true;
    s.durable = true;
    measure('storage', start);
  }
  async function finalize(s) {
    clearClock(s);
    stopTracks(s);
    s.stopping = false;
    if (s.discarding) return;
    s.finalizing = true;
    try {
      await s.chunkWrites;
      if (s.discarding) return;
      const type = s.chunks[0]?.type || s.recorder.mimeType || '';
      const audio = new Blob(s.chunks, { type });
      if (!audio.size) {
        await voiceDrafts.remove(s.draft);
        if (active(s)) { s.setupFailed = true; showError('Micro chưa thu được âm thanh.', 'Đóng'); }
        return;
      }
      s.draft = { ...s.draft, audio, elapsed: s.elapsed };
      s.chunks = [];
      await ensureAudio(s);
      if (!active(s)) return;
      if (s.sendRequested) void process(s);
      else { setPhase('ready'); status(s.interrupted ? 'Micro đã dừng. Phần âm thanh đã nhận được lưu trên thiết bị.' : 'Đã lưu bản ghi. Bấm Gửi để xử lý.'); }
    } catch {
      if (active(s)) showError('Chưa lưu được bản ghi trên thiết bị. Hãy thử lại hoặc tải âm thanh xuống.');
    } finally {
      s.finalizing = false;
      if (!active(s)) s.release?.();
    }
  }
  async function process(s) {
    if (!active(s) || s.processing || s.stopping || s.discarding) return;
    s.processing = true;
    s.sendRequested = true;
    const signal = s.controller.signal;
    setPhase('processing');
    find('.rv-retry').hidden = true;
    const checkpointDraft = async fields => {
      s.draft = { ...s.draft, ...fields };
      s.checkpointPending = true;
      await voiceDrafts.put(s.draft);
      s.checkpointPending = false;
    };
    try {
      await ensureAudio(s);
      if (s.checkpointPending) { showStep(s, 'storage'); await checkpointDraft({}); }
      if (!navigator.onLine) throw Error('offline');
      const commit = async save => {
        signal.throwIfAborted();
        if (!active(s)) throw Error('Tài khoản đã thay đổi.');
        showStep(s, 'save');
        const start = performance.now();
        try { return await save(); } finally { measure('save', start); }
      };
      let token;
      const send = async (op, value) => {
        const step = op === 'transcribe' ? 'upload' : op;
        showStep(s, step);
        token ??= await authorize();
        for (let attempt = 0; ; attempt++) {
          signal.throwIfAborted();
          if (!active(s)) throw Error('Tài khoản đã thay đổi.');
          showStep(s, step);
          const start = performance.now();
          let sentAt;
          try {
            return await request(baseUrl, token, op, value, signal, () => {
              sentAt = performance.now();
              measure('upload', start);
              showStep(s, 'transcribe');
            });
          } catch (error) {
            if (!automaticRetry || !error.retryable || attempt || !navigator.onLine) throw error;
          } finally {
            measure(op, sentAt ?? start);
          }
          if (active(s)) status('Kết nối tạm gián đoạn. Đang thử lại…');
          await wait(1000 + Math.random() * 500, signal);
        }
      };
      if (!s.draft.original) {
        if (!s.draft.audio?.size) throw Error('Bản ghi chưa có âm thanh.');
        if (s.draft.audio.size > MAX_BYTES) throw Error('Bản ghi vượt 8 MB. Bạn có thể tải âm thanh xuống.');
        if (s.warmup) { showStep(s, 'upload'); await s.warmup; s.warmup = null; }
        const original = await send('transcribe', s.draft.audio);
        await checkpointDraft({ original });
      }
      async function review(render) {
        if (!active(s)) return;
        status('');
        setPhase('review');
        const panel = find('.rv-review');
        try { return await render(panel, signal); }
        finally { panel.replaceChildren(); if (active(s)) setPhase('processing'); }
      }
      const progress = s.draft.progress || {};
      await processTranscript({ capture: s.draft.capture, original: s.draft.original, progress,
        checkpoint: fields => { Object.assign(progress, fields); return checkpointDraft({ progress }); },
        request: send, active: () => active(s), review, commit });
      if (!active(s)) return;
      showStep(s, 'storage');
      await voiceDrafts.remove(s.draft);
      if (!active(s)) return;
      setPhase('complete');
      status('Đã hoàn thành.');
      await wait(350, signal);
      dismiss(s);
    } catch (error) {
      if (!active(s)) return;
      const offline = !navigator.onLine && s.durable;
      s.offline = offline;
      const detail = error.message && error.message !== 'offline' ? ` ${error.message}` : '';
      showError(offline ? 'Bản ghi đã được lưu. Bạn có thể thử lại khi có kết nối.' :
        `${errors[s.step] || 'Chưa xử lý được bản ghi.'}${detail}${s.durable ? ' Bản ghi đã được lưu trên thiết bị.' : ''}`);
    } finally {
      s.processing = false;
      if (!active(s)) s.release?.();
    }
  }
  async function open() {
    if (session) return false;
    const account = owner();
    if (!account) throw Error('Đăng nhập để ghi âm.');
    if (!baseUrl || !/^https:\/\/[^/]+$/i.test(baseUrl)) throw Error('Dịch vụ chuyển giọng nói chưa được cấu hình.');
    const s = { owner: account, controller: new AbortController(), elapsed: 0, chunks: [], chunkWrites: Promise.resolve(), bytes: 0, savedChunks: 0 };
    session = s;
    find('.rv-clock').textContent = '0:00';
    find('.rv-retry').hidden = true;
    paintMusic();
    setPhase('preparing');
    status('Đang kiểm tra bản ghi trên thiết bị…');
    root.append(modal);
    modal.showModal();
    try {
      const scope = `${account}:${id}`;
      s.release = await lockVoice(scope);
      if (!active(s)) { s.release?.(); return false; }
      if (!s.release) throw Error('Bản ghi này đang mở trong một cửa sổ khác.');
      const previous = await voiceDrafts.get(scope);
      if (!active(s)) return false;
      if (previous) {
        const parts = await voiceDrafts.parts(previous.id);
        if (!active(s)) return false;
        const audio = new Blob(parts.map(chunk => chunk.bytes), { type: parts[0]?.type || '' });
        if (audio.size || previous.finalized || previous.original) {
          s.draft = { ...previous, audio };
          s.durable = Boolean(previous.finalized || previous.original);
          find('.rv-clock').textContent = time(previous.elapsed || 0);
          await ensureAudio(s);
          if (!active(s)) return false;
          setPhase('ready');
          status(previous.finalized ? 'Đã tìm thấy bản ghi chưa hoàn thành. Bấm Gửi để tiếp tục.' :
            'Đã phục hồi phần âm thanh trình duyệt kịp lưu. Bấm Gửi để tiếp tục.');
          return true;
        }
        await voiceDrafts.remove(previous);
      }
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder || !isSecureContext)
        throw Error('Thiết bị chưa hỗ trợ ghi âm. Hãy mở Super Day qua HTTPS và cho phép micro.');
      const draft = { scope, id: crypto.randomUUID(), capture: capture(), progress: {} };
      s.draft = draft;
      s.draft.capture.id = draft.id;
      await voiceDrafts.put(draft);
      if (!active(s)) return false;
      status('Đang mở micro…');
      await musicSettled();
      if (!active(s)) return false;
      // Micro cần phiên âm thanh cho phép thu; tiếng thao tác nhường quyền cho tới khi tắt micro.
      s.releaseAudio = holdCapture(navigator);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: { ideal: 1 }, echoCancellation: true, noiseSuppression: true } });
      s.stream = stream;
      if (!active(s)) { stopTracks(s); return false; }
      s.recorder = mediaRecorder(stream);
      s.recorder.ondataavailable = event => {
        if (!event.data?.size || s.discarding) return;
        const index = s.chunks.push(event.data) - 1;
        s.bytes += event.data.size;
        s.chunkWrites = s.chunkWrites.then(async () => {
          if (s.discarding) return;
          await voiceDrafts.append(draft.id, index, event.data);
          s.savedChunks++;
        }).catch(() => {
          if (active(s)) status('Chưa lưu được một phần ghi âm. Hãy giữ cửa sổ mở.');
        });
        if (s.bytes >= MAX_BYTES * .9 && active(s)) finish(s, sendAtLimit);
      };
      s.recorder.onerror = () => { s.interrupted = true; finish(s, false); };
      s.recorder.onstop = () => void finalize(s);
      for (const track of stream.getTracks()) {
        track.addEventListener?.('ended', () => { s.interrupted = true; finish(s, false); });
        watchMute(s, track);
      }
      s.recorder.start(3000);
      s.startedAt = Date.now();
      setPhase('recording');
      status('');
      clockStart(s);
      // Start the free-tier service while the user is speaking, without sending audio or credentials.
      if (navigator.onLine && new URL(baseUrl).hostname.endsWith('.onrender.com')) {
        s.warmup = fetch(`${baseUrl}/health`, { cache: 'no-store', signal: AbortSignal.any([s.controller.signal, AbortSignal.timeout(20000)]) }).catch(() => {});
      }
      return true;
    } catch (error) {
      if (active(s)) {
        s.setupFailed = !s.draft?.audio?.size;
        stopTracks(s);
        showError(error.name === 'NotAllowedError' ? 'Chưa có quyền dùng micro. Hãy kiểm tra quyền của trình duyệt.' :
          /AudioSession/i.test(error.message || '') ? 'Micro đang bận. Hãy thử lại.' :
          (error.message || 'Không thể bắt đầu ghi âm.'), s.setupFailed ? 'Đóng' : 'Thử lại');
      }
      return false;
    }
  }

  modal.addEventListener('click', event => {
    const action = event.target.closest('[data-rv]')?.dataset.rv;
    const s = session;
    if (!s || !action) return;
    if (action === 'discard' || action === 'abandon') void discard(s);
    if (action === 'later') close();
    if (action === 'music') void setMusicResume(!musicResumeOn()).then(on => {
      paintMusic();
      if (!on && Notification.permission === 'denied' && active(s)) status('Super Day đang bị chặn thông báo trong Cài đặt.');
    });
    if (action === 'download' && s.draft?.audio) {
      const link = document.createElement('a');
      const url = URL.createObjectURL(s.draft.audio);
      const type = s.draft.audio.type.split(';')[0].split('/')[1];
      link.href = url;
      link.download = `super-day-ghi-am.${type === 'mp4' ? 'm4a' : type || 'audio'}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    }
    if (action === 'send') { if (s.draft?.audio) void process(s); else finish(s); }
    if (action === 'pause') {
      if (s.recorder?.state === 'recording') pause(s);
      else if (s.stream?.getTracks().some(track => track.muted)) { s.muted = true; status(MUTED); }
      else resume(s);
    }
    if (action === 'retry') {
      if (s.setupFailed) close({ preserve: true });
      else if (s.draft?.audio) void process(s);
      else finish(s);
    }
  });
  modal.addEventListener('cancel', event => {
    event.preventDefault();
    if (session?.setupFailed || (session?.durable && ['ready', 'review'].includes(modal.dataset.phase))) close({ preserve: true });
  });
  const suspend = () => {
    const s = session;
    if (s?.recorder?.state === 'recording') { try { pause(s); } catch { /* The system may have stopped it. */ } }
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); });
  window.addEventListener('pagehide', event => { if (event.persisted) close({ preserve: true }); else suspend(); });
  window.addEventListener('beforeunload', event => {
    if (!session || session.durable || (!session.draft?.audio?.size && session.savedChunks === session.chunks.length)) return;
    event.preventDefault();
    event.returnValue = '';
  });
  window.addEventListener('online', () => {
    if (!automaticRetry) return;
    if (session?.draft?.audio && session.durable && session.sendRequested && modal.dataset.phase === 'error' && session.offline) {
      session.offline = false;
      void process(session);
    }
  });
  return { open, isActive: () => !!session, close };
}
