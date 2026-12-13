import { test, expect } from '@playwright/test';

const Given = test.step;
const When = test.step;
const Then = test.step;

// A milestone pause alone is 10s, so these tests easily cross the default 30s
// budget (same as tubuh.spec.js).
test.describe.configure({ timeout: 90000 });

// Record every spoken utterance (the horn is WebAudio, so only speech needs
// the stub). Kept local: specs must not import each other.
function stubSpeech() {
  window.__spoken = [];
  window.__plays = [];
  const fakeSynth = {
    speaking: false,
    pending: false,
    paused: false,
    getVoices: () => [],
    cancel: () => {},
    resume: () => {},
    speak: (u) => {
      window.__spoken.push(u.text);
    },
  };
  Object.defineProperty(window, 'speechSynthesis', { value: fakeSynth, configurable: true });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', {
    value: function (text) { this.text = text; },
    configurable: true,
  });
}

const BOOTED = { timeout: 20000 }; // Fresh contexts seed IndexedDB while other workers load

// Open TariQ Garis from the Game Picker and wait for the first road.
async function openGaris(page) {
  await page.goto('/');
  await page.evaluate(() => { sessionStorage.clear(); });
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
  await expect(page.locator('#gamePicker')).toBeVisible();
  await page.locator('#btnGameGaris').click({ force: true });
  await expect(page.locator('#garisStage')).toBeVisible();
  await expect.poll(async () => (await garisState(page))?.roadIndex, { timeout: 15000 }).toBe(1);
}

// The game's state mirror (exposed for tests by src/garis-game/index.js).
const garisState = (page) => page.evaluate(() => {
  const s = window.__garisState;
  return s && {
    phase: s.phase, roadIndex: s.roadIndex, progress: s.progress,
    length: s.road?.length || 0, width: s.width, arrived: s.arrived, hint: s.hint,
    celebrateEvery: s.settings.celebrateEvery,
  };
});

// How far along the road the car is, as a share of the road.
const share = async (page) => {
  const s = await garisState(page);
  return s.progress / s.length;
};

// Wait until road number `n` is on screen and waiting for a finger.
async function waitForReady(page, n) {
  await expect.poll(async () => {
    const s = await garisState(page);
    return s && s.phase === 'ready' && s.roadIndex === n ? 'ready' : 'waiting';
  }, { timeout: 30000 }).toBe('ready');
}

// How often a line has been spoken so far.
const spokenCount = (page, line) => page.evaluate(
  (spoken) => window.__spoken.filter((t) => t === spoken).length,
  line
);

// Points along the current road (`which` is 'road', or 'back' for a circle
// taken the other way round) from share `from` to share `to`, at most `step`
// px apart. Road points are in page (client) coordinates: the SVG's viewBox is
// the play area in pixels.
function roadPath(page, from, to, step = 10, which = 'road') {
  return page.evaluate(({ from, to, step, which }) => {
    const r = window.__garisState[which];
    const at = (d) => {
      let i = 1;
      while (i < r.points.length - 1 && r.cum[i] < d) i += 1;
      const [ax, ay] = r.points[i - 1];
      const [bx, by] = r.points[i];
      const seg = r.cum[i] - r.cum[i - 1];
      const t = seg > 0 ? (d - r.cum[i - 1]) / seg : 0;
      return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t };
    };
    const n = Math.max(1, Math.ceil(((to - from) * r.length) / step));
    return Array.from({ length: n + 1 }, (_, k) => at((from + ((to - from) * k) / n) * r.length));
  }, { from, to, step, which });
}

// The mouse as a finger: down at `from`, slide to `to`, lift (unless `lift` is
// false). Always start a stroke where the car is.
async function slide(page, from, to, lift = true, which = 'road') {
  const pts = await roadPath(page, from, to, 10, which);
  await page.mouse.move(pts[0].x, pts[0].y);
  await page.mouse.down();
  for (const p of pts.slice(1)) await page.mouse.move(p.x, p.y);
  if (lift) await page.mouse.up();
}

// A point well off the road, near the share `at` of it: three road widths
// away from the road, perpendicular to it there, inside the viewport.
async function offRoadPoint(page, at) {
  return page.evaluate((shareAt) => {
    const s = window.__garisState;
    const r = s.road;
    const d = shareAt * r.length;
    let i = 1;
    while (i < r.points.length - 1 && r.cum[i] < d) i += 1;
    const [ax, ay] = r.points[i - 1];
    const [bx, by] = r.points[i];
    const seg = r.cum[i] - r.cum[i - 1];
    const t = seg > 0 ? (d - r.cum[i - 1]) / seg : 0;
    const px = ax + (bx - ax) * t;
    const py = ay + (by - ay) * t;
    const len = Math.hypot(bx - ax, by - ay) || 1;
    const off = s.width * 3;
    const inside = (x, y) => x >= 12 && x <= window.innerWidth - 12
      && y >= 12 && y <= window.innerHeight - 12;
    const side = (sign) => ({
      x: px + (-(by - ay) / len) * off * sign,
      y: py + ((bx - ax) / len) * off * sign,
    });
    const a = side(1);
    if (inside(a.x, a.y)) return a;
    const b = side(-1);
    if (inside(b.x, b.y)) return b;
    return {
      x: Math.min(Math.max(12, a.x), window.innerWidth - 12),
      y: Math.min(Math.max(12, a.y), window.innerHeight - 12),
    };
  }, at);
}

