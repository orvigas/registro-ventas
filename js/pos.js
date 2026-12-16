import { sb, fmtMXN, getLocalDateISO, resolveMetodoPagoId, escapeHTML } from './supabase.js';
import { getCatalogoProductos, OFFLINE_QUEUE_KEY } from './ventas.js';
import { addOrderToComanda, loadComandasAbiertas } from './comandas.js';
import { openTicketPreview } from './ticket.js';
import { getActiveTurnoCaja } from './caja.js';

let posItems = [];
let posOrderNota = '';
let posTipo = 'Comer Aquí';
let posTurno = 'Fin de semana (8:00-15:00)';
let posCat = 'Alimentos';
let posSearch = '';
let posMetodo = 'Efectivo';
let posMesa = { id: 2, nombre: 'Mesa 1' };

function isPosLocked() {
  const pw = typeof document !== 'undefined' ? document.getElementById('posWorkspace') : null;
  if (pw && pw.classList.contains('pos-locked')) return true;
  const turnoCaja = getActiveTurnoCaja();
  if (turnoCaja && typeof window !== 'undefined' && window.__currentRole !== 'administrador' && turnoCaja.bloqueado_por_admin) {
    return true;
  }
  return false;
}

function calcTotal() {
  return posItems.reduce((s, it) => s + it.precio * it.unidades, 0);
}

export function validateCashPayment(metodo, rawRecibido, total) {
  const met = String(metodo || 'Efectivo').trim();
  if (met !== 'Efectivo') {
    return { valid: true, recibido: total, cambio: 0 };
  }
  const raw = String(rawRecibido ?? '').trim();
  if (raw === '') {
    return { valid: false, recibido: 0, cambio: -total, reason: 'Ingresa el monto recibido en efectivo.' };
  }
  const rec = Number(raw);
  if (!Number.isFinite(rec) || rec < total - 0.001) {
    return { valid: false, recibido: Number.isFinite(rec) ? rec : 0, cambio: (Number.isFinite(rec) ? rec : 0) - total, reason: 'El monto recibido debe ser mayor o igual al total.' };
  }
  return { valid: true, recibido: rec, cambio: Math.max(0, rec - total) };
}

export function applyKeypadKey(currentVal, key, isInitialDefault = false) {
  const cur = String(currentVal ?? '');
  if (key === 'del') {
    return { value: isInitialDefault ? '' : cur.slice(0, -1), isInitialDefault: false };
  }
  if (key === '.') {
    if (isInitialDefault) return { value: '0.', isInitialDefault: false };
    if (cur.includes('.')) return { value: cur, isInitialDefault: false };
    return { value: cur === '' ? '0.' : `${cur}.`, isInitialDefault: false };
  }
  if (isInitialDefault) {
    return { value: key, isInitialDefault: false };
  }
  const next = cur === '0' ? key : `${cur}${key}`;
  const dotIdx = next.indexOf('.');
  if (dotIdx !== -1 && next.length - dotIdx > 3) {
    return { value: cur, isInitialDefault: false };
  }
  return { value: next, isInitialDefault: false };
}

export function buildVentasRows({
  items,
  fecha,
  turno_id,
  turno_caja_id = null,
  tipo = 'Comer Aquí',
  mesa = 'Mesa 1',
  metodo_pago_id = 1,
  orderNota = '',
  empaqueUnit = 4,
}) {
  const isLlevar = /para llevar/i.test(tipo) || /para llevar/i.test(mesa);
  return (items || []).map((it, idx) => {
    const extraNotas = [orderNota, it.notas].filter(Boolean).join(' | ');
    const prefix = tipo && mesa && !mesa.toLowerCase().includes(tipo.toLowerCase()) ? `${tipo} | ${mesa}` : (mesa || tipo);
    return {
      fecha,
      turno_id,
      turno_caja_id,
      producto_id: it.producto_id || null,
      producto_custom: it.producto_id ? null : it.producto,
      unidades_vendidas: it.unidades,
      precio_venta_mxn: it.precio,
      costo_empaque_unitario_mxn: isLlevar && idx === 0 ? empaqueUnit : 0,
      metodo_pago_id,
      notas: extraNotas ? `${prefix} | ${extraNotas}` : prefix,
    };
  });
}

