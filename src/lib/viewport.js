// Some Safari versions ignore viewport zoom limits for accessibility. Cancel only
// WebKit's page-scale gestures as a fallback; never cancel touchstart/move/end,
// double-click, wheel, selection, keyboard events or iOS system magnification.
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
  let restingHeight = viewport.height;
  let width = viewport.width;
  let keyboard = false;
  let frame = 0;
  let lastEditor = -Infinity;
  const isEditor = element => element?.matches('textarea:not([readonly]), input:not([readonly]):not([type=button]):not([type=checkbox]):not([type=radio]):not([type=date]):not([type=time]), [contenteditable=true]');

  function update() {
    frame = 0;
    if (!mobile.matches) {
      root.removeAttribute('data-nav-viewport');
      root.removeAttribute('data-nav-keyboard');
      root.style.removeProperty('--nav-viewport-bottom');
      return;
    }
    if (viewport.height <= 0 || viewport.width <= 0 || root.clientHeight <= 0) return;
    const editor = isEditor(document.activeElement);
    if (Math.abs(width - viewport.width) > 30 && viewport.scale === 1) {
      width = viewport.width;
      restingHeight = Math.max(viewport.height, root.clientHeight);
    }
    const baseline = Math.max(restingHeight, root.clientHeight);
    const editorJustClosed = window.performance.now() - lastEditor < 700;
    keyboard = Boolean((editor || keyboard || editorJustClosed) && baseline - viewport.height > Math.max(100, baseline * .16));
    if (!keyboard && !editor) restingHeight = viewport.height;
    root.toggleAttribute('data-nav-keyboard', keyboard);
    root.toggleAttribute('data-nav-viewport', viewport.scale === 1);
    // Anchor from the visible bottom instead of relying on bottom:0 during Safari's keyboard pan.
    const visibleBottom = Math.min(root.clientHeight, viewport.offsetTop + viewport.height);
    root.style.setProperty('--nav-viewport-bottom', `${Math.round(visibleBottom)}px`);
  }

  function schedule() {
    if (!frame) frame = window.requestAnimationFrame(update);
  }
  function focusChanged(event) {
    if (isEditor(event.target)) lastEditor = window.performance.now();
    schedule();
  }
  viewport.addEventListener('resize', () => {
    if (frame) window.cancelAnimationFrame(frame);
    update();
  }, { passive: true });
  viewport.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule, { passive: true });
  window.addEventListener('pageshow', schedule);
  document.addEventListener('focusin', focusChanged);
  document.addEventListener('focusout', focusChanged);
  update();
}

// Keep the document behind the idea editor at its original scroll position while
// the mobile keyboard pans the visual viewport independently of the layout viewport.
export function pinIdeaEditor(dialog) {
  const document = dialog.ownerDocument;
  const window = document.defaultView;
  const root = document.documentElement;
  const mobile = window.matchMedia('(max-width: 1023px)');
  const viewport = window.visualViewport;
  let cancelRestore;

  return () => {
    cancelRestore?.();
    if (!mobile.matches) return;
    const position = { left: window.scrollX, top: window.scrollY, behavior: 'instant' };
    const viewportHeight = viewport?.height;
    const opener = document.activeElement;
    root.style.setProperty('--idea-background-top', `${-position.top}px`);
    root.classList.add('idea-editor-open');
    dialog.classList.add('idea-editor-dialog');

    const updateViewport = () => {
      const keyboard = viewportHeight - viewport.height > 100;
      dialog.toggleAttribute('data-keyboard', keyboard);
      if (keyboard) {
        dialog.style.setProperty('--idea-viewport-height', `${viewport.height}px`);
        dialog.style.setProperty('--idea-viewport-top', `${viewport.offsetTop}px`);
      }
    };
    viewport?.addEventListener('resize', updateViewport);
    viewport?.addEventListener('scroll', updateViewport);

    dialog.addEventListener('close', () => {
      viewport?.removeEventListener('resize', updateViewport);
      viewport?.removeEventListener('scroll', updateViewport);
      root.classList.remove('idea-editor-open');
      root.style.removeProperty('--idea-background-top');
      dialog.classList.remove('idea-editor-dialog');
      dialog.removeAttribute('data-keyboard');
      dialog.style.removeProperty('--idea-viewport-height');
      dialog.style.removeProperty('--idea-viewport-top');
      if (opener?.isConnected) opener.focus({ preventScroll: true });
      window.scrollTo(position);

      // Safari can complete the keyboard dismissal after the dialog close event.
      if (!viewport || viewportHeight - viewport.height <= 100) return;
      const finish = () => {
        window.scrollTo(position);
        cancelRestore?.();
      };
      const onResize = () => { if (viewportHeight - viewport.height <= 100) finish(); };
      const timer = window.setTimeout(finish, 700);
      cancelRestore = () => {
        window.clearTimeout(timer);
        viewport.removeEventListener('resize', onResize);
        window.removeEventListener('pointerdown', cancelRestore);
        window.removeEventListener('wheel', cancelRestore);
        cancelRestore = undefined;
      };
      viewport.addEventListener('resize', onResize);
      window.addEventListener('pointerdown', cancelRestore, { once: true });
      window.addEventListener('wheel', cancelRestore, { once: true });
    }, { once: true });
  };
}
