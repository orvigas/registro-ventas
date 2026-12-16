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

export function escapeHTML(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const MX_DATE_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Mexico_City',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function getLocalDateISO(date = new Date()) {
  const parts = MX_DATE_FMT.formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return `${y}-${m}-${d}`;
}

export function getWeekRangeISO(date = new Date()) {
  const todayIso = getLocalDateISO(date);
  const [y, m, d] = todayIso.split('-').map(Number);
  const utcNoon = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const dow = utcNoon.getUTCDay() === 0 ? 7 : utcNoon.getUTCDay();
  const monday = new Date(utcNoon);
  monday.setUTCDate(utcNoon.getUTCDate() - dow + 1);
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  return {
    mondayIso: monday.toISOString().slice(0, 10),
    sundayIso: sunday.toISOString().slice(0, 10),
  };
}

let metodosPagoMap = {
  efectivo: 1,
  transferencia: 2,
  'efectivo / transferencia': 3,
  tarjeta: 4,
};

export async function loadMetodosPago() {
  if (!sb) return metodosPagoMap;
  const { data, error } = await sb.from('metodos_pago').select('id,nombre');
  if (!error && Array.isArray(data) && data.length > 0) {
    const next = { ...metodosPagoMap };
    data.forEach((m) => {
      if (m.nombre) next[m.nombre.trim().toLowerCase()] = Number(m.id);
    });
    metodosPagoMap = next;
  }
  return metodosPagoMap;
}

export function resolveMetodoPagoId(nombre) {
  const key = String(nombre || 'Efectivo').trim().toLowerCase();
  return metodosPagoMap[key] || 1;
}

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
