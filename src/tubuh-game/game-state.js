// Pure game state for TepuQ Tubuh (find a body part): which parts are asked
// for, how a lift resolves, when the hint comes on, and when the milestone
// celebration fires. Kept side-effect-free (no DOM, no timers) so it can be
// unit tested directly; the game loop in index.js owns timers, speech, tones
// and rendering. See ADR 0020.

import { TUBUH_DEFAULT_SETTINGS } from '../config.js';

// The body parts, in the order a child meets them. All of them are on the
// mascot from the start and react (and are named) when touched; the first
// five are asked for from the start, the rest join the questions as the child
// finds more (and when the parent allows that many).
export const BODY_PARTS = [
  { id: 'mata', name: 'Mata' },
  { id: 'hidung', name: 'Hidung' },
  { id: 'mulut', name: 'Mulut' },
  { id: 'telinga', name: 'Telinga' },
  { id: 'tangan', name: 'Tangan' },
  { id: 'kaki', name: 'Kaki' },
  { id: 'rambut', name: 'Rambut' },
  { id: 'perut', name: 'Perut' },
  { id: 'lutut', name: 'Lutut' },
  { id: 'pipi', name: 'Pipi' },
];
export const PARTS_OPTIONS = [5, 8, 10];
export const BASE_PARTS = 5;      // asked for from the start
export const PARTS_PER_STEP = 3;  // ... then this many more join
export const FINDS_PER_STEP = 6;  // ... after this many parts are found
export const MISSES_FOR_HINT = 2; // lifts on other parts before the hint switches on

const DEFAULT_PARTS = TUBUH_DEFAULT_SETTINGS.parts;
const MIN_CELEBRATE_EVERY = 2;
const MAX_CELEBRATE_EVERY = 10;
const DEFAULT_CELEBRATE_EVERY = TUBUH_DEFAULT_SETTINGS.celebrateEvery;

// The most parts the child is asked for: 5, 8 or 10. The parent's choice snaps
// to the nearer one (a tie goes to the lower number, kinder for small toddlers);
// anything invalid falls back to the default.
export function effectiveParts(value) {
  const wanted = Number(value);
  if (!Number.isFinite(wanted) || wanted <= 0) return DEFAULT_PARTS;
  return PARTS_OPTIONS.reduce((best, option) => (
    Math.abs(option - wanted) < Math.abs(best - wanted) ? option : best
  ));
}

// Found parts between milestone celebrations, kept inside 2-10.
export function effectiveCelebrateEvery(value) {
  const wanted = Math.floor(Number(value) || DEFAULT_CELEBRATE_EVERY);
  return Math.min(MAX_CELEBRATE_EVERY, Math.max(MIN_CELEBRATE_EVERY, wanted));
}

// All mutable game state in one place. The rng is kept on the state because
// nextAsk() draws without taking one.
//   phase   'loading' | 'playing' | 'celebrating' | 'milestone'
// TepuQ Tubuh needs no photo, so there is no 'empty' phase.
export function createTubuhState({ settings, rng = Math.random } = {}) {
  return {
    phase: 'loading',
    settings: {
      parts: effectiveParts(settings?.parts),
      celebrateEvery: effectiveCelebrateEvery(settings?.celebrateEvery),
    },
    rng,
    bag: [],           // part ids still to be drawn in this rotation
    bagCount: 0,       // how many parts were on the mascot when the bag was filled
    asked: null,       // the part asked for now
    finds: 0,          // parts found in total
    findsSinceMilestone: 0,
    misses: 0,         // lifts on other parts since the question was asked
    hint: false,       // the asked part pulses
  };
}

// The parts asked for now. The questions start with five; every
// FINDS_PER_STEP parts found, the next PARTS_PER_STEP join, up to the parent's
// limit. (Every part is on the mascot from the start — see BODY_PARTS.)
export function askedParts(state) {
  const steps = Math.floor(state.finds / FINDS_PER_STEP);
  const count = Math.min(state.settings.parts, BASE_PARTS + steps * PARTS_PER_STEP);
  return BODY_PARTS.slice(0, count).map((p) => p.id);
}

// Ask for the next part. It rotates through every part that is allowed now
// before any repeat, and the same part is never asked for twice in a row. A bag
// is refilled when it runs out or when new parts join the questions. Returns
// the part id; the phase becomes 'loading' until beginAsk().
export function nextAsk(state) {
  const parts = askedParts(state);
  if (state.bag.length === 0 || state.bagCount !== parts.length) {
    state.bag = shuffle(parts, state.rng);
    if (state.bag.length > 1 && state.bag[0] === state.asked) {
      [state.bag[0], state.bag[1]] = [state.bag[1], state.bag[0]];
    }
    state.bagCount = parts.length;
  }
  state.asked = state.bag.shift();
  state.misses = 0;
  state.hint = false;
  state.phase = 'loading';
  return state.asked;
}

// The mascot is asked: lifts may count. Returns true if the phase changed,
// false otherwise (no-op outside 'loading').
export function beginAsk(state) {
  if (state.phase !== 'loading') return false;
  state.phase = 'playing';
  return true;
}

export function partName(partId) {
  return BODY_PARTS.find((p) => p.id === partId)?.name || '';
}

// The spoken question: "Mana hidung?"
export function askText(state) {
  const name = partName(state.asked);
  return name ? `Mana ${name.toLowerCase()}?` : '';
}

// A finger lifted on `partId` (null for empty space). Returns
// { kind, part, milestone, ignored }:
//   'found'  the asked part: counts, and the phase becomes 'milestone' on every
//            celebrateEvery-th find, else 'celebrating'
//   'other'  any other part (asked for or not): nothing is lost; after
//            MISSES_FOR_HINT of them the hint switches on
//   'none'   empty space, or no question is waiting (ignored: true)
export function liftPart(state, partId) {
  if (state.phase !== 'playing') return { kind: 'none', part: null, milestone: false, ignored: true };
  if (!partId || !partName(partId)) return { kind: 'none', part: null, milestone: false, ignored: false };
  if (partId !== state.asked) {
    state.misses += 1;
    state.hint = state.hint || state.misses >= MISSES_FOR_HINT;
    return { kind: 'other', part: partId, milestone: false, ignored: false };
  }
  state.finds += 1;
  state.findsSinceMilestone += 1;
  state.hint = false;
  const milestone = state.findsSinceMilestone >= state.settings.celebrateEvery;
  state.phase = milestone ? 'milestone' : 'celebrating';
  return { kind: 'found', part: partId, milestone, ignored: false };
}

// No progress for a while: the asked part starts pulsing (only while a
// question is waiting).
export function showHint(state) {
  if (state.phase === 'playing' && state.asked) state.hint = true;
  return state.hint;
}

// The game loop calls this when a celebration is over (before the next
// question moves the phase on). Only the milestone restarts the count.
export function endCelebration(state) {
  if (state.phase === 'milestone') state.findsSinceMilestone = 0;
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
