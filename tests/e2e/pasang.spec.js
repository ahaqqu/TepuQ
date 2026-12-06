import { test, expect } from '@playwright/test';

const Given = test.step;
const When = test.step;
const Then = test.step;

// The milestone celebration pause alone is 10s, so finishing two pictures plus
// the pause easily crosses the default 30s budget under load (same as
// cari.spec.js and kata.spec.js).
test.describe.configure({ timeout: 90000 });

// Record every spoken utterance and audio clip playback. Installed with
// page.addInitScript(stubSpeech, true|false) — the function runs in the page,
// so it takes its flag there. When fireOnEnd is true the fake speech fires
// onend immediately so a fanfare that waits for the TTS to end still plays.
// (Copied from cari.spec.js; specs must not import across spec files.)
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
  // TariQ Pasang sounds are bundled .mp3 clips played through <audio> elements,
  // so record every play() call (with its src) instead.
  HTMLMediaElement.prototype.play = function () {
    window.__plays.push(String(this.src));
    return Promise.resolve();
  };
}

// Open TariQ Pasang from the Game Picker. Does NOT wait for the picture, so
// the empty-state test can reuse it.
async function openPasang(page) {
  await page.goto('/');
  await page.evaluate(() => { sessionStorage.clear(); });
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
  await expect(page.locator('#gamePicker')).toBeVisible();
  await page.locator('#btnGamePasang').click({ force: true });
  await expect(page.locator('#pasangStage')).toBeVisible();
}

// Wait until the picture is on screen and pieces can be dragged.
async function waitForPlaying(page, timeout = 6000) {
  await expect(page.locator('#pasangStage')).toHaveAttribute('data-phase', 'playing', { timeout });
  await expect(page.locator('#pasangStage')).toHaveAttribute('data-placed', '0');
}

// Change the "pieces per picture" parent setting in the admin tab.
async function setPasangPieces(page, n) {
  await page.goto('/?mode=admin');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
  await page.locator('#editorTabs .tab[data-editortab="pasang-settings"]').click({ force: true });
  await page.locator('#setPasangPieces').selectOption(String(n));
  await page.locator('#btnSavePasangSettings').click({ force: true });
  await expect(page.locator('text=Pengaturan TariQ Pasang disimpan')).toBeVisible();
}

// Change the "celebrate every X finished pictures" parent setting.
async function setCelebrateEvery(page, n) {
  await page.goto('/?mode=admin');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
  await page.locator('#editorTabs .tab[data-editortab="pasang-settings"]').click({ force: true });
  await page.locator('#setPasangCelebrateEvery').fill(String(n));
  await page.locator('#btnSavePasangSettings').click({ force: true });
  await expect(page.locator('text=Pengaturan TariQ Pasang disimpan')).toBeVisible();
}

async function resetPasangSettings(page) {
  await page.goto('/?mode=admin');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
  await page.locator('#editorTabs .tab[data-editortab="pasang-settings"]').click({ force: true });
  await page.locator('#btnResetPasangSettings').click({ force: true });
  await expect(page.locator('text=Pengaturan TariQ Pasang direset')).toBeVisible();
}

// Mock the three cloud sync endpoints (like cari.spec.js), but for the family
// user "Qila". Keeps a loggedIn flag in a closure.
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
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
  await page.locator('#mainSyncUser').fill('Qila');
  await page.locator('#mainSyncPass').fill('rahasia');
  await page.locator('#mainSyncForm button[type="submit"]').click({ force: true });
  await expect(page.locator('#mainSyncInfo')).toContainText('Qila');
}

// Give starter object obj_001 an uploaded photo and make it the only active
// object: the photo is stored as a Blob on `imageBlob` with `imageUrl` cleared,
// exactly what the admin editor saves when a parent uploads a picture (the
// Blob is fetched here from one of the bundled starter images, so the test
// needs no fixture file).
async function giveObj001AnUploadedPhoto(page) {
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
  await page.evaluate(async () => {
    const res = await fetch('assets/starter/bola.webp');
    if (!res.ok) throw new Error(`fetch failed: ${res.status}`);
    const blob = await res.blob();
    await new Promise((resolve, reject) => {
      const req = indexedDB.open('tepuq_db');
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction(['objects'], 'readwrite');
        const store = tx.objectStore('objects');
        store.getAll().onsuccess = (e) => {
          e.target.result.forEach((o) => {
            if (o.id === 'obj_001') store.put({ ...o, active: true, imageUrl: null, imageBlob: blob });
            else store.put({ ...o, active: false });
          });
        };
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });
  });
}

