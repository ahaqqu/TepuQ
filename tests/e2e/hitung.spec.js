import { test, expect } from '@playwright/test';

const Given = test.step;
const When = test.step;
const Then = test.step;

// A milestone pause alone is 10s, so these tests easily cross the default 30s
// budget (same as balon.spec.js).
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
  // TepuQ Hitung sounds are bundled .mp3 clips played through <audio> elements,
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

// Lift a finger at a point: a copy is counted where the finger lifts.
async function liftAt(page, x, y) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.up();
}

// Open TepuQ Hitung from the Game Picker and wait for the round's copies.
// Pass { waitForCopies: false } to skip the copy wait, so the empty-state
// test can reuse the same way in (like balon.spec.js's openBalon).
async function openHitung(page, { waitForCopies = true } = {}) {
  await page.goto('/');
  await page.evaluate(() => { sessionStorage.clear(); });
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
  await expect(page.locator('#gamePicker')).toBeVisible();
  await page.locator('#btnGameHitung').click({ force: true });
  await expect(page.locator('#hitungStage')).toBeVisible();
  if (waitForCopies) {
    await expect(page.locator('#hitungStage .hitung-tile').first()).toBeVisible();
  }
}

// The game's state mirror (exposed for tests by src/hitung-game/index.js).
const hitungState = (page) => page.evaluate(() => {
  const s = window.__hitungState;
  return s && {
    phase: s.phase, round: s.round, roundsDone: s.roundsDone, successes: s.successes,
    count: s.count, countedCount: s.countedCount,
    name: s.pool.find((o) => o.id === s.objectId)?.name,
  };
});

// A copy that was not counted yet (the first of them).
const wholeTile = (page) => page.locator('#hitungStage .hitung-tile:not(.hitung-tile--counted)').first();

// Lift a finger on a copy that was not counted yet.
async function liftOnCopy(page) {
  const p = await centreOf(wholeTile(page));
  await liftAt(page, p.x, p.y);
}

// Count every copy of the current round, one lift each.
async function countRound(page) {
  const { count } = await hitungState(page);
  for (let i = 0; i < count; i += 1) await liftOnCopy(page);
}

// Wait until round number `n` is on screen and ready for touches.
async function waitForRound(page, n) {
  await expect.poll(async () => (await hitungState(page))?.round, { timeout: 15000 }).toBe(n);
  await expect(page.locator('#hitungStage')).toHaveAttribute('data-phase', 'playing');
}

// Indonesian number words, as the game speaks them.
const NUMBER_WORDS = ['Satu', 'Dua', 'Tiga', 'Empat', 'Lima'];

// A point inside the stage that is on no copy and on no button.
async function emptyPlayPoint(page) {
  return page.evaluate(() => {
    const h = window.innerHeight;
    const w = window.innerWidth;
    for (let y = h - 8; y > 80; y -= 10) {
      for (let x = 8; x < w; x += 10) {
        const el = document.elementFromPoint(x, y);
        if (el && el.closest('#hitungStage') && !el.closest('.hitung-tile') && !el.closest('button')) return { x, y };
      }
    }
    return { x: w - 6, y: h - 6 };
  });
}

// Change a TepuQ Hitung parent setting on the admin page.
async function openHitungSettings(page) {
  await page.goto('/?mode=admin');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
  await page.locator('#editorTabs .tab[data-editortab="hitung-settings"]').click({ force: true });
}

// Mock the three cloud sync endpoints (like cari.spec.js), but for the
// family user "Qila". Keeps a loggedIn flag in a closure.
async function mockLogin(page) {
  let loggedIn = false;
  await page.route('/api/login', async (route, request) => {
    const body = await request.postDataJSON();
    if (body?.user === 'Qila' && body?.pass === 'rahasia') {
      loggedIn = true;
      await route.fulfill({
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Set-Cookie': 'tepuq_session=dummy-token; Path=/; Max-Age=31536000; Secure; SameSite=Strict; HttpOnly',
        },
        body: JSON.stringify({ ok: true }),
      });
    } else {
      await route.fulfill({ status: 401, body: JSON.stringify({ ok: false }) });
    }
  });
  await page.route('/api/me', async (route) => {
    if (!loggedIn) {
      await route.fulfill({ status: 401, body: 'Unauthorized' });
      return;
    }
    await route.fulfill({
      status: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ok: true, user: 'Qila' }),
    });
  });
  await page.route('/api/sync', async (route) => {
    await route.fulfill({ status: loggedIn ? 204 : 401 });
  });
}

