import { describe, it, expect } from 'vitest';
import {
  PIECE_OPTIONS, buildPool, effectivePieces, effectiveCelebrateEvery, gridFor,
  fitLayout, cellPosition, trayOrder, snapDistanceFor, classifyRejectedDrop,
  createPasangState, nextPuzzle, startPuzzle, placePiece, endCelebration,
  markPuzzleBroken,
} from '@/pasang-game/game-state.js';

// Deterministic rng: 0.01, 0.02, 0.03, ... (same style as cari-game-state.test.js)
const makeSeqRng = () => { let n = 0; return () => { n += 0.01; return n % 1; }; };
const seqRng = makeSeqRng();

const objects = [
  { id: 'a', name: 'Papa', active: true, imageUrl: 'assets/starter/papa.webp?v=9' },
  { id: 'b', name: 'Mama', active: true, imageBlob: new Blob(['x'], { type: 'image/jpeg' }) },
  { id: 'c', name: 'Kucing', active: false, imageUrl: 'assets/starter/kucing.webp?v=9' },
  { id: 'd', name: 'Mobil', active: true },
  null,
];

const makePool = (ids) => ids.map((id) => ({ id, name: id, active: true, imageUrl: `x/${id}.webp` }));

const freshState = (ids, settings) => createPasangState({ pool: makePool(ids), settings, rng: makeSeqRng() });

// Play one picture to the end (skipping past a celebration still on screen).
function finishPuzzle(state) {
  if (state.phase === 'celebrating' || state.phase === 'milestone') endCelebration(state);
  nextPuzzle(state);
  startPuzzle(state);
  for (let i = 0; i < state.puzzle.pieces; i++) placePiece(state, i);
  return state;
}

describe('PIECE_OPTIONS', () => {
  it('offers 2, 4 and 6 pieces', () => {
    expect(PIECE_OPTIONS).toEqual([2, 4, 6]);
  });
});

describe('buildPool', () => {
  it('keeps the photos the parent switched on for TepuQ Gambar, in order', () => {
    expect(buildPool(objects).map((o) => o.id)).toEqual(['a', 'b']);
  });

  it('drops objects without a photo, switched-off objects and blank entries', () => {
    expect(buildPool([...objects, { id: 'e', active: true }]).map((o) => o.id)).toEqual(['a', 'b']);
  });

  it('treats a missing list as an empty pool', () => {
    expect(buildPool(undefined)).toEqual([]);
    expect(buildPool(null)).toEqual([]);
  });
});

describe('effectivePieces', () => {
  it('keeps the allowed piece counts as chosen', () => {
    expect(effectivePieces(2)).toBe(2);
    expect(effectivePieces(4)).toBe(4);
    expect(effectivePieces(6)).toBe(6);
  });

  it('falls back to 4 pieces when no valid setting is given', () => {
    expect(effectivePieces(undefined)).toBe(4);
    expect(effectivePieces(null)).toBe(4);
    expect(effectivePieces(NaN)).toBe(4);
  });

  it('rounds other values to the nearest allowed count, ties going lower', () => {
    expect(effectivePieces(3)).toBe(2);
    expect(effectivePieces(5)).toBe(4);
    expect(effectivePieces(1)).toBe(2);
    expect(effectivePieces(7)).toBe(6);
    expect(effectivePieces(99)).toBe(6);
  });
});

describe('effectiveCelebrateEvery', () => {
  it('defaults to a milestone every 3 finished puzzles', () => {
    expect(effectiveCelebrateEvery(undefined)).toBe(3);
    expect(effectiveCelebrateEvery(null)).toBe(3);
    expect(effectiveCelebrateEvery(NaN)).toBe(3);
  });

  it('floors a decimal choice', () => {
    expect(effectiveCelebrateEvery(4.8)).toBe(4);
    expect(effectiveCelebrateEvery(2.2)).toBe(2);
  });

  it('keeps the number between 2 and 10', () => {
    expect(effectiveCelebrateEvery(1)).toBe(2);
    expect(effectiveCelebrateEvery(99)).toBe(10);
    expect(effectiveCelebrateEvery(5)).toBe(5);
  });
});

