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

const BOOTED = { timeout: 20000 }; // Fresh contexts seed IndexedDB while other workers load

// Open TepuQ Balon from the Game Picker. Does NOT wait for balloons, so the
// empty-state test can reuse it.
async function openBalon(page) {
  await page.goto('/');
  await page.evaluate(() => { sessionStorage.clear(); });
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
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

// A balloon pops the moment a finger reaches it (touch-down, a slide over it,
// or a balloon rising under a resting finger), and a pop never pauses the
// game. See src/balon-game/renderer.js.

// Wait until the game is playing (a normal pop never leaves this phase; only
// the milestone celebration does).
async function waitForPlaying(page, timeout = 6000) {
  await expect.poll(() => page.evaluate(() => window.__balonState?.phase), { timeout }).toBe('playing');
  await expect(page.locator('#balonStage')).toHaveAttribute('data-phase', 'playing');
}

// A point on a balloon that is the only balloon under that point, so one
// touch there pops exactly one. Balloons drift, so it is read at the last
// moment. Null until such a balloon is fully on screen.
async function pointOnOneBalloon(page) {
  return page.evaluate(() => {
    const h = window.innerHeight;
    for (const el of document.querySelectorAll('#balonStage .balon')) {
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      if (r.top <= 0 || r.bottom >= h) continue;
      const under = document.elementsFromPoint(x, y).filter((n) => n.classList.contains('balon'));
      if (under.length === 1 && under[0] === el) return { x, y };
    }
    return null;
  });
}

// How many balloons have popped so far (shown on the stage).
async function popCount(page) {
  return Number(await page.locator('#balonStage').getAttribute('data-pops'));
}

// The centre of the part of the nearest whole balloon that is on screen
// (null when no whole balloon shows a reasonable patch). Balloons drift, so
// this is read right before a pointer moves.
function nearestBalloonTo(page, x, y) {
  return page.evaluate(([px, py]) => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    let best = null;
    for (const el of document.querySelectorAll('#balonStage .balon:not(.balon--pop)')) {
      const r = el.getBoundingClientRect();
      const left = Math.max(r.left, 4);
      const right = Math.min(r.right, w - 4);
      const top = Math.max(r.top, 4);
      const bottom = Math.min(r.bottom, h - 4);
      if (right - left < 60 || bottom - top < 60) continue;
      const c = { x: (left + right) / 2, y: (top + bottom) / 2 };
      // The top-left corner is the parent's long-press exit (kiosk mode), not
      // sky: aim below it.
      if (c.x < 110 && c.y < 110) {
        if (bottom < 150) continue;
        c.y = 110 + (bottom - 110) / 2;
      }
      const d = Math.hypot(c.x - px, c.y - py);
      if (!best || d < best.d) best = { x: c.x, y: c.y, d };
    }
    return best;
  }, [x, y]);
}

// A finger (or the held mouse button) that is already on the screen slides to
// the nearest balloon again and again, until `n` balloons have popped.
// Balloons rise while the pointer moves, so it only ever covers half the
// remaining distance per step and re-reads where the balloon is. Returns the
// pop count.
async function dragAcrossBalloons(page, moveTo, start, n) {
  let pos = start;
  for (let tries = 0; tries < 150 && (await popCount(page)) < n; tries += 1) {
    let target = await nearestBalloonTo(page, pos.x, pos.y);
    if (!target) {
      // Nothing whole is on screen right now: balloons rise in from the
      // bottom edge, and a replacement only starts 0.6 s after a pop.
      await expect.poll(() => nearestBalloonTo(page, pos.x, pos.y), { timeout: 15000 }).not.toBeNull();
      target = await nearestBalloonTo(page, pos.x, pos.y);
    }
    pos = { x: pos.x + (target.x - pos.x) / 2, y: pos.y + (target.y - pos.y) / 2 };
    await moveTo(pos.x, pos.y);
  }
  return popCount(page);
}

// Wait until a balloon has risen far enough to be a clear touch target.
async function waitForBalloonsInView(page) {
  const { width, height } = page.viewportSize();
  await expect.poll(() => nearestBalloonTo(page, width / 2, height / 2), { timeout: 20000 }).not.toBeNull();
}

// An empty patch of sky just above a rising balloon: empty now, and the
// balloon rises into it within a few seconds. Null until a balloon is far
// enough up for that patch to be on screen.
async function skyAboveRisingBalloon(page) {
  return page.evaluate(() => {
    for (const el of document.querySelectorAll('#balonStage .balon')) {
      const r = el.getBoundingClientRect();
      const p = { x: r.left + r.width / 2, y: r.top - 180 };
      if (r.top > 400 && document.elementFromPoint(p.x, p.y)?.classList.contains('balon-sky')) return p;
    }
    return null;
  });
}

