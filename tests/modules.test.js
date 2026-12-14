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

const { CRUD_SCHEMAS, getCrudState, setEditingCrudId } = await import('../js/crud.js');
const { getCatalogoProductos, OFFLINE_QUEUE_KEY } = await import('../js/ventas.js');
const { setPosTurno, renderPosCatalog, renderPosTicket } = await import('../js/pos.js');
const { getActiveTurnoCaja } = await import('../js/caja.js');
const { requireAdminPin } = await import('../js/auth-pin.js');
const { openTicketPreview, initTicketModal } = await import('../js/ticket.js');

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
