import { sb, fmtMXN, getLocalDateISO, resolveMetodoPagoId, escapeHTML } from './supabase.js';
import { openTicketPreview } from './ticket.js';
import { requireAdminPin } from './auth-pin.js';
import { startTrace } from './logger.js';
import { getActiveTurnoCaja, refreshTurnoCaja } from './caja.js';
import { openPayModalForOrder, buildVentasRows } from './pos.js';
import { OFFLINE_QUEUE_KEY } from './ventas.js';

function isNetworkError(err) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const msg = String(err?.message || err || '');
  return /fetch|network|failed to fetch|timeout|connection/i.test(msg);
}

function isMissingRpcError(err) {
  if (!err) return false;
  const code = String(err.code || '');
  const msg = String(err.message || '');
  return code === 'PGRST202' || code === '42883' || /could not find the function|does not exist|404|401/i.test(msg);
}

function enqueueOfflineVentas(rows) {
  try {
    const cur = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || '[]');
    cur.push(...rows);
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(cur));
  } catch (_) {}
}

export async function addOrderToComanda({
  fecha,
  turno_id,
  turno_caja_id = null,
  mesa_id,
  mesaNombre,
  ordenNotas = '',
  items = [],
}) {
  if (!sb) return { error: { message: 'Sin conexión a Supabase' } };
  const mesaIdNum = Number(mesa_id) || 1;
  const isParaLlevar = mesaIdNum === 1 || /para llevar/i.test(mesaNombre || '');
  const cajaId = turno_caja_id ?? (getActiveTurnoCaja()?.id || null);

  let comanda_id = null;

  if (!isParaLlevar) {
    let q = sb
      .from('comandas')
      .select('id,notas')
      .eq('fecha', fecha)
      .eq('mesa_id', mesaIdNum)
      .in('estado_id', [1, 2, 3])
      .order('id', { ascending: false })
      .limit(1);
    if (cajaId) q = q.or(`turno_caja_id.eq.${cajaId},turno_caja_id.is.null`);
    const { data: existentes } = await q;
    if (existentes && existentes.length > 0) {
      comanda_id = existentes[0].id;
      if (ordenNotas) {
        const prevNota = existentes[0].notas || mesaNombre;
        const nextNota = prevNota.includes(ordenNotas) ? prevNota : `${prevNota} | ${ordenNotas}`;
        await sb.from('comandas').update({ notas: nextNota }).eq('id', comanda_id);
      }
    }
  }

  const rows = items.map((it) => ({
    producto_id: it.producto_id || null,
    producto_custom: it.producto_custom || null,
    cantidad: it.cantidad,
    precio_unitario_mxn: it.precio_unitario_mxn,
    notas: it.notas || null,
  }));

  if (!comanda_id) {
    const notaComanda = ordenNotas ? `${mesaNombre} | ${ordenNotas}` : mesaNombre;
    if (typeof sb.rpc === 'function') {
      const { data: rpcId, error: rpcErr } = await sb.rpc('crear_comanda_con_items', {
        p_fecha: fecha,
        p_turno_id: turno_id,
        p_turno_caja_id: cajaId,
        p_mesa_id: mesaIdNum,
        p_notas: notaComanda,
        p_items: rows,
      });
      if (!rpcErr) return { data: rpcId, error: null };
      if (!isMissingRpcError(rpcErr) && !isNetworkError(rpcErr)) return { error: rpcErr };
    }

    const { data: nueva, error: errCom } = await sb
      .from('comandas')
      .insert([{
        fecha,
        turno_id,
        turno_caja_id: cajaId,
        mesa_id: mesaIdNum,
        estado_id: 1,
        notas: notaComanda,
      }])
      .select('id')
      .single();
    if (errCom) return { error: errCom };
    comanda_id = nueva.id;

    const itemRows = rows.map((r) => ({ ...r, comanda_id }));
    const { data: itemsData, error: itemsErr } = await sb.from('comanda_items').insert(itemRows);
    if (itemsErr) {
      await sb.from('comandas').delete().eq('id', comanda_id);
      return { error: itemsErr };
    }
    return { data: itemsData, error: null };
  }

  return sb.from('comanda_items').insert(rows.map((r) => ({ ...r, comanda_id })));
}