// Log in as Qila through the main-page sync form.
async function loginAsQila(page) {
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
  await page.locator('#mainSyncUser').fill('Qila');
  await page.locator('#mainSyncPass').fill('rahasia');
  await page.locator('#mainSyncForm button[type="submit"]').click({ force: true });
  await expect(page.locator('#mainSyncInfo')).toContainText('Qila');
}

test.describe('TepuQ Hitung', () => {
  test('the Game Picker lists TepuQ Hitung after TepuQ Balon and before TepuQ Musik', async ({ page }) => {
    await Given('the game is opened', async () => {
      await page.goto('/');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
    });

    await Then('TepuQ Hitung sits after TepuQ Balon and before TepuQ Musik', async () => {
      const ids = await page
        .locator('#gamePicker .mode-btn')
        .evaluateAll((els) => els.map((e) => e.id));
      // Relative order only, so adding more games to the picker stays valid.
      expect(ids.indexOf('btnGameHitung')).toBeGreaterThan(ids.indexOf('btnGameBalon'));
      expect(ids.indexOf('btnGameHitung')).toBeLessThan(ids.indexOf('btnGameMusik'));
    });
  });

  test('the first round shows two copies of one photo under two numbered slots and invites the child to count', async ({ page }) => {
    await Given('the browser records every spoken utterance', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TepuQ Hitung is opened', async () => {
      await openHitung(page);
    });

    await Then('the TTS invites the child to count', async () => {
      await expect.poll(
        () => page.evaluate(() => window.__spoken.includes('Ayo hitung!')),
        { timeout: 5000 }
      ).toBe(true);
    });

    await Then('two copies wait under two numbered slots', async () => {
      await expect(page.locator('#hitungStage .hitung-tile')).toHaveCount(2);
      await expect(page.locator('#hitungStage .hitung-slot')).toHaveCount(2);
      await expect(page.locator('#hitungStage .hitung-slot__badge').nth(0)).toHaveText('1');
      await expect(page.locator('#hitungStage .hitung-slot__badge').nth(1)).toHaveText('2');
    });

    await Then('the game knows it is round 1 counting to 2', async () => {
      const state = await hitungState(page);
      expect(state.round).toBe(1);
      expect(state.count).toBe(2);
    });

    await Then('every copy uses a default HTTP starter image', async () => {
      const srcs = await page
        .locator('#hitungStage .hitung-tile__img')
        .evaluateAll((imgs) => imgs.map((img) => img.getAttribute('src')));
      expect(srcs).toHaveLength(2);
      srcs.forEach((src) => {
        expect(src).toMatch(/assets\/starter\/.+\.webp/);
        expect(src).not.toMatch(/^blob:/);
      });
    });

    await Then('all the photos on the stage are copies of one photo', async () => {
      const srcs = await page
        .locator('#hitungStage img')
        .evaluateAll((imgs) => imgs.map((img) => img.getAttribute('src')));
      expect(srcs.length).toBeGreaterThan(0);
      expect(new Set(srcs).size).toBe(1);
    });
  });

  test('a copy is counted where the finger lifts: the number is spoken and the copy lands in its slot', async ({ page }) => {
    await Given('the browser records every spoken utterance', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TepuQ Hitung is opened', async () => {
      await openHitung(page);
    });

    await When('the child lifts a finger on the first copy', async () => {
      await liftOnCopy(page);
    });

    await Then('"Satu!" is spoken and the copy lands in slot 1', async () => {
      await expect.poll(
        () => page.evaluate(() => window.__spoken.includes('Satu!')),
        { timeout: 5000 }
      ).toBe(true);
      expect((await hitungState(page)).countedCount).toBe(1);
      await expect(page.locator('#hitungStage .hitung-tile[data-index="0"]')).toHaveClass(/hitung-tile--counted/);
      await expect(page.locator('#hitungStage .hitung-slot[data-index="0"]')).toHaveClass(/hitung-slot--filled/);
    });

    await When('the child lifts a finger on the second copy', async () => {
      await liftOnCopy(page);
    });

    await Then('"Dua!" is spoken and both slots are filled', async () => {
      await expect.poll(
        () => page.evaluate(() => window.__spoken.includes('Dua!')),
        { timeout: 5000 }
      ).toBe(true);
      await expect(page.locator('#hitungStage .hitung-slot--filled')).toHaveCount(2);
      await expect.poll(async () => (await hitungState(page)).roundsDone, { timeout: 5000 }).toBe(1);
    });

    await Then('the voice counts the whole round', async () => {
      // The line is spoken about 1.5s after the last lift; build it from the
      // round's photo name before the next round replaces it.
      const state = await hitungState(page);
      const name = state.name.charAt(0).toLowerCase() + state.name.slice(1);
      await expect.poll(
        () => page.evaluate(
          (spoken) => window.__spoken.includes(spoken),
          `${NUMBER_WORDS[1]} ${name}! Hebat!`
        ),
        { timeout: 8000 }
      ).toBe(true);
    });

    await Then('the next round pops in with one copy more', async () => {
      await waitForRound(page, 2);
      expect((await hitungState(page)).count).toBe(3);
      await expect(page.locator('#hitungStage .hitung-tile')).toHaveCount(3);
      await expect(page.locator('#hitungStage .hitung-slot--filled')).toHaveCount(0);
    });
  });

  test('a lift on empty space counts nothing, and a finger that slides from empty space onto a copy counts it', async ({ page }) => {
    let point = null;

    await Given('TepuQ Hitung is opened', async () => {
      await openHitung(page);
    });

    await When('the child lifts a finger on empty space', async () => {
      point = await emptyPlayPoint(page);
      await liftAt(page, point.x, point.y);
    });

    await Then('no copy is counted', async () => {
      expect((await hitungState(page)).countedCount).toBe(0);
      await expect(page.locator('#hitungStage .hitung-slot--filled')).toHaveCount(0);
    });

    await When('a finger presses that empty space, slides onto a copy and lifts there', async () => {
      const copy = await centreOf(wholeTile(page));
      await page.mouse.move(point.x, point.y);
      await page.mouse.down();
      await page.mouse.move(copy.x, copy.y, { steps: 8 });
      await page.mouse.up();
    });

    await Then('the copy is counted where the finger lifted', async () => {
      await expect.poll(async () => (await hitungState(page)).countedCount, { timeout: 5000 }).toBe(1);
    });
  });

  test('while another finger is already touching, a finger lifting on a copy counts nothing', async ({ page }) => {
    await Given('TepuQ Hitung is opened', async () => {
      await openHitung(page);
    });

    await When('one finger rests on empty space and a second finger lands on a copy and lifts there', async () => {
      const from = await emptyPlayPoint(page);
      const to = await centreOf(wholeTile(page));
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
        const stage = document.getElementById('hitungStage');
        stage.dispatchEvent(event('pointerdown', from.x, from.y, 11)); // a finger rests on empty space
        stage.dispatchEvent(event('pointerdown', to.x, to.y, 12));     // a second finger lands on the copy
        stage.dispatchEvent(event('pointerup', to.x, to.y, 12));       // ...and lifts on the copy
      }, { from, to });
    });

    await Then('the lift on the copy counts nothing', async () => {
      expect((await hitungState(page)).countedCount).toBe(0);
      await expect(page.locator('#hitungStage .hitung-slot--filled')).toHaveCount(0);
    });

    await When('the resting finger lifts too, and a fresh single finger lifts on a copy', async () => {
      await page.evaluate(() => {
        const stage = document.getElementById('hitungStage');
        stage.dispatchEvent(new PointerEvent('pointerup', {
          bubbles: true, cancelable: true, composed: true,
          pointerId: 11, pointerType: 'touch', isPrimary: true, buttons: 1,
          clientX: 10, clientY: 10,
        }));
      });
      await liftOnCopy(page);
    });

    await Then('that fresh single-finger lift counts the copy', async () => {
      await expect.poll(async () => (await hitungState(page)).countedCount, { timeout: 5000 }).toBe(1);
    });
  });

  test('every 2nd round shows the big celebration and then play continues', async ({ page }) => {
    await Given('celebrateEvery is set to 2', async () => {
      // Must happen BEFORE the stub is installed or the game is opened.
      await openHitungSettings(page);
      await page.locator('#setHitungCelebrateEvery').fill('2');
      await page.locator('#btnSaveHitungSettings').click({ force: true });
      await expect(page.locator('text=Pengaturan TepuQ Hitung disimpan')).toBeVisible();
    });

    await Given('the browser records speech and audio, firing speech end events', async () => {
      await page.addInitScript(stubSpeech, true);
    });

    await Given('TepuQ Hitung is opened', async () => {
      await openHitung(page);
    });

    await When('the child counts two rounds', async () => {
      await countRound(page);
      await waitForRound(page, 2);
      await countRound(page);
    });

    await Then('the celebration shows "Kamu hebat!"', async () => {
      await expect(page.locator('#hitungStage')).toHaveAttribute('data-phase', 'milestone');
      await expect(page.locator('#hitungStage .pk-celebration')).toBeVisible();
      await expect(page.locator('#hitungStage .pk-celebration__line')).toHaveText('Kamu hebat!');
      await expect.poll(
        () => page.evaluate(() => window.__spoken.includes('Kamu hebat!')),
        { timeout: 8000 }
      ).toBe(true);
      await expect.poll(
        () => page.evaluate(() => window.__plays.some((p) => p.includes('victory-fanfare.mp3'))),
        { timeout: 8000 }
      ).toBe(true);
    });

    await Then('after the pause the next round starts from zero successes', async () => {
      await expect.poll(async () => (await hitungState(page)).phase, { timeout: 15000 }).toBe('playing');
      await expect(page.locator('#hitungStage .pk-celebration')).toBeHidden();
      const state = await hitungState(page);
      expect(state.roundsDone).toBe(2);
      expect(state.successes).toBe(0);
      expect(state.round).toBe(3);
    });

    await Then('the round after a milestone is an ordinary one, with no second big celebration', async () => {
      await countRound(page);
      // The round ends on the last lift, so a celebration overlay would be up already.
      await expect(page.locator('#hitungStage .pk-celebration')).toBeHidden();
      await waitForRound(page, 4);
      expect((await hitungState(page)).successes).toBe(1);
    });
  });

  test('the celebration names the child when the family is logged in', async ({ page }) => {
    await Given('the cloud sync endpoints are mocked', async () => {
      await mockLogin(page);
    });

    await Given('celebrateEvery is set to 2', async () => {
      await openHitungSettings(page);
      await page.locator('#setHitungCelebrateEvery').fill('2');
      await page.locator('#btnSaveHitungSettings').click({ force: true });
      await expect(page.locator('text=Pengaturan TepuQ Hitung disimpan')).toBeVisible();
    });

    await Given('the browser records speech and audio, firing speech end events', async () => {
      await page.addInitScript(stubSpeech, true);
    });

    await Given('the parent logs in as Qila on the main page', async () => {
      await loginAsQila(page);
    });

    await When('TepuQ Hitung is opened and the child counts two rounds', async () => {
      await openHitung(page);
      await countRound(page);
      await waitForRound(page, 2);
      await countRound(page);
    });

    await Then('the overlay names the logged-in child', async () => {
      await expect(page.locator('#hitungStage .pk-celebration')).toBeVisible();
      await expect(page.locator('#hitungStage .pk-celebration__line')).toHaveText('Kamu hebat, Qila!');
      await expect.poll(
        () => page.evaluate(() => window.__spoken.includes('Kamu hebat, Qila!')),
        { timeout: 8000 }
      ).toBe(true);
    });

    await Then('after the pause the next round starts', async () => {
      await expect.poll(async () => (await hitungState(page)).phase, { timeout: 15000 }).toBe('playing');
    });
  });

  test('the speaker says the next number to count', async ({ page }) => {
    await Given('the browser records every spoken utterance', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TepuQ Hitung is opened', async () => {
      await openHitung(page);
    });

    await When('the child taps the speaker before the first lift', async () => {
      await page.locator('#hitungStage .pk-replay').click();
    });

    await Then('the invitation is spoken again', async () => {
      await expect.poll(
        () => page.evaluate(() => window.__spoken.filter((t) => t === 'Ayo hitung!').length),
        { timeout: 5000 }
      ).toBeGreaterThanOrEqual(2);
    });

    await When('the child counts one copy and taps the speaker again', async () => {
      await liftOnCopy(page);
      await page.locator('#hitungStage .pk-replay').click();
    });

    await Then('the next number is spoken', async () => {
      await expect.poll(
        () => page.evaluate(() => window.__spoken.includes('Dua!')),
        { timeout: 5000 }
      ).toBe(true);
    });
  });

  test('the parent chooses how far a round counts', async ({ page }) => {
    await Given('the parent sets "Hitung sampai" to 5', async () => {
      await openHitungSettings(page);
      await page.locator('#setHitungCountUpTo').selectOption('5');
      await page.locator('#btnSaveHitungSettings').click({ force: true });
      await expect(page.locator('text=Pengaturan TepuQ Hitung disimpan')).toBeVisible();
    });

    await Given('TepuQ Hitung is opened', async () => {
      await openHitung(page);
    });

    await Then('the first round still counts 2 copies', async () => {
      const state = await hitungState(page);
      expect(state.round).toBe(1);
      expect(state.count).toBe(2);
    });

    await When('the child counts round after round', async () => {
      await countRound(page);
      await waitForRound(page, 2);
      await countRound(page);
      await waitForRound(page, 3);
      await countRound(page);
      await waitForRound(page, 4);
    });

    await Then('the counts climb by one up to 5', async () => {
      expect((await hitungState(page)).count).toBe(5);
    });

    await When('the parent resets TepuQ Hitung settings to the defaults', async () => {
      await openHitungSettings(page);
      await page.locator('#btnResetHitungSettings').click({ force: true });
      await expect(page.locator('text=Pengaturan TepuQ Hitung direset')).toBeVisible();
    });

    await Then('a new game counts 2 again', async () => {
      await openHitung(page);
      const state = await hitungState(page);
      expect(state.round).toBe(1);
      expect(state.count).toBe(2);
    });
  });

  test('the back button returns to the Game Picker', async ({ page }) => {
    await Given('TepuQ Hitung is opened', async () => {
      await openHitung(page);
    });

    await When('the child taps the back button', async () => {
      await page.locator('#hitungStage .pk-back-btn').click({ force: true });
    });

    await Then('the Game Picker is visible, the stage is hidden and the game is gone', async () => {
      await expect(page.locator('#gamePicker')).toBeVisible();
      await expect(page.locator('#hitungStage')).toHaveClass(/hidden/);
      expect(await page.evaluate(() => window.__hitungState)).toBeNull();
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

    await Given('TepuQ Hitung is opened', async () => {
      await openHitung(page, { waitForCopies: false });
    });

    await Then('the empty state points to the admin and shows no copies', async () => {
      await expect(page.locator('#hitungStage')).toHaveAttribute('data-phase', 'empty');
      await expect(page.locator('#hitungStage .pk-empty h2')).toHaveText('Belum ada foto untuk dihitung');
      await expect(page.locator('#hitungStage .pk-empty a[href="?mode=admin"]')).toBeVisible();
      await expect(page.locator('#hitungStage .hitung-tile')).toHaveCount(0);
    });

    await When('the child taps the back button', async () => {
      await page.locator('#hitungStage .pk-back-btn').click({ force: true });
    });

    await Then('the Game Picker is visible again', async () => {
      await expect(page.locator('#gamePicker')).toBeVisible();
    });
  });
});

