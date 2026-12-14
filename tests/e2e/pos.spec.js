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

test('Admin inicia sesion y visualiza 1. Pedidos y Caja sin errores', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('/');
  await page.fill('#loginEmail', 'orvigas@gmail.com');
  await page.fill('#loginPassword', 'Muneco#2026!AdminOV');
  await page.click('#loginForm button[type="submit"]');
  await expect(page.locator('#appMain')).toBeVisible({ timeout: 10000 });
  await expect(page.locator('#cajaTurnoSection')).toBeVisible();
  expect(errors).toEqual([]);
});