function isNetworkError(err) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const msg = String(err?.message || err || '');
  return /fetch|network|failed to fetch|timeout|connection/i.test(msg);
}

function enqueueOfflineVentas(rows) {
  try {
    const cur = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || '[]');
    cur.push(...rows);
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(cur));
  } catch (_) {}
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
    const nombreEsc = escapeHTML(p.nombre);
    card.innerHTML = `
      <div class="pos-prod-head">
        <span class="pos-prod-name">${nombreEsc}</span>
        <span class="material-symbols-outlined pos-prod-icon" aria-hidden="true">${icon}</span>
      </div>
      <div class="pos-prod-foot">
        <strong class="pos-prod-price">${fmtMXN(p.precio_mxn)}</strong>
        <div class="pos-prod-qty" aria-label="Cantidad en orden">
          <button type="button" class="btn-prod-qty btn-prod-minus" aria-label="Restar ${nombreEsc}" ${qty === 0 ? 'disabled' : ''}>−</button>
          <span class="pos-prod-qty-val">${qty}</span>
          <button type="button" class="btn-prod-qty btn-prod-plus" aria-label="Sumar ${nombreEsc}">+</button>
        </div>
      </div>
    `;

    const addOne = () => {
      if (isPosLocked()) return;
      const item = posItems.find((i) => i.producto === p.nombre);
      if (item) item.unidades += 1;
      else posItems.push({ producto_id: p.id || null, producto: p.nombre, unidades: 1, precio: Number(p.precio_mxn), notas: '' });
      renderPosTicket();
      renderPosCatalog(posCat);
    };

    const removeOne = () => {
      if (isPosLocked()) return;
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
  input.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      saveBtn.click();
    }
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
        <strong>${escapeHTML(it.producto)}</strong>
        <span>${fmtMXN(it.precio * it.unidades)}</span>
        ${it.notas ? `<small class="pos-ticket-note">${escapeHTML(it.notas)}</small>` : ''}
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

function syncPayMetodoButtons(metodo) {
  document.querySelectorAll('.pay-met-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.metodo === metodo);
  });
}

