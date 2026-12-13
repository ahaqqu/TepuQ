// TepuQ Tubuh game loop: wires game-state, renderer, speech and tones into the
// find-a-body-part flow (the voice asks "Mana hidung?" -> the child lifts a
// finger on the nose -> it honks and the part is celebrated -> the next
// question, with a bigger milestone every N parts). A part is found where the
// finger LIFTS and only when it is the only finger on the screen
// (src/play-kit/selection.js). A lift on any other part only makes that part
// react and names it — there is no wrong answer. The questions start with five
// parts and grow to ten by themselves (src/tubuh-game/game-state.js).
// Exposes initTubuh()/destroyTubuh() to the app router (src/game-picker.js),
// mirroring src/hitung-game/index.js. See ADR 0020.

import {
  createTubuhState, nextAsk, beginAsk, askText, partName,
  liftPart, showHint, endCelebration,
} from './game-state.js';
import { initTubuhRenderer, clearTubuhStage } from './renderer.js';
import { createTimers } from '../play-kit/timers.js';
import { bindLiftSelection } from '../play-kit/selection.js';
import { celebrateMilestone } from '../play-kit/milestone.js';
import { playNote } from '../play-kit/tones.js';
import { speak, stopSpeech, playSuccessChime } from '../speech.js';
import { fireConfetti } from '../confetti.js';

export const FIND_DONE_MS = 2000;   // a found part is celebrated this long, then the next question comes
export const AGAIN_MS = 1000;       // a lift on another part: the question repeats this long after
export const HINT_IDLE_MS = 8000;   // no progress for this long -> the asked part pulses and the question repeats
export const NOTE_STEP_MS = 90;     // the notes of a part's motif follow one another at this pace

// A little motif per part, so each reaction also sounds like itself (WebAudio
// notes, no sound files): a blip for a blink, two low notes for the honking
// nose, a heavy low note for the feet.
const PART_NOTES = {
  mata: [1046.5],
  hidung: [196.0, 196.0],
  mulut: [392.0, 523.25],
  telinga: [659.25, 783.99, 659.25],
  tangan: [523.25, 659.25, 783.99],
  kaki: [130.81],
  rambut: [783.99, 1046.5],
  perut: [587.33, 659.25, 783.99, 880.0],
  lutut: [329.63, 293.66],
  pipi: [880.0],
};

let state = null;
let speechSettings = {};
let renderer = null;
let unbindSelection = null;
let hintIdleId = null; // pending "no progress for a while -> pulse the asked part" timer
const timers = createTimers(); // every delayed callback, cancelled on destroy

export function initTubuh(settings, gambarSpeechSettings) {
  timers.reset(); // drop leftover timers from a previous session
  speechSettings = gambarSpeechSettings || {};
  state = createTubuhState({ settings });
  window.__tubuhState = state; // exposed for E2E tests
  const stage = document.getElementById('tubuhStage');
  renderer = initTubuhRenderer(stage, {
    onBackToMenu: backToMenu,
    onReplay: replayAsk,
  });
  unbindSelection = bindLiftSelection(stage, handleLift);

  startAsk();
}

// The next question. It is always spoken: this is a listen-and-find game, so
// a question the child never hears cannot be answered. It comes at least
// FIND_DONE_MS after the last celebration line, which has ended by then.
function startAsk() {
  renderer.hideMilestone();
  cancelHint();
  // Before nextAsk(): that moves the phase on from 'milestone', and only
  // then does endCelebration() know the last part was the big one.
  endCelebration(state);
  nextAsk(state);
  beginAsk(state);
  renderer.setPhase('playing');
  speak(askText(state), speechSettings);
  armHint();
}

// A finger lifted somewhere on the stage. Only a lift on the part that was
// asked for counts; any other part reacts and is named, empty space does
// nothing. The part is read where the finger lifted, so a finger may start on
// empty space and slide onto the part.
function handleLift(_el, event) {
  if (timers.destroyed) return;
  const partId = renderer.partAt(event?.clientX, event?.clientY);
  const result = liftPart(state, partId);
  if (result.kind === 'none') return;
  const name = partName(result.part);
  playPartNotes(result.part);
  renderer.react(result.part);

  if (result.kind === 'other') {
    // Another part (one that is asked for or not): it reacts and the voice
    // names what was touched ("Telinga."), then the question repeats. After
    // two of these the asked part starts pulsing.
    speak(`${name}.`, speechSettings);
    if (state.hint) renderer.hint(state.asked, true);
    timers.later(AGAIN_MS, () => {
      if (state.phase === 'playing') speak(askText(state), speechSettings);
    });
    return;
  }

  // The asked part: confetti from the lift, the chime, and "Hidung! Hebat!".
  cancelHint();
  const point = liftPoint(event);
  try { fireConfetti(point.x, point.y); } catch {}
  playSuccessChime();
  speak(`${name}! Hebat!`, speechSettings);
  renderer.setPhase(state.phase);
  if (state.phase === 'milestone') {
    celebrateMilestone({
      timers,
      speechSettings,
      point,
      showMilestone: renderer.showMilestone,
      setMilestoneText: renderer.setMilestoneText,
      onDone: () => startAsk(),
    });
    return;
  }
  timers.later(FIND_DONE_MS, () => startAsk());
}

// Speaker button: say the question again. Only while one is waiting.
function replayAsk() {
  if (!state || state.phase !== 'playing') return;
  speak(askText(state), speechSettings);
}

function playPartNotes(partId) {
  (PART_NOTES[partId] || []).forEach((freq, i) => {
    playNote(freq, { delay: (i * NOTE_STEP_MS) / 1000, duration: 0.3 });
  });
}

// Confetti bursts from where the finger lifted; a programmatic lift without
// coordinates falls back to the middle of the screen.
function liftPoint(event) {
  if (event && (event.clientX || event.clientY)) {
    return { x: event.clientX, y: event.clientY };
  }
  return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
}

// ---- Hint ------------------------------------------------------------------

// After HINT_IDLE_MS without progress the asked part pulses and the question
// is said again, then the timer re-arms.
function armHint() {
  cancelHint();
  hintIdleId = timers.later(HINT_IDLE_MS, showIdleHint);
}

function showIdleHint() {
  if (!showHint(state)) return;
  renderer.hint(state.asked, true);
  speak(askText(state), speechSettings);
  armHint();
}

function cancelHint() {
  timers.cancel(hintIdleId);
  hintIdleId = null;
  renderer?.hint(null, false);
}

export function destroyTubuh() {
  timers.destroy();
  if (unbindSelection) {
    unbindSelection();
    unbindSelection = null;
  }
  stopSpeech();
  clearTubuhStage();
  renderer = null;
  state = null;
  window.__tubuhState = null;
}

// Return to the Game Picker (called by the in-game back button). We dispatch a
// custom event instead of importing showGamePicker directly, to avoid a
// circular import (game-picker.js imports initTubuh from this module).
function backToMenu() {
  destroyTubuh();
  window.dispatchEvent(new CustomEvent('tepuq:tubuh-back-to-menu'));
}
