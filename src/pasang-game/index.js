// TariQ Pasang game loop: wires game-state, renderer and the TariQ Kata drag
// engine into the assemble flow (the name is spoken -> the toddler drags each
// piece into its own place -> small celebration -> next picture, with a bigger
// milestone every N finished pictures). Exposes initPasang()/destroyPasang()
// to the app router (src/game-picker.js), mirroring src/cari-game/index.js.

import {
  buildPool, createPasangState, nextPuzzle, startPuzzle, placePiece,
  endCelebration, markPuzzleBroken, fitLayout, cellPosition, trayOrder,
  snapDistanceFor, classifyRejectedDrop,
} from './game-state.js';
import {
  initPasangRenderer, clearPasangStage, clearPicture, renderPicture,
  layoutPicture, resolvePictureSource, markPiecePlaced, setBoardComplete,
  setPhase, setPlacedCount, setPromptActive, showMilestone, setMilestoneText,
  hideMilestone, showEmptyState, getPlayAreaEl, getBoardEl, getSlotEls,
  getPieceEls,
} from './renderer.js';
// The Kata drag engine is reused unchanged: it moves pieces with left/top
// relative to its container and snaps a piece only onto an unfilled slot
// whose `letter` equals the piece's `data-letter`.
import { bindDrag, snapToSlot } from '../kata-game/drag-engine.js';
import {
  speakOrPlay, speak, stopSpeech, playSuccessChime, playVictoryChime,
  playTryAgainSfx,
} from '../speech.js';
import { fireConfetti } from '../confetti.js';
import { fetchCurrentUser } from '../sync-client.js';

export const COMPLETE_MS = 2000;         // a finished picture celebrates, then the next one pops in
export const HINT_IDLE_MS = 8000;        // no progress for this long -> pulse one loose piece + its place
export const HINT_SHOW_MS = 2000;        // how long the hint pulses before going quiet again
export const MILESTONE_SPEAK_MS = 1600;  // the congratulation starts this far into the milestone
export const MILESTONE_PAUSE_MS = 10000; // the milestone lasts this long, the same as TepuQ Cari's
export const RETURN_MS = 250;            // a rejected piece glides back to the tray this fast
export const PROMPT_PULSE_MS = 1500;     // how long the speaker icon bounces when the name is said

const GAP_MIN_PX = 12; // minimum board/tray gap, grown to ~2vmin on bigger screens

let state = null;
let speechSettings = {};
let destroyed = false;
let resizeListener = null;
const pendingTimers = new Set(); // every delayed callback, cancelled on destroy
let promptTimerId = null;        // pending "stop the speaker-icon pulse" timer
let hintIdleId = null;           // pending "show the hint" timer
let hintShowId = null;           // pending "hide the hint, re-arm" timer
const dragCleanups = [];         // bindDrag cleanups for the pieces on screen
let layout = null;               // fitLayout() result for the picture on screen
let currentAspect = 1;           // the picture's natural aspect, kept for resize relayout
let trayCells = [];              // trayOrder(): trayCells[pieceIndex] = tray cell of that piece
let milestoneUser = null;

// All delayed work goes through here: ids are tracked so destroy can cancel
// everything, and the callback never runs after destroyPasang().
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
  promptTimerId = null;
  hintIdleId = null;
  hintShowId = null;
}

export function initPasang(objects, settings, gambarSpeechSettings) {
  destroyed = false;
  clearTimers(); // drop leftover timers from a previous session
  speechSettings = gambarSpeechSettings || {};
  milestoneUser = null;
  layout = null;
  currentAspect = 1;
  trayCells = [];

  state = createPasangState({ pool: buildPool(objects), settings });
  initPasangRenderer(document.getElementById('pasangStage'), {
    onReplay: replayName,
    onBackToMenu: backToMenu,
  });
  resizeListener = () => relayout();
  window.addEventListener('resize', resizeListener);

  startPicture();
}

// ---- Picture lifecycle -----------------------------------------------------

function startPicture() {
  if (destroyed) return;
  cancelHint();
  hideMilestone();
  endCelebration(state);
  clearPicture();
  nextPuzzle(state); // phase becomes 'empty' when the pool has no photo left
  setPhase(state.phase, state.successes);
  presentPicture();
}

