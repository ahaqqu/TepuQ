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
  // Game sounds are WebAudio notes and bundled .mp3 clips, so record every
  // play() call (with its src) instead.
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

// Lift a finger at a point: a part is found where the finger lifts.
async function liftAt(page, x, y) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.up();
}

// The body parts the mascot carries (src/tubuh-game/game-state.js).
const BODY_PARTS = [
  'mata', 'hidung', 'mulut', 'telinga', 'tangan',
  'kaki', 'rambut', 'perut', 'lutut', 'pipi',
];

// "hidung" → "Hidung", the name the voice says for a part.
const partName = (id) => id.charAt(0).toUpperCase() + id.slice(1);

// Open TepuQ Tubuh from the Game Picker and wait for the mascot.
async function openTubuh(page) {
  await page.goto('/');
  await page.evaluate(() => { sessionStorage.clear(); });
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
  await expect(page.locator('#gamePicker')).toBeVisible();
  await page.locator('#btnGameTubuh').click({ force: true });
  await expect(page.locator('#tubuhStage')).toBeVisible();
  await expect(page.locator('#tubuhStage .tb-part').first()).toBeVisible();
}

// The game's state mirror (exposed for tests by src/tubuh-game/index.js).
const tubuhState = (page) => page.evaluate(() => {
  const s = window.__tubuhState;
  return s && {
    phase: s.phase, bagCount: s.bagCount, asked: s.asked, finds: s.finds,
    findsSinceMilestone: s.findsSinceMilestone, misses: s.misses, hint: s.hint,
    parts: s.settings.parts,
  };
});

// Wait until a question is on screen and lifts may count.
async function waitForAsk(page) {
  await expect.poll(async () => (await tubuhState(page))?.phase, { timeout: 15000 }).toBe('playing');
  await expect(page.locator('#tubuhStage')).toHaveAttribute('data-phase', 'playing');
}

// The centre of the asked part's touch target (paired parts have two groups;
// either hit shape's centre resolves to the part).
async function askedHitCentre(page) {
  const asked = (await tubuhState(page)).asked;
  return centreOf(page.locator(`#tubuhStage .tb-part[data-part="${asked}"] .tb-hit`).first());
}

// Lift a finger on the part that is asked for now.
async function liftOnAsked(page) {
  const c = await askedHitCentre(page);
  await liftAt(page, c.x, c.y);
}

// Lift a finger on a part that was NOT asked for. 'kaki' joins the questions
// only after six finds, so at the start of a game it is never the asked part.
async function liftOnKaki(page) {
  const c = await centreOf(page.locator('#tubuhStage .tb-part[data-part="kaki"] .tb-hit').first());
  await liftAt(page, c.x, c.y);
}

// How often a line has been spoken so far.
const spokenCount = (page, line) => page.evaluate(
  (spoken) => window.__spoken.filter((t) => t === spoken).length,
  line
);

// A point on the stage that is on no body part and on no button.
async function emptyStagePoint(page) {
  return page.evaluate(() => {
    const h = window.innerHeight;
    const w = window.innerWidth;
    for (let y = h - 8; y > 80; y -= 10) {
      for (let x = 8; x < w; x += 10) {
        const el = document.elementFromPoint(x, y);
        if (el && el.closest('#tubuhStage') && !el.closest('[data-part]') && !el.closest('button')) return { x, y };
      }
    }
    return { x: w - 6, y: h - 6 };
  });
}

// The asked part's groups all carry `cls` (paired parts have two groups).
async function expectPartClasses(page, partId, cls) {
  const groups = await page.locator(`#tubuhStage .tb-part[data-part="${partId}"]`).count();
  await expect(page.locator(`#tubuhStage .tb-part[data-part="${partId}"].${cls}`)).toHaveCount(groups);
}

