import { test, expect } from '@playwright/test';

const Given = test.step;
const When = test.step;
const Then = test.step;

test.describe('Public pages and sharing metadata', () => {
  test('the parent guide explains installing, offline play and kiosk exit', async ({ page }) => {
    await Given('the parent guide is opened', async () => {
      const response = await page.goto('/orangtua/');
      expect(response.status()).toBe(200);
    });

    await Then('it has install steps for Android and iPhone', async () => {
      await expect(page.locator('h1')).toHaveText('Panduan Orang Tua');
      await expect(page.getByRole('heading', { name: 'Android (Chrome)' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'iPhone / iPad (Safari)' })).toBeVisible();
      await expect(page.getByText('Tambahkan ke layar utama').first()).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Mode kios (TepuQ Bebas, Target, Balon)' })).toBeVisible();
    });

    await Then('it links to the privacy policy and back to the game', async () => {
      await expect(page.locator('a[href="/privasi/"]').first()).toBeVisible();
      await expect(page.locator('a[href="/"]').first()).toBeVisible();
    });
  });

  test('the privacy policy describes local data, analytics and the family sync', async ({ page }) => {
    await Given('the privacy policy is opened', async () => {
      const response = await page.goto('/privasi/');
      expect(response.status()).toBe(200);
    });

    await Then('it covers the data story', async () => {
      await expect(page.locator('h1')).toHaveText('Kebijakan Privasi');
      await expect(page.getByText('Data yang tersimpan di HP')).toBeVisible();
      await expect(page.getByText('Cloudflare Web Analytics')).toBeVisible();
      await expect(page.getByText('Tanpa iklan dan tanpa akun anak')).toBeVisible();
    });
  });

  test('the shell carries share metadata and the crawler files stay public-safe', async ({ page, request }) => {
    await Given('the game shell is opened', async () => {
      await page.goto('/');
      await expect(page.locator('html')).not.toHaveClass(/bootstrapping/, { timeout: 20000 });
    });

    await Then('it has a description, canonical URL and a social image', async () => {
      await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /game balita/i);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://tepuq.ahaqqu.com/');
      await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', 'https://tepuq.ahaqqu.com/og-image.png');
      await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
    });

    await When('the crawler files are fetched', async () => {
      const robots = await request.get('/robots.txt');
      const sitemap = await request.get('/sitemap.xml');
      expect(robots.ok()).toBe(true);
      expect(sitemap.ok()).toBe(true);

      const robotsText = await robots.text();
      expect(robotsText).toContain('Disallow: /keluarga');
      expect(robotsText).toContain('Sitemap: https://tepuq.ahaqqu.com/sitemap.xml');

      const xml = await sitemap.text();
      expect(xml).toContain('https://tepuq.ahaqqu.com/');
      expect(xml).toContain('https://tepuq.ahaqqu.com/orangtua/');
      expect(xml).toContain('https://tepuq.ahaqqu.com/privasi/');
      expect(xml).not.toContain('/keluarga');
    });
  });
});
