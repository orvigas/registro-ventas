const SUPABASE_URL = 'https://uybqfvstrqdwbgwdlwfv.supabase.co';
const SUPABASE_KEY = 'sb_publishable_D7_z0bK-gVlQ6B69kotZfQ_fdXK7UsK';
const sb = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;

const FILE_TO_TABLE = {
  'datos/promociones.csv': 'promociones',
  'datos/ventas_turno.csv': 'ventas_turno',
  'datos/gastos_operativos.csv': 'gastos_operativos',
  'datos/insumos.csv': 'insumos',
  'datos/mermas.csv': 'mermas',
};

const tabs = document.querySelectorAll('.tab');
const searchInput = document.getElementById('searchInput');
const statusMsg = document.getElementById('statusMsg');
const thead = document.querySelector('#dataTable thead');
const tbody = document.querySelector('#dataTable tbody');

let currentHeaders = [];
let currentRows = [];
let currentRowIds = [];
let currentRawRows = [];

function parseCSV(text) {
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length === 0) return { headers: [], rows: [] };
  const splitLine = (line) => line.split(',').map((cell) => cell.trim());
  return {
    headers: splitLine(lines[0]),
    rows: lines.slice(1).map(splitLine),
  };
}

function renderTable(headers, rows) {
  thead.innerHTML = '';
  tbody.innerHTML = '';

  if (headers.length === 0) {
    statusMsg.textContent = 'El archivo está vacío.';
    return;
  }

  const trHead = document.createElement('tr');
  const isNumericCol = headers.map((_, idx) =>
    rows.some((r) => /^[\$\+\-]?\d[\d,\.]*%?$/.test((r[idx] || '').trim()))
  );
  const isCurrencyCol = headers.map((h) =>
    /mxn|precio|costo|monto|ingreso|margen_pesos/i.test(h)
  );
  const isCompactCol = headers.map((h, idx) =>
    isNumericCol[idx] ||
    isCurrencyCol[idx] ||
    /fecha|dias|tipo|periodicidad|unidad|metodo/i.test(h) ||
    rows.some((r) => /^\d{4}-\d{2}-\d{2}$/.test((r[idx] || '').trim()))
  );

  const showActions = currentRole === 'administrador' && currentRowIds.length === rows.length && CRUD_SCHEMAS[currentCrudTable];
  const displayHeaders = showActions ? [...headers, 'acciones'] : headers;

  displayHeaders.forEach((h, idx) => {
    const th = document.createElement('th');
    th.textContent = h.replace(/_/g, ' ');
    if (idx < headers.length && (isNumericCol[idx] || isCurrencyCol[idx])) th.classList.add('num');
    if (idx >= headers.length || isCompactCol[idx]) th.classList.add('col-compact');
    trHead.appendChild(th);
  });
  thead.appendChild(trHead);

  if (rows.length === 0) {
    statusMsg.textContent = 'No hay registros que coincidan con el filtro.';
    return;
  }

  statusMsg.textContent = `Mostrando ${rows.length} registro(s).`;
  rows.forEach((row, rIdx) => {
    const tr = document.createElement('tr');
    headers.forEach((_, idx) => {
      const td = document.createElement('td');
      const rawVal = (row[idx] ?? '').trim();
      const numVal = Number(rawVal);
      if (isCurrencyCol[idx] && rawVal !== '' && !Number.isNaN(numVal)) {
        td.textContent = fmtMXN(numVal);
      } else {
        td.textContent = rawVal;
      }
      if (isNumericCol[idx] || isCurrencyCol[idx]) td.classList.add('num');
      if (isCompactCol[idx]) td.classList.add('col-compact');
      if (idx === 0) td.classList.add('badge-cell');
      tr.appendChild(td);
    });
    if (showActions) {
      const tdAct = document.createElement('td');
      tdAct.className = 'col-compact';
      const id = currentRowIds[rIdx];
      const rawObj = currentRawRows[rIdx];
      const btnE = document.createElement('button');
      btnE.type = 'button';
      btnE.className = 'btn-row';
      btnE.textContent = 'Editar';
      btnE.onclick = () => {
        editingCrudId = id;
        renderCrudForm(currentCrudTable, rawObj);
        crudSection.scrollIntoView({ behavior: 'smooth' });
      };
      const btnD = document.createElement('button');
      btnD.type = 'button';
      btnD.className = 'btn-row danger';
      btnD.style.marginLeft = '0.35rem';
      btnD.textContent = 'Eliminar';
      btnD.onclick = async () => {
        if (!sb) return;
        await sb.from(currentCrudTable).delete().eq('id', id);
        loadCSV(activeFilePath);
        updateKPIs();
      };
      tdAct.append(btnE, btnD);
      tr.appendChild(tdAct);
    }
    tbody.appendChild(tr);
  });
}

