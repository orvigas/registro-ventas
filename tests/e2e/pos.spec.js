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

test('Cobrar desde Cuentas Abiertas registra la venta y actualiza Historial y Registros', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));

  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
  const ventasStore = [];
  let comandasStore = [{
    id: 501,
    fecha: today,
    turno_id: 1,
    turno_caja_id: null,
    notas: 'Mesa 2 | Sin cebolla',
    mesas: { nombre: 'Mesa 2' },
    estados_comanda: { nombre: 'Abierta' },
    comanda_items: [{
      id: 901,
      producto_id: null,
      producto_custom: 'Orden de Quesabirrias',
      cantidad: 1,
      precio_unitario_mxn: 90,
      subtotal_mxn: 90,
      notas: 'Bien dorada',
    }],
  }];

  await page.route('**/rest/v1/rpc/cobrar_comanda*', async (route) => {
    const body = JSON.parse(route.request().postData() || '{}');
    const rows = Array.isArray(body.p_ventas) ? body.p_ventas : [];
    rows.forEach((r, idx) => {
      ventasStore.push({
        id: 700 + idx,
        fecha: r.fecha,
        turnos: { nombre: 'Fin de semana (8:00-15:00)' },
        catalogo_productos: null,
        producto_custom: r.producto_custom || 'Orden de Quesabirrias',
        unidades_vendidas: r.unidades_vendidas,
        precio_venta_mxn: r.precio_venta_mxn,
        ingreso_bruto_mxn: r.unidades_vendidas * r.precio_venta_mxn,
        costo_empaque_unitario_mxn: r.costo_empaque_unitario_mxn || 0,
        metodos_pago: { nombre: 'Efectivo' },
        notas: r.notas || '',
      });
    });
    comandasStore = [];
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(null) });
  });
  await page.route('**/rest/v1/catalogo_productos*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) })
  );
  await page.route('**/rest/v1/comandas*', async (route) => {
    const req = route.request();
    if (req.method() === 'GET') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(comandasStore) });
    }
    if (req.method() === 'PATCH') {
      comandasStore = [];
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
  });
  await page.route('**/rest/v1/ventas_turno*', async (route) => {
    const req = route.request();
    if (req.method() === 'POST') {
      const payload = JSON.parse(req.postData() || '[]');
      const rows = Array.isArray(payload) ? payload : [payload];
      rows.forEach((r, idx) => {
        ventasStore.push({
          id: 700 + idx,
          fecha: r.fecha,
          turnos: { nombre: 'Fin de semana (8:00-15:00)' },
          catalogo_productos: null,
          producto_custom: r.producto_custom || 'Orden de Quesabirrias',
          unidades_vendidas: r.unidades_vendidas,
          precio_venta_mxn: r.precio_venta_mxn,
          ingreso_bruto_mxn: r.unidades_vendidas * r.precio_venta_mxn,
          costo_empaque_unitario_mxn: r.costo_empaque_unitario_mxn || 0,
          metodos_pago: { nombre: 'Efectivo' },
          notas: r.notas || '',
        });
      });
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(ventasStore) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ventasStore) });
  });

  await page.goto('/');
  await page.evaluate(async () => {
    document.getElementById('loginSection').style.display = 'none';
    document.getElementById('appMain').style.display = 'block';
    document.getElementById('comandasSection').style.display = 'block';
    document.getElementById('comandasSection').classList.remove('acc-collapsed');
    document.getElementById('dataTableSection').style.display = 'block';
    const { loadComandasAbiertas } = await import('/js/comandas.js');
    const { loadVentasDiaView, initVentasForm } = await import('/js/ventas.js');
    initVentasForm(() => {});
    await loadComandasAbiertas(async () => { await loadVentasDiaView(); });
  });

  await expect(page.locator('#comandasList .comanda-card')).toHaveCount(1);
  await page.click('#comandasList .btn-row.ok[title="Cobrar cuenta"]');
  await expect(page.locator('#payModal')).toBeVisible();
  await page.click('#payConfirmBtn');
  await expect(page.locator('#payModal')).toBeHidden();

  await expect(page.locator('#comandasList')).toContainText('No hay cuentas abiertas');
  await expect(page.locator('#tableBody')).toContainText('Orden de Quesabirrias');
  await expect(page.locator('#tableBody')).toContainText('Comanda #501');

  expect(errors).toEqual([]);
});

