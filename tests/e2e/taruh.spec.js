import { test, expect } from '@playwright/test';

const Given = test.step;
const When = test.step;
const Then = test.step;

// A milestone pause alone is 10s, so these tests easily cross the default 30s
// budget (same as hitung.spec.js).
test.describe.configure({ timeout: 90000 });

// Record every spoken utterance and audio clip playback. Installed with
// page.addInitScript(stubSpeech, true|false) — the function runs in the page,
// so it takes its flag there. When fireOnEnd is true the fake speech fires
// onend immediately so a fanfare that waits for the TTS to end still plays.
function stubSpeech(fireOnEnd) {
  window.__spoken = [];
  window.__plays = [];
  // speechSynthesis is a read-only accessor on window, so it must be
  // replaced with defineProperty for the stub to actually take effect.
  const fakeSynth = {
    speaking: false,
    pending: false,
    paused: false,
    getVoices: () => [],
    cancel: () => {},
    resume: () => {},
    speak: (u) => {
      window.__spoken.push(u.text);
      if (fireOnEnd && typeof u.onend === 'function') u.onend();
    },
  };
  Object.defineProperty(window, 'speechSynthesis', { value: fakeSynth, configurable: true });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', {
    value: function (text) { this.text = text; },
    configurable: true,
  });
  // Game sounds are bundled .mp3 clips played through <audio> elements,
  // so record every play() call (with its src) instead.
  HTMLMediaElement.prototype.play = function () {
    window.__plays.push(String(this.src));
    return Promise.resolve();
  };
}

const BOOTED = { timeout: 20000 }; // Fresh contexts seed IndexedDB while other workers load

