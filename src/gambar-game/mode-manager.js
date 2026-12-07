import { applyBackground, applyCardSize } from './background.js';
import { handleSuccess, resetAutoSmash, stopAutoSmash } from './logic.js';
import { resetGameState, getState, setState } from './game-state.js';
import { unlockSpeechForGameplay, unlockAudioContext, playSfx, stopSpeech } from '../speech.js';
import { enterFullscreen, unlockPointer, onFullscreenChange, warnIfKioskBlocked } from './fullscreen.js';
import { revokeCardURL } from './card.js';

let appState = null;
let fsUnsubscribe = null;

// Start one play mode of TepuQ Gambar straight away. TepuQ Bebas and TepuQ
// Target are buttons on the Game Picker, so the game has no menu of its own.
export function initGame(state, mode) {
  appState = state;
  resetGameState();
  applyBackground(document.getElementById('bgEffects'), state.settings.backgroundStyle);
  applyCardSize(state.settings.cardSize);
  setState({ currentMode: null });
  showKioskWarningOnce();
  return startMode(mode);
}

// Leave TepuQ Gambar for the Game Picker. The Escape key, the long-press back
// trigger and leaving fullscreen all end here. The Game Picker listens for the
// event (the same pattern as TariQ Kata's back button) and tears the game down,
// so there is no circular import.
export function backToGamePicker() {
  // The back trigger and the fullscreen change can both land here; the mode
  // guard keeps it to one sound and one event per exit.
  if (getCurrentMode() !== null) {
    playSfx('assets/sfx/back-menu.mp3', 0.7);
    window.dispatchEvent(new Event('tepuq:gambar-back-to-menu'));
  }
}

export async function startMode(mode) {
  if (!appState) return;
  // The mode must be set before the audio unlock: a tap during the await has
  // to land in the mode the child actually picked, not fall through to Bebas.
  resetGameState();
  setState({ currentMode: mode });
  await unlockAudioContext();
  playSfx('assets/sfx/select-game.mp3');
  unlockSpeechForGameplay();

  const active = appState.objects.filter((o) => o.active);
  if (active.length === 0) {
    document.getElementById('emptyState').classList.remove('hidden');
    return;
  }

  document.getElementById('emptyState').classList.add('hidden');

  if (appState.settings.fullscreen !== false) {
    enterKiosk().catch(() => {});
  }
  fsUnsubscribe = onFullscreenChange(async (active) => {
    if (!active && getCurrentMode() !== null) {
      backToGamePicker();
    }
  });

  if (mode === 'target') {
    handleSuccess('mode-start', appState.objects, appState.settings, document.getElementById('particles'));
  }
  resetAutoSmash(appState.objects, appState.settings);
}

async function enterKiosk() {
  await enterFullscreen();
}

function showKioskWarningOnce() {
  const warning = warnIfKioskBlocked();
  if (warning && !sessionStorage.getItem('tepuq-fs-warned')) {
    sessionStorage.setItem('tepuq-fs-warned', '1');
    // eslint-disable-next-line no-console
    console.warn('TepuQ:', warning);
  }
}

export function getCurrentMode() {
  return getState().currentMode;
}

export function getAppState() {
  return appState;
}

// Clean teardown when the player leaves TepuQ Gambar entirely (back to the
// Game Picker). Stops timers, removes visual cards, and clears mode state.
export function destroyGame() {
  stopAutoSmash();
  // A TepuQ Target celebration that is still running must not outlive the
  // game: its timer would pop a new card onto the Game Picker.
  const state = getState();
  if (state.targetTransitionTimer) {
    clearTimeout(state.targetTransitionTimer);
    state.targetTransitionTimer = null;
  }
  state.targetCelebration = false;
  // The milestone's confetti/TTS timers must not fire over the Game Picker
  // either, and already-started speech must not keep talking after the exit.
  if (state.celebrationTimers.length) {
    state.celebrationTimers.forEach(clearTimeout);
    state.celebrationTimers = [];
  }
  stopSpeech();
  document.querySelectorAll('.target-celebration').forEach((el) => el.remove());
  if (fsUnsubscribe) {
    fsUnsubscribe();
    fsUnsubscribe = null;
  }
  unlockPointer();
  document.body.classList.remove('cursor-idle');
  // The empty state ("Belum ada objek") belongs to the game, not to the menu.
  document.getElementById('emptyState').classList.add('hidden');

  document.querySelectorAll('.card-pop').forEach((c) => {
    revokeCardURL(c);
    c.remove();
  });
  setState({ currentMode: null });
  appState = null;
}
