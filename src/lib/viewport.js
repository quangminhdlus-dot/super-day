// Bàn phím trên iPhone (sửa 14/12/2026, anh báo giao diện nhảy lên xuống khi gõ).
//
// Gốc rễ của lần nhảy cũ: khi bàn phím bật, Safari tự đẩy khung nhìn (visualViewport.offsetTop)
// để lộ ô đang gõ. Lớp cũ lại kéo cả trang xuống theo offsetTop (bù mất cú đẩy của Safari), rồi
// cuộn ô nhập lên sát mép trên. Hai bên chỉnh ngược nhau theo từng khung hình nên chữ chạy lên,
// chạy xuống. Từ nay lớp này không chống lại Safari nữa:
// 1. Ngay lúc chạm vào ô (trước khi bàn phím trượt lên), cuộn vừa đủ để ô nằm trên vùng bàn phím
//    sẽ che, dựa vào chiều cao bàn phím lần trước. Ô đã thấy rõ thì Safari không cần đẩy khung nhìn.
// 2. Khi bàn phím đã bật, trang giữ nguyên mép trên, chỉ co mép dưới tới đỉnh bàn phím. Safari có
//    đẩy khung nhìn thì nội dung đi theo đúng cách Safari làm, không có lần kéo ngược nào.
// 3. Chỉ chỉnh một lần, vừa đủ, sau khi bàn phím đứng yên, và chỉ khi ô vẫn bị che.
const KEYBOARD_KEY = 'super-day:keyboard-height';

export function installViewportGuard(document) {
  const preventPageZoom = event => { if (event.cancelable) event.preventDefault(); };
  for (const name of ['gesturestart', 'gesturechange']) {
    document.addEventListener(name, preventPageZoom, { passive: false });
  }
  const window = document.defaultView;
  const viewport = window?.visualViewport;
  if (!viewport) return;
  const root = document.documentElement;
  const mobile = window.matchMedia('(max-width: 1023px)');
  const touch = window.matchMedia('(pointer: coarse)');
  const isEditor = element => element?.matches?.('textarea:not([readonly]), input:not([readonly]):is([type=text], [type=search], [type=email], [type=password], [type=number], [type=tel], [type=url], :not([type])), [contenteditable=true]');
  const pageEditor = element => isEditor(element) && !element.closest('dialog') && element.closest('main');
  let keyboard = false;
  let frame = 0;
  let focusRestore;
  let settle;
  let revealed = null;
  let restingHeight = 0;
  let restingWidth = 0;
  let remembered = Number(read()) || 0;

  function read() { try { return window.localStorage?.getItem(KEYBOARD_KEY); } catch { return null; } }
  function remember(height) {
    if (height < 120 || Math.abs(height - remembered) < 8) return;
    remembered = Math.round(height);
    try { window.localStorage?.setItem(KEYBOARD_KEY, String(remembered)); } catch { /* Không lưu được thì lần sau ước lượng. */ }
  }

  // Cuộn vùng cuộn chính vừa đủ để phần đầu ô nhập nằm trong [top, bottom] (tọa độ khung bố cục).
  function reveal(field, top, bottom) {
    const scroller = field.closest('main');
    if (!scroller) return;
    const box = scroller.getBoundingClientRect();
    const visibleTop = Math.max(box.top, top) + 8;
    const visibleBottom = Math.min(box.bottom, bottom) - 16;
    if (visibleBottom - visibleTop < 60) return;
    const bounds = field.getBoundingClientRect();
    const needed = bounds.top + Math.min(bounds.height, 64);
    let delta = 0;
    if (needed > visibleBottom) delta = Math.min(needed - visibleBottom, bounds.top - visibleTop);
    else if (bounds.bottom < visibleTop + 40) delta = bounds.top - visibleTop;
    if (Math.abs(delta) >= 2) scroller.scrollTop += delta;
  }

  // Bước 1: chạm vào ô thì đặt ô lên trên vùng bàn phím sắp che, trước khi bàn phím trượt lên.
  function prepare(field) {
    if (keyboard || !mobile.matches || !touch.matches || viewport.scale !== 1) return;
    const height = window.innerHeight || root.clientHeight;
    const predicted = remembered || Math.round(height * .45);
    // Thêm chỗ trống cuối vùng cuộn (nằm dưới bàn phím) để ô ở cuối trang cũng cuộn lên được.
    root.style.setProperty('--keyboard-room', `${predicted}px`);
    root.toggleAttribute('data-keyboard-room', true);
    reveal(field, 0, height - predicted);
  }

  function update() {
    frame = 0;
    const { height, width, offsetTop, scale } = viewport;
    const layoutHeight = root.clientHeight;
    const active = document.activeElement;
    const editor = isEditor(active);
    if (Math.abs(width - restingWidth) > 30 && scale === 1) {
      restingWidth = width;
      restingHeight = layoutHeight;
      keyboard = false;
    }
    const baseline = Math.max(restingHeight, layoutHeight);
    keyboard = Boolean(mobile.matches && scale === 1 && height > 0 &&
      (editor || keyboard) && baseline - height > Math.max(100, baseline * .16));
    root.toggleAttribute('data-nav-keyboard', keyboard);
    if (keyboard) {
      const top = Math.max(0, offsetTop);
      root.style.setProperty('--keyboard-height', `${height}px`);
      root.style.setProperty('--keyboard-top', `${top}px`);
      root.style.setProperty('--keyboard-bottom', `${top + height}px`);
      // Bước 3: đợi bàn phím đứng yên rồi mới xem ô còn bị che không, mỗi lần chạm chỉ một lần.
      window.clearTimeout(settle);
      settle = window.setTimeout(() => {
        if (!keyboard) return;
        remember(baseline - viewport.height);
        const field = document.activeElement;
        if (!pageEditor(field) || revealed === field) return;
        revealed = field;
        const visibleTop = Math.max(0, viewport.offsetTop);
        reveal(field, visibleTop, visibleTop + viewport.height);
      }, 220);
    } else {
      window.clearTimeout(settle);
      if (!editor && scale === 1 && height > 0) restingHeight = layoutHeight;
      if (!editor) root.toggleAttribute('data-keyboard-room', false);
      root.style.removeProperty('--keyboard-height');
      root.style.removeProperty('--keyboard-top');
      root.style.removeProperty('--keyboard-bottom');
    }
  }

  function schedule() {
    if (!frame) frame = window.requestAnimationFrame(update);
  }
  function restored() {
    if (!isEditor(document.activeElement)) keyboard = false;
    schedule();
  }
  viewport.addEventListener('resize', schedule, { passive: true });
  viewport.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule, { passive: true });
  window.addEventListener('pageshow', restored);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) restored(); });
  document.addEventListener('focusin', event => {
    window.clearTimeout(focusRestore);
    if (pageEditor(event.target)) {
      if (revealed !== event.target) revealed = null;
      prepare(event.target);
    }
    schedule();
  });
  document.addEventListener('focusout', () => {
    window.clearTimeout(focusRestore);
    // Some WKWebView versions leave the final keyboard rectangle reported after blur.
    focusRestore = window.setTimeout(() => { revealed = null; restored(); }, 500);
    schedule();
  });
  update();
}
