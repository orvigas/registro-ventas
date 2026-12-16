import { sb, FILE_TO_TABLE, DATE_COL_BY_TABLE, fmtMXN, parseCSV, loadMetodosPago } from './supabase.js';
import { updateKPIs, initCarneCalc } from './kpis.js';
import { renderProductosSelect, loadCatalogo, loadMesasSelect, loadVentasDiaView, initVentasForm, OFFLINE_QUEUE_KEY } from './ventas.js';
import { loadComandasAbiertas } from './comandas.js';
import { initPos, renderPosMesas } from './pos.js';
import { loadConfigForm, loadMesasDropdown, initMesasUnified } from './config.js';
import { refreshTurnoCaja, initCajaHandlers, setActiveVentasAccordion, resetCajaState } from './caja.js';
import { loadAuditLogs, initLogsHandlers } from './logs.js';
import { initUsersAdmin, loadUsersDropdown } from './users-admin.js';
import { clearLoggerCache } from './logger.js';

const tabs = document.querySelectorAll('.tabs .tab');
const searchInput = document.getElementById('searchInput');
const tableDateFilter = document.getElementById('tableDateFilter');
const dateChips = document.getElementById('dateChips');
const statusMsg = document.getElementById('statusMsg');

let toastTimer = null;
let toastHideTimer = null;
window.showToast = function showToast(msg, type = 'ok') {
  const el = document.getElementById('appToast');
  if (!el) return;
  if (toastTimer) clearTimeout(toastTimer);
  if (toastHideTimer) clearTimeout(toastHideTimer);
  el.textContent = msg;
  el.className = `app-toast app-toast--${type}`;
  el.hidden = false;
  requestAnimationFrame(() => el.classList.add('show'));
  toastTimer = setTimeout(() => {
    el.classList.remove('show');
    toastHideTimer = setTimeout(() => { el.hidden = true; }, 220);
  }, 3000);
};
const thead = document.querySelector('#dataTable thead');
const tbody = document.querySelector('#dataTable tbody');
const ventaFormSection = document.getElementById('ventaFormSection');
const diaFiltro = document.getElementById('diaFiltro');
const crudSection = document.getElementById('crudSection');

let currentRole = 'operador';
let crudMod = null;
let activeFilePath = 'datos/promociones.csv';
let currentHeaders = [];
let currentRows = [];
let currentRowIds = [];
let currentRawRows = [];

function renderTable(headers, rows) {
  thead.innerHTML = '';
  tbody.innerHTML = '';
  if (headers.length === 0) {
    statusMsg.textContent = 'El archivo está vacío.';
    return;
  }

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

  const crudTable = crudMod ? crudMod.getCrudState().currentCrudTable : null;
  const showActions = currentRole === 'administrador' && currentRowIds.length === rows.length && crudMod && crudMod.CRUD_SCHEMAS[crudTable];
  const displayHeaders = showActions ? [...headers, 'acciones'] : headers;

  const trHead = document.createElement('tr');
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
      td.textContent = isCurrencyCol[idx] && rawVal !== '' && !Number.isNaN(numVal) ? fmtMXN(numVal) : rawVal;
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
        crudMod.setEditingCrudId(id);
        crudMod.renderCrudForm(crudTable, rawObj);
        crudSection.scrollIntoView({ behavior: 'smooth' });
      };
      const btnD = document.createElement('button');
      btnD.type = 'button';
      btnD.className = 'btn-row danger';
      btnD.style.marginLeft = '0.35rem';
      btnD.textContent = 'Eliminar';
      btnD.onclick = async () => {
        if (btnD.disabled) return;
        if (!window.confirm(`¿Eliminar el registro #${id} de ${crudTable}?`)) return;
        btnD.disabled = true;
        try {
          const { error } = await sb.from(crudTable).delete().eq('id', id);
          if (error) {
            if (typeof window.showToast === 'function') window.showToast(`Error al eliminar: ${error.message}`, 'error');
            else window.alert(`Error al eliminar: ${error.message}`);
            return;
          }
          if (typeof window.showToast === 'function') window.showToast('Registro eliminado.', 'ok');
          loadCSV(activeFilePath);
          updateKPIs();
        } finally {
          btnD.disabled = false;
        }
      };
      tdAct.append(btnE, btnD);
      tr.appendChild(tdAct);
    }
    tbody.appendChild(tr);
  });
  const qEl = document.getElementById('tableQuickSearch');
  if (qEl && qEl.value.trim()) {
    const q = qEl.value.trim().toLowerCase();
    tbody.querySelectorAll('tr').forEach((tr) => {
      const text = (tr.textContent || '').toLowerCase();
      tr.style.display = text.includes(q) ? '' : 'none';
    });
  }
}