export function openPayModalForOrder({ total, initialMetodo = posMetodo, onConfirm }) {
  const modal = document.getElementById('payModal');
  const totalEl = document.getElementById('payTotal');
  const recInput = document.getElementById('payRecibido');
  const cambioEl = document.getElementById('payCambio');
  const shortcuts = document.getElementById('payShortcuts');
  const payConfirm = document.getElementById('payConfirmBtn');
  const payCancel = document.getElementById('payCancelBtn');
  if (!modal || !totalEl || !recInput || !cambioEl || !shortcuts || !payConfirm) return;

  let activeMetodo = initialMetodo || 'Efectivo';
  let isInitialDefault = true;

  totalEl.textContent = fmtMXN(total);
  recInput.value = total.toFixed(2);
  syncPayMetodoButtons(activeMetodo);

  const updateCambio = () => {
    const res = validateCashPayment(activeMetodo, recInput.value, total);
    cambioEl.textContent = fmtMXN(Math.max(0, res.cambio));
    cambioEl.className = res.valid ? 'pay-cambio ok' : 'pay-cambio warn';
    payConfirm.disabled = !res.valid;
  };

  document.querySelectorAll('#payModal .pay-met-btn').forEach((btn) => {
    btn.onclick = () => {
      activeMetodo = btn.dataset.metodo;
      posMetodo = activeMetodo;
      syncPayMetodoButtons(activeMetodo);
      if (activeMetodo !== 'Efectivo') {
        recInput.value = total.toFixed(2);
        isInitialDefault = true;
      }
      updateCambio();
    };
  });

  recInput.oninput = () => {
    isInitialDefault = false;
    updateCambio();
  };
  updateCambio();

  document.querySelectorAll('#payKeypad .btn-pad').forEach((btn) => {
    btn.onclick = () => {
      const next = applyKeypadKey(recInput.value, btn.dataset.k, isInitialDefault);
      recInput.value = next.value;
      isInitialDefault = next.isInitialDefault;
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
    b.onclick = () => {
      recInput.value = val.toFixed(2);
      isInitialDefault = false;
      updateCambio();
    };
    shortcuts.appendChild(b);
  });

  if (payCancel) payCancel.onclick = () => { modal.style.display = 'none'; };

  payConfirm.onclick = async () => {
    if (payConfirm.disabled) return;
    const res = validateCashPayment(activeMetodo, recInput.value, total);
    if (!res.valid) {
      if (typeof window.showToast === 'function') window.showToast(res.reason, 'error');
      else window.alert(res.reason);
      return;
    }
    payConfirm.disabled = true;
    try {
      const ok = await onConfirm({
        metodo: activeMetodo,
        recibido: res.recibido,
        cambio: res.cambio,
      });
      if (ok !== false) {
        modal.style.display = 'none';
      }
    } finally {
      payConfirm.disabled = false;
      updateCambio();
    }
  };

  modal.style.display = 'flex';
}

let payEscBound = false;

export function initPos(onPaid) {
  if (!payEscBound && typeof document !== 'undefined' && document.addEventListener) {
    payEscBound = true;
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const payModal = document.getElementById('payModal');
      if (payModal && payModal.style.display !== 'none' && payModal.style.display !== '') {
        payModal.style.display = 'none';
      }
    });
  }

  document.querySelectorAll('.pos-turno-btn').forEach((btn) => {
    btn.onclick = () => {
      const nextTurno = btn.dataset.turno;
      if (nextTurno === posTurno) return;
      if (posItems.length > 0) {
        const ok = window.confirm('Tienes productos en la orden actual. ¿Deseas cambiar de turno y limpiar el carrito?');
        if (!ok) return;
        posItems = [];
        posOrderNota = '';
        renderPosTicket();
      }
      document.querySelectorAll('.pos-turno-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      posTurno = nextTurno;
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
      renderPosMesas();
    };
  });

  const ticketPane = document.getElementById('posTicketPane');
  const guardarBtn = document.getElementById('posGuardarBtn');
  if (guardarBtn) {
    guardarBtn.onclick = async () => {
      if (isPosLocked() || posItems.length === 0 || guardarBtn.disabled) return;
      guardarBtn.disabled = true;
      try {
        const fecha = getLocalDateISO();
        const turno_id = posTurno.includes('Fin') ? 1 : 2;
        const turnoCaja = getActiveTurnoCaja();
        const mesa_id = posTipo === 'Para Llevar' ? 1 : posMesa.id;
        const mesaNombre = posTipo === 'Para Llevar' ? 'Para llevar' : posMesa.nombre;
        const { error } = await addOrderToComanda({
          fecha,
          turno_id,
          turno_caja_id: turnoCaja ? turnoCaja.id : null,
          mesa_id,
          mesaNombre,
          ordenNotas: posOrderNota,
          items: posItems.map((it) => ({
            producto_id: it.producto_id,
            producto_custom: it.producto_id ? null : it.producto,
            cantidad: it.unidades,
            precio_unitario_mxn: it.precio,
            notas: it.notas || null,
          })),
        });
        if (error) {
          if (typeof window.showToast === 'function') window.showToast(`Error al guardar cuenta: ${error.message}`, 'error');
          else window.alert(`Error al guardar cuenta: ${error.message}`);
          return;
        }
        posItems = [];
        posOrderNota = '';
        renderPosTicket();
        renderPosCatalog(posCat);
        if (ticketPane) ticketPane.classList.remove('open');
        if (typeof window.showToast === 'function') window.showToast(`Cuenta guardada (${mesaNombre}).`, 'ok');
        loadComandasAbiertas(onPaid);
      } finally {
        guardarBtn.disabled = posItems.length === 0;
      }
    };
  }

  const cobroBtn = document.getElementById('posCobrarBtn');
  if (cobroBtn) {
    cobroBtn.onclick = () => {
      if (isPosLocked() || posItems.length === 0) return;
      const total = calcTotal();
      openPayModalForOrder({
        total,
        initialMetodo: posMetodo,
        onConfirm: async ({ metodo, recibido, cambio }) => {
          if (posItems.length === 0) return true;
          const fecha = getLocalDateISO();
          const turno_id = posTurno.includes('Fin') ? 1 : 2;
          const turnoCaja = getActiveTurnoCaja();
          const metodo_pago_id = resolveMetodoPagoId(metodo);
          const mesa = posTipo === 'Para Llevar' ? 'Para llevar' : posMesa.nombre;

          const rows = buildVentasRows({
            items: posItems,
            fecha,
            turno_id,
            turno_caja_id: turnoCaja ? turnoCaja.id : null,
            tipo: posTipo,
            mesa,
            metodo_pago_id,
            orderNota: posOrderNota,
            empaqueUnit: 4,
          });

          const snapshotItems = posItems.map((i) => ({ ...i, total: i.precio * i.unidades }));
          const snapshotNota = posOrderNota;
          let folio = '';
          let queuedOffline = false;

          if (sb) {
            try {
              const { data: insData, error } = await sb.from('ventas_turno').insert(rows).select('id');
              if (error) {
                if (isNetworkError(error)) {
                  enqueueOfflineVentas(rows);
                  queuedOffline = true;
                } else {
                  if (typeof window.showToast === 'function') window.showToast(`Error al registrar venta: ${error.message}`, 'error');
                  else window.alert(`Error al registrar venta: ${error.message}`);
                  return false;
                }
              } else if (insData && insData.length > 0) {
                folio = `V-${insData[0].id}`;
              }
            } catch (err) {
              if (isNetworkError(err)) {
                enqueueOfflineVentas(rows);
                queuedOffline = true;
              } else {
                if (typeof window.showToast === 'function') window.showToast(`Error al registrar venta: ${err.message}`, 'error');
                return false;
              }
            }
          }

          posItems = [];
          posOrderNota = '';
          renderPosTicket();
          renderPosCatalog(posCat);
          if (ticketPane) ticketPane.classList.remove('open');

          if (queuedOffline && typeof window.showToast === 'function') {
            window.showToast('Sin conexión: venta guardada en cola local para sincronizar.', 'info');
          }

          const toast = document.getElementById('posToast');
          if (toast) {
            toast.innerHTML = `Venta cobrada (${fmtMXN(total)}) <button type="button" id="toastPrintBtn" class="btn-row" style="margin-left:8px;">Imprimir Ticket</button>`;
            toast.style.display = 'flex';
            document.getElementById('toastPrintBtn').onclick = () => openTicketPreview({
              folio,
              fecha,
              turno: posTurno,
              mesa,
              items: snapshotItems,
              total,
              metodo,
              recibido,
              cambio,
              ordenNotas: snapshotNota,
            });
            setTimeout(() => { toast.style.display = 'none'; }, 6000);
          }
          if (onPaid) onPaid();
          return true;
        },
      });
    };
  }

  const mobBtn = document.getElementById('posMobileToggle');
  if (mobBtn && ticketPane) mobBtn.onclick = () => ticketPane.classList.toggle('open');

  const searchEl = document.getElementById('posSearchInput');
  if (searchEl) {
    searchEl.oninput = () => {
      posSearch = searchEl.value || '';
      renderPosCatalog(posCat);
    };
  }

  document.querySelectorAll('.pos-pay-card.pay-met-btn').forEach((btn) => {
    btn.onclick = () => {
      posMetodo = btn.dataset.metodo;
      syncPayMetodoButtons(posMetodo);
    };
  });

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
