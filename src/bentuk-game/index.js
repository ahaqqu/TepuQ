// TariQ Bentuk game loop: wires game-state, renderer, the shared drag engine,
// speech and the milestone celebration into the fit-the-shape flow (the ghost
// piece shows the way on the first board -> the child drags each piece onto
// its silhouette -> the piece snaps in and the voice names the shape -> the
// board is complete and the next one pops in, with a bigger milestone every
// N boards). A piece only ever snaps into its own shape's hole; a wrong hole
// greets it with the friendly boing and names the shape once the boing has
// ended, and empty space returns it silently — there is no losing.
// Exposes initBentuk()/destroyBentuk() to the app router (src/game-picker.js),
// mirroring src/taruh-game/index.js. See ADR 0023.

import {
  createBentukState, nextBoard, placePiece, noteMismatch, noteHintFired,
  endCelebration, snapDistanceFor, classifyRejectedDrop,
} from './game-state.js';
import { computeLayout } from './layout.js';
import { initBentukRenderer, clearBentukStage } from './renderer.js';
import { createTimers } from '../play-kit/timers.js';
import { celebrateMilestone } from '../play-kit/milestone.js';
import { bindDrag, snapToSlot } from '../kata-game/drag-engine.js';
import { tileAtPoint } from '../kata-game/slots.js';
import { speak, stopSpeech, playSuccessChime, playTryAgainSfx } from '../speech.js';
import { fireConfetti } from '../confetti.js';

export const DEMO_GLIDE_MS = 1400; // the ghost piece glides from the tray to its hole
export const DEMO_SETTLE_MS = 600; // ... rests there with a small pulse ...
export const DEMO_FADE_MS = 400;   // ... and fades away
export const HINT_GHOST_MS = 900;  // the hint's short ghost glide
export const HINT_IDLE_MS = 8000;  // no progress for this long -> piece + hole pulse
export const HINT_SHOW_MS = 2000;  // ... they pulse this long before going quiet
export const RETURN_MS = 250;      // a rejected piece glides back to the tray this fast
export const BOING_NAME_MS = 1200; // the boing plays first, the shape name is said after it
export const NEXT_BOARD_MS = 2000; // a finished board celebrates, then the next one pops in
export const RESIZE_MS = 150;      // the screen turned: lay everything out again after it settles
export const SLIDE_GRAB_MARGIN = 8; // px — the same pickup margin the drag engine uses
export const PROMPT_TEXT = 'Pasang bentuknya.';
export const PICKUP_LINES = {
  lingkaran: 'Ini lingkaran.',
  persegi: 'Ini persegi.',
  segitiga: 'Ini segitiga.',
};
export const CORRECT_LINES = {
  lingkaran: 'Lingkaran! Hebat!',
  persegi: 'Persegi! Hebat!',
  segitiga: 'Segitiga! Hebat!',
};

let state = null;
let speechSettings = {};
let renderer = null;
let layout = null;        // computeLayout() result for the board on screen
let grabbedShape = null;  // the shape of the piece being dragged (named at pickup)
let demoFrame = null;     // the ghost demo's animation frame
let demoId = null;        // its pending "settle, fade" timers
let boingNameId = null;   // pending "name the shape once the boing has ended" timer
let hintIdleId = null;    // pending "show the hint" timer
let hintShowId = null;    // pending "hide the hint, re-arm" timer
let resizeId = null;      // pending relayout after a resize
let armedGrab = null;     // a press on empty space that may slide onto a piece
const timers = createTimers(); // every delayed callback, cancelled on destroy
const dragCleanups = [];  // bindDrag() cleanups for the pieces on screen

export function initBentuk(settings, gambarSpeechSettings) {
  timers.reset(); // drop leftover timers from a previous session
  speechSettings = gambarSpeechSettings || {};
  state = createBentukState({ settings });
  const stage = document.getElementById('bentukStage');
  renderer = initBentukRenderer(stage, {
    onBackToMenu: backToMenu,
    onReplay: replayPrompt,
  });
  stage.addEventListener('pointerdown', onStageDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerEnd);
  window.addEventListener('pointercancel', onPointerEnd);
  window.addEventListener('resize', onResize);

  startBoard();
}