async function syncDateFilter(tableName, dateCol) {
  if (!sb || !tableName || !dateCol) {
    if (dateChips) dateChips.style.display = 'none';
    return;
  }
  const { data } = await sb.from(tableName).select(dateCol).order(dateCol, { ascending: false }).limit(60);
  const uniqueDates = [...new Set((data || []).map((r) => r[dateCol]).filter(Boolean))];
  if (uniqueDates.length > 0 && !tableDateFilter.value) tableDateFilter.value = uniqueDates[0];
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

let csvLoadSeq = 0;

async function loadCSV(filePath) {
  if (!filePath) return;
  const seq = ++csvLoadSeq;
  activeFilePath = filePath;
  statusMsg.textContent = `Cargando ${filePath}...`;
  const tableName = FILE_TO_TABLE[filePath];
  const dateCol = DATE_COL_BY_TABLE[tableName];
  if (tableDateFilter) tableDateFilter.style.display = dateCol ? 'inline-block' : 'none';
  if (dateCol) {
    await syncDateFilter(tableName, dateCol);
    if (seq !== csvLoadSeq) return;
  } else if (dateChips) {
    dateChips.style.display = 'none';
  }

  if (sb && tableName) {
    let query = sb.from(tableName).select('*').order('id', { ascending: true });
    if (dateCol && tableDateFilter && tableDateFilter.value) query = query.eq(dateCol, tableDateFilter.value);
    const { data, error } = await query;
    if (seq !== csvLoadSeq) return;
    if (!error && data) {
      if (data.length === 0) {
        currentHeaders = [];
        currentRows = [];
        currentRowIds = [];
        currentRawRows = [];
        thead.innerHTML = '';
        tbody.innerHTML = '';
        statusMsg.textContent = dateCol ? `Sin registros en ${tableName} para el ${tableDateFilter.value}.` : `Sin registros en ${tableName}.`;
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
  const res = await fetch(filePath);
  if (seq !== csvLoadSeq) return;
  if (!res.ok) {
    currentHeaders = [];
    currentRows = [];
    thead.innerHTML = '';
    tbody.innerHTML = '';
    statusMsg.textContent = `Sin registros en ${tableName || filePath}.`;
    return;
  }
  const parsed = parseCSV(await res.text());
  currentHeaders = parsed.headers;
  currentRows = parsed.rows;
  currentRowIds = [];
  searchInput.value = '';
  renderTable(currentHeaders, currentRows);
}

function applyTableFilters() {
  const q = searchInput.value.toLowerCase();
  const filtered = currentRows.filter((row) => !q || row.some((cell) => cell.toLowerCase().includes(q)));
  renderTable(currentHeaders, filtered);
}

searchInput.addEventListener('input', applyTableFilters);
const tableQuickSearch = document.getElementById('tableQuickSearch');
if (tableQuickSearch) {
  tableQuickSearch.addEventListener('input', () => {
    const q = tableQuickSearch.value.trim().toLowerCase();
    const tbody = document.getElementById('tableBody') || document.querySelector('#dataTable tbody');
    if (!tbody) return;
    tbody.querySelectorAll('tr').forEach((tr) => {
      const text = (tr.textContent || '').toLowerCase();
      tr.style.display = !q || text.includes(q) ? '' : 'none';
    });
  });
}
if (tableDateFilter) tableDateFilter.addEventListener('change', () => { if (activeFilePath) loadCSV(activeFilePath); });

tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    if (currentRole !== 'administrador' && tab.dataset.view !== 'ventas-dia') return;
    tabs.forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    const bc = document.getElementById('breadcrumbCurrent');
    const labelEl = tab.querySelector('span:last-child');
    if (bc) bc.textContent = (labelEl ? labelEl.textContent : tab.textContent).trim();
    const isDia = tab.dataset.view === 'ventas-dia';
    const isConfig = tab.dataset.file === 'datos/mesas.csv';
    const isLogs = tab.dataset.file === 'datos/audit_logs.csv';
    const isUsers = tab.dataset.file === 'datos/perfiles_usuarios.csv';
    const isReportes = tab.dataset.file === 'datos/ventas_turno.csv';
    document.querySelectorAll('.promo-banner, .kpis, .pe-bar-panel, .insights-grid, .pnl-card').forEach((el) => {
      el.style.display = isReportes ? '' : 'none';
    });
    const configSection = document.getElementById('configSection');
    if (configSection) configSection.style.display = (isConfig && currentRole === 'administrador') ? 'block' : 'none';
    const logsSection = document.getElementById('logsSection');
    if (logsSection) logsSection.style.display = (isLogs && currentRole === 'administrador') ? 'block' : 'none';
    if (isLogs && currentRole === 'administrador') loadAuditLogs();
    if (isConfig && currentRole === 'administrador') {
      loadConfigForm();
      loadMesasDropdown();
    }
    const posWorkspace = document.getElementById('posWorkspace');
    const cajaTurnoSection = document.getElementById('cajaTurnoSection');
    const dataTableSection = document.getElementById('dataTableSection');
    if (cajaTurnoSection) cajaTurnoSection.style.display = isDia ? 'block' : 'none';
    if (isDia) refreshTurnoCaja();
    else if (dataTableSection) dataTableSection.classList.remove('acc-collapsed');
    const comandasSection = document.getElementById('comandasSection');
    if (posWorkspace) posWorkspace.style.display = isDia ? 'grid' : 'none';
    if (comandasSection) comandasSection.style.display = isDia ? 'block' : 'none';
    if (ventaFormSection) ventaFormSection.style.display = 'none';
    if (diaFiltro) diaFiltro.style.display = isDia ? 'inline-block' : 'none';
    searchInput.style.display = isDia ? 'none' : 'inline-block';

    const usersAdminSection = document.getElementById('usersAdminSection');
    const dataTablePanel = document.getElementById('dataTable')?.closest('.panel');
    if (usersAdminSection) usersAdminSection.style.display = (isUsers && currentRole === 'administrador') ? 'block' : 'none';
    if (dataTablePanel) dataTablePanel.style.display = (isUsers || isConfig) ? 'none' : 'block';
    if ((isUsers || isConfig) && currentRole === 'administrador') {
      if (crudSection) crudSection.style.display = 'none';
      if (isUsers) loadUsersDropdown();
      return;
    }
    if (isLogs) {
      if (crudSection) crudSection.style.display = 'none';
      if (tableDateFilter) tableDateFilter.style.display = 'none';
      if (dateChips) dateChips.style.display = 'none';
      return;
    }
    if (isDia) {
      if (crudSection) crudSection.style.display = 'none';
      if (tableDateFilter) tableDateFilter.style.display = 'none';
      if (dateChips) dateChips.style.display = 'none';
      loadComandasAbiertas(() => { loadVentasDiaView(updateKPIs); updateKPIs(); });
      loadVentasDiaView(updateKPIs);
    } else {
      const tbl = FILE_TO_TABLE[tab.dataset.file];
      if (crudMod) crudMod.renderCrudForm(tbl);
      loadCSV(tab.dataset.file);
    }
  });
});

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