describe('gridFor', () => {
  it('cuts 2 pieces into a 2x1 grid', () => {
    expect(gridFor(2)).toEqual({ cols: 2, rows: 1 });
  });

  it('cuts 4 pieces into a 2x2 grid', () => {
    expect(gridFor(4)).toEqual({ cols: 2, rows: 2 });
  });

  it('cuts 6 pieces into a 3x2 grid', () => {
    expect(gridFor(6)).toEqual({ cols: 3, rows: 2 });
  });
});

describe('fitLayout', () => {
  const args = (over = {}) => ({ areaW: 400, areaH: 800, gap: 20, aspect: 1, cols: 2, rows: 2, ...over });

  const rectInside = (box, areaW, areaH) =>
    box.x >= 0 && box.y >= 0
    && box.x + box.w <= areaW + 1e-9 && box.y + box.h <= areaH + 1e-9;

  it('stacks a square photo above the tray in a tall narrow area', () => {
    const layout = fitLayout(args());
    expect(layout.mode).toBe('stacked');
    expect(layout.tray.y).toBeGreaterThanOrEqual(layout.board.y + layout.boardH);
  });

  it('puts the picture beside the tray in a wide short area', () => {
    const layout = fitLayout(args({ areaW: 800, areaH: 400 }));
    expect(layout.mode).toBe('side');
    expect(layout.tray.x).toBeGreaterThanOrEqual(layout.board.x + layout.boardW);
  });

  it('keeps the layout that shows the bigger pieces', () => {
    // A tall photo in a square area: stacking would shrink every piece.
    const tall = fitLayout(args({ areaW: 600, areaH: 600, aspect: 0.5, cols: 2, rows: 1 }));
    expect(tall.mode).toBe('side');
    // A wide photo in the same area: side by side would shrink every piece.
    const wide = fitLayout(args({ areaW: 600, areaH: 600, aspect: 2, cols: 2, rows: 1 }));
    expect(wide.mode).toBe('stacked');
  });

  it('keeps the board and the tray inside the play area', () => {
    const cases = [
      { areaW: 400, areaH: 800, aspect: 1, gap: 20 },
      { areaW: 800, areaH: 400, aspect: 1, gap: 20 },
      { areaW: 390, areaH: 844, aspect: 0.75, cols: 3, rows: 2, gap: 16 },
      { areaW: 844, areaH: 390, aspect: 1.6, cols: 2, rows: 1, gap: 12 },
    ];
    for (const c of cases) {
      const layout = fitLayout({ ...args(c) });
      const board = { ...layout.board, w: layout.boardW, h: layout.boardH };
      const tray = { ...layout.tray, w: layout.boardW, h: layout.boardH };
      expect(rectInside(board, c.areaW, c.areaH)).toBe(true);
      expect(rectInside(tray, c.areaW, c.areaH)).toBe(true);
    }
  });

  it('never overlaps the board and the tray', () => {
    for (const aspect of [0.5, 0.75, 1, 1.5, 2]) {
      for (const [areaW, areaH] of [[400, 800], [800, 400], [600, 600]]) {
        const layout = fitLayout(args({ areaW, areaH, aspect, cols: 2, rows: 1, gap: 16 }));
        if (layout.mode === 'stacked') {
          expect(layout.tray.y).toBeGreaterThanOrEqual(layout.board.y + layout.boardH);
        } else {
          expect(layout.tray.x).toBeGreaterThanOrEqual(layout.board.x + layout.boardW);
        }
      }
    }
  });

  it('keeps the picture at the photo aspect ratio and tiles it exactly', () => {
    const layout = fitLayout(args({ aspect: 1.5, cols: 3, rows: 2 }));
    expect(layout.boardW / layout.boardH).toBeCloseTo(1.5);
    expect(layout.pieceW * 3).toBeCloseTo(layout.boardW);
    expect(layout.pieceH * 2).toBeCloseTo(layout.boardH);
  });

  it('treats a missing or impossible aspect ratio as a square photo', () => {
    for (const aspect of [0, -2, NaN, Infinity, undefined]) {
      const layout = fitLayout(args({ aspect }));
      expect(layout.boardW).toBeCloseTo(layout.boardH);
    }
  });
});

