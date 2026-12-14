import { sb } from './supabase.js';
import { renderPosMesas } from './pos.js';
import { loadMesasSelect } from './ventas.js';

export async function loadConfigForm() {
  const sec = document.getElementById('configSection');
  const form = document.getElementById('configForm');
  const msg = document.getElementById('configMsg');
  if (!sec || !form || !sb) return;

  const { data, error } = await sb.from('configuracion').select('clave,valor');
  const map = {};
  if (!error && data) {
    data.forEach((r) => { map[r.clave] = r.valor; });
  }

  document.getElementById('cfgMesas').value = map.numero_mesas ?? '5';
  document.getElementById('cfgMerma').value = map.merma_carne_pct ?? '42.5';
  document.getElementById('cfgEmpaque').value = map.costo_empaque_mxn ?? '4.00';
  document.getElementById('cfgFondo').value = map.fondo_caja_inicial_mxn ?? '500.00';
  document.getElementById('cfgSueldo').value = map.meta_sueldo_dueno_sem_mxn ?? '1500.00';

  const cFondo = document.getElementById('cFondo');
  if (cFondo && map.fondo_caja_inicial_mxn) cFondo.value = map.fondo_caja_inicial_mxn;

  form.onsubmit = async (e) => {
    e.preventDefault();
    const updates = [
      { clave: 'numero_mesas', valor: document.getElementById('cfgMesas').value },
      { clave: 'merma_carne_pct', valor: document.getElementById('cfgMerma').value },
      { clave: 'costo_empaque_mxn', valor: document.getElementById('cfgEmpaque').value },
      { clave: 'fondo_caja_inicial_mxn', valor: document.getElementById('cfgFondo').value },
      { clave: 'meta_sueldo_dueno_sem_mxn', valor: document.getElementById('cfgSueldo').value },
    ];
    const { error: upErr } = await sb.from('configuracion').upsert(updates, { onConflict: 'clave' });
    if (upErr) {
      msg.textContent = `Error: ${upErr.message}`;
      msg.className = 'form-msg error';
      return;
    }
    if (cFondo) cFondo.value = document.getElementById('cfgFondo').value;
    renderPosMesas();
    loadMesasSelect();
    msg.textContent = 'Configuración guardada en Supabase.';
    msg.className = 'form-msg ok';
  };
}