const exportFilteredBtn = document.getElementById('exportFilteredBtn');
const exportAllBtn = document.getElementById('exportAllBtn');
if (exportFilteredBtn) {
  exportFilteredBtn.addEventListener('click', () => {
    const tableName = FILE_TO_TABLE[activeFilePath] || 'datos';
    const q = searchInput.value.trim().toLowerCase();
    const qQuick = (document.getElementById('tableQuickSearch')?.value || '').trim().toLowerCase();
    const filtered = currentRows.filter((row) => {
      const matchMain = !q || row.some((cell) => cell.toLowerCase().includes(q));
      const matchQuick = !qQuick || row.some((cell) => cell.toLowerCase().includes(qQuick));
      return matchMain && matchQuick;
    });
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
    downloadRowsAsCsv(`${tableName}_completo.csv`, headers, data.map((r) => headers.map((h) => String(r[h] ?? ''))));
  });
}

const loginSection = document.getElementById('loginSection');
const appMain = document.getElementById('appMain');
const userBar = document.getElementById('userBar');
const userBadge = document.getElementById('userBadge');
const logoutBtn = document.getElementById('logoutBtn');
const loginForm = document.getElementById('loginForm');
const loginMsg = document.getElementById('loginMsg');

let listenersInitialized = false;

async function initSession() {
  if (!sb) return;
  const { data: { session } } = await sb.auth.getSession();
  const headerNavWrap = document.getElementById('headerNavWrap');
  if (!session) {
    resetCajaState();
    clearLoggerCache();
    currentRole = 'operador';
    window.__currentRole = 'operador';
    if (loginSection) loginSection.style.display = 'flex';
    if (appMain) appMain.style.display = 'none';
    if (userBar) userBar.style.display = 'none';
    if (headerNavWrap) headerNavWrap.style.display = 'none';
    return;
  }

  const { data: perfil, error: perfilErr } = await sb
    .from('perfiles_usuarios')
    .select('nombre,rol,activo')
    .eq('id', session.user.id)
    .maybeSingle();

  if (perfilErr || !perfil || perfil.activo === false) {
    await sb.auth.signOut();
    resetCajaState();
    clearLoggerCache();
    currentRole = 'operador';
    window.__currentRole = 'operador';
    if (loginSection) loginSection.style.display = 'flex';
    if (appMain) appMain.style.display = 'none';
    if (userBar) userBar.style.display = 'none';
    if (headerNavWrap) headerNavWrap.style.display = 'none';
    if (loginMsg) {
      loginMsg.textContent = perfil && perfil.activo === false
        ? 'Tu usuario ha sido desactivado. Contacta al administrador.'
        : 'Tu cuenta no tiene un perfil activo asignado. Contacta al administrador.';
      loginMsg.className = 'form-msg error';
    }
    return;
  }

  const rol = perfil.rol;
  const nombre = perfil.nombre || session.user.email;
  currentRole = rol;
  window.__currentRole = rol;

  if (loginSection) loginSection.style.display = 'none';
  if (appMain) appMain.style.display = 'block';
  if (userBar) userBar.style.display = 'flex';
  if (headerNavWrap) headerNavWrap.style.display = 'block';
  if (userBadge) userBadge.textContent = `${nombre} (${rol})`;

  document.querySelectorAll('.admin-only').forEach((el) => {
    el.style.display = rol === 'administrador' ? '' : 'none';
  });

  if (rol === 'administrador' && !crudMod) {
    crudMod = await import('./crud.js');
    crudMod.initCrudHandlers((tbl) => {
      loadCSV(`datos/${tbl}.csv`);
      updateKPIs();
      if (tbl === 'mesas') {
        loadMesasSelect();
        renderPosMesas();
      }
    });
  }

  if (!listenersInitialized) {
    listenersInitialized = true;
    initCarneCalc();
    initVentasForm(updateKPIs);
    initMesasUnified();
    initCajaHandlers(() => {
      loadComandasAbiertas(() => { loadVentasDiaView(updateKPIs); updateKPIs(); });
      loadVentasDiaView(updateKPIs);
      updateKPIs();
    });
    initLogsHandlers();
    initUsersAdmin(() => loadCSV('datos/perfiles_usuarios.csv'));
    initPos(() => { loadVentasDiaView(updateKPIs); updateKPIs(); });
    document.querySelectorAll('.acc-toggle[data-acc-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.disabled || btn.closest('.pos-locked')) return;
        setActiveVentasAccordion(btn.dataset.accTarget);
        if (btn.dataset.accTarget === 'dataTableSection') {
          const activeTab = document.querySelector('.tab.active');
          if (activeTab && activeTab.dataset.view === 'ventas-dia') {
            loadVentasDiaView(updateKPIs);
          }
        }
      });
    });
  }
  renderProductosSelect();
  loadMetodosPago();
  loadCatalogo();
  updateKPIs();
  flushOfflineQueue();

  const diaTab = document.querySelector('.tab[data-view="ventas-dia"]');
  if (diaTab) diaTab.click();
}