test.describe('TepuQ Hitung on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('a real touch on a copy counts it', async ({ page }) => {
    await Given('the browser records every spoken utterance', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TepuQ Hitung is opened on a phone-sized touchscreen', async () => {
      await openHitung(page);
    });

    await When('the child touches a copy', async () => {
      await page.locator('#hitungStage .hitung-tile').first().tap();
    });

    await Then('the touch counts the copy and the number is spoken', async () => {
      await expect.poll(async () => (await hitungState(page)).countedCount, { timeout: 5000 }).toBe(1);
      await expect.poll(
        () => page.evaluate(() => window.__spoken.includes('Satu!')),
        { timeout: 5000 }
      ).toBe(true);
    });
  });

  test('while another finger is already touching, a touch on a copy counts nothing', async ({ page }) => {
    await Given('TepuQ Hitung is opened on a phone-sized touchscreen', async () => {
      await openHitung(page);
    });

    await When('one finger rests on empty space and a second finger touches a copy and lifts there', async () => {
      const from = await emptyPlayPoint(page);
      const to = await centreOf(wholeTile(page));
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
        const stage = document.getElementById('hitungStage');
        stage.dispatchEvent(event('pointerdown', from.x, from.y, 11)); // a finger rests on empty space
        stage.dispatchEvent(event('pointerdown', to.x, to.y, 12));     // a second finger lands on the copy
        stage.dispatchEvent(event('pointerup', to.x, to.y, 12));       // ...and lifts on the copy
      }, { from, to });
    });

    await Then('the touch counts nothing', async () => {
      expect((await hitungState(page)).countedCount).toBe(0);
    });

    await When('the resting finger lifts and the child taps a copy with one finger', async () => {
      await page.evaluate(() => {
        const stage = document.getElementById('hitungStage');
        stage.dispatchEvent(new PointerEvent('pointerup', {
          bubbles: true, cancelable: true, composed: true,
          pointerId: 11, pointerType: 'touch', isPrimary: true, buttons: 1,
          clientX: 10, clientY: 10,
        }));
      });
      await wholeTile(page).tap();
    });

    await Then('the single-finger tap counts the copy', async () => {
      await expect.poll(async () => (await hitungState(page)).countedCount, { timeout: 5000 }).toBe(1);
    });
  });
});
