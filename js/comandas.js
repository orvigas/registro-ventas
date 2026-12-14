import { sb, fmtMXN } from './supabase.js';
import { openTicketPreview } from './ticket.js';
import { requireAdminPin } from './auth-pin.js';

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
        const ok = await requireAdminPin(window.__currentRole);
        if (!ok) return;
        const itemId = Number(btn.dataset.itemId);
        await sb.from('comanda_items').delete().eq('id', itemId);
        loadComandasAbiertas(onPaid);
      };
    });
    const btnCocina = document.createElement('button');
    btnCocina.type = 'button';
    btnCocina.className = 'btn-row';
    btnCocina.title = 'En cocina';
    btnCocina.setAttribute('aria-label', 'En cocina');
    btnCocina.style.cssText = 'min-width:38px;min-height:38px;padding:0.35rem 0.55rem;display:inline-flex;align-items:center;justify-content:center;';
    btnCocina.innerHTML = '<span class="material-symbols-outlined" style="font-size:18px;" aria-hidden="true">skillet</span>';
    btnCocina.onclick = async () => {
      await sb.from('comandas').update({ estado_id: 2 }).eq('id', c.id);
      loadComandasAbiertas(onPaid);
    };

    const btnTicket = document.createElement('button');
    btnTicket.type = 'button';
    btnTicket.className = 'btn-row';
    btnTicket.title = 'Ver ticket';
    btnTicket.setAttribute('aria-label', 'Ver ticket');
    btnTicket.style.cssText = 'min-width:38px;min-height:38px;padding:0.35rem 0.55rem;display:inline-flex;align-items:center;justify-content:center;';
    btnTicket.innerHTML = '<span class="material-symbols-outlined" style="font-size:18px;" aria-hidden="true">receipt_long</span>';
    btnTicket.onclick = () => openTicketPreview({
      fecha: c.fecha,
      turno: c.turno_id === 1 ? 'Fin de semana' : 'Martes a Viernes',
      mesa,
      items,
      total,
      metodo: 'Por cobrar',
    });

    const btnCobrar = document.createElement('button');
    btnCobrar.type = 'button';
    btnCobrar.className = 'btn-row ok';
    btnCobrar.title = 'Cobrar cuenta';
    btnCobrar.setAttribute('aria-label', 'Cobrar cuenta');
    btnCobrar.style.cssText = 'min-width:38px;min-height:38px;padding:0.35rem 0.55rem;display:inline-flex;align-items:center;justify-content:center;';
    btnCobrar.innerHTML = '<span class="material-symbols-outlined" style="font-size:18px;" aria-hidden="true">payments</span>';
    btnCobrar.onclick = async () => {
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
      if (ventasRows.length > 0) await sb.from('ventas_turno').insert(ventasRows);
      await sb.from('comandas').update({ estado_id: 4, metodo_pago_id }).eq('id', c.id);
      loadComandasAbiertas(onPaid);
      if (onPaid) onPaid();
    };

    const btnCancel = document.createElement('button');
    btnCancel.type = 'button';
    btnCancel.className = 'btn-row danger';
    btnCancel.title = 'Cancelar cuenta';
    btnCancel.setAttribute('aria-label', 'Cancelar cuenta');
    btnCancel.style.cssText = 'min-width:38px;min-height:38px;padding:0.35rem 0.55rem;display:inline-flex;align-items:center;justify-content:center;';
    btnCancel.innerHTML = '<span class="material-symbols-outlined" style="font-size:18px;" aria-hidden="true">cancel</span>';
    btnCancel.onclick = async () => {
      const ok = await requireAdminPin(window.__currentRole || 'operador');
      if (!ok) return;
      await sb.from('comandas').update({ estado_id: 5 }).eq('id', c.id);
      loadComandasAbiertas(onPaid);
    };

    act.append(btnCocina, btnTicket, btnCobrar, btnCancel);
    list.appendChild(card);
  });
}