async function loadCSV(filePath) {
  activeFilePath = filePath;
  statusMsg.textContent = `Cargando ${filePath}...`;
  const tableName = FILE_TO_TABLE[filePath];
  const dateCol = DATE_COL_BY_TABLE[tableName];
  if (tableDateFilter) {
    tableDateFilter.style.display = dateCol ? 'inline-block' : 'none';
  }
  if (dateCol) {
    await syncDateFilter(tableName, dateCol);
  } else if (dateChips) {
    dateChips.style.display = 'none';
  }

  if (sb && tableName) {
    let query = sb.from(tableName).select('*').order('id', { ascending: true });
    if (dateCol && tableDateFilter && tableDateFilter.value) {
      query = query.eq(dateCol, tableDateFilter.value);
    }
    const { data, error } = await query;
    if (!error && data) {
      if (data.length === 0) {
        currentHeaders = [];
        currentRows = [];
        thead.innerHTML = '';
        tbody.innerHTML = '';
        statusMsg.textContent = dateCol
          ? `Sin registros en ${tableName} para el ${tableDateFilter.value}.`
          : `Sin registros en ${tableName}.`;
        return;
      }
      const headers = Object.keys(data[0]).filter((k) => k !== 'id');
      currentHeaders = headers;
      currentRawRows = data;
      currentRowIds = data.map((r) => r.id);
      currentRows = data.map((row) => headers.map((h) => String(row[h] ?? '')));
      searchInput.value = '';
      renderTable(currentHeaders, currentRows);
      return;
    }
  }
  try {
    const res = await fetch(filePath);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const parsed = parseCSV(text);
    currentHeaders = parsed.headers;
    currentRows = filePath.includes('ventas_turno.csv')
      ? [...parsed.rows, ...getExtraVentas()]
      : parsed.rows;
    searchInput.value = '';
    renderTable(currentHeaders, currentRows);
  } catch (err) {
    thead.innerHTML = '';
    tbody.innerHTML = '';
    statusMsg.textContent = `No se pudo cargar ${filePath} (${err.message}). Si estás en local, usa un servidor web o GitHub Pages.`;
  }
}

const ventaFormSection = document.getElementById('ventaFormSection');
const diaFiltro = document.getElementById('diaFiltro');
if (diaFiltro) diaFiltro.valueAsDate = new Date();

let editingExtraIdx = null;

function renderVentasDia(baseRows, headers) {
  const fechaSel = diaFiltro ? diaFiltro.value : new Date().toISOString().split('T')[0];
  const extras = getExtraVentas();
  const allDayRows = [
    ...baseRows.filter((r) => r[0] === fechaSel).map((r) => ({ row: r, extraIdx: -1 })),
    ...extras.map((r, i) => ({ row: r, extraIdx: i })).filter((item) => item.row[0] === fechaSel),
  ];

  const fullHeaders = [...headers, 'acciones'];
  thead.innerHTML = '';
  tbody.innerHTML = '';

  const trHead = document.createElement('tr');
  fullHeaders.forEach((h) => {
    const th = document.createElement('th');
    th.textContent = h.replace(/_/g, ' ');
    trHead.appendChild(th);
  });
  thead.appendChild(trHead);

  if (allDayRows.length === 0) {
    statusMsg.textContent = `Sin ventas registradas para el ${fechaSel}.`;
    return;
  }

  const totalDia = allDayRows.reduce((acc, item) => acc + (Number(item.row[5]) || 0), 0);
  const totalEfectivo = allDayRows
    .filter((item) => /efectivo/i.test(item.row[7] || '') && !/transferencia/i.test(item.row[7] || ''))
    .reduce((acc, item) => acc + (Number(item.row[5]) || 0), 0);
  const totalTransf = allDayRows
    .filter((item) => /transferencia/i.test(item.row[7] || '') && !/efectivo/i.test(item.row[7] || ''))
    .reduce((acc, item) => acc + (Number(item.row[5]) || 0), 0);
  statusMsg.textContent = `${allDayRows.length} venta(s) el ${fechaSel} — Total: ${fmtMXN(totalDia)} | Efectivo: ${fmtMXN(totalEfectivo)} | Transferencia: ${fmtMXN(totalTransf)}`;

  allDayRows.forEach(({ row, extraIdx }) => {
    const tr = document.createElement('tr');
    headers.forEach((h, idx) => {
      const td = document.createElement('td');
      const rawVal = (row[idx] ?? '').trim();
      const isCurr = /mxn|precio|costo|monto|ingreso|margen_pesos/i.test(h);
      td.textContent = isCurr && rawVal !== '' && !Number.isNaN(Number(rawVal)) ? fmtMXN(Number(rawVal)) : rawVal;
      if (isCurr || /^\d+(\.\d+)?$/.test(rawVal)) td.classList.add('num', 'col-compact');
      if (idx === 0) td.classList.add('badge-cell', 'col-compact');
      tr.appendChild(td);
    });

    const tdAct = document.createElement('td');
    tdAct.className = 'col-compact';
    if (extraIdx >= 0) {
      const btnEdit = document.createElement('button');
      btnEdit.type = 'button';
      btnEdit.className = 'btn-row';
      btnEdit.textContent = 'Editar';
      btnEdit.onclick = () => {
        editingExtraIdx = extraIdx;
        vFecha.value = row[0];
        document.getElementById('vTurno').value = row[1];
        const optExists = Array.from(vProducto.options).some((o) => o.value === row[2]);
        if (optExists) {
          vProducto.value = row[2];
          if (vOtroWrap) vOtroWrap.style.display = 'none';
        } else {
          vProducto.value = '__otro__';
          if (vOtroWrap) vOtroWrap.style.display = 'flex';
          if (vOtroNombre) vOtroNombre.value = row[2];
        }
        document.getElementById('vUnidades').value = row[3];
        vPrecio.value = row[4];
        document.getElementById('vEmpaque').value = row[6];
        document.getElementById('vMetodo').value = row[7];
        document.getElementById('vNotas').value = row[8];
        vFecha.focus();
      };

      const btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'btn-row danger';
      btnDel.style.marginLeft = '0.35rem';
      btnDel.textContent = 'Eliminar';
      btnDel.onclick = () => {
        const list = getExtraVentas();
        list.splice(extraIdx, 1);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
        loadVentasDiaView();
      };
      tdAct.append(btnEdit, btnDel);
    } else {
      tdAct.textContent = 'Base CSV';
    }
    tr.appendChild(tdAct);
    tbody.appendChild(tr);
  });
}

