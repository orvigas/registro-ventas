import { test, expect } from '@playwright/test';

test('Carga pantalla de login sin errores en consola', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('/');
  await expect(page.locator('#loginSection')).toBeVisible();
  await expect(page.locator('#loginEmail')).toBeVisible();
  await expect(page.locator('#loginPassword')).toBeVisible();
  expect(errors).toEqual([]);
});
