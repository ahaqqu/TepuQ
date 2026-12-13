// TariQ Taruh game loop: wires game-state, renderer, the shared drag engine,
// speech and the milestone celebration into the put-it-where-you-are-told flow
// (a photo waits on the shelf -> the voice says where it goes -> the child
// drags it there -> it lands and stays -> the room is tidy and dances -> the
// next room, with a bigger milestone every N rooms). A photo only ever lands
// on the place that was asked for; released anywhere else it glides back and
// the command is said again — there is never a "wrong" sound.
// Exposes initTaruh()/destroyTaruh() to the app router (src/game-picker.js),
// mirroring src/hitung-game/index.js. See ADR 0019.

import {
  buildPool, createTaruhState, nextTask, beginTask, taskObject, taskLine,
  placedLine, resolveDrop, endRoom, endCelebration,
} from './game-state.js';
import { initTaruhRenderer, clearTaruhStage } from './renderer.js';
import { createTimers } from '../play-kit/timers.js';
import { celebrateMilestone } from '../play-kit/milestone.js';
import { bindDrag } from '../kata-game/drag-engine.js';
import { speak, stopSpeech, playSuccessChime } from '../speech.js';
import { fireConfetti } from '../confetti.js';

export const ITEM_DONE_MS = 2600;  // a placed photo's line gets this long, then the next photo pops in (same as TepuQ Hitung's NEXT_ROUND_MS)
export const ROOM_LINE_MS = ITEM_DONE_MS; // the room's last photo too, then the room dances and "Rapi sekali!"
export const ROOM_DONE_MS = 4300;  // ... the tidy room dances this long in total, then the next room starts
export const AGAIN_MS = 900;       // a photo that came back: the command repeats this long after
export const HINT_IDLE_MS = 8000;  // no progress for this long -> the right place pulses and the command repeats
export const HINT_SHOW_MS = 2000;  // ... the place pulses this long before going quiet
export const RETURN_MS = 250;      // a photo glides back to the shelf this fast
export const RESIZE_MS = 150;      // the screen turned: lay everything out again after it settles
export const TAP_SLOP = 6;         // px — a press that moves less than this is a tap, not a drag
export const EMPTY_TITLE = 'Belum ada foto untuk dimainkan';
export const EMPTY_TEXT = 'Nyalakan minimal 1 objek lewat mode admin.';
export const ROOM_DONE_TEXT = 'Rapi sekali!';

let state = null;
let speechSettings = {};
let renderer = null;
let tile = null;             // the photo to move now
let tileCleanup = null;      // bindDrag() cleanup for `tile`
let hintIdleId = null;       // pending "show the hint" timer
let hintShowId = null;       // pending "hide the hint, re-arm" timer
let resizeId = null;         // pending relayout after a resize
let tapStart = null;         // where a press on the photo began (tap detection)
const timers = createTimers(); // every delayed callback, cancelled on destroy

export function initTaruh(objects, settings, gambarSpeechSettings) {
  timers.reset(); // drop leftover timers from a previous session
  speechSettings = gambarSpeechSettings || {};
  state = createTaruhState({ pool: buildPool(objects), settings });
  window.__taruhState = state; // exposed for E2E tests
  const stage = document.getElementById('taruhStage');
  renderer = initTaruhRenderer(stage, {
    onBackToMenu: backToMenu,
    onReplay: replayTask,
  });
  window.addEventListener('resize', onResize);

  if (state.phase === 'empty') {
    renderer.setPhase('empty');
    renderer.showEmptyState(EMPTY_TITLE, EMPTY_TEXT);
    return;
  }
  startTask();
}

// The next photo to move. Its command is always spoken: this is a
// listen-and-do game, so a command the child never hears cannot be followed.
// It comes at least ITEM_DONE_MS after the last celebration line, which has
// ended by then.
function startTask() {
  renderer.hideMilestone();
  // Before nextTask(): only then does endCelebration() know the last room was
  // the big one.
  endCelebration(state);
  const task = nextTask(state);
  if (!task) {
    renderer.setPhase('empty');
    renderer.showEmptyState(EMPTY_TITLE, EMPTY_TEXT);
    return;
  }
  if (task.newRoom) renderer.renderRoom(state.roomPlaces);
  tile = renderer.createTile(taskObject(state));
  bindTileDrag();
  beginTask(state);
  renderer.setPhase('playing');
  speak(taskLine(state), speechSettings);
  armHint();
}

// ---- Drag wiring -----------------------------------------------------------

// Bind the Kata drag engine onto the photo, unchanged. The engine snaps a tile
// onto slots whose letter matches; TariQ Taruh has no such slots, so every
// release comes back through onReject and handleDrop() decides where the photo
// landed (the engine has already left it at the release point).
function bindTileDrag() {
  unbindTile();
  if (!tile) return;
  tileCleanup = bindDrag(tile, {
    container: renderer.play,
    getSlots: () => [],
    snapDistance: () => 0,
    onSnap: () => {},
    onReject: handleDrop,
    // Slide-to-grab: a finger that starts on empty space and slides onto the
    // photo picks it up, so a toddler does not have to hit the photo with the
    // very first touch (same as TariQ Pasang).
    slideGrab: true,
  });
  // A plain tap on the photo (no drag) says the command again.
  tile.addEventListener('pointerdown', rememberTap);
  window.addEventListener('pointerup', tapReplay);
}

