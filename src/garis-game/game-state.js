// Pure game state for TariQ Garis (slide a car along a road): which road
// comes next, how the car follows the road under a finger, and when the hint
// and the milestone celebration come on. Kept side-effect-free (no DOM, no
// timers) so it can be unit tested directly; the road geometry is in path.js
// and the game loop in index.js owns pointers, speech and rendering.
// See ADR 0022.

import { GARIS_DEFAULT_SETTINGS } from '../config.js';
import { buildRoad, reverseRoad, nearestOnRoad } from './path.js';

// The first roads, in the order children learn to make the strokes: a line
// down, a line across, a zigzag, a wave, a circle — each twice in a row. Then
// the longer roads join and the set comes round in a shuffled rotation.
export const FIRST_ROADS = ['turun', 'samping', 'zigzag', 'gelombang', 'lingkaran'];
export const REPEATS = 2;
export const LATER_ROADS = ['lekuk', 'ular', 'zigzag', 'gelombang', 'lingkaran'];
// Road width as a share of the play area's shorter side.
export const ROAD_WIDTH = { lebar: 0.2, sedang: 0.13 };
export const MAX_WIDTH = 110;    // px — the widest a road gets on a big screen
export const ARRIVE_SHARE = 0.03; // this share of the road before the end counts as home
export const EDGE_SLACK = 8;      // px beyond the road's edge that still counts as on it
const MIN_CELEBRATE_EVERY = 2;
const MAX_CELEBRATE_EVERY = 10;
const DEFAULT_CELEBRATE_EVERY = GARIS_DEFAULT_SETTINGS.celebrateEvery;

// 'lebar' (wide, for the youngest) or 'sedang'; anything else is the default.
export function effectiveWidth(value) {
  return value === 'sedang' ? 'sedang' : GARIS_DEFAULT_SETTINGS.width;
}

// Finished roads between milestone celebrations, kept inside 2-10.
export function effectiveCelebrateEvery(value) {
  const wanted = Math.round(Number(value) || DEFAULT_CELEBRATE_EVERY);
  return Math.min(MAX_CELEBRATE_EVERY, Math.max(MIN_CELEBRATE_EVERY, wanted));
}

// All mutable game state in one place. The rng is kept on the state because
// the later roads are drawn without taking one.
//   phase  'demo'    the first road of a session shows itself: a ghost car drives it
//          'ready'   a road waits for a finger on the car
//          'driving' a finger is on the screen
//          'arrived' | 'milestone'  the car is home
export function createGarisState({ settings, rng = Math.random } = {}) {
  return {
    phase: 'loading',
    rng,
    settings: {
      width: effectiveWidth(settings?.width),
      celebrateEvery: effectiveCelebrateEvery(settings?.celebrateEvery),
    },
    kind: null,       // the road on screen (a ROAD_SHAPES key)
    roadIndex: 0,     // 1-based count of roads started
    road: null,       // the road as laid out on screen (path.js)
    back: null,       // a closed road the other way round
    width: 0,         // the road's width in pixels
    progress: 0,      // how far along the road the car is, in pixels
    direction: 0,     // 1 forwards; a closed road starts undecided (0) and may become -1
    last: null,       // where the finger was at its last sample
    bag: [],          // the later roads still to come in this rotation
    arrived: 0,       // roads finished in total
    arrivedSinceMilestone: 0,
    hint: false,      // the car pulses
  };
}

// The next road. Returns its kind; the phase becomes 'demo' for the very
// first road of a session and 'ready' for every other one. fitRoad() lays it
// out on screen.
export function nextRoad(state) {
  state.roadIndex += 1;
  state.kind = drawKind(state);
  state.road = null;
  state.back = null;
  state.width = 0;
  state.progress = 0;
  state.direction = 0;
  state.last = null;
  state.hint = false;
  state.phase = state.roadIndex === 1 ? 'demo' : 'ready';
  return state.kind;
}

// Which road comes next: the first five in order, twice each; after that a
// shuffled rotation of the longer set, never the same road twice in a row.
function drawKind(state) {
  const firstCount = FIRST_ROADS.length * REPEATS;
  if (state.roadIndex <= firstCount) return FIRST_ROADS[Math.floor((state.roadIndex - 1) / REPEATS)];
  if (state.bag.length === 0) {
    state.bag = shuffle(LATER_ROADS, state.rng);
    if (state.bag.length > 1 && state.bag[0] === state.kind) {
      [state.bag[0], state.bag[1]] = [state.bag[1], state.bag[0]];
    }
  }
  return state.bag.shift();
}

