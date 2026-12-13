import { describe, it, expect } from 'vitest';
import {
  FIRST_ROADS, REPEATS, LATER_ROADS, ROAD_WIDTH, MAX_WIDTH, ARRIVE_SHARE, EDGE_SLACK,
  effectiveWidth, effectiveCelebrateEvery,
  createGarisState, nextRoad, fitRoad, drivenRoad,
  endDemo, startDriving, drive, showHint, endCelebration,
} from '../../src/garis-game/game-state.js';
import { ROAD_SHAPES, pointOnRoad } from '../../src/garis-game/path.js';
import { GARIS_DEFAULT_SETTINGS } from '../../src/config.js';

const zeroRng = () => 0; // deterministic: every shuffle keeps picking index 0
const PLAY_AREA = { x: 0, y: 0, width: 390, height: 844, top: 0 }; // a phone screen

// A first road laid out on the play area, with a finger already driving.
function laidOut(settings = {}, rng = zeroRng, area = PLAY_AREA) {
  const state = createGarisState({ settings, rng });
  nextRoad(state);
  fitRoad(state, area);
  endDemo(state); // the very first road starts in 'demo'
  startDriving(state);
  return state;
}

// The point at `share` of the road currently on screen.
const at = (state, share) => pointOnRoad(state.road, share * state.road.length);

// Slides the car from where it is to `share` of `road` in small steps, the way
// a finger gliding along the road would. Stops once the car is home.
function walkTo(state, share, road = state.road, stepPx = 60) {
  const goal = share * road.length;
  let result = null;
  let along = state.progress;
  while (along < goal && state.phase === 'driving') {
    along = Math.min(along + stepPx, goal);
    result = drive(state, pointOnRoad(road, along));
  }
  return result;
}

// Brings the next road on screen and drives it to the end.
function finishRoad(state, area = PLAY_AREA) {
  nextRoad(state);
  fitRoad(state, area);
  if (state.phase === 'demo') endDemo(state);
  startDriving(state);
  return walkTo(state, 0.99);
}

// The state after `n` roads have been served and the current one is waiting
// for a finger (rng () => 0 serves the fixed programme, no shuffling yet).
function roadNumber(n, area = PLAY_AREA) {
  const state = createGarisState({ rng: zeroRng });
  for (let i = 0; i < n; i += 1) nextRoad(state);
  fitRoad(state, area);
  if (state.phase === 'demo') endDemo(state);
  startDriving(state);
  return state;
}

describe('constants', () => {
  it('learns five roads first, twice each, then five longer ones', () => {
    expect(FIRST_ROADS).toEqual(['turun', 'samping', 'zigzag', 'gelombang', 'lingkaran']);
    expect(REPEATS).toBe(2);
    expect(LATER_ROADS).toEqual(['lekuk', 'ular', 'zigzag', 'gelombang', 'lingkaran']);
  });

  it('pins the width and arrival constants', () => {
    expect(ROAD_WIDTH).toEqual({ lebar: 0.2, sedang: 0.13 });
    expect(MAX_WIDTH).toBe(110);
    expect(ARRIVE_SHARE).toBe(0.03);
    expect(EDGE_SLACK).toBe(8);
  });
});

describe('effectiveWidth', () => {
  it('keeps the parent choice when it is a real choice', () => {
    expect(effectiveWidth('sedang')).toBe('sedang');
    expect(effectiveWidth('lebar')).toBe(GARIS_DEFAULT_SETTINGS.width);
  });

  it('falls back to the wide default for anything else', () => {
    expect(effectiveWidth(undefined)).toBe('lebar');
    expect(effectiveWidth('x')).toBe('lebar');
  });
});

describe('effectiveCelebrateEvery', () => {
  it('defaults to a celebration every 3 roads', () => {
    expect(effectiveCelebrateEvery(undefined)).toBe(3);
    expect(effectiveCelebrateEvery(NaN)).toBe(3);
    expect(effectiveCelebrateEvery(undefined)).toBe(GARIS_DEFAULT_SETTINGS.celebrateEvery);
  });

  it('keeps the choice inside 2-10', () => {
    expect(effectiveCelebrateEvery(1)).toBe(2);
    expect(effectiveCelebrateEvery(99)).toBe(10);
    expect(effectiveCelebrateEvery(4)).toBe(4);
  });
});

