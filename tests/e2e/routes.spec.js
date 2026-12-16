import { test, expect } from '@playwright/test';

const Given = test.step;
const When = test.step;
const Then = test.step;

// The games speak (TTS + audio clips). Stub both so headless runs stay silent
// and deterministic (same approach as cari.spec.js).
function stubSpeech() {
  window.__spoken = [];
  const fakeSynth = {
    speaking: false,
    pending: false,
    paused: false,
    getVoices: () => [],
    cancel: () => {},
    resume: () => {},
    speak: (u) => {
      window.__spoken.push(u.text);
      if (typeof u.onend === 'function') u.onend();
    },
  };
  Object.defineProperty(window, 'speechSynthesis', { value: fakeSynth, configurable: true });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', {
    value: function (text) { this.text = text; },
    configurable: true,
  });
  HTMLMediaElement.prototype.play = function () {
    return Promise.resolve();
  };
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(stubSpeech);
});

test.describe('Game URLs', () => {
  test('picking a game from the Game Picker puts that game in the URL', async ({ page }) => {
    await Given('the Game Picker is open', async () => {
      await page.goto('/');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, { timeout: 20000 }); // Fresh contexts seed IndexedDB while other workers load
      await expect(page.locator('#gamePicker')).toBeVisible();
    });

    await When('the child picks TepuQ Cari', async () => {
      await page.locator('#btnGameCari').click({ force: true });
    });

    await Then('the URL is /tepuq/cari and the game is playing', async () => {
      await expect(page.locator('#cariStage')).toBeVisible();
      await expect(page).toHaveURL(/\/tepuq\/cari$/);
    });
  });

  test('opening a game URL directly starts that game and a refresh keeps it', async ({ page }) => {
    await Given('TepuQ Cari is opened by its URL /tepuq/cari', async () => {
      await page.goto('/tepuq/cari');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, { timeout: 20000 }); // Fresh contexts seed IndexedDB while other workers load
      await expect(page.locator('#cariStage')).toBeVisible();
      await expect(page.locator('#gamePicker')).toHaveClass(/hidden/);
    });

    await When('the page is refreshed', async () => {
      await page.reload();
    });

    await Then('TepuQ Cari is still playing, not the Game Picker', async () => {
      await expect(page.locator('#cariStage')).toBeVisible();
      await expect(page.locator('#gamePicker')).toHaveClass(/hidden/);
      await expect(page).toHaveURL(/\/tepuq\/cari$/);
      // The photo board loads its starter photos from the deep-linked page too.
      await expect(page.locator('#cariStage img').first()).toBeVisible();
    });
  });

  test('every stage game opens straight from its URL', async ({ page }) => {
    const games = [
      ['/tepuq/kata', '#kataStage', true],
      ['/tepuq/pasang', '#pasangStage', true],
      ['/tepuq/balon', '#balonStage', true],
      ['/tepuq/hitung', '#hitungStage', true],
      ['/tepuq/musik', '#musikStage', false], // a xylophone: no photos
      ['/tepuq/taruh', '#taruhStage', true], // photos from the shared library
      ['/tepuq/tubuh', '#tubuhStage', false], // a mascot: no photos
      ['/tepuq/suara', '#suaraStage', true], // photos from the built-in sound pack
      ['/tepuq/garis', '#garisStage', false], // roads and a car: no photos
      ['/tepuq/bentuk', '#bentukStage', false], // shapes and holes: no photos
      ['/tepuq/lari', '#lariStage', false], // 3D canvas, no <img> photos
    ];

    for (const [url, stage, showsPhotos] of games) {
      await When(`the shell is opened on ${url}`, async () => {
        await page.goto(url);
        await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, { timeout: 20000 }); // Fresh contexts seed IndexedDB while other workers load
      });

      await Then(`${stage} is playing without the Game Picker`, async () => {
        await expect(page.locator(stage)).toBeVisible();
        await expect(page.locator('#gamePicker')).toHaveClass(/hidden/);
      });

      if (showsPhotos) {
        await Then(`${stage} shows the shared library photos`, async () => {
          await expect(page.locator(`${stage} img`).first()).toBeVisible();
        });
      }
    }
  });

  test('TepuQ Bebas opens from its URL and a key shows a card', async ({ page }) => {
    await Given('TepuQ Bebas is opened by its URL /tepuq/bebas', async () => {
      await page.goto('/tepuq/bebas');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, { timeout: 20000 }); // Fresh contexts seed IndexedDB while other workers load
      await expect(page.locator('#gamePicker')).toHaveClass(/hidden/);
    });

    await When('a key is pressed', async () => {
      await page.keyboard.press('a');
    });

    await Then('a photo card appears', async () => {
      await expect(page.locator('.card-pop img')).toBeVisible();
    });
  });

  test('TepuQ Target opens from its URL and shows a card by itself', async ({ page }) => {
    await Given('TepuQ Target is opened by its URL /tepuq/target', async () => {
      await page.goto('/tepuq/target');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, { timeout: 20000 }); // Fresh contexts seed IndexedDB while other workers load
      await expect(page.locator('#gamePicker')).toHaveClass(/hidden/);
    });

    await Then('the first target card appears on its own', async () => {
      await expect(page.locator('.card-pop img')).toBeVisible();
    });
  });

  test('the in-game back button returns to the Game Picker URL "/"', async ({ page }) => {
    await Given('TepuQ Cari is playing from its URL', async () => {
      await page.goto('/tepuq/cari');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, { timeout: 20000 }); // Fresh contexts seed IndexedDB while other workers load
      await expect(page.locator('#cariStage')).toBeVisible();
    });

    await When('the child taps the back button', async () => {
      await page.locator('#cariStage .cari-back-btn').click({ force: true });
    });

    await Then('the Game Picker is visible at "/"', async () => {
      await expect(page.locator('#gamePicker')).toBeVisible();
      await expect(page).toHaveURL(/\/$/);
    });
  });

  test('browser back returns from the game to the picker and forward returns to the game', async ({ page }) => {
    await Given('TepuQ Cari is started from the Game Picker', async () => {
      await page.goto('/');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, { timeout: 20000 }); // Fresh contexts seed IndexedDB while other workers load
      await expect(page.locator('#gamePicker')).toBeVisible();
      await page.locator('#btnGameCari').click({ force: true });
      await expect(page.locator('#cariStage')).toBeVisible();
    });

    await When('the browser goes back', async () => {
      await page.goBack();
    });

    await Then('the Game Picker is visible again at "/"', async () => {
      await expect(page.locator('#gamePicker')).toBeVisible();
      await expect(page).toHaveURL(/\/$/);
    });

    await When('the browser goes forward', async () => {
      await page.goForward();
    });

    await Then('TepuQ Cari is playing again at /tepuq/cari', async () => {
      await expect(page.locator('#cariStage')).toBeVisible();
      await expect(page).toHaveURL(/\/tepuq\/cari$/);
    });
  });

  test('an unknown path shows the Game Picker at "/"', async ({ page }) => {
    await When('an unknown path is opened', async () => {
      await page.goto('/tepuq/bukan-game');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, { timeout: 20000 }); // Fresh contexts seed IndexedDB while other workers load
    });

    await Then('the Game Picker is visible and the URL is folded back to "/"', async () => {
      await expect(page.locator('#gamePicker')).toBeVisible();
      await expect(page).toHaveURL(/\/$/);
    });
  });
});
