// Lớp chuyển động của Super Day (nâng cấp trải nghiệm 14/12/2026).
// Ứng dụng vẽ lại cả trang sau mỗi thao tác, nên hiệu ứng CSS thường không kịp chạy trên phần tử mới.
// Lớp này chụp trạng thái ngay trước khi vẽ lại, so với trạng thái sau khi vẽ, rồi chỉ cho chạy
// hiệu ứng ở đúng chỗ vừa đổi: ô việc vừa xong, thanh tiến độ, thanh điểm, con số đếm.
// Nguyên tắc: hiệu ứng ngắn (dưới 300 ms trừ khoảnh khắc ăn mừng), chỉ dùng transform và opacity,
// tắt phần chuyển động khi máy bật Giảm chuyển động (prefers-reduced-motion).

const EASE_OUT = 'cubic-bezier(.23, 1, .32, 1)';
// Lò xo (nâng hiệu ứng 17/12/2026): đường cong linear() mô phỏng lò xo tắt dần, vượt nhẹ rồi lắng lại.
// SPRING vượt khoảng 12%, BOUNCE vượt khoảng 27% cho khoảnh khắc nhỏ như dấu tích, con số.
const SPRING = 'linear(0, .069, .232, .435, .638, .815, .953, 1.047, 1.102, 1.125, 1.123, 1.106, 1.082, 1.056, 1.032, 1.012, .998, .989, .985, .984, .986, .988, .992, .995, .998, 1)';
const BOUNCE = 'linear(0, .068, .239, .465, .702, .917, 1.087, 1.203, 1.263, 1.274, 1.246, 1.194, 1.13, 1.065, 1.009, .966, .938, .926, .926, .936, .951, .969, .986, 1.001, 1.012, 1.018, 1.021, 1.02, 1.017, 1.012, 1.007, 1.003, 1)';
// Thứ tự các màn để chuyển màn có hướng: sang màn bên phải thì trượt từ phải vào, quay lại thì ngược lại.
const ORDER = { today: 0, habits: .5, coach: .6, habit: .7, journey: 1, phases: 2, ideas: 3, settings: 4 };
// Những phần tử hiện theo tầng khi vào màn: mỗi phần tử trễ hơn phần tử trước 28 ms, tối đa 12 tầng.
const CASCADE = '.priorities .task, .habit-panel.on .rhythm-habit, .habit-panels .rhythm-habit, .habit-row, .calendar-day, .week-rows li, .week-tips li, .kept-list li, .repeated-task, .journal-item';

