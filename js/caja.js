import { sb, fmtMXN, getLocalDateISO, escapeHTML } from './supabase.js';
import { setPosTurno } from './pos.js';
import { requireAdminPin } from './auth-pin.js';
import { startTrace } from './logger.js';

let activeTurnoCaja = null;
let lastLockedForOp = null;
let lastTurnoOpenState = null;
let lastEfectivoEsperado = 0;

const VENTAS_ACCORDION_IDS = ['cajaTurnoSection', 'posWorkspace', 'comandasSection', 'dataTableSection'];

export function validateCajaOpenFondo(rawVal) {
  const raw = String(rawVal ?? '').trim();
  if (raw === '') return { valid: true, fondo: 0 };
  const fondo = Number(raw);
  if (!Number.isFinite(fondo) || fondo < 0) {
    return { valid: false, fondo: 0, reason: 'El fondo inicial debe ser un monto válido mayor o igual a $0.00.' };
  }
  return { valid: true, fondo };
}

export function validateCajaClose(rawVal) {
  const raw = String(rawVal ?? '').trim();
  if (raw === '') {
    return { valid: false, contado: 0, reason: 'Ingresa el efectivo contado al cierre antes de cerrar el turno.' };
  }
  const contado = Number(raw);
  if (!Number.isFinite(contado) || contado < 0) {
    return { valid: false, contado: 0, reason: 'Ingresa un monto válido de efectivo contado al cierre.' };
  }
  return { valid: true, contado };
}

export function calcArqueo({ fondoInicial = 0, ventas = [], gastos = [] }) {
  let ventasEfectivo = 0;
  let ventasTarjeta = 0;
  let ventasTransferencia = 0;

  (ventas || []).forEach((v) => {
    const monto = Number(v.ingreso_bruto_mxn ?? (Number(v.unidades_vendidas || 0) * Number(v.precio_venta_mxn || 0))) || 0;
    const metodo = String(v.metodos_pago?.nombre || v.metodo || 'Efectivo').trim().toLowerCase();
    if (metodo.includes('tarjeta')) ventasTarjeta += monto;
    else if (metodo.includes('transferencia')) ventasTransferencia += monto;
    else ventasEfectivo += monto;
  });

  const totalGastos = (gastos || []).reduce((s, g) => s + (Number(g.monto_mxn) || 0), 0);
  const fondo = Number(fondoInicial) || 0;
  const efectivoEsperado = fondo + ventasEfectivo - totalGastos;

  return {
    fondo,
    ventasEfectivo,
    ventasTarjeta,
    ventasTransferencia,
    totalGastos,
    efectivoEsperado,
  };
}

function updateArqueoDiferencia() {
  const inp = document.getElementById('cajaEfectivoCierre');
  const difEl = document.getElementById('arqDiferencia');
  const wrapEl = document.getElementById('arqDiferenciaWrap');
  if (!inp || !difEl) return;
  const raw = inp.value.trim();
  if (raw === '') {
    difEl.textContent = '—';
    if (wrapEl) wrapEl.className = 'caja-arqueo-item';
    return;
  }
  const contado = Number(raw);
  if (!Number.isFinite(contado)) {
    difEl.textContent = 'Inválido';
    if (wrapEl) wrapEl.className = 'caja-arqueo-item warn';
    return;
  }
  const diff = contado - lastEfectivoEsperado;
  if (Math.abs(diff) < 0.01) {
    difEl.textContent = 'Cuadrada ($0.00)';
    if (wrapEl) wrapEl.className = 'caja-arqueo-item highlight';
  } else if (diff > 0) {
    difEl.textContent = `Sobra ${fmtMXN(diff)}`;
    if (wrapEl) wrapEl.className = 'caja-arqueo-item highlight';
  } else {
    difEl.textContent = `Falta ${fmtMXN(Math.abs(diff))}`;
    if (wrapEl) wrapEl.className = 'caja-arqueo-item warn';
  }
}