test.describe('TepuQ Tubuh', () => {
  test('the Game Picker lists TepuQ Tubuh after TepuQ Target and before TepuQ Cari', async ({ page }) => {
    await Given('the game is opened', async () => {
      await page.goto('/');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
    });

    await Then('TepuQ Tubuh sits after TepuQ Target and before TepuQ Cari', async () => {
      const ids = await page
        .locator('#gamePicker .mode-btn')
        .evaluateAll((els) => els.map((e) => e.id));
      // Relative order only, so adding more games to the picker stays valid.
      // The picker is ordered easy -> difficult; finding one body part is the
      // 24-month check, a step up from tapping but a smaller search than Cari.
      expect(ids.indexOf('btnGameTubuh')).toBeGreaterThan(ids.indexOf('btnGameTarget'));
      expect(ids.indexOf('btnGameTubuh')).toBeLessThan(ids.indexOf('btnGameCari'));
    });
  });

  test('the mascot is shown with all ten body parts and a part is asked for', async ({ page }) => {
    await Given('the browser records every spoken utterance', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TepuQ Tubuh is opened', async () => {
      await openTubuh(page);
      await waitForAsk(page);
    });

    await Then('the mascot carries all ten body parts', async () => {
      const parts = await page
        .locator('#tubuhStage .tb-part')
        .evaluateAll((els) => [...new Set(els.map((e) => e.dataset.part))]);
      expect(parts).toHaveLength(10);
      expect([...parts].sort()).toEqual([...BODY_PARTS].sort());
    });

    await Then('the question "Mana <part>?" is the last thing the voice said', async () => {
      const state = await tubuhState(page);
      expect(BODY_PARTS).toContain(state.asked);
      await expect.poll(
        () => page.evaluate(() => window.__spoken[window.__spoken.length - 1]),
        { timeout: 5000 }
      ).toBe(`Mana ${state.asked}?`);
    });
  });

  test('a lift on the asked part finds it: it reacts, it is celebrated, and the next part is asked', async ({ page }) => {
    let asked = null;
    let foundLine = '';

    await Given('the browser records every spoken utterance', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TepuQ Tubuh is opened', async () => {
      await openTubuh(page);
      await waitForAsk(page);
      asked = (await tubuhState(page)).asked;
      foundLine = `${partName(asked)}! Hebat!`;
    });

    await When('the child lifts a finger on the asked part', async () => {
      await liftOnAsked(page);
    });

    await Then('the part reacts and is counted', async () => {
      await expect.poll(async () => (await tubuhState(page)).finds, { timeout: 5000 }).toBe(1);
      await expectPartClasses(page, asked, 'tb-react');
    });

    await Then('the voice celebrates with "<Name>! Hebat!"', async () => {
      await expect.poll(() => spokenCount(page, foundLine), { timeout: 5000 }).toBeGreaterThanOrEqual(1);
    });

    await Then('within ten seconds the next part is asked for — out loud', async () => {
      // The next question comes two seconds after the find. nextAsk() runs
      // before the phase flips, so `asked` is final once it is 'playing' —
      // and a part is never asked for twice in a row.
      await expect.poll(async () => (await tubuhState(page)).phase, { timeout: 15000 }).toBe('playing');
      const state = await tubuhState(page);
      expect(state.finds).toBe(1);
      expect(BODY_PARTS).toContain(state.asked);
      expect(state.asked).not.toBe(asked);
      // A question the child never hears cannot be answered, so every
      // question is spoken when it comes.
      const question = `Mana ${partName(state.asked).toLowerCase()}?`;
      await expect.poll(() => spokenCount(page, question), { timeout: 5000 }).toBeGreaterThanOrEqual(1);
    });
  });

  test('a lift on another part only makes it react and names it — nothing is lost', async ({ page }) => {
    let asked = null;
    let question = '';

    await Given('the browser records every spoken utterance', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TepuQ Tubuh is opened', async () => {
      await openTubuh(page);
      await waitForAsk(page);
      asked = (await tubuhState(page)).asked;
      question = `Mana ${asked}?`;
    });

    await When('the child lifts a finger on another part (a foot)', async () => {
      await liftOnKaki(page);
    });

    await Then('the foot reacts and the voice names it, but nothing is counted', async () => {
      const state = await tubuhState(page);
      expect(state.finds).toBe(0);
      expect(state.misses).toBe(1);
      expect(state.asked).toBe(asked);
      expect(state.phase).toBe('playing');
      await expectPartClasses(page, 'kaki', 'tb-react');
      await expect.poll(() => spokenCount(page, 'Kaki.'), { timeout: 5000 }).toBeGreaterThanOrEqual(1);
    });

    await Then('the question is asked again', async () => {
      await expect.poll(() => spokenCount(page, question), { timeout: 8000 }).toBeGreaterThanOrEqual(2);
    });
  });

  test('a lift on empty space does nothing', async ({ page }) => {
    let point = null;

    await Given('TepuQ Tubuh is opened', async () => {
      await openTubuh(page);
      await waitForAsk(page);
    });

    await When('the child lifts a finger on empty space', async () => {
      point = await emptyStagePoint(page);
      await liftAt(page, point.x, point.y);
    });

    await Then('nothing is counted and the question stays the same', async () => {
      const state = await tubuhState(page);
      expect(state.finds).toBe(0);
      expect(state.misses).toBe(0);
      expect(state.phase).toBe('playing');
    });
  });

  test('a finger that slides from empty space onto the asked part finds it', async ({ page }) => {
    let asked = null;

    await Given('TepuQ Tubuh is opened', async () => {
      await openTubuh(page);
      await waitForAsk(page);
      asked = (await tubuhState(page)).asked;
    });

    await When('a finger presses below the part, slides onto it and lifts there', async () => {
      const to = await askedHitCentre(page);
      await page.mouse.move(to.x, to.y + 30);
      await page.mouse.down();
      await page.mouse.move(to.x, to.y, { steps: 6 });
      await page.mouse.up();
    });

    await Then('the part is found where the finger lifted', async () => {
      await expect.poll(async () => (await tubuhState(page)).finds, { timeout: 5000 }).toBe(1);
      await expectPartClasses(page, asked, 'tb-react');
    });
  });

  test('while another finger is already touching, a finger lifting on the asked part counts nothing', async ({ page }) => {
    await Given('TepuQ Tubuh is opened', async () => {
      await openTubuh(page);
      await waitForAsk(page);
    });

    await When('one finger rests on empty space and a second finger lands on the asked part and lifts there', async () => {
      const from = await emptyStagePoint(page);
      const to = await askedHitCentre(page);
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
        const stage = document.getElementById('tubuhStage');
        stage.dispatchEvent(event('pointerdown', from.x, from.y, 11)); // a finger rests on empty space
        stage.dispatchEvent(event('pointerdown', to.x, to.y, 12));     // a second finger lands on the part
        stage.dispatchEvent(event('pointerup', to.x, to.y, 12));       // ...and lifts on the part
      }, { from, to });
    });

    await Then('the lift on the part counts nothing', async () => {
      const state = await tubuhState(page);
      expect(state.finds).toBe(0);
      expect(state.misses).toBe(0);
    });

    await When('the resting finger lifts too, and a fresh single finger lifts on the part', async () => {
      await page.evaluate(() => {
        const stage = document.getElementById('tubuhStage');
        stage.dispatchEvent(new PointerEvent('pointerup', {
          bubbles: true, cancelable: true, composed: true,
          pointerId: 11, pointerType: 'touch', isPrimary: true, buttons: 1,
          clientX: 10, clientY: 10,
        }));
      });
      await liftOnAsked(page);
    });

    await Then('that fresh single-finger lift finds the part', async () => {
      await expect.poll(async () => (await tubuhState(page)).finds, { timeout: 5000 }).toBe(1);
    });
  });

  test('after two lifts on other parts the asked part starts pulsing, and the speaker says the question again', async ({ page }) => {
    let asked = null;
    let question = '';

    await Given('the browser records every spoken utterance', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TepuQ Tubuh is opened', async () => {
      await openTubuh(page);
      await waitForAsk(page);
      asked = (await tubuhState(page)).asked;
      question = `Mana ${asked}?`;
    });

    await When('the child lifts a finger on another part twice', async () => {
      await liftOnKaki(page);
      await liftOnKaki(page);
    });

    await Then('the asked part starts pulsing', async () => {
      await expect.poll(async () => (await tubuhState(page)).misses, { timeout: 5000 }).toBe(2);
      await expect.poll(async () => (await tubuhState(page)).hint, { timeout: 5000 }).toBe(true);
      await expectPartClasses(page, asked, 'tb-hint');
    });

    await When('the child taps the speaker button', async () => {
      await page.locator('#tubuhStage .pk-replay').click();
    });

    await Then('the question is spoken again', async () => {
      await expect.poll(() => spokenCount(page, question), { timeout: 8000 }).toBeGreaterThanOrEqual(4);
    });
  });

  test('every 5th part found shows the big celebration and then play continues', async ({ page }) => {
    await Given('the browser records speech and audio, firing speech end events', async () => {
      await page.addInitScript(stubSpeech, true);
    });

    await Given('TepuQ Tubuh is opened', async () => {
      await openTubuh(page);
    });

    await When('the child finds five parts, one lift each', async () => {
      for (let i = 0; i < 5; i += 1) {
        await waitForAsk(page);
        await liftOnAsked(page);
      }
    });

    await Then('the fifth find shows the celebration "Kamu hebat!"', async () => {
      await expect.poll(async () => (await tubuhState(page)).phase, { timeout: 15000 }).toBe('milestone');
      await expect(page.locator('#tubuhStage .pk-celebration')).toBeVisible();
      await expect(page.locator('#tubuhStage .pk-celebration__line')).toHaveText('Kamu hebat!');
      await expect.poll(
        () => page.evaluate(() => window.__spoken.includes('Kamu hebat!')),
        { timeout: 8000 }
      ).toBe(true);
      await expect.poll(
        () => page.evaluate(() => window.__plays.some((p) => p.includes('victory-fanfare.mp3'))),
        { timeout: 8000 }
      ).toBe(true);
    });

    await Then('after the pause play continues with the count restarted', async () => {
      await expect.poll(async () => (await tubuhState(page)).phase, { timeout: 18000 }).toBe('playing');
      const state = await tubuhState(page);
      expect(state.finds).toBe(5);
      expect(state.findsSinceMilestone).toBe(0);
    });
  });

  test('the questions grow by themselves: five parts at first, eight after six finds', async ({ page }) => {
    await Given('TepuQ Tubuh is opened', async () => {
      await openTubuh(page);
      await waitForAsk(page);
    });

    await Then('the question rotation holds five parts', async () => {
      await expect.poll(async () => (await tubuhState(page)).bagCount, { timeout: 5000 }).toBe(5);
    });

    await When('the child finds six parts, one lift each', async () => {
      for (let i = 0; i < 6; i += 1) {
        await waitForAsk(page);
        await liftOnAsked(page);
      }
      await expect.poll(async () => (await tubuhState(page)).finds, { timeout: 15000 }).toBe(6);
    });

    await Then('three more parts join: the rotation holds eight', async () => {
      await expect.poll(async () => (await tubuhState(page)).bagCount, { timeout: 15000 }).toBe(8);
    });
  });

  test('the parent chooses how many parts are asked for', async ({ page }) => {
    await Given('the parent sets "Jumlah bagian" to 5', async () => {
      await page.goto('/?mode=admin');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
      await page.locator('#editorTabs .tab[data-editortab="tubuh-settings"]').click({ force: true });
      await page.locator('#setTubuhParts').selectOption('5');
      await page.locator('#btnSaveTubuhSettings').click({ force: true });
      await expect(page.locator('text=Pengaturan TepuQ Tubuh disimpan')).toBeVisible();
    });

    await Given('TepuQ Tubuh is opened', async () => {
      await openTubuh(page);
      await waitForAsk(page);
    });

    await Then('the game asks for five parts only', async () => {
      expect((await tubuhState(page)).parts).toBe(5);
      await expect.poll(async () => (await tubuhState(page)).bagCount, { timeout: 5000 }).toBe(5);
    });
  });

  test('the back button returns to the Game Picker', async ({ page }) => {
    await Given('TepuQ Tubuh is opened', async () => {
      await openTubuh(page);
    });

    await When('the child taps the back button', async () => {
      await page.locator('#tubuhStage .pk-back-btn').click({ force: true });
    });

    await Then('the Game Picker is visible, the stage is hidden and the game is gone', async () => {
      await expect(page.locator('#gamePicker')).toBeVisible();
      await expect(page.locator('#tubuhStage')).toHaveClass(/hidden/);
      expect(new URL(page.url()).pathname).toBe('/');
      expect(await page.evaluate(() => window.__tubuhState)).toBeNull();
    });
  });
});

