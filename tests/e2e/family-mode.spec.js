import { test, expect } from '@playwright/test';

const Given = test.step;
const When = test.step;
const Then = test.step;

test.describe.configure({ timeout: 60000 });

async function booted(page) {
  await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, { timeout: 20000 });
}

test.describe('Public app vs family URL', () => {
  test('the public app shows no cloud sync', async ({ page }) => {
    await Given('the public Game Picker is open', async () => {
      await page.goto('/');
      await booted(page);
      await expect(page.locator('#gamePicker')).toBeVisible();
    });

    await Then('the cloud login box is hidden', async () => {
      await expect(page.locator('#mainSync')).toBeHidden();
      await expect(page.locator('#mainSyncUser')).toBeHidden();
    });

    await When('the parent opens the public admin page', async () => {
      await page.goto('/?mode=admin');
      await expect(page.locator('text=TepuQ & TariQ Admin')).toBeVisible();
    });

    await Then('there is no Sinkron tab', async () => {
      await expect(page.locator('.panel-left .tab[data-tab="sync"]')).toHaveCount(0);
    });
  });

  test('the family URL enables sync and stays the picker URL on that device', async ({ page }) => {
    // The preview server has no Pages Functions, so /api/me would fall back to
    // index.html (200) and the admin would think it was logged in. Answer it
    // like the real API does when there is no session.
    await page.route('/api/me', (route) => route.fulfill({ status: 401, body: 'Unauthorized' }));

    await Given('the family opens /keluarga', async () => {
      await page.goto('/keluarga');
      await booted(page);
      await expect(page).toHaveURL(/\/keluarga$/);
      await expect(page.locator('#gamePicker')).toBeVisible();
    });

    await Then('the cloud login box is visible', async () => {
      await expect(page.locator('#mainSync')).toBeVisible();
      await expect(page.locator('#mainSyncUser')).toBeVisible();
    });

    await When('the family opens the admin page from their URL', async () => {
      await page.goto('/?mode=admin');
      await expect(page.locator('text=TepuQ & TariQ Admin')).toBeVisible();
    });

    await Then('the Sinkron tab is available and shows the sync UI', async () => {
      const syncTab = page.locator('.panel-left .tab[data-tab="sync"]');
      await expect(syncTab).toBeVisible();
      await syncTab.click({ force: true });
      await expect(page.locator('#syncSection')).toBeVisible();
      await expect(page.locator('#syncLoginForm')).toBeVisible();
    });

    await When('the family opens the plain site again', async () => {
      await page.goto('/');
      await booted(page);
    });

    await Then('the device stays in family mode at /keluarga', async () => {
      await expect(page).toHaveURL(/\/keluarga$/);
      await expect(page.locator('#mainSync')).toBeVisible();
    });
  });
});

test.describe('Family URL on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the login box and Admin link are tappable', async ({ page }) => {
    await Given('the family Game Picker is open on a phone', async () => {
      await page.goto('/keluarga');
      await booted(page);
    });

    await When('the parent taps the username field and types', async () => {
      await page.locator('#mainSyncUser').tap();
      await page.locator('#mainSyncUser').fill('Qila');
      await expect(page.locator('#mainSyncUser')).toHaveValue('Qila');
    });

    await Then('the Admin link is still reachable', async () => {
      const hit = await page.locator('.admin-link').evaluate((el) => {
        const r = el.getBoundingClientRect();
        const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return !!at && (at === el || el.contains(at));
      });
      expect(hit).toBe(true);
    });
  });
});
