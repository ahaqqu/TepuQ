// TepuQ Suara game loop: wires game-state, the clips, renderer, speech and the
// milestone celebration into the listen-and-match flow (the voice says
// "Dengar!" -> a sound plays and three photos pop in -> the child lifts a
// finger on the photo that makes that sound -> it answers with its sound and
// the voice names it -> a beat is left for the child to copy it -> the next
// sound, with a bigger milestone every N answers). A lift on any other photo
// only makes that photo sound and names it, then the asked sound plays again
// — there is no wrong answer. A photo is chosen where the finger LIFTS and
// only as the only finger on the screen (src/play-kit/selection.js).
// Exposes initSuara()/destroySuara() to the app router (src/game-picker.js),
// mirroring src/tubuh-game/index.js. See ADR 0021.

import {
  createSuaraState, nextRound, tapCard, showHint, endCelebration,
} from './game-state.js';
import { initSuaraRenderer, clearSuaraStage } from './renderer.js';
import { playClip, stopClips } from './audio.js';
import { createTimers } from '../play-kit/timers.js';
import { bindLiftSelection } from '../play-kit/selection.js';
import { celebrateMilestone } from '../play-kit/milestone.js';
import { speak, stopSpeech, playSuccessChime } from '../speech.js';
import { fireConfetti } from '../confetti.js';

export const LISTEN_TEXT = 'Dengar!';
export const LISTEN_MS = 900;      // "Dengar!" is said this long, then the sound plays
export const CLIP_GAP_MS = 250;    // after a clip, before the voice
export const NAME_MS = 1500;       // "<Nama>! Hebat!" lasts about this long
export const ECHO_MS = 1500;       // ... then this quiet beat is left for the child to copy the sound
export const OTHER_NAME_MS = 900;  // "<Nama>." lasts about this long
export const AGAIN_MS = 400;       // ... then this long, and the asked sound plays again
export const HINT_IDLE_MS = 8000;  // no tap for this long -> the asked photo pulses and its sound plays again
export const REPLAY_PULSE_MS = 1200; // the speaker icon bounces this long while a sound plays

let state = null;
let speechSettings = {};
let renderer = null;
let unbindSelection = null;
let idleId = null;               // pending "no tap for a while -> hint" timer
const pending = new Set();       // this round's timers: replay, pulse and the lines after a tap
const timers = createTimers();   // every delayed callback, cancelled on destroy

// Everything that belongs to the current round goes through here, so one
// clearPending() drops a half-finished "Anjing." sequence when the child
// finds the answer meanwhile.
function later(ms, fn) {
  const id = timers.later(ms, () => {
    pending.delete(id);
    fn();
  });
  pending.add(id);
  return id;
}

function clearPending() {
  pending.forEach((id) => timers.cancel(id));
  pending.clear();
  idleId = null;
}

export function initSuara(settings, gambarSpeechSettings) {
  timers.reset(); // drop leftover timers from a previous session
  speechSettings = gambarSpeechSettings || {};
  state = createSuaraState({ settings });
  window.__suaraState = state; // exposed for E2E tests
  const stage = document.getElementById('suaraStage');
  renderer = initSuaraRenderer(stage, {
    onBackToMenu: backToMenu,
    onReplay: replaySound,
  });
  unbindSelection = bindLiftSelection(stage, handleLift);
  window.addEventListener('resize', onResize);

  startRound();
}

// The next sound. "Dengar!" is always spoken first: this is a listen-and-find
// game, so a sound the child never hears cannot be matched.
function startRound() {
  renderer.hideMilestone();
  clearPending();
  // Before nextRound(): that moves the phase on from 'milestone', and only
  // then does endCelebration() know the last answer was the big one.
  endCelebration(state);
  nextRound(state);
  renderer.renderRound(state);
  renderer.setPhase('playing');
  speak(LISTEN_TEXT, speechSettings);
  later(LISTEN_MS, playAsked);
}

// Play the sound that was asked for and start the hint clock.
function playAsked() {
  if (state.phase !== 'playing' || !state.target) return;
  playClip(state.target.id);
  renderer.setSoundPlaying(true);
  later(REPLAY_PULSE_MS, () => renderer.setSoundPlaying(false));
  armHint();
}