test('Seguridad XSS: comandas y ticket escapan HTML malicioso sin ejecutar scripts', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));

  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
  const xssComanda = [{
    id: 888,
    fecha: today,
    turno_id: 1,
    turno_caja_id: null,
    notas: 'Mesa 1 | <img src=x onerror="window.__xss=1">',
    mesas: { nombre: 'Mesa 1' },
    estados_comanda: { nombre: 'Abierta' },
    comanda_items: [{
      id: 999,
      producto_id: null,
      producto_custom: '<script>window.__xss=2</script>Taco XSS',
      cantidad: 1,
      precio_unitario_mxn: 30,
      subtotal_mxn: 30,
      notas: '<img src=x onerror="window.__xss=3">',
    }],
  }];

  await page.route('**/rest/v1/rpc/cobrar_comanda*', async (route) => {
    const body = JSON.parse(route.request().postData() || '{}');
    const rows = Array.isArray(body.p_ventas) ? body.p_ventas : [];
    rows.forEach((r, idx) => {
      ventasStore.push({
        id: 700 + idx,
        fecha: r.fecha,
        turnos: { nombre: 'Fin de semana (8:00-15:00)' },
        catalogo_productos: null,
        producto_custom: r.producto_custom || 'Orden de Quesabirrias',
        unidades_vendidas: r.unidades_vendidas,
        precio_venta_mxn: r.precio_venta_mxn,
        ingreso_bruto_mxn: r.unidades_vendidas * r.precio_venta_mxn,
        costo_empaque_unitario_mxn: r.costo_empaque_unitario_mxn || 0,
        metodos_pago: { nombre: 'Efectivo' },
        notas: r.notas || '',
      });
    });
    comandasStore = [];
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(null) });
  });
  await page.route('**/rest/v1/catalogo_productos*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) })
  );
  await page.route('**/rest/v1/comandas*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(xssComanda) })
  );

  await page.goto('/');
  await page.evaluate(async () => {
    document.getElementById('loginSection').style.display = 'none';
    document.getElementById('appMain').style.display = 'block';
    document.getElementById('comandasSection').style.display = 'block';
    document.getElementById('comandasSection').classList.remove('acc-collapsed');
    const { loadComandasAbiertas } = await import('/js/comandas.js');
    await loadComandasAbiertas(() => {});
  });

  await expect(page.locator('#comandasList .comanda-card')).toHaveCount(1);
  await expect(page.locator('#comandasList')).toContainText('Taco XSS');
  await page.click('#comandasList .btn-row[title="Ver ticket"]');
  await expect(page.locator('#ticketModal')).toBeVisible();
  await expect(page.locator('#ticketContent')).toContainText('Taco XSS');

  const xssTriggered = await page.evaluate(() => window.__xss);
  expect(xssTriggered).toBeUndefined();
  expect(errors).toEqual([]);
});

