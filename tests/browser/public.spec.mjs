import { test, expect } from '@playwright/test';

test('public verification pages work without a session or JavaScript', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
  try {
    for (const width of [360, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/about.html');
      await expect(page.getByRole('heading', { name: /own Gmail/ })).toBeVisible();
      await expect(page.getByRole('link', { name: /Create an account/ })).toHaveAttribute('href', '/sign-up');
      expect(await page.locator('main img').evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
      for (const name of ['Privacy policy', 'Terms of service', 'About Tether']) {
        await page.getByRole('link', { name, exact: true }).click();
        await expect(page.locator('h1')).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        if (name === 'Privacy policy') await expect(page.getByText(/Limited Use/)).toBeVisible();
      }
    }
  } finally {
    await page.close();
  }
});
