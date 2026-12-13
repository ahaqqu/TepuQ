import { describe, it, expect } from 'vitest';
import {
  buildPool, effectivePlaces, effectiveCelebrateEvery,
  createTaruhState, nextTask, beginTask, planRoom,
  taskLine, placedLine, resolveDrop, endRoom, endCelebration,
} from '@/taruh-game/game-state.js';
import { TARUH_DEFAULT_SETTINGS } from '@/config.js';

// Deterministic rng: 0.01, 0.02, 0.03, ... (same style as hitung-game-state.test.js)
const seqRng = (() => { let n = 0; return () => { n += 0.01; return n % 1; }; })();

// A rng that always answers zero, so "pick a candidate" lands on the first one.
const lowRng = () => 0;

// A rng that always answers near one, so "pick a candidate" lands on the last one.
const highRng = () => 0.999;

// A rng that cycles through low, middle and high answers, so a plan spreads
// over all three places instead of saving one place for a repeated tail.
const cycleRng = (() => {
  const answers = [0, 0.45, 0.9];
  let i = 0;
  return () => answers[i++ % answers.length];
})();

const bola = { id: 1, name: 'Bola', active: true, imageUrl: '/assets/starter/bola.webp' };

const objects = (...ids) => ids.map((id) => ({ id, name: `Objek ${id}`, active: true, imageUrl: `x/${id}.webp` }));

// Shows the photo and puts it on the place that was asked for.
function placeCurrentPhoto(state) {
  beginTask(state);
  resolveDrop(state, state.placeId);
}

// Tidies the whole room task by task, until the tidy-room scene shows.
function tidyRoom(state) {
  nextTask(state);
  while (state.phase !== 'scene') {
    beginTask(state);
    resolveDrop(state, state.placeId);
    if (state.phase !== 'scene') nextTask(state);
  }
}

// Plays tasks until the room asks for `wantedPlace` (skipped photos are put right).
function taskAskingFor(state, wantedPlace) {
  for (let i = 0; i < 30; i += 1) {
    nextTask(state);
    if (state.placeId === wantedPlace) return;
    placeCurrentPhoto(state);
  }
  throw new Error(`no task asked for ${wantedPlace}`);
}

describe('buildPool', () => {
  const objects = [
    bola,
    { id: 2, name: 'Buku', active: true, imageBlob: new Blob(['x'], { type: 'image/jpeg' }) },
    { id: 3, name: 'Gelas', active: false, imageUrl: '/assets/starter/gelas.webp' },
    { id: 4, name: 'Hantu', active: true },
    null,
  ];

  it('keeps the switched-on objects that have a picture', () => {
    expect(buildPool(objects).map((o) => o.id)).toEqual([1, 2]);
  });

  it('treats a missing list as an empty pool', () => {
    expect(buildPool(undefined)).toEqual([]);
    expect(buildPool(null)).toEqual([]);
  });
});

describe('effectivePlaces', () => {
  it('snaps the parent choice to two or three places', () => {
    expect(effectivePlaces(1)).toBe(2);
    expect(effectivePlaces(2)).toBe(2);
    expect(effectivePlaces(3)).toBe(3);
    expect(effectivePlaces(4)).toBe(3);
  });

  it('falls back to the default when the choice makes no sense', () => {
    expect(effectivePlaces(0)).toBe(TARUH_DEFAULT_SETTINGS.places);
    expect(effectivePlaces(undefined)).toBe(TARUH_DEFAULT_SETTINGS.places);
    expect(effectivePlaces('banyak')).toBe(TARUH_DEFAULT_SETTINGS.places);
  });
});

describe('effectiveCelebrateEvery', () => {
  it('keeps the choice inside 2-10, floored to whole rooms', () => {
    expect(effectiveCelebrateEvery(1)).toBe(2);
    expect(effectiveCelebrateEvery(99)).toBe(10);
    expect(effectiveCelebrateEvery(3.9)).toBe(3);
    expect(effectiveCelebrateEvery(7)).toBe(7);
  });

  it('falls back to the default when the choice makes no sense', () => {
    expect(effectiveCelebrateEvery(undefined)).toBe(TARUH_DEFAULT_SETTINGS.celebrateEvery);
    expect(effectiveCelebrateEvery(0)).toBe(TARUH_DEFAULT_SETTINGS.celebrateEvery);
  });
});

describe('createTaruhState', () => {
  it('starts an empty game when no photo can play', () => {
    expect(createTaruhState({ pool: [] }).phase).toBe('empty');
  });

  it('waits before the first room with the settings cleaned up', () => {
    const state = createTaruhState({ pool: [bola], settings: { places: 4, celebrateEvery: 99 } });
    expect(state.phase).toBe('loading');
    expect(state.room).toBe(0);
    expect(state.settings).toEqual({ places: 3, celebrateEvery: 10 });
  });
});