// The puzzle is drawn but its photo must load before pieces can be cut.
// A broken photo drops that object from the pool (markPuzzleBroken advances
// to the next picture) and this retries; the pool shrinks every retry, so
// the loop always ends in a picture or the empty state.
async function presentPicture() {
  if (destroyed) return;
  if (!state.puzzle) {
    // Every path into the empty state (an empty pool at start, or every photo
    // failing to load) funnels through here. Mark the stage 'empty' the same
    // way startPicture() does: after markPuzzleBroken() emptied the pool, the
    // attributes would otherwise keep the stale 'loading' from the last try.
    setPhase(state.phase, state.successes);
    showEmptyState();
    refreshState();
    return;
  }
  const obj = poolObject(state.puzzle.objectId);
  if (!obj) {
    markPuzzleBroken(state);
    return presentPicture();
  }
  const src = resolvePictureSource(obj);
  let size = null;
  try {
    size = await loadImage(src);
  } catch {
    size = null;
  }
  if (destroyed) return;
  if (!size || !size.h) {
    markPuzzleBroken(state);
    return presentPicture();
  }
  showPicture(obj, src, size.w / size.h);
}

function showPicture(obj, src, aspect) {
  currentAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  layout = computeLayout();
  trayCells = trayOrder(state.puzzle.pieces, state.rng);
  renderPicture(state.puzzle, layout, src, trayCells);
  bindPieceDrags();
  startPuzzle(state);
  setPhase(state.phase, state.successes);
  refreshState();
  sayName(obj);
  armHint();
}

// Largest board + tray that fit the play area right now (board above the
// tray, or side by side on wide screens; whichever shows the bigger pieces).
function computeLayout() {
  const rect = getPlayAreaEl().getBoundingClientRect();
  const vmin = Math.min(window.innerWidth, window.innerHeight);
  const gap = Math.max(GAP_MIN_PX, Math.round(vmin * 0.02));
  return fitLayout({
    areaW: rect.width,
    areaH: rect.height,
    gap,
    aspect: currentAspect,
    cols: state.puzzle.cols,
    rows: state.puzzle.rows,
  });
}

// Window rotate/resize: re-fit the same picture. Placed pieces go back to
// their slots, loose ones to their tray cells; a drag already in progress may
// land oddly, which is fine for a puzzle.
function relayout() {
  if (destroyed || !state?.puzzle || !layout) return;
  layout = computeLayout();
  layoutPicture(state.puzzle, layout, trayCells);
  refreshState();
}

function poolObject(objectId) {
  return state.pool.find((o) => o?.id === objectId) || null;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => reject(new Error('picture failed to load'));
    img.src = src;
  });
}

// ---- Drag wiring -----------------------------------------------------------

// Bind the Kata drag engine onto each piece, unchanged. The engine snaps a
// tile only onto an unfilled slot whose `letter` equals the tile's
// `data-letter`, so every piece carries its own index as that key and slot i
// reports the same String(i): a piece can then only ever snap into its own
// place, which is exactly Pasang's rule.
function bindPieceDrags() {
  dragCleanups.forEach((fn) => fn());
  dragCleanups.length = 0;
  getPieceEls().forEach((pieceEl) => {
    const cleanup = bindDrag(pieceEl, {
      container: getPlayAreaEl(),
      getSlots: getLiveSlots,
      snapDistance: () => snapDistanceFor(layout.pieceW, layout.pieceH),
      onSnap: handleSnap,
      onReject: handleReject,
      // Slide-to-grab: a finger that starts on empty space in the play area
      // and slides onto a piece picks it up, so a toddler does not have to
      // hit the piece with the very first touch (same as TariQ Kata).
      slideGrab: true,
    });
    dragCleanups.push(cleanup);
  });
}

// Live slot list for the drag engine, in viewport coordinates, read fresh
// from the DOM on every call (never cached across layout changes).
function getLiveSlots() {
  const placed = state?.puzzle?.placed || [];
  return getSlotEls().map((el, index) => {
    const rect = el.getBoundingClientRect();
    return {
      index,
      letter: String(index),
      center: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
      filled: Boolean(placed[index]),
    };
  });
}