async function loadArqueoTurno(turnoCaja, gastosRows = []) {
  if (!sb || !turnoCaja) return;
  const { data: ventas } = await sb
    .from('ventas_turno')
    .select('ingreso_bruto_mxn,unidades_vendidas,precio_venta_mxn,metodos_pago(nombre)')
    .or(`turno_caja_id.eq.${turnoCaja.id},and(turno_caja_id.is.null,fecha.eq.${turnoCaja.fecha},turno_id.eq.${turnoCaja.turno_id})`);

  const arq = calcArqueo({
    fondoInicial: turnoCaja.fondo_inicial_mxn,
    ventas: ventas || [],
    gastos: gastosRows,
  });
  lastEfectivoEsperado = arq.efectivoEsperado;

  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };
  setTxt('arqFondo', fmtMXN(arq.fondo));
  setTxt('arqEfectivo', fmtMXN(arq.ventasEfectivo));
  setTxt('arqTarjeta', fmtMXN(arq.ventasTarjeta));
  setTxt('arqTransferencia', fmtMXN(arq.ventasTransferencia));
  setTxt('arqGastos', fmtMXN(arq.totalGastos));
  setTxt('arqEsperado', fmtMXN(arq.efectivoEsperado));
  updateArqueoDiferencia();
}

export function setActiveVentasAccordion(sectionId) {
  if (typeof document === 'undefined') return;
  VENTAS_ACCORDION_IDS.forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    const isOpen = id === sectionId;
    el.classList.toggle('acc-collapsed', !isOpen);
    const toggle = el.querySelector('.acc-toggle');
    if (toggle) toggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  });
}

export function getActiveTurnoCaja() {
  return activeTurnoCaja;
}

export function resetCajaState() {
  activeTurnoCaja = null;
  lastLockedForOp = null;
  lastTurnoOpenState = null;
  lastEfectivoEsperado = 0;
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.removeItem('adminActiveTurnoId');
  }
}

function setSectionLocked(el, locked) {
  if (!el) return;
  const isLocked = Boolean(locked);
  el.classList.toggle('pos-locked', isLocked);
  const toggle = el.querySelector(':scope > .acc-toggle');
  if (toggle) {
    toggle.disabled = isLocked;
    if (isLocked) {
      el.classList.add('acc-collapsed');
      toggle.setAttribute('aria-expanded', 'false');
    }
  }
  el.querySelectorAll(':scope > *:not(.acc-toggle)').forEach((child) => {
    child.inert = isLocked;
  });
}

async function loadGastosTurno(turnoCajaId) {
  const sumEl = document.getElementById('gastosTurnoSummary');
  const listEl = document.getElementById('gastosTurnoList');
  if (!sumEl || !listEl || !sb || !turnoCajaId) return [];
  const { data } = await sb
    .from('gastos_turno')
    .select('id,concepto,monto_mxn')
    .eq('turno_caja_id', turnoCajaId)
    .order('id', { ascending: false });
  const rows = data || [];
  const total = rows.reduce((s, r) => s + Number(r.monto_mxn || 0), 0);
  sumEl.textContent = `Gastos del turno (${rows.length} · ${fmtMXN(total)})`;
  listEl.innerHTML = rows.length === 0
    ? '<li style="color: var(--muted);">Sin gastos registrados en este turno.</li>'
    : rows.map((r) => {
      const cEsc = escapeHTML(r.concepto);
      return `<li style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${cEsc}">${cEsc}</span><span style="display:inline-flex;align-items:center;gap:6px;flex-shrink:0;white-space:nowrap;"><strong>${fmtMXN(r.monto_mxn)}</strong><button type="button" class="btn-del-gasto" data-gasto-id="${Number(r.id)}" title="Eliminar gasto" aria-label="Eliminar ${cEsc}" style="border:none;background:transparent;color:var(--md-sys-color-error,#ba1a1a);cursor:pointer;padding:2px;display:inline-flex;align-items:center;justify-content:center;border-radius:6px;"><span class="material-symbols-outlined" style="font-size:16px;" aria-hidden="true">delete</span></button></span></li>`;
    }).join('');
  listEl.querySelectorAll('.btn-del-gasto').forEach((btn) => {
    btn.onclick = async () => {
      if (btn.disabled) return;
      btn.disabled = true;
      try {
        const trace = startTrace('caja', 'eliminar_gasto', `gasto_id=${btn.dataset.gastoId}`);
        const ok = await requireAdminPin(window.__currentRole);
        if (!ok) return trace.fail('Autorización denegada', 'pin_admin');
        const gastoId = Number(btn.dataset.gastoId);
        const { error } = await sb.from('gastos_turno').delete().eq('id', gastoId);
        if (error) {
          trace.fail(error, 'delete_gastos_turno');
          return window.alert(`Error al eliminar gasto: ${error.message}`);
        }
        trace.ok(`Gasto #${gastoId} eliminado`);
        const updatedGastos = await loadGastosTurno(turnoCajaId);
        await loadArqueoTurno(activeTurnoCaja, updatedGastos);
        if (typeof window.__onCajaSync === 'function') window.__onCajaSync();
      } finally {
        btn.disabled = false;
      }
    };
  });
  return rows;
}

