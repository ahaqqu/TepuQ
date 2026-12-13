import { test, expect } from '@playwright/test';

const Given = test.step;
const When = test.step;
const Then = test.step;

// The milestone celebration pause alone is 10s, so a full round + celebration
// easily crosses the default 30s budget under load (same as kata.spec.js).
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
  // TepuQ Cari sounds are bundled .mp3 clips played through <audio> elements,
  // so record every play() call (with its src) instead.
  HTMLMediaElement.prototype.play = function () {
    window.__plays.push(String(this.src));
    return Promise.resolve();
  };
}

// Open TepuQ Cari from the Game Picker. Does NOT wait for cards, so the
// empty-state test can reuse it.
async function openCari(page) {
  await page.goto('/');
  await page.evaluate(() => { sessionStorage.clear(); });
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
  await expect(page.locator('#gamePicker')).toBeVisible();
  await page.locator('#btnGameCari').click({ force: true });
  await expect(page.locator('#cariStage')).toBeVisible();
}

async function firstCardVisible(page) {
  await expect(page.locator('#cariStage .cari-card').first()).toBeVisible();
}

// Change the "how many photos per round" parent setting in the admin tab.
async function setCariChoices(page, n) {
  await page.goto('/?mode=admin');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
  await page.locator('#editorTabs .tab[data-editortab="cari-settings"]').click({ force: true });
  await page.locator('#setCariChoices').selectOption(String(n));
  await page.locator('#btnSaveCariSettings').click({ force: true });
  await expect(page.locator('text=Pengaturan TepuQ Cari disimpan')).toBeVisible();
}

// Change the "celebrate every X-th correct tap" parent setting.
async function setCelebrateEvery(page, n) {
  await page.goto('/?mode=admin');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
  await page.locator('#editorTabs .tab[data-editortab="cari-settings"]').click({ force: true });
  await page.locator('#setCariCelebrateEvery').fill(String(n));
  await page.locator('#btnSaveCariSettings').click({ force: true });
  await expect(page.locator('text=Pengaturan TepuQ Cari disimpan')).toBeVisible();
}

async function targetId(page) {
  return page.evaluate(() => window.__cariState?.target?.id);
}

async function tapTarget(page) {
  const id = await targetId(page);
  await page.locator(`#cariStage .cari-card[data-object-id="${id}"]`).click({ force: true });
}

function centerOf(box) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

// A point on the stage where no control sits, so a release-based selection
// slide can start there (same idea as pasang.spec.js slideStartPoint). Tiles
// can be big enough to swallow fixed offsets around the photo, so scan a grid
// over the whole stage and take the free point at least a finger's width away
// from the photo — nearest first, so the slide stays short and straight.
async function emptySlideStart(page, target) {
  return page.evaluate(({ tx, ty }) => {
    const stage = document.getElementById('cariStage').getBoundingClientRect();
    const free = (x, y) => {
      const el = document.elementFromPoint(x, y);
      return !el?.closest('.cari-card, button, a');
    };
    let best = null;
    let bestDist = Infinity;
    for (let x = stage.left + 16; x <= stage.right - 16; x += 32) {
      for (let y = stage.top + 16; y <= stage.bottom - 16; y += 32) {
        const d = Math.hypot(x - tx, y - ty);
        if (d < 48 || d >= bestDist || !free(x, y)) continue;
        bestDist = d;
        best = { x, y };
      }
    }
    if (!best) throw new Error('no empty slide start point on the stage');
    return best;
  }, { tx: target.x, ty: target.y });
}

// Wait until the game has advanced to round n and is accepting taps again.
async function waitForRound(page, n, timeout = 6000) {
  await expect.poll(() => page.evaluate(() => window.__cariState?.round), { timeout }).toBe(n);
  await expect(page.locator('#cariStage')).toHaveAttribute('data-phase', 'playing');
}

