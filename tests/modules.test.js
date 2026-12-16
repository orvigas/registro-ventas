import test from 'node:test';
import assert from 'node:assert/strict';

// Mocks mínimos de DOM para probar módulos ES en Node
globalThis.window = { prompt: () => null, alert: () => {}, addEventListener: () => {} };
globalThis.document = {
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
};
globalThis.localStorage = { getItem: () => '[]', setItem: () => {}, removeItem: () => {} };

const { getLocalDateISO, getWeekRangeISO, resolveMetodoPagoId, escapeHTML } = await import('../js/supabase.js');
const { CRUD_SCHEMAS, getCrudState, setEditingCrudId } = await import('../js/crud.js');
const { getCatalogoProductos, OFFLINE_QUEUE_KEY, parseVentaNota } = await import('../js/ventas.js');
const {
  setPosTurno,
  renderPosCatalog,
  renderPosTicket,
  validateCashPayment,
  applyKeypadKey,
  buildVentasRows,
} = await import('../js/pos.js');
const { getActiveTurnoCaja, calcArqueo, validateCajaClose, validateCajaOpenFondo, resetCajaState } = await import('../js/caja.js');
const { requireAdminPin } = await import('../js/auth-pin.js');
const { openTicketPreview, initTicketModal, encodeEscPosCP850, buildEscPosTicket } = await import('../js/ticket.js');
const { calcPuntoEquilibrio, DEFAULT_MARGEN_PONDERADO } = await import('../js/kpis.js');
const { clearLoggerCache } = await import('../js/logger.js');

test('crud.js exporta esquemas validos para insumos, gastos, mermas, promociones y mesas', () => {
  assert.ok(CRUD_SCHEMAS.insumos.length >= 8);
  assert.ok(CRUD_SCHEMAS.gastos_operativos.length >= 6);
  assert.ok(CRUD_SCHEMAS.mermas.length >= 6);
  assert.ok(CRUD_SCHEMAS.promociones.length >= 7);
  assert.ok(CRUD_SCHEMAS.mesas.length === 2);
  setEditingCrudId(42);
  assert.deepEqual(getCrudState(), { currentCrudTable: null });
});

test('ventas.js mantiene catalogo fallback con Birriamen y Molote de Tinga', () => {
  const prods = getCatalogoProductos();
  assert.ok(prods.length >= 25);
  assert.ok(prods.some((p) => p.nombre === 'Birriamen' && p.precio_mxn === 125));
  assert.ok(prods.some((p) => p.nombre === 'Molote de Tinga' && p.precio_mxn === 30));
  assert.equal(OFFLINE_QUEUE_KEY, 'birria_offline_queue');
});

test('pos.js permite cambiar turno y renderizar sin errores cuando no hay DOM', () => {
  assert.doesNotThrow(() => {
    setPosTurno('Martes a Viernes');
    renderPosCatalog('Alimentos');
    renderPosTicket();
  });
});

test('caja.js inicia sin turno activo', () => {
  assert.equal(getActiveTurnoCaja(), null);
});

test('auth-pin.js autoriza directamente al rol administrador', async () => {
  const ok = await requireAdminPin('administrador');
  assert.equal(ok, true);
});

test('ticket.js no falla al llamarse sin DOM montado', () => {
  assert.doesNotThrow(() => {
    openTicketPreview({ fecha: '2026-12-14', turno: 'Fin', producto: 'Taco', unidades: 1, precio: 30, total: 30, metodo: 'Efectivo' });
    initTicketModal();
  });
});

test('getLocalDateISO usa zona horaria America/Mexico_City (evita salto UTC nocturno)', () => {
  // 2026-12-16 03:30 UTC es 2026-12-15 21:30 en CDMX (UTC-6)
  const utcNight = new Date('2026-12-16T03:30:00Z');
  assert.equal(getLocalDateISO(utcNight), '2026-12-15');
  const range = getWeekRangeISO(utcNight);
  assert.equal(range.mondayIso, '2026-12-14');
  assert.equal(range.sundayIso, '2026-12-20');
});

test('resolveMetodoPagoId resuelve Efectivo, Transferencia y Tarjeta', () => {
  assert.equal(resolveMetodoPagoId('Efectivo'), 1);
  assert.equal(resolveMetodoPagoId('Transferencia'), 2);
  assert.equal(resolveMetodoPagoId('Tarjeta'), 4);
});

