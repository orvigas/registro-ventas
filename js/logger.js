import { sb } from './supabase.js';

let cachedUser = null;

export function clearLoggerCache() {
  cachedUser = null;
}

async function getActor() {
  if (!sb) return { id: null, email: 'anon' };
  const { data: { session } } = await sb.auth.getSession();
  if (session && session.user) {
    if (!cachedUser || cachedUser.id !== session.user.id) {
      cachedUser = { id: session.user.id, email: session.user.email || 'sin-email' };
    }
    return cachedUser;
  }
  cachedUser = null;
  return { id: null, email: 'anon' };
}

async function writeLog(entry) {
  if (!sb) return;
  try {
    const actor = await getActor();
    await sb.from('audit_logs').insert([{
      correlation_id: entry.correlationId,
      usuario_id: actor.id,
      usuario_email: actor.email,
      rol: window.__currentRole || 'operador',
      modulo: entry.modulo,
      accion: entry.accion,
      paso: entry.paso,
      estado: entry.estado,
      detalle: entry.detalle ? String(entry.detalle).slice(0, 1000) : null,
    }]);
  } catch (_) {
    // El logger nunca debe interrumpir el flujo operativo
  }
}

export function startTrace(modulo, accion, detalleInicial = null) {
  const correlationId = (typeof crypto !== 'undefined' && crypto.randomUUID)
    ? crypto.randomUUID()
    : `tr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  writeLog({ correlationId, modulo, accion, paso: 'inicio', estado: 'info', detalle: detalleInicial });

  return {
    correlationId,
    step(paso, detalle = null) {
      writeLog({ correlationId, modulo, accion, paso, estado: 'info', detalle });
    },
    ok(detalle = null, paso = 'fin') {
      writeLog({ correlationId, modulo, accion, paso, estado: 'ok', detalle });
    },
    fail(err, paso = 'error') {
      const msg = err && err.message ? err.message : String(err || 'Error desconocido');
      writeLog({ correlationId, modulo, accion, paso, estado: 'error', detalle: msg });
    },
  };
}