// The next board. The very first one (and every board after a hard one)
// shows itself first (a ghost piece glides to its hole); every other one
// waits for the child straight away.
function startBoard() {
  renderer.hideMilestone();
  cancelDemo();
  cancelBoingName();
  cancelHint();
  cancelGrab();
  // Before nextBoard(): that moves the phase on from 'milestone', and only
  // then does endCelebration() know the last board was the big one.
  endCelebration(state);
  nextBoard(state);
  layout = computeBoardLayout();
  renderer.renderBoard(state, layout);
  bindPieceDrags();
  renderer.setPhase(state.phase);
  refreshState();
  if (state.phase === 'demo') runDemo();
  else {
    // The child may act straight away: the prompt is spoken, the clock arms.
    speak(PROMPT_TEXT, speechSettings);
    armHint();
  }
}

// The demo is over (a touch skipped it, or it ran its course): the board
// waits for the child. When the touch landed on a piece that pickup is about
// to speak the name, so no prompt may cut it short (Decision 22).
function skipDemo(sayPrompt) {
  if (!state || state.phase !== 'demo') return;
  cancelDemo();
  state.phase = 'playing';
  renderer.setPhase('playing');
  refreshState();
  if (sayPrompt) speak(PROMPT_TEXT, speechSettings);
  armHint();
}

// ---- The ghost demo ---------------------------------------------------------

// The ghost piece glides from its tray cell to the first hole, settles with
// a small pulse, fades away — then the board is the child's.
function runDemo() {
  cancelGhostGlide();
  const shape = state.holes[0];
  const from = trayCellCenter(shape);
  const to = holeCenter(shape);
  if (!from || !to) {
    skipDemo(true);
    return;
  }
  renderer.showGhost(shape);
  renderer.moveGhost(from.x, from.y);
  const started = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - started) / DEMO_GLIDE_MS);
    const k = easeInOut(t);
    renderer.moveGhost(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k);
    if (t < 1) demoFrame = requestAnimationFrame(step);
    else {
      renderer.pulseGhost(true);
      demoId = timers.later(DEMO_SETTLE_MS, () => {
        renderer.pulseGhost(false);
        renderer.fadeGhost(true);
        demoId = timers.later(DEMO_FADE_MS, finishDemo);
      });
    }
  };
  demoFrame = requestAnimationFrame(step);
}

// The demo ran its course: the board waits for the child.
function finishDemo() {
  cancelGhostGlide();
  skipDemo(true);
}

function cancelDemo() {
  cancelGhostGlide();
  renderer?.hideGhost();
}

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2;
}

// ---- The finger -------------------------------------------------------------

// A touch anywhere on the stage ends the ghost demo at once, so the child
// can start immediately — and exactly one line plays: the touched piece's
// name, or the prompt for a touch anywhere else. A touch on a piece is also
// a pickup: the piece is named the instant it is taken (Decision 22).
function onStageDown(e) {
  if (!state || timers.destroyed) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (e.target.closest?.('button')) return;
  // One drag at a time: while a piece is already being dragged, another
  // pressed finger neither names nor grabs anything (the drag engine ignores
  // it too — toddler-safe, like every Kata-engine game).
  if (renderer.loosePieceEls().some((el) => el.classList.contains('dragging'))) return;
  const shape = pieceShapeAt(e.target);
  if (state.phase === 'demo') {
    // Exactly one line plays: the touched piece's name, else the prompt.
    skipDemo(!shape);
    if (shape) pickup(shape);
    return;
  }
  if (shape) {
    pickup(shape);
    return;
  }
  // A press on empty space: it may slide onto a piece and pick it up there
  // (the drag engine's slide-to-grab); the piece is named at that instant.
  armedGrab = { id: e.pointerId, named: false };
}

// The shape of the loose piece this event landed on, or null.
function pieceShapeAt(target) {
  const piece = target.closest?.('.bentuk-piece');
  return piece && !piece.classList.contains('placed') ? piece.dataset.shape : null;
}

// A piece was taken — on the press, or picked up mid-slide: cancel whatever
// was pending, name it, and restart the hint clock.
function pickup(shape) {
  cancelBoingName();
  cancelGrab();
  cancelHint();
  grabbedShape = shape;
  state.hint = false;
  armHint();
  speak(PICKUP_LINES[shape] || '', speechSettings);
}

// A press on empty space slides: name the first loose piece the finger
// reaches, exactly when the drag engine picks it up.
function onPointerMove(e) {
  if (!armedGrab || e.pointerId !== armedGrab.id || armedGrab.named) return;
  if (e.buttons === 0) { cancelGrab(); return; } // hover: the press is gone
  const shape = pieceAtPoint({ x: e.clientX, y: e.clientY });
  if (!shape) return;
  armedGrab.named = true;
  pickup(shape);
}

