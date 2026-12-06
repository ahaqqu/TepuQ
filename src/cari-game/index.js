// TepuQ Cari game loop: wires game-state, renderer, and speech into the
// listen-and-find flow (say the word -> toddler taps the photo -> celebrate ->
// next round, with a bigger milestone every N successes). Exposes
// initCari()/destroyCari() to the app router (src/game-picker.js), mirroring
// src/kata-game/index.js.

import {
  buildPool, createCariState, nextRound, resolveTap, endCelebration, MIN_CHOICES,
} from './game-state.js';
import {
  initCariRenderer, clearCariStage, renderRound, layoutBoard, setPhase,
  setPromptActive, markCorrect, markWrong, showMilestone, setMilestoneText,
  hideMilestone, showEmptyState,
} from './renderer.js';
import {
  speakOrPlay, speak, stopSpeech, playSuccessChime, playVictoryChime, playTryAgainSfx,
} from '../speech.js';
import { fireConfetti } from '../confetti.js';
import { fetchCurrentUser } from '../sync-client.js';

export const REPEAT_MS = 8000;           // no tap for this long -> say the word again
export const NEXT_ROUND_MS = 2000;       // a correct tap shows its small celebration, then the next round pops in
export const WORD_AGAIN_MS = 600;        // the word is said again this long after a correct tap, after the chime
export const WRONG_WORD_MS = 800;        // ...after a wrong tap, after the "boing"
export const MILESTONE_SPEAK_MS = 1600;  // the congratulation starts this far into the milestone
export const MILESTONE_PAUSE_MS = 10000; // the milestone lasts this long, the same as TepuQ Target's
export const PROMPT_PULSE_MS = 1500;     // how long the speaker icon bounces when the word is said

let state = null;
let speechSettings = {};
let destroyed = false;
let repeatTimerId = null; // pending "say the word again" timer
let promptTimerId = null; // pending "stop the speaker-icon pulse" timer
let resizeListener = null;
const pendingTimers = new Set(); // every delayed callback, cancelled on destroy
let milestoneUser = null;

// All delayed work goes through here: ids are tracked so destroy can cancel
// everything, and the callback never runs after destroyCari().
function later(ms, fn) {
  const id = setTimeout(() => {
    pendingTimers.delete(id);
    if (!destroyed) fn();
  }, ms);
  pendingTimers.add(id);
  return id;
}

function cancelTimer(id) {
  if (id == null) return;
  clearTimeout(id);
  pendingTimers.delete(id);
}

function clearTimers() {
  pendingTimers.forEach((id) => clearTimeout(id));
  pendingTimers.clear();
  repeatTimerId = null;
  promptTimerId = null;
}

export function initCari(objects, settings, gambarSpeechSettings) {
  destroyed = false;
  clearTimers(); // drop leftover timers from a previous session
  speechSettings = gambarSpeechSettings || {};
  milestoneUser = null;

  state = createCariState(buildPool(objects), settings);
  window.__cariState = state; // exposed for E2E tests
  initCariRenderer(document.getElementById('cariStage'), {
    onCardTap: handleCardTap,
    onReplay: replayWord,
    onBackToMenu: backToMenu,
  });
  resizeListener = () => layoutBoard(state);
  window.addEventListener('resize', resizeListener);

  if (state.pool.length < MIN_CHOICES) {
    state.phase = 'empty';
    setPhase('empty', 0);
    showEmptyState();
    return;
  }
  startRound();
}

function startRound() {
  if (destroyed) return;
  hideMilestone();
  endCelebration(state);
  nextRound(state);
  renderRound(state);
  setPhase('playing', state.successes);
  sayTarget();
}

