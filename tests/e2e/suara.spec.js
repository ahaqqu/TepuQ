import { test, expect } from '@playwright/test';

const Given = test.step;
const When = test.step;
const Then = test.step;

// A milestone pause alone is 10s, so these tests easily cross the default 30s
// budget (same as tubuh.spec.js).
test.describe.configure({ timeout: 90000 });

// Record every spoken utterance and audio clip playback. Installed with
// page.addInitScript(stubSpeech, true|false) — the function runs in the page,
// so it takes its flag there. (Kept local: specs must not import each other.)
function stubSpeech(fireOnEnd) {
  window.__spoken = [];
  window.__plays = [];
  // speechSynthesis is a read-only accessor, so defineProperty is the only
  // way the stub takes effect; the clips are audio elements, so record play().
  const fakeSynth = {
    speaking: false, pending: false, paused: false,
    getVoices: () => [], cancel: () => {}, resume: () => {},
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

// Lift a finger at a point: a photo is chosen where the finger lifts.
async function liftAt(page, x, y) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.up();
}

// The built-in pack (src/suara-game/game-state.js): what the voice says, and
// whether the sound is an animal or a vehicle.
const NAMES = {
  kucing: 'Kucing', anjing: 'Anjing', sapi: 'Sapi', ayam: 'Ayam',
  bebek: 'Bebek', katak: 'Katak', mobil: 'Mobil', sepeda: 'Sepeda', kereta: 'Kereta api',
};
const KINDS = {
  kucing: 'animal', anjing: 'animal', sapi: 'animal', ayam: 'animal',
  bebek: 'animal', katak: 'animal', mobil: 'vehicle', sepeda: 'vehicle', kereta: 'vehicle',
};

// Open TepuQ Suara from the Game Picker and wait for the first sound.
async function openSuara(page) {
  await page.goto('/');
  await page.evaluate(() => { sessionStorage.clear(); });
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
  await expect(page.locator('#gamePicker')).toBeVisible();
  await page.locator('#btnGameSuara').click({ force: true });
  await expect(page.locator('#suaraStage')).toBeVisible();
  await waitForAsk(page);
}

// The game's state mirror (exposed for tests by src/suara-game/index.js).
const suaraState = (page) => page.evaluate(() => {
  const s = window.__suaraState;
  return s && {
    phase: s.phase, round: s.round, target: s.target, cardIds: s.cardIds,
    misses: s.misses, hint: s.hint, found: s.found,
    foundSinceMilestone: s.foundSinceMilestone, celebrateEvery: s.settings.celebrateEvery,
  };
});

// Wait until a sound is asked for and lifts may count.
async function waitForAsk(page) {
  await expect.poll(async () => (await suaraState(page))?.phase, { timeout: 15000 }).toBe('playing');
  await expect(page.locator('#suaraStage')).toHaveAttribute('data-phase', 'playing');
}

// At game start every clip plays once muted (audio unlock), so drop the
// unlock's plays before asserting on what the round itself plays.
async function clearPlays(page) {
  await page.evaluate(() => { window.__plays.length = 0; });
}

// How many times a clip has started (the src carries ?v=…, so match the path).
const playCount = (page, id) => page.evaluate(
  (soundId) => window.__plays.filter((p) => p.includes(`/assets/suara/${soundId}.mp3`)).length,
  id
);

// How often a line has been spoken so far.
const spokenCount = (page, line) => page.evaluate(
  (spoken) => window.__spoken.filter((t) => t === spoken).length,
  line
);

// The centre of the asked photo.
async function askedCentre(page) {
  const target = (await suaraState(page)).target.id;
  return centreOf(page.locator(`#suaraStage .su-card[data-sound="${target}"]`));
}

// Lift a finger on a photo that was NOT asked for; returns its id.
async function liftOnOther(page) {
  const s = await suaraState(page);
  const other = s.cardIds.find((id) => id !== s.target.id);
  const c = await centreOf(page.locator(`#suaraStage .su-card[data-sound="${other}"]`));
  await liftAt(page, c.x, c.y);
  return other;
}

// A point on the stage that is on no photo and on no button.
async function emptyBoardPoint(page) {
  return page.evaluate(() => {
    const h = window.innerHeight;
    const w = window.innerWidth;
    for (let y = h - 8; y > 80; y -= 10) {
      for (let x = 8; x < w; x += 10) {
        const el = document.elementFromPoint(x, y);
        if (el && el.closest('#suaraStage') && !el.closest('.su-card') && !el.closest('button')) return { x, y };
      }
    }
    return { x: w - 6, y: h - 6 };
  });
}

// Wait for round `n` to be asking, then lift a finger on the asked photo.
async function findAsked(page, round) {
  await expect.poll(async () => {
    const s = await suaraState(page);
    return s && s.phase === 'playing' && s.round === round ? 'asking' : 'waiting';
  }, { timeout: 30000 }).toBe('asking');
  const c = await askedCentre(page);
  await liftAt(page, c.x, c.y);
}

test.describe('TepuQ Suara', () => {
  test('the game opens with three photos, says "Dengar!" and plays the asked sound', async ({ page }) => {
    let target = null;

    await Given('the browser records every spoken utterance and clip', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TepuQ Suara is opened', async () => {
      await openSuara(page);
      target = (await suaraState(page)).target.id;
    });

    await Then('three photos are on the board, each with its picture', async () => {
      await expect(page.locator('#suaraStage .su-card')).toHaveCount(3);
      await expect(page.locator('#suaraStage .su-card img')).toHaveCount(3);
    });

    await Then('the voice says "Dengar!"', async () => {
      await expect.poll(
        () => page.evaluate(() => window.__spoken[window.__spoken.length - 1]),
        { timeout: 5000 }
      ).toBe('Dengar!');
    });

    await Then('the asked sound plays (the muted unlock plays are dropped first)', async () => {
      await clearPlays(page);
      await expect.poll(() => playCount(page, target), { timeout: 8000 }).toBeGreaterThanOrEqual(1);
    });
  });

  test('a lift on another photo makes it answer, names it, and the asked sound plays again', async ({ page }) => {
    let target = null;
    let other = null;
    let playsOfTarget = 0;

    await Given('the browser records every spoken utterance and clip', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TepuQ Suara is opened and the asked sound has played', async () => {
      await openSuara(page);
      target = (await suaraState(page)).target.id;
      await clearPlays(page);
      await expect.poll(() => playCount(page, target), { timeout: 8000 }).toBeGreaterThanOrEqual(1);
      playsOfTarget = await playCount(page, target);
    });

    await When('the child lifts a finger on another photo', async () => {
      other = await liftOnOther(page);
    });

    await Then('the other photo answers with its own sound and nothing is counted', async () => {
      await expect.poll(() => playCount(page, other), { timeout: 5000 }).toBeGreaterThanOrEqual(1);
      const state = await suaraState(page);
      expect(state.found).toBe(0);
      expect(state.misses).toBe(1);
      expect(state.round).toBe(1);
      expect(state.target.id).toBe(target);
      await expect(page.locator(`#suaraStage .su-card[data-sound="${other}"]`)).toHaveClass(/su-card--named/);
    });

    await Then('the voice names it ("<Nama>.")', async () => {
      await expect.poll(() => spokenCount(page, `${NAMES[other]}.`), { timeout: 8000 }).toBeGreaterThanOrEqual(1);
    });

    await Then('the asked sound plays again', async () => {
      await expect.poll(() => playCount(page, target), { timeout: 8000 }).toBeGreaterThan(playsOfTarget);
    });
  });

  test('touching empty space and sliding onto the asked photo finds it', async ({ page }) => {
    let target = null;
    let foundLine = '';

    await Given('the browser records every spoken utterance and clip', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TepuQ Suara is opened', async () => {
      await openSuara(page);
      target = (await suaraState(page)).target.id;
      foundLine = `${NAMES[target]}! Hebat!`;
    });

    await When('a finger presses below the photo, slides onto it and lifts there', async () => {
      const to = await askedCentre(page);
      await page.mouse.move(to.x, to.y + 30);
      await page.mouse.down();
      await page.mouse.move(to.x, to.y, { steps: 6 });
      await page.mouse.up();
    });

    await Then('the photo is found where the finger lifted', async () => {
      await expect.poll(async () => (await suaraState(page)).found, { timeout: 5000 }).toBe(1);
      await expect(page.locator(`#suaraStage .su-card[data-sound="${target}"]`)).toHaveClass(/su-card--answer/);
    });

    await Then('the voice celebrates with "<Nama>! Hebat!"', async () => {
      await expect.poll(() => spokenCount(page, foundLine), { timeout: 8000 }).toBeGreaterThanOrEqual(1);
    });

    await Then('the next round starts and asks again', async () => {
      await expect.poll(async () => (await suaraState(page)).round, { timeout: 15000 }).toBe(2);
      await waitForAsk(page);
    });
  });

  test('while another finger is already touching, a second finger lifting on the asked photo counts nothing', async ({ page }) => {
    await Given('TepuQ Suara is opened', async () => {
      await openSuara(page);
    });

    await When('one finger rests on empty space and a second finger lifts on the asked photo', async () => {
      const from = await emptyBoardPoint(page);
      const to = await askedCentre(page);
      await page.evaluate(({ from, to }) => {
        const event = (type, x, y, pointerId) => new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          composed: true,
          pointerId,
          pointerType: 'touch',
          isPrimary: pointerId === 11,
          clientX: x,
          clientY: y,
          buttons: 1,
        });
        const stage = document.getElementById('suaraStage');
        stage.dispatchEvent(event('pointerdown', from.x, from.y, 11)); // a finger rests on empty space
        stage.dispatchEvent(event('pointerdown', to.x, to.y, 12));     // a second finger lands on the photo
        stage.dispatchEvent(event('pointerup', to.x, to.y, 12));       // ...and lifts on the photo
      }, { from, to });
    });

    await Then('the lift on the photo counts nothing', async () => {
      const state = await suaraState(page);
      expect(state.found).toBe(0);
      expect(state.misses).toBe(0);
    });

    await When('the resting finger lifts too, and a fresh single finger lifts on the photo', async () => {
      await page.evaluate(() => {
        const stage = document.getElementById('suaraStage');
        stage.dispatchEvent(new PointerEvent('pointerup', {
          bubbles: true, cancelable: true, composed: true,
          pointerId: 11, pointerType: 'touch', isPrimary: true, buttons: 1,
          clientX: 10, clientY: 10,
        }));
      });
      const c = await askedCentre(page);
      await liftAt(page, c.x, c.y);
    });

    await Then('that fresh single-finger lift finds the photo', async () => {
      await expect.poll(async () => (await suaraState(page)).found, { timeout: 5000 }).toBe(1);
    });
  });

  test('after two lifts on other photos the asked photo pulses', async ({ page }) => {
    let target = null;

    await Given('TepuQ Suara is opened', async () => {
      await page.addInitScript(stubSpeech, false);
      await openSuara(page);
      target = (await suaraState(page)).target.id;
    });

    await When('the child lifts a finger on another photo twice', async () => {
      await liftOnOther(page);
      await liftOnOther(page);
    });

    await Then('the asked photo starts pulsing', async () => {
      await expect.poll(async () => (await suaraState(page)).misses, { timeout: 5000 }).toBe(2);
      await expect.poll(async () => (await suaraState(page)).hint, { timeout: 5000 }).toBe(true);
      await expect(page.locator(`#suaraStage .su-card[data-sound="${target}"]`)).toHaveClass(/su-card--hint/);
    });
  });

  test('after five found sounds the big celebration shows "Kamu hebat!" and the next round follows', async ({ page }) => {
    await Given('the browser records every spoken utterance and clip', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TepuQ Suara is opened', async () => {
      await openSuara(page);
    });

    await When('the child finds five sounds, one lift each', async () => {
      for (let i = 1; i <= 5; i += 1) await findAsked(page, i);
    });

    await Then('the fifth find shows the celebration "Kamu hebat!"', async () => {
      await expect.poll(async () => (await suaraState(page)).phase, { timeout: 15000 }).toBe('milestone');
      await expect(page.locator('#suaraStage .pk-celebration')).toBeVisible();
      await expect(page.locator('#suaraStage .pk-celebration__line')).toHaveText('Kamu hebat!');
      await expect.poll(() => spokenCount(page, 'Kamu hebat!'), { timeout: 8000 }).toBeGreaterThanOrEqual(1);
    });

    await Then('after the pause play continues with the count restarted', async () => {
      await expect.poll(async () => (await suaraState(page)).phase, { timeout: 30000 }).toBe('playing');
      const state = await suaraState(page);
      expect(state.found).toBe(5);
      expect(state.foundSinceMilestone).toBe(0);
    });
  });

  test('early rounds mix animals and vehicles, later rounds show three of one kind', async ({ page }) => {
    const boards = []; // the kinds on the board of every round played

    await Given('TepuQ Suara is opened', async () => {
      await openSuara(page);
    });

    await When('the child plays rounds 1 to 9 by always lifting the asked photo', async () => {
      for (let r = 1; r <= 9; r += 1) {
        await expect.poll(async () => {
          const s = await suaraState(page);
          return s && s.phase === 'playing' && s.round === r ? 'asking' : 'waiting';
        }, { timeout: 30000 }).toBe('asking');
        const s = await suaraState(page);
        boards.push(s.cardIds.map((id) => KINDS[id]));
        const c = await askedCentre(page);
        await liftAt(page, c.x, c.y);
      }
    });

    await Then('rounds 1 to 6 put the other kind next to the asked sound', async () => {
      for (const kinds of boards.slice(0, 6)) expect(new Set(kinds).size).toBe(2);
    });

    await Then('rounds 7 to 9 show three photos of one kind', async () => {
      for (const kinds of boards.slice(6)) expect(new Set(kinds).size).toBe(1);
    });
  });

  test('the parent chooses how often to celebrate', async ({ page }) => {
    await Given('the parent sets "Rayakan Setiap" to 2 in the TepuQ Suara tab', async () => {
      await page.goto('/?mode=admin');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
      await page.locator('#editorTabs .tab[data-editortab="suara-settings"]').click({ force: true });
      await page.locator('#setSuaraCelebrateEvery').fill('2');
      await page.locator('#btnSaveSuaraSettings').click({ force: true });
      await expect(page.locator('text=Pengaturan TepuQ Suara disimpan')).toBeVisible();
    });

    await Given('TepuQ Suara is opened', async () => {
      await openSuara(page);
      await expect.poll(async () => (await suaraState(page)).celebrateEvery, { timeout: 5000 }).toBe(2);
    });

    await When('the child finds two sounds, one lift each', async () => {
      await findAsked(page, 1);
      await findAsked(page, 2);
    });

    await Then('the second find is already the milestone', async () => {
      await expect.poll(async () => (await suaraState(page)).phase, { timeout: 15000 }).toBe('milestone');
      await expect(page.locator('#suaraStage .pk-celebration')).toBeVisible();
      await expect(page.locator('#suaraStage .pk-celebration__line')).toHaveText('Kamu hebat!');
    });

    await Then('after the pause the third round asks', async () => {
      await expect.poll(async () => {
        const s = await suaraState(page);
        return s && s.phase === 'playing' && s.round === 3 ? 'asking' : 'waiting';
      }, { timeout: 30000 }).toBe('asking');
    });
  });

  test('the back button returns to the Game Picker', async ({ page }) => {
    await Given('TepuQ Suara is opened', async () => {
      await openSuara(page);
    });

    await When('the child taps the back button', async () => {
      await page.locator('#suaraStage .pk-back-btn').click({ force: true });
    });

    await Then('the Game Picker is visible, the stage is hidden and the game is gone', async () => {
      await expect(page.locator('#gamePicker')).toBeVisible();
      await expect(page.locator('#suaraStage')).toHaveClass(/hidden/);
      expect(new URL(page.url()).pathname).toBe('/');
      expect(await page.evaluate(() => window.__suaraState)).toBeNull();
    });
  });
});