// Mock the three cloud sync endpoints (like target.spec.js), but for the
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
  await page.goto('/keluarga');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
  await page.locator('#mainSyncUser').fill('Qila');
  await page.locator('#mainSyncPass').fill('rahasia');
  await page.locator('#mainSyncForm button[type="submit"]').click({ force: true });
  await expect(page.locator('#mainSyncInfo')).toContainText('Qila');
}

test.describe('TepuQ Cari', () => {
  test('the Game Picker lists TepuQ Cari after the TepuQ Gambar modes and before TariQ Kata', async ({ page }) => {
    await Given('the game is opened', async () => {
      await page.goto('/');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
    });

    await Then('TepuQ Cari sits after the TepuQ Gambar modes and before TariQ Kata', async () => {
      const ids = await page
        .locator('#gamePicker .mode-btn')
        .evaluateAll((els) => els.map((e) => e.id));
      // Relative order only, so adding more games to the picker stays valid.
      expect(ids.indexOf('btnGameCari')).toBeGreaterThan(ids.indexOf('btnGameTarget'));
      expect(ids.indexOf('btnGameCari')).toBeLessThan(ids.indexOf('btnGameKata'));
    });
  });

  test('TepuQ Cari starts with three starter photos and says the name of the photo to find', async ({ page }) => {
    await Given('the browser records every spoken utterance', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TepuQ Cari is opened', async () => {
      await openCari(page);
      await firstCardVisible(page);
    });

    await Then('three photos are shown in the playing phase with no successes yet', async () => {
      await expect(page.locator('#cariStage .cari-card')).toHaveCount(3);
      await expect(page.locator('#cariStage')).toHaveAttribute('data-phase', 'playing');
      await expect(page.locator('#cariStage')).toHaveAttribute('data-successes', '0');
    });

    await Then('every photo uses a default HTTP starter image', async () => {
      const srcs = await page
        .locator('#cariStage .cari-photo')
        .evaluateAll((imgs) => imgs.map((img) => img.getAttribute('src')));
      expect(srcs).toHaveLength(3);
      srcs.forEach((src) => {
        expect(src).toMatch(/assets\/starter\/.+\.webp/);
        expect(src).not.toMatch(/^blob:/);
      });
    });

    await Then('the TTS says the name of the photo to find', async () => {
      const name = await page.evaluate(() => window.__cariState.target.name);
      await expect.poll(
        () => page.evaluate((n) => window.__spoken.some((t) => t === n), name),
        { timeout: 5000 }
      ).toBe(true);
    });
  });

  test('a wrong tap dims the photo, plays the encouraging sound and keeps the round', async ({ page }) => {
    let originalTargetId = null;
    let tappedId = null;

    await Given('the browser records every spoken utterance and audio clip playback', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TepuQ Cari is opened', async () => {
      await openCari(page);
      await firstCardVisible(page);
    });

    await When('the child taps a photo that is not the target', async () => {
      originalTargetId = await targetId(page);
      const wrongCard = page
        .locator(`#cariStage .cari-card:not([data-object-id="${originalTargetId}"])`)
        .first();
      tappedId = await wrongCard.getAttribute('data-object-id');
      await wrongCard.click({ force: true });
    });

    await Then('the tapped card dims with the wrong style', async () => {
      await expect(
        page.locator(`#cariStage .cari-card[data-object-id="${tappedId}"]`)
      ).toHaveClass(/cari-card--wrong/);
    });

    await Then('the encouraging try-again sound plays exactly once', async () => {
      // Picking the game on the menu also plays the select sound, so count
      // only try-again plays: exactly one.
      await expect.poll(
        () => page.evaluate(() => window.__plays.filter((p) => p.includes('try-again.mp3')).length),
        { timeout: 5000 }
      ).toBe(1);
    });

    await Then('the round keeps going with the same target and all three photos', async () => {
      await expect(page.locator('#cariStage')).toHaveAttribute('data-phase', 'playing');
      await expect(page.locator('#cariStage .cari-card')).toHaveCount(3);
      expect(await targetId(page)).toBe(originalTargetId);
    });
  });

  test('a correct tap celebrates and the next round starts', async ({ page }) => {
    await Given('the browser records every spoken utterance and audio clip playback', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TepuQ Cari is opened', async () => {
      await openCari(page);
      await firstCardVisible(page);
    });

    await When('the child taps the photo that was asked for', async () => {
      await tapTarget(page);
    });

    await Then('the tap counts as a success and the photo glows', async () => {
      await expect(page.locator('#cariStage')).toHaveAttribute('data-phase', 'celebrating');
      await expect(page.locator('#cariStage')).toHaveAttribute('data-successes', '1');
      await expect(page.locator('#cariStage .cari-card.cari-card--correct')).toHaveCount(1);
      await expect.poll(
        () => page.evaluate(() => window.__plays.some((p) => p.includes('success-chime.mp3'))),
        { timeout: 5000 }
      ).toBe(true);
    });

    await Then('a fresh round starts on its own', async () => {
      await waitForRound(page, 2);
      await expect(page.locator('#cariStage .cari-card')).toHaveCount(3);
      await expect(page.locator('#cariStage .cari-card.cari-card--correct')).toHaveCount(0);
    });
  });

  test('a press on empty space that slides onto the photo selects it when the finger lifts', async ({ page }) => {
    await Given('TepuQ Cari is opened', async () => {
      await openCari(page);
      await firstCardVisible(page);
    });

    await When('the child presses on empty space, slides onto the asked photo and lifts there', async () => {
      const id = await targetId(page);
      const center = centerOf(await page
        .locator(`#cariStage .cari-card[data-object-id="${id}"]`)
        .boundingBox());
      const start = await emptySlideStart(page, center);
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(center.x, center.y, { steps: 8 });
      await page.mouse.up();
    });

    await Then('the release on the photo counts as a success', async () => {
      await expect(page.locator('#cariStage')).toHaveAttribute('data-successes', '1');
      await waitForRound(page, 2);
    });
  });

  test('every 2nd correct tap shows the big celebration and then play continues', async ({ page }) => {
    await Given('celebrateEvery is set to 2', async () => {
      // Must happen BEFORE the stub is installed or the game is opened.
      await setCelebrateEvery(page, 2);
    });

    await Given('the browser records speech and audio, firing speech end events', async () => {
      await page.addInitScript(stubSpeech, true);
    });

    await Given('TepuQ Cari is opened', async () => {
      await openCari(page);
      await firstCardVisible(page);
    });

    await When('the child finds the photo twice', async () => {
      await tapTarget(page);
      await expect(page.locator('#cariStage')).toHaveAttribute('data-successes', '1');
      await waitForRound(page, 2);
      await tapTarget(page);
    });

    await Then('the celebration shows "Kamu hebat!" and the board is hidden', async () => {
      await expect(page.locator('.cari-celebration')).toBeVisible();
      await expect(page.locator('#cariStage')).toHaveAttribute('data-phase', 'milestone');
      await expect(page.locator('#cariStage')).toHaveAttribute('data-successes', '2');
      await expect(page.locator('.cari-celebration__line')).toHaveText('Kamu hebat!');
      const visibility = await page.evaluate(
        () => getComputedStyle(document.querySelector('#cariStage .cari-board-area')).visibility
      );
      expect(visibility).toBe('hidden');
    });

    await Then('the voice congratulates the child and the fanfare follows the speech', async () => {
      await expect.poll(
        () => page.evaluate(() => window.__spoken.includes('Kamu hebat!')),
        { timeout: 8000 }
      ).toBe(true);
      await expect.poll(
        () => page.evaluate(() => window.__plays.some((p) => p.includes('victory-fanfare.mp3'))),
        { timeout: 8000 }
      ).toBe(true);
    });

    await When('the child taps the middle of the screen during the pause', async () => {
      await page.mouse.click(640, 360);
    });

    await Then('the tap changes nothing while celebrating', async () => {
      await expect(page.locator('#cariStage')).toHaveAttribute('data-successes', '2');
      expect(await page.evaluate(() => window.__cariState.round)).toBe(2);
    });

    await Then('after the pause the game continues from zero successes', async () => {
      await waitForRound(page, 3, 18000);
      await expect(page.locator('#cariStage')).toHaveAttribute('data-successes', '0');
      await expect(page.locator('.cari-celebration')).toBeHidden();
      const visibility = await page.evaluate(
        () => getComputedStyle(document.querySelector('#cariStage .cari-board-area')).visibility
      );
      expect(visibility).toBe('visible');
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

    await When('TepuQ Cari is opened and the child finds the photo twice', async () => {
      await openCari(page);
      await firstCardVisible(page);
      await tapTarget(page);
      await expect(page.locator('#cariStage')).toHaveAttribute('data-successes', '1');
      await waitForRound(page, 2);
      await tapTarget(page);
    });

    await Then('the overlay names the logged-in child', async () => {
      await expect(page.locator('.cari-celebration')).toBeVisible();
      await expect(page.locator('.cari-celebration__line')).toHaveText('Kamu hebat, Qila!');
      await expect.poll(
        () => page.evaluate(() => window.__spoken.includes('Kamu hebat, Qila!')),
        { timeout: 8000 }
      ).toBe(true);
    });

    await Then('after the pause the game continues', async () => {
      await waitForRound(page, 3, 18000);
    });
  });

  test('the speaker button says the name again', async ({ page }) => {
    let name = null;

    await Given('the browser records every spoken utterance', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TepuQ Cari is opened', async () => {
      await openCari(page);
      await firstCardVisible(page);
    });

    await Given('the target name is noted and the recorded speech is emptied', async () => {
      name = await page.evaluate(() => window.__cariState.target.name);
      await page.evaluate(() => { window.__spoken = []; });
    });

    await When('the child taps the round speaker button', async () => {
      await page.locator('#cariStage .cari-prompt').click({ force: true });
    });

    await Then('the target name is spoken again', async () => {
      await expect.poll(
        () => page.evaluate((n) => window.__spoken.some((t) => t === n), name),
        { timeout: 5000 }
      ).toBe(true);
    });
  });

  test('the back button returns to the Game Picker', async ({ page }) => {
    await Given('TepuQ Cari is opened', async () => {
      await openCari(page);
      await firstCardVisible(page);
    });

    await When('the child taps the back button', async () => {
      await page.locator('#cariStage .cari-back-btn').click({ force: true });
    });

    await Then('the Game Picker is visible and the TepuQ Cari stage is hidden', async () => {
      await expect(page.locator('#gamePicker')).toBeVisible();
      await expect(page.locator('#cariStage')).toHaveClass(/hidden/);
    });
  });

  test('the parent chooses how many photos each round shows', async ({ page }) => {
    await Given('the parent sets 2 photos per round', async () => {
      await setCariChoices(page, 2);
    });

    await Given('TepuQ Cari is opened', async () => {
      await openCari(page);
      await firstCardVisible(page);
    });

    await Then('each round shows exactly 2 photos', async () => {
      await expect(page.locator('#cariStage .cari-card')).toHaveCount(2);
    });

    await When('the parent chooses 4 photos and TepuQ Cari is reopened', async () => {
      await setCariChoices(page, 4);
      await openCari(page);
      await firstCardVisible(page);
    });

    await Then('each round shows 4 photos', async () => {
      await expect(page.locator('#cariStage .cari-card')).toHaveCount(4);
    });

    await When('the parent resets TepuQ Cari settings to the defaults', async () => {
      await page.goto('/?mode=admin');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
      await page.locator('#editorTabs .tab[data-editortab="cari-settings"]').click({ force: true });
      await page.locator('#btnResetCariSettings').click({ force: true });
      await expect(page.locator('text=Pengaturan TepuQ Cari direset')).toBeVisible();
    });

    await Then('a new game shows the default 3 photos', async () => {
      await openCari(page);
      await firstCardVisible(page);
      await expect(page.locator('#cariStage .cari-card')).toHaveCount(3);
    });
  });

  test('with fewer than two active photos the game shows the empty state and the back button still works', async ({ page }) => {
    await Given('only one object is switched on', async () => {
      await page.goto('/');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
      await page.evaluate(() => new Promise((resolve, reject) => {
        const req = indexedDB.open('tepuq_db');
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction(['objects'], 'readwrite');
          const store = tx.objectStore('objects');
          store.getAll().onsuccess = (e) => {
            e.target.result.forEach((o, i) => store.put({ ...o, active: i === 0 }));
          };
          tx.oncomplete = () => { db.close(); resolve(); };
        };
        req.onerror = () => reject(req.error);
      }));
    });

    await Given('TepuQ Cari is opened', async () => {
      await openCari(page);
    });

    await Then('the empty state points to the admin and shows no photos', async () => {
      await expect(page.locator('#cariStage')).toHaveAttribute('data-phase', 'empty');
      await expect(page.locator('#cariStage .cari-empty')).toBeVisible();
      await expect(page.locator('#cariStage .cari-empty a[href="?mode=admin"]')).toBeVisible();
      await expect(page.locator('#cariStage .cari-card')).toHaveCount(0);
    });

    await When('the child taps the back button', async () => {
      await page.locator('#cariStage .cari-back-btn').click({ force: true });
    });

    await Then('the Game Picker is visible again', async () => {
      await expect(page.locator('#gamePicker')).toBeVisible();
    });
  });
});

