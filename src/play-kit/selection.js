// Release-based, single-finger selection for the play-kit games — the same two
// toddler rules as TepuQ Cari (src/cari-game/selection.js): the game is told
// where a finger LIFTED, so a finger may start on empty space and slide onto a
// target, and only when that finger was the only one on the screen. Nothing
// here calls preventDefault(), so native clicks (the back and replay buttons)
// keep working on mobile.

import { createCariSelectionTracker } from '../cari-game/selection.js';

// Binds pointer listeners on `stage` (presses) and window (releases, so a
// finger lifted past the stage edge still resolves). `onLift(element, event)`
// receives the element under the finger at the lift point. Returns unbind().
export function bindLiftSelection(stage, onLift) {
  const selection = createCariSelectionTracker();

  const onPointerDown = (e) => {
    // Same guard as the drag engine: only the left mouse button counts.
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    selection.down(e.pointerId);
  };

  const onPointerUp = (e) => {
    if (!selection.up(e.pointerId)) return;
    // Where the finger LIFTED decides, so a finger that slid onto a target
    // from empty space still finds it.
    const el = document.elementFromPoint(e.clientX, e.clientY);
    onLift(el, e);
  };

  const onPointerCancel = (e) => selection.cancel(e.pointerId);

  stage.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerCancel);

  return () => {
    stage.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerCancel);
    selection.reset();
  };
}
