import { test, expect } from '@playwright/test';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const Given = test.step;
const When = test.step;
const Then = test.step;

async function resetAllData(page) {
  await page.goto('/?mode=admin');
  await expect(page.locator('text=TepuQ & TariQ Admin')).toBeVisible();
  await page.locator('#editorTabs .tab[data-editortab="settings"]').click({ force: true });
  await expect(page.locator('#btnResetAll')).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  // "Reset Semua" reloads the page once the database is reset. The URL does not
  // change, so wait for that reload itself; waiting for the URL returns at once
  // and the next step then races the app's own reload.
  await Promise.all([
    page.waitForEvent('load'),
    page.locator('#btnResetAll').click({ force: true }),
  ]);
  await expect(page.locator('#objectList .object-item')).toHaveCount(17);
  // Wait for bootstrap to finish so the admin UI is actually interactive.
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
}

async function startBebasMode(page) {
  await page.goto('/');
  await page.evaluate(() => { sessionStorage.clear(); });
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
  // TepuQ Bebas is a button on the Game Picker: one tap starts it.
  await expect(page.locator('#gamePicker')).toBeVisible();
  await page.locator('#btnGameBebas').click({ force: true });
  await expect(page.locator('#gamePicker')).toHaveClass(/hidden/);
}

test.describe('TepuQ Gambar — Bebas mode', () => {
  test('loads and shows TepuQ Bebas and TepuQ Target as buttons on the Game Picker', async ({ page }) => {
    await Given('the game is opened', async () => {
      await page.goto('/');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
    });

    await Then('the Game Picker shows both TepuQ Gambar modes next to the other games', async () => {
      await expect(page.locator('#gamePicker')).toBeVisible();
      await expect(page.locator('#btnGameBebas')).toBeVisible();
      await expect(page.locator('#btnGameTarget')).toBeVisible();
      await expect(page.locator('#btnGameKata')).toBeVisible();
    });

    await Then('there is no second menu any more', async () => {
      await expect(page.locator('#btnGameGambar')).toHaveCount(0);
      await expect(page.locator('#modePicker')).toHaveCount(0);
      await expect(page.locator('#btnBackToGames')).toHaveCount(0);
    });
  });

  test('TepuQ Bebas advances on keypress with default HTTP image', async ({ page }) => {
    await Given('the user starts TepuQ Bebas mode', async () => {
      await startBebasMode(page);
    });

    await When('the user presses any key', async () => {
      await page.keyboard.press('a');
    });

    await Then('a card appears using a default HTTP starter image', async () => {
      const count = await page.locator('.card-pop').count();
      expect(count).toBeGreaterThanOrEqual(1);
      const cardImg = page.locator('.card-pop img');
      await expect(cardImg).toBeVisible();
      const src = await cardImg.getAttribute('src');
      expect(src).toMatch(/assets\/starter\/.+\.webp/);
      expect(src).not.toMatch(/^blob:/);
    });
  });

  test('pressing Escape exits Bebas gameplay back to the Game Picker', async ({ page }) => {
    await Given('a card is playing in TepuQ Bebas', async () => {
      await startBebasMode(page);
      await page.keyboard.press('a');
      await expect(page.locator('.card-pop img')).toBeVisible();
    });

    await When('the child presses Escape', async () => {
      await page.keyboard.press('Escape');
    });

    await Then('the Game Picker is visible again and the game is exited', async () => {
      await expect(page.locator('#gamePicker')).toBeVisible();
      await expect(page.locator('#card')).toHaveClass(/hidden/);
      await expect(page.locator('.card-pop')).toHaveCount(0);
    });

    await Then('TepuQ Bebas can be started again from the picker', async () => {
      await page.locator('#btnGameBebas').click({ force: true });
      await expect(page.locator('#gamePicker')).toHaveClass(/hidden/);
      await page.keyboard.press('a');
      await expect(page.locator('.card-pop img')).toBeVisible();
    });
  });

  test('long-pressing the top-left corner exits Bebas gameplay back to the Game Picker', async ({ page }) => {
    await Given('a card is playing in TepuQ Bebas', async () => {
      await startBebasMode(page);
      await page.keyboard.press('a');
      await expect(page.locator('.card-pop img')).toBeVisible();
    });

    await When('the child long-presses the top-left corner for 1.5s', async () => {
      const trigger = page.locator('#backTrigger');
      const box = await trigger.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      // The hold itself lasts 1.5s (PRESS_MS); the Game Picker becomes
      // visible only after the timer fires, so wait on the DOM change that
      // proves it.
      await expect(page.locator('#gamePicker')).toBeVisible({ timeout: 4000 });
      await page.mouse.up();
    });

    await Then('the Game Picker is visible again and the game is exited', async () => {
      await expect(page.locator('#gamePicker')).toBeVisible();
      await expect(page.locator('#card')).toHaveClass(/hidden/);
    });
  });

  test('default Papa image uses HTTP URL, then custom image via key p', async ({ page }) => {
    await Given('the database is reset to default starter objects', async () => {
      await resetAllData(page);
    });

    await When('the parent opens the default Papa object in admin', async () => {
      await page.goto('/?mode=admin');
      await expect(page.locator('#objectList .object-item')).toHaveCount(17);
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
      const papaItem = page.locator('#objectList .object-item', { hasText: /Papa/ });
      await papaItem.locator('[data-action="edit"]').click({ force: true });
      await expect(page.locator('#editorTitle')).toHaveText('Edit Objek');
    });

    await Then('the preview shows the default HTTP starter image', async () => {
      const previewImg = page.locator('#photoPreview img');
      await expect(previewImg).toBeVisible();
      const defaultSrc = await previewImg.getAttribute('src');
      expect(defaultSrc).toMatch(/assets\/starter\/papa\.webp/);
    });

    await When('the parent binds key p to Papa and saves', async () => {
      await page.locator('#inpKeys').fill('p');
      await page.locator('#objectForm button[type="submit"]').click({ force: true });
      await expect(page.locator('text=Objek disimpan')).toBeVisible();
    });

    await Then('pressing p in gameplay shows the default HTTP Papa image', async () => {
      await startBebasMode(page);
      await page.keyboard.press('p');
      const cardImg = page.locator('.card-pop img');
      await expect(cardImg).toBeVisible();
      const gameDefaultSrc = await cardImg.getAttribute('src');
      expect(gameDefaultSrc).toMatch(/assets\/starter\/papa\.webp/);
    });

    await When('the parent uploads a custom image for Papa', async () => {
      await page.goto('/?mode=admin');
      await expect(page.locator('#objectList .object-item')).toHaveCount(17);
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
      const papaItem = page.locator('#objectList .object-item', { hasText: /Papa/ });
      await papaItem.locator('[data-action="edit"]').click({ force: true });
      await expect(page.locator('#editorTitle')).toHaveText('Edit Objek');
      await page.locator('#inpPhoto').setInputFiles(path.join(__dirname, 'fixtures', 'papa.png'));
      await expect(page.locator('#photoPreview img[src^="blob:"]')).toBeVisible();
      await page.locator('#objectForm button[type="submit"]').click({ force: true });
      await expect(page.locator('text=Objek disimpan')).toBeVisible();
    });

    await Then('pressing p in gameplay now shows the custom blob image', async () => {
      await startBebasMode(page);
      await page.keyboard.press('p');
      const cardImg = page.locator('.card-pop img');
      await expect(cardImg).toBeVisible();
      const src = await cardImg.getAttribute('src');
      expect(src).toBeTruthy();
      expect(src).not.toMatch(/assets\/starter\/papa\.webp/);
      expect(src).toMatch(/^blob:/);
    });
  });

  test('admin add/edit/delete custom cards reflected in gameplay', async ({ page }) => {
    await Given('the database is reset to default starter objects', async () => {
      await resetAllData(page);
    });

    await When('the parent adds Custom Apple with key 1 and a custom image', async () => {
      await page.locator('#btnAddObject').click({ force: true });
      await expect(page.locator('#objectForm')).not.toHaveClass(/hidden/);
      await page.locator('#inpName').fill('Custom Apple');
      await page.locator('#inpTts').fill('Ini Apel');
      await page.locator('#inpKeys').fill('1');
      await page.locator('#inpPhoto').setInputFiles(path.join(__dirname, 'fixtures', 'papa.png'));
      await expect(page.locator('#photoPreview img[src^="blob:"]')).toBeVisible();
      await page.locator('#objectForm button[type="submit"]').click({ force: true });
      await expect(page.locator('text=Objek disimpan')).toBeVisible();
      await expect(page.locator('#objectList .object-item', { hasText: /Custom Apple/ }).locator('.obj-thumb[src^="blob:"]')).toBeVisible();
    });

    await When('the parent adds Custom Banana with key 2 and a custom image', async () => {
      await page.locator('#btnAddObject').click({ force: true });
      await expect(page.locator('#objectForm')).not.toHaveClass(/hidden/);
      await page.locator('#inpName').fill('Custom Banana');
      await page.locator('#inpTts').fill('Ini Pisang');
      await page.locator('#inpKeys').fill('2');
      await page.locator('#inpPhoto').setInputFiles(path.join(__dirname, 'fixtures', 'papa.png'));
      await expect(page.locator('#photoPreview img[src^="blob:"]')).toBeVisible();
      await page.locator('#objectForm button[type="submit"]').click({ force: true });
      await expect(page.locator('text=Objek disimpan')).toBeVisible();
      await expect(page.locator('#objectList .object-item', { hasText: /Custom Banana/ }).locator('.obj-thumb[src^="blob:"]')).toBeVisible();
    });

    await Then('both custom cards appear in gameplay via their bound keys', async () => {
      await startBebasMode(page);

      await page.keyboard.press('1');
      const appleCard = page.locator('.card-pop img');
      await expect(appleCard).toBeVisible();
      const appleSrc = await appleCard.getAttribute('src');
      expect(appleSrc).toMatch(/^blob:/);

      // Wait for the entry animation to finish so the debounce window has elapsed.
      await page.waitForFunction(() => {
        const card = document.querySelector('.card-pop');
        if (!card) return false;
        return (card.getAnimations() || []).length === 0;
      }, { timeout: 5000 });

      await page.keyboard.press('2');
      const bananaCard = page.locator('.card-pop img').last();
      await expect(bananaCard).toBeVisible();
      const bananaSrc = await bananaCard.getAttribute('src');
      expect(bananaSrc).toMatch(/^blob:/);
    });

    await When('the parent deletes Custom Apple and edits Custom Banana', async () => {
      await page.goto('/?mode=admin');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/);
      const appleItem = page.locator('#objectList .object-item', { hasText: /Custom Apple/ });
      const bananaItem = page.locator('#objectList .object-item', { hasText: /Custom Banana/ });

      page.once('dialog', (dialog) => dialog.accept());
      await appleItem.locator('[data-action="delete"]').click({ force: true });
      await expect(page.locator('#objectList .object-item', { hasText: /Custom Apple/ })).toHaveCount(0);

      await bananaItem.locator('[data-action="edit"]').click({ force: true });
      await page.locator('#inpName').fill('Custom Banana Edited');
      await page.locator('#inpTts').fill('Ini Pisang Edit');
      await page.locator('#inpKeys').fill('9');
      await page.locator('#objectForm button[type="submit"]').click({ force: true });
      await expect(page.locator('text=Objek disimpan')).toBeVisible();
    });

    await Then('Custom Apple is gone and Custom Banana uses the new key and name', async () => {
      await startBebasMode(page);

      await page.keyboard.press('1');
      const randomCard = page.locator('.card-pop').first();
      await expect(randomCard).toBeVisible();
      const randomText = await randomCard.textContent();
      expect(randomText).not.toContain('Custom Apple');

      // Wait for the entry animation to finish so the debounce window has elapsed.
      await page.waitForFunction(() => {
        const card = document.querySelector('.card-pop');
        if (!card) return false;
        return (card.getAnimations() || []).length === 0;
      }, { timeout: 5000 });

      await page.keyboard.press('9');
      const editedCard = page.locator('.card-pop').last();
      await expect(editedCard).toBeVisible();
      const editedImg = editedCard.locator('img');
      const editedSrc = await editedImg.getAttribute('src');
      expect(editedSrc).toMatch(/^blob:/);
      const editedAlt = await editedImg.getAttribute('alt');
      expect(editedAlt).toContain('Custom Banana Edited');
    });
  });
});