export function createMotion(window, { sound = { play() {} } } = {}) {
  const document = window.document;
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const springSupported = (() => { try { return window.CSS?.supports?.('animation-timing-function', 'linear(0, 1)') ?? false; } catch { return false; } })();
  const spring = springSupported ? SPRING : EASE_OUT, bounce = springSupported ? BOUNCE : EASE_OUT;
  let snapshot = null;

  const textOf = el => el?.textContent.trim() ?? '';
  const widthOf = el => el ? el.style.width || getComputedStyle(el).width : '';
  const percent = value => { const n = parseFloat(value); return Number.isFinite(n) ? n : null; };

  // Chụp những gì có thể đổi sau một thao tác trên cùng màn hình.
  function before(root, view) {
    const tasks = new Map();
    root.querySelectorAll('.priorities .task[data-slot]').forEach(task => tasks.set(task.dataset.slot, task.classList.contains('is-complete')));
    const scores = new Map();
    root.querySelectorAll('.score-bar[data-score-id]').forEach(bar => scores.set(bar.dataset.scoreId + '|' + bar.dataset.date, {
      p: bar.classList.contains('empty') ? '0%' : bar.style.getPropertyValue('--p'),
      saved: bar.dataset.saved ?? '',
    }));
    const counters = new Map();
    root.querySelectorAll('[data-pop]').forEach(el => counters.set(el.dataset.pop, textOf(el)));
    // Màn đang hiện lấy từ trang đã vẽ, không lấy từ trạng thái (trạng thái đã đổi sang màn mới trước khi vẽ).
    const shown = root.querySelector('.page')?.className.match(/\bpage-(\w+)/)?.[1];
    snapshot = {
      view: shown || view,
      date: root.querySelector('.priorities .task-check')?.dataset.editDate || '',
      period: textOf(root.querySelector('.journey-period')),
      tasks,
      scores,
      counters,
      progress: widthOf(root.querySelector('.daily-progress .progress-track > span')),
      allDone: root.querySelector('.day-editor')?.classList.contains('all-done') ?? false,
    };
  }

  function play(el, keyframes, options) {
    if (!el?.animate) return null;
    try { return el.animate(keyframes, { easing: EASE_OUT, fill: 'none', ...options }); } catch { return null; /* Trình duyệt cũ bỏ qua hiệu ứng. */ }
  }
  function flag(el, cls) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    el.addEventListener('animationend', () => el.classList.remove(cls), { once: true });
  }

  // Tia sáng nhỏ tỏa ra từ một điểm (tích xong một việc, chấm điểm cao). Lớp phủ không nhận chạm, tự gỡ sau 700 ms.
  function burst(x, y, { count = 10, distance = 44, colors = ['#d5a45d', '#91a77c', '#e9c98b', '#b9c98f'], size = 6 } = {}) {
    if (reduced() || !document.body) return;
    const layer = document.createElement('div');
    layer.className = 'spark-layer';
    layer.setAttribute('aria-hidden', 'true');
    layer.style.left = x + 'px';
    layer.style.top = y + 'px';
    for (let i = 0; i < count; i++) {
      const dot = document.createElement('i');
      const angle = (i / count) * Math.PI * 2 + (i % 2 ? .3 : -.1);
      const d = distance * (.75 + (i % 3) * .18);
      dot.style.background = colors[i % colors.length];
      dot.style.width = dot.style.height = (size - (i % 3)) + 'px';
      layer.append(dot);
      const at = k => `translate(calc(-50% + ${(Math.cos(angle) * d * k).toFixed(1)}px), calc(-50% + ${(Math.sin(angle) * d * k).toFixed(1)}px))`;
      play(dot, [
        { transform: `${at(.3)} scale(.4)`, opacity: 0, easing: 'cubic-bezier(.2, .8, .3, 1)' },
        { transform: `${at(.55)} scale(1)`, opacity: 1, offset: .18, easing: 'cubic-bezier(.2, .7, .3, 1)' },
        { transform: `${at(.9)} scale(.8)`, opacity: .9, offset: .6, easing: 'ease-in' },
        { transform: `${at(1)} scale(.2)`, opacity: 0 },
      ], { duration: 620 + (i % 3) * 70, easing: 'linear' });
    }
    document.body.append(layer);
    setTimeout(() => layer.remove(), 860);
  }
  function burstAt(el, options) {
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.width) burst(r.left + r.width / 2, r.top + r.height / 2, options);
  }

  // Thanh dài ra bằng scaleX thay cho đổi width, để trình duyệt không phải tính lại bố cục mỗi khung hình.
  function grow(el, from, to, options) {
    const a = percent(from), b = percent(to);
    if (!el || a === null || !b || a === b) return;
    play(el, [{ transform: `scaleX(${(a / b).toFixed(4)})` }, { transform: 'scaleX(1)' }], { duration: 620, easing: spring, ...options });
  }

  // Con số vừa đổi: số mới trồi lên từ dưới kèm mờ dần, như mặt số lật.
  function roll(el, up = true) {
    play(el, [{ transform: `translateY(${up ? '.55em' : '-.55em'})`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: spring });
  }

  // Con số đếm dần tới giá trị (vòng tỉ lệ, điểm lối sống). Chỉ đổi chữ của một phần tử nhỏ có độ rộng cố định.
  function countUp(el, duration = 700) {
    const text = textOf(el), match = text.match(/^(\D*)(\d+(?:[.,]\d+)?)(.*)$/s);
    if (!el || !match) return;
    const [, pre, num, post] = match, decimals = (num.split(/[.,]/)[1] || '').length, target = parseFloat(num.replace(',', '.')), comma = num.includes(',');
    const start = performance.now();
    const frame = now => {
      const t = Math.min(1, (now - start) / duration), eased = 1 - Math.pow(1 - t, 3);
      const value = (target * eased).toFixed(decimals);
      el.textContent = pre + (comma ? value.replace('.', ',') : value) + post;
      if (t < 1 && el.isConnected) window.requestAnimationFrame(frame);
      else el.textContent = text;
    };
    window.requestAnimationFrame(frame);
  }

  // Vào màn: các khối và từng dòng bên trong hiện theo tầng; Hành trình vẽ vòng tỉ lệ, đường cong, thanh điểm.
  function enter(root, { period = false, dir = 0 } = {}) {
    if (reduced()) return;
    const page = root.querySelector('.page');
    if (!page) return;
    const main = page.querySelector('main');
    if (!period) {
      page.classList.add('is-entering');
      setTimeout(() => page.classList.remove('is-entering'), 900);
    }
    const scope = period ? main : root;
    const groups = new Map();
    scope?.querySelectorAll(CASCADE).forEach(el => {
      const parent = el.parentElement, n = groups.get(parent) ?? 0;
      groups.set(parent, n + 1);
      if (n > 11) return;
      play(el, [{ opacity: 0, transform: period ? `translateX(${dir >= 0 ? 18 : -18}px)` : 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay: 90 + n * 28, easing: spring, fill: 'backwards' });
    });
    drawJourney(root);
  }

  function drawJourney(root) {
    const ring = root.querySelector('.journey-ring');
    if (ring) {
      ring.classList.remove('is-drawing'); void ring.offsetWidth; ring.classList.add('is-drawing');
      ring.addEventListener('animationend', () => ring.classList.remove('is-drawing'), { once: true });
      countUp(ring.querySelector('strong'), 820);
    }
    // Đường cong và thanh điểm thường nằm dưới màn hình: chỉ vẽ khi cuộn tới, để anh thấy được lúc nó chạy.
    const life = root.querySelector('.journey-life');
    whenVisible(life, life?.querySelector('.life-curve') || life, () => {
      const curve = life.querySelector('.life-curve');
      if (curve) {
        play(curve.querySelector('polyline'), [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 1100, delay: 60, easing: 'cubic-bezier(.45, .05, .25, 1)', fill: 'backwards' });
        play(curve.querySelector('.curve-area'), [{ opacity: 0 }, { opacity: 1 }], { duration: 700, delay: 560, fill: 'backwards' });
        const dots = [...curve.querySelectorAll('circle')];
        dots.forEach((dot, i) => play(dot, [{ opacity: 0, transform: 'scale(0)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 420, delay: 100 + (i / Math.max(1, dots.length - 1)) * 980, easing: bounce, fill: 'backwards' }));
      }
      life.querySelectorAll('.week-bar > i').forEach((bar, i) => play(bar, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 760, delay: 240 + i * 70, easing: spring, fill: 'backwards' }));
      countUp(life.querySelector('.life-score > b'), 900);
    });
  }
  function whenVisible(el, target, run) {
    if (!el || !target) return;
    if (!('IntersectionObserver' in window)) { run(); return; }
    // Che trước phần sẽ vẽ để không thấy bản đã vẽ xong rồi mới chạy lại.
    el.classList.add('await-draw');
    const io = new window.IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      io.disconnect();
      el.classList.remove('await-draw');
      run();
    }, { threshold: .6, rootMargin: '0px 0px -80px 0px' });
    io.observe(target);
  }

  // So sánh với bản chụp và chỉ chạy hiệu ứng ở chỗ vừa đổi.
  function after(root, view, { dir = 0 } = {}) {
    const old = snapshot;
    snapshot = null;
    if (!old) return;
    if (old.view !== view) { enter(root, { dir }); return; }
    const period = textOf(root.querySelector('.journey-period'));
    if (view === 'journey' && period && old.period && period !== old.period) { enter(root, { period: true, dir }); return; }
    const date = root.querySelector('.priorities .task-check')?.dataset.editDate || '';
    if (date !== old.date) return;
    const calm = reduced();

    const editorNow = root.querySelector('.day-editor'), allNow = editorNow?.classList.contains('all-done') && !old.allDone;
    root.querySelectorAll('.priorities .task[data-slot]').forEach(task => {
      const was = old.tasks.get(task.dataset.slot);
      if (was === true && !task.classList.contains('is-complete')) sound.play('undo');
      if (was === false && task.classList.contains('is-complete')) {
        sound.play(allNow ? 'allDone' : 'done');
        flag(task, 'just-done');
        if (!calm) window.requestAnimationFrame(() => burstAt(task.querySelector('.task-check')));
      }
    });

    const bar = root.querySelector('.daily-progress .progress-track > span');
    const now = widthOf(bar);
    if (bar && old.progress && now !== old.progress && !calm) grow(bar, old.progress, now);

    root.querySelectorAll('.score-bar[data-score-id]').forEach(scoreBar => {
      const prev = old.scores.get(scoreBar.dataset.scoreId + '|' + scoreBar.dataset.date);
      if (!prev) return;
      const p = scoreBar.classList.contains('empty') ? '0%' : scoreBar.style.getPropertyValue('--p');
      const box = scoreBar.parentElement?.querySelector('.score-value');
      const saved = scoreBar.dataset.saved ?? '';
      if (prev.saved !== saved && saved) {
        flag(box, 'just-scored'); flag(scoreBar, 'just-scored');
        sound.play('score', +saved);
        if (!calm && +saved >= 8) window.requestAnimationFrame(() => burstAt(box, +saved === 10 ? { count: 12, distance: 46 } : { count: 8, distance: 32, size: 5 }));
      }
      if (prev.p === p || calm) return;
      grow(scoreBar.querySelector('.score-fill'), prev.p, p, { duration: 520 });
      const rail = scoreBar.querySelector('.score-rail'), a = percent(prev.p), b = percent(p);
      if (rail && a !== null && b !== null) play(scoreBar.querySelector('.score-knob'), [{ translate: `${((a - b) / 100 * rail.getBoundingClientRect().width).toFixed(1)}px 0` }, { translate: '0 0' }], { duration: 520, easing: spring });
    });

    root.querySelectorAll('[data-pop]').forEach(el => {
      const prev = old.counters.get(el.dataset.pop), text = textOf(el);
      if (prev === undefined || prev === text) return;
      flag(el, 'just-changed');
      if (!calm) roll(el, (parseFloat(text.replace(',', '.')) || 0) >= (parseFloat(prev.replace(',', '.')) || 0));
    });

    const editor = root.querySelector('.day-editor');
    if (editor?.classList.contains('all-done') && !old.allDone) { flag(root.querySelector('.end-day'), 'just-invited'); flag(root.querySelector('.priorities'), 'just-completed'); }
  }

  // Chuyển màn: màn cũ lùi ra, màn mới trượt vào theo hướng của thanh điều hướng, thanh điều hướng giữ yên
  // và vệt chọn trượt sang mục mới. Bỏ qua khi đang có hộp thoại, khi máy bật Giảm chuyển động, khi chạy kiểm thử
  // tự động (để các bài kiểm thử bấm ngay không bị lớp chuyển cảnh che), hoặc khi trình duyệt chưa hỗ trợ.
  function transition(update, from, to) {
    const supported = typeof document.startViewTransition === 'function';
    if (!supported || reduced() || window.navigator.webdriver || document.querySelector('dialog[open]')) { update(); return; }
    const html = document.documentElement;
    const dir = (ORDER[to] ?? 0) >= (ORDER[from] ?? 0) ? 'forward' : 'back';
    try {
      html.classList.add('vt-nav');
      html.dataset.vtDir = dir;
      const vt = document.startViewTransition(update);
      vt.finished.finally(() => { html.classList.remove('vt-nav'); delete html.dataset.vtDir; });
    } catch { html.classList.remove('vt-nav'); update(); }
  }

  const direction = (from, to) => Math.sign((ORDER[to] ?? 0) - (ORDER[from] ?? 0));

  return { before, after, enter, transition, flag, burst, burstAt, direction };
}

// Buổi trong ngày theo giờ của tài khoản: đổi sắc nền đầu trang cho hợp ánh sáng thật.
// Rạng đông 4 đến 7 giờ, sáng 7 đến 11, trưa 11 đến 15, chiều 15 đến 17, hoàng hôn 17 đến 19,
// tối 19 đến 22, đêm 22 đến 4 giờ.
export function dayPart(hour) {
  if (hour >= 4 && hour < 7) return 'dawn';
  if (hour >= 7 && hour < 11) return 'morning';
  if (hour >= 11 && hour < 15) return 'noon';
  if (hour >= 15 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 19) return 'golden';
  if (hour >= 19 && hour < 22) return 'evening';
  return 'night';
}

export function hourIn(zone, now = new Date()) {
  try {
    const h = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: 'numeric', hourCycle: 'h23' }).format(now);
    return Number(h) % 24;
  } catch { return now.getHours(); }
}
