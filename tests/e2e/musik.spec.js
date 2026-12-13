import { test, expect } from '@playwright/test';

const Given = test.step;
const When = test.step;
const Then = test.step;

// A milestone pause alone is 10s, so these tests easily cross the default 30s
// budget (same as balon.spec.js).
test.describe.configure({ timeout: 90000 });

// Stub speech + audio clips (same as balon.spec.js) AND the WebAudio tones
// TepuQ Musik plays: every frequency set on an oscillator is recorded, in
// order. Installed with page.addInitScript(stubSpeechAndTones, true|false).
function stubSpeechAndTones(fireOnEnd) {
  window.__spoken = [];
  window.__plays = [];
  window.__notes = [];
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
  // The celebration sounds are bundled .mp3 clips played through <audio>
  // elements, so record every play() call (with its src) instead.
  HTMLMediaElement.prototype.play = function () {
    window.__plays.push(String(this.src));
    return Promise.resolve();
  };
  // The xylophone itself is WebAudio (src/play-kit/tones.js): fake the
  // AudioContext so playNote() runs and records each frequency it sets.
  const ctx = {
    currentTime: 0,
    state: 'running',
    destination: {},
    resume() { return Promise.resolve(); },
    createOscillator() {
      const frequency = { setValueAtTime() {} };
      Object.defineProperty(frequency, 'value', {
        get() { return this.freq; },
        set(v) { this.freq = v; window.__notes.push(v); },
      });
      return { type: 'sine', frequency, connect() {}, start() {}, stop() {} };
    },
    createGain() {
      return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} };
    },
  };
  class FakeAudioContext { constructor() { return ctx; } }
  window.AudioContext = FakeAudioContext;
  window.webkitAudioContext = FakeAudioContext;
}

const BOOTED = { timeout: 20000 }; // Fresh contexts seed IndexedDB while other workers load

