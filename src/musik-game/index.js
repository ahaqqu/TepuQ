// TepuQ Musik game loop: wires game-state, renderer, speech and tones into the
// xylophone-echo flow (the xylophone plays a tune bar by bar -> the child
// touches the same bars in order -> the tune is celebrated -> the next tune,
// with a bigger milestone every N tunes). Every touch makes music straight
// away, on pointer-DOWN like TepuQ Balon, because an instrument must sound the
// instant it is touched. A wrong bar is never punished: the tune simply plays
// again and the next bar to touch glows.
// Exposes initMusik()/destroyMusik() to the app router (src/game-picker.js).

import {
  BARS, barById, createMusikState, nextTune, startEcho, listenAgain, answer,
  expectedBar, showHint, endCelebration, recordNote,
} from './game-state.js';
import { initMusikRenderer, clearMusikStage } from './renderer.js';
import { createTimers } from '../play-kit/timers.js';
import { celebrateMilestone } from '../play-kit/milestone.js';
import { playNote } from '../play-kit/tones.js';
import { speak, stopSpeech } from '../speech.js';
import { fireConfetti } from '../confetti.js';

export const INVITE_TEXT = 'Ayo main musik!'; // spoken once when the game starts
export const LISTEN_TEXT = 'Dengar ya…';       // spoken before a tune plays
export const TURN_TEXT = 'Giliran kamu!';      // spoken when it is the child's turn
export const AGAIN_TEXT = 'Dengar lagi, ya!';  // spoken after a wrong bar, before the tune replays
export const DONE_TEXT = 'Hebat!';             // spoken when a tune is echoed
export const FIRST_LEAD_MS = 1600;    // "Ayo main musik!" plays before the very first note
export const LISTEN_LEAD_MS = 1100;   // ... "Dengar ya…" before every later tune
export const AGAIN_LEAD_MS = 1300;    // ... "Dengar lagi, ya!" a little longer
export const NOTE_GAP_MS = 750;       // a tune's notes follow one another at this pace
export const REPLAY_GAP_MS = 600;     // ... a little quicker when the tune replays
export const TURN_LEAD_MS = 450;      // the last note rings this long before "Giliran kamu!"
export const TOUCH_LIGHT_MS = 350;    // how long a touched bar stays lit
export const IDLE_HINT_MS = 8000;     // no progress this long -> the next bar glows
export const FLOURISH_STEP_MS = 90;   // after a solved tune the five bars run upward at this pace
export const FLOURISH_LIGHT_MS = 600; // ... each staying lit this long
export const NEXT_TUNE_MS = 2500;     // a solved tune is celebrated this long before the next one

let state = null;
let speechSettings = {};
let renderer = null;
let idleTimerId = null; // pending "no progress for a while -> glow the next bar"
let playback = 0;       // ids for tune playbacks, so a stale one stops by itself
const timers = createTimers(); // every delayed callback, cancelled on destroy

export function initMusik(settings, gambarSpeechSettings) {
  timers.reset(); // drop leftover timers from a previous session
  speechSettings = gambarSpeechSettings || {};
  state = createMusikState({ settings });
  window.__musikState = state; // exposed for E2E tests
  renderer = initMusikRenderer(document.getElementById('musikStage'), {
    onBackToMenu: backToMenu,
    onReplay: replayTune,
    onBarTouch: handleBarTouch,
  });
  startTune({ first: true });
}

// A fresh tune: say "Dengar ya…", play it, then it is the child's turn.
function startTune({ first = false } = {}) {
  renderer.hideMilestone();
  endCelebration(state);
  nextTune(state);
  renderer.clearHints();
  renderer.setPhase('listen');
  speak(first ? INVITE_TEXT : LISTEN_TEXT, speechSettings);
  playTune({
    leadMs: first ? FIRST_LEAD_MS : LISTEN_LEAD_MS,
    gapMs: NOTE_GAP_MS,
    after: beginTurn,
  });
}

// Play the current tune bar by bar. Every playback gets its own id, so notes
// still waiting from an earlier one stay silent once a new one starts.
function playTune({ leadMs, gapMs, after }) {
  const id = ++playback;
  const tune = [...state.tune];
  tune.forEach((barId, i) => {
    timers.later(leadMs + i * gapMs, () => {
      if (id !== playback) return;
      soundBar(barId, gapMs * 0.8);
    });
  });
  timers.later(leadMs + tune.length * gapMs + TURN_LEAD_MS, () => {
    if (id !== playback) return;
    after();
  });
}

