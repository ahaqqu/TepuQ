import { test, expect } from '@playwright/test';

const Given = test.step;
const When = test.step;
const Then = test.step;

// The milestone celebration pause alone is 10s and a balloon's default rise is
// 12s, so these tests easily cross the default 30s budget (same as cari.spec.js).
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
  // TepuQ Balon sounds are bundled .mp3 clips played through <audio> elements,
  // so record every play() call (with its src) instead.
  HTMLMediaElement.prototype.play = function () {
    window.__plays.push(String(this.src));
    return Promise.resolve();
  };
}

// Open TepuQ Balon from the Game Picker. Does NOT wait for balloons, so the
// empty-state test can reuse it.
async function openBalon(page) {
  await page.goto('/');
  await page.evaluate(() => { sessionStorage.clear(); });
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
  await expect(page.locator('#gamePicker')).toBeVisible();
  await page.locator('#btnGameBalon').click({ force: true });
  await expect(page.locator('#balonStage')).toBeVisible();
}

// The balloon ids currently on screen, straight from the game state mirror.
async function balloonIds(page) {
  return page.evaluate(() => (window.__balonState?.balloons || []).map((b) => b.id));
}

// The name of the photo a balloon carries.
async function balloonName(page, id) {
  return page.evaluate((balloonId) => {
    const state = window.__balonState;
    const balloon = state.balloons.find((b) => b.id === balloonId);
    return state.pool.find((o) => o.id === balloon.objectId)?.name;
  }, id);
}

// Click a balloon the way a tap would fire its handler. The balloon drifts,
// so a coordinate click would chase it; the button's own click event is the
// same handler the finger triggers.
async function tapBalloon(page, id) {
  await page.evaluate((balloonId) => {
    document.querySelector(`#balonStage .balon[data-balloon-id="${balloonId}"]`)?.click();
  }, id);
}

// Wait until the game is back to playing (the small celebration is over).
async function waitForPlaying(page, timeout = 6000) {
  await expect.poll(() => page.evaluate(() => window.__balonState?.phase), { timeout }).toBe('playing');
  await expect(page.locator('#balonStage')).toHaveAttribute('data-phase', 'playing');
}