export async function refreshTurnoCaja() {
  const sec = document.getElementById('cajaTurnoSection');
  const openBox = document.getElementById('cajaOpenBox');
  const activeBox = document.getElementById('cajaActiveBox');
  const statusEl = document.getElementById('cajaStatusText');
  const posWork = document.getElementById('posWorkspace');
  const comandasSec = document.getElementById('comandasSection');
  if (!sec || !sb) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  let session = null;
  let data = null;
  try {
    const { data: sessData, error: sessErr } = await sb.auth.getSession();
    if (sessErr) return;
    session = sessData ? sessData.session : null;

    const { data: turnosData, error } = await sb
      .from('turnos_caja')
      .select('*')
      .eq('estado', 'abierto')
      .order('id', { ascending: false });

    if (error || !turnosData) return;
    data = turnosData;
  } catch (_) {
    return;
  }
  const myUid = session ? session.user.id : null;
  const isAdmin = window.__currentRole === 'administrador';

  const openList = (data || []).filter((t) => {
    if (!isAdmin) return t.usuario_id === myUid;
    return true;
  });
  const cajaSel = document.getElementById('cajaSelect');
  const btnAbrir = document.getElementById('btnAbrirCaja');
  const turnoSel = document.getElementById('cajaTurnoSel');
  const fondoInp = document.getElementById('cajaFondoIni');

  if (cajaSel) {
    const prevVal = cajaSel.value;
    const cajaField = cajaSel.closest('.caja-field');
    if (cajaField) cajaField.style.display = isAdmin ? '' : 'none';
    cajaSel.style.display = isAdmin ? 'inline-block' : 'none';
    const sig = openList.map((t) => `${t.id}:${t.bloqueado_por_admin ? 1 : 0}:${t.fondo_inicial_mxn}`).join('|');
    if (cajaSel.dataset.sig !== sig) {
      cajaSel.dataset.sig = sig;
      cajaSel.innerHTML = '<option value="">+ Abrir nuevo turno</option>';
      openList.forEach((t) => {
        const opt = document.createElement('option');
        opt.value = String(t.id);
        const tLabel = t.turno_id === 2 ? 'Martes a Viernes' : 'Fin de semana (8:00-15:00)';
        opt.textContent = `Turno #${t.id} — ${tLabel} (${fmtMXN(t.fondo_inicial_mxn)})${t.bloqueado_por_admin ? ' [En revisión]' : ''}`;
        cajaSel.appendChild(opt);
      });
      if (prevVal && openList.some((t) => String(t.id) === prevVal)) {
        cajaSel.value = prevVal;
      }
    }
    cajaSel.onchange = () => {
      const hasSel = Boolean(cajaSel.value);
      if (btnAbrir) btnAbrir.textContent = hasSel ? 'Seleccionar Turno' : 'Abrir Turno / Caja';
      if (turnoSel) turnoSel.style.display = hasSel ? 'none' : 'inline-block';
      if (fondoInp) fondoInp.style.display = hasSel ? 'none' : 'inline-block';
    };
  }

  if (isAdmin) {
    const savedId = activeTurnoCaja ? activeTurnoCaja.id : Number(sessionStorage.getItem('adminActiveTurnoId') || 0);
    activeTurnoCaja = (savedId && (data || []).find((t) => t.id === savedId))
      || openList.find((t) => t.usuario_id === myUid)
      || null;
    if (activeTurnoCaja) sessionStorage.setItem('adminActiveTurnoId', String(activeTurnoCaja.id));
  } else {
    activeTurnoCaja = openList.length > 0 ? openList[0] : null;
  }

  const isTurnoOpen = Boolean(activeTurnoCaja);
  if (lastTurnoOpenState !== isTurnoOpen) {
    lastTurnoOpenState = isTurnoOpen;
    setActiveVentasAccordion(isTurnoOpen ? 'posWorkspace' : 'cajaTurnoSection');
  }

  const btnSoltar = document.getElementById('btnSoltarCaja');
  const isTakenOperatorCaja = isAdmin && activeTurnoCaja && (
    activeTurnoCaja.bloqueado_por_admin || (activeTurnoCaja.usuario_id && activeTurnoCaja.usuario_id !== myUid)
  );
  if (btnSoltar) btnSoltar.style.display = isTakenOperatorCaja ? 'inline-block' : 'none';

  if (!activeTurnoCaja) {
    if (openBox) openBox.style.display = 'flex';
    if (activeBox) activeBox.style.display = 'none';
    setSectionLocked(posWork, true);
    setSectionLocked(comandasSec, true);
  } else {
    if (openBox) openBox.style.display = 'none';
    if (activeBox) activeBox.style.display = 'flex';

    const lockedForOp = !isAdmin && activeTurnoCaja.bloqueado_por_admin;
    setSectionLocked(posWork, lockedForOp);
    setSectionLocked(comandasSec, lockedForOp);
    ['gastoTurnoConcepto', 'gastoTurnoMonto', 'btnGastoTurno', 'cajaEfectivoCierre', 'btnCerrarCaja'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.disabled = Boolean(lockedForOp);
    });
    if (activeBox) {
      activeBox.querySelectorAll(':scope > div').forEach((div) => div.classList.toggle('pos-locked', Boolean(lockedForOp)));
    }
    if (lastLockedForOp !== null && lastLockedForOp !== lockedForOp && typeof window.__onCajaSync === 'function') {
      window.__onCajaSync();
    }
    lastLockedForOp = lockedForOp;

    const tName = activeTurnoCaja.turno_id === 2 ? 'Martes a Viernes' : 'Fin de semana (8:00-15:00)';
    setPosTurno(tName);
    if (statusEl) {
      statusEl.textContent = lockedForOp
        ? 'Caja en revisión por Administrador — espera un momento.'
        : `Turno #${activeTurnoCaja.id} abierto (${tName}) — Fondo inicial: ${fmtMXN(activeTurnoCaja.fondo_inicial_mxn)}`;
    }
    const gastosRows = await loadGastosTurno(activeTurnoCaja.id);
    await loadArqueoTurno(activeTurnoCaja, gastosRows);
  }
}

