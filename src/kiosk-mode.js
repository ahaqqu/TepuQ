// Kiosk mode: a game that is hard to leave by accident ("mode anti-senggol").
// One implementation shared by every game that plays this way — TepuQ Bebas,
// TepuQ Target and TepuQ Balon — so all of them feel exactly the same:
//
//   - there is no menu button. The only ways out are the long-press corner in
//     the top left (#backTrigger, held 1.5 s) and the Escape key; pressing M
//     shows the hint (#backHint);
//   - browser shortcuts a small hand could hit (Tab, the F keys, Ctrl/Alt/Meta
//     combinations) are blocked with a toast;
//   - closing or refreshing the page asks first;
//   - no context menu, no dragging, no wheel scrolling, no pinch zoom;
//   - goKioskFullscreen() asks for the whole screen once play begins, so the
//     address bar and tabs are out of reach, and leaving full screen is itself
//     a way back.
//
// Usage — a game's own play input, rendering and CSS stay its own:
//
//   enterKioskMode({ onBack, isEmpty }); // when the game starts
//   goKioskFullscreen();                 // when play begins, in the tap that started it
//   leaveKioskMode();                    // when the game is torn down
//
//   onBack   where the corner, Escape and leaving full screen all lead. Two of
//            them can land for one exit (the corner leaves full screen first),
//            so it must be safe to call twice.
//   isEmpty  true while the game has nothing to play (its "no photos" note).
//            Then the keyboard is free and the page closes without asking, so
//            the parent can still follow the note's Admin link.
//
// A game in kiosk mode draws no button in the corner's place, and its stage
// must sit below #backTrigger (z-index 25, src/styles/gameplay.css) so the
// corner stays on top.

import {
  enterFullscreen, exitFullscreen, onFullscreenChange, unlockPointer, warnIfKioskBlocked,
} from './gambar-game/fullscreen.js';

// How long the corner must be held before it lets the player out.
export const CORNER_PRESS_MS = 1500;
const CORNER_LIGHT_MS = 250; // the corner lights up this far into the hold
const HINT_MS = 2000;        // how long the M-key hint stays visible

const isAdmin = () => document.body.classList.contains('admin');

let teardown = null; // undoes everything the running kiosk mode bound