describe('nextRoad', () => {
  const FIRST = ['turun', 'turun', 'samping', 'samping', 'zigzag', 'zigzag', 'gelombang', 'gelombang', 'lingkaran', 'lingkaran'];
  const LATER = ['ular', 'zigzag', 'gelombang', 'lingkaran', 'lekuk'];

  it('teaches the first five roads twice each, then the longer set in turns', () => {
    const state = createGarisState({ rng: zeroRng });
    const kinds = [];
    for (let i = 0; i < 20; i += 1) kinds.push(nextRoad(state));
    expect(kinds.slice(0, 10)).toEqual(FIRST);
    expect(kinds.slice(10, 15)).toEqual(LATER);
    expect(kinds.slice(15, 20)).toEqual(LATER);
  });

  it('never serves the same rotation road twice in a row', () => {
    const state = createGarisState({ rng: zeroRng });
    const kinds = [];
    for (let i = 0; i < 30; i += 1) kinds.push(nextRoad(state));
    // The first ten roads repeat each kind twice ON PURPOSE (REPEATS); the
    // shuffled rotation that follows never repeats.
    for (let i = FIRST_ROADS.length * REPEATS; i < kinds.length; i += 1) {
      expect(kinds[i], `road ${i + 1}`).not.toBe(kinds[i - 1]);
    }
  });

  it('shows the very first road as a demo and resets the car for each road', () => {
    const state = createGarisState({ rng: zeroRng });
    state.progress = 42;
    expect(nextRoad(state)).toBe('turun');
    expect(state.phase).toBe('demo');
    expect(state.progress).toBe(0);
    for (let i = 0; i < 11; i += 1) {
      state.progress = 42;
      nextRoad(state);
      expect(state.phase, `road ${i + 2}`).toBe('ready');
      expect(state.progress).toBe(0);
    }
  });
});

describe('fitRoad', () => {
  const BIG_AREA = { x: 0, y: 0, width: 1000, height: 1000, top: 0 };

  // fitRoad lays out whatever kind the state carries, so the kind is set
  // directly here.
  function fitted(kind, settings = {}, area = PLAY_AREA) {
    const state = createGarisState({ settings, rng: zeroRng });
    state.kind = kind;
    fitRoad(state, area);
    return state;
  }

  it('sizes the road to the play area, capped at MAX_WIDTH', () => {
    expect(fitted('turun').width).toBe(Math.round(ROAD_WIDTH.lebar * 390)); // 78
    expect(fitted('turun', { width: 'sedang' }).width).toBe(Math.round(ROAD_WIDTH.sedang * 390)); // 51
    expect(fitted('turun', {}, BIG_AREA).width).toBe(MAX_WIDTH);
  });

  it('lays every road inside the play area', () => {
    for (const kind of Object.keys(ROAD_SHAPES)) {
      const road = fitted(kind).road;
      for (const [x, y] of road.points) {
        expect(x, `${kind} x`).toBeGreaterThanOrEqual(PLAY_AREA.x);
        expect(x, `${kind} x`).toBeLessThanOrEqual(PLAY_AREA.x + PLAY_AREA.width);
        expect(y, `${kind} y`).toBeGreaterThanOrEqual(PLAY_AREA.y);
        expect(y, `${kind} y`).toBeLessThanOrEqual(PLAY_AREA.y + PLAY_AREA.height);
      }
    }
  });

  it('keeps the car\'s share of the road when the screen turns', () => {
    const state = laidOut();
    walkTo(state, 0.5);
    fitRoad(state, { x: 0, y: 0, width: 844, height: 390, top: 0 });
    expect(state.progress / state.road.length).toBeCloseTo(0.5);
  });

  it('keeps a reversed copy only for the closed circle', () => {
    expect(fitted('turun').back).toBeNull();
    const circle = fitted('lingkaran');
    expect(circle.back).toBeTruthy();
    expect(circle.back.closed).toBe(true);
    expect(circle.back.length).toBeCloseTo(circle.road.length, 6);
  });
});

describe('endDemo and startDriving', () => {
  it('lets the finger start once the demo is done', () => {
    const state = createGarisState({ rng: zeroRng });
    expect(endDemo(state)).toBe(false); // still loading
    nextRoad(state);
    fitRoad(state, PLAY_AREA);
    expect(state.phase).toBe('demo');
    expect(endDemo(state)).toBe(true);
    expect(state.phase).toBe('ready');
    expect(endDemo(state)).toBe(false); // no demo any more
  });

  it('starts the drive only from a waiting road, clearing hint and last touch', () => {
    const state = createGarisState({ rng: zeroRng });
    nextRoad(state);
    fitRoad(state, PLAY_AREA);
    expect(startDriving(state)).toBe(false); // the demo is still playing
    endDemo(state);
    showHint(state); // the car pulses while it waits
    state.last = { x: 12, y: 34 };
    expect(startDriving(state)).toBe(true);
    expect(state.phase).toBe('driving');
    expect(state.hint).toBe(false);
    expect(state.last).toBeNull();
    expect(startDriving(state)).toBe(false); // already driving
  });
});

