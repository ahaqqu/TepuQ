import { describe, it, expect } from 'vitest';
import {
  effectiveParts, effectiveCelebrateEvery, createTubuhState,
  askedParts, nextAsk, beginAsk, partName, askText,
  liftPart, showHint, endCelebration,
} from '@/tubuh-game/game-state.js';
import { TUBUH_DEFAULT_SETTINGS } from '@/config.js';

// Deterministic rng: 0.01, 0.02, 0.03, ... (same style as hitung-game-state.test.js)
const seqRng = (() => { let n = 0; return () => { n += 0.01; return n % 1; }; })();

// Asks questions until the mascot asks for `partId`. The rotation serves every
// allowed part before a repeat, but a just-asked part only comes back after
// the bag refills, so the budget must span a whole bag.
function askUntil(state, partId) {
  for (let i = 0; i < 25; i += 1) {
    nextAsk(state);
    if (state.asked === partId) return;
  }
  throw new Error(`the mascot never asked for ${partId}`);
}

// Plays one whole question: asks, shows, then lifts on `partId`.
function askAndLift(state, partId) {
  askUntil(state, partId);
  beginAsk(state);
  return liftPart(state, partId);
}

describe('effectiveParts', () => {
  it('snaps the parent choice to 5, 8 or 10, a tie going to the lower number', () => {
    expect(effectiveParts(5)).toBe(5);
    expect(effectiveParts(6)).toBe(5);
    expect(effectiveParts(7)).toBe(8);
    expect(effectiveParts(8)).toBe(8);
    expect(effectiveParts(9)).toBe(8);
    expect(effectiveParts(11)).toBe(10);
  });

  it('falls back to the default when the choice makes no sense', () => {
    expect(effectiveParts(0)).toBe(TUBUH_DEFAULT_SETTINGS.parts);
    expect(effectiveParts(undefined)).toBe(TUBUH_DEFAULT_SETTINGS.parts);
    expect(effectiveParts('mana')).toBe(TUBUH_DEFAULT_SETTINGS.parts);
  });
});

describe('effectiveCelebrateEvery', () => {
  it('keeps the choice inside 2-10', () => {
    expect(effectiveCelebrateEvery(1)).toBe(2);
    expect(effectiveCelebrateEvery(99)).toBe(10);
    expect(effectiveCelebrateEvery(6)).toBe(6);
  });

  it('falls back to the default when the choice makes no sense', () => {
    expect(effectiveCelebrateEvery(undefined)).toBe(TUBUH_DEFAULT_SETTINGS.celebrateEvery);
    expect(effectiveCelebrateEvery(0)).toBe(TUBUH_DEFAULT_SETTINGS.celebrateEvery);
  });
});

describe('createTubuhState', () => {
  it('waits for the first question with nothing found', () => {
    const state = createTubuhState({});
    expect(state.phase).toBe('loading');
    expect(state.finds).toBe(0);
    expect(state.asked).toBeNull();
    expect(state.hint).toBe(false);
  });
});

describe('askedParts', () => {
  it('starts with the first five parts and grows as the child finds more', () => {
    const state = createTubuhState({});
    expect(askedParts(state)).toEqual(['mata', 'hidung', 'mulut', 'telinga', 'tangan']);
    state.finds = 5;
    expect(askedParts(state)).toHaveLength(5);
    state.finds = 6;
    expect(askedParts(state)).toHaveLength(8);
    state.finds = 11;
    expect(askedParts(state)).toHaveLength(8);
    state.finds = 12;
    expect(askedParts(state)).toHaveLength(10);
  });

  it('never grows past the parent limit', () => {
    const five = createTubuhState({ settings: { parts: 5 } });
    five.finds = 99;
    expect(askedParts(five)).toEqual(['mata', 'hidung', 'mulut', 'telinga', 'tangan']);
    const eight = createTubuhState({ settings: { parts: 8 } });
    eight.finds = 99;
    expect(askedParts(eight)).toHaveLength(8);
  });
});

describe('nextAsk', () => {
  it('rotates through every allowed part before repeating', () => {
    const state = createTubuhState({ rng: seqRng });
    const allowed = askedParts(state);
    const asked = [];
    for (let i = 0; i < allowed.length; i += 1) asked.push(nextAsk(state));
    expect(new Set(asked).size).toBe(allowed.length);
    for (const part of asked) expect(allowed).toContain(part);
  });

  it('never asks for the same part twice in a row', () => {
    const state = createTubuhState({ rng: seqRng });
    const asked = [];
    for (let i = 0; i < 25; i += 1) asked.push(nextAsk(state));
    for (let i = 1; i < asked.length; i += 1) {
      expect(asked[i]).not.toBe(asked[i - 1]);
    }
  });

  it('starts each question fresh, without misses or hint', () => {
    const state = createTubuhState({});
    nextAsk(state);
    state.misses = 3;
    state.hint = true;
    nextAsk(state);
    expect(state.misses).toBe(0);
    expect(state.hint).toBe(false);
    expect(state.phase).toBe('loading');
  });
});

