import { sb, fmtMXN, getLocalDateISO, resolveMetodoPagoId } from './supabase.js';
import { openTicketPreview, initTicketModal } from './ticket.js';
import { addItemToComanda, loadComandasAbiertas } from './comandas.js';
import { requireAdminPin } from './auth-pin.js';
import { startTrace } from './logger.js';

export const OFFLINE_QUEUE_KEY = 'birria_offline_queue';

const FALLBACK_CATALOGO = [
  { turno: 'Fin de semana (8:00-15:00)', categoria: 'Alimentos', nombre: 'Birriamen', precio_mxn: 125 },
  { turno: 'Fin de semana (8:00-15:00)', categoria: 'Alimentos', nombre: 'Consome chico', precio_mxn: 45 },
  { turno: 'Fin de semana (8:00-15:00)', categoria: 'Alimentos', nombre: 'Orden de birria chica', precio_mxn: 75 },
  { turno: 'Fin de semana (8:00-15:00)', categoria: 'Alimentos', nombre: 'Orden de birria grande', precio_mxn: 115 },
  { turno: 'Fin de semana (8:00-15:00)', categoria: 'Alimentos', nombre: 'Orden de Quesabirrias (2 pzas + consome)', precio_mxn: 90 },
  { turno: 'Fin de semana (8:00-15:00)', categoria: 'Alimentos', nombre: 'Quesabirria (pieza)', precio_mxn: 45 },
  { turno: 'Fin de semana (8:00-15:00)', categoria: 'Alimentos', nombre: 'Taco de birria (pieza)', precio_mxn: 30 },
  { turno: 'Fin de semana (8:00-15:00)', categoria: 'Alimentos', nombre: 'Queso extra', precio_mxn: 5 },
  { turno: 'Fin de semana (8:00-15:00)', categoria: 'Bebidas', nombre: 'Agua de sabor 1 Litro', precio_mxn: 45 },
  { turno: 'Fin de semana (8:00-15:00)', categoria: 'Bebidas', nombre: 'Agua de sabor 1/2 Litro', precio_mxn: 25 },
  { turno: 'Fin de semana (8:00-15:00)', categoria: 'Bebidas', nombre: 'Agua natural 1/5 Litro', precio_mxn: 15 },
  { turno: 'Fin de semana (8:00-15:00)', categoria: 'Bebidas', nombre: 'Refresco', precio_mxn: 30 },
  { turno: 'Fin de semana (8:00-15:00)', categoria: 'Promociones', nombre: 'Promo: Cierre Sin Merma', precio_mxn: 105 },
  { turno: 'Fin de semana (8:00-15:00)', categoria: 'Promociones', nombre: 'Promo: Combo Pareja Birriera', precio_mxn: 190 },
  { turno: 'Fin de semana (8:00-15:00)', categoria: 'Promociones', nombre: 'Promo: Paquete Familiar 10 Tacos', precio_mxn: 270 },
  { turno: 'Fin de semana (8:00-15:00)', categoria: 'Promociones', nombre: 'Promo: Paquete Familiar 6 Quesabirrias + 1/2L Consome', precio_mxn: 295 },
  { turno: 'Martes a Viernes', categoria: 'Alimentos', nombre: 'Molote de Birria', precio_mxn: 30 },
  { turno: 'Martes a Viernes', categoria: 'Alimentos', nombre: 'Molote de Champinones', precio_mxn: 30 },
  { turno: 'Martes a Viernes', categoria: 'Alimentos', nombre: 'Molote de Chicharron prensado', precio_mxn: 30 },
  { turno: 'Martes a Viernes', categoria: 'Alimentos', nombre: 'Molote de Huitlacoche', precio_mxn: 30 },
  { turno: 'Martes a Viernes', categoria: 'Alimentos', nombre: 'Molote de Papas con chorizo', precio_mxn: 30 },
  { turno: 'Martes a Viernes', categoria: 'Alimentos', nombre: 'Molote de Picadillo', precio_mxn: 30 },
  { turno: 'Martes a Viernes', categoria: 'Alimentos', nombre: 'Molote de Queso de hebra', precio_mxn: 30 },
  { turno: 'Martes a Viernes', categoria: 'Alimentos', nombre: 'Molote de Setas', precio_mxn: 30 },
  { turno: 'Martes a Viernes', categoria: 'Alimentos', nombre: 'Molote de Tinga', precio_mxn: 30 },
  { turno: 'Martes a Viernes', categoria: 'Bebidas', nombre: 'Agua de sabor 1 Litro', precio_mxn: 45 },
  { turno: 'Martes a Viernes', categoria: 'Bebidas', nombre: 'Agua de sabor 1/2 Litro', precio_mxn: 25 },
  { turno: 'Martes a Viernes', categoria: 'Bebidas', nombre: 'Agua natural 1/5 Litro', precio_mxn: 15 },
  { turno: 'Martes a Viernes', categoria: 'Bebidas', nombre: 'Refresco', precio_mxn: 30 },
  { turno: 'Martes a Viernes', categoria: 'Promociones', nombre: 'Promo: Combo Entre Semana', precio_mxn: 75 },
  { turno: 'Martes a Viernes', categoria: 'Promociones', nombre: 'Promo: Trio de Molotes', precio_mxn: 85 },
];

