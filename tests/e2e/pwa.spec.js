import { test, expect } from '@playwright/test';

const Given = test.step;
const When = test.step;
const Then = test.step;

// Installing the worker precaches the whole site (~4 MiB) and booting TepuQ
// Balon seeds IndexedDB, so give the two steps room on a busy machine.
test.describe.configure({ timeout: 90000 });

// The rest of the suite blocks service workers (playwright.config.js) so their
// precache does not compete with each game under test; this spec is the one
// that needs a real worker, so it opts back in.
test.use({ serviceWorkers: 'allow' });

const BOOTED = { timeout: 20000 };

async function expectGamePicker(page) {
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
  await expect(page.locator('#gamePicker')).toBeVisible();
}

test.describe('PWA offline', () => {
  test('the app keeps working with no connection once its worker is installed', async ({ page }) => {
    await Given('the app has loaded and its service worker is active', async () => {
      await page.goto('/');
      await expectGamePicker(page);
      await page.evaluate(() => navigator.serviceWorker.ready);
      // The first load is uncontrolled; reload so the worker serves the page.
      await page.reload();
      await expect.poll(
        () => page.evaluate(() => !!navigator.serviceWorker.controller),
        { timeout: 15000 },
      ).toBe(true);
      await expectGamePicker(page);
    });

    await When('the browser goes offline and the Game Picker reloads', async () => {
      await page.context().setOffline(true);
      await page.reload();
    });

    await Then('the Game Picker still appears with all fifteen games', async () => {
      await expectGamePicker(page);
      await expect(page.locator('#gamePicker .mode-btn')).toHaveCount(15);
    });

    await When('a game deep link is opened while offline', async () => {
      await page.goto('/tepuq/balon');
    });

    await Then('TepuQ Balon starts from the cached app', async () => {
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
      await expect(page.locator('#balonStage')).toBeVisible();
    });

    await When('another deep link is opened while offline', async () => {
      await page.goto('/tepuq/bentuk');
    });

    await Then('TariQ Bentuk starts from the cached app', async () => {
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
      await expect(page.locator('#bentukStage')).toBeVisible();
    });

    await When('the parent guide is opened while offline', async () => {
      await page.goto('/orangtua/');
    });

    await Then('the guide is served from the cached copy', async () => {
      await expect(page.locator('h1')).toHaveText('Panduan Orang Tua');
    });

    await When('the family entry is opened while offline', async () => {
      await page.goto('/keluarga');
    });

    await Then('the family picker still shows its login box', async () => {
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, BOOTED);
      await expect(page.locator('#gamePicker')).toBeVisible();
      await expect(page.locator('#mainSync')).toBeVisible();
    });
  });

  test('the manifest describes an installable standalone app', async ({ request }) => {
    const response = await request.get('/manifest.json');
    expect(response.ok()).toBe(true);

    const manifest = await response.json();
    expect(manifest.id).toBe('/');
    expect(manifest.start_url).toBe('/');
    expect(manifest.scope).toBe('/');
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.map((icon) => icon.sizes))
      .toEqual(expect.arrayContaining(['192x192', '512x512']));
    expect(manifest.icons.map((icon) => icon.purpose)).toContain('maskable');
    expect(manifest.screenshots.map((shot) => shot.sizes))
      .toEqual(expect.arrayContaining(['1081x1999']));
    expect(manifest.screenshots.every((shot) => shot.form_factor === 'narrow')).toBe(true);
  });
});