// The centre of an element's bounding box.
async function centreOf(locator) {
  const b = await locator.boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

const FREQ = { do: 523.25, re: 587.33, mi: 659.25, sol: 783.99, la: 880 };

// Every note sounded (each playNote records two frequencies: f and 3f).
const notesPlayed = (page) => page.evaluate(() => window.__notes.filter((_, i) => i % 2 === 0));

// The game's state mirror (exposed for tests by src/musik-game/index.js).
const musikState = (page) => page.evaluate(() => {
  const s = window.__musikState;
  return s && {
    phase: s.phase, tune: [...s.tune], progress: s.progress, solved: s.solved,
    successes: s.successes, hint: s.hint, played: [...s.played],
  };
});

// Open TepuQ Musik from the Game Picker and wait for the xylophone.
async function openMusik(page) {
  await page.goto('/');
  await page.evaluate(() => { sessionStorage.clear(); });
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
  await expect(page.locator('#gamePicker')).toBeVisible();
  await page.locator('#btnGameMusik').click({ force: true });
  await expect(page.locator('#musikStage .musik-bar')).toHaveCount(5);
}

// Wait until the tune has played and it is the child's turn.
async function waitForEcho(page, timeout = 20000) {
  await expect.poll(async () => (await musikState(page))?.phase, { timeout }).toBe('echo');
  await expect(page.locator('#musikStage')).toHaveAttribute('data-phase', 'echo');
}

// Touch a bar the way a finger does: a bar answers on pointer-DOWN.
async function touchBar(page, barId) {
  const p = await centreOf(page.locator(`#musikStage .musik-bar[data-bar="${barId}"]`));
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.up();
}

// Echo the whole tune with real touches, one per note, in order.
async function echoTune(page) {
  await waitForEcho(page);
  for (;;) {
    const before = await musikState(page);
    if (before.phase !== 'echo') return;
    await touchBar(page, before.tune[before.progress]);
    await expect.poll(async () => {
      const now = await musikState(page);
      return now.phase !== 'echo' || now.progress !== before.progress;
    }, { timeout: 5000 }).toBe(true);
  }
}

// Change a TepuQ Musik parent setting on the admin page.
async function openMusikSettings(page) {
  await page.goto('/?mode=admin');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
  await page.locator('#editorTabs .tab[data-editortab="musik-settings"]').click({ force: true });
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

test.describe('TepuQ Musik', () => {
  test('the Game Picker lists TepuQ Musik after TepuQ Hitung and before TepuQ Tembak', async ({ page }) => {
    await Given('the game is opened', async () => {
      await page.goto('/');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
    });

    await Then('TepuQ Musik sits after TepuQ Hitung and before TepuQ Tembak', async () => {
      const ids = await page
        .locator('#gamePicker .mode-btn')
        .evaluateAll((els) => els.map((e) => e.id));
      // Relative order only, so adding more games to the picker stays valid.
      expect(ids.indexOf('btnGameMusik')).toBeGreaterThan(ids.indexOf('btnGameHitung'));
      expect(ids.indexOf('btnGameMusik')).toBeLessThan(ids.indexOf('btnGameTembak'));
    });
  });

  test('five rainbow bars play a two-note tune and then it is the child\'s turn', async ({ page }) => {
    await Given('the browser records every spoken utterance, audio clip and tone', async () => {
      await page.addInitScript(stubSpeechAndTones, false);
    });

    await Given('TepuQ Musik is opened', async () => {
      await openMusik(page);
    });

    await Then('the five bars are the pentatonic do re mi sol la', async () => {
      const barIds = await page
        .locator('#musikStage .musik-bar')
        .evaluateAll((els) => els.map((e) => e.dataset.bar));
      expect(barIds).toEqual(['do', 're', 'mi', 'sol', 'la']);
    });

    await Then('the TTS invites the child to make music', async () => {
      await expect.poll(
        () => page.evaluate(() => window.__spoken.includes('Ayo main musik!')),
        { timeout: 5000 }
      ).toBe(true);
    });

    await When('the tune has played to the end', async () => {
      await waitForEcho(page);
    });

    await Then('the tune has two notes and the game sounded exactly those bars', async () => {
      const state = await musikState(page);
      expect(state.tune).toHaveLength(2);
      expect(state.played).toEqual(state.tune);
      expect(await notesPlayed(page)).toEqual(state.tune.map((bar) => FREQ[bar]));
    });

    await Then('the TTS hands the turn to the child', async () => {
      await expect.poll(
        () => page.evaluate(() => window.__spoken.includes('Giliran kamu!')),
        { timeout: 5000 }
      ).toBe(true);
    });
  });

  test('touching a bar sounds its note at once', async ({ page }) => {
    await Given('the browser records every spoken utterance, audio clip and tone', async () => {
      await page.addInitScript(stubSpeechAndTones, false);
    });

    await Given('TepuQ Musik is opened', async () => {
      await openMusik(page);
    });

    await When('the child presses the mi bar and holds it down', async () => {
      const p = await centreOf(page.locator('#musikStage .musik-bar[data-bar="mi"]'));
      await page.mouse.move(p.x, p.y);
      await page.mouse.down();
    });

    await Then('the bar lights up and its note rings immediately', async () => {
      await expect(page.locator('#musikStage .musik-bar[data-bar="mi"]')).toHaveClass(/musik-bar--lit/);
      await expect.poll(async () => {
        const notes = await notesPlayed(page);
        return notes[notes.length - 1];
      }, { timeout: 5000 }).toBe(FREQ.mi);
    });

    await When('the finger lifts again', async () => {
      await page.mouse.up();
    });

    await Then('the touch was free play: the tune is still being listened to', async () => {
      expect((await musikState(page)).phase).toBe('listen');
    });
  });

  test('echoing the tune solves it, the voice says "Hebat!" and the next tune plays', async ({ page }) => {
    await Given('the browser records every spoken utterance, audio clip and tone', async () => {
      await page.addInitScript(stubSpeechAndTones, false);
    });

    await Given('TepuQ Musik is opened', async () => {
      await openMusik(page);
    });

    await When('the child echoes the tune bar by bar', async () => {
      await echoTune(page);
    });

    await Then('the voice praises the child and the tune counts as solved', async () => {
      await expect.poll(
        () => page.evaluate(() => window.__spoken.includes('Hebat!')),
        { timeout: 8000 }
      ).toBe(true);
      await expect.poll(async () => (await musikState(page)).solved, { timeout: 5000 }).toBe(1);
    });

    await Then('the next tune is played', async () => {
      await waitForEcho(page);
      const state = await musikState(page);
      expect(state.solved).toBe(1);
      expect(state.tune).toHaveLength(2);
    });
  });

  test('a wrong bar is never punished: the tune plays again and the next bar to touch glows', async ({ page }) => {
    let first = null;

    await Given('the browser records every spoken utterance, audio clip and tone', async () => {
      await page.addInitScript(stubSpeechAndTones, false);
    });

    await Given('TepuQ Musik is opened and the first tune has played', async () => {
      await openMusik(page);
      await waitForEcho(page);
      first = (await musikState(page)).tune[0];
    });

    await When('the child touches a bar that is not the one to touch', async () => {
      const wrong = first === 'do' ? 're' : 'do';
      await touchBar(page, wrong);
    });

    await Then('the voice asks to listen again and the tune replays', async () => {
      await expect.poll(
        () => page.evaluate(() => window.__spoken.includes('Dengar lagi, ya!')),
        { timeout: 5000 }
      ).toBe(true);
      await expect.poll(
        () => page.locator('#musikStage').getAttribute('data-phase'),
        { timeout: 5000 }
      ).toBe('listen');
    });

    await Then('after the replay it is the child\'s turn again and the right bar glows', async () => {
      await waitForEcho(page);
      expect((await musikState(page)).hint).toBe(true);
      await expect(page.locator('#musikStage .musik-bar--hint')).toHaveCount(1);
      await expect(page.locator('#musikStage .musik-bar--hint')).toHaveAttribute('data-bar', first);
    });

    await When('the child echoes the tune, starting with the glowing bar', async () => {
      await echoTune(page);
    });

    await Then('the tune counts as solved', async () => {
      expect((await musikState(page)).solved).toBe(1);
    });
  });

  test('after a while without progress the next bar to touch glows', async ({ page }) => {
    await Given('the browser records every spoken utterance, audio clip and tone', async () => {
      await page.addInitScript(stubSpeechAndTones, false);
    });

    await Given('TepuQ Musik is opened and it is the child\'s turn', async () => {
      await openMusik(page);
      await waitForEcho(page);
    });

    await Then('after a while of waiting the first bar to touch glows', async () => {
      const first = (await musikState(page)).tune[0];
      await expect.poll(
        () => page.evaluate(() => document.querySelector('#musikStage .musik-bar--hint')?.dataset.bar ?? null),
        { timeout: 15000 }
      ).toBe(first);
      expect((await musikState(page)).hint).toBe(true);
    });
  });

  test('the speaker plays the tune again and the turn starts over', async ({ page }) => {
    await Given('the browser records every spoken utterance, audio clip and tone', async () => {
      await page.addInitScript(stubSpeechAndTones, false);
    });

    await Given('TepuQ Musik is opened and it is the child\'s turn', async () => {
      await openMusik(page);
      await waitForEcho(page);
    });

    await When('the child touches the first bar of the tune', async () => {
      const { tune } = await musikState(page);
      await touchBar(page, tune[0]);
      await expect.poll(async () => (await musikState(page)).progress, { timeout: 5000 }).toBe(1);
    });

    await When('the child taps the speaker button', async () => {
      await page.locator('#musikStage .pk-replay').click({ force: true });
    });

    await Then('the voice says to listen again', async () => {
      await expect.poll(
        () => page.evaluate(() => window.__spoken.includes('Dengar ya…')),
        { timeout: 5000 }
      ).toBe(true);
    });

    await Then('the tune replays and the turn starts over with no hint', async () => {
      await waitForEcho(page);
      expect((await musikState(page)).progress).toBe(0);
      await expect(page.locator('#musikStage .musik-bar--hint')).toHaveCount(0);
    });
  });

  test('every 2nd solved tune shows the big celebration and then the next tune plays', async ({ page }) => {
    await Given('celebrateEvery is set to 2', async () => {
      // Must happen BEFORE the stub is installed or the game is opened.
      await openMusikSettings(page);
      await page.locator('#setMusikCelebrateEvery').fill('2');
      await page.locator('#btnSaveMusikSettings').click({ force: true });
      await expect(page.locator('text=Pengaturan TepuQ Musik disimpan')).toBeVisible();
    });

    await Given('the browser records speech, audio and tones, firing speech end events', async () => {
      await page.addInitScript(stubSpeechAndTones, true);
    });

    await Given('TepuQ Musik is opened', async () => {
      await openMusik(page);
    });

    await When('the child echoes two tunes', async () => {
      await echoTune(page);
      await waitForEcho(page);
      await echoTune(page);
    });

    await Then('the celebration shows "Kamu hebat!"', async () => {
      await expect(page.locator('#musikStage')).toHaveAttribute('data-phase', 'milestone');
      await expect(page.locator('#musikStage .pk-celebration')).toBeVisible();
      await expect(page.locator('#musikStage .pk-celebration__line')).toHaveText('Kamu hebat!');
      await expect.poll(
        () => page.evaluate(() => window.__spoken.includes('Kamu hebat!')),
        { timeout: 8000 }
      ).toBe(true);
      await expect.poll(
        () => page.evaluate(() => window.__plays.some((p) => p.includes('victory-fanfare.mp3'))),
        { timeout: 8000 }
      ).toBe(true);
    });

    await Then('after the pause the next tune plays from zero successes', async () => {
      await waitForEcho(page, 30000);
      await expect(page.locator('#musikStage .pk-celebration')).toBeHidden();
      const state = await musikState(page);
      expect(state.successes).toBe(0);
      expect(state.solved).toBe(2);
    });
  });

  test('the celebration names the child when the family is logged in', async ({ page }) => {
    await Given('the cloud sync endpoints are mocked', async () => {
      await mockLogin(page);
    });

    await Given('celebrateEvery is set to 2', async () => {
      await openMusikSettings(page);
      await page.locator('#setMusikCelebrateEvery').fill('2');
      await page.locator('#btnSaveMusikSettings').click({ force: true });
      await expect(page.locator('text=Pengaturan TepuQ Musik disimpan')).toBeVisible();
    });

    await Given('the browser records speech, audio and tones, firing speech end events', async () => {
      await page.addInitScript(stubSpeechAndTones, true);
    });

    await Given('the parent logs in as Qila on the main page', async () => {
      await loginAsQila(page);
    });

    await When('TepuQ Musik is opened and the child echoes two tunes', async () => {
      await openMusik(page);
      await echoTune(page);
      await waitForEcho(page);
      await echoTune(page);
    });

    await Then('the overlay names the logged-in child', async () => {
      await expect(page.locator('#musikStage .pk-celebration')).toBeVisible();
      await expect(page.locator('#musikStage .pk-celebration__line')).toHaveText('Kamu hebat, Qila!');
      await expect.poll(
        () => page.evaluate(() => window.__spoken.includes('Kamu hebat, Qila!')),
        { timeout: 8000 }
      ).toBe(true);
    });

    await Then('after the pause the next tune plays', async () => {
      await waitForEcho(page, 30000);
    });
  });

  test('the parent chooses how long a tune can grow', async ({ page }) => {
    await Given('the parent sets the longest tune to 3 notes', async () => {
      await openMusikSettings(page);
      await page.locator('#setMusikMaxNotes').selectOption('3');
      await page.locator('#btnSaveMusikSettings').click({ force: true });
      await expect(page.locator('text=Pengaturan TepuQ Musik disimpan')).toBeVisible();
    });

    await Given('TepuQ Musik is opened', async () => {
      await openMusik(page);
    });

    await Then('the first tune still has two notes', async () => {
      expect((await musikState(page)).tune).toHaveLength(2);
    });

    await When('the child echoes two tunes', async () => {
      await echoTune(page);
      await waitForEcho(page);
      await echoTune(page);
    });

    await Then('the third tune has three notes', async () => {
      await waitForEcho(page);
      expect((await musikState(page)).tune).toHaveLength(3);
    });

    await When('the parent resets TepuQ Musik settings to the defaults', async () => {
      await openMusikSettings(page);
      await page.locator('#btnResetMusikSettings').click({ force: true });
      await expect(page.locator('text=Pengaturan TepuQ Musik direset')).toBeVisible();
    });

    await Then('a new game plays two-note tunes again', async () => {
      await openMusik(page);
      await expect.poll(async () => (await musikState(page)).tune, { timeout: 5000 }).toHaveLength(2);
    });
  });

  test('the back button returns to the Game Picker', async ({ page }) => {
    await Given('TepuQ Musik is opened', async () => {
      await openMusik(page);
    });

    await When('the child taps the back button', async () => {
      await page.locator('#musikStage .pk-back-btn').click({ force: true });
    });

    await Then('the Game Picker is visible, the stage is hidden and the game is gone', async () => {
      await expect(page.locator('#gamePicker')).toBeVisible();
      await expect(page.locator('#musikStage')).toHaveClass(/hidden/);
      expect(await page.evaluate(() => window.__musikState)).toBeNull();
    });
  });
});

test.describe('TepuQ Musik on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('a real touch on each bar of the tune echoes it', async ({ page }) => {
    await Given('the browser records every spoken utterance, audio clip and tone', async () => {
      await page.addInitScript(stubSpeechAndTones, false);
    });

    await Given('TepuQ Musik is opened on a phone-sized touchscreen', async () => {
      await openMusik(page);
    });

    await When('the tune has played and the child taps each of its bars in order', async () => {
      await waitForEcho(page);
      const { tune } = await musikState(page);
      for (const bar of tune) {
        await page.locator(`#musikStage .musik-bar[data-bar="${bar}"]`).tap();
      }
    });

    await Then('the tune counts as solved and is celebrated', async () => {
      await expect.poll(async () => (await musikState(page)).solved, { timeout: 8000 }).toBe(1);
      await expect.poll(
        () => page.evaluate(() => window.__spoken.includes('Hebat!')),
        { timeout: 8000 }
      ).toBe(true);
    });
  });
});
