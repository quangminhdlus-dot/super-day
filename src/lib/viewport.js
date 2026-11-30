// Use the CSS viewport at rest. The smaller visual viewport is only used while
// editing, when Safari can pan it independently of the layout viewport.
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
  const isEditor = element => element?.matches('textarea:not([readonly]), input:not([readonly]):is([type=text], [type=search], [type=email], [type=password], [type=number], [type=tel], [type=url], :not([type])), [contenteditable=true]');
  let keyboard = false;
  let frame = 0;
  let focusRestore;
  let restingHeight = 0;
  let restingWidth = 0;

  function update() {
    frame = 0;
    const { height, width, offsetTop, scale } = viewport;
    const layoutHeight = root.clientHeight;
    const editor = isEditor(document.activeElement);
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
      root.style.setProperty('--keyboard-height', `${height}px`);
      root.style.setProperty('--keyboard-top', `${Math.max(0, offsetTop)}px`);
      if (editor && !document.activeElement.closest('dialog')) {
        const field = document.activeElement;
        const scroller = field.closest('main');
        if (scroller) {
          const visible = scroller.getBoundingClientRect();
          const bounds = field.getBoundingClientRect();
          if (bounds.top < visible.top || bounds.top + Math.min(bounds.height, 48) > visible.bottom) {
            scroller.scrollTop += bounds.top - visible.top;
          }
        }
      }
    } else {
      if (!editor && scale === 1 && height > 0) restingHeight = layoutHeight;
      root.style.removeProperty('--keyboard-height');
      root.style.removeProperty('--keyboard-top');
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
  document.addEventListener('focusin', () => { window.clearTimeout(focusRestore); schedule(); });
  document.addEventListener('focusout', () => {
    window.clearTimeout(focusRestore);
    // Some WKWebView versions leave the final keyboard rectangle reported after blur.
    focusRestore = window.setTimeout(restored, 500);
    schedule();
  });
  update();
}