function handleSnap(pieceIndex, slotIndex) {
  if (destroyed) return;
  const pieceEl = getPieceEls()[pieceIndex];
  const result = placePiece(state, pieceIndex);
  if (result.ignored) {
    // The engine matched a slot but the move does not count (the phase
    // changed mid-drag): glide the piece home, no sound.
    if (pieceEl) returnPieceToTray(pieceIndex);
    return;
  }
  cancelHint();
  const slotEl = getSlotEls()[slotIndex];
  markPiecePlaced(slotIndex);
  if (pieceEl && slotEl) {
    // Move the piece to the slot's centre in play-area coordinates, exactly
    // like TariQ Kata's handleSnap.
    const areaRect = getPlayAreaEl().getBoundingClientRect();
    const slotRect = slotEl.getBoundingClientRect();
    const slotCenter = {
      x: slotRect.left + slotRect.width / 2 - areaRect.left,
      y: slotRect.top + slotRect.height / 2 - areaRect.top,
    };
    snapToSlot(pieceEl, slotCenter, areaRect);
    pieceEl.classList.add('placed');
  }
  setPlacedCount(state.puzzle.placedCount);
  refreshState();
  if (result.complete) finishPicture();
  else armHint();
}

// The engine has left the piece exactly where it was dropped. Was the drop
// inside a slot's rectangle (friendly "boing", bounce home) or in empty space
// (silent glide home)?
function handleReject(pieceIndex) {
  if (destroyed) return;
  const pieceEl = getPieceEls()[pieceIndex];
  if (!pieceEl) return;
  pieceEl.style.zIndex = '';
  const rect = pieceEl.getBoundingClientRect();
  const center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  const verdict = classifyRejectedDrop(center, getSlotRects());
  if (verdict.kind === 'wrong-slot') playTryAgainSfx();
  returnPieceToTray(pieceIndex);
  armHint();
}

function getSlotRects() {
  return getSlotEls().map((el, index) => {
    const rect = el.getBoundingClientRect();
    return { index, x: rect.left, y: rect.top, w: rect.width, h: rect.height };
  });
}

function trayCellPosition(pieceIndex) {
  return cellPosition(layout.tray, layout.pieceW, layout.pieceH, state.puzzle.cols, trayCells[pieceIndex]);
}

// Glide a piece back to its tray cell: the transition lives in the
// --returning class and is removed once the glide is over.
function returnPieceToTray(pieceIndex) {
  const pieceEl = getPieceEls()[pieceIndex];
  if (!pieceEl || !layout) return;
  pieceEl.classList.remove('snapped');
  const pos = trayCellPosition(pieceIndex);
  pieceEl.classList.add('pasang-piece--returning');
  // Set the new left/top one frame later so the transition class is in
  // effect when the move starts (same pattern as Kata's keyboard glide).
  requestAnimationFrame(() => {
    if (destroyed) return;
    pieceEl.style.left = `${pos.x}px`;
    pieceEl.style.top = `${pos.y}px`;
  });
  later(RETURN_MS, () => pieceEl.classList.remove('pasang-piece--returning'));
}

// ---- Hint ------------------------------------------------------------------

// After HINT_IDLE_MS without progress, pulse the first loose piece and its
// place together for HINT_SHOW_MS, then arm again. Called when a picture
// starts and after every snap and every return; never outside 'playing'.
function armHint() {
  cancelHint();
  if (destroyed || state?.phase !== 'playing') return;
  hintIdleId = later(HINT_IDLE_MS, () => {
    if (destroyed || state.phase !== 'playing') return;
    const index = state.puzzle?.placed.indexOf(false);
    if (index === -1 || index == null) return;
    getPieceEls()[index]?.classList.add('pasang-hint');
    getSlotEls()[index]?.classList.add('pasang-hint');
    hintShowId = later(HINT_SHOW_MS, () => {
      getPieceEls()[index]?.classList.remove('pasang-hint');
      getSlotEls()[index]?.classList.remove('pasang-hint');
      armHint();
    });
  });
}

function cancelHint() {
  cancelTimer(hintIdleId);
  cancelTimer(hintShowId);
  hintIdleId = null;
  hintShowId = null;
  getPieceEls().forEach((el) => el.classList.remove('pasang-hint'));
  getSlotEls().forEach((el) => el.classList.remove('pasang-hint'));
}

// ---- Speech ----------------------------------------------------------------

// Say the picture's name (parent recording if there is one, otherwise TTS)
// and pulse the speaker button while it plays.
function sayName(obj) {
  if (destroyed || !obj) return;
  speakOrPlay(obj, speechSettings);
  setPromptActive(true);
  cancelTimer(promptTimerId);
  promptTimerId = later(PROMPT_PULSE_MS, () => setPromptActive(false));
}