test.describe('TepuQ Tubuh on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('a real touch on the asked part finds it', async ({ page }) => {
    let asked = null;
    let foundLine = '';

    await Given('the browser records every spoken utterance', async () => {
      await page.addInitScript(stubSpeech, false);
    });

    await Given('TepuQ Tubuh is opened on a phone-sized touchscreen', async () => {
      await openTubuh(page);
      await waitForAsk(page);
      asked = (await tubuhState(page)).asked;
      foundLine = `${partName(asked)}! Hebat!`;
    });

    await When('the child touches the asked part', async () => {
      await page.locator(`#tubuhStage .tb-part[data-part="${asked}"] .tb-hit`).first().tap();
    });

    await Then('the touch finds the part and it is celebrated', async () => {
      await expect.poll(async () => (await tubuhState(page)).finds, { timeout: 5000 }).toBe(1);
      await expect.poll(
        () => page.evaluate((line) => window.__spoken.includes(line), foundLine),
        { timeout: 5000 }
      ).toBe(true);
    });
  });

  test('while another finger is already touching, a touch on the asked part counts nothing', async ({ page }) => {
    let asked = null;

    await Given('TepuQ Tubuh is opened on a phone-sized touchscreen', async () => {
      await openTubuh(page);
      await waitForAsk(page);
      asked = (await tubuhState(page)).asked;
    });

    await When('one finger rests on empty space and a second finger touches the asked part and lifts there', async () => {
      const from = await emptyStagePoint(page);
      const to = await askedHitCentre(page);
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
        const stage = document.getElementById('tubuhStage');
        stage.dispatchEvent(event('pointerdown', from.x, from.y, 11)); // a finger rests on empty space
        stage.dispatchEvent(event('pointerdown', to.x, to.y, 12));     // a second finger lands on the part
        stage.dispatchEvent(event('pointerup', to.x, to.y, 12));       // ...and lifts on the part
      }, { from, to });
    });

    await Then('the touch counts nothing', async () => {
      const state = await tubuhState(page);
      expect(state.finds).toBe(0);
      expect(state.misses).toBe(0);
    });

    await When('the resting finger lifts and the child taps the part with one finger', async () => {
      await page.evaluate(() => {
        const stage = document.getElementById('tubuhStage');
        stage.dispatchEvent(new PointerEvent('pointerup', {
          bubbles: true, cancelable: true, composed: true,
          pointerId: 11, pointerType: 'touch', isPrimary: true, buttons: 1,
          clientX: 10, clientY: 10,
        }));
      });
      await page.locator(`#tubuhStage .tb-part[data-part="${asked}"] .tb-hit`).first().tap();
    });

    await Then('the single-finger tap finds the part', async () => {
      await expect.poll(async () => (await tubuhState(page)).finds, { timeout: 5000 }).toBe(1);
    });
  });
});
