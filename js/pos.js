import { sb, fmtMXN } from './supabase.js';
import { getCatalogoProductos } from './ventas.js';
import { addItemToComanda, loadComandasAbiertas } from './comandas.js';
import { openTicketPreview } from './ticket.js';

let posItems = [];
let posOrderNota = '';
let posTipo = 'Comer Aquí';
let posTurno = 'Fin de semana (8:00-15:00)';
let posCat = 'Alimentos';
let posSearch = '';
let posMetodo = 'Efectivo';
let posMesa = { id: 2, nombre: 'Mesa 1' };

function calcTotal() {
  return posItems.reduce((s, it) => s + it.precio * it.unidades, 0);
}

export function setPosTurno(turnoNombre) {
  if (!turnoNombre) return;
  posTurno = turnoNombre;
  renderPosCatalog(posCat);
}

export async function renderPosMesas() {
  const wrap = document.getElementById('posMesaChips');
  if (!wrap) return;
  if (posTipo === 'Para Llevar') {
    wrap.style.display = 'none';
    return;
  }
  wrap.style.display = 'flex';
  let mesas = [
    { id: 2, nombre: 'Mesa 1' },
    { id: 3, nombre: 'Mesa 2' },
    { id: 4, nombre: 'Mesa 3' },
    { id: 5, nombre: 'Mesa 4' },
    { id: 6, nombre: 'Mesa 5' },
  ];
  if (sb) {
    const { data } = await sb.from('mesas').select('id,nombre').neq('nombre', 'Para llevar').order('id', { ascending: true });
    if (data && data.length > 0) mesas = data;
  }
  if (!mesas.some((m) => m.id === posMesa.id) && mesas.length > 0) posMesa = mesas[0];

  wrap.innerHTML = '';
  mesas.forEach((m) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `pos-mesa-btn${posMesa.id === m.id ? ' active' : ''}`;
    b.textContent = m.nombre;
    b.onclick = () => {
      posMesa = m;
      const orderNotaBtn = document.getElementById('posOrderNotaBtn');
  if (orderNotaBtn) {
    orderNotaBtn.onclick = () => {
      openNotaModal({
        title: 'Nota de la orden',
        initialValue: posOrderNota,
        onSave: (val) => {
          posOrderNota = val;
          renderPosTicket();
        },
      });
    };
  }

  renderPosMesas();
    };
    wrap.appendChild(b);
  });
}

export function renderPosCatalog(cat = posCat) {
  posCat = cat;
  const grid = document.getElementById('posProductGrid');
  if (!grid) return;
  const q = posSearch.trim().toLowerCase();
  const prods = getCatalogoProductos().filter((p) => {
    if (p.turno !== posTurno) return false;
    if (q) return p.nombre.toLowerCase().includes(q);
    return p.categoria === posCat;
  });

  grid.innerHTML = '';
  prods.forEach((p) => {
    const icon = posCat === 'Bebidas' ? 'local_drink' : posCat === 'Promociones' ? 'celebration' : 'lunch_dining';
    const existing = posItems.find((i) => i.producto === p.nombre);
    const qty = existing ? existing.unidades : 0;

    const card = document.createElement('div');
    card.className = `pos-prod-card${qty > 0 ? ' in-cart' : ''}`;
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');
    card.innerHTML = `
      <div class="pos-prod-head">
        <span class="pos-prod-name">${p.nombre}</span>
        <span class="material-symbols-outlined pos-prod-icon" aria-hidden="true">${icon}</span>
      </div>
      <div class="pos-prod-foot">
        <strong class="pos-prod-price">${fmtMXN(p.precio_mxn)}</strong>
        <div class="pos-prod-qty" aria-label="Cantidad en orden">
          <button type="button" class="btn-prod-qty btn-prod-minus" aria-label="Restar ${p.nombre}" ${qty === 0 ? 'disabled' : ''}>−</button>
          <span class="pos-prod-qty-val">${qty}</span>
          <button type="button" class="btn-prod-qty btn-prod-plus" aria-label="Sumar ${p.nombre}">+</button>
        </div>
      </div>
    `;

    const addOne = () => {
      const item = posItems.find((i) => i.producto === p.nombre);
      if (item) item.unidades += 1;
      else posItems.push({ producto_id: p.id || null, producto: p.nombre, unidades: 1, precio: Number(p.precio_mxn), notas: '' });
      renderPosTicket();
      renderPosCatalog(posCat);
    };

    const removeOne = () => {
      const idx = posItems.findIndex((i) => i.producto === p.nombre);
      if (idx === -1) return;
      posItems[idx].unidades -= 1;
      if (posItems[idx].unidades <= 0) posItems.splice(idx, 1);
      renderPosTicket();
      renderPosCatalog(posCat);
    };

    card.onclick = addOne;
    card.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        addOne();
      }
    };
    card.querySelector('.btn-prod-minus').onclick = (e) => {
      e.stopPropagation();
      removeOne();
    };
    card.querySelector('.btn-prod-plus').onclick = (e) => {
      e.stopPropagation();
      addOne();
    };

    grid.appendChild(card);
  });
}