async function loadVentasDiaView() {
  statusMsg.textContent = 'Cargando ventas del día...';
  const fechaSel = diaFiltro ? diaFiltro.value : new Date().toISOString().split('T')[0];
  if (sb) {
    const { data, error } = await sb
      .from('ventas_turno')
      .select('id,fecha,turnos(nombre),catalogo_productos(nombre),producto_custom,unidades_vendidas,precio_venta_mxn,ingreso_bruto_mxn,costo_empaque_unitario_mxn,metodos_pago(nombre),notas')
      .eq('fecha', fechaSel)
      .order('id', { ascending: true });

    if (!error && data) {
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
        statusMsg.textContent = `Sin ventas registradas para el ${fechaSel}.`;
        return;
      }

      const totalDia = mapped.reduce((acc, m) => acc + (Number(m.row[5]) || 0), 0);
      const totalEf = mapped.filter((m) => /^efectivo$/i.test(m.row[7])).reduce((a, m) => a + (Number(m.row[5]) || 0), 0);
      const totalTr = mapped.filter((m) => /^transferencia$/i.test(m.row[7])).reduce((a, m) => a + (Number(m.row[5]) || 0), 0);
      statusMsg.textContent = `${mapped.length} venta(s) el ${fechaSel} — Total: ${fmtMXN(totalDia)} | Efectivo: ${fmtMXN(totalEf)} | Transferencia: ${fmtMXN(totalTr)}`;

      mapped.forEach(({ id, row }) => {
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
        const btnEdit = document.createElement('button');
        btnEdit.type = 'button';
        btnEdit.className = 'btn-row';
        btnEdit.textContent = 'Editar';
        btnEdit.onclick = () => {
          editingExtraIdx = id;
          vFecha.value = row[0];
          vTurno.value = row[1];
          renderProductosSelect();
          document.getElementById('vUnidades').value = row[3];
          vPrecio.value = row[4];
          document.getElementById('vEmpaque').value = row[6];
          document.getElementById('vMetodo').value = row[7];
          document.getElementById('vNotas').value = row[8];
          vFecha.focus();
        };
        const btnDel = document.createElement('button');
        btnDel.type = 'button';
        btnDel.className = 'btn-row danger';
        btnDel.style.marginLeft = '0.35rem';
        btnDel.textContent = 'Eliminar';
        btnDel.onclick = async () => {
          await sb.from('ventas_turno').delete().eq('id', id);
          loadVentasDiaView();
          updateKPIs();
        };
        tdAct.append(btnEdit, btnDel);
        tr.appendChild(tdAct);
        tbody.appendChild(tr);
      });
      return;
    }
  }
  const res = await fetch('datos/ventas_turno.csv');
  const parsed = parseCSV(await res.text());
  renderVentasDia(parsed.rows, parsed.headers);
}

if (diaFiltro) {
  diaFiltro.addEventListener('change', loadVentasDiaView);
}

tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    tabs.forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    const isDia = tab.dataset.view === 'ventas-dia';
    if (ventaFormSection) ventaFormSection.style.display = isDia ? 'block' : 'none';
    if (diaFiltro) diaFiltro.style.display = isDia ? 'inline-block' : 'none';
    searchInput.style.display = isDia ? 'none' : 'inline-block';
    if (isDia) {
      if (crudSection) crudSection.style.display = 'none';
      if (tableDateFilter) tableDateFilter.style.display = 'none';
      if (dateChips) dateChips.style.display = 'none';
      loadVentasDiaView();
    } else {
      const tbl = FILE_TO_TABLE[tab.dataset.file];
      renderCrudForm(tbl);
      loadCSV(tab.dataset.file);
    }
  });
});

const tableDateFilter = document.getElementById('tableDateFilter');
let currentDateColIdx = -1;

const DATE_COL_BY_TABLE = {
  ventas_turno: 'fecha',
  gastos_operativos: 'fecha',
  mermas: 'fecha',
  insumos: 'fecha_actualizacion',
};
let activeFilePath = 'datos/promociones.csv';
const dateChips = document.getElementById('dateChips');