test.describe('TepuQ Cari on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('a touch on the right photo advances to the next round', async ({ page }) => {
    await Given('the browser records every spoken utterance and audio clip playback', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TepuQ Cari is opened on a phone-sized touchscreen', async () => {
      await openCari(page);
      await firstCardVisible(page);
    });

    await When('the child taps the photo that was asked for', async () => {
      const id = await targetId(page);
      await page.locator(`#cariStage .cari-card[data-object-id="${id}"]`).tap();
    });

    await Then('the tap counts and the next round starts', async () => {
      await expect(page.locator('#cariStage')).toHaveAttribute('data-successes', '1');
      await waitForRound(page, 2);
    });
  });

  test('while another finger is already touching, a finger lifting on the photo selects nothing', async ({ page }) => {
    await Given('TepuQ Cari is opened on a phone-sized touchscreen', async () => {
      await openCari(page);
      await firstCardVisible(page);
    });

    await When('one finger rests on empty space and a second finger touches the asked photo and lifts there', async () => {
      const id = await targetId(page);
      const cardCenter = centerOf(await page
        .locator(`#cariStage .cari-card[data-object-id="${id}"]`)
        .boundingBox());
      const rest = await emptySlideStart(page, cardCenter);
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
        const stage = document.getElementById('cariStage');
        stage.dispatchEvent(event('pointerdown', from.x, from.y, 11)); // a finger rests on empty space
        stage.dispatchEvent(event('pointerdown', to.x, to.y, 12));     // a second finger lands on the photo
        stage.dispatchEvent(event('pointerup', to.x, to.y, 12));       // ...and lifts on the photo
      }, { from: rest, to: cardCenter });
    });

    await Then('nothing is selected and the round keeps going', async () => {
      await expect(page.locator('#cariStage')).toHaveAttribute('data-successes', '0');
      await expect(page.locator('#cariStage')).toHaveAttribute('data-phase', 'playing');
    });

    await When('the resting finger lifts too and a fresh single finger taps the photo', async () => {
      await page.evaluate(() => {
        const stage = document.getElementById('cariStage');
        stage.dispatchEvent(new PointerEvent('pointerup', {
          bubbles: true, cancelable: true, composed: true,
          pointerId: 11, pointerType: 'touch', isPrimary: true, buttons: 1,
          clientX: 10, clientY: 10,
        }));
      });
      const id = await targetId(page);
      await page.locator(`#cariStage .cari-card[data-object-id="${id}"]`).tap();
    });

    await Then('the fresh single-finger tap counts', async () => {
      await expect(page.locator('#cariStage')).toHaveAttribute('data-successes', '1');
      await waitForRound(page, 2);
    });
  });
});