export function initCajaHandlers(onChanged) {
  if (onChanged) window.__onCajaSync = onChanged;
  const btnAbrir = document.getElementById('btnAbrirCaja');
  const btnGasto = document.getElementById('btnGastoTurno');
  const btnCerrar = document.getElementById('btnCerrarCaja');
  const cierreInp = document.getElementById('cajaEfectivoCierre');

  if (cierreInp) {
    cierreInp.oninput = updateArqueoDiferencia;
  }

  if (btnAbrir) {
    btnAbrir.onclick = async () => {
      if (btnAbrir.disabled) return;
      btnAbrir.disabled = true;
      try {
        const cajaSel = document.getElementById('cajaSelect');
        const selId = cajaSel ? cajaSel.value : '';
        if (selId) {
          const { data: { session } } = await sb.auth.getSession();
          const myUid = session ? session.user.id : null;
          const { data } = await sb
            .from('turnos_caja')
            .select('*')
            .eq('id', Number(selId))
            .single();
          if (data) {
            if (window.__currentRole === 'administrador' && data.usuario_id && data.usuario_id !== myUid && !data.bloqueado_por_admin) {
              const { error: lockErr } = await sb
                .from('turnos_caja')
                .update({ bloqueado_por_admin: true })
                .eq('id', data.id);
              if (!lockErr) data.bloqueado_por_admin = true;
            }
            activeTurnoCaja = data;
            if (window.__currentRole === 'administrador') sessionStorage.setItem('adminActiveTurnoId', String(data.id));
          }
          await refreshTurnoCaja();
          if (onChanged) onChanged();
          return;
        }
        const fondoCheck = validateCajaOpenFondo(document.getElementById('cajaFondoIni').value);
        if (!fondoCheck.valid) {
          return window.alert(fondoCheck.reason);
        }
        const fondo = fondoCheck.fondo;
        const turno_id = Number(document.getElementById('cajaTurnoSel').value) || 1;
        const { data: { session } } = await sb.auth.getSession();
        const usuario_id = session ? session.user.id : null;
        if (usuario_id) {
          const { data: existingOpen } = await sb
            .from('turnos_caja')
            .select('*')
            .eq('usuario_id', usuario_id)
            .eq('estado', 'abierto')
            .limit(1);
          if (existingOpen && existingOpen.length > 0) {
            activeTurnoCaja = existingOpen[0];
            if (window.__currentRole === 'administrador') sessionStorage.setItem('adminActiveTurnoId', String(activeTurnoCaja.id));
            await refreshTurnoCaja();
            if (onChanged) onChanged();
            return;
          }
        }
        const { data: inserted, error } = await sb.from('turnos_caja').insert([{
          usuario_id,
          fecha: getLocalDateISO(),
          turno_id,
          fondo_inicial_mxn: fondo,
          estado: 'abierto',
        }]).select().single();
        if (error) return window.alert(`Error al abrir caja: ${error.message}`);
        if (inserted) activeTurnoCaja = inserted;
        await refreshTurnoCaja();
        if (onChanged) onChanged();
      } finally {
        btnAbrir.disabled = false;
      }
    };
  }

  if (btnGasto) {
    btnGasto.onclick = async () => {
      if (!activeTurnoCaja || btnGasto.disabled) return;
      if (window.__currentRole !== 'administrador' && activeTurnoCaja.bloqueado_por_admin) return;
      const concepto = document.getElementById('gastoTurnoConcepto').value.trim();
      const monto = Number(document.getElementById('gastoTurnoMonto').value);
      if (!concepto || !Number.isFinite(monto) || monto <= 0) return;
      btnGasto.disabled = true;
      try {
        const trace = startTrace('caja', 'registrar_gasto', `${concepto} (${fmtMXN(monto)})`);
        const { error } = await sb.from('gastos_turno').insert([{
          turno_caja_id: activeTurnoCaja.id,
          concepto,
          monto_mxn: monto,
        }]);
        if (error) {
          trace.fail(error, 'insert_gastos_turno');
          return window.alert(`Error: ${error.message}`);
        }
        trace.ok(`Gasto registrado en turno #${activeTurnoCaja.id}`);
        document.getElementById('gastoTurnoConcepto').value = '';
        document.getElementById('gastoTurnoMonto').value = '';
        const gastosRows = await loadGastosTurno(activeTurnoCaja.id);
        await loadArqueoTurno(activeTurnoCaja, gastosRows);
        if (onChanged) onChanged();
      } finally {
        btnGasto.disabled = false;
      }
    };
  }

  const isTurnoOpen = Boolean(activeTurnoCaja);
  if (lastTurnoOpenState !== isTurnoOpen) {
    lastTurnoOpenState = isTurnoOpen;
    setActiveVentasAccordion(isTurnoOpen ? 'posWorkspace' : 'cajaTurnoSection');
  }

  const btnSoltar = document.getElementById('btnSoltarCaja');
  if (btnSoltar) {
    btnSoltar.onclick = async () => {
      if (btnSoltar.disabled) return;
      btnSoltar.disabled = true;
      try {
        if (activeTurnoCaja) {
          await sb.from('turnos_caja').update({ bloqueado_por_admin: false }).eq('id', activeTurnoCaja.id);
        }
        activeTurnoCaja = null;
        sessionStorage.removeItem('adminActiveTurnoId');
        await refreshTurnoCaja();
        if (onChanged) onChanged();
      } finally {
        btnSoltar.disabled = false;
      }
    };
  }

  if (btnCerrar) {
    btnCerrar.onclick = async () => {
      if (!activeTurnoCaja || btnCerrar.disabled) return;
      if (window.__currentRole !== 'administrador' && activeTurnoCaja.bloqueado_por_admin) return;
      const closeCheck = validateCajaClose(document.getElementById('cajaEfectivoCierre').value);
      if (!closeCheck.valid) {
        return window.alert(closeCheck.reason);
      }
      const contado = closeCheck.contado;

      btnCerrar.disabled = true;
      try {
        const { count, error: errOpen } = await sb
          .from('comandas')
          .select('id', { count: 'exact', head: true })
          .in('estado_id', [1, 2, 3])
          .or(`turno_caja_id.eq.${activeTurnoCaja.id},and(turno_caja_id.is.null,fecha.eq.${activeTurnoCaja.fecha},turno_id.eq.${activeTurnoCaja.turno_id})`);
        if (errOpen) {
          return window.alert(`No se pudo verificar si hay cuentas abiertas: ${errOpen.message}`);
        }
        if (count > 0) {
          const msg = `No puedes cerrar la caja porque hay ${count} cuenta(s) abierta(s) en este turno. Cóbralas o cancélalas primero.`;
          const modal = document.getElementById('cajaAlertModal');
          const msgEl = document.getElementById('cajaAlertMsg');
          const closeBtn = document.getElementById('cajaAlertCloseBtn');
          if (modal && msgEl && closeBtn) {
            msgEl.textContent = msg;
            closeBtn.onclick = () => modal.close();
            modal.showModal();
            return;
          }
          return window.alert(msg);
        }

        const diff = contado - lastEfectivoEsperado;
        const diffMsg = Math.abs(diff) < 0.01
          ? 'Caja cuadrada ($0.00)'
          : diff > 0
            ? `Sobra ${fmtMXN(diff)}`
            : `Falta ${fmtMXN(Math.abs(diff))}`;
        const confirmed = window.confirm(
          `¿Confirmas cerrar el Turno #${activeTurnoCaja.id}?\n\nEfectivo esperado: ${fmtMXN(lastEfectivoEsperado)}\nEfectivo contado: ${fmtMXN(contado)}\nResultado: ${diffMsg}`
        );
        if (!confirmed) return;

        const trace = startTrace('caja', 'cerrar_caja', `turno=#${activeTurnoCaja.id}, efectivo=${contado}`);
        const { error } = await sb.from('turnos_caja').update({
          estado: 'cerrado',
          efectivo_cierre_mxn: contado,
          cerrado_en: new Date().toISOString(),
        }).eq('id', activeTurnoCaja.id);
        if (error) {
          trace.fail(error, 'update_turnos_caja_cerrar');
          return window.alert(`Error al cerrar caja: ${error.message}`);
        }
        trace.ok(`Turno #${activeTurnoCaja.id} cerrado`);
        sessionStorage.removeItem('adminActiveTurnoId');
        document.getElementById('cajaEfectivoCierre').value = '';
        await refreshTurnoCaja();
        if (onChanged) onChanged();
      } finally {
        btnCerrar.disabled = false;
      }
    };
  }
}

if (sb) {
  sb.channel('caja-lock')
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'turnos_caja' }, () => {
      refreshTurnoCaja();
    })
    .subscribe();

  setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    const sec = document.getElementById('cajaTurnoSection');
    if (sec && sec.style.display !== 'none') refreshTurnoCaja();
  }, 3000);
}
