// TepuQ Hitung game loop: wires game-state, renderer, speech and tones into the
// count-by-touching flow (copies of one photo bounce in -> the child touches
// them one by one and hears "Satu!", "Dua!", ... -> the round is celebrated ->
// the next round, with a bigger milestone every N rounds). A copy is counted
// the moment a finger reaches it — on touch-down or while a finger slides
// across the copies, so one swipe counts several (the TepuQ Balon rule).
// There is no wrong answer.
// Exposes initHitung()/destroyHitung() to the app router (src/game-picker.js),
// mirroring src/balon-game/index.js.

import {
  buildPool, createHitungState, nextRound, beginRound, roundObject, countItem,
  endCelebration, NUMBER_WORDS, COUNT_NOTE_FREQS,
} from './game-state.js';
import { initHitungRenderer, clearHitungStage } from './renderer.js';
import { createTimers } from '../play-kit/timers.js';
import { celebrateMilestone } from '../play-kit/milestone.js';
import { playNote } from '../play-kit/tones.js';
import { speak, stopSpeech, playSuccessChime } from '../speech.js';
import { fireConfetti } from '../confetti.js';

export const INVITE_TEXT = 'Ayo hitung!'; // spoken when the game starts, and by the replay button before the first touch
export const FIRST_FLASH_MS = 350;         // a finished round's numbers start flashing this long after the last count
export const FLASH_STEP_MS = 420;          // ... one number after another at this pace
export const ROUND_LINE_MS = 300;          // ... and "Tiga bola! Hebat!" follows the last flash
export const NEXT_ROUND_MS = 2600;         // the line lasts this long, then the next round pops in
export const EMPTY_TITLE = 'Belum ada foto untuk dihitung';
export const EMPTY_TEXT = 'Nyalakan minimal 1 objek lewat mode admin.';

let state = null;
let speechSettings = {};
let renderer = null;
let unbindCounting = null;
const timers = createTimers(); // every delayed callback, cancelled on destroy

export function initHitung(objects, settings, gambarSpeechSettings) {
  timers.reset(); // drop leftover timers from a previous session
  speechSettings = gambarSpeechSettings || {};
  state = createHitungState({ pool: buildPool(objects), settings });
  window.__hitungState = state; // exposed for E2E tests
  const stage = document.getElementById('hitungStage');
  renderer = initHitungRenderer(stage, {
    onBackToMenu: backToMenu,
    onReplay: replayRound,
  });
  unbindCounting = bindCountTracking(stage);

  if (state.phase === 'empty') {
    renderer.setPhase('empty');
    renderer.showEmptyState(EMPTY_TITLE, EMPTY_TEXT);
    return;
  }
  startRound({ speakInvite: true });
}

function startRound({ speakInvite = false } = {}) {
  renderer.hideMilestone();
  // Before nextRound(): that moves the phase on from 'milestone', and only
  // then does endCelebration() know the last round was the big one.
  endCelebration(state);
  const round = nextRound(state);
  if (!round) {
    renderer.setPhase('empty');
    renderer.showEmptyState(EMPTY_TITLE, EMPTY_TEXT);
    return;
  }
  renderer.renderRound(roundObject(state), round.count);
  beginRound(state);
  renderer.setPhase('playing');
  if (speakInvite) speak(INVITE_TEXT, speechSettings);
}

// A finger reached a copy: if it was not counted yet, it counts — the note one
// step higher, the number itself, confetti from the touch, and the copy pops
// into its slot.
function countTileAt(el, event) {
  if (timers.destroyed) return;
  const tile = el?.closest?.('.hitung-tile');
  if (!tile || tile.classList.contains('hitung-tile--counted')) return;
  const tileIndex = Number(tile.dataset.index);
  const result = countItem(state, tileIndex);
  if (result.ignored) return;
  playNote(COUNT_NOTE_FREQS[result.number - 1]);
  speak(`${NUMBER_WORDS[result.number - 1]}!`, speechSettings);
  renderer.countTile(tileIndex, result.number - 1);
  const point = touchPoint(event, tile);
  try { fireConfetti(point.x, point.y); } catch {}
  if (result.complete) finishRound(point);
}

