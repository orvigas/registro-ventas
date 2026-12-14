import test from 'node:test';
import assert from 'node:assert/strict';
import { toWeekly, parseCSV } from '../js/supabase.js';

test('toWeekly convierte correctamente periodicidades a semanal', () => {
  assert.equal(Math.round(toWeekly(1950, 'Mensual')), 450);
  assert.equal(Math.round(toWeekly(800, 'Bimestral') * 100) / 100, 92.31);
  assert.equal(toWeekly(200, 'Quincenal'), 100);
  assert.equal(toWeekly(1800, 'Semanal'), 1800);
});

test('parseCSV parsea encabezados y filas limpiamente', () => {
  const csv = 'fecha,producto,precio\n2026-12-13,Taco,30.00\n';
  const parsed = parseCSV(csv);
  assert.deepEqual(parsed.headers, ['fecha', 'producto', 'precio']);
  assert.equal(parsed.rows.length, 1);
  assert.deepEqual(parsed.rows[0], ['2026-12-13', 'Taco', '30.00']);
});

test('Punto de equilibrio con nomina y sueldo base ($5,242.31 / 0.4167)', () => {
  const fijos = toWeekly(1950, 'Mensual') + toWeekly(800, 'Bimestral') + 1800 + 1800 + 600 + 500;
  const pe = fijos / 0.4167;
  assert.ok(pe > 12500 && pe < 12600, `PE esperado ~12580, obtenido ${pe}`);
});
