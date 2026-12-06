// Touch + mouse drag-and-drop for TepuQ Kata letter tiles, with magnetic snap
// to the correct slot.
//
// The tile is positioned with left/top (container-relative px). During a drag
// we update left/top directly every pointermove, so there is never a transform
// offset to reconcile on release — no glitch, no revert. Only scale() is used
// for the drag-grow visual, which doesn't affect position math.
//
// Design notes (see ADR 0003):
// - Only the primary touch is tracked; multi-touch is ignored (toddler-safe).
// - A tile snaps into the nearest unfilled slot whose letter matches and whose
//   center is within settings.snapDistance.
// - On a free drop (no slot nearby) the tile stays where it was released.
// - preventDefault() stops scroll/zoom/context menus on tile touches.
// - Opt-in slide-to-grab (see ADR 0010): a press on empty space that slides
//   onto a tile picks up the first tile it touches — never a `placed` tile —
//   and from then on it is a normal drag.

import { findSnapSlot, distance, tileAtPoint } from './slots.js';

const DRAG_SCALE = 1.1;
// How far outside a tile a sliding finger may pass and still pick it up.
const SLIDE_GRAB_MARGIN = 8;
// One slide-to-grab session per slide area (see bindDrag's `slideGrab` opt).
const slideSessions = new WeakMap();

// Bind drag handling onto a tile element.
//   getSlots() -> [{index, letter, center:{x,y}, filled}], the live slot list.
//   snapDistance() -> number, the current snap threshold in px.
//   onSnap(tileIndex, slotIndex) and onReject(tileIndex) -> game callbacks.
//   slideGrab: when true, a press on empty space inside the slide area that
//     slides onto this tile starts its drag (toddler fingers miss the tile).
//   slideArea: the element that arms slide-to-grab presses; defaults to
//     `container`. Tiles bound with the same area share one session.
// Returns a cleanup function.
export function bindDrag(tileEl, opts) {
  const { container, getSlots, snapDistance, onSnap, onReject, slideGrab = false } = opts;
  let active = false;
  let pointerId = null;
  // Pointer offset from the tile's top-left at grab time, so the tile follows
  // the finger naturally without jumping to center on the cursor.
  let grabOffsetX = 0;
  let grabOffsetY = 0;
  let dragging = false;
  // Snapshot of the tile rect at grab time, for the movement threshold.
  let tileRectSnapshot = { left: 0, top: 0 };
  const slideArea = opts.slideArea || container;
  const session = slideGrab ? slideSessionFor(slideArea) : null;

  // Take the tile: track this pointer and remember where it landed on the
  // tile (also outside it, on a slide grab, so the tile does not jump under
  // the finger). Shared by the direct press and the slide-to-grab pickup.
  const startDrag = (e) => {
    if (active) return;
    if (pointerId !== null && e.pointerId !== pointerId) return;
    // One drag at a time per slide area: while another tile is being dragged,
    // a press on this tile does not start a second drag (toddler-safe).
    if (session && session.activeTile && session.activeTile !== tileEl) return;
    active = true;
    pointerId = e.pointerId;
    dragging = false;
    // Where on the tile did the finger/cursor land?
    const tileRect = tileEl.getBoundingClientRect();
    grabOffsetX = e.clientX - tileRect.left;
    grabOffsetY = e.clientY - tileRect.top;
    try { tileEl.setPointerCapture?.(e.pointerId); } catch {}
    tileEl.style.zIndex = '50';
    if (session) session.activeTile = tileEl;
    if (e.cancelable) e.preventDefault();
  };

  // Snapshot the tile rect, then start the drag — the entry point for both a
  // direct press and a slide-to-grab pickup.
  const beginAt = (e) => {
    const r = tileEl.getBoundingClientRect();
    tileRectSnapshot = { left: r.left, top: r.top };
    startDrag(e);
  };

  // A direct press on the tile itself. The mouse-button guard only runs here:
  // a slide-to-grab start (a pointermove) reports a different `button` value,
  // and the session already checked the button on its pointerdown.
  const onPointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    beginAt(e);
  };

  const onPointerMove = (e) => {
    if (!active || e.pointerId !== pointerId) return;
    if (e.cancelable) e.preventDefault();
    const dx = e.clientX - (tileRectSnapshot.left + grabOffsetX);
    const dy = e.clientY - (tileRectSnapshot.top + grabOffsetY);
    if (!dragging && Math.hypot(dx, dy) > 4) {
      dragging = true;
      tileEl.classList.add('dragging');
    }
    if (dragging) {
      // Move the tile by updating left/top directly (container-relative).
      const cRect = container.getBoundingClientRect();
      const newLeft = e.clientX - cRect.left - grabOffsetX;
      const newTop = e.clientY - cRect.top - grabOffsetY;
      tileEl.style.left = `${newLeft}px`;
      tileEl.style.top = `${newTop}px`;
      tileEl.style.transform = `scale(${DRAG_SCALE})`;
    }
  };

  const onPointerUp = (e) => {
    if (!active || e.pointerId !== pointerId) return;
    active = false;
    pointerId = null;
    if (session && session.activeTile === tileEl) session.activeTile = null;
    if (e.cancelable) e.preventDefault();

    if (!dragging) {
      // A tap (no drag): clear any scale, leave the tile where it is.
      tileEl.style.transform = '';
      tileEl.style.zIndex = '';
      tileEl.classList.remove('dragging');
      return;
    }
    dragging = false;
    tileEl.classList.remove('dragging');
    tileEl.style.transform = ''; // clear the drag scale

    // The tile is already at the released position (left/top was updated live).
    // Now decide snap vs free-drop using its current center.
    const tileLetter = tileEl.dataset.letter;
    const tileRect = tileEl.getBoundingClientRect();
    const tileCenter = {
      x: tileRect.left + tileRect.width / 2,
      y: tileRect.top + tileRect.height / 2,
    };
    const snapIndex = findSnapSlot(tileLetter, tileCenter, getSlots(), snapDistance());
    if (snapIndex !== null) {
      onSnap(Number(tileEl.dataset.tileIndex), snapIndex);
    } else {
      onReject(Number(tileEl.dataset.tileIndex));
    }
  };

  // A direct press does not arm the session: the tile's own pointerdown
  // handler runs first and startDrag sets session.activeTile, so the
  // session's pointerdown listener (same bubbling event, one level up on the
  // slide area) sees a drag in progress and returns.
  tileEl.addEventListener('pointerdown', onPointerDown);
  const onContextMenu = (e) => e.preventDefault();
  tileEl.addEventListener('contextmenu', onContextMenu);

  // Track a started drag on window so a slide-grabbed tile keeps following
  // the finger even when the browser refuses pointer capture (the tile did
  // not receive the pointerdown).
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);

  if (session) session.tiles.set(tileEl, beginAt);

  return () => {
    tileEl.removeEventListener('pointerdown', onPointerDown);
    tileEl.removeEventListener('contextmenu', onContextMenu);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
    if (session) {
      session.tiles.delete(tileEl);
      if (session.activeTile === tileEl) session.activeTile = null;
      if (session.tiles.size === 0) {
        // Last tile gone: tear the session down with it.
        slideArea.removeEventListener('pointerdown', session.onPointerDown);
        window.removeEventListener('pointermove', session.onPointerMove);
        window.removeEventListener('pointerup', session.onPointerEnd);
        window.removeEventListener('pointercancel', session.onPointerEnd);
        slideSessions.delete(slideArea);
      }
    }
  };
}