function pieceAtPoint(point) {
  const boxes = renderer ? renderer.loosePieceEls().map((el) => el.getBoundingClientRect()) : [];
  const index = tileAtPoint(point, boxes, SLIDE_GRAB_MARGIN);
  return index === -1 ? null : renderer.loosePieceEls()[index].dataset.shape;
}

function onPointerEnd(e) {
  if (armedGrab && e.pointerId === armedGrab.id) cancelGrab();
}

function cancelGrab() {
  armedGrab = null;
}

// ---- Drag wiring ------------------------------------------------------------

// Bind the Kata drag engine onto every piece, unchanged. The engine snaps a
// tile only onto an unfilled slot whose `letter` equals the tile's
// `data-letter`, so every piece carries its shape id as that key and hole i
// reports its shape: a piece can then only ever snap into its own shape's
// hole, which is exactly Bentuk's rule (Pasang's trick with shape ids).
function bindPieceDrags() {
  dragCleanups.forEach((fn) => fn());
  dragCleanups.length = 0;
  renderer.loosePieceEls().forEach((pieceEl) => {
    const cleanup = bindDrag(pieceEl, {
      container: renderer.play,
      getSlots: getLiveHoles,
      snapDistance: () => snapDistanceFor(layout.cell),
      onSnap: handleSnap,
      onReject: handleReject,
      // Slide-to-grab: a finger that starts on empty space in the play area
      // and slides onto a piece picks it up, so a toddler does not have to
      // hit the piece with the very first touch (same as TariQ Pasang).
      slideGrab: true,
    });
    dragCleanups.push(cleanup);
  });
}

// Live hole list for the drag engine, in viewport coordinates, read fresh
// from the DOM on every call (never cached across layout changes).
function getLiveHoles() {
  const placed = state?.placed || [];
  return renderer.holeEls().map((el, index) => {
    const rect = el.getBoundingClientRect();
    return {
      index,
      letter: el.dataset.shape,
      center: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
      filled: Boolean(placed[index]),
    };
  });
}

function handleSnap(tileIndex, slotIndex) {
  if (timers.destroyed || !state) return;
  const shape = state.holes[slotIndex];
  if (!shape) return;
  const pieceEl = renderer.pieceEl(shape);
  const result = placePiece(state, shape);
  if (result.ignored) {
    // The engine matched a hole but the move does not count (the phase
    // changed mid-drag): glide the piece home, no sound.
    if (grabbedShape) returnPieceHome(grabbedShape);
    refreshState();
    return;
  }
  cancelHint();
  grabbedShape = null;
  const holeEl = renderer.holeEls()[slotIndex];
  if (pieceEl && holeEl) {
    // Move the piece to the hole's centre in play-area coordinates, exactly
    // like TariQ Kata's handleSnap.
    const areaRect = renderer.play.getBoundingClientRect();
    const holeRect = holeEl.getBoundingClientRect();
    snapToSlot(pieceEl, {
      x: holeRect.left + holeRect.width / 2 - areaRect.left,
      y: holeRect.top + holeRect.height / 2 - areaRect.top,
    }, areaRect);
    pieceEl.classList.add('placed');
  }
  renderer.markPlaced(shape);
  renderer.setPlaced(result.placedCount);
  refreshState();
  // The voice is the reward, the same single line whether or not this piece
  // completes the board (Decision 22) — no extra "board complete" line.
  speak(CORRECT_LINES[shape] || '', speechSettings);
  if (result.complete) finishBoard();
  else armHint();
}

// The engine has left the piece exactly where it was dropped. Was the drop
// inside another hole's rectangle (friendly "boing", then the shape's name)
// or in empty space (a silent glide home)?
function handleReject() {
  if (timers.destroyed || !state) return;
  const shape = grabbedShape;
  if (!shape) return;
  grabbedShape = null;
  const pieceEl = renderer.pieceEl(shape);
  if (!pieceEl) return;
  pieceEl.style.zIndex = '';
  const rect = pieceEl.getBoundingClientRect();
  const center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  const verdict = classifyRejectedDrop(center, getHoleRects());
  if (verdict.kind === 'wrong-hole') {
    playTryAgainSfx();
    noteMismatch(state);
    // The shape's name is said once the boing has ended (Decision 5);
    // cancelled by any pickup, board change or destroy.
    boingNameId = timers.later(BOING_NAME_MS, () => {
      boingNameId = null;
      speak(PICKUP_LINES[shape] || '', speechSettings);
    });
  }
  returnPieceHome(shape);
  refreshState();
  armHint();
}

