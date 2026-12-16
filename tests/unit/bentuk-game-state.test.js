import { describe, it, expect } from 'vitest';
import {
  SHAPES, SHAPE_COLOURS, ROTATING_COLOURS, HARD_MISMATCHES, HARD_HINTS,
  effectiveShapes, effectiveCelebrateEvery, stageFor,
  createBentukState, nextBoard, snapDistanceFor, classifyRejectedDrop,
  placePiece, noteMismatch, noteHintFired, endCelebration,
} from '../../src/bentuk-game/game-state.js';
import { BENTUK_DEFAULT_SETTINGS } from '../../src/config.js';

const zeroRng = () => 0; // deterministic: every shuffle keeps swapping to index 0

// A board already waiting for the child (the first board starts as a demo).
function playing(settings = {}, rng = zeroRng) {
  const state = createBentukState({ settings, rng });
  nextBoard(state);
  state.phase = 'playing';
  return state;
}

// Plays `n` boards through, celebrating where the setting says so.
function playBoards(settings = {}, rng = zeroRng) {
  const state = createBentukState({ settings, rng });
  const boards = [];
  for (let i = 0; i < nOf(settings); i += 1) {
    nextBoard(state);
    boards.push({ holes: [...state.holes], tray: [...state.tray], colours: { ...state.colours }, stage: state.stage });
    for (const shape of state.holes) {
      state.phase = 'playing'; // the game loop sets this once the demo is over
      placePiece(state, shape);
    }
    endCelebration(state);
  }
  return { state, boards };
}

const nOf = (settings) => effectiveShapes(settings.shapes) === 2 ? 4 : 7;

describe('constants', () => {
  it('pins the three shapes and their constant palette', () => {
    expect(SHAPES).toEqual(['lingkaran', 'persegi', 'segitiga']);
    expect(SHAPE_COLOURS.lingkaran).toBeTruthy();
    expect(SHAPE_COLOURS.persegi).toBeTruthy();
    expect(SHAPE_COLOURS.segitiga).toBeTruthy();
    expect(ROTATING_COLOURS.length).toBeGreaterThanOrEqual(3);
  });

  it('pins when a board counts as hard', () => {
    expect(HARD_MISMATCHES).toBe(3);
    expect(HARD_HINTS).toBe(2);
  });
});

describe('clamps', () => {
  it('keeps the parent shape choice when it is a real choice', () => {
    expect(effectiveShapes(2)).toBe(2);
    expect(effectiveShapes(3)).toBe(3);
    expect(effectiveShapes(undefined)).toBe(BENTUK_DEFAULT_SETTINGS.shapes);
  });

  it('falls back to the 3-shape default for anything else', () => {
    expect(effectiveShapes(1)).toBe(3);
    expect(effectiveShapes(5)).toBe(3);
    expect(effectiveShapes('x')).toBe(3);
  });

  it('defaults to a celebration every 3 boards', () => {
    expect(effectiveCelebrateEvery(undefined)).toBe(3);
    expect(effectiveCelebrateEvery(NaN)).toBe(3);
    expect(effectiveCelebrateEvery(undefined)).toBe(BENTUK_DEFAULT_SETTINGS.celebrateEvery);
  });

  it('keeps the celebration interval inside 2-10', () => {
    expect(effectiveCelebrateEvery(1)).toBe(2);
    expect(effectiveCelebrateEvery(99)).toBe(10);
    expect(effectiveCelebrateEvery(4)).toBe(4);
  });
});

describe('stageFor', () => {
  it('grows one dimension at a time: dua, then tiga, then warna', () => {
    expect(stageFor(1, 3)).toBe(0);
    expect(stageFor(3, 3)).toBe(0);
    expect(stageFor(4, 3)).toBe(1);
    expect(stageFor(6, 3)).toBe(1);
    expect(stageFor(7, 3)).toBe(2);
  });

  it('never joins the segitiga when the parent capped the shapes at 2', () => {
    expect(stageFor(3, 2)).toBe(0);
    expect(stageFor(4, 2)).toBe(2);
    expect(stageFor(99, 2)).toBe(2);
  });
});