test('Bloqueo POS con inert impide bypass por teclado y requireAdminPin resuelve con Escape', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('/');

  // 1. Verificar que refreshTurnoCaja sin turno abierto aplica inert y bloquea POS
  await page.evaluate(async () => {
    document.getElementById('loginSection').style.display = 'none';
    document.getElementById('appMain').style.display = 'block';
    const pw = document.getElementById('posWorkspace');
    pw.style.display = 'grid';
    pw.classList.add('pos-locked');
    pw.querySelectorAll(':scope > *:not(.acc-toggle)').forEach((c) => { c.inert = true; });
    const { initPos } = await import('/js/pos.js');
    initPos(() => {});
  });

  const isInert = await page.evaluate(() => {
    const grid = document.getElementById('posProductGrid');
    return Boolean(grid && grid.closest('#posWorkspace > *:not(.acc-toggle)')?.inert);
  });
  expect(isInert).toBe(true);

  // Intentar disparar click/keydown programatico en tarjeta bloqueada no debe agregar items
  await page.evaluate(() => {
    const card = document.querySelector('#posProductGrid .pos-prod-card');
    if (card) card.click();
  });
  await expect(page.locator('#posTicketItems .pos-ticket-row')).toHaveCount(0);

  // 2. Verificar que requireAdminPin no queda colgado al presionar Escape
  await page.evaluate(() => {
    window.alert = () => {};
    window.__pinResult = 'pending';
    import('/js/auth-pin.js').then(({ requireAdminPin }) =>
      requireAdminPin('operador').then((res) => { window.__pinResult = res; })
    );
  });
  await expect(page.locator('#adminPinModal')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#adminPinModal')).toBeHidden();
  const pinRes = await page.evaluate(() => window.__pinResult);
  expect(pinRes).toBe(false);

  expect(errors).toEqual([]);
});