async function syncDateFilter(tableName, dateCol) {
  if (!sb || !tableName || !dateCol) {
    if (dateChips) dateChips.style.display = 'none';
    return;
  }
  const { data } = await sb
    .from(tableName)
    .select(dateCol)
    .order(dateCol, { ascending: false })
    .limit(60);

  const uniqueDates = [...new Set((data || []).map((r) => r[dateCol]).filter(Boolean))];
  if (uniqueDates.length > 0 && !tableDateFilter.value) {
    tableDateFilter.value = uniqueDates[0];
  }
  if (dateChips) {
    dateChips.innerHTML = '';
    if (uniqueDates.length > 0) {
      dateChips.style.display = 'flex';
      uniqueDates.slice(0, 10).forEach((d) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `date-chip${tableDateFilter.value === d ? ' active' : ''}`;
        btn.textContent = d;
        btn.onclick = () => {
          tableDateFilter.value = d;
          loadCSV(activeFilePath);
        };
        dateChips.appendChild(btn);
      });
    } else {
      dateChips.style.display = 'none';
    }
  }
}

function applyTableFilters() {
  const q = searchInput.value.toLowerCase();
  const filtered = currentRows.filter((row) =>
    !q || row.some((cell) => cell.toLowerCase().includes(q))
  );
  renderTable(currentHeaders, filtered);
}

searchInput.addEventListener('input', applyTableFilters);
if (tableDateFilter) {
  tableDateFilter.addEventListener('change', () => {
    if (activeFilePath) loadCSV(activeFilePath);
  });
}

const fmtMXN = (n) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(n);

function toWeekly(monto, periodicidad) {
  const p = (periodicidad || '').toLowerCase();
  if (p.includes('mensual')) return monto / 4.3333;
  if (p.includes('bimestral')) return monto / 8.6667;
  if (p.includes('quincenal')) return monto / 2;
  return monto;
}

async function updateKPIs() {
  try {
    const [gastosRes, insumosRes] = await Promise.all([
      fetch('datos/gastos_operativos.csv'),
      fetch('datos/insumos.csv'),
    ]);
    const gastos = parseCSV(await gastosRes.text());
    const insumos = parseCSV(await insumosRes.text());

    let fijosSem = 0;
    let varSem = 0;
    gastos.rows.forEach((r) => {
      const tipo = (r[3] || '').toLowerCase();
      const monto = parseFloat(r[4]) || 0;
      const sem = toWeekly(monto, r[5]);
      if (tipo === 'fijo') fijosSem += sem;
      else if (tipo === 'variable') varSem += sem;
    });

    const margenProm = 0.4167; // Margen bruto promedio (venta $9,000 - var $5,250) / $9,000
    const pe = fijosSem / margenProm;

    document.getElementById('kpiFijos').textContent = fmtMXN(fijosSem);
    document.getElementById('kpiFijosNote').textContent = 'Calculado desde gastos_operativos.csv';
    document.getElementById('kpiPE').textContent = fmtMXN(pe);

    // Barra de progreso semanal (lunes a domingo actual)
    const peText = document.getElementById('peProgressText');
    const peFill = document.getElementById('peFill');
    if (sb && peText && peFill) {
      const now = new Date();
      const day = now.getDay() === 0 ? 7 : now.getDay();
      const monday = new Date(now);
      monday.setDate(now.getDate() - day + 1);
      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);
      const mondayIso = monday.toISOString().split('T')[0];
      const sundayIso = sunday.toISOString().split('T')[0];
      const { data: weekSales } = await sb
        .from('ventas_turno')
        .select('ingreso_bruto_mxn,producto_custom,catalogo_productos(nombre)')
        .gte('fecha', mondayIso)
        .lte('fecha', sundayIso);
      const ventaSem = (weekSales || []).reduce((s, r) => s + (Number(r.ingreso_bruto_mxn) || 0), 0);
      const pct = pe > 0 ? Math.min(100, (ventaSem / pe) * 100) : 0;
      peFill.style.width = `${pct.toFixed(1)}%`;
      peFill.classList.toggle('ok', ventaSem >= pe);
      peText.textContent = `(${mondayIso} al ${sundayIso}) ${fmtMXN(ventaSem)} / ${fmtMXN(pe)} (${pct.toFixed(0)}%)`;

      const topBody = document.getElementById('topProductosBody');
      if (topBody) {
        const porProd = {};
        (weekSales || []).forEach((r) => {
          const nom = r.producto_custom || (r.catalogo_productos ? r.catalogo_productos.nombre : 'Otro');
          const ing = Number(r.ingreso_bruto_mxn) || 0;
          const factor = /molote/i.test(nom) ? 0.40 : 0.55;
          porProd[nom] = (porProd[nom] || 0) + ing * factor;
        });
        const top = Object.entries(porProd).sort((a, b) => b[1] - a[1]).slice(0, 5);
        topBody.innerHTML = top.length
          ? `<ol class="top-list">${top.map(([n, g]) => `<li><strong>${n}</strong>: ~${fmtMXN(g)} libres</li>`).join('')}</ol>`
          : 'Sin ventas registradas esta semana.';
      }
    }

    const carneRow = insumos.rows.find((r) => (r[1] || '').toLowerCase().includes('carne'));
    if (carneRow) {
      document.getElementById('kpiCarne').textContent = `${fmtMXN(parseFloat(carneRow[7]) || 0)}/kg`;
      document.getElementById('kpiCarneNote').textContent = `Con ${carneRow[6]}% de merma`;
    }
  } catch (err) {
    console.error('Error calculando KPIs:', err);
  }
}

const STORAGE_KEY = 'birria_ventas_extra';
const getExtraVentas = () => JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');

