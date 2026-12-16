// Pure game state for TariQ Bentuk (fit the shape): which shapes a board
// holds, how the boards grow one dimension at a time, how a dropped piece
// resolves, and when the hint and the milestone celebration come on. Kept
// side-effect-free (no DOM, no timers) so it can be unit tested directly; the
// pixel maths is in layout.js and the game loop in index.js owns pointers,
// speech and rendering. See ADR 0023.

import { BENTUK_DEFAULT_SETTINGS } from '../config.js';

// The three shapes, in the order children meet them: circle, square, triangle.
export const SHAPES = ['lingkaran', 'persegi', 'segitiga'];

// The constant palette (stages 0 and 1): every board colours lingkaran red
// and persegi blue, so the colour is a friendly extra cue while the shapes
// are being learned.
export const SHAPE_COLOURS = {
  lingkaran: '#e63946',
  persegi: '#3d6fb4',
  segitiga: '#f2b533',
};

// Stage 2 ("warna"): pieces take the next colour of this palette each board,
// so a colour never stays with a shape and the silhouette stays the only cue.
export const ROTATING_COLOURS = ['#e63946', '#3d6fb4', '#f2b533', '#5fa05a'];

// A board counts as hard (the next one steps a stage back and demonstrates
// again) after this many wrong holes or hint firings.
export const HARD_MISMATCHES = 3;
export const HARD_HINTS = 2;

const MIN_CELEBRATE_EVERY = 2;
const MAX_CELEBRATE_EVERY = 10;
const DEFAULT_CELEBRATE_EVERY = BENTUK_DEFAULT_SETTINGS.celebrateEvery;
const MIN_SNAP_DISTANCE = 56; // px, so small holes still snap forgivingly
const SNAP_DISTANCE_RATIO = 0.75; // of the hole's cell size

// Shapes per board: 2 (lingkaran & persegi) or 3 (+ segitiga); anything
// else is the default.
export function effectiveShapes(value) {
  return value === 2 ? 2 : BENTUK_DEFAULT_SETTINGS.shapes;
}

// Finished boards between milestone celebrations, kept inside 2-10.
export function effectiveCelebrateEvery(value) {
  const wanted = Math.round(Number(value) || DEFAULT_CELEBRATE_EVERY);
  return Math.min(MAX_CELEBRATE_EVERY, Math.max(MIN_CELEBRATE_EVERY, wanted));
}

// The stage a board number plays, one dimension at a time:
//   0 'dua'   two shapes, constant colours (boards 1-3)
//   1 'tiga'  the segitiga joins, same constant colours (boards 4-6, cap 3)
//   2 'warna' the same shapes, colours rotate (from board 7; from board 4
//             when the parent capped the shapes at 2 — the triangle never
//             joins, so colour is the only dimension left to grow).
export function stageFor(boardIndex, shapesCap) {
  if (boardIndex <= 3) return 0;
  if (effectiveShapes(shapesCap) === 2) return 2;
  return boardIndex <= 6 ? 1 : 2;
}

// The shapes of a board, in their stable learning order; the hole and tray
// orders are shuffles of this list. The "dua" stage always plays two shapes
// (the parent's cap only decides whether the segitiga joins later); the
// "warna" stage plays the parent's cap.
function activeShapesFor(stage, shapesSetting) {
  const cap = effectiveShapes(shapesSetting);
  return SHAPES.slice(0, stage === 0 ? Math.min(2, cap) : cap);
}

// A piece's colour on one board: the shape's own colour while the palette is
// constant (stages 0-1); from `position` of the rotating palette otherwise,
// advanced one step per board so the colours move around between shapes.
function boardColour(shapeId, position, boardIndex, stage) {
  if (stage < 2) return SHAPE_COLOURS[shapeId];
  return ROTATING_COLOURS[(position + boardIndex) % ROTATING_COLOURS.length];
}

// All mutable game state in one place. The rng is kept on the state because
// nextBoard() shuffles without taking one.
//   phase  'demo'        board 1 (or a board after a hard one) shows a ghost piece
//          'playing'     the tray waits for the child
//          'celebrating' | 'milestone'  the board is complete
export function createBentukState({ settings, rng = Math.random } = {}) {
  return {
    phase: 'loading',
    rng,
    settings: {
      shapes: effectiveShapes(settings?.shapes),
      celebrateEvery: effectiveCelebrateEvery(settings?.celebrateEvery),
    },
    boardIndex: 0,   // 1-based count of boards started
    stage: 0,        // the current board's stage (see stageFor)
    holes: [],       // shape ids in hole order (each shape exactly once)
    tray: [],        // the same shape ids in tray order
    colours: {},     // shape id -> piece colour on the current board
    placed: [],      // parallel to holes: the hole is filled
    placedCount: 0,
    mismatches: 0,   // wrong-hole drops on the current board
    hintsFired: 0,   // hints shown on the current board
    boardsDone: 0,   // boards finished in total
    successes: 0,    // boards finished since the last milestone celebration
    demoAgain: false, // the current board re-ran the ghost demonstration
    hint: false,     // piece and hole are pulsing
  };
}

