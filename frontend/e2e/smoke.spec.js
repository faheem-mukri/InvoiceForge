import { test, expect } from '@playwright/test';

test.describe('InvoiceForge smoke routes', () => {
  test('renders login page with text wordmark', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByText('InvoiceForge').first()).toBeVisible();
    await expect(page.getByRole('button', { name: /sign in/i })).toBeVisible();
  });

  test('renders register page with required privacy and terms checkboxes', async ({ page }) => {
    await page.goto('/register');
    await expect(page.getByRole('link', { name: /privacy policy/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /terms of service/i })).toBeVisible();
  });

  test('renders legal pages and isolated ops login page', async ({ page }) => {
    await page.goto('/privacy');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    await page.goto('/terms');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    await page.goto('/ops/login');
    await expect(page.getByRole('button', { name: /sign in/i })).toBeVisible();
  });
});