// Every pointer pressing the stage counts whatever copy it reaches — on
// touch-down and again while it slides, so one swipe counts several copies.
// Each copy counts once (countItem ignores repeats), so two fingers never
// double-count, and a resting palm never blocks the poking finger. The mouse
// only counts while its button is held, never by hovering. Nothing here calls
// preventDefault(), so the back and replay buttons keep working on mobile.
function bindCountTracking(stage) {
  const active = new Map(); // pointerId -> { x, y }

  const onPointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    active.set(e.pointerId, { x: e.clientX, y: e.clientY });
    countTileAt(document.elementFromPoint(e.clientX, e.clientY), e);
  };

  const onPointerMove = (e) => {
    if (!active.has(e.pointerId)) return;
    if (e.pointerType === 'mouse' && e.buttons === 0) {
      onPointerEnd(e);
      return;
    }
    active.set(e.pointerId, { x: e.clientX, y: e.clientY });
    countTileAt(document.elementFromPoint(e.clientX, e.clientY), e);
  };

  const onPointerEnd = (e) => active.delete(e.pointerId);

  // Keyboard and assistive activation (detail 0) counts the copy they fire on;
  // a real pointer click (detail 1+) was already counted on touch-down.
  const onClick = (e) => {
    if (e.detail === 0) countTileAt(e.target, e);
  };

  stage.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerEnd);
  window.addEventListener('pointercancel', onPointerEnd);
  stage.addEventListener('click', onClick);

  return () => {
    stage.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerEnd);
    window.removeEventListener('pointercancel', onPointerEnd);
    stage.removeEventListener('click', onClick);
    active.clear();
  };
}

// The last copy was counted: the chime, then either the big milestone, or the
// numbers flash in order and the voice names the total ("Tiga bola! Hebat!")
// before the next round.
function finishRound(point) {
  playSuccessChime();
  renderer.setPhase(state.phase);
  if (state.phase === 'milestone') {
    celebrateMilestone({
      timers,
      speechSettings,
      point,
      showMilestone: renderer.showMilestone,
      setMilestoneText: renderer.setMilestoneText,
      onDone: () => startRound(),
    });
    return;
  }
  for (let i = 0; i < state.count; i += 1) {
    timers.later(FIRST_FLASH_MS + i * FLASH_STEP_MS, () => renderer.flashSlot(i));
  }
  const lineAt = FIRST_FLASH_MS + state.count * FLASH_STEP_MS + ROUND_LINE_MS;
  const total = NUMBER_WORDS[state.count - 1];
  const name = lowerFirst(roundObject(state)?.name);
  timers.later(lineAt, () => speak(`${total} ${name}! Hebat!`, speechSettings));
  timers.later(lineAt + NEXT_ROUND_MS, () => startRound());
}

// Speaker button: say the next number to count ("Dua!"), or the invitation
// before the first touch. Only while a round is waiting.
function replayRound() {
  if (!state || state.phase !== 'playing') return;
  // countedCount copies are counted, so NUMBER_WORDS[countedCount] is the
  // number the next copy gets; with nothing counted yet there is no next
  // number and the invitation is repeated.
  const next = state.countedCount > 0 ? NUMBER_WORDS[state.countedCount] : null;
  speak(next ? `${next}!` : INVITE_TEXT, speechSettings);
}

// Confetti bursts from where the finger reached the copy; a programmatic or
// keyboard touch without coordinates falls back to the middle of the copy.
function touchPoint(event, tile) {
  if (event && (event.clientX || event.clientY)) {
    return { x: event.clientX, y: event.clientY };
  }
  const rect = tile.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

// "Bola" → "bola", so the spoken line reads like a sentence.
function lowerFirst(name) {
  return name ? name.charAt(0).toLowerCase() + name.slice(1) : '';
}

export function destroyHitung() {
  timers.destroy();
  if (unbindCounting) {
    unbindCounting();
    unbindCounting = null;
  }
  stopSpeech();
  clearHitungStage();
  renderer = null;
  state = null;
  window.__hitungState = null;
}

// Return to the Game Picker (called by the in-game back button). We dispatch a
// custom event instead of importing showGamePicker directly, to avoid a
// circular import (game-picker.js imports initHitung from this module).
function backToMenu() {
  destroyHitung();
  window.dispatchEvent(new CustomEvent('tepuq:hitung-back-to-menu'));
}
