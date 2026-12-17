// Âm thanh khi thao tác (17/12/2026). Mọi tiếng đều tổng hợp ngay trong trình duyệt bằng Web Audio,
// không tải tệp âm thanh nào, nên ứng dụng không nặng thêm và chạy được khi mất mạng.
// Chất âm: tiếng gỗ và chuông nhỏ kiểu kalimba, theo thang ngũ cung (luôn hòa với nhau dù bấm nhanh liên tiếp),
// ngắn, nhỏ, không bao giờ là tiếng nền. iPhone để im lặng thì không kêu (phiên âm thanh kiểu "ambient",
// vẫn nghe nhạc của ứng dụng khác bình thường). Tắt được trong Cài đặt; rung chỉ có ở máy hỗ trợ (không có trên iPhone).

import { capturing, onCaptureChange, preferAmbient } from './audio-session.js';

const KEY = 'super-day:sound:v1';
// Thang ngũ cung Đô trưởng từ C5: Đô, Rê, Mi, Sol, La, rồi lên quãng tám.
const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];

export function createSound(window) {
  let ctx = null, master = null, enabled = true;
  try { enabled = window.localStorage.getItem(KEY) !== 'off'; } catch { /* Giữ mặc định. */ }

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC({ latencyHint: 'interactive' });
      master = ctx.createGain();
      master.gain.value = .4;
      // Nén nhẹ để nhiều tiếng chồng lên nhau không bị vỡ.
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10; comp.knee.value = 6; comp.ratio.value = 4; comp.attack.value = .003; comp.release.value = .12;
      master.connect(comp).connect(ctx.destination);
    } catch { ctx = null; master = null; }
    return ctx;
  }
  // Khi micro đang ghi thì tạm ngưng hẳn bộ phát, để tiếng thao tác không lọt vào bản ghi và không tranh phiên âm thanh.
  onCaptureChange(on => { if (on && ctx?.state === 'running') ctx.suspend().catch(() => {}); });
  // Trình duyệt chỉ cho phát âm sau một lần chạm của người dùng: mở khóa ở lần chạm đầu tiên.
  // Không bao giờ ném lỗi ra ngoài: mọi lỗi âm thanh đều im lặng.
  const unlock = () => {
    try {
      if (!enabled || capturing() || !preferAmbient(window.navigator)) return;
      const c = ensure();
      if (c?.state === 'suspended') c.resume().catch(() => {});
    } catch { /* Im lặng. */ }
  };
  window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
  window.addEventListener('keydown', unlock, { capture: true, passive: true });

  // Một nốt gảy: sóng sine có bội âm, tắt dần theo hàm mũ, như phím kalimba.
  function pluck(freq, at = 0, { gain = .5, decay = .55, bright = .35, type = 'sine' } = {}) {
    const t = ctx.currentTime + .005 + at;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(gain, t + .006);
    out.gain.exponentialRampToValueAtTime(.0001, t + decay);
    out.connect(master);
    const body = ctx.createOscillator(); body.type = type; body.frequency.value = freq; body.connect(out);
    const shine = ctx.createOscillator(); shine.type = 'sine'; shine.frequency.value = freq * 3.01;
    const shineGain = ctx.createGain();
    shineGain.gain.setValueAtTime(bright * gain, t);
    shineGain.gain.exponentialRampToValueAtTime(.0001, t + decay * .35);
    shine.connect(shineGain).connect(master);
    for (const osc of [body, shine]) { osc.start(t); osc.stop(t + decay + .05); }
  }
  // Tiếng gỗ gõ rất ngắn (bấm, đổi thẻ, nấc điểm): một nốt tam giác tụt cao độ nhanh trong khoảng 40 ms,
  // kèm chút tiếng gió lọc cao cho có độ "tách", như gõ nhẹ lên mặt gỗ.
  function knock(freq = 1900, at = 0, gain = .22) {
    const t = ctx.currentTime + .003 + at;
    const osc = ctx.createOscillator(); osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t); osc.frequency.exponentialRampToValueAtTime(freq * .55, t + .035);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain * 3, t + .002); g.gain.exponentialRampToValueAtTime(.0001, t + .045);
    osc.connect(g).connect(master); osc.start(t); osc.stop(t + .06);
    const len = Math.floor(ctx.sampleRate * .012), buffer = ctx.createBuffer(1, len, ctx.sampleRate), data = buffer.getChannelData(0);
    for (let k = 0; k < len; k++) data[k] = (Math.random() * 2 - 1) * Math.pow(1 - k / len, 2);
    const src = ctx.createBufferSource(); src.buffer = buffer;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3000;
    const ng = ctx.createGain(); ng.gain.value = gain * .35;
    src.connect(hp).connect(ng).connect(master); src.start(t);
  }

  const vibrate = pattern => { try { window.navigator.vibrate?.(pattern); } catch { /* Không hỗ trợ. */ } };

  const SOUNDS = {
    tap: () => knock(1800, 0, .16),
    nav: () => { knock(1300, 0, .18); pluck(PENTA[4], .012, { gain: .12, decay: .22 }); },
    tab: () => knock(1500, 0, .17),
    tick: score => knock(700 + (score || 5) * 120, 0, .11),
    // Tích xong một việc: hai nốt đi lên, sáng và gọn.
    done: () => { pluck(PENTA[2], 0, { gain: .42, decay: .5 }); pluck(PENTA[5], .075, { gain: .36, decay: .7 }); vibrate(12); },
    undo: () => { pluck(PENTA[3], 0, { gain: .22, decay: .3 }); pluck(PENTA[1], .06, { gain: .2, decay: .35 }); },
    // Xong cả ba việc: rải hợp âm ngũ cung lên cao, như chuông gió.
    allDone: () => { [0, 2, 4, 5, 7, 9].forEach((n, i) => pluck(PENTA[n], i * .07, { gain: .34 - i * .02, decay: .9 + i * .08 })); vibrate([14, 40, 14]); },
    // Khép lại ngày trọn vẹn: hợp âm trầm ấm ngân dài rồi một chuông nhỏ trên cao.
    closeDay: () => { [261.63, 329.63, 392, 523.25].forEach((f, i) => pluck(f, i * .03, { gain: .26, decay: 1.8, bright: .15, type: 'triangle' })); pluck(PENTA[7], .32, { gain: .22, decay: 1.4 }); pluck(PENTA[9], .44, { gain: .18, decay: 1.5 }); vibrate([16, 50, 16, 50, 24]); },
    // Lưu điểm: cao độ theo điểm (1 trầm, 10 cao); từ 8 thêm một chuông nhỏ.
    score: score => { const s = Math.max(1, Math.min(10, score || 5)); pluck(PENTA[s - 1] / (s < 5 ? 2 : 1), 0, { gain: .36, decay: .55 });  if (s === 10) [5, 7, 9].forEach((n, i) => pluck(PENTA[n], .08 + i * .06, { gain: .22, decay: .9 })); else if (s >= 8) pluck(PENTA[9], .09, { gain: .24, decay: .8 }); vibrate(s >= 8 ? [10, 30, 10] : 8); },
    open: () => pluck(PENTA[3], 0, { gain: .16, decay: .25, bright: .1 }),
    swipe: () => knock(600, 0, .2),
    milestone: () => { [0, 4, 7].forEach((n, i) => pluck(PENTA[n], i * .1, { gain: .28, decay: 1.1 })); },
  };

  function play(name, value) {
    if (!enabled || !SOUNDS[name]) return;
    try {
      if (!preferAmbient(window.navigator)) return;
      const c = ensure();
      if (!c) return;
      if (c.state === 'suspended') c.resume().catch(() => {});
      SOUNDS[name](value);
    } catch { /* Không để âm thanh làm hỏng thao tác. */ }
  }
  function setEnabled(on) {
    enabled = !!on;
    try { window.localStorage.setItem(KEY, enabled ? 'on' : 'off'); } catch { /* Chỉ giữ trong phiên. */ }
    if (enabled) play('done');
  }
  return { play, setEnabled, get enabled() { return enabled; } };
}
