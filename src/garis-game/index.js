// TariQ Garis game loop: wires game-state (the road maths), renderer, speech
// and the milestone celebration into the slide-along-a-road flow (a road runs
// from a car to a house -> a ghost car shows the way on the very first road ->
// the child slides a finger along the road and the car follows it, painting a
// rainbow trail -> at the house the windows light up: "Sampai! Hebat!" -> the
// next road, a little harder, with a bigger milestone every N roads). The car
// follows the road, not the finger, and nothing can go wrong: lifting the
// finger or drifting off the road only stops the car, and after a while the
// ghost car shows the way again. The crayon swaps the road for a scribble pad
// and the sponge wipes it.
// Exposes initGaris()/destroyGaris() to the app router (src/game-picker.js),
// mirroring src/tubuh-game/index.js. See ADR 0022.

import {
  createGarisState, nextRoad, endDemo, startDriving, drive, showHint,
  endCelebration,
} from './game-state.js';
import { initGarisRenderer, clearGarisStage } from './renderer.js';
import { pointOnRoad } from './path.js';
import { createTimers } from '../play-kit/timers.js';
import { celebrateMilestone } from '../play-kit/milestone.js';
import { unlockToneAudio } from '../play-kit/tones.js';
import { speak, stopSpeech } from '../speech.js';
import { fireConfetti } from '../confetti.js';

export const DEMO_SPEED = 300;      // px a second: how fast the ghost car drives
export const DEMO_MIN_MS = 1500;    // a whole road takes at least this long
export const DEMO_MAX_MS = 4500;    // ... and at most this long
export const DEMO_HOLD_MS = 700;    // the ghost car rests at the house this long
export const HORN_MS = 450;         // "tuut tuut!", then the voice
export const ARRIVED_MS = 2700;     // ... "Sampai! Hebat!" is said, then the next road
export const HINT_IDLE_MS = 8000;   // no progress for this long -> the car pulses and the ghost car shows the way
export const RESIZE_MS = 150;       // the screen turned: lay the road out again after it settles
export const ARRIVED_TEXT = 'Sampai! Hebat!';

let state = null;
let speechSettings = {};
let renderer = null;
let activeId = null;     // the one finger that drives the car
let holding = false;     // ... and it is over the road (so no other finger takes over)
let scribbling = false;  // the crayon is on: the pad shows instead of the road
let demoFrame = null;    // the ghost car's animation frame
let demoId = null;       // its "rest at the house, then finish" timer
let hintId = null;       // the "no progress for a while" timer
let resizeId = null;     // the relayout after a screen turn
const timers = createTimers(); // every delayed callback, cancelled on destroy

export function initGaris(settings, gambarSpeechSettings) {
  timers.reset(); // drop leftover timers from a previous session
  speechSettings = gambarSpeechSettings || {};
  state = createGarisState({ settings });
  window.__garisState = state; // exposed for E2E tests
  const stage = document.getElementById('garisStage');
  renderer = initGarisRenderer(stage, {
    onBackToMenu: backToMenu,
    onTogglePad: () => setScribble(!scribbling),
    onWipe: () => renderer.wipe(),
  });
  stage.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  window.addEventListener('resize', onResize);

  startRoad();
}

// The next road. The very first one shows itself first (a ghost car drives
// it); every other one waits for a finger.
function startRoad() {
  renderer.hideMilestone();
  cancelDemo();
  cancelHint();
  // Before nextRoad(): that moves the phase on from 'milestone', and only
  // then does endCelebration() know the last road was the big one.
  endCelebration(state);
  nextRoad(state);
  renderer.setPhase(state.phase);
  renderer.renderRoad(state);
  if (state.phase === 'demo') runDemo();
  else armHint();
}

// ---- The ghost car ---------------------------------------------------------

// The ghost car drives from where the car stands to the house and rests
// there a moment; then the car is back where the child left it.
function runDemo() {
  cancelDemo();
  const distance = state.road.length - state.progress;
  if (distance < 1) return;
  const duration = Math.min(DEMO_MAX_MS, Math.max(DEMO_MIN_MS, (distance / DEMO_SPEED) * 1000));
  const from = state.progress;
  const started = performance.now();
  renderer.demo(true);
  const step = (now) => {
    const t = Math.min(1, (now - started) / duration);
    renderer.drawGhost(state, from + distance * easeInOut(t));
    if (t < 1) demoFrame = requestAnimationFrame(step);
    else demoId = timers.later(DEMO_HOLD_MS, finishDemo);
  };
  demoFrame = requestAnimationFrame(step);
}

function finishDemo() {
  cancelDemo();
  renderer.demo(false);
  endDemo(state); // the first road now waits for a finger
  renderer.draw(state);
  armHint();
}

function cancelDemo() {
  if (demoFrame != null) cancelAnimationFrame(demoFrame);
  demoFrame = null;
  timers.cancel(demoId);
  demoId = null;
}

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2;
}

// ---- The finger ------------------------------------------------------------