export function enterKioskMode({ onBack, isEmpty = () => false } = {}) {
  leaveKioskMode();
  warnIfFullscreenIsBlockedOnce();

  const trigger = document.getElementById('backTrigger');
  const hint = document.getElementById('backHint');
  // The corner only takes touches while a game in kiosk mode listens to it
  // (see #backTrigger in gameplay.css); on the Game Picker it lets taps
  // through to the buttons.
  trigger.classList.add('armed');

  // ---- The long-press corner ---------------------------------------------
  let pressTimer = null;
  let lightTimer = null;
  let buzzTimer = null;
  let hintTimer = null;
  let activeTouchId = null;

  const showHint = () => {
    hint.classList.add('show');
    if (hintTimer) clearTimeout(hintTimer);
    hintTimer = setTimeout(() => hint.classList.remove('show'), HINT_MS);
  };

  const finish = () => {
    pressTimer = null;
    trigger.classList.remove('back-active');
    if (buzzTimer) clearTimeout(buzzTimer);
    buzzTimer = null;
    if (lightTimer) clearTimeout(lightTimer);
    lightTimer = null;
    unlockPointer();
    exitFullscreen().finally(onBack);
  };

  const start = (e) => {
    e.preventDefault();
    if (pressTimer) return;

    if (e.type === 'touchstart') {
      activeTouchId = e.changedTouches[0]?.identifier ?? null;
    } else {
      activeTouchId = null;
    }

    pressTimer = setTimeout(() => {
      pressTimer = null;
      if (navigator.vibrate) navigator.vibrate(80);
      finish();
    }, CORNER_PRESS_MS);

    lightTimer = setTimeout(() => {
      lightTimer = null;
      trigger.classList.add('back-active');
    }, CORNER_LIGHT_MS);

    buzzTimer = setTimeout(() => {
      buzzTimer = null;
      if (navigator.vibrate) navigator.vibrate(40);
    }, CORNER_PRESS_MS - 120);
  };

  const cancel = (e) => {
    if (e?.type === 'touchend' || e?.type === 'touchcancel') {
      const touch = e.changedTouches[0];
      if (activeTouchId !== null && touch && touch.identifier !== activeTouchId) {
        return;
      }
      activeTouchId = null;
    }

    if (pressTimer) {
      clearTimeout(pressTimer);
      pressTimer = null;
    }
    if (buzzTimer) {
      clearTimeout(buzzTimer);
      buzzTimer = null;
    }
    if (lightTimer) {
      clearTimeout(lightTimer);
      lightTimer = null;
    }
    trigger.classList.remove('back-active');
  };

  // ---- Keys, page unload and browser gestures ------------------------------
  function isTypingTarget(target) {
    return !!target && (
      target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT' || target.isContentEditable
    );
  }

  // Browser shortcuts a small hand could press by accident.
  function isBlockedKey(e) {
    if (e.ctrlKey || e.metaKey) return true;
    if (e.altKey) return true;

    const key = e.key;
    if (key === 'F1' || key === 'F2' || key === 'F3' || key === 'F4' || key === 'F5' ||
        key === 'F6' || key === 'F7' || key === 'F8' || key === 'F9' || key === 'F10' ||
        key === 'F11' || key === 'F12') return true;
    if (key === 'Tab') return true;
    return false;
  }

  // Listened to on the way DOWN (window, capture), so Escape and the blocked
  // shortcuts are handled before any game's own key handler sees them,
  // whatever order the listeners were bound in.
  function onKeyDown(e) {
    if (isAdmin()) return;
    if (isTypingTarget(e.target)) return;

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onBack();
      return;
    }

    if (e.key === 'm' || e.key === 'M') {
      e.preventDefault();
      showHint();
      return;
    }

    // While the game has nothing to play, its "no photos" note must keep
    // Enter, Space and Tab for the Admin link.
    if (isEmpty()) return;

    if (isBlockedKey(e)) {
      e.preventDefault();
      e.stopPropagation();
      showBlockedToast();
    }
  }

  function onBeforeUnload(e) {
    if (isAdmin() || isEmpty()) return;
    e.preventDefault();
    e.returnValue = '';
  }

  function onContextMenu(e) {
    if (isAdmin()) return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
    e.preventDefault();
  }

  function onDragStart(e) {
    if (isAdmin()) return;
    e.preventDefault();
  }

  function onWheel(e) {
    if (isAdmin()) return;
    e.preventDefault();
  }

  // Two fingers moving is a pinch: zooming would leave the game scattered.
  function onTouchMove(e) {
    if (isAdmin()) return;
    if (e.touches.length > 1) e.preventDefault();
  }

  // ---- Bind -----------------------------------------------------------------
  trigger.addEventListener('pointerdown', start, { passive: false });
  trigger.addEventListener('pointerup', cancel);
  trigger.addEventListener('pointerleave', cancel);
  trigger.addEventListener('pointercancel', cancel);
  trigger.addEventListener('touchstart', start, { passive: false });
  trigger.addEventListener('touchend', cancel);
  trigger.addEventListener('touchcancel', cancel);
  trigger.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('keydown', onKeyDown, { capture: true });
  window.addEventListener('beforeunload', onBeforeUnload);
  document.addEventListener('touchmove', onTouchMove, { passive: false });
  document.addEventListener('wheel', onWheel, { passive: false });
  document.addEventListener('contextmenu', onContextMenu);
  document.addEventListener('dragstart', onDragStart);
  // Leaving full screen — the corner does that first, and the browser's own
  // exit does too — is itself a way back.
  const stopFullscreenWatch = onFullscreenChange((isFullscreen) => {
    if (!isFullscreen) onBack();
  });

  teardown = () => {
    trigger.removeEventListener('pointerdown', start, { passive: false });
    trigger.removeEventListener('pointerup', cancel);
    trigger.removeEventListener('pointerleave', cancel);
    trigger.removeEventListener('pointercancel', cancel);
    trigger.removeEventListener('touchstart', start, { passive: false });
    trigger.removeEventListener('touchend', cancel);
    trigger.removeEventListener('touchcancel', cancel);
    trigger.removeEventListener('contextmenu', onContextMenu);
    window.removeEventListener('keydown', onKeyDown, { capture: true });
    window.removeEventListener('beforeunload', onBeforeUnload);
    document.removeEventListener('touchmove', onTouchMove, { passive: false });
    document.removeEventListener('wheel', onWheel, { passive: false });
    document.removeEventListener('contextmenu', onContextMenu);
    document.removeEventListener('dragstart', onDragStart);
    stopFullscreenWatch();
    if (pressTimer) clearTimeout(pressTimer);
    if (lightTimer) clearTimeout(lightTimer);
    if (buzzTimer) clearTimeout(buzzTimer);
    if (hintTimer) clearTimeout(hintTimer);
    hint.classList.remove('show');
    trigger.classList.remove('armed', 'back-active');
  };
}

// Ask for the whole screen. The browser only allows it on a user gesture, so
// a game calls this right where its play begins, before anything is awaited;
// opened by its URL there is no gesture, the browser says no, and the game
// simply plays in its tab. A parent who switched "Layar Penuh" off skips it.
export function goKioskFullscreen() {
  if (!teardown) return;
  enterFullscreen().catch(() => {});
}

// Unbind everything: nothing of kiosk mode may keep firing on the Game
// Picker. Safe to call when no game is in kiosk mode.
export function leaveKioskMode() {
  if (!teardown) return;
  const done = teardown;
  teardown = null;
  done();
}

let blockedToastTimer = null;
function showBlockedToast() {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = 'Tombol ini dilindungi supaya tidak keluar dari permainan';
  toast.classList.add('show', 'error');
  if (blockedToastTimer) clearTimeout(blockedToastTimer);
  blockedToastTimer = setTimeout(() => {
    toast.classList.remove('show', 'error');
  }, 1600);
}

// Full screen is the most reliable part of kiosk mode; say once per session
// when the browser cannot do it.
function warnIfFullscreenIsBlockedOnce() {
  const warning = warnIfKioskBlocked();
  if (warning && !sessionStorage.getItem('tepuq-fs-warned')) {
    sessionStorage.setItem('tepuq-fs-warned', '1');
    // eslint-disable-next-line no-console
    console.warn('TepuQ:', warning);
  }
}
