import { test, expect } from '@playwright/test';

const Given = test.step;
const When = test.step;
const Then = test.step;

// The picker lists the games from easy to difficult (see the comment in
// index.html): cause-effect taps first, listening games next, then the drag
// games, letters and the real-time action games last.
const PICKER_IDS = [
  'btnGameBebas', 'btnGameBalon', 'btnGameTarget', 'btnGameTubuh',
  'btnGameCari', 'btnGameSuara', 'btnGameHitung', 'btnGameMusik',
  'btnGameGaris', 'btnGameBentuk', 'btnGameTaruh', 'btnGamePasang',
  'btnGameKata', 'btnGameLari', 'btnGameTembak',
];

// Screens from a small phone to a desktop window.
const SCREENS = [
  { width: 320, height: 480 }, { width: 360, height: 640 }, { width: 375, height: 667 },
  { width: 390, height: 844 }, { width: 412, height: 915 }, { width: 667, height: 375 },
  { width: 768, height: 1024 }, { width: 1024, height: 768 }, { width: 1280, height: 720 },
];

async function openPicker(page) {
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
  await expect(page.locator('#gamePicker')).toBeVisible();
  await expect(page.locator('#gamePicker .mode-btn').first()).toBeVisible();
}

// The picker buttons pulse forever, so Playwright's "stable" check never
// passes for them. Tap the centre directly, the way a finger would.
async function tapCentre(page, selector) {
  const box = await page.locator(selector).boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
}

// Everything the Game Picker promises about its buttons on a given screen.
async function expectPickerFits(page, width, height) {
  const boxes = await page.locator('#gamePicker .mode-btn').evaluateAll((els) => els.map((el) => {
    const r = el.getBoundingClientRect();
    return { id: el.id, x: r.left, y: r.top, right: r.right, bottom: r.bottom, w: r.width, h: r.height };
  }));
  expect(boxes).toHaveLength(15);
  for (const b of boxes) {
    expect(Math.abs(b.w - b.h), `${b.id} is as wide as it is tall`).toBeLessThan(0.01);
    expect(b.w, `${b.id} is big enough for a small finger`).toBeGreaterThanOrEqual(60);
    expect(b.x, `${b.id} stays inside the left edge`).toBeGreaterThanOrEqual(0);
    expect(b.y, `${b.id} stays inside the top edge`).toBeGreaterThanOrEqual(0);
    expect(b.right, `${b.id} stays inside the right edge`).toBeLessThanOrEqual(width);
    expect(b.bottom, `${b.id} stays inside the bottom edge`).toBeLessThanOrEqual(height);
  }
  // The pulse animation scales each button by up to 3%, so compare with a
  // tolerance instead of exact equality.
  const widest = Math.max(...boxes.map((b) => b.w));
  const narrowest = Math.min(...boxes.map((b) => b.w));
  expect(widest - narrowest, 'all buttons share one size').toBeLessThanOrEqual(narrowest * 0.035);

  const overlaps = await page.evaluate(() => {
    const rect = (el) => el.getBoundingClientRect();
    const hits = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
    const buttons = [...document.querySelectorAll('#gamePicker .mode-btn')].map((el) => ({ id: el.id, r: rect(el) }));
    const others = ['#gamePicker h1', '#mainSync', '.admin-link', '.build-info']
      .map((sel) => ({ id: sel, r: rect(document.querySelector(sel)) }))
      .filter((o) => o.r.width > 0 && o.r.height > 0);
    const found = [];
    for (let i = 0; i < buttons.length; i += 1) {
      for (let j = i + 1; j < buttons.length; j += 1) {
        if (hits(buttons[i].r, buttons[j].r)) found.push(`${buttons[i].id} x ${buttons[j].id}`);
      }
      for (const other of others) {
        if (hits(buttons[i].r, other.r)) found.push(`${buttons[i].id} x ${other.id}`);
      }
    }
    return found;
  });
  expect(overlaps, 'nothing on the Game Picker overlaps').toEqual([]);

  await expectFooterIsHittable(page);
}

// The Admin link must be reachable whatever the buttons do. The login box is
// family-only now, so it is checked on /keluarga in family-mode.spec.js.
async function expectFooterIsHittable(page) {
  for (const selector of ['.admin-link', '#mainSyncUser', '#mainSyncPass']) {
    if (!(await page.locator(selector).isVisible())) continue;
    const hit = await page.locator(selector).evaluate((el) => {
      const r = el.getBoundingClientRect();
      const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!at && (at === el || el.contains(at) || at.contains(el));
    });
    expect(hit, `${selector} can be hit at its centre`).toBe(true);
  }
}