// ---- Drag helpers ------------------------------------------------------------

function centerOf(box) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

function pieceLocator(page, pieceIndex) {
  return page.locator(`#pasangStage .pasang-piece[data-piece-index="${pieceIndex}"]`);
}

// Drag piece `pieceIndex` with the real mouse and drop it on slot `slotIndex`'s
// centre. Boxes are measured after data-phase="playing", so the piece sits in
// its tray cell and the slot is at its final place. Grabbing the piece at its
// centre means the piece's centre lands exactly on the release point, which is
// what the game's snap/reject classification uses.
async function dragPieceToSlot(page, pieceIndex, slotIndex) {
  const pieceBox = await pieceLocator(page, pieceIndex).boundingBox();
  const slotBox = await page
    .locator(`#pasangStage .pasang-slot[data-slot-index="${slotIndex}"]`)
    .boundingBox();
  await page.mouse.move(pieceBox.x + pieceBox.width / 2, pieceBox.y + pieceBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(slotBox.x + slotBox.width / 2, slotBox.y + slotBox.height / 2, { steps: 10 });
  await page.mouse.up();
}

// Drag piece `pieceIndex` to an arbitrary viewport point and release.
async function dragPieceToPoint(page, pieceIndex, point) {
  const pieceBox = await pieceLocator(page, pieceIndex).boundingBox();
  await page.mouse.move(pieceBox.x + pieceBox.width / 2, pieceBox.y + pieceBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(point.x, point.y, { steps: 10 });
  await page.mouse.up();
}

// A point inside the play area but outside every slot rectangle (for a silent
// free drop): try the edges and corners and take the first clear one. Both
// possible layouts are covered — stacked (picture above the tray) leaves the
// left/right edges clear, side-by-side leaves the vertical gap and corners.
async function emptyDropPoint(page) {
  return page.evaluate(() => {
    const area = document.getElementById('pasangPlayArea').getBoundingClientRect();
    const slots = Array.from(document.querySelectorAll('#pasangStage .pasang-slot'))
      .map((el) => el.getBoundingClientRect());
    const clear = (x, y) => slots.every((r) => x < r.left - 8 || x > r.right + 8 || y < r.top - 8 || y > r.bottom + 8);
    const candidates = [
      { x: area.left + 12, y: area.top + area.height / 2 },
      { x: area.right - 12, y: area.top + area.height / 2 },
      { x: area.left + area.width / 2, y: area.top + 12 },
      { x: area.left + 12, y: area.bottom - 12 },
      { x: area.right - 12, y: area.bottom - 12 },
    ];
    const hit = candidates.find(({ x, y }) => clear(x, y));
    return hit || null;
  });
}

// Poll until the piece's viewport centre is within `maxPx` of `target` — used
// for the 250ms glide home after a rejected drop.
async function pieceCenterNear(page, pieceIndex, target, maxPx, timeout = 3000) {
  await expect.poll(async () => {
    const box = await pieceLocator(page, pieceIndex).boundingBox();
    if (!box) return Infinity;
    const c = centerOf(box);
    return Math.hypot(c.x - target.x, c.y - target.y);
  }, { timeout }).toBeLessThanOrEqual(maxPx);
}

// Drag every piece of the current picture into its own slot. Must be called
// while data-phase="playing".
async function finishCurrentPicture(page) {
  const pieceCount = await page.evaluate(() => window.__pasangState?.puzzle?.pieces);
  expect(pieceCount).toBeGreaterThan(0);
  for (let i = 0; i < pieceCount; i++) {
    await dragPieceToSlot(page, i, i);
    await expect(
      page.locator(`#pasangStage .pasang-slot[data-slot-index="${i}"]`)
    ).toHaveClass(/filled/);
  }
}

test.describe('TariQ Pasang', () => {
  test('the Game Picker lists six games with TariQ Pasang between TepuQ Cari and TariQ Kata', async ({ page }) => {
    await Given('the game is opened', async () => {
      await page.goto('/');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
    });

    await Then('TariQ Pasang sits between TepuQ Cari and TariQ Kata', async () => {
      const ids = await page
        .locator('#gamePicker .mode-btn')
        .evaluateAll((els) => els.map((e) => e.id));
      expect(ids).toHaveLength(6);
      // Relative order only, so reordering the other games stays valid.
      expect(ids.indexOf('btnGamePasang')).toBeGreaterThan(ids.indexOf('btnGameCari'));
      expect(ids.indexOf('btnGamePasang')).toBeLessThan(ids.indexOf('btnGameKata'));
    });
  });

  test('a picture is cut into four pieces with four empty slots and its name is spoken', async ({ page }) => {
    await Given('the browser records every spoken utterance', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TariQ Pasang is opened', async () => {
      await openPasang(page);
      await waitForPlaying(page);
    });

    await Then('the picture shows four pieces and four empty slots', async () => {
      await expect(page.locator('#pasangStage .pasang-piece')).toHaveCount(4);
      await expect(page.locator('#pasangStage .pasang-slot')).toHaveCount(4);
      await expect(page.locator('#pasangStage .pasang-slot.filled')).toHaveCount(0);
      await expect(page.locator('#pasangStage')).toHaveAttribute('data-pieces', '4');
      await expect(page.locator('#pasangStage')).toHaveAttribute('data-placed', '0');
    });

    await Then('every piece uses a default HTTP starter image', async () => {
      const srcs = await page
        .locator('#pasangStage .pasang-piece-photo')
        .evaluateAll((imgs) => imgs.map((img) => img.getAttribute('src')));
      expect(srcs).toHaveLength(4);
      srcs.forEach((src) => {
        expect(src).toMatch(/assets\/starter\/.+\.webp/);
        expect(src).not.toMatch(/^blob:/);
      });
    });

    await Then('the picture\'s name is spoken once', async () => {
      const name = await page.evaluate(() => window.__pasangState?.puzzle?.objectName);
      expect(name).toBeTruthy();
      // The speech unlock warm-up records one blank utterance; exactly one
      // real utterance — the picture's name — may be present.
      await expect.poll(
        () => page.evaluate(() => window.__spoken.filter((t) => t.trim())),
        { timeout: 5000 }
      ).toEqual([name]);
    });
  });

  test('a piece dragged onto its own slot snaps in and stays there', async ({ page }) => {
    await Given('TariQ Pasang is opened', async () => {
      await openPasang(page);
      await waitForPlaying(page);
    });

    await When('the child drags the first piece onto its own slot', async () => {
      await dragPieceToSlot(page, 0, 0);
    });

    await Then('the piece snaps in, the slot fills and the count goes to one', async () => {
      await expect(pieceLocator(page, 0)).toHaveClass(/placed/);
      await expect(page.locator('#pasangStage .pasang-slot[data-slot-index="0"]')).toHaveClass(/filled/);
      await expect(page.locator('#pasangStage')).toHaveAttribute('data-placed', '1');
    });

    await Then('the piece stays put while the next piece is placed too', async () => {
      await dragPieceToSlot(page, 1, 1);
      await expect(pieceLocator(page, 0)).toHaveClass(/placed/);
      await expect(page.locator('#pasangStage')).toHaveAttribute('data-placed', '2');
      const slotBox = await page.locator('#pasangStage .pasang-slot[data-slot-index="0"]').boundingBox();
      await pieceCenterNear(page, 0, centerOf(slotBox), 5);
    });
  });

  test('a piece dropped on a wrong slot bounces back to its tray with the encouraging sound', async ({ page }) => {
    let start = null;

    await Given('the browser records every spoken utterance and audio clip playback', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TariQ Pasang is opened', async () => {
      await openPasang(page);
      await waitForPlaying(page);
    });

    await When('the child drops the first piece onto a different, still-empty slot', async () => {
      start = centerOf(await pieceLocator(page, 0).boundingBox());
      await dragPieceToSlot(page, 0, 1); // nothing is placed yet, so slot 1 is empty
    });

    await Then('the encouraging try-again sound plays exactly once', async () => {
      await expect.poll(
        () => page.evaluate(() => window.__plays.filter((p) => p.includes('try-again.mp3')).length),
        { timeout: 5000 }
      ).toBe(1);
    });

    await Then('the piece bounces back to where it started in the tray', async () => {
      await pieceCenterNear(page, 0, start, 5);
    });

    await Then('the piece is not placed and the count is unchanged', async () => {
      await expect(pieceLocator(page, 0)).not.toHaveClass(/placed/);
      await expect(page.locator('#pasangStage')).toHaveAttribute('data-placed', '0');
      await expect(page.locator('#pasangStage .pasang-slot.filled')).toHaveCount(0);
    });
  });

  test('a piece dropped in empty space glides back silently', async ({ page }) => {
    let start = null;

    await Given('the browser records every spoken utterance and audio clip playback', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TariQ Pasang is opened', async () => {
      await openPasang(page);
      await waitForPlaying(page);
    });

    await When('the child drops the first piece in empty space next to the picture', async () => {
      start = centerOf(await pieceLocator(page, 0).boundingBox());
      const point = await emptyDropPoint(page);
      expect(point).not.toBeNull();
      await dragPieceToPoint(page, 0, point);
    });

    await Then('no sound is played', async () => {
      await pieceCenterNear(page, 0, start, 5); // the piece glides home first
      const plays = await page.evaluate(() => window.__plays);
      // Picking the game on the menu plays select-game.mp3; nothing else may
      // have sounded — in particular no try-again boing.
      expect(plays.every((p) => p.includes('select-game.mp3'))).toBe(true);
    });

    await Then('the piece is back in its tray and nothing is placed', async () => {
      await expect(pieceLocator(page, 0)).not.toHaveClass(/placed/);
      await expect(page.locator('#pasangStage')).toHaveAttribute('data-placed', '0');
    });
  });

  test('finishing a picture celebrates, then the next picture starts with one success', async ({ page }) => {
    let name = null;

    await Given('the browser records every spoken utterance and audio clip playback', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TariQ Pasang is opened', async () => {
      await openPasang(page);
      await waitForPlaying(page);
    });

    await Given('the picture\'s name is noted', async () => {
      name = await page.evaluate(() => window.__pasangState?.puzzle?.objectName);
      expect(name).toBeTruthy();
    });

    await When('the child drags every piece into its place', async () => {
      await finishCurrentPicture(page);
    });

    await Then('the finished picture celebrates with the whole photo and the chime', async () => {
      await expect(page.locator('#pasangStage')).toHaveAttribute('data-phase', 'celebrating');
      await expect(page.locator('#pasangStage .pasang-board')).toHaveClass(/pasang-complete/);
      await expect.poll(
        () => page.evaluate(() => window.__plays.some((p) => p.includes('success-chime.mp3'))),
        { timeout: 5000 }
      ).toBe(true);
    });

    await Then('the name is spoken once more', async () => {
      // Twice in total: once when the picture appeared, once on completing it.
      await expect.poll(
        () => page.evaluate((n) => window.__spoken.filter((t) => t === n).length, name),
        { timeout: 5000 }
      ).toBe(2);
    });

    await Then('a new picture starts with one success and no placed pieces', async () => {
      await waitForPlaying(page, 8000);
      await expect(page.locator('#pasangStage')).toHaveAttribute('data-successes', '1');
      await expect(page.locator('#pasangStage .pasang-piece.placed')).toHaveCount(0);
    });
  });

  test('the speaker button says the name again', async ({ page }) => {
    let name = null;

    await Given('the browser records every spoken utterance', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TariQ Pasang is opened', async () => {
      await openPasang(page);
      await waitForPlaying(page);
    });

    await Given('the picture name is noted and the recorded speech is emptied', async () => {
      name = await page.evaluate(() => window.__pasangState?.puzzle?.objectName);
      await page.evaluate(() => { window.__spoken = []; });
    });

    await When('the child taps the round speaker button', async () => {
      await page.locator('#pasangStage button.pasang-prompt').click({ force: true });
    });

    await Then('the picture\'s name is spoken again', async () => {
      await expect.poll(
        () => page.evaluate((n) => window.__spoken.some((t) => t === n), name),
        { timeout: 5000 }
      ).toBe(true);
    });
  });

  test('the parent chooses how many pieces each picture is cut into', async ({ page }) => {
    await Given('the parent sets 2 pieces per picture', async () => {
      await setPasangPieces(page, 2);
    });

    await Given('TariQ Pasang is opened', async () => {
      await openPasang(page);
      await waitForPlaying(page);
    });

    await Then('each picture is cut into exactly 2 pieces with 2 slots', async () => {
      await expect(page.locator('#pasangStage .pasang-piece')).toHaveCount(2);
      await expect(page.locator('#pasangStage .pasang-slot')).toHaveCount(2);
      await expect(page.locator('#pasangStage')).toHaveAttribute('data-pieces', '2');
    });

    await When('the parent chooses 6 pieces and TariQ Pasang is reopened', async () => {
      await setPasangPieces(page, 6);
      await openPasang(page);
      await waitForPlaying(page);
    });

    await Then('each picture is cut into 6 pieces with 6 slots', async () => {
      await expect(page.locator('#pasangStage .pasang-piece')).toHaveCount(6);
      await expect(page.locator('#pasangStage .pasang-slot')).toHaveCount(6);
      await expect(page.locator('#pasangStage')).toHaveAttribute('data-pieces', '6');
    });

    await When('the parent resets TariQ Pasang settings to the defaults', async () => {
      await resetPasangSettings(page);
      await openPasang(page);
      await waitForPlaying(page);
    });

    await Then('a new picture shows the default 4 pieces again', async () => {
      await expect(page.locator('#pasangStage .pasang-piece')).toHaveCount(4);
      await expect(page.locator('#pasangStage .pasang-slot')).toHaveCount(4);
      await expect(page.locator('#pasangStage')).toHaveAttribute('data-pieces', '4');
    });
  });

  test('a stuck child gets a pulsing hint on one loose piece and its place', async ({ page }) => {
    await Given('TariQ Pasang is opened and no piece has been moved', async () => {
      await openPasang(page);
      await waitForPlaying(page);
    });

    await When('the child waits without moving any piece', async () => {
      // The hint arms itself automatically after 8s without progress.
    });

    await Then('within about ten seconds a loose piece and its slot pulse together', async () => {
      // HINT_IDLE_MS is 8s; give the timer a wide margin under load.
      await expect(pieceLocator(page, 0)).toHaveClass(/pasang-hint/, { timeout: 11000 });
      await expect(page.locator('#pasangStage .pasang-slot[data-slot-index="0"]')).toHaveClass(/pasang-hint/, { timeout: 2000 });
    });

    await Then('the hint is gone again within about three seconds', async () => {
      // HINT_SHOW_MS is 2s; both classes are removed in the same tick.
      await expect(pieceLocator(page, 0)).not.toHaveClass(/pasang-hint/, { timeout: 3500 });
      await expect(page.locator('#pasangStage .pasang-slot[data-slot-index="0"]')).not.toHaveClass(/pasang-hint/, { timeout: 1000 });
    });
  });

  test('every 2nd finished picture shows the big celebration and then play continues', async ({ page }) => {
    await Given('celebrateEvery is set to 2', async () => {
      // Must happen BEFORE the stub is installed or the game is opened.
      await setCelebrateEvery(page, 2);
    });

    await Given('the browser records speech and audio, firing speech end events', async () => {
      await page.addInitScript(stubSpeech, true);
    });

    await Given('TariQ Pasang is opened', async () => {
      await openPasang(page);
      await waitForPlaying(page);
    });

    await When('the child finishes two pictures', async () => {
      await finishCurrentPicture(page);
      await expect(page.locator('#pasangStage')).toHaveAttribute('data-successes', '1');
      await waitForPlaying(page, 8000);
      await finishCurrentPicture(page);
    });

    await Then('the celebration shows "Kamu hebat!" and the play area is hidden', async () => {
      await expect(page.locator('#pasangStage')).toHaveAttribute('data-phase', 'milestone');
      await expect(page.locator('#pasangStage')).toHaveAttribute('data-successes', '2');
      await expect(page.locator('#pasangStage .pasang-celebration')).toBeVisible();
      await expect(page.locator('#pasangStage .pasang-celebration__emoji')).toHaveText('🎉');
      await expect(page.locator('#pasangStage .pasang-celebration__line')).toHaveText('Kamu hebat!');
      const visibility = await page.evaluate(
        () => getComputedStyle(document.querySelector('#pasangPlayArea')).visibility
      );
      expect(visibility).toBe('hidden');
    });

    await Then('the voice congratulates the child and the fanfare follows', async () => {
      await expect.poll(
        () => page.evaluate(() => window.__spoken.includes('Kamu hebat!')),
        { timeout: 8000 }
      ).toBe(true);
      await expect.poll(
        () => page.evaluate(() => window.__plays.some((p) => p.includes('victory-fanfare.mp3'))),
        { timeout: 8000 }
      ).toBe(true);
    });

    await When('the child tries to drag a piece during the pause', async () => {
      // The play area is visibility:hidden, so the pointer never reaches a
      // piece; the attempt must be a no-op.
      await dragPieceToSlot(page, 0, 0);
    });

    await Then('the attempt changes nothing while celebrating', async () => {
      await expect(page.locator('#pasangStage')).toHaveAttribute('data-phase', 'milestone');
      await expect(page.locator('#pasangStage')).toHaveAttribute('data-successes', '2');
    });

    await Then('after the pause a new picture starts from zero successes', async () => {
      await expect(page.locator('#pasangStage')).toHaveAttribute('data-phase', 'playing', { timeout: 13000 });
      await expect(page.locator('#pasangStage')).toHaveAttribute('data-successes', '0');
      await expect(page.locator('#pasangStage .pasang-celebration')).toBeHidden();
    });
  });

  test('the celebration names the child when the family is logged in', async ({ page }) => {
    await Given('the cloud sync endpoints are mocked', async () => {
      await mockLogin(page);
    });

    await Given('celebrateEvery is set to 2', async () => {
      await setCelebrateEvery(page, 2);
    });

    await Given('the browser records speech and audio, firing speech end events', async () => {
      await page.addInitScript(stubSpeech, true);
    });

    await Given('the parent logs in as Qila on the main page', async () => {
      await loginAsQila(page);
    });

    await When('TariQ Pasang is opened and the child finishes two pictures', async () => {
      await openPasang(page);
      await waitForPlaying(page);
      await finishCurrentPicture(page);
      await waitForPlaying(page, 8000);
      await finishCurrentPicture(page);
    });

    await Then('the overlay names the logged-in child and the voice does too', async () => {
      await expect(page.locator('#pasangStage .pasang-celebration')).toBeVisible();
      await expect(page.locator('#pasangStage .pasang-celebration__line')).toHaveText('Kamu hebat, Qila!');
      await expect.poll(
        () => page.evaluate(() => window.__spoken.includes('Kamu hebat, Qila!')),
        { timeout: 8000 }
      ).toBe(true);
    });

    await Then('after the pause the game continues', async () => {
      await expect(page.locator('#pasangStage')).toHaveAttribute('data-phase', 'playing', { timeout: 13000 });
    });
  });

  test('the back button returns to the Game Picker and the game can be opened again', async ({ page }) => {
    await Given('TariQ Pasang is opened', async () => {
      await openPasang(page);
      await waitForPlaying(page);
    });

    await When('the child taps the back button', async () => {
      await page.locator('#pasangStage .pasang-back-btn').click({ force: true });
    });

    await Then('the Game Picker is visible, the stage hidden and the state mirror cleared', async () => {
      await expect(page.locator('#gamePicker')).toBeVisible();
      await expect(page.locator('#pasangStage')).toHaveClass(/hidden/);
      await expect.poll(() => page.evaluate(() => window.__pasangState === null)).toBe(true);
    });

    await When('the game is opened again', async () => {
      await page.locator('#btnGamePasang').click({ force: true });
      await expect(page.locator('#pasangStage')).toBeVisible();
    });

    await Then('a fresh picture starts', async () => {
      await waitForPlaying(page);
      await expect(page.locator('#pasangStage .pasang-piece')).toHaveCount(4);
    });
  });

  test('with no active photo the game shows the empty state and the back button still works', async ({ page }) => {
    await Given('no object is switched on', async () => {
      await page.goto('/');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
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
          tx.onerror = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      }));
    });

    await Given('TariQ Pasang is opened', async () => {
      await openPasang(page);
    });

    await Then('the empty state points to the admin and shows no picture', async () => {
      await expect(page.locator('#pasangStage')).toHaveAttribute('data-phase', 'empty');
      await expect(page.locator('#pasangStage .pasang-empty')).toBeVisible();
      await expect(page.locator('#pasangStage .pasang-empty a[href="?mode=admin"]')).toBeVisible();
      await expect(page.locator('#pasangStage .pasang-piece')).toHaveCount(0);
    });

    await When('the child taps the back button', async () => {
      await page.locator('#pasangStage .pasang-back-btn').click({ force: true });
    });

    await Then('the Game Picker is visible again', async () => {
      await expect(page.locator('#gamePicker')).toBeVisible();
    });
  });

  test('a picture whose photo fails to load is skipped', async ({ page }) => {
    await Given('only one starter object keeps a working photo', async () => {
      await page.goto('/');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
      // Rewrite every starter photo URL to a missing file except obj_001's.
      // The boot-time URL refresh only repairs URLs whose path still matches
      // the bundled starter file, so the broken ones stay broken on reload.
      await page.evaluate(() => new Promise((resolve, reject) => {
        const req = indexedDB.open('tepuq_db');
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction(['objects'], 'readwrite');
          const store = tx.objectStore('objects');
          store.getAll().onsuccess = (e) => {
            e.target.result.forEach((o) => {
              const imageUrl = o.id === 'obj_001' ? o.imageUrl : `assets/starter/missing-${o.id}.webp`;
              store.put({ ...o, imageUrl });
            });
          };
          tx.oncomplete = () => { db.close(); resolve(); };
          tx.onerror = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      }));
    });

    await When('TariQ Pasang is opened', async () => {
      await openPasang(page);
    });

    await Then('the broken pictures are skipped and the working picture is shown', async () => {
      await expect(page.locator('#pasangStage')).toHaveAttribute('data-object-id', 'obj_001', { timeout: 15000 });
      await expect(page.locator('#pasangStage')).toHaveAttribute('data-phase', 'playing');
      await expect(page.locator('#pasangStage .pasang-piece')).toHaveCount(4);
    });
  });

  test('when every photo fails to load, the empty state appears in the empty phase', async ({ page }) => {
    await Given('every starter photo is rewritten to a missing file', async () => {
      await page.goto('/');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
      // Same trick as the skipped-picture test above, but for every object:
      // the boot-time URL refresh only repairs URLs whose path still matches
      // a bundled starter file, so all photos stay broken when the game opens.
      await page.evaluate(() => new Promise((resolve, reject) => {
        const req = indexedDB.open('tepuq_db');
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction(['objects'], 'readwrite');
          const store = tx.objectStore('objects');
          store.getAll().onsuccess = (e) => {
            e.target.result.forEach((o) => {
              store.put({ ...o, imageUrl: `assets/starter/missing-${o.id}.webp` });
            });
          };
          tx.oncomplete = () => { db.close(); resolve(); };
          tx.onerror = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      }));
    });

    await When('TariQ Pasang is opened and every photo has failed', async () => {
      await openPasang(page);
    });

    await Then('the empty state is shown and the stage is in the empty phase', async () => {
      // Every photo must fail (and drop out of the pool) one by one first.
      await expect(page.locator('#pasangStage .pasang-empty')).toBeVisible({ timeout: 15000 });
      await expect(page.locator('#pasangStage')).toHaveAttribute('data-phase', 'empty');
      await expect.poll(
        () => page.evaluate(() => window.__pasangState?.phase),
        { timeout: 5000 }
      ).toBe('empty');
    });

    await When('the child taps the back button', async () => {
      await page.locator('#pasangStage .pasang-back-btn').click({ force: true });
    });

    await Then('the Game Picker is visible again', async () => {
      await expect(page.locator('#gamePicker')).toBeVisible();
    });
  });

  test('a picture from an uploaded photo shows the photo on every piece, in the guide and in the whole-photo pop', async ({ page }) => {
    await Given('starter object obj_001 has an uploaded photo and is the only active object', async () => {
      await giveObj001AnUploadedPhoto(page);
    });

    await Given('TariQ Pasang is opened', async () => {
      await openPasang(page);
      await waitForPlaying(page);
    });

    await Then('every piece image and every guide image shows the uploaded photo and really loads', async () => {
      await expect(page.locator('#pasangStage .pasang-piece')).toHaveCount(4);
      await expect(page.locator('#pasangStage .pasang-slot')).toHaveCount(4);
      // The photo lives on a temporary blob: object URL (the stored imageBlob);
      // every <img> must not just point at it but actually have decoded it.
      await expect.poll(() => page.evaluate(() => {
        const imgs = [
          ...document.querySelectorAll('#pasangStage .pasang-piece-photo'),
          ...document.querySelectorAll('#pasangStage .pasang-slot-img'),
        ];
        return {
          total: imgs.length,
          blobSrc: imgs.filter((img) => img.src.startsWith('blob:')).length,
          loaded: imgs.filter((img) => img.complete && img.naturalWidth > 0).length,
        };
      })).toEqual({ total: 8, blobSrc: 8, loaded: 8 });
    });

    await When('the child drags every piece into its place', async () => {
      await finishCurrentPicture(page);
    });

    await Then('the whole-photo pop shows the uploaded photo, really loaded too', async () => {
      await expect(page.locator('#pasangStage')).toHaveAttribute('data-phase', 'celebrating');
      await expect(page.locator('#pasangStage .pasang-board')).toHaveClass(/pasang-complete/);
      await expect.poll(() => page.evaluate(() => {
        const img = document.querySelector('#pasangStage .pasang-board-photo');
        return {
          blobSrc: Boolean(img && img.src.startsWith('blob:')),
          loaded: Boolean(img && img.complete && img.naturalWidth > 0),
        };
      })).toEqual({ blobSrc: true, loaded: true });
    });
  });

  test('object URLs do not leak: only the current picture keeps one alive and leaving revokes it', async ({ page }) => {
    await Given('the page counts every object URL creation and revocation', async () => {
      await page.addInitScript(() => {
        window.__urlCreated = 0;
        window.__urlRevoked = 0;
        const create = URL.createObjectURL.bind(URL);
        const revoke = URL.revokeObjectURL.bind(URL);
        URL.createObjectURL = (b) => { window.__urlCreated += 1; return create(b); };
        URL.revokeObjectURL = (u) => { window.__urlRevoked += 1; return revoke(u); };
      });
    });

    await Given('an object with an uploaded photo is the only active one', async () => {
      await giveObj001AnUploadedPhoto(page);
    });

    await Given('the browser records speech and audio, firing speech end events', async () => {
      await page.addInitScript(stubSpeech, true);
    });

    await Given('TariQ Pasang is opened', async () => {
      await openPasang(page);
      await waitForPlaying(page);
    });

    await When('the child finishes three pictures of the uploaded photo', async () => {
      await finishCurrentPicture(page);
      await waitForPlaying(page, 8000);
      await finishCurrentPicture(page);
      await waitForPlaying(page, 8000);
      await finishCurrentPicture(page);
      // The third finished picture is a milestone; the next picture (and its
      // object URL) only appears after the 10s pause, which we do not wait for.
      await expect(page.locator('#pasangStage')).toHaveAttribute('data-phase', 'milestone');
    });

    await Then('only the current picture\'s object URL is still alive', async () => {
      const counts = await page.evaluate(() => ({
        created: window.__urlCreated,
        revoked: window.__urlRevoked,
      }));
      expect(counts.created).toBeGreaterThan(0);
      expect(counts.revoked).toBe(counts.created - 1);
    });

    await When('the child taps the back button to leave the game', async () => {
      await page.locator('#pasangStage .pasang-back-btn').click({ force: true });
      await expect(page.locator('#gamePicker')).toBeVisible();
    });

    await Then('every created object URL has been revoked', async () => {
      const counts = await page.evaluate(() => ({
        created: window.__urlCreated,
        revoked: window.__urlRevoked,
      }));
      expect(counts.revoked).toBe(counts.created);
    });
  });
});