const vFecha = document.getElementById('vFecha');
const vProducto = document.getElementById('vProducto');
const vPrecio = document.getElementById('vPrecio');
const ventaForm = document.getElementById('ventaForm');
const downloadCsvBtn = document.getElementById('downloadCsvBtn');

const vOtroWrap = document.getElementById('vOtroWrap');
const vOtroNombre = document.getElementById('vOtroNombre');

const vTurno = document.getElementById('vTurno');
const vCategoria = document.getElementById('vCategoria');
const FALLBACK_CATALOGO = [
  { turno: 'Fin de semana (8:00-15:00)', categoria: 'Alimentos', nombre: 'Orden de Quesabirrias (2 pzas + consome)', precio_mxn: 90 },
  { turno: 'Fin de semana (8:00-15:00)', categoria: 'Alimentos', nombre: 'Quesabirria (pieza)', precio_mxn: 45 },
  { turno: 'Fin de semana (8:00-15:00)', categoria: 'Alimentos', nombre: 'Taco de birria (pieza)', precio_mxn: 30 },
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

async function loadCatalogo() {
  if (sb) {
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
      return;
    }
  }
  renderProductosSelect();
}

function renderProductosSelect() {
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

  if (filtrados.length > 0) {
    vPrecio.value = String(filtrados[0].precio_mxn);
  }
}

if (vTurno) vTurno.addEventListener('change', renderProductosSelect);
if (vCategoria) vCategoria.addEventListener('change', renderProductosSelect);

if (vFecha) vFecha.valueAsDate = new Date();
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

const crudSection = document.getElementById('crudSection');
const crudTitle = document.getElementById('crudTitle');
const crudForm = document.getElementById('crudForm');
const crudMsg = document.getElementById('crudMsg');
const crudCancelBtn = document.getElementById('crudCancelBtn');
let currentRole = 'operador';
let currentCrudTable = null;
let editingCrudId = null;

const CRUD_SCHEMAS = {
  insumos: [
    { key: 'fecha_actualizacion', label: 'Fecha', type: 'date', required: true },
    { key: 'insumo', label: 'Insumo', type: 'text', required: true },
    { key: 'categoria', label: 'Categoría', type: 'text', required: true },
    { key: 'unidad_compra', label: 'Unidad', type: 'text', required: true },
    { key: 'costo_compra_mxn', label: 'Costo Compra ($)', type: 'number', min: 0.01, step: '0.01', required: true },
    { key: 'cantidad_compra', label: 'Cantidad', type: 'number', min: 0.01, step: '0.01', required: true },
    { key: 'porcentaje_merma', label: '% Merma', type: 'number', min: 0, max: 99, step: '0.1', required: true },
    { key: 'costo_unitario_real_mxn', label: 'Costo Real ($)', type: 'number', min: 0.01, step: '0.01', required: true },
    { key: 'proveedor', label: 'Proveedor', type: 'text', required: false },
    { key: 'notas', label: 'Notas', type: 'text', required: false },
  ],
  gastos_operativos: [
    { key: 'fecha', label: 'Fecha', type: 'date', required: true },
    { key: 'concepto', label: 'Concepto', type: 'text', required: true },
    { key: 'categoria', label: 'Categoría', type: 'text', required: true },
    { key: 'tipo_gasto', label: 'Tipo', type: 'select', options: ['Fijo', 'Variable'], required: true },
    { key: 'monto_mxn', label: 'Monto ($)', type: 'number', min: 0, step: '0.01', required: true },
    { key: 'periodicidad', label: 'Periodicidad', type: 'select', options: ['Semanal', 'Quincenal', 'Mensual', 'Bimestral'], required: true },
    { key: 'notas', label: 'Notas', type: 'text', required: false },
  ],
  mermas: [
    { key: 'fecha', label: 'Fecha', type: 'date', required: true },
    { key: 'cantidad', label: 'Cantidad', type: 'number', min: 0.01, step: '0.01', required: true },
    { key: 'unidad', label: 'Unidad', type: 'text', required: true },
    { key: 'costo_unitario_mxn', label: 'Costo Unit. ($)', type: 'number', min: 0.01, step: '0.01', required: true },
    { key: 'costo_total_merma_mxn', label: 'Costo Total ($)', type: 'number', min: 0.01, step: '0.01', required: true },
    { key: 'motivo', label: 'Motivo', type: 'text', required: true },
    { key: 'notas', label: 'Notas', type: 'text', required: false },
  ],
  promociones: [
    { key: 'nombre_promocion', label: 'Nombre Promoción', type: 'text', required: true },
    { key: 'productos_incluidos', label: 'Productos', type: 'text', required: true },
    { key: 'precio_regular_mxn', label: 'Precio Regular ($)', type: 'number', min: 1, step: '0.01', required: true },
    { key: 'precio_promo_mxn', label: 'Precio Promo ($)', type: 'number', min: 1, step: '0.01', required: true },
    { key: 'costo_real_estimado_mxn', label: 'Costo Real ($)', type: 'number', min: 0, step: '0.01', required: true },
    { key: 'margen_porcentaje', label: 'Margen %', type: 'text', required: true },
    { key: 'objetivo_financiero', label: 'Objetivo', type: 'text', required: false },
    { key: 'notas', label: 'Notas', type: 'text', required: false },
  ],
};

