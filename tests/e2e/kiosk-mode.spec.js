import { test, expect } from '@playwright/test';

const Given = test.step;
const When = test.step;
const Then = test.step;

// Kiosk mode (src/kiosk-mode.js): the hard-to-exit way of playing. Every game
// that has it runs through the same code, and this spec runs the same checks
// against each of them, so their UX cannot drift apart. A game that joins
// kiosk mode adds one entry to KIOSK_GAMES.
const KIOSK_GAMES = [
  {
    name: 'TepuQ Bebas',
    button: '#btnGameBebas',
    playing: async (page) => {
      await page.keyboard.press('a');
      await expect(page.locator('.card-pop img')).toBeVisible();
    },
    gone: async (page) => {
      await expect(page.locator('.card-pop')).toHaveCount(0);
    },
  },
  {
    name: 'TepuQ Target',
    button: '#btnGameTarget',
    playing: async (page) => {
      await expect(page.locator('.card-pop.target-card')).toBeVisible({ timeout: 13000 });
    },
    gone: async (page) => {
      await expect(page.locator('.card-pop')).toHaveCount(0);
    },
  },
  {
    name: 'TepuQ Balon',
    button: '#btnGameBalon',
    playing: async (page) => {
      await expect(page.locator('#balonStage .balon')).toHaveCount(5);
    },
    gone: async (page) => {
      await expect(page.locator('#balonStage')).toHaveClass(/hidden/);
    },
  },
];

const BOOTED = { timeout: 20000 }; // Fresh contexts seed IndexedDB while other workers load

async function openPicker(page) {
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
  await expect(page.locator('#gamePicker')).toBeVisible();
}

async function startGame(page, game) {
  await page.locator(game.button).click({ force: true });
  await expect(page.locator('#gamePicker')).toHaveClass(/hidden/);
  await game.playing(page);
}

// The corner only takes touches while a game in kiosk mode listens to it.
const cornerTakesTouches = (page) => page
  .locator('#backTrigger')
  .evaluate((el) => getComputedStyle(el).pointerEvents);