describe('nextBoard', () => {
  it('starts with two shapes on board 1, shown as a demo', () => {
    const state = createBentukState({ rng: zeroRng });
    expect(state.boardIndex).toBe(0);
    nextBoard(state);
    expect(state.boardIndex).toBe(1);
    expect(state.phase).toBe('demo');
    expect(state.stage).toBe(0);
    expect(state.holes).toHaveLength(2);
    expect(state.tray).toHaveLength(2);
    expect([...state.holes].sort()).toEqual(['lingkaran', 'persegi']);
  });

  it('holds every active shape exactly once on every board', () => {
    const { boards } = playBoards({ shapes: 3 });
    for (const board of boards) {
      const expected = board.stage === 0 ? ['lingkaran', 'persegi'] : ['lingkaran', 'persegi', 'segitiga'];
      expect([...board.holes].sort()).toEqual(expected);
      expect([...board.tray].sort()).toEqual([...board.holes].sort());
    }
  });

  it('adds only the segitiga on board 4, keeping the shared colours', () => {
    const { boards } = playBoards({ shapes: 3 });
    expect(boards[2].stage).toBe(0); // board 3
    expect(boards[3].stage).toBe(1); // board 4
    expect(boards[3].holes).toContain('segitiga');
    expect(boards[3].colours.lingkaran).toBe(boards[2].colours.lingkaran);
    expect(boards[3].colours.persegi).toBe(boards[2].colours.persegi);
  });

  it('varies colours on board 7 while the three shapes stay', () => {
    const { boards } = playBoards({ shapes: 3 });
    expect(boards[6].stage).toBe(2); // board 7
    expect([...boards[6].holes].sort()).toEqual(['lingkaran', 'persegi', 'segitiga']);
    // The rotating palette: the colours moved (none keeps its stage-0 colour
    // for long) and no two pieces of the board share one colour.
    const colours = Object.values(boards[6].colours);
    expect(new Set(colours).size).toBe(3);
    expect(boards[6].colours.lingkaran).not.toBe(SHAPE_COLOURS.lingkaran);
  });

  it('varies colours with two shapes from board 4 when the cap is 2', () => {
    const { boards } = playBoards({ shapes: 2 });
    expect(boards[2].stage).toBe(0); // board 3
    expect(boards[3].stage).toBe(2); // board 4
    expect(boards[3].holes).not.toContain('segitiga');
    const colours = Object.values(boards[3].colours);
    expect(new Set(colours).size).toBe(2);
  });

  it('never repeats the previous hole order straight away and shuffles the tray', () => {
    const { boards } = playBoards({ shapes: 3 });
    for (let i = 1; i < boards.length; i += 1) {
      expect(boards[i].holes).not.toEqual(boards[i - 1].holes);
    }
  });

  it('alternates the two hole orders when only two exist', () => {
    const state = playing({ shapes: 2 });
    const first = [...state.holes];
    nextBoard(state);
    expect(state.holes).not.toEqual(first);
    expect([...state.holes].sort()).toEqual([...first].sort());
  });
});

describe('matching by shape, not colour', () => {
  it('maps each piece to its own hole id even when the colours are swapped', () => {
    const state = playing({ shapes: 2 });
    // Swap the board's colours around: what the piece looks like can no
    // longer tell the holes apart, only the shape id can.
    const colours = state.colours;
    [colours.lingkaran, colours.persegi] = [colours.persegi, colours.lingkaran];
    for (const shape of state.holes) {
      // The hole's letter (what the drag engine matches on) is the shape id.
      expect(SHAPES).toContain(shape);
      expect(placePiece(state, shape).ignored).toBe(false);
    }
    expect(state.placedCount).toBe(state.holes.length);
  });
});

describe('snapDistanceFor', () => {
  it('is 75% of the cell, never below 56 px', () => {
    expect(snapDistanceFor(136)).toBe(102);
    expect(snapDistanceFor(98)).toBe(73.5);
    expect(snapDistanceFor(70)).toBe(56); // the floor
    expect(snapDistanceFor(300)).toBe(225);
  });
});

