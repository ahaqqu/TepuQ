// Pure game state for TariQ Taruh (put it where you are told): which objects
// can play, what a room asks for, how a drop resolves, and when the milestone
// celebration fires. Kept side-effect-free (no DOM, no timers) so it can be
// unit tested directly; the game loop in index.js owns timers, speech and
// rendering. See ADR 0019.

import { TARUH_DEFAULT_SETTINGS } from '../config.js';

// The places a photo can be put, in the order a child meets them: the first
// rooms stay with the table and the box, then the chair joins.
export const PLACES = [
  { id: 'atas', line: 'di atas meja' },
  { id: 'dalam', line: 'di dalam kotak' },
  { id: 'bawah', line: 'di bawah kursi' },
];
export const PLACES_OPTIONS = [2, 3];
export const ITEMS_PER_PLACE = 2; // every place is asked for twice per room
export const EASY_ROOMS = 4;      // this many rooms use only the table and the box

const DEFAULT_PLACES = TARUH_DEFAULT_SETTINGS.places;
const MIN_CELEBRATE_EVERY = 2;
const MAX_CELEBRATE_EVERY = 10;
const DEFAULT_CELEBRATE_EVERY = TARUH_DEFAULT_SETTINGS.celebrateEvery;

// TariQ Taruh has no content of its own: it moves the photos the parent
// switched on for TepuQ Gambar (`active`) that actually have a picture — the
// same pool as TepuQ Cari, TariQ Pasang, TepuQ Balon and TepuQ Hitung.
export function buildPool(objects) {
  return (objects || []).filter((o) => o && o.active && (o.imageUrl || o.imageBlob));
}

// How many places a room uses: 2 or 3. The parent's choice snaps to the nearer
// one (a tie goes to the lower number, kinder for small toddlers); anything
// invalid falls back to the default.
export function effectivePlaces(value) {
  const wanted = Number(value);
  if (!Number.isFinite(wanted) || wanted <= 0) return DEFAULT_PLACES;
  return PLACES_OPTIONS.reduce((best, option) => (
    Math.abs(option - wanted) < Math.abs(best - wanted) ? option : best
  ));
}

// Tidy rooms between milestone celebrations, kept inside 2-10.
export function effectiveCelebrateEvery(value) {
  const wanted = Math.floor(Number(value) || DEFAULT_CELEBRATE_EVERY);
  return Math.min(MAX_CELEBRATE_EVERY, Math.max(MIN_CELEBRATE_EVERY, wanted));
}

// All mutable game state in one place. The rng is kept on the state because
// nextTask() draws without taking one.
//   phase   'loading' | 'playing' | 'celebrating' | 'scene' | 'milestone' | 'empty'
//           ('celebrating': one photo was put right; 'scene': the room is tidy)
export function createTaruhState({ pool, settings, rng = Math.random } = {}) {
  const usablePool = pool || [];
  return {
    phase: usablePool.length === 0 ? 'empty' : 'loading',
    settings: {
      places: effectivePlaces(settings?.places),
      celebrateEvery: effectiveCelebrateEvery(settings?.celebrateEvery),
    },
    pool: usablePool,
    bag: [],                // object ids still to be drawn in this rotation
    rng,
    room: 0,                // 1-based room number
    roomPlaces: [],         // place ids this room asks for
    plan: [],               // place ids still to be asked for in this room
    placed: [],             // place ids already filled in this room, in order
    usedIds: [],            // object ids already used in this room
    roomsDone: 0,           // rooms tidied in total
    roomsSinceMilestone: 0, // rooms tidied since the last milestone celebration
    objectId: null,         // the photo to move now
    placeId: null,          // where it has to go
  };
}

// The next thing to do. Starts a fresh room whenever the last one is tidy.
// Returns { objectId, placeId, newRoom }, or null (with phase 'empty') when the
// pool has no usable photo.
export function nextTask(state) {
  if (!state.pool || state.pool.length === 0) {
    state.phase = 'empty';
    state.placeId = null;
    return null;
  }
  let newRoom = false;
  if (state.plan.length === 0) {
    startRoom(state);
    newRoom = true;
  }
  const placeId = state.plan.shift();
  const objectId = drawObject(state);
  state.placeId = placeId;
  state.objectId = objectId;
  state.usedIds.push(objectId);
  state.phase = 'loading';
  return { objectId, placeId, newRoom };
}

// A room asks for every place twice (two photos on the table, two in the box,
// ...). The first rooms keep to the table and the box; the chair joins after
// EASY_ROOMS rooms, when the parent allows a third place at all.
function startRoom(state) {
  const places = PLACES.slice(0, state.settings.places);
  state.room += 1;
  const ids = (state.room <= EASY_ROOMS ? places.slice(0, 2) : places).map((p) => p.id);
  state.roomPlaces = ids;
  state.plan = planRoom(ids, ITEMS_PER_PLACE, state.rng);
  state.placed = [];
  state.usedIds = [];
}

