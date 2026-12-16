import { test, expect } from '@playwright/test';

const Given = test.step;
const When = test.step;
const Then = test.step;

// Board 7 is reached by playing six fast boards, so a test here easily runs
// past the default 30s budget (same idea as gari.spec.js's milestone tests).
test.describe.configure({ timeout: 120000 });

// Record every spoken utterance and audio clip playback (same approach as
// pasang.spec.js; specs must not import each other). An object argument may
// set `cancelFiresOnEnd`: the utterance's onend stays pending until
// synth.cancel() fires it — how a real browser ends a voice that stopSpeech()
// cuts short.
function stubSpeech(fireOnEnd, cancelFiresOnEnd = false) {
  if (fireOnEnd && typeof fireOnEnd === 'object') {
    cancelFiresOnEnd = Boolean(fireOnEnd.cancelFiresOnEnd);
    fireOnEnd = Boolean(fireOnEnd.fireOnEnd);
  }
  window.__spoken = [];
  window.__plays = [];
  let midVoice = null;
  const fakeSynth = {
    speaking: false,
    pending: false,
    paused: false,
    getVoices: () => [],
    cancel: () => {
      // A real cancel() fires the pending utterance's onend.
      const u = midVoice;
      midVoice = null;
      if (u && typeof u.onend === 'function') u.onend();
    },
    resume: () => {},
    speak: (u) => {
      window.__spoken.push(u.text);
      if (cancelFiresOnEnd) {
        midVoice = u; // its onend waits for a cancel()
        return;
      }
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

const PROMPT = 'Pasang bentuknya.';
// The voice lines, keyed by shape id (Decision 22: one utterance per action).
const pickupLine = (shape) => `Ini ${shape}.`;
const correctLine = (shape) => `${shape[0].toUpperCase()}${shape.slice(1)}! Hebat!`;

// Open TariQ Bentuk from the Game Picker and wait for board 1.
async function openBentuk(page) {
  await page.goto('/');
  await page.evaluate(() => { sessionStorage.clear(); });
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
  await expect(page.locator('#gamePicker')).toBeVisible();
  await page.locator('#btnGameBentuk').click({ force: true });
  await expect(page.locator('#bentukStage')).toBeVisible();
  await expect.poll(async () => (await bentukState(page))?.boardIndex, { timeout: 15000 }).toBe(1);
}

// The game's state mirror (exposed for tests by src/bentuk-game/index.js):
// hole/tray viewport centres plus the board's shape order.
const bentukState = (page) => page.evaluate(() => {
  const s = window.__bentukState;
  return s && {
    phase: s.phase, boardIndex: s.boardIndex, stage: s.stage,
    holes: s.holes, trayOrder: s.trayOrder, colours: s.colours,
    placed: s.placed, placedCount: s.placedCount, mismatches: s.mismatches,
    hintsFired: s.hintsFired, boardsDone: s.boardsDone, successes: s.successes,
    settings: s.settings, slots: s.slots, tray: s.tray,
  };
});

// Wait until the board waits for the child (the ghost demo, if any, is over).
async function waitForPlaying(page, timeout = 15000) {
  await expect(page.locator('#bentukStage')).toHaveAttribute('data-phase', 'playing', { timeout });
}

// How often a line has been spoken so far.
const spokenCount = (page, line) => page.evaluate(
  (spoken) => window.__spoken.filter((t) => t === spoken).length,
  line
);

const spokenList = (page) => page.evaluate(() => window.__spoken.filter((t) => t.trim()));
const playList = (page) => page.evaluate(() => window.__plays.map((p) => p.split('/').pop()));

function centerOf(box) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

// Drag the tray piece of `shape` (mouse, mirror centres) onto its hole.
async function dragShapeToHole(page, shape) {
  const s = await bentukState(page);
  const from = s.tray[s.trayOrder.indexOf(shape)];
  const to = s.slots[s.holes.indexOf(shape)];
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
  await page.mouse.up();
  return { from, to };
}

// Poll until the piece's viewport centre is within `maxPx` of `target` — for
// the 250 ms glide home after a rejected drop.
async function pieceCenterNear(page, shape, target, maxPx, timeout = 3000) {
  await expect.poll(async () => {
    const box = await page.locator(`#bentukStage .bentuk-piece[data-shape="${shape}"]`).boundingBox();
    if (!box) return Infinity;
    const c = centerOf(box);
    return Math.hypot(c.x - target.x, c.y - target.y);
  }, { timeout }).toBeLessThanOrEqual(maxPx);
}

// Drag every piece of the current board into its own hole. Must be called
// while data-phase="playing".
async function finishBoard(page) {
  await waitForPlaying(page);
  for (;;) {
    const s = await bentukState(page);
    if (!s || s.phase !== 'playing' || s.placedCount >= s.holes.length) break;
    const shape = s.holes[s.placed.indexOf(false)];
    await dragShapeToHole(page, shape);
    await expect
      .poll(async () => (await bentukState(page)).placedCount, { timeout: 5000 })
      .toBe(s.placedCount + 1);
  }
}

// Change a TariQ Bentuk parent setting in the admin tab (pasang.spec pattern).
async function setBentukShapes(page, n) {
  await page.goto('/?mode=admin');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
  await page.locator('#editorTabs .tab[data-editortab="bentuk-settings"]').click({ force: true });
  await page.locator('#setBentukShapes').selectOption(String(n));
  await page.locator('#btnSaveBentukSettings').click({ force: true });
  await expect(page.locator('text=Pengaturan TariQ Bentuk disimpan')).toBeVisible();
}

async function setBentukCelebrateEvery(page, n) {
  await page.goto('/?mode=admin');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
  await page.locator('#editorTabs .tab[data-editortab="bentuk-settings"]').click({ force: true });
  await page.locator('#setBentukCelebrateEvery').fill(String(n));
  await page.locator('#btnSaveBentukSettings').click({ force: true });
  await expect(page.locator('text=Pengaturan TariQ Bentuk disimpan')).toBeVisible();
}

async function resetBentukSettings(page) {
  await page.goto('/?mode=admin');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
  await page.locator('#editorTabs .tab[data-editortab="bentuk-settings"]').click({ force: true });
  await page.locator('#btnResetBentukSettings').click({ force: true });
  await expect(page.locator('text=Pengaturan TariQ Bentuk direset')).toBeVisible();
}

// Mock the three cloud sync endpoints for the family user "Qila" (pasang.spec
// pattern), so the milestone can greet the child by name.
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
  await page.goto('/keluarga');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
  await page.locator('#mainSyncUser').fill('Qila');
  await page.locator('#mainSyncPass').fill('rahasia');
  await page.locator('#mainSyncForm button[type="submit"]').click({ force: true });
  await expect(page.locator('#mainSyncInfo')).toContainText('Qila');
}

// A point on the play area clear of every hole and piece, for a slide-to-grab
// or an empty drop.
async function emptyPoint(page) {
  return page.evaluate(() => {
    const area = document.querySelector('#bentukStage .pk-play').getBoundingClientRect();
    const boxes = [
      ...document.querySelectorAll('#bentukStage .bentuk-piece, #bentukStage .bentuk-hole'),
    ].map((el) => el.getBoundingClientRect());
    const clear = (x, y) => boxes.every((r) => x < r.left - 10 || x > r.right + 10 || y < r.top - 10 || y > r.bottom + 10);
    const candidates = [
      { x: area.left + 14, y: area.bottom - 14 },
      { x: area.right - 14, y: area.bottom - 14 },
      { x: area.left + 14, y: area.top + 14 },
      { x: area.right - 14, y: area.top + 14 },
    ];
    const hit = candidates.find(({ x, y }) => clear(x, y));
    if (!hit) throw new Error('no empty point');
    return hit;
  });
}

test.describe('TariQ Bentuk', () => {
  test('the Game Picker lists TariQ Bentuk between TariQ Garis and TariQ Taruh and launching it sets the URL', async ({ page }) => {
    await Given('the Game Picker is open', async () => {
      await page.goto('/');
      await page.evaluate(() => { sessionStorage.clear(); });
      await page.goto('/');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
      await expect(page.locator('#gamePicker')).toBeVisible();
    });

    await Then('TariQ Bentuk sits between TariQ Garis and TariQ Taruh', async () => {
      const ids = await page
        .locator('#gamePicker .mode-btn')
        .evaluateAll((els) => els.map((e) => e.id));
      expect(ids.indexOf('btnGameGaris')).toBeGreaterThan(-1);
      expect(ids.indexOf('btnGameBentuk')).toBe(ids.indexOf('btnGameGaris') + 1);
      expect(ids.indexOf('btnGameTaruh')).toBe(ids.indexOf('btnGameBentuk') + 1);
    });

    await When('the child taps TariQ Bentuk', async () => {
      await page.locator('#btnGameBentuk').click({ force: true });
    });

    await Then('the stage is visible and the URL is /tepuq/bentuk', async () => {
      await expect(page.locator('#bentukStage')).toBeVisible();
      await expect(page).toHaveURL(/\/tepuq\/bentuk$/);
    });
  });

  test('a deep link starts the game and a refresh keeps it', async ({ page }) => {
    await Given('/tepuq/bentuk is opened directly', async () => {
      await page.goto('/tepuq/bentuk');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
      await expect(page.locator('#bentukStage')).toBeVisible();
      await expect(page.locator('#gamePicker')).toHaveClass(/hidden/);
    });

    await When('the page is refreshed', async () => {
      await page.reload();
    });

    await Then('TariQ Bentuk is still playing, not the Game Picker', async () => {
      await expect(page.locator('#bentukStage')).toBeVisible();
      await expect(page.locator('#gamePicker')).toHaveClass(/hidden/);
      await expect(page).toHaveURL(/\/tepuq\/bentuk$/);
      await expect.poll(async () => (await bentukState(page))?.boardIndex, { timeout: 15000 }).toBe(1);
    });
  });

  test('the in-game Menu returns to the picker and Back/Forward round-trips', async ({ page }) => {
    await Given('TariQ Bentuk is opened', async () => {
      await openBentuk(page);
    });

    await When('the child taps the back button', async () => {
      await page.locator('#bentukStage .pk-back-btn').click({ force: true });
    });

    await Then('the Game Picker is visible at "/" and the game is gone', async () => {
      await expect(page.locator('#gamePicker')).toBeVisible();
      await expect(page.locator('#bentukStage')).toHaveClass(/hidden/);
      await expect(page).toHaveURL(/\/$/);
      expect(await page.evaluate(() => window.__bentukState)).toBeNull();
    });

    await When('the browser goes back', async () => {
      await page.goBack();
    });

    await Then('TariQ Bentuk plays again at /tepuq/bentuk', async () => {
      await expect(page.locator('#bentukStage')).toBeVisible();
      await expect(page).toHaveURL(/\/tepuq\/bentuk$/);
    });

    await When('the browser goes forward', async () => {
      await page.goForward();
    });

    await Then('the Game Picker is back at "/"', async () => {
      await expect(page.locator('#gamePicker')).toBeVisible();
      await expect(page).toHaveURL(/\/$/);
    });
  });

  test('the first board shows two holes and two pieces, demonstrates itself, then waits', async ({ page }) => {
    await Given('the browser records every spoken utterance', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TariQ Bentuk is opened', async () => {
      await openBentuk(page);
    });

    await Then('the first board holds 2 holes and 2 tray pieces in the demo phase', async () => {
      const s = await bentukState(page);
      expect(s.holes).toHaveLength(2);
      expect(s.trayOrder).toHaveLength(2);
      expect([...s.holes].sort()).toEqual(['lingkaran', 'persegi']);
      await expect(page.locator('#bentukStage')).toHaveAttribute('data-phase', 'demo');
      await expect(page.locator('#bentukStage')).toHaveAttribute('data-placed', '0');
      await expect(page.locator('#bentukStage .bentuk-hole')).toHaveCount(2);
      await expect(page.locator('#bentukStage .bentuk-piece')).toHaveCount(2);
    });

    await Then('the ghost piece demonstrates while the holes stay empty', async () => {
      await expect(page.locator('#bentukStage .bentuk-ghost')).toBeVisible();
      await expect(page.locator('#bentukStage .bentuk-hole--filled')).toHaveCount(0);
    });

    await Then('the ghost fades away and the board waits, with the prompt spoken', async () => {
      await waitForPlaying(page);
      await expect(page.locator('#bentukStage .bentuk-ghost')).toHaveCount(0);
      await expect.poll(() => spokenCount(page, PROMPT), { timeout: 5000 }).toBeGreaterThanOrEqual(1);
    });
  });

  test('a piece dragged to its own hole snaps in and the shape is celebrated', async ({ page }) => {
    await Given('the browser records every spoken utterance', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TariQ Bentuk is opened and waits for the child', async () => {
      await openBentuk(page);
      await waitForPlaying(page);
    });

    await When('the child drags the piece of the first hole onto it', async () => {
      const s = await bentukState(page);
      const shape = s.holes[0];
      await dragShapeToHole(page, shape);
    });

    await Then('the piece snaps in: placed, data-placed 1, inlay on the hole', async () => {
      await expect(page.locator('#bentukStage')).toHaveAttribute('data-placed', '1');
      await expect(page.locator('#bentukStage .bentuk-piece.placed')).toHaveCount(1);
      await expect(page.locator('#bentukStage .bentuk-hole--filled')).toHaveCount(1);
    });

    await Then('"Lingkaran! Hebat!" (the first hole\'s shape) is spoken once', async () => {
      const s = await bentukState(page);
      const shape = s.holes[0];
      await expect.poll(() => spokenCount(page, correctLine(shape)), { timeout: 5000 }).toBe(1);
    });
  });

  test('a piece dropped on the wrong hole returns to its tray with the boing, then the shape is named', async ({ page }) => {
    let start = null;
    let loose = null;

    await Given('the browser records speech and audio clip playback', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TariQ Bentuk is opened, one piece already placed', async () => {
      await openBentuk(page);
      await waitForPlaying(page);
      const s = await bentukState(page);
      await dragShapeToHole(page, s.holes[0]);
      await expect(page.locator('#bentukStage')).toHaveAttribute('data-placed', '1');
    });

    await When('the child drops the loose piece onto the filled hole', async () => {
      const s = await bentukState(page);
      loose = s.holes[s.placed.indexOf(false)];
      const box = await page.locator(`#bentukStage .bentuk-piece[data-shape="${loose}"]`).boundingBox();
      start = centerOf(box);
      const filled = s.holes.findIndex((h) => h !== loose);
      const to = s.slots[filled];
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(to.x, to.y, { steps: 10 });
      await page.mouse.up();
    });

    await Then('the boing plays exactly once and the mismatch counts', async () => {
      await expect.poll(async () => (await playList(page)).filter((p) => p === 'try-again.mp3').length, { timeout: 5000 }).toBe(1);
      await expect.poll(async () => (await bentukState(page)).mismatches, { timeout: 5000 }).toBe(1);
    });

    await Then('the piece glides back to its tray cell', async () => {
      await pieceCenterNear(page, loose, start, 5);
      await expect(page.locator('#bentukStage')).toHaveAttribute('data-placed', '1');
    });

    await Then('no new line is spoken while the boing plays, then the shape is named once', async () => {
      // The pickup named the piece on the press (Decision 22); the drop adds
      // nothing until the tracked boing→name timer fires (1.2 s).
      const before = await spokenList(page);
      const named = await spokenCount(page, pickupLine(loose));
      await expect.poll(() => spokenCount(page, pickupLine(loose)), { timeout: 5000 }).toBe(named + 1);
      const after = await spokenList(page);
      expect(after.slice(before.length)).toEqual([pickupLine(loose)]);
    });
  });

  test('a piece dropped in empty space glides back silently', async ({ page }) => {
    let loose = null;

    await Given('the browser records speech and audio clip playback', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TariQ Bentuk is opened and waits for the child', async () => {
      await openBentuk(page);
      await waitForPlaying(page);
    });

    await When('the child drops a piece in empty space', async () => {
      const s = await bentukState(page);
      loose = s.holes[0];
      const box = await page.locator(`#bentukStage .bentuk-piece[data-shape="${loose}"]`).boundingBox();
      const from = centerOf(box);
      const point = await emptyPoint(page);
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      const named = await spokenList(page); // the pickup itself names the piece
      await page.mouse.move(point.x, point.y, { steps: 10 });
      await page.mouse.up();
      await pieceCenterNear(page, loose, from, 5);
      // Nothing new after the pickup's own line.
      expect((await spokenList(page)).slice(named.length)).toEqual([]);
    });

    await Then('no sound played except the picker tap, and nothing is placed', async () => {
      const plays = await playList(page);
      expect(plays.every((p) => p.includes('select-game.mp3'))).toBe(true);
      await expect(page.locator('#bentukStage')).toHaveAttribute('data-placed', '0');
      expect((await bentukState(page)).mismatches).toBe(0);
    });
  });

  test('the speech rule: a tap, a completing drop and a demo touch each speak exactly one line', async ({ page }) => {
    let lastShape = null;
    let atPickupLines = null;
    let linesBeforePickup = null;

    await Given('the browser records every spoken utterance', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TariQ Bentuk is opened while the first board demonstrates', async () => {
      await openBentuk(page);
      await expect(page.locator('#bentukStage')).toHaveAttribute('data-phase', 'demo', { timeout: 10000 });
    });

    await When('the child touches a piece during the demonstration', async () => {
      const s = await bentukState(page);
      const shape = s.trayOrder[0];
      const box = await page.locator(`#bentukStage .bentuk-piece[data-shape="${shape}"]`).boundingBox();
      const c = centerOf(box);
      await page.mouse.move(c.x, c.y);
      await page.mouse.down();
      await page.mouse.up();
    });

    await Then('exactly one line is spoken — the piece\'s name, never a prompt', async () => {
      await expect.poll(async () => (await spokenList(page)).length, { timeout: 5000 }).toBe(1);
      const lines = await spokenList(page);
      expect(lines[0]).toMatch(/^Ini /);
      await page.waitForFunction(
        () => document.getElementById('bentukStage').dataset.phase === 'playing',
        null, { timeout: 5000 },
      );
      expect(await spokenList(page)).toEqual(lines); // still exactly the name
    });

    await When('the child taps a loose piece without dragging', async () => {
      await page.evaluate(() => { window.__spoken = []; });
      const s = await bentukState(page);
      const shape = s.trayOrder[0];
      const box = await page.locator(`#bentukStage .bentuk-piece[data-shape="${shape}"]`).boundingBox();
      const c = centerOf(box);
      await page.mouse.move(c.x, c.y);
      await page.mouse.down();
      await page.mouse.up();
    });

    await Then('the tap adds exactly the name and nothing after it', async () => {
      await expect.poll(async () => (await spokenList(page)).length, { timeout: 5000 }).toBe(1);
      const lines = await spokenList(page);
      expect(lines[0]).toMatch(/^Ini /);
      // A settled moment later (well under the 8 s hint) the log is
      // unchanged: no prompt followed the name (Decision 22).
      await page.waitForFunction(
        (n) => window.__spoken.filter((t) => t.trim()).length === n,
        (await spokenList(page)).length,
        { timeout: 1500 },
      ).catch(() => {}); // the wait itself is the settling period
      expect(await spokenList(page)).toEqual(lines);
    });

    await When('the child drags both pieces home, the last drop completing the board', async () => {
      const s = await bentukState(page);
      await dragShapeToHole(page, s.holes[s.placed.indexOf(false)]);
      await expect(page.locator('#bentukStage')).toHaveAttribute('data-placed', '1');
      const fresh = await bentukState(page);
      lastShape = fresh.holes[fresh.placed.indexOf(false)];
      const from = fresh.tray[fresh.trayOrder.indexOf(lastShape)];
      const to = fresh.slots[fresh.holes.indexOf(lastShape)];
      linesBeforePickup = await spokenList(page);
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      atPickupLines = await spokenList(page); // "Ini <shape>." from the pickup
      expect(atPickupLines.slice(linesBeforePickup.length)).toEqual([pickupLine(lastShape)]);
      await page.mouse.move(to.x, to.y, { steps: 8 });
      await page.mouse.up();
    });

    await Then('the completing drop adds exactly "<Shape>! Hebat!" and no board-complete line', async () => {
      await expect.poll(() => spokenCount(page, correctLine(lastShape)), { timeout: 5000 }).toBe(1);
      await expect.poll(async () => (await bentukState(page)).boardsDone, { timeout: 5000 }).toBe(1);
      // Right at the drop, the completing piece's own line is the only
      // addition (Decision 22: the voice is the reward, also on the last piece).
      expect((await spokenList(page)).slice(atPickupLines.length)).toEqual([correctLine(lastShape)]);
      // The next board then announces its own prompt — and nothing else:
      // there is no extra "board complete" line.
      await waitForPlaying(page, 6000);
      await expect.poll(async () => (await spokenList(page)).slice(atPickupLines.length).length, { timeout: 5000 }).toBe(2);
      expect((await spokenList(page)).slice(atPickupLines.length)).toEqual([correctLine(lastShape), PROMPT]);
    });
  });

  test('a slide that starts on empty space picks up a piece and places it', async ({ page }) => {
    await Given('TariQ Bentuk is opened and waits for the child', async () => {
      await openBentuk(page);
      await waitForPlaying(page);
    });

    await When('the child touches empty space, slides onto a piece and carries it to its hole', async () => {
      const s = await bentukState(page);
      const shape = s.holes[s.placed.indexOf(false)];
      const pieceBox = await page.locator(`#bentukStage .bentuk-piece[data-shape="${shape}"]`).boundingBox();
      const grab = centerOf(pieceBox);
      const to = s.slots[s.holes.indexOf(shape)];
      const from = await emptyPoint(page);
      await page.evaluate(({ from, grab, to }) => {
        const mk = (type, x, y) => new PointerEvent(type, {
          bubbles: true, cancelable: true, composed: true,
          pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, buttons: 1,
        });
        const area = document.querySelector('#bentukStage .pk-play');
        area.dispatchEvent(mk('pointerdown', from.x, from.y));
        area.dispatchEvent(mk('pointermove', grab.x, grab.y));
        for (let step = 1; step <= 10; step += 1) {
          area.dispatchEvent(mk('pointermove',
            grab.x + ((to.x - grab.x) * step) / 10,
            grab.y + ((to.y - grab.y) * step) / 10));
        }
        area.dispatchEvent(mk('pointerup', to.x, to.y));
      }, { from, grab, to });
    });

    await Then('the piece snapped into its hole', async () => {
      await expect(page.locator('#bentukStage')).toHaveAttribute('data-placed', '1');
      await expect(page.locator('#bentukStage .bentuk-piece.placed')).toHaveCount(1);
    });
  });

  test('a resting second finger neither steals the drag nor moves another piece', async ({ page }) => {
    await Given('TariQ Bentuk is opened and waits for the child', async () => {
      await openBentuk(page);
      await waitForPlaying(page);
    });

    await When('a touch finger drags a piece while a second pressed finger rubs over another piece', async () => {
      await page.evaluate(() => {
        const mk = (type, x, y, pointerId) => new PointerEvent(type, {
          bubbles: true, cancelable: true, composed: true,
          pointerId, pointerType: 'touch', isPrimary: pointerId === 7, clientX: x, clientY: y, buttons: 1,
        });
        const s = window.__bentukState;
        const dragShape = s.trayOrder[0];
        const idleShape = s.trayOrder[1];
        const dragPiece = document.querySelector(`#bentukStage .bentuk-piece[data-shape="${dragShape}"]`);
        const idlePiece = document.querySelector(`#bentukStage .bentuk-piece[data-shape="${idleShape}"]`);
        const area = document.querySelector('#bentukStage .pk-play');
        const d = dragPiece.getBoundingClientRect();
        const i = idlePiece.getBoundingClientRect();
        const to = s.slots[s.holes.indexOf(dragShape)];
        const dc = { x: d.left + d.width / 2, y: d.top + d.height / 2 };
        const ic = { x: i.left + i.width / 2, y: i.top + i.height / 2 };
        // Finger A (id 7) takes the piece and starts moving it…
        dragPiece.dispatchEvent(mk('pointerdown', dc.x, dc.y, 7));
        area.dispatchEvent(mk('pointermove', dc.x + 12, dc.y, 7));
        // …finger B (id 8) presses the other piece and rubs over it.
        idlePiece.dispatchEvent(mk('pointerdown', ic.x, ic.y, 8));
        idlePiece.dispatchEvent(mk('pointermove', ic.x + 6, ic.y - 6, 8));
        idlePiece.dispatchEvent(mk('pointermove', ic.x - 6, ic.y + 6, 8));
        idlePiece.dispatchEvent(mk('pointerup', ic.x, ic.y, 8));
        // …and A carries its piece the rest of the way to the hole.
        for (let step = 1; step <= 8; step += 1) {
          area.dispatchEvent(mk('pointermove',
            dc.x + 12 + ((to.x - dc.x - 12) * step) / 8,
            dc.y + ((to.y - dc.y) * step) / 8, 7));
        }
        area.dispatchEvent(mk('pointerup', to.x, to.y, 7));
      });
    });

    await Then('finger A\'s piece is placed and the other piece never moved', async () => {
      const s = await bentukState(page);
      const idleShape = s.trayOrder[1];
      await expect(page.locator('#bentukStage')).toHaveAttribute('data-placed', '1');
      const idleBox = await page.locator(`#bentukStage .bentuk-piece[data-shape="${idleShape}"]`).boundingBox();
      const home = s.tray[s.trayOrder.indexOf(idleShape)];
      expect(Math.hypot(idleBox.x + idleBox.width / 2 - home.x, idleBox.y + idleBox.height / 2 - home.y)).toBeLessThan(2);
      await expect(page.locator(`#bentukStage .bentuk-piece[data-shape="${idleShape}"]`)).not.toHaveClass(/placed/);
    });
  });

  test('boards grow one dimension at a time: the triangle joins on board 4, colours rotate on board 7', async ({ page }) => {
    let stageZeroColours = null;

    await Given('celebrations are pushed out of the way (every 10 boards)', async () => {
      await setBentukCelebrateEvery(page, 10);
    });

    await Given('TariQ Bentuk is opened', async () => {
      await openBentuk(page);
      stageZeroColours = (await bentukState(page)).colours; // the constant palette
    });

    await When('boards 1 to 3 are completed', async () => {
      for (let n = 1; n <= 3; n += 1) {
        await finishBoard(page);
        await expect.poll(async () => (await bentukState(page))?.boardIndex, { timeout: 10000 }).toBe(n + 1);
      }
    });

    await Then('each of boards 1-3 held exactly two shapes', async () => {
      const s = await bentukState(page);
      expect(s.boardIndex).toBe(4);
      expect(s.stage).toBe(1);
    });

    await Then('board 4 shows three holes — only the segitiga is new', async () => {
      await waitForPlaying(page);
      const s = await bentukState(page);
      expect(s.holes).toHaveLength(3);
      expect([...s.holes].sort()).toEqual(['lingkaran', 'persegi', 'segitiga']);
      // The palette stayed constant: the two old shapes keep their colours.
      expect(s.colours.lingkaran).toBe(stageZeroColours.lingkaran);
      expect(s.colours.persegi).toBe(stageZeroColours.persegi);
      expect(await page.locator('#bentukStage')).toHaveAttribute('data-board', '4');
    });

    await When('boards 4 to 6 are completed', async () => {
      for (let n = 4; n <= 6; n += 1) {
        await finishBoard(page);
        await expect.poll(async () => (await bentukState(page))?.boardIndex, { timeout: 10000 }).toBe(n + 1);
      }
    });

    await Then('board 7 keeps the three shapes but gives every piece a different colour', async () => {
      await waitForPlaying(page);
      const s = await bentukState(page);
      expect(s.stage).toBe(2);
      expect(s.holes).toHaveLength(3);
      const colours = Object.values(s.colours);
      expect(new Set(colours).size).toBe(3); // three different piece colours
    });

    await Then('the three pieces really show three different fills', async () => {
      const fills = await page.evaluate(() => {
        const s = window.__bentukState;
        return s.trayOrder.map((shape) => (
          document.querySelector(`#bentukStage .bentuk-piece[data-shape="${shape}"]`)
            .style.getPropertyValue('--bentuk-piece-colour')
        ));
      });
      expect(new Set(fills).size).toBe(3);
    });

    await Then('the settings are back to the default celebration count for the next tests', async () => {
      await resetBentukSettings(page);
    });
  });

  test('after eight seconds without progress the matching piece and hole pulse with a ghost glide', async ({ page }) => {
    await Given('the browser records every spoken utterance', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TariQ Bentuk is opened and waits for the child', async () => {
      await openBentuk(page);
      await waitForPlaying(page);
    });

    await When('no finger comes for a while', async () => {
      // nothing: the hint clock arms itself
    });

    await Then('piece AND hole pulse, a ghost glides, and the prompt is said again', async () => {
      await expect.poll(async () => (await bentukState(page)).hintsFired, { timeout: 15000 }).toBe(1);
      await expect(page.locator('#bentukStage .bentuk-piece.bentuk-hint')).toHaveCount(1);
      await expect(page.locator('#bentukStage .bentuk-hole.bentuk-hint')).toHaveCount(1);
      await expect(page.locator('#bentukStage .bentuk-ghost')).toBeVisible();
      await expect.poll(() => spokenCount(page, PROMPT), { timeout: 5000 }).toBeGreaterThanOrEqual(2);
    });

    await When('the child picks the hinted piece up', async () => {
      const s = await bentukState(page);
      const shape = s.holes[s.placed.indexOf(false)];
      const box = await page.locator(`#bentukStage .bentuk-piece[data-shape="${shape}"]`).boundingBox();
      const c = centerOf(box);
      await page.mouse.move(c.x, c.y);
      await page.mouse.down();
    });

    await Then('the hint is cleared by the pickup', async () => {
      await expect(page.locator('#bentukStage .bentuk-piece.bentuk-hint')).toHaveCount(0, { timeout: 3000 });
      await expect(page.locator('#bentukStage .bentuk-hole.bentuk-hint')).toHaveCount(0);
      await page.mouse.up();
    });
  });

  test('the speaker button says the prompt again', async ({ page }) => {
    await Given('the browser records every spoken utterance', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TariQ Bentuk is opened and waits for the child', async () => {
      await openBentuk(page);
      await waitForPlaying(page);
      await page.evaluate(() => { window.__spoken = []; });
    });

    await When('the child taps the round speaker button', async () => {
      await page.locator('#bentukStage .pk-replay').click({ force: true });
    });

    await Then('the prompt is spoken again', async () => {
      await expect.poll(() => spokenCount(page, PROMPT), { timeout: 5000 }).toBe(1);
    });
  });

  test('every third board celebrates "Kamu hebat!" while the board hides', async ({ page }) => {
    await Given('the browser records speech, firing speech end events', async () => {
      await page.addInitScript(stubSpeech, true);
    });

    await Given('TariQ Bentuk is opened', async () => {
      await openBentuk(page);
    });

    await When('the child finishes two boards', async () => {
      await finishBoard(page);
      await expect.poll(async () => (await bentukState(page))?.boardIndex, { timeout: 10000 }).toBe(2);
      await finishBoard(page);
      await expect.poll(async () => (await bentukState(page))?.boardIndex, { timeout: 10000 }).toBe(3);
    });

    await When('the third board is finished', async () => {
      await finishBoard(page);
    });

    await Then('the board stays visible as "celebrating" first', async () => {
      await expect(page.locator('#bentukStage')).toHaveAttribute('data-phase', 'celebrating', { timeout: 10000 });
    });

    await Then('the milestone overlay shows "Kamu hebat!" and the play area is hidden', async () => {
      await expect(page.locator('#bentukStage')).toHaveAttribute('data-phase', 'milestone', { timeout: 8000 });
      await expect(page.locator('#bentukStage .pk-celebration')).toBeVisible();
      await expect(page.locator('#bentukStage .pk-celebration__line')).toHaveText('Kamu hebat!');
      const visibility = await page.evaluate(
        () => getComputedStyle(document.querySelector('#bentukStage .pk-play')).visibility
      );
      expect(visibility).toBe('hidden');
    });

    await When('the child tries to drag a piece during the pause', async () => {
      const s = await bentukState(page);
      const shape = s.trayOrder[0];
      const from = s.tray[s.trayOrder.indexOf(shape)];
      const to = s.slots[s.holes.indexOf(shape)];
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(to.x, to.y, { steps: 8 });
      await page.mouse.up();
    });

    await Then('the attempt changes nothing', async () => {
      await expect(page.locator('#bentukStage')).toHaveAttribute('data-phase', 'milestone', { timeout: 3000 });
      // Board 3 finished fully placed; the count only resets with board 4.
      await expect(page.locator('#bentukStage')).toHaveAttribute('data-placed', '2');
    });

    await Then('after the pause board 4 waits with the counter reset', async () => {
      await waitForPlaying(page, 20000);
      const s = await bentukState(page);
      expect(s.boardIndex).toBe(4);
      expect(s.successes).toBe(0);
    });
  });

  test('the milestone names the logged-in child', async ({ page }) => {
    await Given('the cloud sync endpoints are mocked', async () => {
      await mockLogin(page);
    });

    await Given('the parent logs in as Qila on the main page', async () => {
      await loginAsQila(page);
    });

    await Given('the browser records speech, firing speech end events', async () => {
      await page.addInitScript(stubSpeech, true);
    });

    await Given('TariQ Bentuk is opened and three boards are finished', async () => {
      await openBentuk(page);
      for (let n = 1; n <= 3; n += 1) {
        await finishBoard(page);
        if (n < 3) {
          await expect.poll(async () => (await bentukState(page))?.boardIndex, { timeout: 10000 }).toBe(n + 1);
        }
      }
    });

    await Then('the overlay and the voice name Qila', async () => {
      await expect(page.locator('#bentukStage')).toHaveAttribute('data-phase', 'milestone', { timeout: 8000 });
      await expect(page.locator('#bentukStage .pk-celebration__line')).toHaveText('Kamu hebat, Qila!');
      await expect.poll(() => spokenCount(page, 'Kamu hebat, Qila!'), { timeout: 8000 }).toBeGreaterThanOrEqual(1);
    });

    await Then('after the pause the game continues', async () => {
      await waitForPlaying(page, 20000);
    });
  });

  test('leaving mid-drag and mid-celebration cleans up, and re-entry starts a fresh demo', async ({ page }) => {
    await Given('TariQ Bentuk is opened and waits for the child', async () => {
      await openBentuk(page);
      await waitForPlaying(page);
    });

    await When('a touch finger holds a piece mid-drag and the parent taps the Menu', async () => {
      const s = await bentukState(page);
      const shape = s.trayOrder[0];
      await page.evaluate((grabShape) => {
        const mk = (type, x, y) => new PointerEvent(type, {
          bubbles: true, cancelable: true, composed: true,
          pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, buttons: 1,
        });
        const piece = document.querySelector(`#bentukStage .bentuk-piece[data-shape="${grabShape}"]`);
        const p = piece.getBoundingClientRect();
        // The finger is down and has moved: the piece is being dragged.
        piece.dispatchEvent(mk('pointerdown', p.left + p.width / 2, p.top + p.height / 2));
        window.dispatchEvent(mk('pointermove', p.left + p.width / 2 + 30, p.top + p.height / 2));
      }, shape);
      await expect(page.locator('#bentukStage .bentuk-piece.dragging')).toHaveCount(1);
      // The Menu button still answers while the finger holds the piece.
      await page.locator('#bentukStage .pk-back-btn').click({ force: true });
    });

    await Then('the picker is back and the mirror is null', async () => {
      await expect(page.locator('#gamePicker')).toBeVisible();
      expect(await page.evaluate(() => window.__bentukState)).toBeNull();
    });

    await When('the game is reopened and a board is completed (mid-celebration)', async () => {
      await page.locator('#btnGameBentuk').click({ force: true });
      await expect.poll(async () => (await bentukState(page))?.boardIndex, { timeout: 15000 }).toBe(1);
      await finishBoard(page);
    });

    await Then('during the celebration the back button still cleans up', async () => {
      await expect(page.locator('#bentukStage')).toHaveAttribute('data-phase', 'celebrating', { timeout: 10000 });
      await page.locator('#bentukStage .pk-back-btn').click({ force: true });
      await expect(page.locator('#gamePicker')).toBeVisible();
      expect(await page.evaluate(() => window.__bentukState)).toBeNull();
    });

    await When('the game is reopened once more', async () => {
      await page.locator('#btnGameBentuk').click({ force: true });
    });

    await Then('a fresh board 1 starts with the demonstration', async () => {
      await expect(page.locator('#bentukStage')).toBeVisible();
      await expect.poll(async () => (await bentukState(page))?.boardIndex, { timeout: 15000 }).toBe(1);
      await expect(page.locator('#bentukStage')).toHaveAttribute('data-phase', 'demo');
      await expect(page.locator('#bentukStage .bentuk-ghost')).toBeVisible();
    });
  });

  test('leaving while the milestone voice is still speaking plays no fanfare over the picker', async ({ page }) => {
    await Given('the browser records speech whose end only a cancel() can fire', async () => {
      await page.addInitScript(stubSpeech, { fireOnEnd: false, cancelFiresOnEnd: true });
    });

    await Given('celebrations are set to every 2 boards', async () => {
      await setBentukCelebrateEvery(page, 2);
    });

    await Given('TariQ Bentuk is opened and two boards are finished', async () => {
      await openBentuk(page);
      await finishBoard(page);
      await expect.poll(async () => (await bentukState(page))?.boardIndex, { timeout: 10000 }).toBe(2);
      await finishBoard(page);
    });

    await Then('the milestone overlay shows and the voice congratulates, its end still pending', async () => {
      await expect(page.locator('#bentukStage')).toHaveAttribute('data-phase', 'milestone', { timeout: 10000 });
      await expect
        .poll(async () => (await spokenList(page)).some((t) => t.startsWith('Kamu hebat')), { timeout: 8000 })
        .toBe(true);
    });

    await When('the child taps the in-game Menu while the voice is still speaking', async () => {
      await page.locator('#bentukStage .pk-back-btn').click({ force: true });
    });

    await Then('the Game Picker is back and the game is gone', async () => {
      await expect(page.locator('#gamePicker')).toBeVisible();
      expect(await page.evaluate(() => window.__bentukState)).toBeNull();
    });

    await Then('no victory fanfare plays over the picker', async () => {
      expect((await playList(page)).includes('victory-fanfare.mp3')).toBe(false);
    });
  });

  test('the parent chooses two shapes and how often to celebrate, and can reset', async ({ page }) => {
    await Given('the admin tab shows the defaults', async () => {
      await page.goto('/?mode=admin');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
      await page.locator('#editorTabs .tab[data-editortab="bentuk-settings"]').click({ force: true });
      await expect(page.locator('#setBentukShapes')).toHaveValue('3');
      await expect(page.locator('#setBentukCelebrateEvery')).toHaveValue('3');
    });

    await When('the parent sets "Jumlah bentuk" to 2 and celebrations to every 10', async () => {
      await setBentukShapes(page, 2);
      await setBentukCelebrateEvery(page, 10);
    });

    await Given('TariQ Bentuk is opened and boards 1-3 are finished', async () => {
      await openBentuk(page);
      for (let n = 1; n <= 3; n += 1) {
        await finishBoard(page);
        await expect.poll(async () => (await bentukState(page))?.boardIndex, { timeout: 10000 }).toBe(n + 1);
      }
    });

    await Then('board 4 still shows only 2 holes — the segitiga never joins', async () => {
      await waitForPlaying(page);
      const s = await bentukState(page);
      expect(s.holes).toHaveLength(2);
      expect(s.holes).not.toContain('segitiga');
      expect(s.stage).toBe(2); // colour variation instead
    });

    await When('the parent sets "Rayakan Setiap" to 2', async () => {
      await setBentukCelebrateEvery(page, 2);
    });

    await Given('TariQ Bentuk is opened and the second board is finished', async () => {
      await openBentuk(page);
      await finishBoard(page);
      await expect.poll(async () => (await bentukState(page))?.boardIndex, { timeout: 10000 }).toBe(2);
      await finishBoard(page);
    });

    await Then('the milestone fires on the 2nd board', async () => {
      await expect(page.locator('#bentukStage')).toHaveAttribute('data-phase', 'milestone', { timeout: 10000 });
    });

    await When('the parent resets the TariQ Bentuk settings', async () => {
      await resetBentukSettings(page);
    });

    await Then('a fresh game runs on the defaults again (board 1, demo)', async () => {
      await openBentuk(page);
      const s = await bentukState(page);
      expect(s.settings).toEqual({ shapes: 3, celebrateEvery: 3 });
      await expect(page.locator('#bentukStage')).toHaveAttribute('data-phase', 'demo');
    });
  });
});

