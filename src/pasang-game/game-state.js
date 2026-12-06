// Pure game state for TariQ Pasang (drag-and-assemble photo puzzle): which
// objects can play, how the picture and its tray are laid out, how the tray is
// shuffled, how a dropped piece resolves, and when celebrations fire. Kept
// side-effect-free (no DOM, no timers) so it can be unit tested directly; the
// only import is the shared defaults from src/config.js. The game loop in
// index.js owns timers, speech, drag wiring and rendering.

import { PASANG_DEFAULT_SETTINGS } from '../config.js';

export const PIECE_OPTIONS = [2, 4, 6];

const DEFAULT_PIECES = PASANG_DEFAULT_SETTINGS.pieces;
const MIN_CELEBRATE_EVERY = 2;
const MAX_CELEBRATE_EVERY = 10;
const DEFAULT_CELEBRATE_EVERY = PASANG_DEFAULT_SETTINGS.celebrateEvery;
const MIN_SNAP_DISTANCE = 48; // px, so small pieces still snap forgivingly
const SNAP_DISTANCE_RATIO = 0.6; // of the piece's shorter side

// TariQ Pasang has no content of its own: it plays with the photos the parent
// switched on for TepuQ Gambar (`active`) that actually have a photo — the
// same pool as TepuQ Cari. The rng parameter is unused; it keeps the signature
// uniform with the other pool-style helpers.
export function buildPool(objects) {
  return (objects || []).filter((o) => o && o.active && (o.imageUrl || o.imageBlob));
}

// Pieces per picture: 2, 4 or 6. The parent's choice snaps to the nearest
// allowed value; a tie goes to the lower count (kinder for small fingers);
// anything invalid falls back to the 2x2 default.
export function effectivePieces(value) {
  const wanted = Number(value) || DEFAULT_PIECES;
  if (!Number.isFinite(wanted)) return DEFAULT_PIECES;
  if (Math.abs(wanted - 2) <= Math.abs(wanted - 4) && Math.abs(wanted - 2) <= Math.abs(wanted - 6)) return 2;
  if (Math.abs(wanted - 4) <= Math.abs(wanted - 6)) return 4;
  return 6;
}

// Finished puzzles between milestone celebrations, kept inside 2-10.
export function effectiveCelebrateEvery(value) {
  const wanted = Math.floor(Number(value) || DEFAULT_CELEBRATE_EVERY);
  return Math.min(MAX_CELEBRATE_EVERY, Math.max(MIN_CELEBRATE_EVERY, wanted));
}

// Piece grid: 2 = 2x1, 4 = 2x2, 6 = 3x2. Piece i always occupies grid cell
// (i % cols, floor(i / cols)), both on the board and in the tray.
export function gridFor(pieces) {
  if (pieces === 2) return { cols: 2, rows: 1 };
  if (pieces === 6) return { cols: 3, rows: 2 };
  return { cols: 2, rows: 2 };
}

// Largest picture (and same-size tray) that fits the play area, keeping the
// photo's own aspect ratio. Two candidates: the picture stacked above the
// tray, or side by side with it. All values are CSS px inside one positioned
// container; positions are top-left corners. Never touches the DOM.
export function fitLayout({ areaW, areaH, gap, aspect, cols, rows }) {
  const ratio = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const g = Number(gap) || 0;

  // Picture above the tray: each half gets (areaH - gap) / 2 of the height.
  const stackedHalf = (areaH - g) / 2;
  const stackedW = Math.min(areaW, stackedHalf * ratio);
  const stackedH = stackedW / ratio;
  const stacked = {
    mode: 'stacked',
    boardW: stackedW,
    boardH: stackedH,
    pieceW: stackedW / cols,
    pieceH: stackedH / rows,
    board: { x: (areaW - stackedW) / 2, y: (stackedHalf - stackedH) / 2 },
    tray: { x: (areaW - stackedW) / 2, y: stackedHalf + g + (stackedHalf - stackedH) / 2 },
  };

  // Picture left of the tray: each half gets (areaW - gap) / 2 of the width.
  const sideHalf = (areaW - g) / 2;
  const sideW = Math.min(sideHalf, areaH * ratio);
  const sideH = sideW / ratio;
  const side = {
    mode: 'side',
    boardW: sideW,
    boardH: sideH,
    pieceW: sideW / cols,
    pieceH: sideH / rows,
    board: { x: (sideHalf - sideW) / 2, y: (areaH - sideH) / 2 },
    tray: { x: sideHalf + g + (sideHalf - sideW) / 2, y: (areaH - sideH) / 2 },
  };

  // Keep the layout that shows the bigger pieces; a tie goes to stacked.
  return stacked.pieceW * stacked.pieceH >= side.pieceW * side.pieceH ? stacked : side;
}

// Top-left corner of grid cell `index` (left to right, top to bottom).
export function cellPosition(origin, cellW, cellH, cols, index) {
  return {
    x: origin.x + (index % cols) * cellW,
    y: origin.y + Math.floor(index / cols) * cellH,
  };
}