// The asks of one room: every place `each` times, in a shuffled order that
// never asks for the same place twice in a row (with two of each that can
// always be avoided). The rng is injectable so a test can make it deterministic.
export function planRoom(placeIds, each = 1, rng = Math.random) {
  const left = new Map();
  (placeIds || []).forEach((id) => left.set(id, each));
  const total = (placeIds || []).length * each;
  const order = [];
  let last = null;
  while (order.length < total) {
    const remaining = [...left.keys()].filter((id) => left.get(id) > 0);
    // Only when the last place is the only one left can a repeat not be avoided.
    const pool = remaining.filter((id) => id !== last);
    const candidates = pool.length > 0 ? pool : remaining;
    const id = candidates[Math.min(candidates.length - 1, Math.floor(rng() * candidates.length))];
    order.push(id);
    left.set(id, left.get(id) - 1);
    last = id;
  }
  return order;
}

// The next photo: it rotates through the whole pool before any repeat (and
// never repeats back to back), and inside a room it prefers a photo the room
// has not used yet.
function drawObject(state) {
  if (state.bag.length === 0) {
    state.bag = shuffle(state.pool.map((o) => o.id), state.rng);
    if (state.bag.length > 1 && state.bag[0] === state.objectId) {
      [state.bag[0], state.bag[1]] = [state.bag[1], state.bag[0]];
    }
  }
  const fresh = state.bag.findIndex((id) => !state.usedIds.includes(id));
  return state.bag.splice(fresh === -1 ? 0 : fresh, 1)[0];
}

// The photos are on screen: drops may count. Returns true if the phase
// changed, false otherwise (no-op outside 'loading').
export function beginTask(state) {
  if (state.phase !== 'loading') return false;
  state.phase = 'playing';
  return true;
}

// The pool object to move now.
export function taskObject(state) {
  return state.pool.find((o) => o.id === state.objectId) || null;
}

// The spoken command for the task: "Taruh bola di atas meja."
export function taskLine(state) {
  const place = PLACES.find((p) => p.id === state.placeId);
  const name = taskObject(state)?.name;
  if (!place || !name) return '';
  return `Taruh ${lowerFirst(name)} ${place.line}.`;
}

// What is said once the photo sits right: "Bola di atas meja! Hebat!" The
// object is the one just placed; `placeId` is where it went.
export function placedLine(state, placeId) {
  const place = PLACES.find((p) => p.id === placeId);
  const name = taskObject(state)?.name;
  if (!place || !name) return '';
  return `${name} ${place.line}! Hebat!`;
}

// A photo was released with its centre on `placeId` (another place, or null
// for empty space). Returns { placed, roomDone, slot, ignored }: `slot` is how
// many photos were already on that place (the second one lands beside the
// first). Only the place that was asked for counts; anywhere else the photo
// simply goes back. The last photo of the room makes the phase 'scene'.
// Drops outside 'playing' are ignored.
export function resolveDrop(state, placeId) {
  const ignored = { placed: false, roomDone: false, slot: 0, ignored: true };
  if (state.phase !== 'playing') return ignored;
  if (placeId !== state.placeId) return { placed: false, roomDone: false, slot: 0, ignored: false };
  const slot = state.placed.filter((id) => id === placeId).length;
  state.placed.push(placeId);
  state.placeId = null;
  const roomDone = state.plan.length === 0;
  if (roomDone) {
    state.roomsDone += 1;
    state.roomsSinceMilestone += 1;
    state.phase = 'scene';
  } else {
    state.phase = 'celebrating';
  }
  return { placed: true, roomDone, slot, ignored: false };
}

// The tidy-room celebration is over. Returns true when this was every
// celebrateEvery-th room: the phase becomes 'milestone' for the big one.
export function endRoom(state) {
  if (state.phase !== 'scene') return false;
  if (state.roomsSinceMilestone < state.settings.celebrateEvery) return false;
  state.phase = 'milestone';
  return true;
}

// The game loop calls this when the big celebration is over (before the next
// task moves the phase on). Only the milestone restarts the count.
export function endCelebration(state) {
  if (state.phase === 'milestone') state.roomsSinceMilestone = 0;
}

// "Bola" → "bola", so the spoken line reads like a sentence.
function lowerFirst(name) {
  return name ? name.charAt(0).toLowerCase() + name.slice(1) : '';
}

// Fisher-Yates with an injectable rng (same as Cari's shuffle).
function shuffle(items, rng) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