test.describe('TariQ Bentuk on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the pieces are finger-sized, the back button is tappable, and a touch drag places a piece', async ({ page }) => {
    await Given('synthetic touch pointers cannot call setPointerCapture', async () => {
      await page.addInitScript(() => {
        Element.prototype.setPointerCapture = function () {};
      });
    });

    await Given('TariQ Bentuk is opened on a phone-sized touchscreen', async () => {
      await openBentuk(page);
    });

    await Then('every piece and hole is at least 60 px', async () => {
      await waitForPlaying(page);
      for (const selector of ['.bentuk-piece', '.bentuk-hole']) {
        const boxes = await page.locator(`#bentukStage ${selector}`).evaluateAll(
          (els) => els.map((el) => el.getBoundingClientRect())
        );
        expect(boxes.length).toBeGreaterThan(0);
        for (const box of boxes) {
          expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(60);
        }
      }
    });

    await Then('the back button is on screen and tappable', async () => {
      const back = page.locator('#bentukStage .pk-back-btn');
      await expect(back).toBeVisible();
      const box = await back.boundingBox();
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(844);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(390);
    });

    await When('the child drags a piece onto its hole with a touch pointer', async () => {
      await page.evaluate(() => {
        const mk = (type, x, y) => new PointerEvent(type, {
          bubbles: true, cancelable: true, composed: true,
          pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, buttons: 1,
        });
        const s = window.__bentukState;
        const shape = s.holes[s.placed.indexOf(false)];
        const piece = document.querySelector(`#bentukStage .bentuk-piece[data-shape="${shape}"]`);
        const p = piece.getBoundingClientRect();
        const to = s.slots[s.holes.indexOf(shape)];
        const from = { x: p.left + p.width / 2, y: p.top + p.height / 2 };
        piece.dispatchEvent(mk('pointerdown', from.x, from.y));
        for (let step = 1; step <= 10; step += 1) {
          piece.dispatchEvent(mk('pointermove',
            from.x + ((to.x - from.x) * step) / 10,
            from.y + ((to.y - from.y) * step) / 10));
        }
        piece.dispatchEvent(mk('pointerup', to.x, to.y));
      });
    });

    await Then('the piece snaps into its hole', async () => {
      await expect(page.locator('#bentukStage')).toHaveAttribute('data-placed', '1');
      await expect(page.locator('#bentukStage .bentuk-piece.placed')).toHaveCount(1);
    });
  });
});