describe('classifyRejectedDrop', () => {
  const RECTS = [
    { index: 0, x: 0, y: 0, w: 100, h: 100 },
    { index: 1, x: 120, y: 0, w: 100, h: 100 },
  ];

  it('calls a drop inside another hole a wrong hole and names it', () => {
    expect(classifyRejectedDrop({ x: 170, y: 50 }, RECTS)).toEqual({ kind: 'wrong-hole', holeIndex: 1 });
  });

  it('treats the rectangle boundaries as inside', () => {
    expect(classifyRejectedDrop({ x: 120, y: 100 }, RECTS)).toEqual({ kind: 'wrong-hole', holeIndex: 1 });
  });

  it('lets empty space return silently', () => {
    expect(classifyRejectedDrop({ x: 110, y: 150 }, RECTS)).toEqual({ kind: 'return' });
    expect(classifyRejectedDrop({ x: -5, y: 50 }, RECTS)).toEqual({ kind: 'return' });
  });

  it('never sees the piece\'s own hole: that drop is the engine\'s onSnap', () => {
    // A point inside hole 0 (the piece's own) is inside a rect too, but it can
    // only arrive here if the engine rejected it — impossible for its own
    // hole, because findSnapSlot matches by letter. The classification itself
    // stays honest about where the point is.
    expect(classifyRejectedDrop({ x: 50, y: 50 }, RECTS)).toEqual({ kind: 'wrong-hole', holeIndex: 0 });
  });
});

describe('mismatch counting and the step-back', () => {
  it('steps the stage back and demonstrates again after 3 mismatches', () => {
    const state = playing({ shapes: 3, celebrateEvery: 10 });
    expect(state.stage).toBe(0);
    for (let i = 0; i < 3; i += 1) expect(noteMismatch(state)).toBe(true);
    nextBoard(state);
    expect(state.boardIndex).toBe(2);
    expect(state.demoAgain).toBe(true);
    expect(state.phase).toBe('demo');
    // max(0, s-1): stage 0 cannot go lower, so only the dimension "none" is lost.
    expect(state.stage).toBe(0);
    expect(state.mismatches).toBe(0);
  });

  it('loses only the colour dimension when a warna board steps back', () => {
    const state = playing({ shapes: 3 });
    for (let i = 1; i < 7; i += 1) nextBoard(state); // board 7: stage 2
    expect(state.stage).toBe(2);
    for (let i = 0; i < 3; i += 1) noteMismatch(state);
    nextBoard(state);
    expect(state.stage).toBe(1); // colour variation is gone, shapes stay three
    expect(state.demoAgain).toBe(true);
    expect([...state.holes].sort()).toEqual(['lingkaran', 'persegi', 'segitiga']);
    expect(Object.values(state.colours)).toEqual([
      SHAPE_COLOURS.lingkaran, SHAPE_COLOURS.persegi, SHAPE_COLOURS.segitiga,
    ]);
  });

  it('does not step back after 1 mismatch and resumes the normal stage after a clean board', () => {
    const state = playing({ shapes: 3 });
    for (let i = 1; i < 7; i += 1) nextBoard(state); // board 7: stage 2
    noteMismatch(state);
    nextBoard(state);
    expect(state.demoAgain).toBe(false);
    expect(state.phase).toBe('playing'); // no demo to repeat
    expect(state.stage).toBe(2);
  });

  it('resumes the normal stage after a clean board that followed a hard one', () => {
    const state = playing({ shapes: 3 });
    for (let i = 1; i < 7; i += 1) nextBoard(state); // board 7: stage 2
    for (let i = 0; i < 3; i += 1) noteMismatch(state);
    nextBoard(state); // board 8: stepped back to 1
    expect(state.stage).toBe(1);
    nextBoard(state); // board 9 was clean: back to the normal stage 2
    expect(state.demoAgain).toBe(false);
    expect(state.stage).toBe(2);
  });

  it('also counts 2 hints as a hard board', () => {
    const state = playing({ shapes: 3 });
    for (let i = 1; i < 7; i += 1) nextBoard(state);
    expect(noteHintFired(state)).toBe(true);
    expect(noteHintFired(state)).toBe(true);
    nextBoard(state);
    expect(state.demoAgain).toBe(true);
    expect(state.stage).toBe(1);
  });
});

