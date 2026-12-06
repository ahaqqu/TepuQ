// TepuQ Balon game loop: wires game-state, renderer, and speech into the
// balloon-pop flow (balloons drift up -> toddler taps one -> it pops with
// confetti and the photo's name -> a replacement spawns, with a bigger
// milestone every N pops). There is no wrong answer: every tap on a balloon
// succeeds, and a balloon that drifts past the top edge is quietly replaced.
// Exposes initBalon()/destroyBalon() to the app router (src/game-picker.js),
// mirroring src/cari-game/index.js.

import {
  buildPool, createBalonState, spawnBalloon, popBalloon, removeBalloon,
  clearBalloons, endCelebration, balloonObject, MIN_BALLOONS, riseDurationMs,
} from './game-state.js';
import {
  initBalonRenderer, clearBalonStage, spawnBalloonElement, popBalloonElement,
  removeBalloonElement, setPhase, showMilestone, setMilestoneText, hideMilestone,
  showEmptyState,
} from './renderer.js';
import {
  speakOrPlay, speak, stopSpeech, playSuccessChime, playVictoryChime,
} from '../speech.js';
import { fireConfetti } from '../confetti.js';
import { fetchCurrentUser } from '../sync-client.js';

export const INVITE_TEXT = 'Pecahkan balonnya!'; // spoken once when the game starts
export const RESPAWN_DELAY_MS = 600;      // a popped/escaped balloon is replaced after this
export const NEXT_ROUND_MS = 2000;        // a pop shows its small celebration for this long
export const NAME_AGAIN_MS = 600;         // the photo's name is said this long after the chime
export const MILESTONE_SPEAK_MS = 1600;   // the congratulation starts this far into the milestone
export const MILESTONE_PAUSE_MS = 10000;  // the milestone lasts this long, the same as TepuQ Cari's

let state = null;
let speechSettings = {};
let destroyed = false;
let nameTimerId = null; // pending "say the popped photo's name" timer
const pendingTimers = new Set(); // every delayed callback, cancelled on destroy
let milestoneUser = null;

// All delayed work goes through here: ids are tracked so destroy can cancel
// everything, and the callback never runs after destroyBalon().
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
  nameTimerId = null;
}

export function initBalon(objects, settings, gambarSpeechSettings) {
  destroyed = false;
  clearTimers(); // drop leftover timers from a previous session
  speechSettings = gambarSpeechSettings || {};
  milestoneUser = null;

  state = createBalonState(buildPool(objects), settings);
  window.__balonState = state; // exposed for E2E tests
  initBalonRenderer(document.getElementById('balonStage'), {
    onBalloonTap: handleBalloonTap,
    onBalloonEscaped: handleBalloonEscaped,
    onBackToMenu: backToMenu,
  });

  if (state.pool.length < MIN_BALLOONS) {
    state.phase = 'empty';
    setPhase('empty', 0);
    showEmptyState();
    return;
  }
  startPlaying({ speakInvite: true });
}

// Fill the sky up to the parent's balloon count. `staggered` spreads the
// first wave's rises out; a top-up spawn rises straight away.
function startPlaying({ speakInvite = false } = {}) {
  if (destroyed) return;
  hideMilestone();
  endCelebration(state);
  state.phase = 'playing';
  setPhase('playing', state.pops);
  const riseMs = riseDurationMs(state.settings.speed);
  let index = 0;
  while (state.balloons.length < state.settings.balloons) {
    const balloon = spawnBalloon(state);
    const obj = balloonObject(state, balloon);
    if (!obj) break;
    spawnBalloonElement(obj, balloon, { riseMs, index });
    index += 1;
  }
  if (speakInvite) speak(INVITE_TEXT, speechSettings);
}

// Keep the sky full once play resumes (a balloon was popped or drifted away).
function resumePlaying() {
  if (destroyed) return;
  state.phase = 'playing';
  setPhase('playing', state.pops);
  topUpBalloons();
}

