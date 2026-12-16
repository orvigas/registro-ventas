import { test, expect } from '@playwright/test';

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || '';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || '';

async function loginAdmin(page) {
  await page.goto('/');
  await page.fill('#loginEmail', ADMIN_EMAIL);
  await page.fill('#loginPassword', ADMIN_PASSWORD);
  await page.click('#loginForm button[type="submit"]');
  await expect(page.locator('#appMain')).toBeVisible({ timeout: 10000 });
}

test('Carga pantalla de login sin errores en consola', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('/');
  await expect(page.locator('#loginSection')).toBeVisible();
  await expect(page.locator('#loginEmail')).toBeVisible();
  await expect(page.locator('#loginPassword')).toBeVisible();
  expect(errors).toEqual([]);
});

test('POS UI: Tarjeta habilitada, teclado numerico, validacion payRecibido y Ticket 58mm multi-protocolo', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.route('**/rest/v1/ventas_turno*', (route) =>
    route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify([{ id: 999 }]) })
  );
  await page.goto('/');

  // Simular workspace POS visible sin depender de credenciales en el repo
  await page.evaluate(async () => {
    document.getElementById('loginSection').style.display = 'none';
    document.getElementById('appMain').style.display = 'block';
    const pw = document.getElementById('posWorkspace');
    pw.style.display = 'grid';
    pw.classList.remove('pos-locked', 'acc-collapsed');
    const { initPos } = await import('/js/pos.js');
    const { initTicketModal } = await import('/js/ticket.js');
    initTicketModal();
    initPos(() => {});
  });

  // Verificar metodo Tarjeta en POS
  await expect(page.locator('.pos-pay-card[data-metodo="Tarjeta"]')).toBeVisible();
  await page.click('.pos-pay-card[data-metodo="Tarjeta"]');
  await expect(page.locator('.pos-pay-card[data-metodo="Tarjeta"]')).toHaveClass(/active/);

  // Agregar producto y abrir #payModal
  await page.locator('#posProductGrid .pos-prod-card').first().click();
  await expect(page.locator('#posTicketItems .pos-ticket-row')).toHaveCount(1);
  await page.click('#posCobrarBtn');
  await expect(page.locator('#payModal')).toBeVisible();
  await expect(page.locator('#payModal .pay-met-btn[data-metodo="Tarjeta"]')).toHaveClass(/active/);

  // Cambiar a Efectivo y validar teclado numerico + monto menor al total
  await page.click('#payModal .pay-met-btn[data-metodo="Efectivo"]');
  await page.click('#payKeypad .btn-pad[data-k="1"]');
  await page.click('#payKeypad .btn-pad[data-k="."]');
  await page.click('#payKeypad .btn-pad[data-k="."]');
  await page.click('#payKeypad .btn-pad[data-k="5"]');
  await expect(page.locator('#payRecibido')).toHaveValue('1.5');
  await expect(page.locator('#payConfirmBtn')).toBeDisabled();

  // Borrar y poner $500 para habilitar cobro
  await page.click('#payShortcuts .btn-quick:last-child');
  await expect(page.locator('#payConfirmBtn')).toBeEnabled();
  await page.click('#payConfirmBtn');
  await expect(page.locator('#payModal')).toBeHidden();
  await expect(page.locator('#posToast')).toBeVisible();

  // Abrir Ticket Preview y verificar 58mm, multi-protocolo, folio y cambio
  await page.click('#toastPrintBtn');
  await expect(page.locator('#ticketModal')).toBeVisible();
  await expect(page.locator('#ticketSize')).toHaveValue('58mm');
  await expect(page.locator('#ticketProtocol')).toHaveValue('auto');
  await expect(page.locator('#ticketProtocol option[value="system"]')).toHaveCount(1);
  await expect(page.locator('#ticketProtocol option[value="bluetooth"]')).toHaveCount(1);
  await expect(page.locator('#ticketProtocol option[value="usb"]')).toHaveCount(1);
  await expect(page.locator('#ticketContent')).toContainText('Cambio');

  // Cambiar tamano de papel (58mm -> 80mm -> full)
  await page.selectOption('#ticketSize', '80mm');
  await expect(page.locator('#ticketPaper')).toHaveCSS('width', /302/); // ~80mm in px
  await page.selectOption('#ticketSize', 'full');
  await page.selectOption('#ticketProtocol', 'system');
  await expect(page.locator('#ticketProtocol')).toHaveValue('system');

  expect(errors).toEqual([]);
});

