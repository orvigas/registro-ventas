import { sb, fmtMXN } from './supabase.js';
import { getCatalogoProductos } from './ventas.js';
import { openTicketPreview } from './ticket.js';

let posItems = [];
let posTipo = 'Comer Aquí';
let posMetodo = 'Efectivo';

function calcTotal() {
  return posItems.reduce((s, it) => s + it.precio * it.unidades, 0);
}

export function renderPosCatalog(cat = 'Alimentos') {
  const grid = document.getElementById('posProductGrid');
  const turnoEl = document.getElementById('vTurno');
  if (!grid) return;
  const turno = turnoEl ? turnoEl.value : 'Fin de semana (8:00-15:00)';
  const prods = getCatalogoProductos().filter((p) => p.turno === turno && p.categoria === cat);

  grid.innerHTML = '';
  prods.forEach((p) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pos-prod-card';
    btn.innerHTML = `<span class="pos-prod-name">${p.nombre}</span><strong class="pos-prod-price">${fmtMXN(p.precio_mxn)}</strong>`;
    btn.onclick = () => {
      const existing = posItems.find((i) => i.producto === p.nombre);
      if (existing) existing.unidades += 1;
      else posItems.push({ producto_id: p.id || null, producto: p.nombre, unidades: 1, precio: Number(p.precio_mxn) });
      renderPosTicket();
    };
    grid.appendChild(btn);
  });
}

export function renderPosTicket() {
  const list = document.getElementById('posTicketItems');
  const cobroBtn = document.getElementById('posCobrarBtn');
  const mobTotal = document.getElementById('posMobileTotal');
  if (!list || !cobroBtn) return;

  const total = calcTotal();
  cobroBtn.textContent = `COBRAR ${fmtMXN(total)}`;
  cobroBtn.disabled = posItems.length === 0;
  if (mobTotal) mobTotal.textContent = fmtMXN(total);

  if (posItems.length === 0) {
    list.innerHTML = '<p class="muted-empty">Toca un producto para agregarlo.</p>';
    return;
  }

  list.innerHTML = '';
  posItems.forEach((it, idx) => {
    const row = document.createElement('div');
    row.className = 'pos-ticket-row';
    row.innerHTML = `
      <div class="pos-t-info">
        <strong>${it.producto}</strong>
        <span>${fmtMXN(it.precio * it.unidades)}</span>
      </div>
      <div class="pos-t-qty">
        <button type="button" class="btn-qty" aria-label="Restar">−</button>
        <span>${it.unidades}</span>
        <button type="button" class="btn-qty" aria-label="Sumar">+</button>
        <button type="button" class="btn-qty danger" aria-label="Eliminar">×</button>
      </div>
    `;
    const [bMenos, bMas, bDel] = row.querySelectorAll('.btn-qty');
    bMenos.onclick = () => {
      if (it.unidades > 1) it.unidades -= 1;
      else posItems.splice(idx, 1);
      renderPosTicket();
    };
    bMas.onclick = () => { it.unidades += 1; renderPosTicket(); };
    bDel.onclick = () => { posItems.splice(idx, 1); renderPosTicket(); };
    list.appendChild(row);
  });
}

function openPayModal() {
  const modal = document.getElementById('payModal');
  const totalEl = document.getElementById('payTotal');
  const recInput = document.getElementById('payRecibido');
  const cambioEl = document.getElementById('payCambio');
  const shortcuts = document.getElementById('payShortcuts');
  if (!modal || !totalEl || !recInput || !cambioEl || !shortcuts) return;

  const total = calcTotal();
  totalEl.textContent = fmtMXN(total);
  recInput.value = total.toFixed(2);

  const updateCambio = () => {
    const rec = Number(recInput.value) || 0;
    const diff = rec - total;
    cambioEl.textContent = fmtMXN(Math.max(0, diff));
    cambioEl.className = diff >= 0 ? 'pay-cambio ok' : 'pay-cambio warn';
  };
  recInput.oninput = updateCambio;
  updateCambio();

  const bills = [50, 100, 200, 500, 1000].filter((b) => b > total).slice(0, 3);
  shortcuts.innerHTML = '';
  [total, ...bills].forEach((val, idx) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn-quick';
    b.textContent = idx === 0 ? `Exacto (${fmtMXN(val)})` : fmtMXN(val);
    b.onclick = () => { recInput.value = val.toFixed(2); updateCambio(); };
    shortcuts.appendChild(b);
  });

  modal.style.display = 'flex';
}

