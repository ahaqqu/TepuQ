// Touch + keyboard/pointer input for TepuQ Gambar.
// bindGameInput() attaches the handlers and returns a cleanup function that
// must be called when leaving the game so the listeners do not keep firing on
// the Game Picker.

import { handleSuccess } from './logic.js';
import { hintCard } from './effects.js';
import { backToGamePicker, getCurrentMode, getAppState } from './mode-manager.js';
import { playTryAgainSfx } from '../speech.js';
import { enterKioskMode, leaveKioskMode } from '../kiosk-mode.js';

// Keep the cleanup closure at module scope so bindGameInput/unbindGameInput
// can remove the listeners.
let cleanup = null;

const isAdmin = () => document.body.classList.contains('admin');

function isEmptyStateVisible() {
  const emptyState = document.getElementById('emptyState');
  return !!emptyState && !emptyState.classList.contains('hidden');
}

// One act path shared by touch and pointer: find the target card, wobble on a
// Target miss, otherwise let logic.js advance.
function actAtPoint(source, point, hitTarget) {
  const appState = getAppState();
  if (!appState) return;
  const card = document.querySelector('.card-pop.target-card');
  const isCard = hitTarget === card || card?.contains(hitTarget);
  if (getCurrentMode() === 'target' && !isCard) {
    // Missed the target: wobble the card and play the encouraging "boing"
    // (debounced in speech.js so the pointer + touch paths don't double it).
    hintCard(card);
    playTryAgainSfx();
    return;
  }
  handleSuccess(source, appState.objects, appState.settings, document.getElementById('particles'), null, point);
}

export function bindGameInput() {
  if (cleanup) cleanup();

  // Kiosk mode (src/kiosk-mode.js) is what makes TepuQ Bebas and TepuQ
  // Target hard to leave by accident: the long-press corner, Escape, the
  // blocked browser shortcuts, the close/refresh prompt and the full screen.
  // TepuQ Balon plays with the very same code. Everything bound below is
  // TepuQ Gambar's own play input.
  enterKioskMode({ onBack: backToGamePicker, isEmpty: isEmptyStateVisible });

  document.addEventListener('keydown', onKeyDown, { passive: false });
  document.addEventListener('pointerdown', onPointerDown, { passive: false });
  document.addEventListener('touchstart', onTouchStart, { passive: false });
  const cursorCleanup = initCursorAutoHide();

  cleanup = () => {
    document.removeEventListener('keydown', onKeyDown, { passive: false });
    document.removeEventListener('pointerdown', onPointerDown, { passive: false });
    document.removeEventListener('touchstart', onTouchStart, { passive: false });
    leaveKioskMode();
    cursorCleanup();
    cleanup = null;
  };

  return cleanup;
}

export function unbindGameInput() {
  cleanup?.();
}

const CURSOR_IDLE_MS = 3000;
let cursorHideTimer = null;

function initCursorAutoHide() {
  const wake = () => {
    if (isAdmin()) return;
    document.body.classList.remove('cursor-idle');
    if (cursorHideTimer) clearTimeout(cursorHideTimer);
    if (getCurrentMode() === null) return;
    cursorHideTimer = setTimeout(() => document.body.classList.add('cursor-idle'), CURSOR_IDLE_MS);
  };
  document.addEventListener('pointermove', wake, { passive: true });
  document.addEventListener('pointerdown', wake, { passive: true });
  document.addEventListener('keydown', wake, { passive: true });

  return () => {
    document.removeEventListener('pointermove', wake, { passive: true });
    document.removeEventListener('pointerdown', wake, { passive: true });
    document.removeEventListener('keydown', wake, { passive: true });
    if (cursorHideTimer) clearTimeout(cursorHideTimer);
    cursorHideTimer = null;
  };
}

function onKeyDown(e) {
  if (isAdmin()) return;

  const target = e.target;
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
    return;
  }

  // Escape and the blocked browser shortcuts never reach here: kiosk mode
  // takes them on the way down (src/kiosk-mode.js).

  // While the empty state is shown nothing is playing, and its Admin link
  // must keep Enter and Space (the same guard as the touch handlers).
  if (isEmptyStateVisible()) return;

  e.preventDefault();
  const appState = getAppState();
  if (!appState) return;
  handleSuccess('keyboard', appState.objects, appState.settings, document.getElementById('particles'), e.key);
}

function onTouchStart(e) {
  if (isAdmin()) return;
  if (e.target instanceof Element && e.target.closest('#backTrigger')) return;

  const target = e.target;
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
    return;
  }

  // The empty state's Admin link must keep its native tap, so gameplay touches
  // only start once the empty state is gone.
  if (isEmptyStateVisible()) return;

  e.preventDefault();
  const touch = e.touches[0] || e.changedTouches[0];
  const point = touch ? { x: touch.clientX, y: touch.clientY } : null;
  actAtPoint('touch', point, target);
}

function onPointerDown(e) {
  if (isAdmin()) return;
  if (e.target instanceof Element && e.target.closest('#backTrigger')) return;

  if (isEmptyStateVisible()) return;

  // Touch and pen input is owned by the touch handlers; the pointer path is
  // for the mouse only, so one finger tap acts exactly once instead of
  // relying on the debounce to swallow the second call.
  if (e.pointerType !== 'mouse') return;

  e.preventDefault();
  actAtPoint('pointer', { x: e.clientX, y: e.clientY }, e.target);
}
