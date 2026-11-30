export function installRoadmapDrag(document, move) {
  let drag;
  const window = document.defaultView;
  const rowSelector = '[data-roadmap-phase]';

  function markTarget() {
    if (!drag?.started) return;
    const rows = [...drag.row.parentElement.querySelectorAll(rowSelector)];
    const target = rows.find(row => drag.y < row.getBoundingClientRect().bottom) || rows.at(-1);
    if (target === drag.target) return;
    drag.target?.removeAttribute('data-drop-side');
    drag.target = target;
    if (target && target !== drag.row) {
      target.dataset.dropSide = rows.indexOf(target) > rows.indexOf(drag.row) ? 'after' : 'before';
    }
  }

  function autoscroll() {
    if (!drag?.started || !drag.row.isConnected) return;
    const mobile = window.matchMedia('(max-width: 1023px)').matches;
    const scroller = mobile ? drag.row.closest('main') : window;
    const { top, bottom } = mobile ? scroller.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
    const margin = 65;
    const distance = drag.y < top + margin ? drag.y - top - margin : Math.max(0, drag.y - bottom + margin);
    if (distance) scroller.scrollBy({ top: Math.max(-20, Math.min(20, distance / 4)), behavior: 'instant' });
    markTarget();
    drag.frame = window.requestAnimationFrame(autoscroll);
  }

  function finish(event, drop) {
    if (!drag || event.pointerId !== drag.pointer) return;
    const current = drag;
    drag = undefined;
    window.cancelAnimationFrame(current.frame);
    current.row.removeAttribute('data-dragging');
    current.target?.removeAttribute('data-drop-side');
    if (current.handle.hasPointerCapture(current.pointer)) current.handle.releasePointerCapture(current.pointer);
    if (drop && current.row.isConnected && current.target && current.target !== current.row) {
      move(current.row.dataset.roadmapPhase, current.target.dataset.roadmapPhase);
    }
  }

  document.addEventListener('keydown', event => {
    const handle = event.target.closest('[data-phase-grip]');
    if (!handle || drag || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const row = handle.closest(rowSelector);
    const target = event.key === 'ArrowUp' ? row.previousElementSibling : row.nextElementSibling;
    if (target) move(row.dataset.roadmapPhase, target.dataset.roadmapPhase);
  });
  document.addEventListener('contextmenu', event => {
    if (event.target.closest('[data-phase-grip]')) event.preventDefault();
  });

  document.addEventListener('pointerdown', event => {
    const handle = event.target.closest('[data-phase-grip]');
    if (!handle || drag || event.button !== 0) return;
    const row = handle.closest(rowSelector);
    if (!row) return;
    drag = { handle, row, pointer: event.pointerId, anchor: event.clientY, y: event.clientY };
    handle.setPointerCapture(event.pointerId);
  });
  document.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.pointer) return;
    if (!drag.row.isConnected) return finish(event, false);
    drag.y = event.clientY;
    if (!drag.started && Math.abs(drag.y - drag.anchor) >= 7) {
      drag.started = true;
      drag.row.dataset.dragging = '';
      autoscroll();
    }
    markTarget();
  });
  document.addEventListener('pointerup', event => finish(event, true));
  document.addEventListener('pointercancel', event => finish(event, false));
  document.addEventListener('lostpointercapture', event => finish(event, false));
}