// Lay the current road out in `area`, the pixel rectangle of the play area
// ({ x, y, width, height }); `area.top` is where roads may begin (under the
// buttons). Called when a road starts and again when the screen turns: the
// car then keeps its place, as a share of the road.
export function fitRoad(state, area) {
  if (!state.kind) return null;
  const share = state.road ? state.progress / state.road.length : 0;
  state.width = Math.min(MAX_WIDTH, Math.round(ROAD_WIDTH[state.settings.width] * Math.min(area.width, area.height)));
  // The road keeps this much room to the edges: the house stands a little past
  // its end and must stay on screen too.
  const pad = Math.round(state.width * 0.98);
  const left = area.x + pad;
  const top = Math.max(area.y + pad, area.top + state.width / 2);
  state.road = buildRoad(state.kind, {
    x: left,
    y: top,
    width: area.x + area.width - pad - left,
    height: area.y + area.height - pad - top,
  });
  state.back = state.road.closed ? reverseRoad(state.road) : null;
  state.progress = share * state.road.length;
  state.direction = state.road.closed ? 0 : 1;
  state.last = null;
  return state.road;
}

// The road the car is driving on: a circle taken the other way round is its
// mirror image.
export function drivenRoad(state) {
  return state.direction === -1 ? state.back : state.road;
}

// The ghost car has shown the road (or a touch skipped it): a finger may
// start. Returns false when no demo was running.
export function endDemo(state) {
  if (state.phase !== 'demo') return false;
  state.phase = 'ready';
  return true;
}

// A finger touched the screen while a road waited. Returns false when the
// road was not waiting.
export function startDriving(state) {
  if (state.phase !== 'ready') return false;
  state.phase = 'driving';
  state.hint = false;
  state.last = null;
  return true;
}

// The finger is at (x, y) — or has been lifted (`sample` null). The car
// follows the road, never the finger: it moves on along the road only as far
// as the finger is, and only while the finger is on the road. It never goes
// back, and lifting the finger or drifting off the road only stops it.
//   sample  { x, y, fresh } — `fresh` marks the first sample of a new touch,
//           which may not pull the car further than one road width ahead.
// Returns { moved, arrived, milestone, on } — `on`: the finger is over the
// road, so it holds the car and the game loop lets no other finger take over.
export function drive(state, sample) {
  const still = { moved: false, arrived: false, milestone: false, on: false };
  if (state.phase !== 'driving' || !state.road) return still;
  if (!sample) {
    state.last = null;
    return still;
  }
  const road = state.road;
  const travel = sample.fresh || !state.last ? 0 : Math.hypot(sample.x - state.last.x, sample.y - state.last.y);
  state.last = { x: sample.x, y: sample.y };
  // How far ahead of the car the finger may be: one road width, plus however
  // far it just moved. A finger that walks the road is always close enough;
  // a touch that lands far ahead is not.
  const reach = state.width + travel;
  const edge = state.width / 2 + EDGE_SLACK; // this far from the road still counts as on it
  const within = (proj) => proj.dist <= edge && proj.along - state.progress <= reach;
  const ahead = (proj) => (within(proj) ? Math.max(state.progress, proj.along) : state.progress);
  const proj = nearestOnRoad(road, sample.x, sample.y);
  const on = proj.dist <= edge;
  let next = ahead(proj);
  if (road.closed && state.direction !== 1) {
    const other = nearestOnRoad(state.back, sample.x, sample.y);
    // A circle may be driven either way round: the first touch that can only
    // get the car moving one way decides which (a touch on the start point
    // itself moves it neither way, so it decides nothing).
    if (state.direction === 0) {
      if (next > state.progress) state.direction = 1;
      else if (ahead(other) > state.progress) state.direction = -1;
    }
    if (state.direction === -1) next = ahead(other);
  }
  if (next <= state.progress) return { ...still, on };
  state.progress = next;
  if (state.progress < road.length * (1 - ARRIVE_SHARE)) return { moved: true, arrived: false, milestone: false, on };

  state.progress = road.length;
  state.arrived += 1;
  state.arrivedSinceMilestone += 1;
  state.hint = false;
  state.last = null;
  const milestone = state.arrivedSinceMilestone >= state.settings.celebrateEvery;
  state.phase = milestone ? 'milestone' : 'arrived';
  return { moved: true, arrived: true, milestone, on };
}

// No progress for a while: the car pulses and the ghost car shows the rest
// of the road (only while a road is waiting or being driven).
export function showHint(state) {
  if (state.phase === 'ready' || state.phase === 'driving') state.hint = true;
  return state.hint;
}

// The game loop calls this when a celebration is over (before the next road
// moves the phase on). Only the milestone restarts the count.
export function endCelebration(state) {
  if (state.phase === 'milestone') state.arrivedSinceMilestone = 0;
}

// Fisher-Yates with an injectable rng (same as Tubuh's shuffle).
function shuffle(items, rng) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