describe('placePiece', () => {
  it('fills only the hole of the dropped shape and counts it', () => {
    const state = playing({ shapes: 2 });
    const first = state.holes[0];
    const result = placePiece(state, first);
    expect(result).toMatchObject({ placedCount: 1, complete: false, milestone: false, ignored: false });
    expect(state.placed[state.holes.indexOf(first)]).toBe(true);
  });

  it('completes the board on the last piece and celebrates by count', () => {
    const state = playing({ shapes: 2, celebrateEvery: 2 });
    placePiece(state, state.holes[0]);
    const last = placePiece(state, state.holes[1]);
    expect(last.complete).toBe(true);
    expect(last.milestone).toBe(false); // the first board is not the 2nd success yet
    expect(state.phase).toBe('celebrating');
    expect(state.boardsDone).toBe(1);
    expect(state.successes).toBe(1);

    nextBoard(state);
    state.phase = 'playing';
    placePiece(state, state.holes[0]);
    const second = placePiece(state, state.holes[1]);
    expect(second.milestone).toBe(true);
    expect(state.phase).toBe('milestone');
  });

  it('ignores a repeated shape and a shape that is not on the board', () => {
    const state = playing({ shapes: 2 });
    placePiece(state, state.holes[0]);
    expect(placePiece(state, state.holes[0]).ignored).toBe(true);
    expect(placePiece(state, 'segitiga').ignored).toBe(true);
    expect(state.placedCount).toBe(1);
  });

  it('ignores everything outside the playing phase', () => {
    const state = createBentukState({ rng: zeroRng });
    nextBoard(state); // phase 'demo'
    expect(placePiece(state, state.holes[0]).ignored).toBe(true);
    expect(state.placedCount).toBe(0);
  });
});

describe('hint eligibility', () => {
  it('counts hints only while playing and clears the count on the next board', () => {
    const state = createBentukState({ rng: zeroRng });
    expect(noteHintFired(state)).toBe(false); // loading
    nextBoard(state);
    expect(noteHintFired(state)).toBe(false); // demo
    state.phase = 'playing';
    expect(noteHintFired(state)).toBe(true);
    expect(state.hint).toBe(true);
    expect(state.hintsFired).toBe(1);
    nextBoard(state);
    expect(state.hintsFired).toBe(0);
    expect(state.hint).toBe(false);
  });

  it('does not count a mismatch outside playing either', () => {
    const state = createBentukState({ rng: zeroRng });
    nextBoard(state);
    expect(noteMismatch(state)).toBe(false);
    expect(state.mismatches).toBe(0);
  });
});

describe('milestone counting', () => {
  it('celebrates every 3rd board by default and restarts the count only then', () => {
    const state = playing({ celebrateEvery: 3 });
    placePiece(state, state.holes[0]);
    const first = placePiece(state, state.holes[1]);
    expect(first.milestone).toBe(false);
    expect(state.phase).toBe('celebrating');
    endCelebration(state);
    expect(state.successes).toBe(1); // a small celebration keeps the count

    nextBoard(state);
    state.phase = 'playing';
    placePiece(state, state.holes[0]);
    placePiece(state, state.holes[1]);
    expect(state.successes).toBe(2);

    nextBoard(state);
    state.phase = 'playing';
    placePiece(state, state.holes[0]);
    const third = placePiece(state, state.holes[1]);
    expect(third.milestone).toBe(true);
    expect(state.phase).toBe('milestone');
    endCelebration(state);
    expect(state.successes).toBe(0); // only the milestone restarts the count
    expect(state.boardsDone).toBe(3);
  });
});