function openNotaModal({ title, initialValue, onSave }) {
  const modal = document.getElementById('posNotaModal');
  const titleEl = document.getElementById('posNotaTitle');
  const input = document.getElementById('posNotaInput');
  const cancelBtn = document.getElementById('posNotaCancelBtn');
  const saveBtn = document.getElementById('posNotaSaveBtn');
  if (!modal || !input || !cancelBtn || !saveBtn) return;

  if (titleEl) titleEl.textContent = title || 'Nota';
  input.value = initialValue || '';

  modal.querySelectorAll('.pos-nota-chip').forEach((chip) => {
    chip.onclick = () => {
      const val = chip.dataset.nota || chip.textContent.trim();
      const current = input.value.trim();
      if (!current) {
        input.value = val;
      } else if (!current.toLowerCase().includes(val.toLowerCase())) {
        input.value = `${current}, ${val}`;
      }
      input.focus();
    };
  });

  cancelBtn.onclick = () => modal.close();
  saveBtn.onclick = () => {
    onSave(input.value.trim());
    modal.close();
  };

  modal.showModal();
  input.focus();
}

export function renderPosTicket() {
  const list = document.getElementById('posTicketItems');
  const cobroBtn = document.getElementById('posCobrarBtn');
  const guardarBtn = document.getElementById('posGuardarBtn');
  const mobTotal = document.getElementById('posMobileTotal');
  const orderNotaBtn = document.getElementById('posOrderNotaBtn');
  if (orderNotaBtn) {
    orderNotaBtn.textContent = posOrderNota ? 'Nota ✓' : '+ Nota';
    orderNotaBtn.classList.toggle('has-nota', Boolean(posOrderNota));
  }
  if (!list || !cobroBtn) return;

  const total = calcTotal();
  cobroBtn.textContent = `COBRAR ${fmtMXN(total)}`;
  cobroBtn.disabled = posItems.length === 0;
  if (guardarBtn) guardarBtn.disabled = posItems.length === 0;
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
        ${it.notas ? `<small class="pos-ticket-note">${it.notas}</small>` : ''}
      </div>
      <div class="pos-t-qty">
        <button type="button" class="btn-qty btn-nota" aria-label="Nota"><span class="material-symbols-outlined" aria-hidden="true">edit_note</span></button>
        <button type="button" class="btn-qty" aria-label="Restar">−</button>
        <span>${it.unidades}</span>
        <button type="button" class="btn-qty" aria-label="Sumar">+</button>
        <button type="button" class="btn-qty danger" aria-label="Eliminar">×</button>
      </div>
    `;
    const [bNota, bMenos, bMas, bDel] = row.querySelectorAll('.btn-qty');
    bNota.onclick = () => {
      openNotaModal({
        title: `Nota: ${it.producto}`,
        initialValue: it.notas || '',
        onSave: (val) => {
          it.notas = val;
          renderPosTicket();
        },
      });
    };
    bMenos.onclick = () => {
      if (it.unidades > 1) it.unidades -= 1;
      else posItems.splice(idx, 1);
      renderPosTicket();
      renderPosCatalog(posCat);
    };
    bMas.onclick = () => { it.unidades += 1; renderPosTicket(); renderPosCatalog(posCat); };
    bDel.onclick = () => { posItems.splice(idx, 1); renderPosTicket(); renderPosCatalog(posCat); };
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

  document.querySelectorAll('#payKeypad .btn-pad').forEach((btn) => {
    btn.onclick = () => {
      const k = btn.dataset.k;
      if (k === 'del') recInput.value = recInput.value.slice(0, -1);
      else recInput.value = recInput.value === total.toFixed(2) ? k : recInput.value + k;
      updateCambio();
    };
  });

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
  document.querySelectorAll('.pos-turno-btn').forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll('.pos-turno-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      posTurno = btn.dataset.turno;
      renderPosCatalog(posCat);
    };
  });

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
      const orderNotaBtn = document.getElementById('posOrderNotaBtn');
  if (orderNotaBtn) {
    orderNotaBtn.onclick = () => {
      openNotaModal({
        title: 'Nota de la orden',
        initialValue: posOrderNota,
        onSave: (val) => {
          posOrderNota = val;
          renderPosTicket();
        },
      });
    };
  }

  renderPosMesas();
    };
  });

  const guardarBtn = document.getElementById('posGuardarBtn');
  if (guardarBtn) {
    guardarBtn.onclick = async () => {
      if (posItems.length === 0) return;
      const fecha = new Date().toISOString().split('T')[0];
      const turno_id = posTurno.includes('Fin') ? 1 : 2;
      const mesa_id = posTipo === 'Para Llevar' ? 1 : posMesa.id;
      const mesaNombre = posTipo === 'Para Llevar' ? 'Para llevar' : posMesa.nombre;
      for (const it of posItems) {
        await addItemToComanda({
          fecha,
          turno_id,
          mesa_id,
          mesaNombre,
          producto_id: it.producto_id,
          producto_custom: it.producto_id ? null : it.producto,
          cantidad: it.unidades,
          precio_unitario_mxn: it.precio,
        });
      }
      posItems = [];
      renderPosTicket();
      loadComandasAbiertas(onPaid);
    };
  }

  const cobroBtn = document.getElementById('posCobrarBtn');
  if (cobroBtn) cobroBtn.onclick = openPayModal;

  const mobBtn = document.getElementById('posMobileToggle');
  const ticketPane = document.getElementById('posTicketPane');
  if (mobBtn && ticketPane) mobBtn.onclick = () => ticketPane.classList.toggle('open');

  const searchEl = document.getElementById('posSearchInput');
  if (searchEl) {
    searchEl.oninput = () => {
      posSearch = searchEl.value || '';
      renderPosCatalog(posCat);
    };
  }

  document.querySelectorAll('.pay-met-btn').forEach((btn) => {
    btn.onclick = () => {
      posMetodo = btn.dataset.metodo;
      document.querySelectorAll('.pay-met-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.metodo === posMetodo);
      });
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
      const turno_id = posTurno.includes('Fin') ? 1 : 2;
      const metodo_pago_id = posMetodo === 'Transferencia' ? 2 : 1;
      const mesa = posTipo === 'Para Llevar' ? 'Para llevar' : posMesa.nombre;

      const rows = posItems.map((it) => {
        const extraNotas = [posOrderNota, it.notas].filter(Boolean).join(' | ');
        return {
          fecha,
          turno_id,
          producto_id: it.producto_id,
          producto_custom: it.producto_id ? null : it.producto,
          unidades_vendidas: it.unidades,
          precio_venta_mxn: it.precio,
          costo_empaque_unitario_mxn: posTipo === 'Para Llevar' ? 4 : 0,
          metodo_pago_id,
          notas: extraNotas ? `${posTipo} | ${mesa} | ${extraNotas}` : `${posTipo} | ${mesa}`,
        };
      });

      const snapshotItems = posItems.map((i) => ({ ...i, total: i.precio * i.unidades }));
      const total = calcTotal();

      if (sb) await sb.from('ventas_turno').insert(rows);
      posItems = [];
      posOrderNota = '';
      renderPosTicket();
      payModal.style.display = 'none';
      if (ticketPane) ticketPane.classList.remove('open');

      const toast = document.getElementById('posToast');
      if (toast) {
        toast.innerHTML = `Venta cobrada (${fmtMXN(total)}) <button type="button" id="toastPrintBtn" class="btn-row" style="margin-left:8px;">Imprimir Ticket</button>`;
        toast.style.display = 'flex';
        document.getElementById('toastPrintBtn').onclick = () => openTicketPreview({
          fecha,
          turno: posTurno,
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

  const orderNotaBtn = document.getElementById('posOrderNotaBtn');
  if (orderNotaBtn) {
    orderNotaBtn.onclick = () => {
      openNotaModal({
        title: 'Nota de la orden',
        initialValue: posOrderNota,
        onSave: (val) => {
          posOrderNota = val;
          renderPosTicket();
        },
      });
    };
  }

  renderPosMesas();
  renderPosCatalog('Alimentos');
  renderPosTicket();
}