// True once a balloon has risen past a point (its bottom edge is above it,
// and not so far above that it could be another, older balloon).
function balloonPassed(page, point) {
  return page.evaluate(({ x, y }) => [...document.querySelectorAll('#balonStage .balon')].some((el) => {
    const r = el.getBoundingClientRect();
    return r.left <= x && x <= r.right && r.bottom < y && r.bottom > y - 500;
  }), point);
}

// An empty patch of sky low on the screen, where no balloon is right now.
async function emptySkyPoint(page) {
  return page.evaluate(() => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (let y = h - 60; y > h / 2; y -= 12) {
      for (let x = w / 2; x < w - 20; x += 12) {
        if (document.elementFromPoint(x, y)?.classList.contains('balon-sky')) return { x, y };
      }
    }
    return { x: 10, y: h / 2 };
  });
}

// TepuQ Balon plays in kiosk mode (src/kiosk-mode.js): there is no menu
// button, the parent holds the top-left corner down to leave.
async function longPressCorner(page) {
  const box = await page.locator('#backTrigger').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  // The hold lasts 1.5 s; the Game Picker appearing is what proves it ended.
  await expect(page.locator('#gamePicker')).toBeVisible({ timeout: 4000 });
  await page.mouse.up();
}

// Change the "how many balloons float at once" parent setting.
async function setBalonCount(page, n) {
  await page.goto('/?mode=admin');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
  await page.locator('#editorTabs .tab[data-editortab="balon-settings"]').click({ force: true });
  await page.locator('#setBalonCount').selectOption(String(n));
  await page.locator('#btnSaveBalonSettings').click({ force: true });
  await expect(page.locator('text=Pengaturan TepuQ Balon disimpan')).toBeVisible();
}

// Change the "how fast balloons rise" parent setting.
async function setBalonSpeed(page, speed) {
  await page.goto('/?mode=admin');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
  await page.locator('#editorTabs .tab[data-editortab="balon-settings"]').click({ force: true });
  await page.locator('#setBalonSpeed').selectOption(speed);
  await page.locator('#btnSaveBalonSettings').click({ force: true });
  await expect(page.locator('text=Pengaturan TepuQ Balon disimpan')).toBeVisible();
}

// Change the "celebrate every X-th pop" parent setting.
async function setCelebrateEvery(page, n) {
  await page.goto('/?mode=admin');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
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
  await page.goto('/keluarga');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
  await page.locator('#mainSyncUser').fill('Qila');
  await page.locator('#mainSyncPass').fill('rahasia');
  await page.locator('#mainSyncForm button[type="submit"]').click({ force: true });
  await expect(page.locator('#mainSyncInfo')).toContainText('Qila');
}