function getHoleRects() {
  return renderer.holeEls().map((el, index) => {
    const rect = el.getBoundingClientRect();
    return { index, x: rect.left, y: rect.top, w: rect.width, h: rect.height };
  });
}

// Glide a piece back to its tray cell; the glide lives in the --returning
// class and is removed once it is over.
function returnPieceHome(shape) {
  const pieceEl = renderer.pieceEl(shape);
  if (!pieceEl) return;
  renderer.returnPiece(shape);
  timers.later(RETURN_MS, () => pieceEl.classList.remove('bentuk-piece--returning'));
}

// ---- Board complete ---------------------------------------------------------

// Every hole is filled: confetti from the board centre and the chime — the
// completing piece has just said its own line (Decision 7). Then either the
// big milestone or the next board.
function finishBoard() {
  cancelHint();
  const point = renderer.boardCenter();
  try { fireConfetti(point?.x ?? null, point?.y ?? null); } catch {}
  playSuccessChime();
  renderer.setPhase('celebrating');
  timers.later(NEXT_BOARD_MS, () => {
    if (state.phase === 'milestone') {
      // The play kit hides the play area only once the overlay shows, so the
      // phase becomes 'milestone' exactly here (ADR 0021/0022 lesson).
      renderer.setPhase('milestone');
      celebrateMilestone({
        timers,
        speechSettings,
        point,
        showMilestone: renderer.showMilestone,
        setMilestoneText: renderer.setMilestoneText,
        onDone: () => startBoard(),
      });
      return;
    }
    startBoard();
  });
}

// ---- Hint -------------------------------------------------------------------

// After HINT_IDLE_MS without progress the matching piece and its hole pulse
// together, a short ghost glide repeats the demonstration and the prompt is
// said again; then the clock arms once more. Called at the board start and
// after every pickup, snap and return; never outside 'playing'.
function armHint() {
  cancelHint();
  if (timers.destroyed || state.phase !== 'playing') return;
  hintIdleId = timers.later(HINT_IDLE_MS, fireHint);
}

function fireHint() {
  hintIdleId = null;
  if (state.phase !== 'playing') return;
  const holeIndex = state.placed.indexOf(false);
  if (holeIndex === -1) return;
  const shape = state.holes[holeIndex];
  noteHintFired(state);
  refreshState();
  renderer.hint(shape, true);
  runGhostGlide(shape);
  speak(PROMPT_TEXT, speechSettings);
  hintShowId = timers.later(HINT_SHOW_MS, () => {
    renderer.hint(shape, false);
    armHint();
  });
}

// The hint's short ghost: the piece glides once from its tray cell to its
// hole and disappears.
function runGhostGlide(shape, duration = HINT_GHOST_MS) {
  const from = trayCellCenter(shape);
  const to = holeCenter(shape);
  if (!from || !to) return;
  cancelGhostGlide();
  renderer.showGhost(shape);
  renderer.moveGhost(from.x, from.y);
  const started = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - started) / duration);
    const k = easeInOut(t);
    renderer.moveGhost(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k);
    if (t < 1) demoFrame = requestAnimationFrame(step);
    else {
      demoFrame = null;
      renderer.fadeGhost(true);
      demoId = timers.later(DEMO_FADE_MS, () => {
        demoId = null;
        renderer.hideGhost();
      });
    }
  };
  demoFrame = requestAnimationFrame(step);
}

function cancelGhostGlide() {
  if (demoFrame != null) cancelAnimationFrame(demoFrame);
  demoFrame = null;
  timers.cancel(demoId);
  demoId = null;
}

function cancelHint() {
  timers.cancel(hintIdleId);
  timers.cancel(hintShowId);
  hintIdleId = null;
  hintShowId = null;
  // A hint that was mid-demonstration goes too: the child is acting instead.
  cancelGhostGlide();
  renderer?.hint(null, false);
  renderer?.hideGhost();
}

function cancelBoingName() {
  timers.cancel(boingNameId);
  boingNameId = null;
}

// ---- Centres ----------------------------------------------------------------