// The centre of an element's bounding box.
async function centreOf(locator) {
  const b = await locator.boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

// The places a photo can be put and the words the voice uses for them
// (src/taruh-game/game-state.js).
const PLACE_LINES = { atas: 'di atas meja', dalam: 'di dalam kotak', bawah: 'di bawah kursi' };

// "Bola" → "bola" inside the command, the same rule the game applies to it.
const lowerFirst = (name) => (name ? name.charAt(0).toLowerCase() + name.slice(1) : '');

// The command for the task the game is asking for now.
const commandLineOf = (state) => `Taruh ${lowerFirst(state.name)} ${PLACE_LINES[state.placeId]}.`;
// What is said once the photo sits right: it starts with the name, as a sentence.
const placedLineOf = (state, placeId) => `${state.name} ${PLACE_LINES[placeId]}! Hebat!`;
// How often a line has been spoken so far.
const spokenCount = (page, line) => page.evaluate(
  (spoken) => window.__spoken.filter((t) => t === spoken).length,
  line
);

// Open TariQ Taruh from the Game Picker and wait for the photo on the shelf.
// Pass { waitForTile: false } to skip the tile wait, so the empty-state test
// can reuse the same way in (like hitung.spec.js's openHitung).
async function openTaruh(page, { waitForTile = true } = {}) {
  await page.goto('/');
  await page.evaluate(() => { sessionStorage.clear(); });
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
  await expect(page.locator('#gamePicker')).toBeVisible();
  await page.locator('#btnGameTaruh').click({ force: true });
  await expect(page.locator('#taruhStage')).toBeVisible();
  if (waitForTile) {
    await expect(page.locator('#taruhStage .taruh-tile').first()).toBeVisible();
  }
}

// The game's state mirror (exposed for tests by src/taruh-game/index.js).
const taruhState = (page) => page.evaluate(() => {
  const s = window.__taruhState;
  return s && {
    phase: s.phase, room: s.room, roomPlaces: s.roomPlaces, plan: s.plan,
    placed: s.placed, roomsDone: s.roomsDone, roomsSinceMilestone: s.roomsSinceMilestone,
    objectId: s.objectId, placeId: s.placeId,
    name: s.pool.find((o) => o.id === s.objectId)?.name,
  };
});

// The photo that is waiting on the shelf (the first of them).
const waitingTile = (page) => page.locator('#taruhStage .taruh-tile:not(.taruh-tile--placed)').first();

// Wait until a photo is waiting on the shelf and drops may count.
async function waitForPlaying(page) {
  await expect.poll(async () => (await taruhState(page))?.phase, { timeout: 15000 }).toBe('playing');
  await expect(page.locator('#taruhStage')).toHaveAttribute('data-phase', 'playing');
  await expect(waitingTile(page)).toHaveCount(1);
}

// The waiting photo's layout centre. Read from offsetLeft/offsetTop, which
// ignore transforms, so the pop-in animation can never shift the grab point.
async function waitingTileCentre(page) {
  return page.evaluate(() => {
    const t = document.querySelector('#taruhStage .taruh-tile:not(.taruh-tile--placed)');
    const play = document.querySelector('#taruhStage .pk-play');
    return {
      x: play.getBoundingClientRect().left + t.offsetLeft + t.offsetWidth / 2,
      y: play.getBoundingClientRect().top + t.offsetTop + t.offsetHeight / 2,
    };
  });
}

// The middle of one furniture column (a drop place).
async function placeCentre(page, placeId) {
  return centreOf(page.locator(`#taruhStage .taruh-place[data-place="${placeId}"]`));
}

// A point on the floor below the shelf: inside the play area, but on no
// place, no tile and no button (the room ends at 60% height, the buttons
// sit at the top — the floor strip below the shelf is always clear).
async function floorPoint(page) {
  return page.evaluate(() => {
    const play = document.querySelector('#taruhStage .pk-play').getBoundingClientRect();
    const shelf = document.querySelector('#taruhStage .taruh-shelf').getBoundingClientRect();
    return {
      x: shelf.left + shelf.width / 2,
      y: Math.min(play.bottom - 6, shelf.bottom + (play.bottom - shelf.bottom) / 2),
    };
  });
}

// Drag the waiting photo with the mouse and release it at `point`. Grabbing
// the photo at its centre means the photo's centre lands exactly on the
// release point, which is what the game's place classification uses.
async function dragTileTo(page, point) {
  const from = await waitingTileCentre(page);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(point.x, point.y, { steps: 6 });
  await page.mouse.up();
}

// How far the waiting photo's bottom edge is from the shelf's top edge (0
// when it rests on the shelf; the pop-in animation and the glide home settle
// well inside the 3px budget).
const tileBottomGap = (page) => page.evaluate(() => {
  const t = document.querySelector('#taruhStage .taruh-tile:not(.taruh-tile--placed)');
  const shelf = document.querySelector('#taruhStage .taruh-shelf');
  if (!t || !shelf) return null;
  return Math.abs(t.getBoundingClientRect().bottom - shelf.getBoundingClientRect().top);
});

// A photo was put right: it sits on its place, the voice celebrates what the
// child did, and the next photo waits soon. `spokenLine` is checked when
// given; `lastOfRoom` rooms go on to the tidy-room dance instead.
async function expectPlaced(page, placeId, { spokenLine = null, placedCount = 1 } = {}) {
  await expect(page.locator(`#taruhStage .taruh-tile--placed[data-place="${placeId}"]`)).toBeVisible();
  await expect.poll(async () => (await taruhState(page)).placed.length, { timeout: 5000 }).toBe(placedCount);
  if (spokenLine) {
    await expect.poll(() => spokenCount(page, spokenLine), { timeout: 8000 }).toBeGreaterThanOrEqual(1);
  }
}

test.describe('TariQ Taruh', () => {
  test('the Game Picker lists TariQ Taruh after TepuQ Musik and before TariQ Pasang', async ({ page }) => {
    await Given('the game is opened', async () => {
      await page.goto('/');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
    });

    await Then('TariQ Taruh sits after TepuQ Musik and before TariQ Pasang', async () => {
      const ids = await page
        .locator('#gamePicker .mode-btn')
        .evaluateAll((els) => els.map((e) => e.id));
      // Relative order only, so adding more games to the picker stays valid.
      // The picker is ordered easy -> difficult; Taruh is the first drag game.
      expect(ids.indexOf('btnGameTaruh')).toBeGreaterThan(ids.indexOf('btnGameMusik'));
      expect(ids.indexOf('btnGameTaruh')).toBeLessThan(ids.indexOf('btnGamePasang'));
    });
  });

  test('the first room shows the table and the box, a photo waits on the shelf, and the command is spoken', async ({ page }) => {
    let state = null;
    let command = '';

    await Given('the browser records every spoken utterance', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TariQ Taruh is opened', async () => {
      await openTaruh(page);
      await waitForPlaying(page);
    });

    await Then('the first room has two places, the table and the box', async () => {
      await expect(page.locator('#taruhStage .taruh-place')).toHaveCount(2);
      await expect(page.locator('#taruhStage .taruh-place[data-place="atas"]')).toBeVisible();
      await expect(page.locator('#taruhStage .taruh-place[data-place="dalam"]')).toBeVisible();
    });

    await Then('exactly one photo waits on the shelf', async () => {
      await expect(page.locator('#taruhStage .taruh-tile')).toHaveCount(1);
      await expect(waitingTile(page)).toHaveCount(1);
      await expect.poll(async () => tileBottomGap(page), { timeout: 5000 }).toBeLessThanOrEqual(3);
    });

    await Then('the command "Taruh <name> <place>." is the last thing the voice said', async () => {
      state = await taruhState(page);
      expect(state.phase).toBe('playing');
      command = commandLineOf(state);
      await expect.poll(
        () => page.evaluate((spoken) => window.__spoken[window.__spoken.length - 1] === spoken, command),
        { timeout: 5000 }
      ).toBe(true);
      expect(command).toMatch(/^Taruh .+ di (atas meja|dalam kotak)\.$/);
    });
  });

  test('a photo dragged to the place that was asked for lands there and is celebrated', async ({ page }) => {
    let askedPlace = null;
    let celebration = '';

    await Given('the browser records every spoken utterance', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TariQ Taruh is opened', async () => {
      await openTaruh(page);
      await waitForPlaying(page);
      askedPlace = (await taruhState(page)).placeId;
      celebration = placedLineOf(await taruhState(page), askedPlace);
    });

    await When('the photo is dragged to the place that was asked for', async () => {
      await dragTileTo(page, await placeCentre(page, askedPlace));
    });

    await Then('the photo lands on that place and is the only one placed', async () => {
      await expectPlaced(page, askedPlace, { spokenLine: celebration });
      expect((await taruhState(page)).placed).toHaveLength(1);
    });

    await Then('the voice says "<name> <place>! Hebat!"', async () => {
      await expect.poll(() => spokenCount(page, celebration), { timeout: 8000 }).toBeGreaterThanOrEqual(1);
    });

    await Then('within ten seconds a new photo waits, its command is spoken, and drops count again', async () => {
      await expect.poll(async () => (await taruhState(page)).phase, { timeout: 15000 }).toBe('playing');
      await expect(waitingTile(page)).toBeVisible();
      // A command the child never hears cannot be followed, so every command
      // is spoken when its photo comes.
      const next = await taruhState(page);
      await expect.poll(() => spokenCount(page, commandLineOf(next)), { timeout: 5000 }).toBeGreaterThanOrEqual(1);
    });
  });

  test('a photo dropped on the wrong place, and one dropped on the empty floor, come back and nothing is placed', async ({ page }) => {
    let askedPlace = null;
    let wrongPlace = null;
    let command = '';

    await Given('the browser records every spoken utterance', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TariQ Taruh is opened', async () => {
      await openTaruh(page);
      await waitForPlaying(page);
      const state = await taruhState(page);
      askedPlace = state.placeId;
      wrongPlace = state.roomPlaces.find((p) => p !== askedPlace);
      command = commandLineOf(state);
    });

    await When('the photo is dropped on the place that was not asked for', async () => {
      await dragTileTo(page, await placeCentre(page, wrongPlace));
    });

    await Then('the photo glides back to the shelf and nothing is placed', async () => {
      expect((await taruhState(page)).phase).toBe('playing');
      expect((await taruhState(page)).placed).toHaveLength(0);
      await expect.poll(async () => tileBottomGap(page), { timeout: 5000 }).toBeLessThanOrEqual(3);
    });

    await Then('the command is spoken again', async () => {
      await expect.poll(() => spokenCount(page, command), { timeout: 8000 }).toBeGreaterThanOrEqual(2);
    });

    await When('the photo is dropped on the empty floor below the shelf', async () => {
      await dragTileTo(page, await floorPoint(page));
    });

    await Then('that photo comes back too and the command is heard again', async () => {
      expect((await taruhState(page)).phase).toBe('playing');
      expect((await taruhState(page)).placed).toHaveLength(0);
      await expect.poll(async () => tileBottomGap(page), { timeout: 5000 }).toBeLessThanOrEqual(3);
      await expect.poll(() => spokenCount(page, command), { timeout: 8000 }).toBeGreaterThanOrEqual(3);
    });
  });

  test('a finger that starts on the empty floor and slides onto the photo puts it on the asked place', async ({ page }) => {
    let askedPlace = null;
    let celebration = '';

    await Given('the browser records every spoken utterance', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TariQ Taruh is opened', async () => {
      await openTaruh(page);
      await waitForPlaying(page);
      const state = await taruhState(page);
      askedPlace = state.placeId;
      celebration = placedLineOf(state, askedPlace);
    });

    await When('a finger presses the empty floor, slides onto the photo and lifts on the asked place', async () => {
      const floor = await floorPoint(page);
      const tile = await waitingTileCentre(page);
      const target = await placeCentre(page, askedPlace);
      await page.mouse.move(floor.x, floor.y);
      await page.mouse.down();
      await page.mouse.move(tile.x, tile.y, { steps: 4 });
      await page.mouse.move(target.x, target.y, { steps: 6 });
      await page.mouse.up();
    });

    await Then('the photo lands on the asked place and is celebrated', async () => {
      await expectPlaced(page, askedPlace, { spokenLine: celebration });
      await expect.poll(async () => (await taruhState(page)).phase, { timeout: 15000 }).toBe('playing');
    });
  });

  test('a tap on the photo says the command again, and so does the speaker button', async ({ page }) => {
    let command = '';

    await Given('the browser records every spoken utterance', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TariQ Taruh is opened', async () => {
      await openTaruh(page);
      await waitForPlaying(page);
      command = commandLineOf(await taruhState(page));
    });

    await When('the child taps the photo without moving', async () => {
      const c = await waitingTileCentre(page);
      await page.mouse.move(c.x, c.y);
      await page.mouse.down();
      await page.mouse.up();
    });

    await Then('the command is spoken again', async () => {
      await expect.poll(() => spokenCount(page, command), { timeout: 8000 }).toBeGreaterThanOrEqual(2);
    });

    await When('the child taps the speaker button', async () => {
      await page.locator('#taruhStage .pk-replay').click();
    });

    await Then('the command is spoken once more', async () => {
      await expect.poll(() => spokenCount(page, command), { timeout: 8000 }).toBeGreaterThanOrEqual(3);
    });
  });

  test('when nothing is put right the asked place starts pulsing after about eight seconds', async ({ page }) => {
    let askedPlace = null;

    await Given('TariQ Taruh is opened', async () => {
      await openTaruh(page);
      await waitForPlaying(page);
      askedPlace = (await taruhState(page)).placeId;
    });

    await When('nothing is put right for a while', async () => {
      // The wait itself is the action; the hint arms after 8s of no progress.
    });

    await Then('the place that was asked for pulses', async () => {
      await expect(
        page.locator(`#taruhStage .taruh-place[data-place="${askedPlace}"]`)
      ).toHaveClass(/taruh-place--hint/, { timeout: 15000 });
    });
  });

  test('every 3rd tidy room shows the big celebration and then play continues', async ({ page }) => {
    await Given('the browser records speech and audio, firing speech end events', async () => {
      await page.addInitScript(stubSpeech, true);
    });

    await Given('TariQ Taruh is opened', async () => {
      await openTaruh(page);
    });

    await When('the child puts twelve photos right, always where the voice asks', async () => {
      for (let i = 0; i < 12; i += 1) {
        await waitForPlaying(page);
        const placeId = (await taruhState(page)).placeId;
        await dragTileTo(page, await placeCentre(page, placeId));
      }
    });

    await Then('the third tidy room gives way to the big celebration', async () => {
      await expect.poll(async () => (await taruhState(page)).phase, { timeout: 15000 }).toBe('milestone');
      await expect(page.locator('#taruhStage .pk-celebration')).toBeVisible();
      await expect(page.locator('#taruhStage .pk-celebration__line')).toHaveText('Kamu hebat!');
      await expect.poll(
        () => page.evaluate(() => window.__spoken.includes('Kamu hebat!')),
        { timeout: 8000 }
      ).toBe(true);
      await expect.poll(
        () => page.evaluate(() => window.__plays.some((p) => p.includes('victory-fanfare.mp3'))),
        { timeout: 8000 }
      ).toBe(true);
    });

    await Then('after the pause play continues with three rooms done', async () => {
      await expect.poll(async () => (await taruhState(page)).phase, { timeout: 18000 }).toBe('playing');
      const state = await taruhState(page);
      expect(state.roomsDone).toBe(3);
      expect(state.roomsSinceMilestone).toBe(0);
    });
  });

  test('the back button returns to the Game Picker', async ({ page }) => {
    await Given('TariQ Taruh is opened', async () => {
      await openTaruh(page);
    });

    await When('the child taps the back button', async () => {
      await page.locator('#taruhStage .pk-back-btn').click({ force: true });
    });

    await Then('the Game Picker is visible, the stage is hidden and the game is gone', async () => {
      await expect(page.locator('#gamePicker')).toBeVisible();
      await expect(page.locator('#taruhStage')).toHaveClass(/hidden/);
      expect(new URL(page.url()).pathname).toBe('/');
      expect(await page.evaluate(() => window.__taruhState)).toBeNull();
    });
  });

  test('with no active photo the game shows the empty state and the back button still works', async ({ page }) => {
    await Given('every object is switched off', async () => {
      await page.goto('/');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
      await page.evaluate(() => new Promise((resolve, reject) => {
        const req = indexedDB.open('tepuq_db');
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction(['objects'], 'readwrite');
          const store = tx.objectStore('objects');
          store.getAll().onsuccess = (e) => {
            e.target.result.forEach((o) => store.put({ ...o, active: false }));
          };
          tx.oncomplete = () => { db.close(); resolve(); };
        };
        req.onerror = () => reject(req.error);
      }));
    });

    await Given('TariQ Taruh is opened', async () => {
      await openTaruh(page, { waitForTile: false });
    });

    await Then('the empty state points to the admin and shows no photos', async () => {
      await expect(page.locator('#taruhStage')).toHaveAttribute('data-phase', 'empty');
      await expect(page.locator('#taruhStage .pk-empty h2')).toHaveText('Belum ada foto untuk dimainkan');
      await expect(page.locator('#taruhStage .pk-empty a[href="?mode=admin"]')).toBeVisible();
      await expect(page.locator('#taruhStage .taruh-tile')).toHaveCount(0);
    });

    await When('the child taps the back button', async () => {
      await page.locator('#taruhStage .pk-back-btn').click({ force: true });
    });

    await Then('the Game Picker is visible again', async () => {
      await expect(page.locator('#gamePicker')).toBeVisible();
    });
  });
});