describe('beginAsk', () => {
  it('opens the lifts once the question is on screen', () => {
    const state = createTubuhState({});
    nextAsk(state);
    expect(beginAsk(state)).toBe(true);
    expect(state.phase).toBe('playing');
  });

  it('does nothing outside the loading phase', () => {
    const state = createTubuhState({});
    nextAsk(state);
    beginAsk(state);
    expect(beginAsk(state)).toBe(false); // already playing
    liftPart(state, state.asked);
    expect(beginAsk(state)).toBe(false); // celebrating
    expect(state.phase).toBe('celebrating');
  });
});

describe('partName and askText', () => {
  it('names the body parts', () => {
    expect(partName('kaki')).toBe('Kaki');
    expect(partName('tidak-ada')).toBe('');
  });

  it('asks "Mana <part>?" for the part in question', () => {
    const state = createTubuhState({ rng: seqRng });
    askUntil(state, 'hidung');
    expect(askText(state)).toBe('Mana hidung?');
  });
});

describe('liftPart', () => {
  it('ignores lifts outside the playing phase', () => {
    const state = createTubuhState({});
    nextAsk(state); // still 'loading'
    expect(liftPart(state, 'mata').ignored).toBe(true);
  });

  it('treats empty space and unknown parts as nothing', () => {
    const state = createTubuhState({});
    askUntil(state, 'mata');
    beginAsk(state);
    for (const part of [null, 'tidak-ada']) {
      expect(liftPart(state, part)).toMatchObject({ kind: 'none', milestone: false });
    }
    expect(state.finds).toBe(0);
    expect(state.misses).toBe(0);
    expect(state.phase).toBe('playing');
  });

  it('counts a lift on another part as a miss and hints after two', () => {
    const state = createTubuhState({});
    askUntil(state, 'mata');
    beginAsk(state);
    expect(liftPart(state, 'kaki')).toMatchObject({ kind: 'other', milestone: false });
    expect(state.misses).toBe(1);
    expect(state.finds).toBe(0);
    expect(state.hint).toBe(false);
    expect(liftPart(state, 'lutut').kind).toBe('other'); // not asked for yet: still a miss
    expect(state.misses).toBe(2);
    expect(state.hint).toBe(true);
  });

  it('counts a lift on the asked part as found', () => {
    const state = createTubuhState({});
    askUntil(state, 'mata');
    beginAsk(state);
    showHint(state); // the asked part pulses
    expect(liftPart(state, 'mata')).toMatchObject({ kind: 'found', milestone: false });
    expect(state.finds).toBe(1);
    expect(state.findsSinceMilestone).toBe(1);
    expect(state.hint).toBe(false);
    expect(state.phase).toBe('celebrating');
  });

  it('celebrates every celebrateEvery-th find', () => {
    const state = createTubuhState({});
    for (let find = 1; find <= 10; find += 1) {
      const result = askAndLift(state, 'mata');
      if (find % TUBUH_DEFAULT_SETTINGS.celebrateEvery === 0) {
        expect(result.milestone, `find ${find} is a milestone`).toBe(true);
        expect(state.phase).toBe('milestone');
        endCelebration(state); // the game loop's clean-up between celebrations
      } else {
        expect(result.milestone, `find ${find} is not a milestone`).toBe(false);
        expect(state.phase).toBe('celebrating');
      }
    }
  });
});

describe('showHint', () => {
  it('pulses the asked part only while a question waits', () => {
    const state = createTubuhState({});
    expect(showHint(state)).toBe(false);
    expect(state.hint).toBe(false);
    nextAsk(state);
    expect(showHint(state)).toBe(false); // still loading
    beginAsk(state);
    expect(showHint(state)).toBe(true);
    expect(state.hint).toBe(true);
  });
});

describe('endCelebration', () => {
  it('restarts the find count only after a milestone', () => {
    const state = createTubuhState({});
    askAndLift(state, 'mata'); // first find: a plain celebration
    expect(state.findsSinceMilestone).toBe(1);
    endCelebration(state);
    expect(state.findsSinceMilestone).toBe(1); // the count keeps growing

    for (let i = 0; i < 4; i += 1) askAndLift(state, 'mata'); // up to the fifth find
    expect(state.phase).toBe('milestone');
    endCelebration(state);
    expect(state.findsSinceMilestone).toBe(0);
  });
});
