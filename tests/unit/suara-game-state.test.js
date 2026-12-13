import { describe, it, expect } from 'vitest';
import {
  SOUND_PACK, CHOICES, EASY_ROUNDS, MISSES_FOR_HINT,
  soundById, effectiveCelebrateEvery,
  createSuaraState, nextRound, board, tapCard, showHint, endCelebration,
} from '../../src/suara-game/game-state.js';
import { SUARA_DEFAULT_SETTINGS } from '../../src/config.js';

// Deterministic rng: every shuffle keeps picking index 0.
const zeroRng = () => 0;

// A round that is waiting for a tap.
function playingRound(settings) {
  const state = createSuaraState({ settings, rng: zeroRng });
  nextRound(state);
  return state;
}

// Plays `n` whole rounds: finds the asked photo and moves on. Returns the
// tapCard results.
function playRounds(state, n) {
  const results = [];
  for (let i = 0; i < n; i += 1) {
    endCelebration(state);
    nextRound(state);
    results.push(tapCard(state, state.target.id));
  }
  return results;
}

describe('the sound pack', () => {
  it('has nine sounds with unique ids', () => {
    expect(SOUND_PACK).toHaveLength(9);
    expect(new Set(SOUND_PACK.map((s) => s.id)).size).toBe(9);
  });

  it('splits into six animals and three vehicles', () => {
    expect(SOUND_PACK.filter((s) => s.kind === 'animal').map((s) => s.id))
      .toEqual(['kucing', 'anjing', 'sapi', 'ayam', 'bebek', 'katak']);
    expect(SOUND_PACK.filter((s) => s.kind === 'vehicle').map((s) => s.id))
      .toEqual(['mobil', 'sepeda', 'kereta']);
  });

  it('gives every sound a name to speak and a clip length', () => {
    for (const sound of SOUND_PACK) {
      expect(sound.name.length, `${sound.id} has a name`).toBeGreaterThan(0);
      expect(sound.ms, `${sound.id} has a clip length`).toBeGreaterThan(0);
    }
  });

  it('looks sounds up by id and answers null for an unknown one', () => {
    expect(soundById('kucing')).toEqual(SOUND_PACK[0]);
    expect(soundById('sepeda')).toEqual(SOUND_PACK[7]);
    expect(soundById('badak')).toBeNull();
  });

  it('pins the board and hint constants', () => {
    expect(CHOICES).toBe(3);
    expect(EASY_ROUNDS).toBe(6);
    expect(MISSES_FOR_HINT).toBe(2);
  });
});

describe('effectiveCelebrateEvery', () => {
  it('defaults to a celebration every 5 finds', () => {
    expect(effectiveCelebrateEvery(undefined)).toBe(5);
    expect(effectiveCelebrateEvery(NaN)).toBe(5);
    expect(effectiveCelebrateEvery('bukan angka')).toBe(5);
    expect(effectiveCelebrateEvery(undefined)).toBe(SUARA_DEFAULT_SETTINGS.celebrateEvery);
  });

  it('keeps the choice inside 2-10', () => {
    expect(effectiveCelebrateEvery(1)).toBe(2);
    expect(effectiveCelebrateEvery(99)).toBe(10);
    expect(effectiveCelebrateEvery(6)).toBe(6);
  });

  it('rounds a fractional choice', () => {
    expect(effectiveCelebrateEvery(3.6)).toBe(4);
  });
});

describe('createSuaraState', () => {
  it('waits for the first sound with nothing found', () => {
    const state = createSuaraState({});
    expect(state.phase).toBe('loading');
    expect(state.round).toBe(0);
    expect(state.target).toBeNull();
    expect(state.cardIds).toEqual([]);
    expect(state.misses).toBe(0);
    expect(state.found).toBe(0);
    expect(state.foundSinceMilestone).toBe(0);
    expect(state.hint).toBe(false);
  });
});