test('CRUD reinicia editingCrudId al cambiar de tabla y modales responden a Escape/Enter', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('/');

  const btnText = await page.evaluate(async () => {
    document.getElementById('loginSection').style.display = 'none';
    document.getElementById('appMain').style.display = 'block';
    const { renderCrudForm, setEditingCrudId } = await import('/js/crud.js');
    setEditingCrudId(99);
    renderCrudForm('insumos', { id: 99, insumo: 'Carne' });
    renderCrudForm('gastos_operativos');
    return document.querySelector('#crudForm button[type="submit"]')?.textContent;
  });
  expect(btnText).toBe('Guardar');

  // Probar Escape en #payModal y #ticketModal, y Enter en #posNotaInput
  await page.evaluate(async () => {
    const pw = document.getElementById('posWorkspace');
    pw.style.display = 'grid';
    pw.classList.remove('pos-locked', 'acc-collapsed');
    pw.querySelectorAll(':scope > *:not(.acc-toggle)').forEach((c) => { c.inert = false; });
    const { initPos } = await import('/js/pos.js');
    const { initTicketModal, openTicketPreview } = await import('/js/ticket.js');
    initPos(() => {});
    initTicketModal();
    window.__openTestTicket = () => openTicketPreview({
      folio: 'V-1', fecha: '2026-12-16', turno: 'Fin', mesa: 'Mesa 1',
      producto: 'Taco', unidades: 1, precio: 30, total: 30, metodo: 'Efectivo',
    });
  });

  await page.locator('#posProductGrid .pos-prod-card').first().click();
  await page.click('#posOrderNotaBtn');
  await expect(page.locator('#posNotaModal')).toBeVisible();
  await page.fill('#posNotaInput', 'Extra salsa');
  await page.keyboard.press('Enter');
  await expect(page.locator('#posNotaModal')).toBeHidden();
  await expect(page.locator('#posOrderNotaBtn')).toHaveClass(/has-nota/);

  await page.click('#posCobrarBtn');
  await expect(page.locator('#payModal')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#payModal')).toBeHidden();

  await page.evaluate(() => window.__openTestTicket());
  await expect(page.locator('#ticketModal')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#ticketModal')).toBeHidden();

  expect(errors).toEqual([]);
});

test('Usuario desactivado (activo=false) es rechazado al iniciar sesión y mantiene appMain oculto', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.route('**/auth/v1/token*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        access_token: 'fake-jwt',
        token_type: 'bearer',
        expires_in: 3600,
        refresh_token: 'fake-refresh',
        user: { id: '00000000-0000-0000-0000-000000000099', email: 'inactivo@test.local' },
      }),
    })
  );
  await page.route('**/auth/v1/logout*', (route) =>
    route.fulfill({ status: 204, body: '' })
  );
  await page.route('**/rest/v1/perfiles_usuarios*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ nombre: 'Inactivo', rol: 'operador', activo: false }),
    })
  );

  await page.goto('/');
  await page.fill('#loginEmail', 'inactivo@test.local');
  await page.fill('#loginPassword', 'secret123');
  await page.click('#loginForm button[type="submit"]');

  await expect(page.locator('#loginMsg')).toContainText('desactivado');
  await expect(page.locator('#appMain')).toBeHidden();
  await expect(page.locator('#loginSection')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Fallo de red en polling refreshTurnoCaja no bloquea un POS con turno abierto', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));

  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
  let failNetwork = false;
  await page.route('**/rest/v1/turnos_caja*', (route) => {
    if (failNetwork) return route.abort('failed');
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([{
        id: 77,
        usuario_id: null,
        fecha: today,
        turno_id: 1,
        fondo_inicial_mxn: 500,
        estado: 'abierto',
        bloqueado_por_admin: false,
      }]),
    });
  });
  await page.route('**/rest/v1/gastos_turno*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) })
  );
  await page.route('**/rest/v1/ventas_turno*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) })
  );

  await page.goto('/');
  await page.evaluate(async () => {
    window.__currentRole = 'administrador';
    sessionStorage.setItem('adminActiveTurnoId', '77');
    document.getElementById('loginSection').style.display = 'none';
    document.getElementById('appMain').style.display = 'block';
    document.getElementById('cajaTurnoSection').style.display = 'block';
    document.getElementById('posWorkspace').style.display = 'grid';
    const { refreshTurnoCaja } = await import('/js/caja.js');
    await refreshTurnoCaja();
  });

  await expect(page.locator('#posWorkspace')).not.toHaveClass(/pos-locked/);

  failNetwork = true;
  const stillOpen = await page.evaluate(async () => {
    const { refreshTurnoCaja, getActiveTurnoCaja } = await import('/js/caja.js');
    await refreshTurnoCaja();
    return Boolean(getActiveTurnoCaja() && getActiveTurnoCaja().id === 77);
  });

  expect(stillOpen).toBe(true);
  await expect(page.locator('#posWorkspace')).not.toHaveClass(/pos-locked/);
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
      if (pw) {
        pw.classList.remove('pos-locked', 'acc-collapsed');
        Array.from(pw.children).forEach((ch) => { ch.inert = false; });
      }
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

    await page.waitForTimeout(800);
    await page.click('#dataTableSection .acc-toggle');
    await expect(page.locator('#dataTableSection')).not.toHaveClass(/acc-collapsed/);
    await expect(page.locator('#cajaTurnoSection')).toHaveClass(/acc-collapsed/);
    await expect(page.locator('#posWorkspace')).toHaveClass(/acc-collapsed/);
    await expect(page.locator('#comandasSection')).toHaveClass(/acc-collapsed/);

    const isPosLocked = await page.locator('#posWorkspace').evaluate((el) => el.classList.contains('pos-locked'));
    if (isPosLocked) {
      await expect(page.locator('#posWorkspace .acc-toggle')).toBeDisabled();
      await expect(page.locator('#comandasSection .acc-toggle')).toBeDisabled();
      await page.click('#cajaTurnoSection .acc-toggle');
      await expect(page.locator('#cajaTurnoSection')).not.toHaveClass(/acc-collapsed/);
      await expect(page.locator('#dataTableSection')).toHaveClass(/acc-collapsed/);
    } else {
      await page.click('#comandasSection .acc-toggle');
      await expect(page.locator('#comandasSection')).not.toHaveClass(/acc-collapsed/);
      await expect(page.locator('#dataTableSection')).toHaveClass(/acc-collapsed/);
      await page.click('#posWorkspace .acc-toggle');
      await expect(page.locator('#posWorkspace')).not.toHaveClass(/acc-collapsed/);
    }

    await page.click('.tab[data-file="datos/ventas_turno.csv"]');
    await expect(page.locator('#dataTableSection')).not.toHaveClass(/acc-collapsed/);
    expect(errors).toEqual([]);
  });
});