export async function addItemToComanda({
  fecha,
  turno_id,
  turno_caja_id = null,
  mesa_id,
  mesaNombre,
  producto_id,
  producto_custom,
  cantidad,
  precio_unitario_mxn,
  notas = null,
}) {
  return addOrderToComanda({
    fecha,
    turno_id,
    turno_caja_id,
    mesa_id,
    mesaNombre,
    items: [{ producto_id, producto_custom, cantidad, precio_unitario_mxn, notas }],
  });
}

let comandasLoadSeq = 0;

export async function loadComandasAbiertas(onPaid) {
  const sec = document.getElementById('comandasSection');
  const list = document.getElementById('comandasList');
  if (!sec || !list || !sb) return;
  const seq = ++comandasLoadSeq;

  const turnoCaja = getActiveTurnoCaja();
  const hoy = getLocalDateISO();
  let comQuery = sb
    .from('comandas')
    .select('id,fecha,turno_id,turno_caja_id,notas,mesas(nombre),estados_comanda(nombre),comanda_items(id,producto_id,producto_custom,cantidad,precio_unitario_mxn,subtotal_mxn,notas)')
    .in('estado_id', [1, 2, 3])
    .order('id', { ascending: true });

  if (turnoCaja) {
    comQuery = comQuery.or(`turno_caja_id.eq.${turnoCaja.id},and(turno_caja_id.is.null,fecha.eq.${turnoCaja.fecha})`);
  } else {
    comQuery = comQuery.eq('fecha', hoy);
  }

  const [{ data, error }, { data: prods }] = await Promise.all([
    comQuery,
    sb.from('catalogo_productos').select('id,nombre'),
  ]);
  if (seq !== comandasLoadSeq) return;
  const prodMap = new Map((prods || []).map((p) => [Number(p.id), p.nombre]));

  if (error || !data || data.length === 0) {
    list.innerHTML = '<p class="muted-empty">No hay cuentas abiertas en este momento.</p>';
    return;
  }

  list.innerHTML = '';
  data.forEach((c) => {
    const items = (c.comanda_items || []).map((it) => ({
      id: it.id,
      producto_id: it.producto_id,
      producto_custom: it.producto_custom,
      producto: it.producto_custom || prodMap.get(Number(it.producto_id)) || `Producto #${it.producto_id || ''}`,
      unidades: it.cantidad,
      precio: Number(it.precio_unitario_mxn),
      total: Number(it.subtotal_mxn),
      notas: it.notas || '',
    }));
    const total = items.reduce((s, i) => s + i.total, 0);
    const mesa = c.mesas ? c.mesas.nombre : 'Para llevar';
    const estado = c.estados_comanda ? c.estados_comanda.nombre : 'Abierta';
    const rawNota = String(c.notas || '');
    const ordenNotas = rawNota.includes('|') ? rawNota.split('|').slice(1).join('|').trim() : '';

    const card = document.createElement('div');
    card.className = 'comanda-card';
    card.innerHTML = `
      <div class="comanda-head">
        <strong>#${Number(c.id)} — ${escapeHTML(mesa)}</strong>
        <span class="badge-estado">${escapeHTML(estado)}</span>
      </div>
      ${ordenNotas ? `<small style="color:var(--muted);font-style:italic;">Nota: ${escapeHTML(ordenNotas)}</small>` : ''}
      <ul class="comanda-items">
        ${items.length === 0
          ? '<li style="color:var(--muted);">Cuenta sin productos</li>'
          : items.map((i) => {
            const prodEsc = escapeHTML(i.producto);
            const notaEsc = escapeHTML(i.notas);
            const titleEsc = `${Number(i.unidades)}x ${prodEsc}${notaEsc ? ` (${notaEsc})` : ''}`;
            return `<li style="display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;"><span style="min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${titleEsc}">${Number(i.unidades)}x ${prodEsc}${notaEsc ? ` <em style="opacity:.75;">(${notaEsc})</em>` : ''}</span><span style="display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; white-space: nowrap;">${fmtMXN(i.total)}<button type="button" class="btn-del-item" data-item-id="${Number(i.id)}" title="Eliminar producto" aria-label="Eliminar ${prodEsc}" style="border: none; background: transparent; color: var(--md-sys-color-error, #ba1a1a); cursor: pointer; padding: 2px; display: inline-flex; align-items: center; justify-content: center; border-radius: 6px;"><span class="material-symbols-outlined" style="font-size: 16px;" aria-hidden="true">delete</span></button></span></li>`;
          }).join('')}
      </ul>
      <div class="comanda-foot">
        <strong>Total: ${fmtMXN(total)}</strong>
        <div class="comanda-actions"></div>
      </div>
    `;

    const act = card.querySelector('.comanda-actions');
    act.style.cssText = 'display:flex;justify-content:center;align-items:center;gap:0.4rem;flex-wrap:wrap;';
    card.querySelectorAll('.btn-del-item').forEach((btn) => {
      btn.onclick = async () => {
        if (btn.disabled) return;
        btn.disabled = true;
        try {
          const trace = startTrace('comandas', 'eliminar_producto', `comanda=#${c.id}, item=${btn.dataset.itemId}`);
          const ok = await requireAdminPin(window.__currentRole);
          if (!ok) return trace.fail('Autorización denegada', 'pin_admin');
          const itemId = Number(btn.dataset.itemId);
          const { error: delErr } = await sb.from('comanda_items').delete().eq('id', itemId);
          if (delErr) {
            trace.fail(delErr, 'delete_comanda_items');
            return window.alert(`Error al eliminar producto: ${delErr.message}`);
          }
          trace.ok(`Item #${itemId} eliminado de comanda #${c.id}`);
          loadComandasAbiertas(onPaid);
        } finally {
          btn.disabled = false;
        }
      };
    });

    function createActionButton({ className, title, icon, onClick }) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = className;
      btn.title = title;
      btn.setAttribute('aria-label', title);
      btn.style.cssText = 'min-width:38px;min-height:38px;padding:0.35rem 0.55rem;display:inline-flex;align-items:center;justify-content:center;';
      btn.innerHTML = `<span class="material-symbols-outlined" style="font-size:18px;" aria-hidden="true">${icon}</span>`;
      btn.onclick = async () => {
        if (btn.disabled) return;
        btn.disabled = true;
        try {
          await onClick();
        } finally {
          btn.disabled = false;
        }
      };
      return btn;
    }

    const btnCocina = createActionButton({
      className: 'btn-row',
      title: 'En cocina',
      icon: 'skillet',
      onClick: async () => {
        const { error: upErr } = await sb.from('comandas').update({ estado_id: 2 }).eq('id', c.id);
        if (upErr) return window.alert(`Error al actualizar comanda: ${upErr.message}`);
        loadComandasAbiertas(onPaid);
      },
    });

    const btnTicket = createActionButton({
      className: 'btn-row',
      title: 'Ver ticket',
      icon: 'receipt_long',
      onClick: () => openTicketPreview({
        folio: `C-${c.id}`,
        fecha: c.fecha,
        turno: c.turno_id === 1 ? 'Fin de semana' : 'Martes a Viernes',
        mesa,
        items,
        total,
        metodo: 'Por cobrar',
        ordenNotas,
      }),
    });

    const btnCobrar = createActionButton({
      className: 'btn-row ok',
      title: 'Cobrar cuenta',
      icon: 'payments',
      onClick: () => {
        if (items.length === 0 || total <= 0) {
          const msg = 'No puedes cobrar una cuenta vacía ($0.00). Agrega productos o cancélala.';
          if (typeof window.showToast === 'function') window.showToast(msg, 'error');
          else window.alert(msg);
          return;
        }
        openPayModalForOrder({
          total,
          initialMetodo: 'Efectivo',
          onConfirm: async ({ metodo, recibido, cambio }) => {
            const trace = startTrace('comandas', 'cobrar_comanda', `comanda=#${c.id}, total=${total}, metodo=${metodo}`);
            const metodo_pago_id = resolveMetodoPagoId(metodo);
            const cajaId = c.turno_caja_id || (getActiveTurnoCaja()?.id || null);
            const fechaCobro = getLocalDateISO();
            const tipo = /para llevar/i.test(mesa) ? 'Para Llevar' : 'Comer Aquí';
            const ventasRows = buildVentasRows({
              items,
              fecha: fechaCobro,
              turno_id: c.turno_id,
              turno_caja_id: cajaId,
              tipo,
              mesa,
              metodo_pago_id,
              orderNota: [ordenNotas, `Comanda #${c.id}`].filter(Boolean).join(' | '),
              empaqueUnit: 4,
            });

            let paid = false;
            let queuedOffline = false;
            if (typeof sb.rpc === 'function') {
              try {
                const { error: rpcErr } = await sb.rpc('cobrar_comanda', {
                  p_comanda_id: c.id,
                  p_metodo_pago_id: metodo_pago_id,
                  p_turno_caja_id: cajaId,
                  p_ventas: ventasRows,
                });
                if (!rpcErr) {
                  paid = true;
                } else if (!isMissingRpcError(rpcErr) && !isNetworkError(rpcErr)) {
                  trace.fail(rpcErr, 'rpc_cobrar_comanda');
                  window.alert(`Error al cobrar comanda: ${rpcErr.message}`);
                  return false;
                }
              } catch (err) {
                if (!isMissingRpcError(err) && !isNetworkError(err)) {
                  trace.fail(err, 'rpc_cobrar_comanda');
                  window.alert(`Error al cobrar comanda: ${err.message}`);
                  return false;
                }
              }
            }

            if (!paid) {
              try {
                const { data: insData, error: insErr } = await sb.from('ventas_turno').insert(ventasRows).select('id');
                if (insErr) {
                  if (isNetworkError(insErr)) {
                    enqueueOfflineVentas(ventasRows);
                    queuedOffline = true;
                  } else {
                    trace.fail(insErr, 'insert_ventas_turno');
                    window.alert(`Error al registrar venta: ${insErr.message}`);
                    return false;
                  }
                } else {
                  const { error: payErr } = await sb
                    .from('comandas')
                    .update({ estado_id: 4, metodo_pago_id, turno_caja_id: cajaId })
                    .eq('id', c.id);
                  if (payErr) {
                    if (!isNetworkError(payErr) && Array.isArray(insData) && insData.length > 0) {
                      await sb.from('ventas_turno').delete().in('id', insData.map((r) => r.id));
                    }
                    trace.fail(payErr, 'update_comandas_cobrar');
                    window.alert(`Error al cobrar comanda: ${payErr.message}`);
                    return false;
                  }
                }
              } catch (err) {
                if (isNetworkError(err)) {
                  enqueueOfflineVentas(ventasRows);
                  queuedOffline = true;
                } else {
                  trace.fail(err, 'cobrar_comanda_fallback');
                  window.alert(`Error al cobrar comanda: ${err.message}`);
                  return false;
                }
              }
            }
            if (queuedOffline && typeof window.showToast === 'function') {
              window.showToast('Sin conexión: venta guardada en cola local para sincronizar.', 'info');
            }
            trace.ok(`Comanda #${c.id} cobrada (${metodo}${queuedOffline ? ', offline' : ''})`);

            const toast = document.getElementById('posToast');
            if (toast) {
              toast.innerHTML = `Comanda #${c.id} cobrada (${fmtMXN(total)}) <button type="button" id="toastPrintBtn" class="btn-row" style="margin-left:8px;">Imprimir Ticket</button>`;
              toast.style.display = 'flex';
              document.getElementById('toastPrintBtn').onclick = () => openTicketPreview({
                folio: `C-${c.id}`,
                fecha: fechaCobro,
                turno: c.turno_id === 1 ? 'Fin de semana (8:00-15:00)' : 'Martes a Viernes',
                mesa,
                items,
                total,
                metodo,
                recibido,
                cambio,
                ordenNotas,
              });
              setTimeout(() => { toast.style.display = 'none'; }, 6000);
            }

            await loadComandasAbiertas(onPaid);
            if (onPaid) await onPaid();
            refreshTurnoCaja();
            return true;
          },
        });
      },
    });

    const btnCancel = createActionButton({
      className: 'btn-row danger',
      title: 'Cancelar cuenta',
      icon: 'cancel',
      onClick: async () => {
        const trace = startTrace('comandas', 'cancelar_comanda', `comanda=#${c.id}`);
        const ok = await requireAdminPin(window.__currentRole || 'operador');
        if (!ok) return trace.fail('Autorización denegada', 'pin_admin');
        const { error: canErr } = await sb.from('comandas').update({ estado_id: 5 }).eq('id', c.id);
        if (canErr) {
          trace.fail(canErr, 'update_comandas_cancelar');
          return window.alert(`Error al cancelar comanda: ${canErr.message}`);
        }
        trace.ok(`Comanda #${c.id} cancelada`);
        loadComandasAbiertas(onPaid);
      },
    });

    act.append(btnCocina, btnTicket, btnCobrar, btnCancel);
    list.appendChild(card);
  });
}