test.describe('Game Picker', () => {
  test('lists all fifteen games from easy to difficult and has no second menu', async ({ page }) => {
    await Given('the game is opened', async () => {
      await openPicker(page);
    });

    await Then('the fifteen entries are listed in the easy-to-difficult order', async () => {
      const ids = await page.locator('#gamePicker .mode-btn').evaluateAll((els) => els.map((e) => e.id));
      expect(ids).toEqual(PICKER_IDS);
    });

    await Then('the old TepuQ Gambar button, the sub-picker and its notes are gone', async () => {
      await expect(page.locator('#btnGameGambar')).toHaveCount(0);
      await expect(page.locator('#modePicker')).toHaveCount(0);
      await expect(page.locator('#btnBackToGames')).toHaveCount(0);
      await expect(page.locator('#fsNote')).toHaveCount(0);
      await expect(page.locator('#fsExitHint')).toHaveCount(0);
    });
  });

  test('a TepuQ Gambar mode the parent switched off has no button', async ({ page }) => {
    await Given('the parent switches TepuQ Target off in the settings', async () => {
      await page.goto('/?mode=admin');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
      await page.locator('#editorTabs .tab[data-editortab="settings"]').click({ force: true });
      await page.locator('#setModeTarget').click({ force: true });
      await expect(page.locator('#setModeTarget')).not.toBeChecked();
      await page.locator('#btnSaveSettings').click({ force: true });
      await expect(page.locator('text=Pengaturan disimpan')).toBeVisible();
    });

    await When('the game is opened', async () => {
      await openPicker(page);
    });

    await Then('only TepuQ Bebas is offered, next to the thirteen other games', async () => {
      await expect(page.locator('#btnGameBebas')).toBeVisible();
      await expect(page.locator('#btnGameTarget')).toHaveClass(/hidden/);
      await expect(page.locator('#gamePicker .mode-btn:not(.hidden)')).toHaveCount(14);
    });

    await Then('TepuQ Bebas starts straight away', async () => {
      await page.locator('#btnGameBebas').click({ force: true });
      await expect(page.locator('#gamePicker')).toHaveClass(/hidden/);
      await page.keyboard.press('a');
      await expect(page.locator('.card-pop img')).toBeVisible();
    });
  });

  test('the long-press corner does not swallow taps while no TepuQ Gambar mode is running', async ({ page }) => {
    await Given('the game is opened', async () => {
      await openPicker(page);
    });

    await Then('the corner lets taps through on the Game Picker', async () => {
      expect(await page.locator('#backTrigger').evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
    });

    await When('TepuQ Bebas starts', async () => {
      await page.locator('#btnGameBebas').click({ force: true });
      await expect(page.locator('#gamePicker')).toHaveClass(/hidden/);
    });

    await Then('the corner takes the long press again', async () => {
      expect(await page.locator('#backTrigger').evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('auto');
    });

    await When('the child long-presses the top-left corner', async () => {
      const trigger = page.locator('#backTrigger');
      const box = await trigger.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await expect(page.locator('#gamePicker')).toBeVisible({ timeout: 4000 });
      await page.mouse.up();
    });

    await Then('the corner lets taps through again on the Game Picker', async () => {
      expect(await page.locator('#backTrigger').evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
    });
  });

  for (const screen of SCREENS) {
    test(`the fifteen buttons fit on a ${screen.width}x${screen.height} screen`, async ({ page }) => {
      await Given(`the game is opened on a ${screen.width}x${screen.height} screen`, async () => {
        await page.setViewportSize(screen);
        await openPicker(page);
      });

      await Then('every button is a square of one size, on screen, and covers nothing', async () => {
        await expectPickerFits(page, screen.width, screen.height);
      });
    });
  }

  test('the buttons follow the screen when the phone is turned sideways', async ({ page }) => {
    let uprightSize = null;

    await Given('the game is opened on a phone held upright', async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      await openPicker(page);
      uprightSize = await page.locator('#gamePicker').evaluate((el) => el.style.getPropertyValue('--pick'));
      expect(uprightSize).not.toBe('');
    });

    await When('the phone is turned sideways', async () => {
      await page.setViewportSize({ width: 844, height: 390 });
      // The resize handler writes the new size; wait for it to change.
      await expect.poll(() => page.locator('#gamePicker').evaluate((el) => el.style.getPropertyValue('--pick')))
        .not.toBe(uprightSize);
    });

    await Then('the fifteen buttons fit the sideways screen', async () => {
      await expectPickerFits(page, 844, 390);
    });
  });

  test('when the fifteen buttons cannot all fit, the grid scrolls instead of shrinking below a finger', async ({ page }) => {
    await Given('the game is opened on a very short phone screen', async () => {
      // The public picker has no login box, so 320x420 now fits; 320x360 is
      // the same width with too little height for four rows of fingers.
      await page.setViewportSize({ width: 320, height: 360 });
      await openPicker(page);
    });

    await Then('every button keeps at least 60px, and the grid scrolls', async () => {
      await expect(page.locator('#gamePicker .mode-buttons')).toHaveClass(/mode-buttons--scroll/);
      const grid = await page.locator('#gamePicker .mode-buttons').evaluate((el) => ({
        scroll: el.scrollHeight, client: el.clientHeight,
      }));
      expect(grid.scroll).toBeGreaterThan(grid.client);
      for (const id of PICKER_IDS) {
        const box = await page.locator(`#${id}`).boundingBox();
        expect(box.width, `${id} is big enough for a small finger`).toBeGreaterThanOrEqual(60);
        // The pulse animation scales a button by up to 3%, so allow a hair.
        expect(box.height, `${id} is as tall as it is wide`).toBeCloseTo(box.width, 0);
      }
    });

    await Then('the part of the grid that waits below covers nothing', async () => {
      await expectFooterIsHittable(page);
    });

    await When('the parent scrolls the grid down', async () => {
      await page.mouse.move(160, 200);
      await page.mouse.wheel(0, 400);
      await expect
        .poll(() => page.locator('#gamePicker .mode-buttons').evaluate((el) => el.scrollTop))
        .toBeGreaterThan(0);
    });

    await Then('the last button is fully on screen and can be tapped', async () => {
      const box = await page.locator('#btnGameTembak').boundingBox();
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(420);
      const hit = await page.locator('#btnGameTembak').evaluate((el) => {
        const r = el.getBoundingClientRect();
        const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return !!at && (at === el || el.contains(at));
      });
      expect(hit, '#btnGameTembak can be hit at its centre').toBe(true);
      await expectFooterIsHittable(page);
    });
  });
});

test.describe('Game Picker on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('a real tap on the Admin link opens the admin page', async ({ page }) => {
    await Given('the game is opened on a phone-sized touchscreen', async () => {
      await openPicker(page);
    });

    await When('the parent taps the Admin link', async () => {
      await tapCentre(page, '.admin-link');
    });

    await Then('the admin page opens', async () => {
      await expect(page).toHaveURL(/mode=admin/);
      await expect(page.locator('text=TepuQ & TariQ Admin')).toBeVisible();
    });
  });

  test('a real tap on a game button starts the game', async ({ page }) => {
    await Given('the game is opened on a phone-sized touchscreen', async () => {
      await openPicker(page);
    });

    await When('the child taps TepuQ Bebas', async () => {
      await tapCentre(page, '#btnGameBebas');
    });

    await Then('TepuQ Bebas starts: the picker is gone and a key shows a card', async () => {
      await expect(page.locator('#gamePicker')).toHaveClass(/hidden/);
      await page.keyboard.press('a');
      await expect(page.locator('.card-pop img')).toBeVisible();
    });
  });

  test('with no active object the Admin link in the empty state works with a real tap', async ({ page }) => {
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
          tx.onerror = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      }));
    });

    await When('the child taps TepuQ Bebas', async () => {
      await openPicker(page);
      await tapCentre(page, '#btnGameBebas');
    });

    await Then('the empty state appears', async () => {
      await expect(page.locator('#emptyState')).toBeVisible();
    });

    await When('the parent taps its Admin link', async () => {
      await tapCentre(page, '#emptyState a');
    });

    await Then('the admin page opens', async () => {
      await expect(page).toHaveURL(/mode=admin/);
      await expect(page.locator('text=TepuQ & TariQ Admin')).toBeVisible();
    });
  });
});