describe('drive', () => {
  it('does not let a fresh touch grab the car more than one road width ahead', () => {
    const state = laidOut();
    const p = at(state, 200 / state.road.length); // far beyond one road width
    const result = drive(state, { x: p.x, y: p.y, fresh: true });
    expect(result.moved).toBe(false);
    expect(state.progress).toBe(0);
  });

  it('holds the car when a finger rests on the road ahead of it', () => {
    const state = laidOut();
    const p = at(state, 400 / state.road.length);
    const result = drive(state, { x: p.x, y: p.y, fresh: true });
    expect(result).toMatchObject({ moved: false, on: true });
    expect(state.progress).toBe(0);
  });

  it('moves the car to a fresh touch within one road width', () => {
    const state = laidOut();
    const p = at(state, 50 / state.road.length);
    const result = drive(state, { x: p.x, y: p.y, fresh: true });
    expect(result).toMatchObject({ moved: true, on: true, arrived: false });
    expect(state.progress).toBeCloseTo(50);
    expect(state.phase).toBe('driving');
  });

  it('walks the car along as a finger slides ahead', () => {
    const state = laidOut();
    const road = state.road;
    drive(state, { ...pointOnRoad(road, 50), fresh: true });
    expect(state.progress).toBeCloseTo(50);
    for (const share of [0.25, 0.5, 0.75]) {
      drive(state, at(state, share));
      expect(state.progress / road.length).toBeCloseTo(share);
    }
  });

  it('never moves the car back', () => {
    const state = laidOut();
    walkTo(state, 0.5);
    const progress = state.progress;
    const result = drive(state, at(state, 0.25)); // a finger sliding behind
    expect(result.moved).toBe(false);
    expect(state.progress).toBeCloseTo(progress);
  });

  it('ignores a finger too far off the road', () => {
    const state = laidOut();
    walkTo(state, 0.25);
    const progress = state.progress;
    const p = at(state, 0.5);
    const far = state.width / 2 + EDGE_SLACK + 10; // beyond the road's edge plus slack
    const result = drive(state, { x: p.x + far, y: p.y });
    expect(result).toMatchObject({ moved: false, on: false });
    expect(state.progress).toBeCloseTo(progress);
  });

  it('keeps the car when the finger lifts, and the next touch starts fresh', () => {
    const state = laidOut();
    walkTo(state, 0.1);
    const progress = state.progress;
    expect(drive(state, null)).toEqual({ moved: false, arrived: false, milestone: false, on: false });
    expect(state.progress).toBeCloseTo(progress);
    expect(state.last).toBeNull();
    // A continuing finger widens the car's reach by however far it moved, so a
    // touch 200 px ahead could drag the car there — only a fresh touch is
    // limited to one road width. moved: false proves the touch counted as fresh.
    const p = pointOnRoad(state.road, state.progress + 200);
    expect(drive(state, { x: p.x, y: p.y }).moved).toBe(false);
    expect(state.progress).toBeCloseTo(progress);
  });

  it('does nothing outside the driving phase', () => {
    const fresh = createGarisState({ rng: zeroRng }); // loading
    expect(drive(fresh, { x: 0, y: 0, fresh: true }))
      .toEqual({ moved: false, arrived: false, milestone: false, on: false });

    const ready = createGarisState({ rng: zeroRng });
    nextRoad(ready);
    fitRoad(ready, PLAY_AREA);
    endDemo(ready);
    expect(drive(ready, at(ready, 0.5)))
      .toEqual({ moved: false, arrived: false, milestone: false, on: false });
    expect(ready.progress).toBe(0);

    const done = laidOut();
    walkTo(done, 0.99);
    const length = done.road.length;
    expect(drive(done, at(done, 0.5)))
      .toEqual({ moved: false, arrived: false, milestone: false, on: false });
    expect(done.progress).toBe(length);
  });
});

