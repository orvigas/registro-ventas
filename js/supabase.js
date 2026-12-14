const SUPABASE_URL = 'https://uybqfvstrqdwbgwdlwfv.supabase.co';
const SUPABASE_KEY = 'sb_publishable_D7_z0bK-gVlQ6B69kotZfQ_fdXK7UsK';

export const sb =
  typeof window !== 'undefined' && window.supabase
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
    : null;

export const FILE_TO_TABLE = {
  'datos/promociones.csv': 'promociones',
  'datos/ventas_turno.csv': 'ventas_turno',
  'datos/gastos_operativos.csv': 'gastos_operativos',
  'datos/insumos.csv': 'insumos',
  'datos/mermas.csv': 'mermas',
  'datos/mesas.csv': 'mesas',
  'datos/perfiles_usuarios.csv': 'perfiles_usuarios',
};

export const DATE_COL_BY_TABLE = {
  ventas_turno: 'fecha',
  gastos_operativos: 'fecha',
  mermas: 'fecha',
  insumos: 'fecha_actualizacion',
};

export const fmtMXN = (n) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(n);

export function toWeekly(monto, periodicidad) {
  const p = (periodicidad || '').toLowerCase();
  if (p.includes('mensual')) return monto / 4.3333;
  if (p.includes('bimestral')) return monto / 8.6667;
  if (p.includes('quincenal')) return monto / 2;
  return monto;
}

export function parseCSV(text) {
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length === 0) return { headers: [], rows: [] };
  const splitLine = (line) => line.split(',').map((cell) => cell.trim());
  return {
    headers: splitLine(lines[0]),
    rows: lines.slice(1).map(splitLine),
  };
}