// Speaker button: repeat the name, only while waiting for the child to drag.
function replayName() {
  if (state?.phase !== 'playing') return;
  sayName(poolObject(state.puzzle?.objectId));
}

// ---- Celebrations ----------------------------------------------------------

function finishPicture() {
  cancelHint();
  const point = pictureCenter();
  if (state.phase === 'milestone') celebrateMilestone(point);
  else celebrateSmall(point);
}

// Every finished picture that is not a milestone: the outlines fade, the
// whole photo pops in, confetti bursts from the picture's centre, the chime
// plays and the name is said once more; then the next picture.
function celebrateSmall(point) {
  setPhase('celebrating', state.successes);
  setBoardComplete();
  refreshState();
  try { fireConfetti(point.x, point.y); } catch {}
  playSuccessChime();
  sayName(poolObject(state.puzzle.objectId));
  later(COMPLETE_MS, startPicture);
}

// Every celebrateEvery-th finished picture: mirrors celebrateMilestone() in
// src/cari-game/index.js — confetti waves, a personalized "Kamu hebat!"
// overlay and voice line, then a ~10s pause before the next picture. Drags
// during the pause are already ignored (phase is not 'playing').
function celebrateMilestone(point) {
  milestoneUser = null;
  setPhase('milestone', state.successes);
  setBoardComplete();
  refreshState();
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
    speak(text, speechSettings, () => {
      // stopSpeech() in destroyPasang() can fire onend: never cheer over the menu.
      if (destroyed) return;
      try { playVictoryChime(); } catch {}
    });
  });
  later(MILESTONE_PAUSE_MS, startPicture);
}

function pictureCenter() {
  const rect = (getBoardEl() || getPlayAreaEl()).getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

// ---- E2E state mirror ------------------------------------------------------

// Expose the state for E2E tests: viewport centres of every slot and of every
// piece's current home (its tray cell while loose, its slot once placed).
function refreshState() {
  if (destroyed || !state) {
    window.__pasangState = null;
    return;
  }
  if (!state.puzzle) {
    // The empty state (empty pool at start, or every photo failed to load):
    // keep the mirror consistent with the stage's data-phase so E2E can read
    // phase 'empty'. destroyPasang() still clears the mirror entirely.
    window.__pasangState = {
      phase: state.phase,
      successes: state.successes,
      settings: state.settings,
      puzzle: null,
      slots: [],
      tray: [],
    };
    return;
  }
  const placed = state.puzzle.placed;
  const areaRect = getPlayAreaEl()?.getBoundingClientRect();
  const slots = getSlotEls().map((el, index) => {
    const rect = el.getBoundingClientRect();
    return { index, x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  });
  const tray = getPieceEls().map((el, index) => {
    if (placed[index]) return { index, x: slots[index]?.x ?? 0, y: slots[index]?.y ?? 0 };
    const pos = trayCellPosition(index);
    return {
      index,
      x: pos.x + layout.pieceW / 2 + (areaRect?.left ?? 0),
      y: pos.y + layout.pieceH / 2 + (areaRect?.top ?? 0),
    };
  });
  window.__pasangState = {
    phase: state.phase,
    successes: state.successes,
    settings: state.settings,
    puzzle: {
      objectId: state.puzzle.objectId,
      // E2E convenience: the picture's display name, so a test can assert
      // that the spoken line equals the picture's name.
      objectName: poolObject(state.puzzle.objectId)?.name ?? null,
      pieces: state.puzzle.pieces,
      cols: state.puzzle.cols,
      rows: state.puzzle.rows,
      placed: [...placed],
    },
    slots,
    tray,
  };
}

// ---- Shutdown --------------------------------------------------------------

export function destroyPasang() {
  destroyed = true;
  cancelHint();
  clearTimers();
  if (resizeListener) {
    window.removeEventListener('resize', resizeListener);
    resizeListener = null;
  }
  dragCleanups.forEach((fn) => fn());
  dragCleanups.length = 0;
  stopSpeech();
  clearPasangStage();
  layout = null;
  trayCells = [];
  window.__pasangState = null;
}

// Return to the Game Picker (called by the in-game back button). We dispatch a
// custom event instead of importing showGamePicker directly, to avoid a
// circular import (game-picker.js imports initPasang from this module).
function backToMenu() {
  destroyPasang();
  window.dispatchEvent(new CustomEvent('tepuq:pasang-back-to-menu'));
}