describe('cellPosition', () => {
  it('places the first cell at the origin', () => {
    expect(cellPosition({ x: 10, y: 20 }, 50, 40, 3, 0)).toEqual({ x: 10, y: 20 });
  });

  it('walks left to right, then top to bottom', () => {
    expect(cellPosition({ x: 10, y: 20 }, 50, 40, 3, 2)).toEqual({ x: 110, y: 20 });
    expect(cellPosition({ x: 10, y: 20 }, 50, 40, 3, 4)).toEqual({ x: 60, y: 60 });
  });
});

describe('trayOrder', () => {
  it('is a permutation of the tray cells', () => {
    const order = trayOrder(6, seqRng);
    expect(order).toHaveLength(6);
    expect([...order].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('shuffles deterministically with the injected rng', () => {
    expect(trayOrder(4, makeSeqRng())).toEqual(trayOrder(4, makeSeqRng()));
  });

  it('scrambles the pieces instead of keeping the picture order', () => {
    expect(trayOrder(6, makeSeqRng())).not.toEqual([0, 1, 2, 3, 4, 5]);
  });
});

describe('snapDistanceFor', () => {
  it('gives small pieces a 48px minimum snap distance', () => {
    expect(snapDistanceFor(50, 50)).toBe(48);
    expect(snapDistanceFor(80, 60)).toBe(48);
  });

  it('uses 60% of the shorter side for bigger pieces', () => {
    expect(snapDistanceFor(100, 200)).toBeCloseTo(60);
    expect(snapDistanceFor(120, 120)).toBeCloseTo(72);
  });
});

describe('classifyRejectedDrop', () => {
  const slots = [
    { index: 0, x: 0, y: 0, w: 100, h: 50 },
    { index: 1, x: 100, y: 0, w: 100, h: 50 },
  ];

  it('sends a drop inside another slot back with a boing', () => {
    expect(classifyRejectedDrop({ x: 150, y: 25 }, slots)).toEqual({ kind: 'wrong-slot', slotIndex: 1 });
  });

  it('counts a drop on a slot boundary as inside', () => {
    expect(classifyRejectedDrop({ x: 100, y: 0 }, slots)).toEqual({ kind: 'wrong-slot', slotIndex: 0 });
  });

  it('returns a drop in empty space silently', () => {
    expect(classifyRejectedDrop({ x: 300, y: 300 }, slots)).toEqual({ kind: 'return' });
  });

  it('returns a drop when there is no slot at all', () => {
    expect(classifyRejectedDrop({ x: 10, y: 10 }, [])).toEqual({ kind: 'return' });
  });

  it('takes the first matching slot when rectangles overlap', () => {
    const overlapping = [
      { index: 1, x: 0, y: 0, w: 100, h: 50 },
      { index: 0, x: 0, y: 0, w: 100, h: 50 },
    ];
    expect(classifyRejectedDrop({ x: 50, y: 25 }, overlapping)).toEqual({ kind: 'wrong-slot', slotIndex: 1 });
  });
});

describe('createPasangState', () => {
  it('starts in the empty phase when the pool has no usable photo', () => {
    const state = createPasangState({ pool: [] });
    expect(state.phase).toBe('empty');
    expect(state.puzzle).toBeNull();
  });

  it('starts in the loading phase with no puzzle drawn yet', () => {
    const state = freshState(['a', 'b']);
    expect(state.phase).toBe('loading');
    expect(state.puzzle).toBeNull();
    expect(state.bag).toEqual([]);
    expect(state.puzzlesDone).toBe(0);
    expect(state.successes).toBe(0);
  });

  it('normalises the parent settings', () => {
    const state = freshState(['a'], { pieces: 3, celebrateEvery: 99 });
    expect(state.settings).toEqual({ pieces: 2, celebrateEvery: 10 });
  });

  it('falls back to 4 pieces and a milestone every 3 puzzles', () => {
    const state = freshState(['a'], undefined);
    expect(state.settings).toEqual({ pieces: 4, celebrateEvery: 3 });
  });
});

describe('nextPuzzle', () => {
  it('draws every picture once before any repeat (putar semua)', () => {
    const state = freshState(['a', 'b', 'c']);
    const drawn = [nextPuzzle(state).objectId, nextPuzzle(state).objectId, nextPuzzle(state).objectId];
    expect([...drawn].sort()).toEqual(['a', 'b', 'c']);
  });

  it('never shows the same picture twice in a row, even across refills', () => {
    const state = freshState(['a', 'b', 'c']);
    const drawn = [];
    for (let i = 0; i < 12; i++) drawn.push(nextPuzzle(state).objectId);
    for (let i = 1; i < drawn.length; i++) expect(drawn[i]).not.toBe(drawn[i - 1]);
  });

  it('repeats the only picture of a one-photo pool', () => {
    const state = freshState(['solo']);
    expect(nextPuzzle(state).objectId).toBe('solo');
    expect(nextPuzzle(state).objectId).toBe('solo');
  });

  it('alternates the two pictures of a two-photo pool', () => {
    const state = freshState(['a', 'b']);
    const drawn = [
      nextPuzzle(state).objectId,
      nextPuzzle(state).objectId,
      nextPuzzle(state).objectId,
      nextPuzzle(state).objectId,
    ];
    expect(drawn[1]).not.toBe(drawn[0]);
    expect(drawn[2]).toBe(drawn[0]);
    expect(drawn[3]).toBe(drawn[1]);
  });

  it('prepares a fresh puzzle in the loading phase', () => {
    const state = freshState(['a', 'b']);
    const puzzle = nextPuzzle(state);
    expect(state.phase).toBe('loading');
    expect(puzzle.pieces).toBe(4);
    expect(puzzle.cols).toBe(2);
    expect(puzzle.rows).toBe(2);
    expect(puzzle.placed).toEqual([false, false, false, false]);
    expect(puzzle.placedCount).toBe(0);
  });

  it('gives a friendly empty phase when the pool is empty', () => {
    const state = createPasangState({ pool: [], rng: seqRng });
    expect(nextPuzzle(state)).toBeNull();
    expect(state.phase).toBe('empty');
    expect(state.puzzle).toBeNull();
  });
});

describe('startPuzzle', () => {
  it('moves a prepared puzzle from loading to playing', () => {
    const state = freshState(['a']);
    nextPuzzle(state);
    expect(startPuzzle(state)).toBe(true);
    expect(state.phase).toBe('playing');
  });

  it('does nothing when the puzzle is already playing', () => {
    const state = freshState(['a']);
    nextPuzzle(state);
    startPuzzle(state);
    expect(startPuzzle(state)).toBe(false);
    expect(state.phase).toBe('playing');
  });

  it('does nothing while a celebration is showing', () => {
    const state = finishPuzzle(freshState(['a'], { celebrateEvery: 5 }));
    expect(startPuzzle(state)).toBe(false);
    expect(state.phase).toBe('celebrating');
  });

  it('does nothing in the empty phase', () => {
    const state = createPasangState({ pool: [], rng: seqRng });
    expect(startPuzzle(state)).toBe(false);
    expect(state.phase).toBe('empty');
  });
});

describe('placePiece', () => {
  const play = (settings) => {
    const state = freshState(['a', 'b', 'c'], settings);
    nextPuzzle(state);
    startPuzzle(state);
    return state;
  };

  it('marks a piece as placed', () => {
    const state = play();
    expect(placePiece(state, 0)).toEqual({ complete: false, milestone: false, ignored: false });
    expect(state.puzzle.placed).toEqual([true, false, false, false]);
    expect(state.puzzle.placedCount).toBe(1);
  });

  it('ignores a piece while the picture is still loading', () => {
    const state = freshState(['a']);
    nextPuzzle(state);
    expect(placePiece(state, 0)).toEqual({ complete: false, milestone: false, ignored: true });
  });

  it('ignores a piece during a celebration', () => {
    const state = finishPuzzle(play({ celebrateEvery: 5 }));
    expect(state.phase).toBe('celebrating');
    expect(placePiece(state, 0)).toEqual({ complete: false, milestone: false, ignored: true });
  });

  it('ignores a piece during the big milestone', () => {
    const state = finishPuzzle(finishPuzzle(play({ celebrateEvery: 2 })));
    expect(state.phase).toBe('milestone');
    expect(placePiece(state, 0).ignored).toBe(true);
  });

  it('ignores a piece in the empty phase', () => {
    const state = createPasangState({ pool: [], rng: seqRng });
    expect(placePiece(state, 0)).toEqual({ complete: false, milestone: false, ignored: true });
  });

  it('ignores a bad piece index and an already placed piece', () => {
    const state = play();
    placePiece(state, 1);
    expect(placePiece(state, -1).ignored).toBe(true);
    expect(placePiece(state, 4).ignored).toBe(true);
    expect(placePiece(state, 1.5).ignored).toBe(true);
    expect(placePiece(state, 1).ignored).toBe(true);
    expect(state.puzzle.placedCount).toBe(1);
  });

  it('completes the picture when the last piece snaps in', () => {
    const state = play({ celebrateEvery: 5 });
    for (let i = 0; i < 3; i++) expect(placePiece(state, i).complete).toBe(false);
    expect(placePiece(state, 3)).toEqual({ complete: true, milestone: false, ignored: false });
    expect(state.puzzlesDone).toBe(1);
    expect(state.successes).toBe(1);
    expect(state.phase).toBe('celebrating');
  });

  it('makes every X-th finished picture the milestone, counting across pictures', () => {
    const state = freshState(['a', 'b'], { celebrateEvery: 2 });
    finishPuzzle(state);
    expect(state.puzzlesDone).toBe(1);
    expect(state.successes).toBe(1);
    expect(state.phase).toBe('celebrating');
    finishPuzzle(state);
    expect(state.puzzlesDone).toBe(2);
    expect(state.successes).toBe(2);
    expect(state.phase).toBe('milestone');
  });
});

describe('endCelebration', () => {
  it('restarts the count after the big milestone', () => {
    const state = finishPuzzle(finishPuzzle(freshState(['a', 'b'], { celebrateEvery: 2 })));
    expect(state.phase).toBe('milestone');
    endCelebration(state);
    expect(state.successes).toBe(0);
  });

  it('keeps the count through a small celebration', () => {
    const state = finishPuzzle(freshState(['a', 'b'], { celebrateEvery: 3 }));
    endCelebration(state);
    expect(state.successes).toBe(1);
    expect(state.phase).toBe('celebrating');
  });
});

describe('markPuzzleBroken', () => {
  it('removes the broken picture from the pool and the waiting bag', () => {
    const state = freshState(['a', 'b', 'c']);
    const broken = nextPuzzle(state).objectId;
    const returned = markPuzzleBroken(state);
    expect(state.pool.map((o) => o.id)).toEqual(['a', 'b', 'c'].filter((id) => id !== broken));
    expect(state.bag).not.toContain(broken);
    expect(returned.objectId).not.toBe(broken);
    expect(state.phase).toBe('loading');
  });

  it('ends in the empty phase when the only picture is broken', () => {
    const state = freshState(['solo']);
    nextPuzzle(state);
    expect(markPuzzleBroken(state)).toBeNull();
    expect(state.phase).toBe('empty');
    expect(state.puzzle).toBeNull();
    expect(state.pool).toEqual([]);
  });

  it('moves on to a different picture when others remain', () => {
    const state = freshState(['a', 'b']);
    const broken = nextPuzzle(state).objectId;
    const next = markPuzzleBroken(state).objectId;
    expect(next).not.toBe(broken);
    expect(state.pool.map((o) => o.id)).toEqual(['a', 'b'].filter((id) => id !== broken));
  });
});