function unbindTile() {
  if (tile) tile.removeEventListener('pointerdown', rememberTap);
  window.removeEventListener('pointerup', tapReplay);
  tapStart = null;
  if (tileCleanup) {
    tileCleanup();
    tileCleanup = null;
  }
}

function rememberTap(e) {
  tapStart = { x: e.clientX, y: e.clientY, id: e.pointerId };
}

function tapReplay(e) {
  const start = tapStart;
  tapStart = null;
  if (!start || start.id !== e.pointerId) return;
  if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > TAP_SLOP) return;
  replayTask();
}

// The drag engine has left the photo where it was released. It lands only on
// the place that was asked for; anywhere else it glides back and the command
// repeats.
function handleDrop() {
  if (timers.destroyed || !tile) return;
  const el = tile;
  el.style.zIndex = '';
  const center = tileCenter(el);
  const placeId = renderer.placeAt(center);
  const asked = state.placeId;
  const line = taskLine(state);
  const result = resolveDrop(state, placeId);
  if (result.ignored) {
    glideHome(el);
    return;
  }
  if (!result.placed) {
    cancelHint();
    glideHome(el);
    timers.later(AGAIN_MS, () => {
      if (state.phase === 'playing') speak(line, speechSettings);
    });
    armHint();
    return;
  }

  // It sits right: confetti from where it landed, the chime, and the voice
  // names what the child just did ("Bola di atas meja! Hebat!").
  cancelHint();
  unbindTile();
  tile = null;
  renderer.placeTile(el, asked, result.slot);
  try { fireConfetti(center.x, center.y); } catch {}
  playSuccessChime();
  speak(placedLine(state, asked), speechSettings);
  renderer.setPhase(state.phase);
  if (state.phase === 'scene') finishRoom();
  else timers.later(ITEM_DONE_MS, () => startTask());
}

// The room is tidy: once the last photo's line has ended, everything hops and
// "Rapi sekali!" is said; then either the big milestone or the next room.
function finishRoom() {
  timers.later(ROOM_LINE_MS, () => {
    renderer.dance(true);
    try { fireConfetti(); } catch {}
    speak(ROOM_DONE_TEXT, speechSettings);
  });
  timers.later(ROOM_DONE_MS, () => {
    renderer.dance(false);
    if (endRoom(state)) {
      renderer.setPhase('milestone');
      celebrateMilestone({
        timers,
        speechSettings,
        showMilestone: renderer.showMilestone,
        setMilestoneText: renderer.setMilestoneText,
        onDone: () => startTask(),
      });
      return;
    }
    startTask();
  });
}

// Glide the photo back to the shelf; the glide lives in the --returning
// class and is removed once it is over.
function glideHome(el) {
  renderer.returnTile(el);
  timers.later(RETURN_MS, () => el.classList.remove('taruh-tile--returning'));
}

// Confetti bursts from the middle of the released photo.
function tileCenter(el) {
  const rect = el.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

// Speaker button (and a tap on the photo): say the command again. Only while a
// photo is waiting to be moved.
function replayTask() {
  if (!state || state.phase !== 'playing') return;
  speak(taskLine(state), speechSettings);
}

// ---- Hint ------------------------------------------------------------------

// After HINT_IDLE_MS without progress, the place that was asked for pulses for
// HINT_SHOW_MS and the command is said again, then the hint re-arms.
function armHint() {
  cancelHint();
  hintIdleId = timers.later(HINT_IDLE_MS, showHint);
}

function showHint() {
  if (state.phase !== 'playing' || !state.placeId) return;
  const placeId = state.placeId;
  renderer.hint(placeId, true);
  speak(taskLine(state), speechSettings);
  hintShowId = timers.later(HINT_SHOW_MS, () => {
    renderer.hint(placeId, false);
    armHint();
  });
}

function cancelHint() {
  timers.cancel(hintIdleId);
  timers.cancel(hintShowId);
  hintIdleId = null;
  hintShowId = null;
  renderer?.hint(null, false);
}

// ---- Screen changes --------------------------------------------------------

function onResize() {
  timers.cancel(resizeId);
  resizeId = timers.later(RESIZE_MS, relayout);
}

// The photos are positioned in pixels, so after the screen turned every
// placed photo goes back onto its place and a waiting one back onto the shelf.
function relayout() {
  if (timers.destroyed || !renderer) return;
  renderer.play.querySelectorAll('.taruh-tile').forEach((el) => {
    if (el.classList.contains('taruh-tile--placed')) {
      renderer.placeTile(el, el.dataset.place, Number(el.dataset.slot));
    } else {
      renderer.moveTileHome(el);
    }
  });
}

export function destroyTaruh() {
  timers.destroy();
  unbindTile();
  window.removeEventListener('resize', onResize);
  stopSpeech();
  clearTaruhStage();
  renderer = null;
  state = null;
  tile = null;
  window.__taruhState = null;
}

// Return to the Game Picker (called by the in-game back button). We dispatch a
// custom event instead of importing showGamePicker directly, to avoid a
// circular import (game-picker.js imports initTaruh from this module).
function backToMenu() {
  destroyTaruh();
  window.dispatchEvent(new CustomEvent('tepuq:taruh-back-to-menu'));
}