export function initPos(onPaid) {
  document.querySelectorAll('.pos-cat-btn').forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll('.pos-cat-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderPosCatalog(btn.dataset.cat);
    };
  });

  document.querySelectorAll('.pos-tipo-btn').forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll('.pos-tipo-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      posTipo = btn.dataset.tipo;
    };
  });

  const cobroBtn = document.getElementById('posCobrarBtn');
  if (cobroBtn) cobroBtn.onclick = openPayModal;

  const mobBtn = document.getElementById('posMobileToggle');
  const ticketPane = document.getElementById('posTicketPane');
  if (mobBtn && ticketPane) {
    mobBtn.onclick = () => ticketPane.classList.toggle('open');
  }

  document.querySelectorAll('.pay-met-btn').forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll('.pay-met-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      posMetodo = btn.dataset.metodo;
    };
  });

  const payCancel = document.getElementById('payCancelBtn');
  const payConfirm = document.getElementById('payConfirmBtn');
  const payModal = document.getElementById('payModal');
  if (payCancel && payModal) payCancel.onclick = () => { payModal.style.display = 'none'; };

  if (payConfirm && payModal) {
    payConfirm.onclick = async () => {
      if (posItems.length === 0) return;
      const fecha = new Date().toISOString().split('T')[0];
      const turnoEl = document.getElementById('vTurno');
      const turnoNombre = turnoEl ? turnoEl.value : 'Fin de semana (8:00-15:00)';
      const turno_id = turnoNombre.includes('Fin') ? 1 : 2;
      const metodo_pago_id = posMetodo === 'Transferencia' ? 2 : 1;
      const vMesaEl = document.getElementById('vMesa');
      const mesa = vMesaEl && vMesaEl.selectedIndex >= 0 ? vMesaEl.options[vMesaEl.selectedIndex].textContent : posTipo;

      const rows = posItems.map((it) => ({
        fecha,
        turno_id,
        producto_id: it.producto_id,
        producto_custom: it.producto_id ? null : it.producto,
        unidades_vendidas: it.unidades,
        precio_venta_mxn: it.precio,
        costo_empaque_unitario_mxn: posTipo === 'Para Llevar' ? 4 : 0,
        metodo_pago_id,
        notas: `${posTipo} | ${mesa}`,
      }));

      const snapshotItems = posItems.map((i) => ({ ...i, total: i.precio * i.unidades }));
      const total = calcTotal();

      if (sb) await sb.from('ventas_turno').insert(rows);
      posItems = [];
      renderPosTicket();
      payModal.style.display = 'none';
      if (ticketPane) ticketPane.classList.remove('open');

      const toast = document.getElementById('posToast');
      if (toast) {
        toast.innerHTML = `Venta cobrada (${fmtMXN(total)}) <button type="button" id="toastPrintBtn" class="btn-row" style="margin-left:8px;">Imprimir Ticket</button>`;
        toast.style.display = 'flex';
        document.getElementById('toastPrintBtn').onclick = () => openTicketPreview({
          fecha,
          turno: turnoNombre,
          mesa,
          items: snapshotItems,
          total,
          metodo: posMetodo,
        });
        setTimeout(() => { toast.style.display = 'none'; }, 6000);
      }
      if (onPaid) onPaid();
    };
  }

  renderPosCatalog('Alimentos');
  renderPosTicket();
}
