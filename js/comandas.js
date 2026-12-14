import { sb, fmtMXN } from './supabase.js';
import { openTicketPreview } from './ticket.js';
import { requireAdminPin } from './auth-pin.js';
import { startTrace } from './logger.js';

export async function addItemToComanda({ fecha, turno_id, mesa_id, mesaNombre, producto_id, producto_custom, cantidad, precio_unitario_mxn }) {
  if (!sb) return { error: { message: 'Sin conexión a Supabase' } };
  const mesaIdNum = Number(mesa_id) || 1;

  const { data: existentes } = await sb
    .from('comandas')
    .select('id')
    .eq('fecha', fecha)
    .eq('mesa_id', mesaIdNum)
    .in('estado_id', [1, 2, 3])
    .order('id', { ascending: false })
    .limit(1);

  let comanda_id = existentes && existentes.length > 0 ? existentes[0].id : null;

  if (!comanda_id) {
    const { data: nueva, error: errCom } = await sb
      .from('comandas')
      .insert([{ fecha, turno_id, mesa_id: mesaIdNum, estado_id: 1, notas: mesaNombre }])
      .select('id')
      .single();
    if (errCom) return { error: errCom };
    comanda_id = nueva.id;
  }

  return sb.from('comanda_items').insert([{
    comanda_id,
    producto_id,
    producto_custom,
    cantidad,
    precio_unitario_mxn,
  }]);
}

export async function loadComandasAbiertas(onPaid) {
  const sec = document.getElementById('comandasSection');
  const list = document.getElementById('comandasList');
  if (!sec || !list || !sb) return;

  const [{ data, error }, { data: prods }] = await Promise.all([
    sb
      .from('comandas')
      .select('id,fecha,turno_id,mesas(nombre),estados_comanda(nombre),comanda_items(id,producto_id,producto_custom,cantidad,precio_unitario_mxn,subtotal_mxn)')
      .in('estado_id', [1, 2, 3])
      .order('id', { ascending: true }),
    sb.from('catalogo_productos').select('id,nombre'),
  ]);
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
    }));
    const total = items.reduce((s, i) => s + i.total, 0);
    const mesa = c.mesas ? c.mesas.nombre : 'Para llevar';
    const estado = c.estados_comanda ? c.estados_comanda.nombre : 'Abierta';

    const card = document.createElement('div');
    card.className = 'comanda-card';
    card.innerHTML = `
      <div class="comanda-head">
        <strong>#${c.id} — ${mesa}</strong>
        <span class="badge-estado">${estado}</span>
      </div>
      <ul class="comanda-items">
        ${items.map((i) => `<li style="display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;"><span style="min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${i.unidades}x ${i.producto}">${i.unidades}x ${i.producto}</span><span style="display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; white-space: nowrap;">${fmtMXN(i.total)}<button type="button" class="btn-del-item" data-item-id="${i.id}" title="Eliminar producto" aria-label="Eliminar ${i.producto}" style="border: none; background: transparent; color: var(--md-sys-color-error, #ba1a1a); cursor: pointer; padding: 2px; display: inline-flex; align-items: center; justify-content: center; border-radius: 6px;"><span class="material-symbols-outlined" style="font-size: 16px;" aria-hidden="true">delete</span></button></span></li>`).join('')}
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
  btn.onclick = onClick;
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
        fecha: c.fecha,
        turno: c.turno_id === 1 ? 'Fin de semana' : 'Martes a Viernes',
        mesa,
        items,
        total,
        metodo: 'Por cobrar',
      }),
    });

    const btnCobrar = createActionButton({
      className: 'btn-row ok',
      title: 'Cobrar cuenta',
      icon: 'payments',
      onClick: async () => {
        const trace = startTrace('comandas', 'cobrar_comanda', `comanda=#${c.id}, total=${total}`);
        const metodoEl = document.getElementById('vMetodo');
        const metodoNombre = metodoEl ? metodoEl.value : 'Efectivo';
        const metodo_pago_id = metodoNombre === 'Transferencia' ? 2 : 1;
        const ventasRows = items.map((i) => ({
          fecha: c.fecha,
          turno_id: c.turno_id,
          producto_id: i.producto_id,
          producto_custom: i.producto_custom,
          unidades_vendidas: i.unidades,
          precio_venta_mxn: i.precio,
          costo_empaque_unitario_mxn: 4,
          metodo_pago_id,
          notas: `${mesa} | Comanda #${c.id}`,
        }));
        if (ventasRows.length > 0) {
          const { error: insErr } = await sb.from('ventas_turno').insert(ventasRows);
          if (insErr) {
            trace.fail(insErr, 'insert_ventas_turno');
            return window.alert(`Error al registrar venta: ${insErr.message}`);
          }
        }
        const { error: payErr } = await sb.from('comandas').update({ estado_id: 4, metodo_pago_id }).eq('id', c.id);
        if (payErr) {
          trace.fail(payErr, 'update_comandas_cobrar');
          return window.alert(`Error al cobrar comanda: ${payErr.message}`);
        }
        trace.ok(`Comanda #${c.id} cobrada (${metodoNombre})`);
        loadComandasAbiertas(onPaid);
        if (onPaid) onPaid();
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