// Painted pixels on the scribble pad (alpha > 0).
const paintedPixels = (page) => page.evaluate(() => {
  const canvas = document.querySelector('#garisStage .ga-pad');
  const ctx = canvas.getContext('2d');
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let n = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 0) n += 1;
  return n;
});

test.describe('TariQ Garis', () => {
  test('the first road shows itself with the ghost car and then waits for a finger', async ({ page }) => {
    await Given('TariQ Garis is opened', async () => {
      await openGaris(page);
    });

    await Then('the ghost car shows the way on the first road', async () => {
      await expect.poll(async () => (await garisState(page)).phase, { timeout: 5000 }).toBe('demo');
      await expect(page.locator('#garisStage .ga-scene')).toHaveClass(/ga-scene--demo/);
    });

    await Then('then the road waits for a finger, the ghost car gone', async () => {
      await expect.poll(async () => (await garisState(page)).phase, { timeout: 15000 }).toBe('ready');
      await expect(page.locator('#garisStage .ga-scene')).not.toHaveClass(/ga-scene--demo/);
      // A straight road paints nothing but its stroke, so its geometry box is
      // empty and toBeVisible() cannot see it — the laid-out path is the check.
      await expect(page.locator('#garisStage .ga-road')).toHaveAttribute('d', /M/);
    });
  });

  test('the car follows the road and arrives at the house', async ({ page }) => {
    await Given('the browser records every spoken utterance', async () => {
      await page.addInitScript(stubSpeech);
    });

    await Given('the first road waits for a finger', async () => {
      await openGaris(page);
      await waitForReady(page, 1);
    });

    await When('the child slides a finger along the road from the car to the house', async () => {
      await slide(page, 0, 1);
    });

    await Then('the house lights up and "Sampai! Hebat!" is spoken', async () => {
      await expect(page.locator('#garisStage .ga-house')).toHaveClass(/ga-house--lit/);
      await expect.poll(() => spokenCount(page, 'Sampai! Hebat!'), { timeout: 8000 }).toBeGreaterThanOrEqual(1);
      await expect.poll(async () => (await garisState(page)).arrived, { timeout: 8000 }).toBe(1);
    });

    await Then('the next road starts and waits', async () => {
      await waitForReady(page, 2);
    });
  });

  test('a touch far ahead does not pull the car, and drifting off the road only stops it', async ({ page }) => {
    await Given('the second road waits for a finger', async () => {
      await openGaris(page);
      await waitForReady(page, 1);
      await slide(page, 0, 1); // finish the first road
      await waitForReady(page, 2);
    });

    await When('a finger touches the road far ahead of the car', async () => {
      const [far] = await roadPath(page, 0.5, 0.5);
      await page.mouse.move(far.x, far.y);
      await page.mouse.down();
    });

    await Then('the car stays where it is', async () => {
      await expect.poll(async () => (await garisState(page)).phase, { timeout: 5000 }).toBe('driving');
      expect(await share(page)).toBe(0);
    });

    await When('the finger drifts off the road and walks beside it', async () => {
      const off1 = await offRoadPoint(page, 0.55);
      const off2 = await offRoadPoint(page, 0.7);
      await page.mouse.move(off1.x, off1.y);
      await page.mouse.move(off2.x, off2.y);
    });

    await Then('the car still does not move', async () => {
      expect(await share(page)).toBe(0);
      const s = await garisState(page);
      expect(s.phase).toBe('driving');
      expect(s.arrived).toBe(1); // road 1's arrival; road 2 has added none
    });

    await When('the finger lifts', async () => {
      await page.mouse.up();
    });

    await Then('nothing was lost: the car is still at the start of the road', async () => {
      expect(await share(page)).toBe(0);
    });
  });

  test('lifting the finger stops the car and a new stroke carries on from where it is', async ({ page }) => {
    await Given('the first road waits for a finger', async () => {
      await openGaris(page);
      await waitForReady(page, 1);
    });

    await When('the child slides a little way and lifts the finger', async () => {
      await slide(page, 0, 0.4);
    });

    await Then('the car stops there, part of the way along', async () => {
      await expect.poll(() => share(page), { timeout: 5000 }).toBeGreaterThan(0.3);
      const s = await garisState(page);
      expect(s.arrived).toBe(0);
    });

    await When('a fresh stroke starts where the car is and slides home', async () => {
      const at = await share(page);
      await slide(page, at, 1);
    });

    await Then('the car arrives at the house', async () => {
      await expect(page.locator('#garisStage .ga-house')).toHaveClass(/ga-house--lit/);
      await expect.poll(async () => (await garisState(page)).arrived, { timeout: 8000 }).toBe(1);
    });
  });

  test('a touch during the demo ends it and starts the drive', async ({ page }) => {
    await Given('the first road is showing itself', async () => {
      await openGaris(page);
      await expect.poll(async () => (await garisState(page)).phase, { timeout: 5000 }).toBe('demo');
    });

    await When('the child touches the road at the car', async () => {
      const [start] = await roadPath(page, 0, 0);
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.up();
    });

    await Then('the ghost car leaves at once and the drive is on', async () => {
      await expect.poll(async () => (await garisState(page)).phase, { timeout: 5000 }).toBe('driving');
      await expect(page.locator('#garisStage .ga-scene')).not.toHaveClass(/ga-scene--demo/);
    });

    await When('the child slides along the road to the house', async () => {
      await slide(page, 0, 1);
    });

    await Then('the car arrives', async () => {
      await expect.poll(async () => (await garisState(page)).arrived, { timeout: 8000 }).toBe(1);
    });
  });

  test('after eight seconds without progress the car pulses', async ({ page }) => {
    await Given('the first road waits for a finger', async () => {
      await openGaris(page);
      await waitForReady(page, 1);
    });

    await When('no finger comes for a while', async () => {
      // nothing: the hint clock runs by itself
    });

    await Then('the car starts pulsing', async () => {
      await expect.poll(async () => (await garisState(page)).hint, { timeout: 15000 }).toBe(true);
      await expect(page.locator('#garisStage .ga-car')).toHaveClass(/ga-car--hint/);
    });
  });

  test('every third road the big celebration shows "Kamu hebat!"', async ({ page }) => {
    await Given('the browser records every spoken utterance', async () => {
      await page.addInitScript(stubSpeech);
    });

    await Given('two roads are driven', async () => {
      await openGaris(page);
      await waitForReady(page, 1);
      await slide(page, 0, 1);
      await waitForReady(page, 2);
      await slide(page, 0, 1);
      await waitForReady(page, 3);
    });

    await When('the third road is driven home', async () => {
      await slide(page, 0, 1);
    });

    await Then('at the arrival the scene stays in view as "arrived"', async () => {
      await expect(page.locator('#garisStage')).toHaveAttribute('data-phase', 'arrived', { timeout: 15000 });
      expect((await garisState(page)).arrived).toBe(3);
    });

    await Then('the stage turns to the milestone and "Kamu hebat!" shows', async () => {
      await expect(page.locator('#garisStage')).toHaveAttribute('data-phase', 'milestone', { timeout: 15000 });
      await expect(page.locator('#garisStage .pk-celebration')).toBeVisible();
      await expect(page.locator('#garisStage .pk-celebration__line')).toHaveText('Kamu hebat!');
      await expect.poll(() => spokenCount(page, 'Kamu hebat!'), { timeout: 8000 }).toBeGreaterThanOrEqual(1);
    });

    await Then('after the pause the fourth road waits', async () => {
      await waitForReady(page, 4);
    });
  });

  test('the circle can be driven round from its very start, either way', async ({ page }) => {
    test.setTimeout(150000); // eight roads first, two with the 10 s celebration

    await Given('the browser records every spoken utterance', async () => {
      await page.addInitScript(stubSpeech);
    });

    await Given('the first eight roads are driven', async () => {
      await openGaris(page);
      for (let n = 1; n <= 8; n += 1) {
        await waitForReady(page, n);
        await slide(page, 0, 1);
      }
    });

    await When('the child slides round the ninth road (a circle) from where the car stands', async () => {
      await waitForReady(page, 9);
      await slide(page, 0, 1);
    });

    await Then('the lap ends at the house', async () => {
      await expect.poll(async () => (await garisState(page)).arrived, { timeout: 8000 }).toBe(9);
      await expect(page.locator('#garisStage .ga-house')).toHaveClass(/ga-house--lit/);
    });

    await When('the next circle is taken the other way round', async () => {
      await waitForReady(page, 10);
      await slide(page, 0, 1, true, 'back');
    });

    await Then('that lap ends at the house too', async () => {
      await expect.poll(async () => (await garisState(page)).arrived, { timeout: 8000 }).toBe(10);
    });
  });

  test('the crayon swaps the road for a scribble pad and the sponge wipes it', async ({ page }) => {
    await Given('TariQ Garis is opened', async () => {
      await openGaris(page);
    });

    await When('the child taps the crayon', async () => {
      await page.locator('#garisStage .ga-tool--crayon').click({ force: true });
    });

    await Then('the pad shows instead of the road, with the sponge beside it', async () => {
      await expect(page.locator('#garisStage .ga-pad')).toBeVisible();
      await expect(page.locator('#garisStage .ga-scene')).toBeHidden();
      await expect(page.locator('#garisStage .ga-tool--sponge')).toBeVisible();
      await expect(page.locator('#garisStage .ga-tool--crayon')).toHaveText('🚗');
    });

    await When('the child draws a stroke on the pad', async () => {
      const pad = await page.locator('#garisStage .ga-pad').boundingBox();
      await page.mouse.move(pad.x + pad.width * 0.3, pad.y + pad.height * 0.3);
      await page.mouse.down();
      await page.mouse.move(pad.x + pad.width * 0.7, pad.y + pad.height * 0.7, { steps: 12 });
      await page.mouse.up();
    });

    await Then('the stroke is painted', async () => {
      await expect.poll(() => paintedPixels(page), { timeout: 5000 }).toBeGreaterThan(0);
    });

    await When('the child taps the sponge', async () => {
      await page.locator('#garisStage .ga-tool--sponge').click({ force: true });
    });

    await Then('the pad is blank again', async () => {
      await expect.poll(() => paintedPixels(page), { timeout: 5000 }).toBe(0);
    });

    await When('the child taps the crayon again (now a car)', async () => {
      await page.locator('#garisStage .ga-tool--crayon').click({ force: true });
    });

    await Then('the road is back and the sponge is gone', async () => {
      await expect(page.locator('#garisStage .ga-scene')).toBeVisible();
      await expect(page.locator('#garisStage .ga-pad')).toBeHidden();
      await expect(page.locator('#garisStage .ga-tool--sponge')).toBeHidden();
      await expect(page.locator('#garisStage .ga-tool--crayon')).toHaveText('🖍️');
    });
  });

  test('the back button returns to the Game Picker', async ({ page }) => {
    await Given('TariQ Garis is opened', async () => {
      await openGaris(page);
    });

    await When('the child taps the back button', async () => {
      await page.locator('#garisStage .pk-back-btn').click({ force: true });
    });

    await Then('the Game Picker is visible, the stage is hidden and the game is gone', async () => {
      await expect(page.locator('#gamePicker')).toBeVisible();
      await expect(page.locator('#garisStage')).toHaveClass(/hidden/);
      expect(new URL(page.url()).pathname).toBe('/');
      expect(await page.evaluate(() => window.__garisState)).toBeNull();
    });
  });
});