// Sound a bar: the note, the lit bar and the bouncing note above it.
function soundBar(barId, lightMs) {
  const bar = barById(barId);
  if (!bar) return;
  playNote(bar.freq);
  recordNote(state, barId);
  renderer.lightBar(barId, true);
  timers.later(lightMs, () => renderer.lightBar(barId, false));
}

// The tune has been played: the child's turn. A hint switched on by a wrong
// bar makes the first bar to touch glow.
function beginTurn() {
  if (!startEcho(state)) return;
  renderer.setPhase('echo');
  speak(TURN_TEXT, speechSettings);
  if (state.hint) renderer.hintBar(expectedBar(state), true);
  armIdleHint();
}

function armIdleHint() {
  timers.cancel(idleTimerId);
  idleTimerId = timers.later(IDLE_HINT_MS, () => {
    if (showHint(state)) renderer.hintBar(expectedBar(state), true);
  });
}

// A bar was touched. It always makes music; during the child's turn it is
// also an answer.
function handleBarTouch(barId) {
  if (timers.destroyed) return;
  soundBar(barId, TOUCH_LIGHT_MS);
  if (state.phase !== 'echo') return;
  const wasExpected = expectedBar(state);
  const result = answer(state, barId);
  if (result.result === 'wrong') {
    // Listen again: the tune replays, then the first bar to touch glows.
    timers.cancel(idleTimerId);
    renderer.hintBar(wasExpected, false);
    listenAgain(state); // keeps the hint on
    renderer.setPhase('listen');
    speak(AGAIN_TEXT, speechSettings);
    playTune({ leadMs: AGAIN_LEAD_MS, gapMs: REPLAY_GAP_MS, after: beginTurn });
    return;
  }
  if (result.result === 'correct') {
    // The hint follows the child: it moves on to the next bar to touch.
    if (state.hint) {
      renderer.hintBar(wasExpected, false);
      renderer.hintBar(expectedBar(state), true);
    }
    armIdleHint();
    return;
  }
  if (result.result === 'complete') celebrateSolved();
}

// The tune was echoed: the five bars run upward, confetti, "Hebat!", then the
// next tune. Every celebrateEvery-th tune goes to the big milestone instead.
function celebrateSolved() {
  timers.cancel(idleTimerId);
  renderer.clearHints();
  renderer.setPhase(state.phase);
  BARS.forEach((bar, i) => {
    timers.later(i * FLOURISH_STEP_MS, () => soundBar(bar.id, FLOURISH_LIGHT_MS));
  });
  try { fireConfetti(); } catch {}
  speak(DONE_TEXT, speechSettings);
  if (state.phase === 'milestone') {
    celebrateMilestone({
      timers,
      speechSettings,
      showMilestone: renderer.showMilestone,
      setMilestoneText: renderer.setMilestoneText,
      onDone: () => startTune(),
    });
    return;
  }
  timers.later(NEXT_TUNE_MS, () => startTune());
}

// Speaker button: play the tune again and let the child start over (a fresh
// turn, so the glow is switched off).
function replayTune() {
  if (!state || (state.phase !== 'echo' && state.phase !== 'listen')) return;
  playback += 1; // forget the notes still waiting from the previous playback
  timers.cancel(idleTimerId);
  listenAgain(state, { hint: false });
  renderer.clearHints();
  renderer.setPhase('listen');
  speak(LISTEN_TEXT, speechSettings);
  playTune({ leadMs: LISTEN_LEAD_MS, gapMs: REPLAY_GAP_MS, after: beginTurn });
}

export function destroyMusik() {
  playback += 1;
  timers.destroy();
  stopSpeech();
  clearMusikStage();
  renderer = null;
  state = null;
  window.__musikState = null;
}

// Return to the Game Picker (called by the in-game back button). We dispatch a
// custom event instead of importing showGamePicker directly, to avoid a
// circular import (game-picker.js imports initMusik from this module).
function backToMenu() {
  destroyMusik();
  window.dispatchEvent(new CustomEvent('tepuq:musik-back-to-menu'));
}