test.describe('TepuQ Balon', () => {
  test('the Game Picker lists TepuQ Balon after TepuQ Bebas and before TepuQ Target', async ({ page }) => {
    await Given('the game is opened', async () => {
      await page.goto('/');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
    });

    await Then('TepuQ Balon sits after TepuQ Bebas and before TepuQ Target', async () => {
      const ids = await page
        .locator('#gamePicker .mode-btn')
        .evaluateAll((els) => els.map((e) => e.id));
      // Relative order only, so adding more games to the picker stays valid.
      // The picker is ordered easy -> difficult; Balon is pure cause-effect.
      expect(ids.indexOf('btnGameBalon')).toBeGreaterThan(ids.indexOf('btnGameBebas'));
      expect(ids.indexOf('btnGameBalon')).toBeLessThan(ids.indexOf('btnGameTarget'));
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

    await Then('the tap counts as a pop and the small celebration plays without pausing the game', async () => {
      await expect(page.locator('#balonStage')).toHaveAttribute('data-phase', 'playing');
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

  test('there is no menu button: the long-press corner clears the game and returns to the Game Picker at "/"', async ({ page }) => {
    await Given('TepuQ Balon is opened', async () => {
      await openBalon(page);
      await expect(page.locator('#balonStage .balon')).toHaveCount(5);
    });

    await Then('the game shows no menu button', async () => {
      await expect(page.locator('#balonStage button', { hasText: /Menu/ })).toHaveCount(0);
    });

    await When('the parent holds the top-left corner down', async () => {
      await longPressCorner(page);
    });

    await Then('the Game Picker is visible, the stage is cleared and the URL is "/"', async () => {
      await expect(page.locator('#gamePicker')).toBeVisible();
      await expect(page.locator('#balonStage')).toHaveClass(/hidden/);
      await expect(page.locator('#balonStage .balon')).toHaveCount(0);
      expect(await page.evaluate(() => window.__balonState)).toBeNull();
      await expect(page).toHaveURL(/\/$/);
    });

    await Then('TepuQ Balon starts again from the beginning', async () => {
      await page.locator('#btnGameBalon').click({ force: true });
      await expect(page.locator('#balonStage .balon')).toHaveCount(5);
      expect(await page.evaluate(() => window.__balonState.pops)).toBe(0);
    });
  });

  test('a pop never pauses the game, so the next balloon pops straight away', async ({ page }) => {
    await Given('TepuQ Balon is opened', async () => {
      await openBalon(page);
      await expect(page.locator('#balonStage .balon')).toHaveCount(5);
    });

    await When('the child pops two balloons one after the other without waiting', async () => {
      let ids = await balloonIds(page);
      await tapBalloon(page, ids[0]);
      ids = await balloonIds(page);
      await tapBalloon(page, ids[0]);
    });

    await Then('both pops count and the game never left the playing phase', async () => {
      await expect(page.locator('#balonStage')).toHaveAttribute('data-pops', '2');
      await expect(page.locator('#balonStage')).toHaveAttribute('data-phase', 'playing');
    });

    await Then('two fresh balloons rise to fill the sky again', async () => {
      await expect(page.locator('#balonStage .balon:not(.balon--pop)')).toHaveCount(5, { timeout: 5000 });
      expect(await page.evaluate(() => window.__balonState.balloons.length)).toBe(5);
    });
  });

  test('the mouse pops on the press itself, and sliding with the button held pops the next balloons', async ({ page }) => {
    let pos = null;
    let popped = 0;

    await Given('TepuQ Balon is opened', async () => {
      await openBalon(page);
      await expect(page.locator('#balonStage .balon')).toHaveCount(5);
      await waitForBalloonsInView(page);
    });

    await When('the pointer is pressed on a balloon and stays down', async () => {
      await expect.poll(async () => (await pointOnOneBalloon(page)) !== null, { timeout: 20000 }).toBe(true);
      pos = await pointOnOneBalloon(page);
      await page.mouse.move(pos.x, pos.y);
      await page.mouse.down();
    });

    await Then('a balloon pops on the press itself, before the button is released', async () => {
      // At least one: a pointer that stays down also pops the next balloon
      // that rises under it.
      await expect.poll(() => popCount(page)).toBeGreaterThanOrEqual(1);
    });

    await When('the pointer slides on with the button held', async () => {
      const moveTo = (x, y) => page.mouse.move(x, y, { steps: 3 });
      popped = await dragAcrossBalloons(page, moveTo, pos, 3);
      await page.mouse.up();
    });

    await Then('several balloons popped from one press', async () => {
      expect(popped).toBeGreaterThanOrEqual(3);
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
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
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

  test('with no active photo the game shows the empty state, the note keeps the keyboard free and the corner still works', async ({ page }) => {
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

    await Given('TepuQ Balon is opened', async () => {
      await openBalon(page);
    });

    await Then('the empty state points to the admin and shows no balloons', async () => {
      await expect(page.locator('#balonStage')).toHaveAttribute('data-phase', 'empty');
      await expect(page.locator('#balonStage .balon-empty')).toBeVisible();
      await expect(page.locator('#balonStage .balon-empty a[href="?mode=admin"]')).toBeVisible();
      await expect(page.locator('#balonStage .balon')).toHaveCount(0);
    });

    await When('the parent presses Tab on the note', async () => {
      await page.keyboard.press('Tab');
    });

    await Then('the keyboard is not blocked while nothing is playing', async () => {
      await expect(page.locator('#toast')).not.toHaveClass(/show/);
    });

    await When('the parent holds the top-left corner down', async () => {
      await longPressCorner(page);
    });

    await Then('the Game Picker is visible again', async () => {
      await expect(page.locator('#gamePicker')).toBeVisible();
      await expect(page.locator('#balonStage')).toHaveClass(/hidden/);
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
      await expect.poll(async () => (await pointOnOneBalloon(page)) !== null, { timeout: 20000 }).toBe(true);
      const { x, y } = await pointOnOneBalloon(page);
      await page.touchscreen.tap(x, y);
    });

    await Then('the touch counts as a pop', async () => {
      await expect(page.locator('#balonStage')).toHaveAttribute('data-pops', '1');
    });
  });

  // A real finger that stays down (page.touchscreen can only tap).
  async function touchClient(page) {
    return page.context().newCDPSession(page);
  }

  test('a balloon pops the moment a finger touches it, not when the finger lifts', async ({ page }) => {
    let client = null;
    let popped = 0;
    let spot = null;

    await Given('TepuQ Balon is opened on a phone-sized touchscreen', async () => {
      await openBalon(page);
      await expect(page.locator('#balonStage .balon')).toHaveCount(5);
      client = await touchClient(page);
    });

    await When('a finger lands on a balloon and stays down', async () => {
      await expect.poll(async () => (await pointOnOneBalloon(page)) !== null, { timeout: 20000 }).toBe(true);
      spot = await pointOnOneBalloon(page);
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [spot] });
    });

    await Then('a balloon pops while the finger is still down, and play goes on', async () => {
      // At least one: a finger that stays down also pops the next balloon
      // that rises under it.
      await expect.poll(() => popCount(page)).toBeGreaterThanOrEqual(1);
      await expect(page.locator('#balonStage')).toHaveAttribute('data-phase', 'playing');
    });

    await When('the finger lifts', async () => {
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      popped = await popCount(page);
    });

    await Then('the lifted finger is forgotten: nothing else pops where it was', async () => {
      await expect(page.locator('#balonStage')).toHaveAttribute('data-pops', String(popped));
      await expect
        .poll(() => page.evaluate(({ x, y }) => [...document.querySelectorAll('#balonStage .balon')].some((el) => {
          const r = el.getBoundingClientRect();
          return r.left <= x && x <= r.right && r.top <= y && y <= r.bottom;
        }), spot), { timeout: 20000 })
        .toBe(true); // another balloon is under the spot where the finger was
      await expect(page.locator('#balonStage')).toHaveAttribute('data-pops', String(popped));
    });
  });

  test('a finger that touched empty sky and lifted pops nothing when a balloon rises past that spot', async ({ page }) => {
    let client = null;
    let spot = null;

    await Given('TepuQ Balon is opened on a phone-sized touchscreen', async () => {
      await openBalon(page);
      await expect(page.locator('#balonStage .balon')).toHaveCount(5);
      client = await touchClient(page);
    });

    await When('the child briefly touches an empty patch of sky above a rising balloon', async () => {
      await expect.poll(async () => (await skyAboveRisingBalloon(page)) !== null, { timeout: 20000 }).toBe(true);
      spot = await skyAboveRisingBalloon(page);
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [spot] });
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    });

    await Then('the balloon rises past that spot without popping', async () => {
      await expect.poll(() => balloonPassed(page, spot), { timeout: 20000 }).toBe(true);
      await expect(page.locator('#balonStage')).toHaveAttribute('data-pops', '0');
    });
  });

  test('a finger that slides across the sky pops every balloon it reaches', async ({ page }) => {
    let client = null;
    let popped = 0;

    await Given('TepuQ Balon is opened on a phone-sized touchscreen', async () => {
      await openBalon(page);
      await expect(page.locator('#balonStage .balon')).toHaveCount(5);
      await waitForBalloonsInView(page);
      client = await touchClient(page);
    });

    await When('the child touches an empty patch of sky and slides the finger over the balloons', async () => {
      const start = await emptySkyPoint(page);
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
      const moveTo = (x, y) => client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
      popped = await dragAcrossBalloons(page, moveTo, start, 3);
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    });

    await Then('at least three balloons popped from that one touch', async () => {
      // The milestone is far away (the default "celebrate every" is 25 pops),
      // so a three-pop slide never reaches it.
      expect(popped).toBeGreaterThanOrEqual(3);
      // The count can only climb past the helper's last read: a move still in
      // flight when it polled can pop one more on landing. Never fewer.
      await expect.poll(() => popCount(page), { timeout: 5000 }).toBeGreaterThanOrEqual(popped);
    });
  });

  test('a finger that rests on the sky pops the next balloon that rises into it', async ({ page }) => {
    let client = null;

    await Given('TepuQ Balon is opened on a phone-sized touchscreen', async () => {
      await openBalon(page);
      await expect(page.locator('#balonStage .balon')).toHaveCount(5);
      client = await touchClient(page);
    });

    await When('the child rests a finger just above a rising balloon', async () => {
      // That patch of sky is empty now; the balloon reaches it in a moment.
      const rest = await page.evaluate(() => {
        for (const el of document.querySelectorAll('#balonStage .balon')) {
          const r = el.getBoundingClientRect();
          const p = { x: r.left + r.width / 2, y: r.top - 180 };
          if (r.top > 400 && document.elementFromPoint(p.x, p.y)?.classList.contains('balon-sky')) return p;
        }
        return null;
      });
      expect(rest).not.toBeNull();
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [rest] });
    });

    await Then('nothing pops at once', async () => {
      await expect(page.locator('#balonStage')).toHaveAttribute('data-pops', '0');
    });

    await Then('the balloon pops by itself when it rises under the finger', async () => {
      await expect(page.locator('#balonStage')).toHaveAttribute('data-pops', '1', { timeout: 15000 });
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    });
  });
});