test.describe('TariQ Garis on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the road fits the phone: the car and the house are on screen with the tools', async ({ page }) => {
    await Given('TariQ Garis is opened on a phone-sized touchscreen', async () => {
      await openGaris(page);
    });

    await Then('the wide road is laid out (78 px on this screen)', async () => {
      await expect.poll(async () => (await garisState(page)).width, { timeout: 5000 }).toBe(78);
    });

    await Then('the car and the house are inside the viewport', async () => {
      for (const sel of ['.ga-car', '.ga-house']) {
        const b = await page.locator(`#garisStage ${sel}`).boundingBox();
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.y).toBeGreaterThanOrEqual(0);
        expect(b.x + b.width).toBeLessThanOrEqual(390);
        expect(b.y + b.height).toBeLessThanOrEqual(844);
      }
    });

    await Then('the crayon and the back button are visible', async () => {
      await expect(page.locator('#garisStage .ga-tool--crayon')).toBeVisible();
      await expect(page.locator('#garisStage .pk-back-btn')).toBeVisible();
    });
  });

  test('the parent chooses a narrower road and how often to celebrate', async ({ page }) => {
    await Given('the parent sets "Lebar jalan" to sedang and "Rayakan Setiap" to 2', async () => {
      await page.goto('/?mode=admin');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
      await page.locator('#editorTabs .tab[data-editortab="garis-settings"]').click({ force: true });
      await page.locator('#setGarisWidth').selectOption('sedang');
      await page.locator('#setGarisCelebrateEvery').fill('2');
      await page.locator('#btnSaveGarisSettings').click({ force: true });
      await expect(page.locator('text=Pengaturan TariQ Garis disimpan')).toBeVisible();
    });

    await Given('TariQ Garis is opened on a phone-sized touchscreen', async () => {
      await openGaris(page);
    });

    await Then('the road is narrower (51 px on this screen) and every 2nd road celebrates', async () => {
      await expect.poll(async () => (await garisState(page)).width, { timeout: 5000 }).toBe(51);
      expect((await garisState(page)).celebrateEvery).toBe(2);
    });
  });
});