// Shuffled tray: `order[pieceIndex]` is the tray cell that piece starts in,
// so the pieces sit scrambled but never stacked on one another.
export function trayOrder(pieces, rng = Math.random) {
  return shuffle(Array.from({ length: pieces }, (_, i) => i), rng);
}

// Snap distance for the drag engine: at least 48 px, else 60% of the piece's
// shorter side, so bigger pieces forgive a little more.
export function snapDistanceFor(pieceW, pieceH) {
  return Math.max(MIN_SNAP_DISTANCE, SNAP_DISTANCE_RATIO * Math.min(pieceW, pieceH));
}

// Where did a rejected drop land? Inside another slot's rectangle (boundaries
// count as inside) the piece bounces back with the friendly "boing"; anywhere
// else it glides back silently. The first matching slot in the list wins.
export function classifyRejectedDrop(pieceCenter, slotRects) {
  for (const rect of slotRects || []) {
    const insideX = pieceCenter.x >= rect.x && pieceCenter.x <= rect.x + rect.w;
    const insideY = pieceCenter.y >= rect.y && pieceCenter.y <= rect.y + rect.h;
    if (insideX && insideY) return { kind: 'wrong-slot', slotIndex: rect.index };
  }
  return { kind: 'return' };
}

// All mutable game state in one place. The rng is kept on the state because
// nextPuzzle()/markPuzzleBroken() reshuffle the bag without taking one.
export function createPasangState({ pool, settings, rng = Math.random } = {}) {
  const usablePool = pool || [];
  return {
    phase: usablePool.length === 0 ? 'empty' : 'loading',
    settings: {
      pieces: effectivePieces(settings?.pieces),
      celebrateEvery: effectiveCelebrateEvery(settings?.celebrateEvery),
    },
    pool: usablePool,
    bag: [],       // object ids still to be drawn in this rotation
    puzzle: null,  // { objectId, pieces, cols, rows, placed: [bool], placedCount }
    puzzlesDone: 0, // finished pictures in total
    successes: 0,  // finished pictures since the last milestone celebration
    rng,
  };
}

// Draw the next picture: ids rotate through the whole pool before any repeat
// ("putar semua"), and the same picture is never drawn twice in a row, even
// across rotations. Returns the new puzzle, or null (with phase 'empty') when
// the pool has no usable photo.
export function nextPuzzle(state) {
  if (!state.pool || state.pool.length === 0) {
    state.phase = 'empty';
    state.puzzle = null;
    return null;
  }
  if (state.bag.length === 0) {
    state.bag = shuffle(state.pool.map((o) => o.id), state.rng);
    if (state.bag.length > 1 && state.bag[0] === state.puzzle?.objectId) {
      [state.bag[0], state.bag[1]] = [state.bag[1], state.bag[0]];
    }
  }
  const objectId = state.bag.shift();
  const pieces = state.settings.pieces;
  const { cols, rows } = gridFor(pieces);
  state.puzzle = {
    objectId,
    pieces,
    cols,
    rows,
    placed: new Array(pieces).fill(false),
    placedCount: 0,
  };
  state.phase = 'loading';
  return state.puzzle;
}

// The picture and its pieces are on screen: drags may start. Returns true if
// the phase changed, false otherwise (no-op outside 'loading').
export function startPuzzle(state) {
  if (state.phase !== 'loading') return false;
  state.phase = 'playing';
  return true;
}

// A piece snapped into its own place. Returns { complete, milestone, ignored }.
// Everything but 'playing' (a missing puzzle, a bad or repeated index) is
// ignored. The last piece finishes the picture: counters go up and the phase
// becomes 'milestone' on every celebrateEvery-th picture, else 'celebrating'.
export function placePiece(state, pieceIndex) {
  const ignored = { complete: false, milestone: false, ignored: true };
  if (state.phase !== 'playing' || !state.puzzle) return ignored;
  const { puzzle } = state;
  if (!Number.isInteger(pieceIndex) || pieceIndex < 0 || pieceIndex >= puzzle.pieces) return ignored;
  if (puzzle.placed[pieceIndex]) return ignored;
  puzzle.placed[pieceIndex] = true;
  puzzle.placedCount += 1;
  if (puzzle.placedCount < puzzle.pieces) return { complete: false, milestone: false, ignored: false };
  state.puzzlesDone += 1;
  state.successes += 1;
  const milestone = state.successes >= state.settings.celebrateEvery;
  state.phase = milestone ? 'milestone' : 'celebrating';
  return { complete: true, milestone, ignored: false };
}

// The game loop calls this when a celebration is over. Only the milestone
// restarts the count; the small celebration keeps it.
export function endCelebration(state) {
  if (state.phase === 'milestone') state.successes = 0;
}

// The current picture failed to load: drop that object from the pool and the
// bag, then draw the next picture just like nextPuzzle (so a pool that
// becomes empty ends in phase 'empty').
export function markPuzzleBroken(state) {
  const brokenId = state.puzzle?.objectId;
  if (brokenId != null) {
    state.pool = state.pool.filter((o) => o && o.id !== brokenId);
    state.bag = state.bag.filter((id) => id !== brokenId);
  }
  return nextPuzzle(state);
}

// Fisher-Yates with an injectable rng (same as Cari's shuffle).
function shuffle(items, rng) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