describe('nextRound', () => {
  const ORDER = ['anjing', 'sapi', 'ayam', 'bebek', 'katak', 'mobil', 'sepeda', 'kereta', 'kucing'];

  it('asks for every sound once, then the same nine again', () => {
    const state = createSuaraState({ rng: zeroRng });
    const targets = [];
    for (let i = 0; i < 18; i += 1) targets.push(nextRound(state).id);
    expect(targets.slice(0, 9)).toEqual(ORDER);
    expect(targets.slice(9)).toEqual(ORDER);
  });

  it('never asks for the same sound twice in a row', () => {
    const state = createSuaraState({ rng: zeroRng });
    let prev = null;
    for (let i = 0; i < 30; i += 1) {
      const id = nextRound(state).id;
      expect(id, `round ${i + 1}`).not.toBe(prev);
      prev = id;
    }
  });

  it('deals three photos with the asked one among them and starts the round fresh', () => {
    const state = createSuaraState({ rng: zeroRng });
    for (let i = 1; i <= 5; i += 1) {
      state.misses = 2;
      state.hint = true;
      nextRound(state);
      expect(state.phase, `round ${i}`).toBe('playing');
      expect(state.round).toBe(i);
      expect(state.cardIds).toHaveLength(CHOICES);
      expect(new Set(state.cardIds).size, `round ${i} has no duplicates`).toBe(CHOICES);
      expect(state.cardIds).toContain(state.target.id);
      expect(state.misses).toBe(0);
      expect(state.hint).toBe(false);
    }
  });

  it('shows the board as pack entries in display order', () => {
    const state = createSuaraState({ rng: zeroRng });
    nextRound(state);
    expect(board(state)).toHaveLength(CHOICES);
    expect(board(state).map((s) => s.id)).toEqual(state.cardIds);
    for (const entry of board(state)) expect(SOUND_PACK).toContain(entry);
  });
});

describe('easy and hard boards', () => {
  // Which two photos sit next to the target in rounds 1-9 (rng () => 0).
  const ROUNDS = [
    { target: 'anjing', others: ['sepeda', 'kereta'] },
    { target: 'sapi', others: ['sepeda', 'kereta'] },
    { target: 'ayam', others: ['sepeda', 'kereta'] },
    { target: 'bebek', others: ['sepeda', 'kereta'] },
    { target: 'katak', others: ['sepeda', 'kereta'] },
    { target: 'mobil', others: ['anjing', 'sapi'] },
    { target: 'sepeda', others: ['kereta', 'mobil'] },
    { target: 'kereta', others: ['sepeda', 'mobil'] },
    { target: 'kucing', others: ['sapi', 'ayam'] },
  ];
  const otherKindOf = (kind) => (kind === 'animal' ? 'vehicle' : 'animal');

  it('puts the other kind next to the sound for the first six rounds', () => {
    const state = createSuaraState({ rng: zeroRng });
    for (let r = 1; r <= EASY_ROUNDS; r += 1) {
      nextRound(state);
      const round = ROUNDS[r - 1];
      expect(state.target.id, `round ${r}`).toBe(round.target);
      expect(new Set(state.cardIds), `round ${r} board`).toEqual(new Set([round.target, ...round.others]));
      for (const id of round.others) {
        expect(soundById(id).kind, `round ${r}: ${id}`).toBe(otherKindOf(state.target.kind));
      }
    }
  });

  it('puts two of the same kind next to the sound from round 7 on', () => {
    const state = createSuaraState({ rng: zeroRng });
    for (let r = 1; r <= EASY_ROUNDS; r += 1) nextRound(state);
    for (let r = EASY_ROUNDS + 1; r <= 9; r += 1) {
      nextRound(state);
      const round = ROUNDS[r - 1];
      expect(state.target.id, `round ${r}`).toBe(round.target);
      expect(new Set(state.cardIds), `round ${r} board`).toEqual(new Set([round.target, ...round.others]));
      for (const id of round.others) {
        expect(soundById(id).kind, `round ${r}: ${id}`).toBe(state.target.kind);
      }
    }
  });
});

