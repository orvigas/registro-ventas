import { sb, escapeHTML } from './supabase.js';

export async function loadAuditLogs() {
  const tbody = document.getElementById('logsTableBody');
  const countEl = document.getElementById('logsCount');
  if (!tbody || !sb) return;

  const fromEl = document.getElementById('logsFrom');
  if (fromEl && !fromEl.value) {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    fromEl.value = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T00:00`;
  }

  const fromVal = fromEl?.value || '';
  const toVal = document.getElementById('logsTo')?.value || '';
  const userVal = (document.getElementById('logsUser')?.value || '').trim();
  const statusVal = document.getElementById('logsStatus')?.value || '';
  const corrVal = (document.getElementById('logsCorr')?.value || '').trim();

  let query = sb
    .from('audit_logs')
    .select('id,created_at,usuario_email,rol,modulo,accion,paso,estado,detalle,correlation_id')
    .order('created_at', { ascending: false })
    .limit(150);

  if (fromVal) query = query.gte('created_at', new Date(fromVal).toISOString());
  if (toVal) query = query.lte('created_at', new Date(toVal).toISOString());
  if (userVal) query = query.ilike('usuario_email', `%${userVal}%`);
  if (statusVal) query = query.eq('estado', statusVal);
  if (corrVal) query = query.ilike('correlation_id', `%${corrVal}%`);

  const { data, error } = await query;
  if (error) {
    tbody.innerHTML = `<tr><td colspan="7" style="color:var(--md-sys-color-error,#ba1a1a);">Error al cargar logs: ${escapeHTML(error.message)}</td></tr>`;
    return;
  }

  const rows = data || [];
  if (countEl) countEl.textContent = `${rows.length} registro(s)`;
  if (rows.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" style="color:var(--muted);">Sin registros para los filtros seleccionados.</td></tr>';
    return;
  }

  tbody.innerHTML = rows.map((r) => {
    const dt = escapeHTML(new Date(r.created_at).toLocaleString('es-MX'));
    const badgeColor = r.estado === 'error' ? '#ba1a1a' : (r.estado === 'ok' ? '#146c2e' : '#525754');
    const corr = String(r.correlation_id || '');
    const detalleEsc = escapeHTML(r.detalle || '');
    return `
      <tr>
        <td style="white-space:nowrap;">${dt}</td>
        <td>${escapeHTML(r.usuario_email || '—')}</td>
        <td><strong>${escapeHTML(r.modulo)}</strong> · ${escapeHTML(r.accion)}</td>
        <td>${escapeHTML(r.paso)}</td>
        <td><span style="color:${badgeColor};font-weight:600;">${escapeHTML(String(r.estado || '').toUpperCase())}</span></td>
        <td style="max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${detalleEsc}">${detalleEsc || '—'}</td>
        <td><button type="button" class="btn-row logs-corr-btn" data-corr="${escapeHTML(corr)}" title="Filtrar por este correlation_id" style="font-family:monospace;font-size:0.75rem;">${escapeHTML(corr.slice(0, 8))}…</button></td>
      </tr>
    `;
  }).join('');

  tbody.querySelectorAll('.logs-corr-btn').forEach((btn) => {
    btn.onclick = () => {
      const inp = document.getElementById('logsCorr');
      if (inp) inp.value = btn.dataset.corr;
      loadAuditLogs();
    };
  });
}

export function initLogsHandlers() {
  const btnSearch = document.getElementById('btnLogsSearch');
  const btnClear = document.getElementById('btnLogsClear');
  if (btnSearch) btnSearch.onclick = () => loadAuditLogs();
  if (btnClear) {
    btnClear.onclick = () => {
      ['logsFrom', 'logsTo', 'logsUser', 'logsStatus', 'logsCorr'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.value = '';
      });
      loadAuditLogs();
    };
  }
}