test.describe('TariQ Pasang on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('a touch drag snaps a piece and the back button returns to the picker', async ({ page }) => {
    await Given('synthetic touch pointers cannot call setPointerCapture', async () => {
      // A synthetic PointerEvent carries a pointerId that no real pointer
      // owns, so the drag engine's tileEl.setPointerCapture(...) would throw
      // NotFoundError before the drag starts. Stub it to a no-op for this
      // page only; the real game code is untouched.
      await page.addInitScript(() => {
        Element.prototype.setPointerCapture = function () {};
      });
    });

    await Given('TariQ Pasang is opened on a phone-sized touchscreen', async () => {
      await openPasang(page);
      await waitForPlaying(page);
    });

    await When('the child drags a piece onto its own slot with a touch pointer', async () => {
      await page.evaluate(([pi, si]) => {
        const piece = document.querySelector(`#pasangStage .pasang-piece[data-piece-index="${pi}"]`);
        const slot = document.querySelector(`#pasangStage .pasang-slot[data-slot-index="${si}"]`);
        const p = piece.getBoundingClientRect();
        const s = slot.getBoundingClientRect();
        const from = { x: p.left + p.width / 2, y: p.top + p.height / 2 };
        const to = { x: s.left + s.width / 2, y: s.top + s.height / 2 };
        const event = (type, x, y) => new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          composed: true,
          pointerId: 7,
          pointerType: 'touch',
          isPrimary: true,
          clientX: x,
          clientY: y,
          buttons: 1,
        });
        piece.dispatchEvent(event('pointerdown', from.x, from.y));
        for (let step = 1; step <= 10; step++) {
          piece.dispatchEvent(event('pointermove',
            from.x + ((to.x - from.x) * step) / 10,
            from.y + ((to.y - from.y) * step) / 10));
        }
        piece.dispatchEvent(event('pointerup', to.x, to.y));
      }, [0, 0]);
    });

    await Then('the piece snaps into its slot', async () => {
      await expect(page.locator('#pasangStage')).toHaveAttribute('data-placed', '1');
      await expect(pieceLocator(page, 0)).toHaveClass(/placed/);
      await expect(page.locator('#pasangStage .pasang-slot[data-slot-index="0"]')).toHaveClass(/filled/);
    });

    await When('the child taps the back button', async () => {
      await page.tap('#pasangStage .pasang-back-btn');
    });

    await Then('the Game Picker is visible again', async () => {
      await expect(page.locator('#gamePicker')).toBeVisible();
      await expect(page.locator('#pasangStage')).toHaveClass(/hidden/);
    });
  });
});