describe('tapCard', () => {
  it('ignores taps while no sound is waiting', () => {
    const state = createSuaraState({});
    expect(tapCard(state, 'kucing')).toEqual({ kind: 'none', sound: null, milestone: false });
    expect(state.misses).toBe(0);
    expect(state.found).toBe(0);
    expect(state.round).toBe(0);
    expect(state.phase).toBe('loading');
  });

  it('treats taps on empty space and unknown photos as nothing', () => {
    const state = playingRound();
    expect(tapCard(state, 'badak')).toMatchObject({ kind: 'none' });
    expect(tapCard(state, undefined)).toMatchObject({ kind: 'none' });
    expect(state.misses).toBe(0);
    expect(state.found).toBe(0);
    expect(state.phase).toBe('playing');
  });

  it('counts a tap on another photo as a miss and hints after two', () => {
    const state = playingRound();
    const other = state.cardIds.find((id) => id !== state.target.id);
    const other2 = state.cardIds.find((id) => id !== state.target.id && id !== other);
    expect(tapCard(state, other))
      .toMatchObject({ kind: 'other', sound: soundById(other), milestone: false });
    expect(state.misses).toBe(1);
    expect(state.found).toBe(0);
    expect(state.hint).toBe(false);
    tapCard(state, other2);
    expect(state.misses).toBe(MISSES_FOR_HINT);
    expect(state.hint).toBe(true);
    expect(state.phase).toBe('playing');
  });

  it('counts a tap on the asked photo as found and celebrates', () => {
    const state = playingRound();
    showHint(state); // the asked photo pulses
    expect(tapCard(state, state.target.id))
      .toMatchObject({ kind: 'found', sound: state.target, milestone: false });
    expect(state.found).toBe(1);
    expect(state.foundSinceMilestone).toBe(1);
    expect(state.hint).toBe(false);
    expect(state.phase).toBe('celebrating');
  });

  it('plays the big celebration on every 5th find by default', () => {
    const state = createSuaraState({ rng: zeroRng });
    const rounds = [];
    for (let find = 1; find <= 10; find += 1) {
      endCelebration(state);
      nextRound(state);
      const result = tapCard(state, state.target.id);
      rounds.push({ result, phase: state.phase }); // the phase as it was then
    }
    rounds.forEach(({ result, phase }, i) => {
      const find = i + 1;
      if (find % SUARA_DEFAULT_SETTINGS.celebrateEvery === 0) {
        expect(result.milestone, `find ${find} is a milestone`).toBe(true);
        expect(phase).toBe('milestone');
      } else {
        expect(result.milestone, `find ${find} is not a milestone`).toBe(false);
        expect(phase).toBe('celebrating');
      }
    });
    expect(state.found).toBe(10);
  });
});

describe('showHint', () => {
  it('pulses the asked photo only while a sound waits', () => {
    const state = createSuaraState({});
    expect(showHint(state)).toBe(false); // loading
    nextRound(state);
    expect(showHint(state)).toBe(true);
    expect(state.hint).toBe(true);
    tapCard(state, state.target.id);
    expect(showHint(state)).toBe(false); // celebrating
    expect(state.hint).toBe(false);
  });

  it('stays quiet through the big celebration', () => {
    const state = createSuaraState({ settings: { celebrateEvery: 2 }, rng: zeroRng });
    nextRound(state);
    tapCard(state, state.target.id);
    endCelebration(state);
    nextRound(state);
    tapCard(state, state.target.id);
    expect(state.phase).toBe('milestone');
    expect(showHint(state)).toBe(false);
    expect(state.hint).toBe(false);
  });
});

describe('endCelebration', () => {
  it('restarts the find count only after a milestone', () => {
    const state = createSuaraState({ rng: zeroRng });
    playRounds(state, 1); // first find: a plain celebration
    expect(state.foundSinceMilestone).toBe(1);
    endCelebration(state);
    expect(state.foundSinceMilestone).toBe(1); // the count keeps growing

    playRounds(state, 4); // up to the fifth find
    expect(state.phase).toBe('milestone');
    endCelebration(state);
    expect(state.foundSinceMilestone).toBe(0);
  });
});

describe('a whole session', () => {
  it('alternates small and big celebrations with celebrateEvery 2', () => {
    const state = createSuaraState({ settings: { celebrateEvery: 2 }, rng: zeroRng });
    const phases = [];
    for (let i = 0; i < 4; i += 1) {
      endCelebration(state);
      nextRound(state);
      tapCard(state, state.target.id);
      phases.push(state.phase);
    }
    expect(phases).toEqual(['celebrating', 'milestone', 'celebrating', 'milestone']);
    expect(state.found).toBe(4);
  });
});