function renderCrudForm(tableName, rowData = null) {
  if (!crudSection || !crudForm) return;
  const schema = CRUD_SCHEMAS[tableName];
  if (!schema || currentRole !== 'administrador') {
    crudSection.style.display = 'none';
    return;
  }
  currentCrudTable = tableName;
  crudSection.style.display = 'block';
  crudTitle.textContent = rowData ? `Editar en ${tableName}` : `Agregar en ${tableName}`;
  crudCancelBtn.style.display = rowData ? 'inline-block' : 'none';
  crudForm.innerHTML = '';

  schema.forEach((f) => {
    const lbl = document.createElement('label');
    lbl.textContent = f.label;
    let inp;
    if (f.type === 'select') {
      inp = document.createElement('select');
      f.options.forEach((o) => {
        const opt = document.createElement('option');
        opt.value = o;
        opt.textContent = o;
        inp.appendChild(opt);
      });
    } else {
      inp = document.createElement('input');
      inp.type = f.type;
      if (f.min !== undefined) inp.min = f.min;
      if (f.max !== undefined) inp.max = f.max;
      if (f.step) inp.step = f.step;
    }
    inp.id = `crud_${f.key}`;
    inp.required = f.required;
    if (rowData && rowData[f.key] !== undefined) inp.value = rowData[f.key];
    else if (f.type === 'date') inp.valueAsDate = new Date();
    lbl.appendChild(inp);
    crudForm.appendChild(lbl);
  });

  const act = document.createElement('div');
  act.className = 'form-actions';
  const btn = document.createElement('button');
  btn.type = 'submit';
  btn.className = 'btn-primary';
  btn.textContent = rowData ? 'Actualizar' : 'Guardar';
  act.appendChild(btn);
  crudForm.appendChild(act);
}

if (crudCancelBtn) {
  crudCancelBtn.onclick = () => {
    editingCrudId = null;
    renderCrudForm(currentCrudTable);
    if (crudMsg) crudMsg.textContent = '';
  };
}

if (crudForm) {
  crudForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!sb || !currentCrudTable || currentRole !== 'administrador') return;
    const schema = CRUD_SCHEMAS[currentCrudTable];
    const payload = {};
    for (const f of schema) {
      const val = document.getElementById(`crud_${f.key}`).value.trim();
      if (f.required && !val) {
        crudMsg.textContent = `El campo ${f.label} es obligatorio.`;
        crudMsg.className = 'form-msg error';
        return;
      }
      if (f.type === 'number') {
        const num = Number(val);
        if (Number.isNaN(num) || (f.min !== undefined && num < f.min)) {
          crudMsg.textContent = `${f.label} debe ser un número válido (>= ${f.min ?? 0}).`;
          crudMsg.className = 'form-msg error';
          return;
        }
        payload[f.key] = num;
      } else {
        payload[f.key] = val.replace(/,/g, ';');
      }
    }

    if (currentCrudTable === 'mermas' || currentCrudTable === 'promociones') payload.turno_id = 1;
    if (currentCrudTable === 'gastos_operativos') payload.metodo_pago_id = 3;

    const { error } = editingCrudId
      ? await sb.from(currentCrudTable).update(payload).eq('id', editingCrudId)
      : await sb.from(currentCrudTable).insert([payload]);

    if (error) {
      crudMsg.textContent = `Error: ${error.message}`;
      crudMsg.className = 'form-msg error';
      return;
    }
    editingCrudId = null;
    crudMsg.textContent = 'Registro guardado en Supabase.';
    crudMsg.className = 'form-msg ok';
    renderCrudForm(currentCrudTable);
    loadCSV(`datos/${currentCrudTable}.csv`);
    updateKPIs();
  });
}

const loginSection = document.getElementById('loginSection');
const appMain = document.getElementById('appMain');
const userBar = document.getElementById('userBar');
const userBadge = document.getElementById('userBadge');
const logoutBtn = document.getElementById('logoutBtn');
const loginForm = document.getElementById('loginForm');
const loginMsg = document.getElementById('loginMsg');

const SESSION_KEY = 'birria_session';
const APP_USERS = [
  {
    email: 'orvigas@gmail.com',
    nombre: 'Orlando Villegas',
    rol: 'administrador',
    hash: '000abec0e19a13ceb58ca79f9dc3b9511bfbb62f90e7420219837b572bcaf409',
  },
  {
    email: 'dovg.samantha@gmail.com',
    nombre: 'Samantha Gutierrez',
    rol: 'operador',
    hash: '3fa5c609dc1010df01d7e702c5deec1e2a581cce1a6af7eb0a855d06da53ec51',
  },
];

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function initSession() {
  const raw = sessionStorage.getItem(SESSION_KEY);
  const session = raw ? JSON.parse(raw) : null;
  if (!session) {
    if (loginSection) loginSection.style.display = 'flex';
    if (appMain) appMain.style.display = 'none';
    if (userBar) userBar.style.display = 'none';
    return;
  }

  const { rol, nombre } = session;
  currentRole = rol;
  if (loginSection) loginSection.style.display = 'none';
  if (appMain) appMain.style.display = 'block';
  if (userBar) userBar.style.display = 'flex';
  if (userBadge) userBadge.textContent = `${nombre} (${rol})`;

  document.querySelectorAll('.admin-only').forEach((el) => {
    el.style.display = rol === 'administrador' ? 'inline-block' : 'none';
  });

  renderProductosSelect();
  loadCatalogo();
  updateKPIs();
  renderCrudForm('promociones');
  loadCSV('datos/promociones.csv');
}