async function cornerCentre(page) {
  const box = await page.locator('#backTrigger').boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

const gameIsPlaying = (page) => expect(page.locator('#gamePicker')).toHaveClass(/hidden/);

for (const game of KIOSK_GAMES) {
  test.describe(`${game.name} plays in kiosk mode`, () => {
    test('there is no menu button: a tap on the corner does nothing, a long press returns to the Game Picker', async ({ page }) => {
      await Given('the Game Picker is open', async () => {
        await openPicker(page);
      });

      await Then('the corner lets taps through while no game is playing', async () => {
        expect(await cornerTakesTouches(page)).toBe('none');
      });

      await When(`the child picks ${game.name}`, async () => {
        await startGame(page, game);
      });

      await Then('the game shows no menu button, and the corner takes touches', async () => {
        await expect(page.locator('button:visible', { hasText: /Menu/ })).toHaveCount(0);
        expect(await cornerTakesTouches(page)).toBe('auto');
      });

      await When('a finger taps the corner and lets go again at once', async () => {
        const { x, y } = await cornerCentre(page);
        await page.mouse.move(x, y);
        await page.mouse.down();
        // Held for 0.3 s of the 1.5 s the corner needs. That is a time, not a
        // DOM state: the corner must NOT react, so there is nothing to wait for.
        await page.waitForTimeout(300);
        await page.mouse.up();
      });

      await Then('the game keeps playing', async () => {
        await gameIsPlaying(page);
        await expect(page.locator('#backTrigger')).not.toHaveClass(/back-active/);
      });

      await When('a finger holds the corner down', async () => {
        const { x, y } = await cornerCentre(page);
        await page.mouse.move(x, y);
        await page.mouse.down();
        // The hold lasts 1.5 s; the Game Picker appearing is what proves it ended.
        await expect(page.locator('#gamePicker')).toBeVisible({ timeout: 4000 });
        await page.mouse.up();
      });

      await Then('the game is gone and the corner lets taps through again', async () => {
        await expect(page.locator('#gamePicker')).toBeVisible();
        await game.gone(page);
        expect(await cornerTakesTouches(page)).toBe('none');
      });
    });

    test('the Escape key returns to the Game Picker', async ({ page }) => {
      await Given(`${game.name} is playing`, async () => {
        await openPicker(page);
        await startGame(page, game);
      });

      await When('the parent presses Escape', async () => {
        await page.keyboard.press('Escape');
      });

      await Then('the Game Picker is back and the corner lets taps through again', async () => {
        await expect(page.locator('#gamePicker')).toBeVisible();
        await game.gone(page);
        expect(await cornerTakesTouches(page)).toBe('none');
      });
    });

    test('browser shortcuts are blocked with a toast and the game keeps playing', async ({ page }) => {
      await Given(`${game.name} is playing`, async () => {
        await openPicker(page);
        await page.locator(game.button).click({ force: true });
        await expect(page.locator('#gamePicker')).toHaveClass(/hidden/);
        await game.playing(page);
      });

      const cardsBefore = await page.locator('.card-pop').count();

      await When('the child presses Tab, F5 and a Ctrl combination', async () => {
        for (const key of ['Tab', 'F5', 'Control+KeyA']) await page.keyboard.press(key);
      });

      await Then('a toast says the key is protected', async () => {
        await expect(page.locator('#toast')).toHaveText('Tombol ini dilindungi supaya tidak keluar dari permainan');
        await expect(page.locator('#toast')).toHaveClass(/show/);
      });

      await Then('the game is still playing and no blocked key acted in it', async () => {
        await gameIsPlaying(page);
        // TepuQ Bebas shows a card for any key: a blocked key must not.
        await expect(page.locator('.card-pop')).toHaveCount(cardsBefore);
      });
    });

    test('pressing M shows how to leave', async ({ page }) => {
      await Given(`${game.name} is playing`, async () => {
        await openPicker(page);
        await startGame(page, game);
      });

      await When('the parent presses M', async () => {
        await page.keyboard.press('m');
      });

      await Then('the corner hint appears and the game keeps playing', async () => {
        await expect(page.locator('#backHint')).toHaveClass(/show/);
        await expect(page.locator('#backHint')).toHaveText('Tahan lama pojok kiri atas untuk kembali ke menu');
        await gameIsPlaying(page);
      });
    });

    test('closing or refreshing the page asks first, and nothing asks on the Game Picker', async ({ page }) => {
      await Given(`${game.name} is playing`, async () => {
        await openPicker(page);
        await startGame(page, game);
      });

      let asked = null;
      page.on('dialog', (dialog) => {
        asked = dialog.type();
        dialog.accept();
      });

      await When('the page is refreshed while the game plays', async () => {
        await page.reload();
        await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
      });

      await Then('the browser asked before leaving', async () => {
        expect(asked).toBe('beforeunload');
      });

      await When('the parent leaves the game with Escape and refreshes the Game Picker', async () => {
        await page.keyboard.press('Escape');
        await expect(page.locator('#gamePicker')).toBeVisible();
        asked = null;
        await page.reload();
        await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
      });

      await Then('nothing asks on the Game Picker', async () => {
        await expect(page.locator('#gamePicker')).toBeVisible();
        expect(asked).toBeNull();
      });
    });
  });

  test.describe(`${game.name} plays in kiosk mode on a phone`, () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

    test('a short touch on the corner stays in the game, a held touch returns to the Game Picker', async ({ page }) => {
      let client = null;

      await Given(`${game.name} is playing on a phone-sized touchscreen`, async () => {
        await openPicker(page);
        await startGame(page, game);
        // Real touch events, the way a finger arrives (page.touchscreen can
        // only tap, not hold).
        client = await page.context().newCDPSession(page);
      });

      const centre = await cornerCentre(page);

      await When('a finger touches the corner and lifts again at once', async () => {
        await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [centre] });
        // 0.3 s of the 1.5 s the corner needs (a time, not a DOM state).
        await page.waitForTimeout(300);
        await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      });

      await Then('the game keeps playing', async () => {
        await gameIsPlaying(page);
      });

      await When('a finger holds the corner down', async () => {
        await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [centre] });
        // The hold lasts 1.5 s; the Game Picker appearing is what proves it ended.
        await expect(page.locator('#gamePicker')).toBeVisible({ timeout: 4000 });
        await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      });

      await Then('the game is gone and the corner lets touches through again', async () => {
        await game.gone(page);
        expect(await cornerTakesTouches(page)).toBe('none');
      });
    });
  });
}