// Wait until one balloon has drifted into the screen, so a real touch can
// reach it. Returns the point to tap.
async function balloonInViewPoint(page) {
  await expect.poll(async () => {
    const box = await page.locator('#balonStage .balon').first().boundingBox();
    if (!box) return false;
    return box.y > 0 && box.y + box.height < page.viewportSize().height;
  }, { timeout: 20000 }).toBe(true);
  const box = await page.locator('#balonStage .balon').first().boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

// Change the "how many balloons float at once" parent setting.
async function setBalonCount(page, n) {
  await page.goto('/?mode=admin');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
  await page.locator('#editorTabs .tab[data-editortab="balon-settings"]').click({ force: true });
  await page.locator('#setBalonCount').selectOption(String(n));
  await page.locator('#btnSaveBalonSettings').click({ force: true });
  await expect(page.locator('text=Pengaturan TepuQ Balon disimpan')).toBeVisible();
}

// Change the "how fast balloons rise" parent setting.
async function setBalonSpeed(page, speed) {
  await page.goto('/?mode=admin');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
  await page.locator('#editorTabs .tab[data-editortab="balon-settings"]').click({ force: true });
  await page.locator('#setBalonSpeed').selectOption(speed);
  await page.locator('#btnSaveBalonSettings').click({ force: true });
  await expect(page.locator('text=Pengaturan TepuQ Balon disimpan')).toBeVisible();
}

// Change the "celebrate every X-th pop" parent setting.
async function setCelebrateEvery(page, n) {
  await page.goto('/?mode=admin');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
  await page.locator('#editorTabs .tab[data-editortab="balon-settings"]').click({ force: true });
  await page.locator('#setBalonCelebrateEvery').fill(String(n));
  await page.locator('#btnSaveBalonSettings').click({ force: true });
  await expect(page.locator('text=Pengaturan TepuQ Balon disimpan')).toBeVisible();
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
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
  await page.locator('#mainSyncUser').fill('Qila');
  await page.locator('#mainSyncPass').fill('rahasia');
  await page.locator('#mainSyncForm button[type="submit"]').click({ force: true });
  await expect(page.locator('#mainSyncInfo')).toContainText('Qila');
}

test.describe('TepuQ Balon', () => {
  test('the Game Picker lists TepuQ Balon after TepuQ Lari and before TepuQ Tembak', async ({ page }) => {
    await Given('the game is opened', async () => {
      await page.goto('/');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
    });

    await Then('TepuQ Balon sits after TepuQ Lari and before TepuQ Tembak', async () => {
      const ids = await page
        .locator('#gamePicker .mode-btn')
        .evaluateAll((els) => els.map((e) => e.id));
      // Relative order only, so adding more games to the picker stays valid.
      expect(ids.indexOf('btnGameBalon')).toBeGreaterThan(ids.indexOf('btnGameLari'));
      expect(ids.indexOf('btnGameBalon')).toBeLessThan(ids.indexOf('btnGameTembak'));
    });
  });

  test('TepuQ Balon starts with five balloons carrying starter photos and invites the child to pop', async ({ page }) => {
    await Given('the browser records every spoken utterance', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TepuQ Balon is opened', async () => {
      await openBalon(page);
      await expect(page.locator('#balonStage .balon')).toHaveCount(5);
    });

    await Then('the game is in the playing phase with no pops yet', async () => {
      await expect(page.locator('#balonStage')).toHaveAttribute('data-phase', 'playing');
      await expect(page.locator('#balonStage')).toHaveAttribute('data-pops', '0');
    });

    await Then('every balloon uses a default HTTP starter image', async () => {
      const srcs = await page
        .locator('#balonStage .balon__photo')
        .evaluateAll((imgs) => imgs.map((img) => img.getAttribute('src')));
      expect(srcs).toHaveLength(5);
      srcs.forEach((src) => {
        expect(src).toMatch(/assets\/starter\/.+\.webp/);
        expect(src).not.toMatch(/^blob:/);
      });
    });

    await Then('the TTS invites the child to pop the balloons', async () => {
      await expect.poll(
        () => page.evaluate(() => window.__spoken.includes('Pecahkan balonnya!')),
        { timeout: 5000 }
      ).toBe(true);
    });
  });

  test('a tap pops the balloon, says the photo\'s name and a fresh balloon rises', async ({ page }) => {
    let poppedId = null;
    let name = null;

    await Given('the browser records every spoken utterance and audio clip playback', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TepuQ Balon is opened', async () => {
      await openBalon(page);
      await expect(page.locator('#balonStage .balon')).toHaveCount(5);
    });

    await When('the child taps a balloon', async () => {
      const ids = await balloonIds(page);
      poppedId = ids[0];
      name = await balloonName(page, poppedId);
      await tapBalloon(page, poppedId);
    });

    await Then('the tap counts as a pop and the small celebration plays', async () => {
      await expect(page.locator('#balonStage')).toHaveAttribute('data-phase', 'celebrating');
      await expect(page.locator('#balonStage')).toHaveAttribute('data-pops', '1');
      await expect.poll(
        () => page.evaluate(() => window.__plays.some((p) => p.includes('success-chime.mp3'))),
        { timeout: 5000 }
      ).toBe(true);
    });

    await Then('the popped photo\'s name is spoken', async () => {
      await expect.poll(
        () => page.evaluate((n) => window.__spoken.includes(n), name),
        { timeout: 5000 }
      ).toBe(true);
    });

    await Then('a fresh balloon rises and play continues', async () => {
      await waitForPlaying(page);
      await expect(page.locator('#balonStage .balon')).toHaveCount(5);
      const ids = await balloonIds(page);
      expect(ids).not.toContain(poppedId);
      await expect(page.locator('#balonStage')).toHaveAttribute('data-pops', '1');
    });
  });

  test('every 2nd pop shows the big celebration and then play continues', async ({ page }) => {
    await Given('celebrateEvery is set to 2', async () => {
      // Must happen BEFORE the stub is installed or the game is opened.
      await setCelebrateEvery(page, 2);
    });

    await Given('the browser records speech and audio, firing speech end events', async () => {
      await page.addInitScript(stubSpeech, true);
    });

    await Given('TepuQ Balon is opened', async () => {
      await openBalon(page);
      await expect(page.locator('#balonStage .balon')).toHaveCount(5);
    });

    await When('the child pops two balloons', async () => {
      let ids = await balloonIds(page);
      await tapBalloon(page, ids[0]);
      await waitForPlaying(page);
      ids = await balloonIds(page);
      await tapBalloon(page, ids[0]);
    });

    await Then('the celebration shows "Kamu hebat!" and the sky is hidden', async () => {
      await expect(page.locator('.balon-celebration')).toBeVisible();
      await expect(page.locator('#balonStage')).toHaveAttribute('data-phase', 'milestone');
      await expect(page.locator('#balonStage')).toHaveAttribute('data-pops', '2');
      await expect(page.locator('.balon-celebration__line')).toHaveText('Kamu hebat!');
      const visibility = await page.evaluate(
        () => getComputedStyle(document.querySelector('#balonStage .balon-sky')).visibility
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
      await expect(page.locator('#balonStage')).toHaveAttribute('data-pops', '2');
      await expect(page.locator('.balon-celebration')).toBeVisible();
    });

    await Then('after the pause the game continues from zero pops with fresh balloons', async () => {
      await waitForPlaying(page, 13000);
      await expect(page.locator('#balonStage')).toHaveAttribute('data-pops', '0');
      await expect(page.locator('.balon-celebration')).toBeHidden();
      await expect(page.locator('#balonStage .balon')).toHaveCount(5);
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

    await When('TepuQ Balon is opened and the child pops two balloons', async () => {
      await openBalon(page);
      await expect(page.locator('#balonStage .balon')).toHaveCount(5);
      let ids = await balloonIds(page);
      await tapBalloon(page, ids[0]);
      await waitForPlaying(page);
      ids = await balloonIds(page);
      await tapBalloon(page, ids[0]);
    });

    await Then('the overlay names the logged-in child', async () => {
      await expect(page.locator('.balon-celebration')).toBeVisible();
      await expect(page.locator('.balon-celebration__line')).toHaveText('Kamu hebat, Qila!');
      await expect.poll(
        () => page.evaluate(() => window.__spoken.includes('Kamu hebat, Qila!')),
        { timeout: 8000 }
      ).toBe(true);
    });

    await Then('after the pause the game continues', async () => {
      await waitForPlaying(page, 13000);
    });
  });

  test('the back button returns to the Game Picker', async ({ page }) => {
    await Given('TepuQ Balon is opened', async () => {
      await openBalon(page);
      await expect(page.locator('#balonStage .balon')).toHaveCount(5);
    });

    await When('the child taps the back button', async () => {
      await page.locator('#balonStage .balon-back-btn').click({ force: true });
    });

    await Then('the Game Picker is visible and the TepuQ Balon stage is hidden', async () => {
      await expect(page.locator('#gamePicker')).toBeVisible();
      await expect(page.locator('#balonStage')).toHaveClass(/hidden/);
    });
  });

  test('the parent chooses how many balloons float, how fast they rise and how often to celebrate', async ({ page }) => {
    await Given('the parent sets 1 balloon on screen', async () => {
      await setBalonCount(page, 1);
    });

    await Given('TepuQ Balon is opened', async () => {
      await openBalon(page);
      await expect(page.locator('#balonStage .balon')).toHaveCount(1);
    });

    await Then('only 1 balloon floats and the game knows it', async () => {
      expect(await page.evaluate(() => window.__balonState.settings.balloons)).toBe(1);
    });

    await When('the parent chooses the maximum 5 balloons and slow rise, then TepuQ Balon is reopened', async () => {
      await setBalonCount(page, 5);
      await setBalonSpeed(page, 'slow');
      await openBalon(page);
      await expect(page.locator('#balonStage .balon')).toHaveCount(5);
    });

    await Then('the balloons rise slowly', async () => {
      expect(await page.evaluate(() => window.__balonState.settings.speed)).toBe('slow');
      const rise = await page
        .locator('#balonStage .balon')
        .first()
        .evaluate((el) => el.style.getPropertyValue('--balon-rise'));
      expect(rise).toBe('20000ms');
    });

    await When('the parent resets TepuQ Balon settings to the defaults', async () => {
      await page.goto('/?mode=admin');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
      await page.locator('#editorTabs .tab[data-editortab="balon-settings"]').click({ force: true });
      await page.locator('#btnResetBalonSettings').click({ force: true });
      await expect(page.locator('text=Pengaturan TepuQ Balon direset')).toBeVisible();
    });

    await Then('a new game shows the default 5 balloons at normal speed', async () => {
      await openBalon(page);
      await expect(page.locator('#balonStage .balon')).toHaveCount(5);
      expect(await page.evaluate(() => window.__balonState.settings.speed)).toBe('normal');
    });
  });

  test('a balloon that drifts past the top edge is quietly replaced and costs nothing', async ({ page }) => {
    await Given('the browser records every spoken utterance and audio clip playback', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TepuQ Balon is opened with five balloons', async () => {
      await openBalon(page);
      await expect(page.locator('#balonStage .balon')).toHaveCount(5);
    });

    await When('a balloon drifts past the top edge on its own (about one rise long)', async () => {
      const first = await balloonIds(page);
      // The first wave's earliest balloon escapes after its rise (12s at the
      // default speed); expect.poll waits for the replacement instead of guessing.
      await expect.poll(async () => {
        const ids = await balloonIds(page);
        return ids.some((id) => !first.includes(id));
      }, { timeout: 22000 }).toBe(true);
    });

    await Then('a replacement balloon has risen with no pop counted', async () => {
      await expect(page.locator('#balonStage .balon')).toHaveCount(5);
      await expect(page.locator('#balonStage')).toHaveAttribute('data-pops', '0');
      expect(await page.evaluate(() => window.__balonState.pops)).toBe(0);
    });
  });

  test('with no active photo the game shows the empty state and the back button still works', async ({ page }) => {
    await Given('every object is switched off', async () => {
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
        };
        req.onerror = () => reject(req.error);
      }));
    });

    await Given('TepuQ Balon is opened', async () => {
      await openBalon(page);
    });

    await Then('the empty state points to the admin and shows no balloons', async () => {
      await expect(page.locator('#balonStage')).toHaveAttribute('data-phase', 'empty');
      await expect(page.locator('#balonStage .balon-empty')).toBeVisible();
      await expect(page.locator('#balonStage .balon-empty a[href="?mode=admin"]')).toBeVisible();
      await expect(page.locator('#balonStage .balon')).toHaveCount(0);
    });

    await When('the child taps the back button', async () => {
      await page.locator('#balonStage .balon-back-btn').click({ force: true });
    });

    await Then('the Game Picker is visible again', async () => {
      await expect(page.locator('#gamePicker')).toBeVisible();
    });
  });
});

test.describe('TepuQ Balon on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('a real touch on a balloon pops it', async ({ page }) => {
    await Given('the browser records every spoken utterance and audio clip playback', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TepuQ Balon is opened on a phone-sized touchscreen', async () => {
      await openBalon(page);
      await expect(page.locator('#balonStage .balon')).toHaveCount(5);
    });

    await When('a balloon drifts into reach and the child touches it', async () => {
      const point = await balloonInViewPoint(page);
      await page.touchscreen.tap(point.x, point.y);
    });

    await Then('the touch counts as a pop', async () => {
      await expect(page.locator('#balonStage')).toHaveAttribute('data-pops', '1');
    });
  });
});