describe('arrival', () => {
  it('finishes the road once the car reaches the last few percent', () => {
    const state = laidOut();
    const road = state.road;
    const result = walkTo(state, 0.99);
    expect(result).toMatchObject({ moved: true, arrived: true, milestone: false });
    expect(state.progress).toBe(road.length);
    expect(state.arrived).toBe(1);
    expect(state.arrivedSinceMilestone).toBe(1);
    expect(state.phase).toBe('arrived');
    expect(state.hint).toBe(false);
  });

  it('celebrates every third finished road by default', () => {
    const state = createGarisState({ rng: zeroRng });
    for (let n = 1; n <= 3; n += 1) {
      const result = finishRoad(state);
      expect(result.arrived, `road ${n} arrives`).toBe(true);
      expect(state.arrived).toBe(n);
      if (n % GARIS_DEFAULT_SETTINGS.celebrateEvery === 0) {
        expect(result.milestone, `road ${n} is a milestone`).toBe(true);
        expect(state.phase).toBe('milestone');
        expect(state.arrivedSinceMilestone).toBe(3);
        endCelebration(state);
        expect(state.arrivedSinceMilestone).toBe(0);
      } else {
        expect(result.milestone, `road ${n} is not a milestone`).toBe(false);
        expect(state.phase).toBe('arrived');
        expect(state.arrivedSinceMilestone).toBe(n);
      }
    }
  });
});

describe('the circle', () => {
  it('can be driven clockwise along the road', () => {
    const state = roadNumber(9); // the ninth road is the first lingkaran
    expect(state.road.closed).toBe(true);
    const result = walkTo(state, 0.99);
    expect(result.arrived).toBe(true);
    expect(state.direction).toBe(1);
    expect(drivenRoad(state)).toBe(state.road);
  });

  it('can be driven the other way round along the reversed road', () => {
    const state = roadNumber(9);
    const first = drive(state, pointOnRoad(state.back, 60));
    expect(first.moved, 'the first touch the other way sets the direction').toBe(true);
    expect(state.direction).toBe(-1);
    expect(state.progress).toBeCloseTo(60);
    const result = walkTo(state, 0.99, state.back);
    expect(result.arrived).toBe(true);
    expect(state.direction).toBe(-1);
    expect(drivenRoad(state)).toBe(state.back);
  });

  it('does not end the lap when a touch lands on the start point', () => {
    const state = roadNumber(9);
    const road = state.road;
    walkTo(state, 0.5);
    const half = state.progress;
    const [sx, sy] = road.points[0];
    const held = drive(state, { x: sx, y: sy }); // a continuing touch, not a new one
    expect(held).toMatchObject({ moved: false, on: true });
    expect(state.progress).toBeCloseTo(half);
    expect(state.phase).toBe('driving');
    const finish = walkTo(state, 0.99);
    expect(finish.arrived, 'a touch at 99% ends the lap').toBe(true);
    expect(state.progress).toBe(road.length);
  });

  it('lets a new touch on the start point decide nothing: the next move either way does', () => {
    for (const [name, way, direction] of [['road', 1, 1], ['back', -1, -1]]) {
      const state = roadNumber(9);
      const [sx, sy] = state.road.points[0];
      const touch = drive(state, { x: sx, y: sy, fresh: true });
      expect(touch, `${name}: the touch itself moves nothing`).toMatchObject({ moved: false, on: true });
      expect(state.direction, `${name}: no way round is chosen yet`).toBe(0);
      const first = drive(state, pointOnRoad(state[name], 60));
      expect(first.moved, `${name}: the next move sets the car going`).toBe(true);
      expect(state.direction).toBe(direction);
      walkTo(state, 0.99, state[name]);
      expect(state.phase, `${name}: the lap can be finished`).toBe('arrived');
    }
  });
});

describe('showHint', () => {
  it('pulses the car while a road waits or is being driven, not once it is home', () => {
    const state = createGarisState({ rng: zeroRng });
    expect(showHint(state)).toBe(false); // loading
    nextRoad(state);
    fitRoad(state, PLAY_AREA);
    expect(showHint(state)).toBe(false); // the demo drives itself
    endDemo(state);
    expect(showHint(state)).toBe(true); // ready
    expect(state.hint).toBe(true);
    startDriving(state);
    expect(showHint(state)).toBe(true); // driving
    walkTo(state, 0.99);
    expect(state.phase).toBe('arrived');
    expect(showHint(state)).toBe(false);
    expect(state.hint).toBe(false);
  });
});

describe('endCelebration', () => {
  it('restarts the count only after a milestone', () => {
    const state = laidOut();
    walkTo(state, 0.99); // first road: a plain arrival
    expect(state.arrivedSinceMilestone).toBe(1);
    endCelebration(state);
    expect(state.arrivedSinceMilestone).toBe(1); // the count keeps growing

    finishRoad(state); // second road
    finishRoad(state); // third road: the milestone
    expect(state.phase).toBe('milestone');
    endCelebration(state);
    expect(state.arrivedSinceMilestone).toBe(0);
  });
});