if (loginForm) {
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (loginMsg) { loginMsg.textContent = 'Verificando...'; loginMsg.className = 'form-msg'; }
    try {
      const email = document.getElementById('loginEmail').value.trim().toLowerCase();
      const password = document.getElementById('loginPassword').value;
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) {
        if (loginMsg) { loginMsg.textContent = `Error: ${error.message}`; loginMsg.className = 'form-msg error'; }
        return;
      }
      if (loginMsg) loginMsg.textContent = '';
      clearLoggerCache();
      await initSession();
    } catch (err) {
      if (loginMsg) { loginMsg.textContent = `Error: ${err.message}`; loginMsg.className = 'form-msg error'; }
    }
  });
}

if (logoutBtn) {
  logoutBtn.addEventListener('click', async () => {
    clearLoggerCache();
    resetCajaState();
    await sb.auth.signOut();
    initSession();
  });
}

if ('serviceWorker' in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  let swRefreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController && !swRefreshing) {
      swRefreshing = true;
      window.location.reload();
    }
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then((reg) => reg.update()).catch(() => {});
  });
}

function isNetworkFlushError(err) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const msg = String(err?.message || err || '');
  return /fetch|network|failed to fetch|timeout|connection/i.test(msg);
}

let isFlushingOffline = false;
async function flushOfflineQueue() {
  if (isFlushingOffline || !sb || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
  let queue = [];
  try {
    queue = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || '[]');
  } catch (_) {
    localStorage.removeItem(OFFLINE_QUEUE_KEY);
    return;
  }
  if (!Array.isArray(queue) || queue.length === 0) return;
  isFlushingOffline = true;
  try {
    const { error } = await sb.from('ventas_turno').insert(queue);
    if (!error) {
      localStorage.removeItem(OFFLINE_QUEUE_KEY);
      if (typeof window.showToast === 'function') {
        window.showToast(`Sincronizadas ${queue.length} venta(s) pendiente(s).`, 'ok');
      }
      loadVentasDiaView(updateKPIs);
      loadComandasAbiertas(() => { loadVentasDiaView(updateKPIs); updateKPIs(); });
      refreshTurnoCaja();
      updateKPIs();
      return;
    }

    if (isNetworkFlushError(error)) return;

    const remaining = [];
    const failed = [];
    let synced = 0;
    for (const row of queue) {
      try {
        const { error: rowErr } = await sb.from('ventas_turno').insert([row]);
        if (!rowErr) {
          synced += 1;
        } else if (isNetworkFlushError(rowErr)) {
          remaining.push(row);
        } else {
          failed.push({ row, error: rowErr.message });
        }
      } catch (e) {
        if (isNetworkFlushError(e)) remaining.push(row);
        else failed.push({ row, error: e.message });
      }
    }

    if (remaining.length > 0) localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(remaining));
    else localStorage.removeItem(OFFLINE_QUEUE_KEY);

    if (failed.length > 0) {
      try {
        const prevFailed = JSON.parse(localStorage.getItem('birria_offline_failed') || '[]');
        localStorage.setItem('birria_offline_failed', JSON.stringify([...prevFailed, ...failed]));
      } catch (_) {}
      if (typeof window.showToast === 'function') {
        window.showToast(`${failed.length} venta(s) offline con error fueron aisladas para revisión.`, 'error');
      }
    }
    if (synced > 0) {
      if (typeof window.showToast === 'function') {
        window.showToast(`Sincronizadas ${synced} venta(s) pendiente(s).`, 'ok');
      }
      loadVentasDiaView(updateKPIs);
      loadComandasAbiertas(() => { loadVentasDiaView(updateKPIs); updateKPIs(); });
      refreshTurnoCaja();
      updateKPIs();
    }
  } finally {
    isFlushingOffline = false;
  }
}

window.addEventListener('online', flushOfflineQueue);

function startHeaderClock() {
  const el = document.getElementById('headerClock');
  if (!el) return;
  const update = () => {
    const now = new Date();
    el.textContent = now.toLocaleTimeString('es-MX', { hour12: false });
  };
  update();
  setInterval(update, 1000);
}

startHeaderClock();
initSession();