test.describe('TepuQ Suara on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the three photos are on screen, square and big, clear of the buttons', async ({ page }) => {
    const boxes = [];

    await Given('TepuQ Suara is opened on a phone-sized touchscreen', async () => {
      await openSuara(page);
    });

    await Then('every photo is square, big and inside the viewport', async () => {
      const cards = await page.locator('#suaraStage .su-card').all();
      expect(cards).toHaveLength(3);
      for (const card of cards) {
        const b = await card.boundingBox();
        expect(b.width).toBeGreaterThanOrEqual(80);
        expect(Math.abs(b.width - b.height)).toBeLessThanOrEqual(1);
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.y).toBeGreaterThanOrEqual(0);
        expect(b.x + b.width).toBeLessThanOrEqual(390);
        expect(b.y + b.height).toBeLessThanOrEqual(844);
        boxes.push(b);
      }
    });

    await Then('the speaker and the back button are visible and cover no photo', async () => {
      const covers = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width
        && a.y < b.y + b.height && b.y < a.y + a.height;
      for (const sel of ['.pk-replay', '.pk-back-btn']) {
        const btn = page.locator(`#suaraStage ${sel}`);
        await expect(btn).toBeVisible();
        const b = await btn.boundingBox();
        for (const card of boxes) expect(covers(b, card)).toBeFalsy();
      }
    });
  });

  test('a real touch on the asked photo finds it', async ({ page }) => {
    let target = null;
    let foundLine = '';

    await Given('the browser records every spoken utterance and clip', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TepuQ Suara is opened on a phone-sized touchscreen', async () => {
      await openSuara(page);
      target = (await suaraState(page)).target.id;
      foundLine = `${NAMES[target]}! Hebat!`;
    });

    await When('the child touches the asked photo', async () => {
      await page.locator(`#suaraStage .su-card[data-sound="${target}"]`).tap();
    });

    await Then('the touch finds the photo and it is celebrated', async () => {
      await expect.poll(async () => (await suaraState(page)).found, { timeout: 5000 }).toBe(1);
      await expect.poll(() => spokenCount(page, foundLine), { timeout: 8000 }).toBeGreaterThanOrEqual(1);
    });
  });
});