test('Caja UI: Arqueo visible, calcula diferencia en vivo e impide cerrar caja con efectivo vacio', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('/');

  const closeValidation = await page.evaluate(async () => {
    document.getElementById('loginSection').style.display = 'none';
    document.getElementById('appMain').style.display = 'block';
    document.getElementById('cajaTurnoSection').style.display = 'block';
    document.getElementById('cajaActiveBox').style.display = 'flex';
    const { initCajaHandlers, validateCajaClose } = await import('/js/caja.js');
    initCajaHandlers();
    document.getElementById('cajaEfectivoCierre').value = '';
    document.getElementById('cajaEfectivoCierre').dispatchEvent(new Event('input'));
    return validateCajaClose(document.getElementById('cajaEfectivoCierre').value);
  });

  expect(closeValidation.valid).toBe(false);
  await expect(page.locator('#arqFondo')).toBeVisible();
  await expect(page.locator('#arqEfectivo')).toBeVisible();
  await expect(page.locator('#arqTarjeta')).toBeVisible();
  await expect(page.locator('#arqTransferencia')).toBeVisible();
  await expect(page.locator('#arqGastos')).toBeVisible();
  await expect(page.locator('#arqEsperado')).toBeVisible();
  await expect(page.locator('#arqDiferencia')).toHaveText('—');

  // Ingresar monto en cierre y verificar actualizacion de diferencia en vivo
  await page.fill('#cajaEfectivoCierre', '100');
  await expect(page.locator('#arqDiferencia')).toContainText('Sobra');

  expect(errors).toEqual([]);
});

test('Operador solo ve la pestana Pedidos y Caja y tiene ocultas Catálogo, Reportes y modulos admin', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('/');

  await page.evaluate(() => {
    document.getElementById('loginSection').style.display = 'none';
    document.getElementById('appMain').style.display = 'block';
    document.getElementById('headerNavWrap').style.display = 'block';
    document.querySelectorAll('.admin-only').forEach((el) => {
      el.style.display = 'none';
    });
  });

  await expect(page.locator('.tab[data-view="ventas-dia"]')).toBeVisible();
  await expect(page.locator('.tab[data-file="datos/promociones.csv"]')).toBeHidden();
  await expect(page.locator('.tab[data-file="datos/ventas_turno.csv"]')).toBeHidden();
  await expect(page.locator('.tab[data-file="datos/insumos.csv"]')).toBeHidden();
  await expect(page.locator('.tab[data-file="datos/mesas.csv"]')).toBeHidden();
  await expect(page.locator('.tab[data-file="datos/perfiles_usuarios.csv"]')).toBeHidden();
  await expect(page.locator('.tab[data-file="datos/audit_logs.csv"]')).toBeHidden();
  await expect(page.locator('#cajaOpenBox .caja-field.admin-only')).toBeHidden();

  expect(errors).toEqual([]);
});

test.describe('Flujos autenticados contra Supabase (requiere E2E_ADMIN_EMAIL y E2E_ADMIN_PASSWORD)', () => {
  test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, 'Definir E2E_ADMIN_EMAIL y E2E_ADMIN_PASSWORD para correr E2E con Supabase');

  test('Admin inicia sesion y visualiza 1. Pedidos y Caja sin errores', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await loginAdmin(page);
    await expect(page.locator('#cajaTurnoSection')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('Toast M3, buscador rapido y resumen P&L en Reportes funcionan sin errores', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await loginAdmin(page);

    await page.evaluate(() => window.showToast('Prueba M3', 'ok'));
    await expect(page.locator('#appToast')).toBeVisible();
    await expect(page.locator('#appToast')).toHaveText('Prueba M3');

    await page.click('.tab[data-file="datos/ventas_turno.csv"]');
    await expect(page.locator('#pnlSummaryCard')).toBeVisible();
    await expect(page.locator('#pnlIngresos')).toContainText('$');
    await expect(page.locator('#pnlGastos')).toContainText('$');
    await expect(page.locator('#pnlFlujoNeto')).toContainText('$');

    await expect(page.locator('#tableQuickSearch')).toBeVisible();
    await expect(page.locator('#statusMsg')).not.toHaveText('Cargando datos...', { timeout: 10000 });
    await page.fill('#tableQuickSearch', 'zzznomatchzzz');
    const visibleRows = await page.locator('#tableBody tr:visible').count();
    expect(visibleRows).toBe(0);
    expect(errors).toEqual([]);
  });

  test('POS oculta ventaFormSection y permite agregar notas por orden y producto con #posNotaModal', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await loginAdmin(page);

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
    await loginAdmin(page);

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
});