// The middle of a piece's tray cell (play-area px), read from the DOM so the
// layout on screen is the truth.
function trayCellCenter(shape) {
  const pieceEl = renderer?.pieceEl(shape);
  const areaRect = renderer?.play.getBoundingClientRect();
  if (!pieceEl || !areaRect) return null;
  const rect = pieceEl.getBoundingClientRect();
  return {
    x: rect.left + rect.width / 2 - areaRect.left,
    y: rect.top + rect.height / 2 - areaRect.top,
  };
}

// The middle of a shape's hole (play-area px).
function holeCenter(shape) {
  const holeEl = renderer?.holeEls().find((el) => el.dataset.shape === shape);
  const areaRect = renderer?.play.getBoundingClientRect();
  if (!holeEl || !areaRect) return null;
  const rect = holeEl.getBoundingClientRect();
  return {
    x: rect.left + rect.width / 2 - areaRect.left,
    y: rect.top + rect.height / 2 - areaRect.top,
  };
}

// ---- Screen changes ---------------------------------------------------------

function onResize() {
  timers.cancel(resizeId);
  resizeId = timers.later(RESIZE_MS, relayout);
}

// The pieces are positioned in pixels, so after the screen turned the board
// is laid out again; placed pieces stay placed.
function relayout() {
  if (timers.destroyed || !renderer || !state) return;
  layout = computeBoardLayout();
  renderer.layoutBoard(state, layout);
  refreshState();
}

// Largest board + tray that fit the play area right now (see layout.js).
function computeBoardLayout() {
  const rect = renderer.play.getBoundingClientRect();
  return computeLayout({
    areaW: rect.width,
    areaH: rect.height,
    count: state.holes.length,
  });
}

// ---- Speech -----------------------------------------------------------------

// Speaker button: say the prompt again, only while the board waits.
function replayPrompt() {
  if (!state || state.phase !== 'playing') return;
  speak(PROMPT_TEXT, speechSettings);
}

// ---- E2E state mirror -------------------------------------------------------

// Expose the state for E2E tests: viewport centres of every hole and of every
// piece's tray cell, so a test can drag with the mouse without measuring.
function refreshState() {
  if (timers.destroyed || !state || !renderer || !layout) {
    window.__bentukState = null;
    return;
  }
  const areaRect = renderer.play.getBoundingClientRect();
  const slots = renderer.holeEls().map((el) => {
    const rect = el.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  });
  const tray = (state.tray || []).map((shape, index) => {
    const pieceEl = renderer.pieceEl(shape);
    if (pieceEl && pieceEl.classList.contains('placed')) {
      const holeIndex = state.holes.indexOf(shape);
      return { x: slots[holeIndex]?.x ?? 0, y: slots[holeIndex]?.y ?? 0 };
    }
    const x = layout.tray.x + index * (layout.cell + layout.gap) + layout.cell / 2;
    const y = layout.tray.y + layout.cell / 2;
    return { x: Math.round(x + areaRect.left), y: Math.round(y + areaRect.top) };
  });
  window.__bentukState = {
    phase: state.phase,
    boardIndex: state.boardIndex,
    stage: state.stage,
    holes: [...state.holes],
    trayOrder: [...state.tray],
    colours: { ...state.colours },
    placed: [...(state.placed || [])],
    placedCount: state.placedCount,
    mismatches: state.mismatches,
    hintsFired: state.hintsFired,
    boardsDone: state.boardsDone,
    successes: state.successes,
    hint: state.hint,
    settings: state.settings,
    slots,
    tray,
  };
}

// ---- Shutdown ---------------------------------------------------------------

export function destroyBentuk() {
  cancelGhostGlide();
  timers.destroy();
  const stage = document.getElementById('bentukStage');
  stage?.removeEventListener('pointerdown', onStageDown);
  window.removeEventListener('pointermove', onPointerMove);
  window.removeEventListener('pointerup', onPointerEnd);
  window.removeEventListener('pointercancel', onPointerEnd);
  window.removeEventListener('resize', onResize);
  dragCleanups.forEach((fn) => fn());
  dragCleanups.length = 0;
  stopSpeech();
  clearBentukStage();
  renderer = null;
  state = null;
  layout = null;
  grabbedShape = null;
  armedGrab = null;
  window.__bentukState = null;
}

// Return to the Game Picker (called by the in-game back button). We dispatch a
// custom event instead of importing showGamePicker directly, to avoid a
// circular import (game-picker.js imports initBentuk from this module).
function backToMenu() {
  destroyBentuk();
  window.dispatchEvent(new CustomEvent('tepuq:bentuk-back-to-menu'));
}