test('validateCashPayment valida monto recibido >= total en efectivo', () => {
  assert.equal(validateCashPayment('Efectivo', '', 90).valid, false);
  assert.equal(validateCashPayment('Efectivo', '50', 90).valid, false);
  const exact = validateCashPayment('Efectivo', '90', 90);
  assert.equal(exact.valid, true);
  assert.equal(exact.cambio, 0);
  const over = validateCashPayment('Efectivo', '100', 90);
  assert.equal(over.valid, true);
  assert.equal(over.cambio, 10);
  assert.equal(validateCashPayment('Tarjeta', '', 90).valid, true);
  assert.equal(validateCashPayment('Transferencia', '0', 90).valid, true);
});

test('applyKeypadKey maneja decimales, borrado y reemplazo inicial sin multiples puntos', () => {
  let st = applyKeypadKey('90.00', '1', true);
  assert.equal(st.value, '1');
  assert.equal(st.isInitialDefault, false);

  st = applyKeypadKey(st.value, '.', st.isInitialDefault);
  assert.equal(st.value, '1.');

  st = applyKeypadKey(st.value, '.', st.isInitialDefault);
  assert.equal(st.value, '1.');

  st = applyKeypadKey(st.value, '5', st.isInitialDefault);
  assert.equal(st.value, '1.5');

  st = applyKeypadKey('90.00', '.', true);
  assert.equal(st.value, '0.');

  st = applyKeypadKey('12', 'del', false);
  assert.equal(st.value, '1');
});

test('buildVentasRows cobra empaque una sola vez por orden Para Llevar y conserva notas', () => {
  const rowsLlevar = buildVentasRows({
    items: [
      { producto_id: 1, producto: 'Taco', unidades: 2, precio: 30, notas: 'Sin cebolla' },
      { producto_id: 2, producto: 'Refresco', unidades: 1, precio: 30, notas: '' },
    ],
    fecha: '2026-12-15',
    turno_id: 1,
    turno_caja_id: 7,
    tipo: 'Para Llevar',
    mesa: 'Para llevar',
    metodo_pago_id: 4,
    orderNota: 'Bien dorados',
    empaqueUnit: 4,
  });
  assert.equal(rowsLlevar.length, 2);
  assert.equal(rowsLlevar[0].costo_empaque_unitario_mxn, 4);
  assert.equal(rowsLlevar[1].costo_empaque_unitario_mxn, 0);
  assert.equal(rowsLlevar[0].turno_caja_id, 7);
  assert.equal(rowsLlevar[0].metodo_pago_id, 4);
  assert.ok(rowsLlevar[0].notas.includes('Bien dorados'));
  assert.ok(rowsLlevar[0].notas.includes('Sin cebolla'));

  const rowsComer = buildVentasRows({
    items: [{ producto_id: 1, producto: 'Taco', unidades: 2, precio: 30, notas: '' }],
    fecha: '2026-12-15',
    turno_id: 1,
    tipo: 'Comer Aquí',
    mesa: 'Mesa 2',
  });
  assert.equal(rowsComer[0].costo_empaque_unitario_mxn, 0);
});

test('calcArqueo calcula Fondo + Ventas Efectivo - Gastos y separa Tarjeta/Transferencia', () => {
  const arq = calcArqueo({
    fondoInicial: 500,
    ventas: [
      { ingreso_bruto_mxn: 300, metodos_pago: { nombre: 'Efectivo' } },
      { ingreso_bruto_mxn: 150, metodos_pago: { nombre: 'Tarjeta' } },
      { ingreso_bruto_mxn: 200, metodos_pago: { nombre: 'Transferencia' } },
    ],
    gastos: [{ monto_mxn: 80 }],
  });
  assert.equal(arq.ventasEfectivo, 300);
  assert.equal(arq.ventasTarjeta, 150);
  assert.equal(arq.ventasTransferencia, 200);
  assert.equal(arq.totalGastos, 80);
  assert.equal(arq.efectivoEsperado, 720);
});