function topUpBalloons() {
  if (destroyed || state.phase !== 'playing') return;
  const riseMs = riseDurationMs(state.settings.speed);
  while (state.balloons.length < state.settings.balloons) {
    const balloon = spawnBalloon(state);
    const obj = balloonObject(state, balloon);
    if (!obj) break;
    spawnBalloonElement(obj, balloon, { riseMs, index: 0 });
  }
}

function handleBalloonTap(balloonId, el, event) {
  if (destroyed) return;
  const balloon = state.balloons.find((b) => b.id === balloonId);
  if (!balloon) return;
  const obj = balloonObject(state, balloon);
  const result = popBalloon(state, balloonId);
  if (result === 'ignored') return;
  popBalloonElement(balloonId);
  const point = tapPoint(event, el);
  if (state.phase === 'milestone') celebrateMilestone(point, obj);
  else celebrateSmall(point, obj);
}

// A balloon drifted past the top edge: take it off quietly and spawn a
// replacement (only while playing — the celebration clears the sky itself).
function handleBalloonEscaped(balloonId, el) {
  if (destroyed) return;
  removeBalloonElement(balloonId);
  if (!state.balloons.some((b) => b.id === balloonId)) return;
  removeBalloon(state, balloonId);
  if (state.phase === 'playing') {
    later(RESPAWN_DELAY_MS, () => { if (state.phase === 'playing') topUpBalloons(); });
  }
}

// Confetti bursts from the tap; a keyboard-less programmatic tap falls back
// to the middle of the balloon.
function tapPoint(event, el) {
  if (event && (event.clientX || event.clientY)) {
    return { x: event.clientX, y: event.clientY };
  }
  const rect = el.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

// Every pop that is not a milestone: quick confetti + chime, the photo's
// name, then play resumes with a fresh balloon.
function celebrateSmall(point, obj) {
  setPhase('celebrating', state.pops);
  try { fireConfetti(point.x, point.y); } catch {}
  playSuccessChime();
  sayName(obj);
  later(NEXT_ROUND_MS, resumePlaying);
}

// Say the popped photo's name (parent recording if there is one, otherwise
// TTS). Rapid pops keep only the newest name: the previous one is cancelled
// and any running speech is stopped first.
function sayName(obj) {
  cancelTimer(nameTimerId);
  stopSpeech();
  nameTimerId = later(NAME_AGAIN_MS, () => speakOrPlay(obj, speechSettings));
}

// Every celebrateEvery-th pop: mirrors TepuQ Cari's milestone celebration
// (src/cari-game/index.js) — the sky clears, confetti waves, a personalized
// "Kamu hebat!" overlay and voice line, then a ~10s pause before play
// resumes. Taps during the pause are already ignored by popBalloon (the
// phase is not 'playing').
function celebrateMilestone(point, obj) {
  milestoneUser = null;
  setPhase('milestone', state.pops);
  clearBalloons(state);
  showMilestone('Kamu hebat!');
  try { fireConfetti(point.x, point.y); } catch {}
  // Two full-screen follow-up waves.
  [700, 1400].forEach((ms) => {
    later(ms, () => { try { fireConfetti(); } catch {} });
  });
  // The popped photo's name is still said — the balloon deserved it.
  cancelTimer(nameTimerId);
  nameTimerId = later(NAME_AGAIN_MS, () => speakOrPlay(obj, speechSettings));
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
  later(MILESTONE_PAUSE_MS, startPlaying);
}

export function destroyBalon() {
  destroyed = true;
  clearTimers();
  stopSpeech();
  clearBalonStage();
  window.__balonState = null;
}

// Return to the Game Picker (called by the in-game back button). We dispatch a
// custom event instead of importing showGamePicker directly, to avoid a
// circular import (game-picker.js imports initBalon from this module).
function backToMenu() {
  destroyBalon();
  window.dispatchEvent(new CustomEvent('tepuq:balon-back-to-menu'));
}