if (loginForm) {
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (loginMsg) { loginMsg.textContent = 'Verificando...'; loginMsg.className = 'form-msg'; }
    const email = document.getElementById('loginEmail').value.trim().toLowerCase();
    const password = document.getElementById('loginPassword').value;
    const passHash = await sha256(password);
    const user = APP_USERS.find((u) => u.email === email && u.hash === passHash);
    if (!user) {
      if (loginMsg) { loginMsg.textContent = 'Correo o contraseña incorrectos.'; loginMsg.className = 'form-msg error'; }
      return;
    }
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ email: user.email, nombre: user.nombre, rol: user.rol }));
    const tipoSemanaSelect = document.getElementById('tipoSemanaSelect');
const carneCalcBody = document.getElementById('carneCalcBody');
if (tipoSemanaSelect && carneCalcBody) {
  tipoSemanaSelect.addEventListener('change', () => {
    if (tipoSemanaSelect.value === 'quincena') {
      carneCalcBody.innerHTML = '<strong>14 kg crudos</strong> (~201 piezas de 40g) — Inversión aprox: <strong>$2,366.00</strong>.';
    } else {
      carneCalcBody.innerHTML = '<strong>8 kg crudos</strong> (~115 piezas de 40g) — Ahorras <strong>$1,014.00</strong> vs 14 kg.';
    }
  });
}
const exportAllBtn = document.getElementById('exportAllBtn');

function downloadRowsAsCsv(filename, headers, rows) {
  if (!headers || headers.length === 0) return;
  const escapeCell = (v) => {
    const s = String(v ?? '');
    return s.includes(',') || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.join(','), ...rows.map((r) => r.map(escapeCell).join(','))];
  const blob = new Blob([lines.join('\n') + '\n'], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
}

if (exportFilteredBtn) {
  exportFilteredBtn.addEventListener('click', () => {
    const tableName = FILE_TO_TABLE[activeFilePath] || 'datos';
    const q = searchInput.value.toLowerCase();
    const filtered = currentRows.filter((row) =>
      !q || row.some((cell) => cell.toLowerCase().includes(q))
    );
    downloadRowsAsCsv(`${tableName}_filtrado.csv`, currentHeaders, filtered);
  });
}

if (exportAllBtn) {
  exportAllBtn.addEventListener('click', async () => {
    const tableName = FILE_TO_TABLE[activeFilePath];
    if (!sb || !tableName) return;
    const { data, error } = await sb.from(tableName).select('*').order('id', { ascending: true });
    if (error || !data || data.length === 0) return;
    const headers = Object.keys(data[0]).filter((k) => k !== 'id');
    const rows = data.map((row) => headers.map((h) => String(row[h] ?? '')));
    downloadRowsAsCsv(`${tableName}_completo.csv`, headers, rows);
  });
}

initSession();
  });
}