test('validateCajaClose impide cerrar con campo vacio o negativo y acepta cero o monto valido', () => {
  assert.equal(validateCajaClose('').valid, false);
  assert.equal(validateCajaClose('   ').valid, false);
  assert.equal(validateCajaClose('-10').valid, false);
  assert.equal(validateCajaClose('0').valid, true);
  assert.equal(validateCajaClose('0').contado, 0);
  assert.equal(validateCajaClose('1250.50').valid, true);
  assert.equal(validateCajaClose('1250.50').contado, 1250.5);
});

test('encodeEscPosCP850 y buildEscPosTicket codifican caracteres espanoles en CP850 con folio y cambio', async () => {
  const bytes = encodeEscPosCP850('Muñeco ¡Éxito!\u00a0');
  assert.equal(bytes[2], 0xa4); // ñ en CP850
  assert.equal(bytes[7], 0xad); // ¡ en CP850
  assert.equal(bytes[8], 0x90); // É en CP850
  assert.equal(bytes[14], 0x20); // NBSP -> espacio normal

  const ticketBytes = await buildEscPosTicket({
    folio: 'V-101',
    fecha: '2026-12-15',
    turno: 'Fin de semana',
    mesa: 'Mesa 1',
    metodo: 'Efectivo',
    total: 90,
    recibido: 100,
    cambio: 10,
    ordenNotas: 'Sin cebolla',
    lista: [{ producto: 'Orden Quesabirrias', unidades: 1, precio: 90, total: 90, notas: 'Dorada' }],
  }, '58mm');
  assert.ok(ticketBytes.length > 50);
  // Verifica comando ESC t 2 (CP850)
  assert.equal(ticketBytes[0], 0x1b);
  assert.equal(ticketBytes[1], 0x40);
  assert.equal(ticketBytes[2], 0x1b);
  assert.equal(ticketBytes[3], 0x74);
  assert.equal(ticketBytes[4], 0x02);
});

test('escapeHTML sanitiza caracteres peligrosos contra XSS', () => {
  assert.equal(escapeHTML('<img src=x onerror="alert(1)">'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
  assert.equal(escapeHTML("Taco's & Birria"), 'Taco&#39;s &amp; Birria');
  assert.equal(escapeHTML(null), '');
});

test('validateCajaOpenFondo rechaza negativos/NaN y acepta vacio o >= 0', () => {
  assert.equal(validateCajaOpenFondo('-50').valid, false);
  assert.equal(validateCajaOpenFondo('abc').valid, false);
  assert.equal(validateCajaOpenFondo('').valid, true);
  assert.equal(validateCajaOpenFondo('').fondo, 0);
  assert.equal(validateCajaOpenFondo('500').valid, true);
  assert.equal(validateCajaOpenFondo('500').fondo, 500);
});

test('resetCajaState limpia activeTurnoCaja sin errores', () => {
  assert.doesNotThrow(() => resetCajaState());
  assert.equal(getActiveTurnoCaja(), null);
});

test('parseVentaNota separa tipo, mesa y notas sin confundir Para Llevar con nota', () => {
  assert.deepEqual(parseVentaNota('Para Llevar | Sin cebolla'), {
    tipo: 'Para Llevar',
    mesaLabel: 'Para llevar',
    ordenNotas: 'Sin cebolla',
  });
  assert.deepEqual(parseVentaNota('Para Llevar | Para llevar | Bien dorados'), {
    tipo: 'Para Llevar',
    mesaLabel: 'Para llevar',
    ordenNotas: 'Bien dorados',
  });
  assert.deepEqual(parseVentaNota('Comer Aquí | Mesa 3 | Sin cilantro | Comanda #12'), {
    tipo: 'Comer Aquí',
    mesaLabel: 'Mesa 3',
    ordenNotas: 'Sin cilantro',
  });
});

test('calcPuntoEquilibrio parametriza margen ponderado manteniendo fallback 0.4167', () => {
  assert.equal(DEFAULT_MARGEN_PONDERADO, 0.4167);
  assert.ok(Math.abs(calcPuntoEquilibrio(5242.31) - 5242.31 / 0.4167) < 0.01);
  assert.equal(calcPuntoEquilibrio(5000, 0.5), 10000);
  assert.ok(Math.abs(calcPuntoEquilibrio(5000, -1) - 5000 / 0.4167) < 0.01);
});

test('clearLoggerCache se ejecuta sin errores', () => {
  assert.doesNotThrow(() => clearLoggerCache());
});