// The next board: its stage grows one dimension at a time, except after a
// hard board (>= HARD_MISMATCHES wrong holes or >= HARD_HINTS hints), when
// the next board plays one stage lower (never below 0) and demonstrates
// again; a clean board after it resumes the normal stage by itself. The hole
// order is shuffled and never repeats the previous board's order straight
// away; the tray order is shuffled freely. The phase becomes 'demo' for the
// very first board and for every board that follows a hard one.
export function nextBoard(state) {
  const hard = state.boardIndex > 0
    && (state.mismatches >= HARD_MISMATCHES || state.hintsFired >= HARD_HINTS);
  state.boardIndex += 1;
  const normal = stageFor(state.boardIndex, state.settings.shapes);
  state.stage = hard ? Math.max(0, normal - 1) : normal;
  state.demoAgain = hard;
  const shapes = activeShapesFor(state.stage, state.settings.shapes);
  const holeOrder = shuffle(shapes, state.rng);
  if (sameOrder(holeOrder, state.holes)) {
    // Only two orders exist for two shapes, so "never repeat straight away"
    // means alternating: one swap is enough to leave the previous order.
    [holeOrder[0], holeOrder[1]] = [holeOrder[1], holeOrder[0]];
  }
  state.holes = holeOrder;
  state.tray = shuffle(shapes, state.rng);
  state.colours = {};
  shapes.forEach((shapeId, position) => {
    state.colours[shapeId] = boardColour(shapeId, position, state.boardIndex, state.stage);
  });
  state.placed = shapes.map(() => false);
  state.placedCount = 0;
  state.mismatches = 0;
  state.hintsFired = 0;
  state.hint = false;
  state.phase = state.boardIndex === 1 || state.demoAgain ? 'demo' : 'playing';
  return state.holes;
}

// Snap distance for the drag engine: at least 56 px from the hole's centre,
// else 75% of the cell, so the hole accepts about one and a half silhouette
// widths on every screen.
export function snapDistanceFor(cell) {
  return Math.max(MIN_SNAP_DISTANCE, SNAP_DISTANCE_RATIO * cell);
}

// Where did a rejected drop land? Inside another hole's rectangle (boundaries
// count as inside) the piece came back with the friendly "boing"; anywhere
// else it glided back silently. The first matching hole in the list wins. (A
// drop inside the piece's OWN hole never reaches this: the drag engine has
// snapped it there already.)
export function classifyRejectedDrop(pieceCenter, holeRects) {
  for (const rect of holeRects || []) {
    const insideX = pieceCenter.x >= rect.x && pieceCenter.x <= rect.x + rect.w;
    const insideY = pieceCenter.y >= rect.y && pieceCenter.y <= rect.y + rect.h;
    if (insideX && insideY) return { kind: 'wrong-hole', holeIndex: rect.index };
  }
  return { kind: 'return' };
}

// A piece snapped into its own hole. Returns { placedCount, complete,
// milestone, ignored }. Everything but 'playing' (a wrong shape id, a hole
// that is already filled) is ignored. The last piece completes the board:
// counters go up and the phase becomes 'milestone' on every celebrateEvery-th
// board, else 'celebrating'.
export function placePiece(state, shapeId) {
  const ignored = { placedCount: state.placedCount, complete: false, milestone: false, ignored: true };
  if (state.phase !== 'playing') return ignored;
  const holeIndex = state.holes.indexOf(shapeId);
  if (holeIndex === -1 || state.placed[holeIndex]) return ignored;
  state.placed[holeIndex] = true;
  state.placedCount += 1;
  if (state.placedCount < state.holes.length) {
    return { placedCount: state.placedCount, complete: false, milestone: false, ignored: false };
  }
  state.boardsDone += 1;
  state.successes += 1;
  const milestone = state.successes >= state.settings.celebrateEvery;
  state.phase = milestone ? 'milestone' : 'celebrating';
  return { placedCount: state.placedCount, complete: true, milestone, ignored: false };
}

// A wrong-hole drop: the current board counts it, so a board that collects
// too many steps the next one back (see nextBoard). Only while playing.
export function noteMismatch(state) {
  if (state.phase !== 'playing') return false;
  state.mismatches += 1;
  return true;
}

// The 8 s hint fired: the current board counts it and the piece-and-hole
// pulse is on. Only while playing.
export function noteHintFired(state) {
  if (state.phase !== 'playing') return false;
  state.hintsFired += 1;
  state.hint = true;
  return true;
}

// The game loop calls this when a celebration is over (before the next board
// moves the phase on). Only the milestone restarts the count.
export function endCelebration(state) {
  if (state.phase === 'milestone') state.successes = 0;
}

// Same order, element by element (the hole order's repeat check).
function sameOrder(a, b) {
  return a.length === b.length && a.every((shape, i) => shape === b[i]);
}

// Fisher-Yates with an injectable rng (same as Garis's shuffle).
function shuffle(items, rng) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