describe('nextTask', () => {
  it('gives up on an empty pool', () => {
    const state = createTaruhState({ pool: [] });
    expect(nextTask(state)).toBeNull();
    expect(state.phase).toBe('empty');
  });

  it('starts room one with the table and the box, each asked twice', () => {
    const state = createTaruhState({ pool: objects(1, 2), rng: seqRng });
    const task = nextTask(state);
    expect(task).toEqual({ objectId: state.objectId, placeId: state.placeId, newRoom: true });
    expect(state.room).toBe(1);
    expect(state.roomPlaces).toEqual(['atas', 'dalam']);
    // The room's whole plan is the asked place plus what is still waiting.
    const roomPlan = [state.placeId, ...state.plan];
    expect(roomPlan).toHaveLength(4);
    expect(roomPlan.filter((p) => p === 'atas')).toHaveLength(2);
    expect(roomPlan.filter((p) => p === 'dalam')).toHaveLength(2);
    for (let i = 1; i < roomPlan.length; i += 1) {
      expect(roomPlan[i]).not.toBe(roomPlan[i - 1]);
    }
    expect(state.phase).toBe('loading');
  });

  it('keeps the easy rooms to the table and the box, then adds the chair in room five', () => {
    const state = createTaruhState({ pool: objects(1, 2), rng: highRng });
    for (let room = 1; room <= 4; room += 1) {
      tidyRoom(state);
      expect(state.room).toBe(room);
      expect(state.roomPlaces).toEqual(['atas', 'dalam']);
    }
    nextTask(state);
    expect(state.room).toBe(5);
    expect(state.roomPlaces).toEqual(['atas', 'dalam', 'bawah']);
  });

  it('never asks for the chair when the parent chose two places', () => {
    const state = createTaruhState({ pool: objects(1, 2), settings: { places: 2 }, rng: highRng });
    for (let i = 0; i < 24; i += 1) {
      nextTask(state);
      expect(state.roomPlaces).toEqual(['atas', 'dalam']);
      expect(state.placeId).not.toBe('bawah');
      placeCurrentPhoto(state);
    }
    expect(state.room).toBeGreaterThan(5); // well past the easy rooms
  });
});

describe('planRoom', () => {
  it('asks for every place exactly as often as told', () => {
    const two = planRoom(['atas', 'dalam'], 2, lowRng);
    expect(two.filter((p) => p === 'atas')).toHaveLength(2);
    expect(two.filter((p) => p === 'dalam')).toHaveLength(2);
    const three = planRoom(['atas', 'dalam', 'bawah'], 2, highRng);
    for (const place of ['atas', 'dalam', 'bawah']) {
      expect(three.filter((p) => p === place)).toHaveLength(2);
    }
  });

  it('never asks for the same place twice in a row', () => {
    const orders = [
      planRoom(['atas', 'dalam'], 2, lowRng),
      planRoom(['atas', 'dalam', 'bawah'], 2, cycleRng),
    ];
    for (const order of orders) {
      for (let i = 1; i < order.length; i += 1) {
        expect(order[i]).not.toBe(order[i - 1]);
      }
    }
  });
});

describe('the photo rotation', () => {
  it('prefers photos the room has not used yet', () => {
    const state = createTaruhState({ pool: objects(1, 2, 3, 4, 5), rng: highRng });
    const drawn = [];
    for (let i = 0; i < 4; i += 1) {
      nextTask(state);
      drawn.push(state.objectId);
      placeCurrentPhoto(state);
    }
    expect(new Set(drawn).size).toBe(4);
  });

  it('never moves the same photo twice in a row', () => {
    const state = createTaruhState({ pool: objects(1, 2, 3, 4, 5), rng: seqRng });
    const drawn = [];
    for (let i = 0; i < 12; i += 1) {
      nextTask(state);
      drawn.push(state.objectId);
      placeCurrentPhoto(state);
    }
    for (let i = 1; i < drawn.length; i += 1) {
      expect(drawn[i]).not.toBe(drawn[i - 1]);
    }
  });
});

describe('beginTask', () => {
  it('opens the drops once the photo is on screen', () => {
    const state = createTaruhState({ pool: [bola] });
    nextTask(state);
    expect(beginTask(state)).toBe(true);
    expect(state.phase).toBe('playing');
  });

  it('does nothing outside the loading phase', () => {
    const empty = createTaruhState({ pool: [] });
    expect(beginTask(empty)).toBe(false);
    const state = createTaruhState({ pool: [bola] });
    nextTask(state);
    beginTask(state);
    expect(beginTask(state)).toBe(false);
    expect(state.phase).toBe('playing');
  });
});

