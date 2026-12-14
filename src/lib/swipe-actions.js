// Swipe a card from right to left on a touch screen to reveal its action buttons,
// like the Mail app on iPhone. Mouse users see the same buttons on hover (CSS only).
export function installSwipeActions(document) {
  const window = document.defaultView;
  let open;
  let gesture;
  // After a swipe, or a tap that only closed a card, the browser may still send a click: ignore that one.
  let swallowClickUntil = 0;

  const content = row => row.querySelector(':scope > .swipe-content');
  const actionsWidth = row => row.querySelector(':scope > .swipe-actions')?.offsetWidth || 0;

  function place(row, x, animate) {
    const card = content(row);
    if (!card) return;
    card.style.transition = animate ? '' : 'none';
    card.style.transform = x ? `translateX(${x}px)` : '';
    // Hai nút hiện dần theo độ vuốt (0 là đóng, 1 là mở hết).
    const width = actionsWidth(row);
    if (width) row.style.setProperty('--reveal', Math.max(0, Math.min(1, -x / width)).toFixed(3));
  }

  function close(row = open, animate = true) {
    if (!row) return;
    if (row.isConnected) place(row, 0, animate);
    row.removeAttribute('data-swipe-open');
    if (open === row) open = undefined;
  }

  function reveal(row) {
    if (open && open !== row) close(open);
    open = row;
    row.dataset.swipeOpen = '';
    place(row, -actionsWidth(row), true);
  }

  document.addEventListener('touchstart', event => {
    swallowClickUntil = 0;
    if (open && !open.isConnected) open = undefined;
    if (event.touches.length !== 1) { gesture = undefined; return; }
    const target = event.target;
    const row = target.closest?.('[data-swipe]');
    const onActions = target.closest?.('.swipe-actions');
    if (open && row !== open && !onActions) {
      // A tap anywhere else only closes the open card, like iPhone lists.
      close(open);
      swallowClickUntil = Date.now() + 450;
      gesture = undefined;
      return;
    }
    if (!row || onActions) { gesture = undefined; return; }
    const touch = event.changedTouches[0];
    const base = row === open ? -actionsWidth(row) : 0;
    gesture = { row, id: touch.identifier, x: touch.clientX, y: touch.clientY, base, offset: base, axis: '', lastX: touch.clientX, lastT: window.performance.now(), velocity: 0 };
  }, { passive: true });

  document.addEventListener('touchmove', event => {
    if (!gesture) return;
    const touch = [...event.changedTouches].find(item => item.identifier === gesture.id);
    if (!touch) return;
    // A phase lifted with a long press is being reordered: leave the gesture to the drag.
    if (document.querySelector('.roadmap-lift')) { gesture.row.removeAttribute('data-swiping'); close(gesture.row, false); gesture = undefined; return; }
    const dx = touch.clientX - gesture.x, dy = touch.clientY - gesture.y;
    if (!gesture.axis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dx) <= Math.abs(dy)) { gesture = undefined; return; }
      gesture.axis = 'x';
      gesture.row.dataset.swiping = '';
      gesture.width = actionsWidth(gesture.row);
    }
    if (event.cancelable) event.preventDefault();
    // Vận tốc vuốt (điểm ảnh mỗi mili giây), để cú vuốt nhanh mà ngắn vẫn mở hoặc đóng được.
    const now = window.performance.now(), dt = now - gesture.lastT;
    if (dt > 0) { gesture.velocity = (touch.clientX - gesture.lastX) / dt; gesture.lastX = touch.clientX; gesture.lastT = now; }
    const raw = gesture.base + dx;
    // Resist a little past both ends instead of stopping dead.
    gesture.offset = raw > 0 ? raw / 4 : raw < -gesture.width ? -gesture.width + (raw + gesture.width) / 4 : raw;
    place(gesture.row, Math.min(0, gesture.offset), false);
  }, { passive: false });

  function end(event) {
    if (!gesture) return;
    if (![...event.changedTouches].some(item => item.identifier === gesture.id)) return;
    const { row, axis, offset, base, velocity } = gesture;
    const width = gesture.width || actionsWidth(row);
    gesture = undefined;
    row.removeAttribute('data-swiping');
    if (!axis) {
      // Tapping the open card closes it instead of opening the card.
      if (row === open) { close(row); swallowClickUntil = Date.now() + 450; }
      return;
    }
    swallowClickUntil = Date.now() + 450;
    const step = Math.min(48, width / 3);
    const flick = Math.abs(velocity) > .11 ? Math.sign(velocity) : 0;
    if (event.type === 'touchend' && (flick < 0 || (!flick && offset < (base ? -width + step : -step)))) reveal(row);
    else close(row);
  }
  document.addEventListener('touchend', end);
  document.addEventListener('touchcancel', end);

  document.addEventListener('click', event => {
    if (Date.now() > swallowClickUntil || event.target.closest?.('.swipe-actions')) return;
    swallowClickUntil = 0;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  // Pressing an action closes the card; the list re-renders right after.
  document.addEventListener('click', event => {
    if (open && event.target.closest?.('.swipe-actions') && open.contains(event.target)) close(open, false);
  });

  document.addEventListener('scroll', () => { if (open && !gesture) close(open); }, { capture: true, passive: true });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && open) close(open); });

  return { close: () => close(open, false) };
}