let catalogoProductos = [...FALLBACK_CATALOGO];

export function getCatalogoProductos() {
  return catalogoProductos;
}

export function renderProductosSelect() {
  const vTurno = document.getElementById('vTurno');
  const vCategoria = document.getElementById('vCategoria');
  const vProducto = document.getElementById('vProducto');
  const vOtroWrap = document.getElementById('vOtroWrap');
  const vOtroNombre = document.getElementById('vOtroNombre');
  const vPrecio = document.getElementById('vPrecio');
  if (!vTurno || !vCategoria || !vProducto) return;

  const turno = vTurno.value;
  const cat = vCategoria.value;
  vProducto.innerHTML = '';

  if (cat === 'Otros') {
    const opt = document.createElement('option');
    opt.value = '__otro__';
    opt.textContent = 'Producto / servicio personalizado...';
    vProducto.appendChild(opt);
    if (vOtroWrap) vOtroWrap.style.display = 'flex';
    vPrecio.value = '';
    if (vOtroNombre) vOtroNombre.focus();
    return;
  }

  if (vOtroWrap) vOtroWrap.style.display = 'none';
  if (vOtroNombre) vOtroNombre.value = '';

  const filtrados = catalogoProductos.filter((p) => p.turno === turno && p.categoria === cat);
  filtrados.forEach((p) => {
    const opt = document.createElement('option');
    opt.value = p.nombre;
    opt.dataset.price = String(p.precio_mxn);
    opt.textContent = `${p.nombre} ($${Number(p.precio_mxn).toFixed(0)})`;
    vProducto.appendChild(opt);
  });
  if (filtrados.length > 0) vPrecio.value = String(filtrados[0].precio_mxn);
}

export async function loadMesasSelect() {
  const vMesa = document.getElementById('vMesa');
  if (!vMesa || !sb) return;
  const { data, error } = await sb.from('mesas').select('id,nombre').order('id', { ascending: true });
  if (!error && data && data.length > 0) {
    vMesa.innerHTML = '';
    data.forEach((m) => {
      const opt = document.createElement('option');
      opt.value = String(m.id);
      opt.textContent = m.nombre;
      vMesa.appendChild(opt);
    });
  }
}

export async function loadCatalogo() {
  if (!sb) return;
  const { data, error } = await sb
    .from('catalogo_productos')
    .select('id,nombre,precio_mxn,turnos(nombre),categorias(nombre)')
    .order('nombre', { ascending: true });
  if (!error && data && data.length > 0) {
    catalogoProductos = data.map((p) => ({
      id: p.id,
      nombre: p.nombre,
      precio_mxn: p.precio_mxn,
      turno: p.turnos ? p.turnos.nombre : '',
      categoria: p.categorias ? p.categorias.nombre : '',
    }));
    renderProductosSelect();
  }
}

let lastEfectivoDia = 0;