// Speaker button: play the asked sound again. Only while one is waiting.
function replaySound() {
  if (!state || state.phase !== 'playing') return;
  clearPending();
  renderer.setSoundPlaying(false);
  playAsked();
}

// A finger lifted somewhere on the stage.
function handleLift(el, event) {
  if (timers.destroyed) return;
  const card = el?.closest?.('.su-card') || null;
  const result = tapCard(state, card?.dataset.sound);
  if (result.kind === 'none') return;
  clearPending();
  renderer.hint(null);
  renderer.setSoundPlaying(false);

  if (result.kind === 'other') {
    // Another photo: it answers with ITS sound and the voice names it
    // ("Anjing."), then the asked sound plays again.
    playClip(result.sound.id);
    renderer.react(card, false);
    if (state.hint) renderer.hint(state.target.id);
    const named = result.sound.ms + CLIP_GAP_MS;
    later(named, () => speak(`${result.sound.name}.`, speechSettings));
    later(named + OTHER_NAME_MS + AGAIN_MS, playAsked);
    return;
  }

  // The asked photo: it answers, confetti, and "Kucing! Hebat!"; then a quiet
  // beat for the child to copy the sound, and the next sound.
  playClip(result.sound.id);
  renderer.react(card, true);
  const point = liftPoint(event, card);
  try { fireConfetti(point.x, point.y); } catch {}
  // The play kit hides the board while the stage says 'milestone', and the
  // photo stays in view until the celebration does start.
  renderer.setPhase(state.phase === 'milestone' ? 'celebrating' : state.phase);
  const named = result.sound.ms + CLIP_GAP_MS;
  later(named, () => {
    playSuccessChime();
    speak(`${result.sound.name}! Hebat!`, speechSettings);
  });
  if (state.phase === 'milestone') {
    later(named + NAME_MS, () => {
      renderer.setPhase('milestone');
      celebrateMilestone({
        timers,
        speechSettings,
        point,
        showMilestone: renderer.showMilestone,
        setMilestoneText: renderer.setMilestoneText,
        onDone: () => startRound(),
      });
    });
    return;
  }
  later(named + NAME_MS + ECHO_MS, () => startRound());
}

// Confetti bursts from where the finger lifted; a lift without coordinates
// falls back to the middle of the photo.
function liftPoint(event, card) {
  if (event && (event.clientX || event.clientY)) {
    return { x: event.clientX, y: event.clientY };
  }
  const rect = card?.getBoundingClientRect?.() || { left: 0, top: 0, width: 0, height: 0 };
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

// ---- Hint ------------------------------------------------------------------

// After HINT_IDLE_MS without a tap, the asked photo pulses and its sound
// plays again (which re-arms the clock).
function armHint() {
  cancelIdle();
  idleId = later(HINT_IDLE_MS, idleHint);
}

function idleHint() {
  idleId = null;
  if (state.phase !== 'playing' || !state.target) return;
  showHint(state);
  renderer.hint(state.target.id);
  playAsked();
}

function cancelIdle() {
  if (idleId == null) return;
  timers.cancel(idleId);
  pending.delete(idleId);
  idleId = null;
}

// ---- Screen changes --------------------------------------------------------

function onResize() {
  if (renderer && state) renderer.layout(state);
}

export function destroySuara() {
  timers.destroy();
  pending.clear();
  idleId = null;
  if (unbindSelection) {
    unbindSelection();
    unbindSelection = null;
  }
  window.removeEventListener('resize', onResize);
  stopSpeech();
  stopClips();
  clearSuaraStage();
  renderer = null;
  state = null;
  window.__suaraState = null;
}

// Return to the Game Picker (called by the in-game back button). We dispatch a
// custom event instead of importing showGamePicker directly, to avoid a
// circular import (game-picker.js imports initSuara from this module).
function backToMenu() {
  destroySuara();
  window.dispatchEvent(new CustomEvent('tepuq:suara-back-to-menu'));
}