describe('taskLine and placedLine', () => {
  it('speaks the command for every place, with the object name lower-cased', () => {
    const lines = {
      atas: 'Taruh bola di atas meja.',
      dalam: 'Taruh bola di dalam kotak.',
      bawah: 'Taruh bola di bawah kursi.',
    };
    for (const [place, line] of Object.entries(lines)) {
      const state = createTaruhState({ pool: [bola], rng: highRng });
      taskAskingFor(state, place);
      expect(taskLine(state)).toBe(line);
    }
  });

  it('celebrates the photo sitting right, naming it like a sentence', () => {
    const state = createTaruhState({ pool: [bola], rng: highRng });
    nextTask(state);
    expect(placedLine(state, 'atas')).toBe('Bola di atas meja! Hebat!');
    expect(placedLine(state, 'bawah')).toBe('Bola di bawah kursi! Hebat!');
  });
});

describe('resolveDrop', () => {
  it('sends the photo back for another place or empty space', () => {
    const state = createTaruhState({ pool: objects(1, 2), rng: highRng });
    nextTask(state);
    beginTask(state);
    const other = state.roomPlaces.find((p) => p !== state.placeId);
    for (const wrong of [other, null]) {
      const result = resolveDrop(state, wrong);
      expect(result).toMatchObject({ placed: false, ignored: false });
      expect(state.placed).toEqual([]);
      expect(state.phase).toBe('playing');
      expect(state.placeId).not.toBeNull();
    }
  });

  it('counts a photo on its asked place, and says which slot it filled', () => {
    const state = createTaruhState({ pool: [bola], rng: lowRng });
    taskAskingFor(state, 'atas');
    beginTask(state);
    expect(resolveDrop(state, 'atas')).toMatchObject({ placed: true, slot: 0, roomDone: false });
    expect(state.placed.filter((p) => p === 'atas')).toHaveLength(1);
    expect(state.placeId).toBeNull();
    expect(state.phase).toBe('celebrating');

    taskAskingFor(state, 'atas');
    beginTask(state);
    expect(resolveDrop(state, 'atas')).toMatchObject({ placed: true, slot: 1 });
    expect(state.placed.filter((p) => p === 'atas')).toHaveLength(2);
  });

  it('finishes the room when the last photo of the plan sits right', () => {
    const state = createTaruhState({ pool: [bola], rng: lowRng });
    nextTask(state);
    let result = null;
    for (;;) {
      beginTask(state);
      result = resolveDrop(state, state.placeId);
      if (state.plan.length === 0) break;
      nextTask(state);
    }
    expect(result).toMatchObject({ placed: true, roomDone: true });
    expect(state.phase).toBe('scene');
    expect(state.roomsDone).toBe(1);
  });

  it('ignores drops outside the playing phase', () => {
    const state = createTaruhState({ pool: [bola] });
    nextTask(state); // still 'loading'
    expect(resolveDrop(state, 'atas').ignored).toBe(true);
    beginTask(state);
    resolveDrop(state, state.placeId);
    expect(resolveDrop(state, state.placeId).ignored).toBe(true); // already celebrating
  });
});

describe('endRoom', () => {
  it('fires the big celebration exactly on every celebrateEvery-th tidy room', () => {
    const state = createTaruhState({ pool: [bola], rng: lowRng });
    tidyRoom(state);
    expect(endRoom(state)).toBe(false);
    tidyRoom(state);
    expect(endRoom(state)).toBe(false);
    tidyRoom(state);
    expect(endRoom(state)).toBe(true);
    expect(state.phase).toBe('milestone');
  });

  it('asks for nothing outside the tidy-room scene', () => {
    const state = createTaruhState({ pool: [bola] });
    expect(endRoom(state)).toBe(false);
    expect(state.phase).toBe('loading');
  });
});

describe('endCelebration', () => {
  it('restarts the room count only after a milestone', () => {
    const state = createTaruhState({ pool: [bola], rng: lowRng });
    tidyRoom(state);
    expect(state.roomsSinceMilestone).toBe(1);
    endRoom(state); // no milestone yet
    endCelebration(state);
    expect(state.roomsSinceMilestone).toBe(1); // the count keeps growing

    tidyRoom(state);
    tidyRoom(state); // third tidy room
    expect(endRoom(state)).toBe(true);
    endCelebration(state);
    expect(state.roomsSinceMilestone).toBe(0);
  });
});