// A finger touched the road's side of the screen. Only the finger that holds
// the road drives; one that has slid off it gives way to the next touch, so a
// palm resting beside the road never blocks the finger that slides along it.
function onDown(e) {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (scribbling || e.target.closest?.('button')) return;
  if (activeId !== null && holding) return;
  activeId = e.pointerId;
  // A touch always ends the ghost car's run, so the child can start at once.
  cancelDemo();
  renderer.demo(false);
  endDemo(state);
  startDriving(state);
  renderer.hint(false); // the car stops pulsing at the first touch
  armHint();
  sample({ x: e.clientX, y: e.clientY }, true);
}

function onMove(e) {
  if (e.pointerId !== activeId || scribbling) return;
  // The finger stayed down while the next road came: it drives on where it is.
  if (state.phase === 'ready') startDriving(state);
  sample({ x: e.clientX, y: e.clientY }, false);
}

function onUp(e) {
  if (e.pointerId !== activeId) return;
  activeId = null;
  sample(null);
  armHint();
}

// One position of the driving finger (null: it lifted). The car follows the
// road under it; wherever it got to, that is where it is drawn.
function sample(point, fresh) {
  const result = drive(state, point ? { x: point.x, y: point.y, fresh } : null);
  holding = Boolean(point) && result.on;
  renderer.draw(state);
  if (result.arrived) {
    arrive();
    return;
  }
  if (result.moved) {
    if (state.hint) {
      state.hint = false;
      renderer.hint(false);
    }
    armHint();
  }
}

// ---- Arriving --------------------------------------------------------------

// The car is home: the windows light up, the horn sounds, "Sampai! Hebat!",
// then either the big milestone or the next road.
function arrive() {
  cancelHint();
  cancelDemo();
  renderer.demo(false);
  renderer.arrive();
  renderer.hint(false);
  const end = pointOnRoad(state.road, state.road.length);
  try { fireConfetti(end.x, end.y); } catch {}
  playHorn();
  // The play kit hides the play area while the stage says 'milestone', and
  // the lit house stays in view until the celebration does start.
  renderer.setPhase(state.phase === 'milestone' ? 'arrived' : state.phase);
  timers.later(HORN_MS, () => speak(ARRIVED_TEXT, speechSettings));
  if (state.phase === 'milestone') {
    timers.later(ARRIVED_MS, () => {
      renderer.setPhase('milestone');
      celebrateMilestone({
        timers,
        speechSettings,
        point: end,
        showMilestone: renderer.showMilestone,
        setMilestoneText: renderer.setMilestoneText,
        onDone: () => startRoad(),
      });
    });
    return;
  }
  timers.later(ARRIVED_MS, startRoad);
}

// "Tuut tuut!": two short blasts of a two-tone car horn (WebAudio notes, no
// sound file). Audio is decorative and never allowed to break the game.
function playHorn() {
  const ac = unlockToneAudio();
  if (!ac) return;
  try {
    const t = ac.currentTime;
    for (const offset of [0, 0.22]) {
      for (const freq of [392, 494]) {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = 'square';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, t + offset);
        gain.gain.exponentialRampToValueAtTime(0.07, t + offset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + offset + 0.17);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(t + offset);
        osc.stop(t + offset + 0.2);
      }
    }
  } catch {
    // Audio is never allowed to break the game.
  }
}

// ---- Hint ------------------------------------------------------------------

// After HINT_IDLE_MS without progress the car pulses and the ghost car shows
// the rest of the way (which re-arms the clock when it is done).
function armHint() {
  cancelHint();
  hintId = timers.later(HINT_IDLE_MS, idleHint);
}

function idleHint() {
  hintId = null;
  if (!showHint(state)) return;
  renderer.hint(true);
  runDemo();
}

function cancelHint() {
  timers.cancel(hintId);
  hintId = null;
}

// ---- The scribble pad ------------------------------------------------------

// The crayon: the road makes way for the pad. Coming back lays the road out
// again (the screen may have turned meanwhile) and the car is where it was.
function setScribble(on) {
  scribbling = on;
  renderer.setScribble(on);
  cancelDemo();
  cancelHint();
  if (on) {
    renderer.demo(false);
    endDemo(state);
    return;
  }
  renderer.renderRoad(state);
  armHint();
}

// ---- Screen changes --------------------------------------------------------

function onResize() {
  timers.cancel(resizeId);
  resizeId = timers.later(RESIZE_MS, relayout);
}

// The road is in pixels, so after the screen turned it is laid out again;
// the car keeps its place as a share of the road.
function relayout() {
  if (timers.destroyed || !renderer || scribbling) return;
  renderer.renderRoad(state);
}

export function destroyGaris() {
  cancelDemo();
  timers.destroy();
  const stage = document.getElementById('garisStage');
  stage?.removeEventListener('pointerdown', onDown);
  window.removeEventListener('pointermove', onMove);
  window.removeEventListener('pointerup', onUp);
  window.removeEventListener('pointercancel', onUp);
  window.removeEventListener('resize', onResize);
  stopSpeech();
  clearGarisStage();
  renderer = null;
  state = null;
  activeId = null;
  holding = false;
  scribbling = false;
  window.__garisState = null;
}

// Return to the Game Picker (called by the in-game back button). We dispatch a
// custom event instead of importing showGamePicker directly, to avoid a
// circular import (game-picker.js imports initGaris from this module).
function backToMenu() {
  destroyGaris();
  window.dispatchEvent(new CustomEvent('tepuq:garis-back-to-menu'));
}