function updateCuadre() {
  loadMesasSelect();
  initTicketModal();
  const cFondo = document.getElementById('cFondo');
  const cContado = document.getElementById('cContado');
  const resEl = document.getElementById('cuadreResult');
  if (!cFondo || !cContado || !resEl) return;
  if (cContado.value === '') {
    resEl.textContent = `Esperado en caja: ${fmtMXN((Number(cFondo.value) || 0) + lastEfectivoDia)}`;
    resEl.className = 'cuadre-result';
    return;
  }
  const esperado = (Number(cFondo.value) || 0) + lastEfectivoDia;
  const contado = Number(cContado.value) || 0;
  const diff = contado - esperado;
  if (Math.abs(diff) < 0.01) {
    resEl.textContent = `Caja cuadrada (${fmtMXN(esperado)})`;
    resEl.className = 'cuadre-result ok';
  } else if (diff > 0) {
    resEl.textContent = `Sobra ${fmtMXN(diff)} (esperado ${fmtMXN(esperado)})`;
    resEl.className = 'cuadre-result ok';
  } else {
    resEl.textContent = `Falta ${fmtMXN(Math.abs(diff))} (esperado ${fmtMXN(esperado)})`;
    resEl.className = 'cuadre-result warn';
  }
}

export function parseVentaNota(notaStr) {
  const parts = String(notaStr || '').split('|').map((s) => s.trim()).filter(Boolean);
  if (parts.length === 0) return { tipo: '', mesaLabel: 'Para llevar', ordenNotas: '' };
  let tipo = '';
  let mesaLabel = 'Para llevar';
  let noteStart = 1;
  if (/^Para Llevar$/i.test(parts[0])) {
    tipo = 'Para Llevar';
    mesaLabel = 'Para llevar';
    noteStart = parts[1] && /^Para llevar$/i.test(parts[1]) ? 2 : 1;
  } else if (/^Comer Aquí$/i.test(parts[0])) {
    tipo = 'Comer Aquí';
    mesaLabel = parts[1] || 'Comer Aquí';
    noteStart = 2;
  } else {
    mesaLabel = parts[0];
    noteStart = 1;
  }
  const extraNotas = parts.slice(noteStart).filter((p) => !/^Comanda #\d+$/i.test(p));
  return {
    tipo,
    mesaLabel,
    ordenNotas: [...new Set(extraNotas)].join(' | '),
  };
}

let ventasLoadSeq = 0;

export async function loadVentasDiaView(onUpdated) {
  const statusMsg = document.getElementById('statusMsg');
  const thead = document.querySelector('#dataTable thead');
  const tbody = document.querySelector('#dataTable tbody');
  const diaFiltro = document.getElementById('diaFiltro');
  if (diaFiltro && !diaFiltro.value) diaFiltro.value = getLocalDateISO();
  const fechaSel = (diaFiltro && diaFiltro.value) ? diaFiltro.value : getLocalDateISO();

  statusMsg.textContent = 'Cargando ventas del día...';
  if (!sb) return;
  const seq = ++ventasLoadSeq;

  const { data, error } = await sb
    .from('ventas_turno')
    .select('id,fecha,turnos(nombre),catalogo_productos(nombre),producto_custom,unidades_vendidas,precio_venta_mxn,ingreso_bruto_mxn,costo_empaque_unitario_mxn,metodos_pago(nombre),notas')
    .eq('fecha', fechaSel)
    .order('id', { ascending: true });

  if (seq !== ventasLoadSeq) return;

  if (error || !data) {
    statusMsg.textContent = 'Error cargando ventas del día.';
    return;
  }

  const headers = ['fecha', 'turno', 'producto', 'unidades', 'precio', 'ingreso', 'empaque', 'metodo_pago', 'notas'];
  const mapped = data.map((r) => ({
    id: r.id,
    row: [
      r.fecha,
      r.turnos ? r.turnos.nombre : '',
      r.producto_custom || (r.catalogo_productos ? r.catalogo_productos.nombre : ''),
      String(r.unidades_vendidas),
      String(r.precio_venta_mxn),
      String(r.ingreso_bruto_mxn),
      String(r.costo_empaque_unitario_mxn),
      r.metodos_pago ? r.metodos_pago.nombre : '',
      r.notas || '',
    ],
  }));

  thead.innerHTML = '';
  tbody.innerHTML = '';
  const trHead = document.createElement('tr');
  [...headers, 'acciones'].forEach((h) => {
    const th = document.createElement('th');
    th.textContent = h.replace(/_/g, ' ');
    trHead.appendChild(th);
  });
  thead.appendChild(trHead);

  if (mapped.length === 0) {
    lastEfectivoDia = 0;
    updateCuadre();
    statusMsg.textContent = `Sin ventas registradas para el ${fechaSel}.`;
    return;
  }

  const totalDia = mapped.reduce((acc, m) => acc + (Number(m.row[5]) || 0), 0);
  const totalEf = mapped.filter((m) => /^efectivo$/i.test(m.row[7])).reduce((a, m) => a + (Number(m.row[5]) || 0), 0);
  const totalTar = mapped.filter((m) => /^tarjeta$/i.test(m.row[7])).reduce((a, m) => a + (Number(m.row[5]) || 0), 0);
  const totalTr = mapped.filter((m) => /^transferencia$/i.test(m.row[7])).reduce((a, m) => a + (Number(m.row[5]) || 0), 0);
  lastEfectivoDia = totalEf;
  updateCuadre();
  statusMsg.textContent = `${mapped.length} venta(s) el ${fechaSel} — Total: ${fmtMXN(totalDia)} | Efectivo: ${fmtMXN(totalEf)} | Tarjeta: ${fmtMXN(totalTar)} | Transferencia: ${fmtMXN(totalTr)}`;

  const getOrderKey = (row) => {
    const nota = String(row[8] || '');
    const comMatch = nota.match(/Comanda #(\d+)/i);
    if (comMatch) return `comanda:${comMatch[1]}`;
    const parsed = parseVentaNota(nota);
    return `${row[0]}|${row[1]}|${row[7]}|${parsed.tipo}|${parsed.mesaLabel}`;
  };

  let groupSeq = 0;
  let prevKey = null;
  const rowGroupIds = mapped.map(({ row }, idx) => {
    const k = getOrderKey(row);
    if (k.startsWith('comanda:')) return k;
    const hasEmpaque = Number(row[6]) > 0;
    if (k !== prevKey || (hasEmpaque && idx > 0)) {
      groupSeq += 1;
      prevKey = k;
    }
    return `seq:${groupSeq}:${k}`;
  });

  mapped.forEach(({ id, row }, rowIdx) => {
    const tr = document.createElement('tr');
    headers.forEach((h, idx) => {
      const td = document.createElement('td');
      const rawVal = row[idx];
      const isCurr = /precio|ingreso|empaque/i.test(h);
      td.textContent = isCurr ? fmtMXN(Number(rawVal)) : rawVal;
      if (isCurr || idx === 3) td.classList.add('num', 'col-compact');
      if (idx === 0) td.classList.add('badge-cell', 'col-compact');
      tr.appendChild(td);
    });
    const tdAct = document.createElement('td');
    tdAct.className = 'col-compact';

    const btnDel = document.createElement('button');
    btnDel.type = 'button';
    btnDel.className = 'btn-row danger';
    btnDel.textContent = 'Eliminar';
    btnDel.onclick = async () => {
      if (btnDel.disabled) return;
      if (!window.confirm(`¿Eliminar la venta #${id} (${row[2]})? Esta acción requiere autorización de administrador.`)) return;
      btnDel.disabled = true;
      try {
        const trace = startTrace('ventas', 'eliminar_venta', `venta_id=${id}, producto=${row[2]}`);
        const ok = await requireAdminPin(window.__currentRole);
        if (!ok) return trace.fail('Autorización denegada', 'pin_admin');
        const { error: delErr } = await sb.from('ventas_turno').delete().eq('id', id);
        if (delErr) {
          trace.fail(delErr, 'delete_ventas_turno');
          return window.alert(`Error al eliminar venta: ${delErr.message}`);
        }
        trace.ok(`Venta #${id} eliminada`);
        loadVentasDiaView(onUpdated);
        if (onUpdated) onUpdated();
      } finally {
        btnDel.disabled = false;
      }
    };

    const btnTick = document.createElement('button');
    btnTick.type = 'button';
    btnTick.className = 'btn-row';
    btnTick.style.marginLeft = '0.35rem';
    btnTick.textContent = 'Ticket';
    btnTick.onclick = () => {
      const grp = rowGroupIds[rowIdx];
      const orderRows = mapped.filter((_, idx) => rowGroupIds[idx] === grp);
      const items = orderRows.map((m) => ({
        producto: m.row[2],
        unidades: Number(m.row[3]),
        precio: Number(m.row[4]),
        total: Number(m.row[5]),
        notas: '',
      }));
      const orderTotal = items.reduce((s, it) => s + it.total, 0);
      const comMatch = String(row[8] || '').match(/Comanda #(\d+)/i);
      const folio = comMatch ? `C-${comMatch[1]}` : `V-${orderRows[0].id}`;
      const { mesaLabel } = parseVentaNota(row[8]);
      const allNotas = orderRows
        .map((m) => parseVentaNota(m.row[8]).ordenNotas)
        .filter(Boolean);
      const ordenNotas = [...new Set(allNotas)].join(' | ');
      openTicketPreview({
        folio,
        fecha: row[0],
        turno: row[1],
        mesa: mesaLabel,
        items,
        total: orderTotal,
        metodo: row[7],
        ordenNotas,
      });
    };
    tdAct.append(btnDel, btnTick);
    tr.appendChild(tdAct);
    tbody.appendChild(tr);
  });
}

let ventasFormInitialized = false;

export function initVentasForm(onUpdated) {
  if (ventasFormInitialized) return;
  ventasFormInitialized = true;
  const vFecha = document.getElementById('vFecha');
  const vTurno = document.getElementById('vTurno');
  const vCategoria = document.getElementById('vCategoria');
  const vProducto = document.getElementById('vProducto');
  const vPrecio = document.getElementById('vPrecio');
  const vOtroWrap = document.getElementById('vOtroWrap');
  const vOtroNombre = document.getElementById('vOtroNombre');
  const ventaForm = document.getElementById('ventaForm');
  const diaFiltro = document.getElementById('diaFiltro');
  const formMsg = document.getElementById('formMsg');

  const hoyLocal = getLocalDateISO();
  if (vFecha) vFecha.value = hoyLocal;
  if (diaFiltro) {
    diaFiltro.value = hoyLocal;
    diaFiltro.addEventListener('change', () => loadVentasDiaView(onUpdated));
  }
  if (vTurno) vTurno.addEventListener('change', renderProductosSelect);
  if (vCategoria) vCategoria.addEventListener('change', renderProductosSelect);
  if (vProducto && vPrecio) {
    vProducto.addEventListener('change', () => {
      const opt = vProducto.options[vProducto.selectedIndex];
      if (vProducto.value === '__otro__') {
        if (vOtroWrap) vOtroWrap.style.display = 'flex';
        vPrecio.value = '';
        if (vOtroNombre) vOtroNombre.focus();
      } else {
        if (vOtroWrap) vOtroWrap.style.display = 'none';
        if (vOtroNombre) vOtroNombre.value = '';
        if (opt && opt.dataset.price) vPrecio.value = opt.dataset.price;
      }
    });
  }

  const setFormMsg = (text, type) => {
    if (!formMsg) return;
    formMsg.textContent = text;
    formMsg.className = `form-msg ${type}`;
  };

  loadMesasSelect();
  initTicketModal();
  const cFondo = document.getElementById('cFondo');
  const cContado = document.getElementById('cContado');
  if (cFondo) cFondo.addEventListener('input', updateCuadre);
  if (cContado) cContado.addEventListener('input', updateCuadre);

  const mReportBtn = document.getElementById('mReportBtn');
  if (mReportBtn) {
    mReportBtn.addEventListener('click', async () => {
      const cant = Number(document.getElementById('mCantidad').value);
      const motivo = document.getElementById('mMotivo').value.trim().replace(/,/g, ';') || 'Sobrante al cierre';
      const mMsg = document.getElementById('mMsg');
      if (!Number.isFinite(cant) || cant <= 0) {
        if (mMsg) { mMsg.textContent = 'Ingresa cantidad > 0'; mMsg.className = 'cuadre-result warn'; }
        return;
      }
      const fecha = (vFecha && vFecha.value) || getLocalDateISO();
      const { error } = await sb.from('mermas').insert([{
        fecha,
        turno_id: 1,
        insumo_id: 1,
        cantidad: cant,
        unidad: 'kg',
        costo_unitario_mxn: 293.91,
        costo_total_merma_mxn: Number((cant * 293.91).toFixed(2)),
        motivo,
        notas: 'Reporte rápido operador',
      }]);
      if (error) {
        if (mMsg) { mMsg.textContent = `Error: ${error.message}`; mMsg.className = 'cuadre-result warn'; }
        return;
      }
      document.getElementById('mCantidad').value = '';
      document.getElementById('mMotivo').value = '';
      if (mMsg) { mMsg.textContent = `Merma registrada (${cant} kg).`; mMsg.className = 'cuadre-result ok'; }
    });
  }

  document.querySelectorAll('.btn-quick').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const fecha = (vFecha && vFecha.value) || getLocalDateISO();
      const nombre = btn.dataset.quickName;
      const precio = Number(btn.dataset.quickPrice);
      const turnoNombre = btn.dataset.quickTurno;
      const turno_id = turnoNombre.includes('Fin') ? 1 : 2;
      const catProd = catalogoProductos.find((p) => p.nombre === nombre && p.turno === turnoNombre);
      const vMesaEl = document.getElementById('vMesa');
      const mesa_id = vMesaEl ? vMesaEl.value : 1;
      const mesa = vMesaEl && vMesaEl.selectedIndex >= 0 ? vMesaEl.options[vMesaEl.selectedIndex].textContent : 'Para llevar';
      const { error } = await addItemToComanda({
        fecha,
        turno_id,
        mesa_id,
        mesaNombre: mesa,
        producto_id: catProd ? catProd.id : null,
        producto_custom: catProd ? null : nombre,
        cantidad: 1,
        precio_unitario_mxn: precio,
      });
      if (error) return setFormMsg(`Error: ${error.message}`, 'error');
      setFormMsg(`+1 ${nombre} agregado a ${mesa}.`, 'ok');
      loadComandasAbiertas(() => { loadVentasDiaView(onUpdated); if (onUpdated) onUpdated(); });
    });
  });

  if (ventaForm) {
    ventaForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fecha = vFecha.value;
      const hoy = getLocalDateISO();
      const unidades = Number(document.getElementById('vUnidades').value);
      const precio = Number(vPrecio.value);
      const empaque = Number(document.getElementById('vEmpaque').value);
      const notas = document.getElementById('vNotas').value.trim().replace(/,/g, ';');
      const esOtro = vProducto.value === '__otro__';
      const productoNombre = esOtro
        ? (vOtroNombre ? vOtroNombre.value.trim().replace(/,/g, ';') : '')
        : vProducto.value;

      if (!fecha || fecha > hoy) return setFormMsg('La fecha es obligatoria y no puede ser futura.', 'error');
      if (!Number.isInteger(unidades) || unidades < 1 || unidades > 1000) return setFormMsg('Unidades entre 1 y 1000.', 'error');
      if (!Number.isFinite(precio) || precio <= 0) return setFormMsg('El precio debe ser mayor a $0.', 'error');
      if (!Number.isFinite(empaque) || empaque < 0) return setFormMsg('El empaque no puede ser negativo.', 'error');
      if (esOtro && !productoNombre) return setFormMsg('Escribe el nombre del producto.', 'error');

      const turnoNombre = vTurno.value;
      const turno_id = turnoNombre.includes('Fin') ? 1 : 2;
      const metodo_pago_id = resolveMetodoPagoId(document.getElementById('vMetodo').value);
      const catProd = !esOtro ? catalogoProductos.find((p) => p.nombre === productoNombre && p.turno === turnoNombre) : null;

      const vMesaEl = document.getElementById('vMesa');
      const mesa_id = vMesaEl ? vMesaEl.value : 1;
      const mesa = vMesaEl && vMesaEl.selectedIndex >= 0 ? vMesaEl.options[vMesaEl.selectedIndex].textContent : 'Para llevar';
      const { error } = await addItemToComanda({
        fecha,
        turno_id,
        mesa_id,
        mesaNombre: mesa,
        producto_id: catProd ? catProd.id : null,
        producto_custom: catProd ? null : productoNombre,
        cantidad: unidades,
        precio_unitario_mxn: precio,
        notas: notas || null,
      });

      if (error) return setFormMsg(`Error al guardar: ${error.message}`, 'error');
      document.getElementById('vNotas').value = '';
      setFormMsg(`Agregado a cuenta abierta (${mesa}).`, 'ok');
      if (diaFiltro) diaFiltro.value = fecha;
      loadComandasAbiertas(() => { loadVentasDiaView(onUpdated); if (onUpdated) onUpdated(); });
    });
  }
}
