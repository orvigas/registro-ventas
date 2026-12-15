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

test('Toast M3, buscador rapido y resumen P&L en Reportes funcionan sin errores', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('/');
  await page.fill('#loginEmail', 'orvigas@gmail.com');
  await page.fill('#loginPassword', 'Muneco#2026!AdminOV');
  await page.click('#loginForm button[type="submit"]');
  await expect(page.locator('#appMain')).toBeVisible({ timeout: 10000 });

  await page.evaluate(() => window.showToast('Prueba M3', 'ok'));
  await expect(page.locator('#appToast')).toBeVisible();
  await expect(page.locator('#appToast')).toHaveText('Prueba M3');

  await page.click('.tab[data-file="datos/ventas_turno.csv"]');
  await expect(page.locator('#pnlSummaryCard')).toBeVisible();
  await expect(page.locator('#pnlIngresos')).toContainText('$');
  await expect(page.locator('#pnlGastos')).toContainText('$');
  await expect(page.locator('#pnlFlujoNeto')).toContainText('$');

  await expect(page.locator('#tableQuickSearch')).toBeVisible();
  await page.fill('#tableQuickSearch', 'zzznomatchzzz');
  const visibleRows = await page.locator('#tableBody tr:visible').count();
  expect(visibleRows).toBe(0);
  expect(errors).toEqual([]);
});

test('POS oculta ventaFormSection y permite agregar notas por orden y producto con #posNotaModal', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('/');
  await page.fill('#loginEmail', 'orvigas@gmail.com');
  await page.fill('#loginPassword', 'Muneco#2026!AdminOV');
  await page.click('#loginForm button[type="submit"]');
  await expect(page.locator('#appMain')).toBeVisible({ timeout: 10000 });

  await expect(page.locator('#ventaFormSection')).toBeHidden();

  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const pw = document.getElementById('posWorkspace');
    if (pw) pw.classList.remove('pos-locked', 'acc-collapsed');
  });

  await page.locator('#posProductGrid .pos-prod-card').first().click();
  await expect(page.locator('#posTicketItems .pos-ticket-row')).toHaveCount(1);

  await page.click('#posOrderNotaBtn');
  await expect(page.locator('#posNotaModal')).toBeVisible();
  await page.locator('#posNotaModal .pos-nota-chip[data-nota="Sin cebolla"]').click();
  await page.click('#posNotaSaveBtn');
  await expect(page.locator('#posNotaModal')).toBeHidden();
  await expect(page.locator('#posOrderNotaBtn')).toHaveClass(/has-nota/);

  await page.locator('#posTicketItems .btn-nota').first().click();
  await expect(page.locator('#posNotaModal')).toBeVisible();
  await page.locator('#posNotaModal .pos-nota-chip[data-nota="Bien dorada"]').click();
  await page.click('#posNotaSaveBtn');
  await expect(page.locator('#posTicketItems .pos-ticket-note').first()).toHaveText('Bien dorada');

  expect(errors).toEqual([]);
});

test('Acordeon exclusivo en Ventas del Dia y restauracion de dataTableSection en otras pestanas', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('/');
  await page.fill('#loginEmail', 'orvigas@gmail.com');
  await page.fill('#loginPassword', 'Muneco#2026!AdminOV');
  await page.click('#loginForm button[type="submit"]');
  await expect(page.locator('#appMain')).toBeVisible({ timeout: 10000 });

  await page.click('#comandasSection .acc-toggle');
  await expect(page.locator('#comandasSection')).not.toHaveClass(/acc-collapsed/);
  await expect(page.locator('#cajaTurnoSection')).toHaveClass(/acc-collapsed/);
  await expect(page.locator('#posWorkspace')).toHaveClass(/acc-collapsed/);
  await expect(page.locator('#dataTableSection')).toHaveClass(/acc-collapsed/);

  await page.click('#dataTableSection .acc-toggle');
  await expect(page.locator('#dataTableSection')).not.toHaveClass(/acc-collapsed/);
  await expect(page.locator('#comandasSection')).toHaveClass(/acc-collapsed/);

  await page.click('#posWorkspace .acc-toggle');
  await expect(page.locator('#posWorkspace')).not.toHaveClass(/acc-collapsed/);
  await expect(page.locator('#dataTableSection')).toHaveClass(/acc-collapsed/);

  await page.click('.tab[data-file="datos/ventas_turno.csv"]');
  await expect(page.locator('#dataTableSection')).not.toHaveClass(/acc-collapsed/);
  expect(errors).toEqual([]);
});