// The slide-to-grab session of one slide area, created by the first tile that
// binds with slideGrab there. `tiles` maps each registered tile to the
// handler that starts its drag (beginAt).
function slideSessionFor(slideArea) {
  let session = slideSessions.get(slideArea);
  if (session) return session;
  session = { pointerId: null, armed: false, activeTile: null, tiles: new Map() };

  session.onPointerDown = (e) => {              // listener on slideArea
    session.armed = false;
    if (session.activeTile) return;             // single-touch: one drag at a time
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target.closest?.('button, a, input, select, textarea')) return;   // real controls keep their tap
    session.pointerId = e.pointerId;
    session.armed = true;
  };

  session.onPointerMove = (e) => {              // listener on window
    if (!session.armed || e.pointerId !== session.pointerId || session.activeTile) return;
    if (e.buttons === 0) { session.armed = false; return; }   // hover: the press is gone
    const tiles = [...session.tiles.keys()].filter((el) => !el.classList.contains('placed'));
    const boxes = tiles.map((el) => el.getBoundingClientRect());
    const index = tileAtPoint({ x: e.clientX, y: e.clientY }, boxes, SLIDE_GRAB_MARGIN);
    if (index === -1) return;
    session.armed = false;                      // the first tile touched is the only one
    session.tiles.get(tiles[index])(e);
  };

  session.onPointerEnd = (e) => {               // pointerup + pointercancel on window
    if (e.pointerId !== session.pointerId) return;
    session.armed = false;
    session.pointerId = null;
  };

  slideArea.addEventListener('pointerdown', session.onPointerDown);
  window.addEventListener('pointermove', session.onPointerMove);
  window.addEventListener('pointerup', session.onPointerEnd);
  window.addEventListener('pointercancel', session.onPointerEnd);
  slideSessions.set(slideArea, session);
  return session;
}

// Move a tile to a slot's center (container-relative coordinates). Updates
// left/top directly and clears transform so there is no position/transform
// mismatch to cause a revert or glitch.
export function snapToSlot(tileEl, slotCenter, containerRect) {
  const tileRect = tileEl.getBoundingClientRect();
  const targetLeft = slotCenter.x - tileRect.width / 2;
  const targetTop = slotCenter.y - tileRect.height / 2;
  tileEl.classList.add('snapped');
  tileEl.style.left = `${targetLeft}px`;
  tileEl.style.top = `${targetTop}px`;
  tileEl.style.transform = '';
  tileEl.style.zIndex = '';
}

export { distance };
