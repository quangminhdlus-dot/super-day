// Ba việc đầu là một khối, phần còn lại là một khối: dòng đầu và dòng cuối của mỗi khối được bo góc.
export function blockEdges(position, count) {
  return { 'data-block-start': position === 0 || position === 3, 'data-block-end': position === 2 || position === count - 1 };
}

export function installRoadmapDrag(document, move) {
  let drag;
  const window = document.defaultView;
  const rowSelector = '[data-roadmap-phase]';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const mobile = window.matchMedia('(max-width: 1023px)');
  const slide = { duration: 190, easing: 'cubic-bezier(.2, .7, .3, 1)' };

  function rowPositions(rows) {
    return new Map(rows.map(row => [row.dataset.roadmapPhase, row.getBoundingClientRect().top]));
  }

  function slideRows(rows, from) {
    if (reducedMotion.matches) return [];
    return rows.flatMap(row => {
      const offset = from.get(row.dataset.roadmapPhase) - row.getBoundingClientRect().top;
      return Math.abs(offset) > 0.5 ? [row.animate([
        { transform: `translateY(${offset}px)` }, { transform: 'none' },
      ], slide)] : [];
    });
  }

  function preview(current) {
    const { list, row, peers, y } = current;
    const top = list.getBoundingClientRect().top;
    // Compare with the layout positions, so in-flight animations cannot move the hit targets.
    const index = peers.filter(peer => y >= top + peer.offsetTop + peer.offsetHeight / 2).length;
    if (index === current.index) return;
    const before = rowPositions(peers);
    current.slides.forEach(animation => animation.cancel());
    const ordered = [...peers];
    ordered.splice(index, 0, row);
    ordered.forEach((phase, position) => {
      // Vạch "Còn lại" luôn đứng sau việc thứ ba, kể cả khi đang kéo.
      phase.style.order = position < 3 ? position : position + 1;
      place(phase, position, ordered.length);
    });
    const divider = list.querySelector('[data-roadmap-divider]');
    if (divider) divider.style.order = 3;
    current.index = index;
    current.slides = slideRows(peers, before);
  }

  function place(phase, position, count) {
    phase.toggleAttribute('data-priority', position < 3);
    for (const [name, on] of Object.entries(blockEdges(position, count))) phase.toggleAttribute(name, on);
    phase.querySelector('.roadmap-number').textContent = String(position + 1).padStart(2, '0');
  }

  function followPointer(current) {
    const { lift, bounds, x, y, startX, startY } = current;
    const dx = Math.max(-bounds.left, Math.min(window.innerWidth - bounds.right, x - startX));
    lift.style.transform = `translate3d(${dx}px, ${y - startY}px, 0)`;
  }

  function tick() {
    const current = drag;
    if (!current.row.isConnected) return finish(false);
    const { scroller, y } = current;
    const { top, bottom } = scroller === window ? { top: 0, bottom: window.innerHeight } : scroller.getBoundingClientRect();
    const margin = 65;
    const distance = y < top + margin ? y - top - margin : Math.max(0, y - bottom + margin);
    if (current.moved && distance) scroller.scrollBy({ top: Math.max(-20, Math.min(20, distance / 4)), behavior: 'instant' });
    followPointer(current);
    if (current.moved) preview(current);
    current.frame = window.requestAnimationFrame(tick);
  }

  function liftCard(current) {
    const { row } = current;
    const card = row.querySelector('.roadmap-card');
    // Finish any previous landing before measuring the card for a new gesture.
    card.getAnimations().forEach(animation => animation.cancel());
    const bounds = card.getBoundingClientRect();
    const lift = document.createElement('div');
    lift.className = 'roadmap-lift';
    lift.inert = true;
    lift.setAttribute('aria-hidden', 'true');
    Object.assign(lift.style, { left: `${bounds.left}px`, top: `${bounds.top}px`, width: `${bounds.width}px` });
    lift.append(card.cloneNode(true));
    document.body.append(lift);

    const list = row.parentElement;
    const rows = [...list.querySelectorAll(rowSelector)];
    const index = rows.indexOf(row);
    Object.assign(current, {
      list, rows, index, originalIndex: index, lift, bounds, slides: [],
      peers: rows.filter(phase => phase !== row), scroller: mobile.matches ? row.closest('main') : window,
    });
    list.dataset.roadmapPreview = '';
    row.dataset.dragging = '';
    tick();
  }

  function landCard(card, from) {
    if (!card || reducedMotion.matches) return;
    const to = card.getBoundingClientRect();
    const x = from.left - to.left, y = from.top - to.top;
    card.animate([
      { transform: `translate(${x}px, ${y}px) scale(${from.width / to.width}, ${from.height / to.height})`,
        transformOrigin: 'top left', boxShadow: 'var(--roadmap-lift-shadow)' },
      { offset: .8, transform: `translate(${-Math.sign(x) * Math.min(3, Math.abs(x) * .04)}px, ${-Math.sign(y) * Math.min(4, Math.abs(y) * .04)}px)`,
        transformOrigin: 'top left' },
      { transform: 'none', transformOrigin: 'top left', boxShadow: 'none' },
    ], { duration: 235, easing: 'cubic-bezier(.25, .65, .35, 1)' });
  }

  function finish(drop) {
    const current = drag;
    drag = undefined;
    const { handle, pointer, lift, row, list, rows } = current;
    window.clearTimeout(current.hold);
    if (current.touchId !== undefined) document.removeEventListener('touchmove', touchMove);
    if (pointer !== undefined && handle.hasPointerCapture(pointer)) handle.releasePointerCapture(pointer);
    if (!lift) return;
    window.cancelAnimationFrame(current.frame);

    const connected = row.isConnected;
    const from = connected ? lift.firstElementChild.getBoundingClientRect() : null;
    const before = connected ? rowPositions(current.peers) : null;
    lift.remove();
    current.slides.forEach(animation => animation.cancel());
    list.removeAttribute('data-roadmap-preview');
    row.removeAttribute('data-dragging');
    rows.forEach((phase, index) => {
      phase.style.removeProperty('order');
      place(phase, index, rows.length);
    });
    list.querySelector('[data-roadmap-divider]')?.style.removeProperty('order');
    if (!connected) return;

    const id = row.dataset.roadmapPhase;
    if (drop && current.index !== current.originalIndex) move(id, rows[current.index].dataset.roadmapPhase);

    const displayed = list.isConnected ? rows : [...document.querySelectorAll(rowSelector)];
    slideRows(displayed.filter(phase => phase.dataset.roadmapPhase !== id), before);
    landCard(displayed.find(phase => phase.dataset.roadmapPhase === id)?.querySelector('.roadmap-card'), from);
  }

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && drag) {
      event.preventDefault();
      finish(false);
      return;
    }
    const handle = event.target.closest('.roadmap-title-button');
    if (!handle || drag || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const row = handle.closest(rowSelector);
    const rows = [...row.parentElement.querySelectorAll(rowSelector)];
    const target = rows[rows.indexOf(row) + (event.key === 'ArrowUp' ? -1 : 1)];
    if (target) move(row.dataset.roadmapPhase, target.dataset.roadmapPhase);
  });
  // Gốc rễ lỗi 17/12/2026: trước đây chỉ khoảng trống của thẻ mới kéo được, còn tên giai đoạn (một nút) thì không.
  // Tên dài xuống hai, ba dòng phủ gần hết thẻ, nên giữ vào đâu cũng trúng chữ và iPhone chọn chữ thay vì kéo.
  // Nay giữ vào bất kỳ chỗ nào của dòng (số thứ tự, khoảng trống hay tên) đều nhấc thẻ; chạm nhẹ vào tên vẫn mở chi tiết.
  function grabCard(target) {
    const row = target.closest?.(rowSelector);
    if (!row) return null;
    if (target.closest('.roadmap-number')) return row.querySelector('.roadmap-card');
    const card = target.closest('.roadmap-card');
    const control = card && target.closest('button, a, input, select, textarea, summary, label, [contenteditable], [tabindex]');
    return card && (!control || control.classList.contains('roadmap-title-button')) ? card : null;
  }

  function start(handle, x, y, input) {
    drag = { handle, row: handle.closest(rowSelector), startX: x, startY: y, x, y, ...input };
  }

  function moveDrag(x, y) {
    drag.x = x;
    drag.y = y;
    if (Math.hypot(x - drag.startX, y - drag.startY) >= 8) drag.moved = true;
  }

  function dropAt(x, y) {
    if (drag.lift && drag.row.isConnected && drag.moved) {
      moveDrag(x, y);
      followPointer(drag);
      preview(drag);
    }
    finish(true);
  }

  document.addEventListener('contextmenu', event => {
    if (grabCard(event.target)) event.preventDefault();
  });

  document.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch' || drag || !event.isPrimary || event.button !== 0) return;
    const card = grabCard(event.target);
    if (!card) return;
    // Bắt con trỏ chỉ khi đã kéo thật, để cú bấm chuột vào tên vẫn là một cú bấm mở chi tiết.
    start(card, event.clientX, event.clientY, { pointer: event.pointerId });
  });
  document.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.pointer) return;
    if (!drag.row.isConnected) return finish(false);
    moveDrag(event.clientX, event.clientY);
    if (!drag.lift && drag.moved) {
      drag.handle.setPointerCapture(drag.pointer);
      liftCard(drag);
    }
  });
  document.addEventListener('pointerup', event => {
    if (event.pointerId === drag?.pointer) dropAt(event.clientX, event.clientY);
  });
  function cancelPointer(event) {
    if (event.pointerId === drag?.pointer) finish(false);
  }
  document.addEventListener('pointercancel', cancelPointer);
  document.addEventListener('lostpointercapture', cancelPointer);

  function touchMove(event) {
    const touch = [...event.changedTouches].find(touch => touch.identifier === drag?.touchId);
    if (!touch) return;
    if (!drag.row.isConnected) return finish(false);
    moveDrag(touch.clientX, touch.clientY);
    if (!drag.lift) {
      if (drag.moved) finish(false);
      return;
    }
    if (!event.cancelable) return finish(false);
    event.preventDefault();
  }

  document.addEventListener('touchstart', event => {
    if (event.touches.length !== 1) {
      if (drag?.touchId !== undefined) finish(false);
      return;
    }
    const card = grabCard(event.target);
    if (!card || drag) return;
    const touch = event.changedTouches[0];
    start(card, touch.clientX, touch.clientY, { touchId: touch.identifier });
    const current = drag;
    // Keep native scrolling until the finger has rested on the card.
    document.addEventListener('touchmove', touchMove, { passive: false });
    current.hold = window.setTimeout(() => {
      if (!current.row.isConnected) return finish(false);
      liftCard(current);
    }, 350);
  }, { passive: true });

  document.addEventListener('touchend', event => {
    const touch = [...event.changedTouches].find(touch => touch.identifier === drag?.touchId);
    if (!touch) return;
    // Đã nhấc thẻ thì thả tay không được tính là chạm vào tên (không mở chi tiết).
    if (drag.lift && event.cancelable) event.preventDefault();
    dropAt(touch.clientX, touch.clientY);
  }, { passive: false });
  document.addEventListener('touchcancel', event => {
    if ([...event.changedTouches].some(touch => touch.identifier === drag?.touchId)) finish(false);
  });
  window.addEventListener('blur', () => { if (drag) finish(false); });
}