// Say the target word (parent recording if there is one, otherwise TTS), pulse
// the speaker icon, and re-say the word if the toddler does not tap for a while.
function sayTarget() {
  if (destroyed) return;
  cancelTimer(repeatTimerId);
  cancelTimer(promptTimerId);
  speakOrPlay(state.target, speechSettings);
  setPromptActive(true);
  promptTimerId = later(PROMPT_PULSE_MS, () => setPromptActive(false));
  repeatTimerId = later(REPEAT_MS, () => {
    if (state.phase === 'playing') sayTarget();
  });
}

// Speaker button: replay the word, only while waiting for an answer.
function replayWord() {
  if (state.phase !== 'playing') return;
  sayTarget();
}

function handleCardTap(objectId, card, event) {
  if (destroyed) return;
  cancelTimer(repeatTimerId);
  const result = resolveTap(state, objectId);
  if (result === 'wrong') {
    // Dim the photo and play the "boing"; no penalty, just try again.
    markWrong(card);
    playTryAgainSfx();
    later(WRONG_WORD_MS, () => {
      if (state.phase === 'playing') sayTarget();
    });
    return;
  }
  if (result === 'ignored') return;
  // Correct: burst from the tap, then either the big milestone or a small one.
  markCorrect(card);
  const point = tapPoint(event, card);
  if (state.phase === 'milestone') celebrateMilestone(point);
  else celebrateSmall(point);
}

// Confetti bursts from the tap point; a keyboard-less programmatic tap falls
// back to the middle of the card.
function tapPoint(event, card) {
  if (event && (event.clientX || event.clientY)) {
    return { x: event.clientX, y: event.clientY };
  }
  const rect = card.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

// Every correct tap that is not a milestone: quick confetti + chime, the word
// once more, then the next round.
function celebrateSmall(point) {
  setPhase('celebrating', state.successes);
  try { fireConfetti(point.x, point.y); } catch {}
  playSuccessChime();
  later(WORD_AGAIN_MS, () => speakOrPlay(state.target, speechSettings));
  later(NEXT_ROUND_MS, startRound);
}

// Every celebrateEvery-th correct tap: mirrors TepuQ Target's celebration
// (src/gambar-game/logic.js) — confetti waves, a personalized "Kamu hebat!"
// overlay and voice line, then a ~10s pause before the next round. Taps during
// the pause are already ignored by resolveTap (phase is not 'playing').
function celebrateMilestone(point) {
  milestoneUser = null;
  setPhase('milestone', state.successes);
  showMilestone('Kamu hebat!');
  try { fireConfetti(point.x, point.y); } catch {}
  // Two full-screen follow-up waves.
  [700, 1400].forEach((ms) => {
    later(ms, () => { try { fireConfetti(); } catch {} });
  });
  // Personalize the text once /api/me answers (a network error never breaks
  // the celebration).
  fetchCurrentUser()
    .then((user) => {
      if (destroyed || state.phase !== 'milestone') return;
      milestoneUser = user;
      setMilestoneText(user ? `Kamu hebat, ${user}!` : 'Kamu hebat!');
    })
    .catch(() => {});
  // The voice congratulates at a FIXED moment so it always lands inside the
  // pause (with the name only if /api/me answered by then); the fanfare plays
  // once the voice ends.
  later(MILESTONE_SPEAK_MS, () => {
    const text = milestoneUser ? `Kamu hebat, ${milestoneUser}!` : 'Kamu hebat!';
    speak(text, speechSettings, () => { try { playVictoryChime(); } catch {} });
  });
  later(MILESTONE_PAUSE_MS, startRound);
}

export function destroyCari() {
  destroyed = true;
  clearTimers();
  if (resizeListener) {
    window.removeEventListener('resize', resizeListener);
    resizeListener = null;
  }
  stopSpeech();
  clearCariStage();
  window.__cariState = null;
}

// Return to the Game Picker (called by the in-game back button). We dispatch a
// custom event instead of importing showGamePicker directly, to avoid a
// circular import (game-picker.js imports initCari from this module).
function backToMenu() {
  destroyCari();
  window.dispatchEvent(new CustomEvent('tepuq:cari-back-to-menu'));
}
