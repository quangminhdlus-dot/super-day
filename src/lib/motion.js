// Lớp chuyển động của Super Day (nâng cấp trải nghiệm 14/12/2026).
// Ứng dụng vẽ lại cả trang sau mỗi thao tác, nên hiệu ứng CSS thường không kịp chạy trên phần tử mới.
// Lớp này chụp trạng thái ngay trước khi vẽ lại, so với trạng thái sau khi vẽ, rồi chỉ cho chạy
// hiệu ứng ở đúng chỗ vừa đổi: ô việc vừa xong, thanh tiến độ, thanh điểm, con số đếm.
// Nguyên tắc: hiệu ứng ngắn (dưới 300 ms trừ khoảnh khắc ăn mừng), chỉ dùng transform và opacity,
// tắt phần chuyển động khi máy bật Giảm chuyển động (prefers-reduced-motion).

const EASE_OUT = 'cubic-bezier(.23, 1, .32, 1)';

export function createMotion(window) {
  const document = window.document;
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let snapshot = null;

  const textOf = el => el?.textContent.trim() ?? '';
  const widthOf = el => el ? el.style.width || getComputedStyle(el).width : '';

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
    snapshot = {
      view,
      date: root.querySelector('.priorities .task-check')?.dataset.editDate || '',
      tasks,
      scores,
      counters,
      progress: widthOf(root.querySelector('.daily-progress .progress-track > span')),
      allDone: root.querySelector('.day-editor')?.classList.contains('all-done') ?? false,
    };
  }

  function play(el, keyframes, options) {
    if (!el?.animate) return;
    try { el.animate(keyframes, { easing: EASE_OUT, fill: 'none', ...options }); } catch { /* Trình duyệt cũ bỏ qua hiệu ứng. */ }
  }
  function flag(el, cls) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    el.addEventListener('animationend', () => el.classList.remove(cls), { once: true });
  }

  // So sánh với bản chụp và chỉ chạy hiệu ứng ở chỗ vừa đổi.
  function after(root, view) {
    const old = snapshot;
    snapshot = null;
    if (!old || old.view !== view) return;
    const date = root.querySelector('.priorities .task-check')?.dataset.editDate || '';
    if (date !== old.date) return;
    const calm = reduced();

    root.querySelectorAll('.priorities .task[data-slot]').forEach(task => {
      const was = old.tasks.get(task.dataset.slot);
      if (was === false && task.classList.contains('is-complete')) flag(task, 'just-done');
    });

    const bar = root.querySelector('.daily-progress .progress-track > span');
    const now = widthOf(bar);
    if (bar && old.progress && now !== old.progress && !calm) play(bar, [{ width: old.progress }, { width: now }], { duration: 420 });

    root.querySelectorAll('.score-bar[data-score-id]').forEach(scoreBar => {
      const prev = old.scores.get(scoreBar.dataset.scoreId + '|' + scoreBar.dataset.date);
      if (!prev) return;
      const p = scoreBar.classList.contains('empty') ? '0%' : scoreBar.style.getPropertyValue('--p');
      const box = scoreBar.parentElement?.querySelector('.score-value');
      if (prev.saved !== (scoreBar.dataset.saved ?? '') && scoreBar.dataset.saved) { flag(box, 'just-scored'); flag(scoreBar, 'just-scored'); }
      if (prev.p === p || calm) return;
      play(scoreBar.querySelector('.score-fill'), [{ width: prev.p }, { width: p }], { duration: 320 });
      play(scoreBar.querySelector('.score-knob'), [{ left: prev.p }, { left: p }], { duration: 320 });
    });

    root.querySelectorAll('[data-pop]').forEach(el => {
      const prev = old.counters.get(el.dataset.pop);
      if (prev !== undefined && prev !== textOf(el)) flag(el, 'just-changed');
    });

    const editor = root.querySelector('.day-editor');
    if (editor?.classList.contains('all-done') && !old.allDone) flag(root.querySelector('.end-day'), 'just-invited');
  }

  // Chuyển màn: mờ dần rất ngắn, thanh điều hướng giữ yên và vệt chọn trượt sang mục mới.
  // Bỏ qua khi đang có hộp thoại, khi máy bật Giảm chuyển động, khi chạy kiểm thử tự động
  // (để các bài kiểm thử bấm ngay không bị lớp chuyển cảnh che), hoặc khi trình duyệt chưa hỗ trợ.
  function transition(update) {
    const supported = typeof document.startViewTransition === 'function';
    if (!supported || reduced() || window.navigator.webdriver || document.querySelector('dialog[open]')) { update(); return; }
    try {
      document.documentElement.classList.add('vt-nav');
      const vt = document.startViewTransition(update);
      vt.finished.finally(() => document.documentElement.classList.remove('vt-nav'));
    } catch { document.documentElement.classList.remove('vt-nav'); update(); }
  }

  return { before, after, transition, flag };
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