if (logoutBtn) {
  logoutBtn.addEventListener('click', () => {
    sessionStorage.removeItem(SESSION_KEY);
    const tipoSemanaSelect = document.getElementById('tipoSemanaSelect');
const carneCalcBody = document.getElementById('carneCalcBody');
if (tipoSemanaSelect && carneCalcBody) {
  tipoSemanaSelect.addEventListener('change', () => {
    if (tipoSemanaSelect.value === 'quincena') {
      carneCalcBody.innerHTML = '<strong>14 kg crudos</strong> (~201 piezas de 40g) — Inversión aprox: <strong>$2,366.00</strong>.';
    } else {
      carneCalcBody.innerHTML = '<strong>8 kg crudos</strong> (~115 piezas de 40g) — Ahorras <strong>$1,014.00</strong> vs 14 kg.';
    }
  });
}
const exportAllBtn = document.getElementById('exportAllBtn');

function downloadRowsAsCsv(filename, headers, rows) {
  if (!headers || headers.length === 0) return;
  const escapeCell = (v) => {
    const s = String(v ?? '');
    return s.includes(',') || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.join(','), ...rows.map((r) => r.map(escapeCell).join(','))];
  const blob = new Blob([lines.join('\n') + '\n'], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
}

if (exportFilteredBtn) {
  exportFilteredBtn.addEventListener('click', () => {
    const tableName = FILE_TO_TABLE[activeFilePath] || 'datos';
    const q = searchInput.value.toLowerCase();
    const filtered = currentRows.filter((row) =>
      !q || row.some((cell) => cell.toLowerCase().includes(q))
    );
    downloadRowsAsCsv(`${tableName}_filtrado.csv`, currentHeaders, filtered);
  });
}

if (exportAllBtn) {
  exportAllBtn.addEventListener('click', async () => {
    const tableName = FILE_TO_TABLE[activeFilePath];
    if (!sb || !tableName) return;
    const { data, error } = await sb.from(tableName).select('*').order('id', { ascending: true });
    if (error || !data || data.length === 0) return;
    const headers = Object.keys(data[0]).filter((k) => k !== 'id');
    const rows = data.map((row) => headers.map((h) => String(row[h] ?? '')));
    downloadRowsAsCsv(`${tableName}_completo.csv`, headers, rows);
  });
}

initSession();
  });
}

const tipoSemanaSelect = document.getElementById('tipoSemanaSelect');
const carneCalcBody = document.getElementById('carneCalcBody');
if (tipoSemanaSelect && carneCalcBody) {
  tipoSemanaSelect.addEventListener('change', () => {
    if (tipoSemanaSelect.value === 'quincena') {
      carneCalcBody.innerHTML = '<strong>14 kg crudos</strong> (~201 piezas de 40g) — Inversión aprox: <strong>$2,366.00</strong>.';
    } else {
      carneCalcBody.innerHTML = '<strong>8 kg crudos</strong> (~115 piezas de 40g) — Ahorras <strong>$1,014.00</strong> vs 14 kg.';
    }
  });
}
const exportAllBtn = document.getElementById('exportAllBtn');

function downloadRowsAsCsv(filename, headers, rows) {
  if (!headers || headers.length === 0) return;
  const escapeCell = (v) => {
    const s = String(v ?? '');
    return s.includes(',') || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.join(','), ...rows.map((r) => r.map(escapeCell).join(','))];
  const blob = new Blob([lines.join('\n') + '\n'], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
}

if (exportFilteredBtn) {
  exportFilteredBtn.addEventListener('click', () => {
    const tableName = FILE_TO_TABLE[activeFilePath] || 'datos';
    const q = searchInput.value.toLowerCase();
    const filtered = currentRows.filter((row) =>
      !q || row.some((cell) => cell.toLowerCase().includes(q))
    );
    downloadRowsAsCsv(`${tableName}_filtrado.csv`, currentHeaders, filtered);
  });
}

if (exportAllBtn) {
  exportAllBtn.addEventListener('click', async () => {
    const tableName = FILE_TO_TABLE[activeFilePath];
    if (!sb || !tableName) return;
    const { data, error } = await sb.from(tableName).select('*').order('id', { ascending: true });
    if (error || !data || data.length === 0) return;
    const headers = Object.keys(data[0]).filter((k) => k !== 'id');
    const rows = data.map((row) => headers.map((h) => String(row[h] ?? '')));
    downloadRowsAsCsv(`${tableName}_completo.csv`, headers, rows);
  });
}

initSession();

if (ventaForm) {
  const formMsg = document.getElementById('formMsg');
  const setFormMsg = (text, type) => {
    if (!formMsg) return;
    formMsg.textContent = text;
    formMsg.className = `form-msg ${type}`;
  };

  ventaForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const fecha = vFecha.value;
    const hoy = new Date().toISOString().split('T')[0];
    const unidadesRaw = document.getElementById('vUnidades').value;
    const unidades = Number(unidadesRaw);
    const precio = Number(vPrecio.value);
    const empaque = Number(document.getElementById('vEmpaque').value);
    const notas = document.getElementById('vNotas').value.trim().replace(/,/g, ';');

    if (!fecha || fecha > hoy) {
      return setFormMsg('La fecha es obligatoria y no puede ser futura.', 'error');
    }
    if (!Number.isInteger(unidades) || unidades < 1 || unidades > 1000) {
      return setFormMsg('Las unidades deben ser un número entero entre 1 y 1000.', 'error');
    }
    if (!Number.isFinite(precio) || precio <= 0) {
      return setFormMsg('El precio unitario debe ser mayor a $0.', 'error');
    }
    if (!Number.isFinite(empaque) || empaque < 0) {
      return setFormMsg('El costo de empaque no puede ser negativo.', 'error');
    }

    const esOtro = vProducto.value === '__otro__';
    const productoNombre = esOtro
      ? (vOtroNombre ? vOtroNombre.value.trim().replace(/,/g, ';') : '')
      : vProducto.value;

    if (esOtro && !productoNombre) {
      return setFormMsg('Escribe el nombre del producto o servicio.', 'error');
    }

    const row = [
      fecha,
      document.getElementById('vTurno').value,
      productoNombre,
      String(unidades),
      precio.toFixed(2),
      (unidades * precio).toFixed(2),
      empaque.toFixed(2),
      document.getElementById('vMetodo').value,
      notas || 'Captura web',
    ];
    const extras = getExtraVentas();
    if (editingExtraIdx !== null) {
      extras[editingExtraIdx] = row;
      editingExtraIdx = null;
      setFormMsg('Venta actualizada correctamente.', 'ok');
    } else {
      extras.push(row);
      setFormMsg('Venta registrada correctamente.', 'ok');
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(extras));
    document.getElementById('vNotas').value = '';
    loadVentasDiaView();
  });
}

if (downloadCsvBtn) {
  downloadCsvBtn.addEventListener('click', async () => {
    const res = await fetch('datos/ventas_turno.csv');
    const baseText = await res.text();
    const extras = getExtraVentas().map((r) => r.join(',')).join('\n');
    const fullCsv = extras ? `${baseText.trim()}\n${extras}\n` : baseText;
    const blob = new Blob([fullCsv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'ventas_turno.csv';
    a.click();
  });
}

updateKPIs();
loadCSV('datos/promociones.csv');
