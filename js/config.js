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

  document.getElementById('cfgMerma').value = map.merma_carne_pct ?? '42.5';
  document.getElementById('cfgEmpaque').value = map.costo_empaque_mxn ?? '4.00';
  document.getElementById('cfgFondo').value = map.fondo_caja_inicial_mxn ?? '500.00';
  document.getElementById('cfgSueldo').value = map.meta_sueldo_dueno_sem_mxn ?? '1500.00';

  const cFondo = document.getElementById('cFondo');
  if (cFondo && map.fondo_caja_inicial_mxn) cFondo.value = map.fondo_caja_inicial_mxn;

  form.onsubmit = async (e) => {
    e.preventDefault();
    const merma = Number(document.getElementById('cfgMerma').value);
    const empaque = Number(document.getElementById('cfgEmpaque').value);
    const fondo = Number(document.getElementById('cfgFondo').value);
    const sueldo = Number(document.getElementById('cfgSueldo').value);
    if (
      !Number.isFinite(merma) || merma < 0 || merma >= 100
      || !Number.isFinite(empaque) || empaque < 0
      || !Number.isFinite(fondo) || fondo < 0
      || !Number.isFinite(sueldo) || sueldo < 0
    ) {
      msg.textContent = 'Todos los valores numéricos deben ser válidos y >= 0 (merma < 100%).';
      msg.className = 'form-msg error';
      return;
    }
    const updates = [
      { clave: 'merma_carne_pct', valor: String(merma) },
      { clave: 'costo_empaque_mxn', valor: String(empaque) },
      { clave: 'fondo_caja_inicial_mxn', valor: String(fondo) },
      { clave: 'meta_sueldo_dueno_sem_mxn', valor: String(sueldo) },
    ];
    const { error: upErr } = await sb.from('configuracion').upsert(updates, { onConflict: 'clave' });
    if (upErr) {
      msg.textContent = `Error: ${upErr.message}`;
      msg.className = 'form-msg error';
      return;
    }
    if (cFondo) cFondo.value = String(fondo);
    msg.textContent = 'Configuración guardada en Supabase.';
    msg.className = 'form-msg ok';
  };
}

let cachedMesas = [];

export async function loadMesasDropdown() {
  const sel = document.getElementById('mesaSelect');
  if (!sel || !sb) return;
  const { data } = await sb.from('mesas').select('id,nombre,capacidad').order('id', { ascending: true });
  cachedMesas = data || [];
  sel.innerHTML = '<option value="">+ Crear nueva mesa</option>';
  cachedMesas.forEach((m) => {
    const opt = document.createElement('option');
    opt.value = String(m.id);
    opt.textContent = `${m.nombre} (${m.capacidad} pers.)`;
    sel.appendChild(opt);
  });
}

export function initMesasUnified() {
  const sel = document.getElementById('mesaSelect');
  const form = document.getElementById('mesaUnifiedForm');
  const delBtn = document.getElementById('mesaDeleteBtn');
  const subBtn = document.getElementById('mesaSubmitBtn');
  const msg = document.getElementById('mesaMsg');

  const applySelectedMesa = ({ clearMsg = true } = {}) => {
    const m = cachedMesas.find((x) => String(x.id) === sel.value);
    if (!m) {
      form.reset();
      document.getElementById('muCapacidad').value = '4';
      if (delBtn) delBtn.style.display = 'none';
      if (subBtn) subBtn.textContent = 'Crear Mesa';
    } else {
      document.getElementById('muNombre').value = m.nombre;
      document.getElementById('muCapacidad').value = String(m.capacidad);
      if (delBtn) delBtn.style.display = 'inline-block';
      if (subBtn) subBtn.textContent = 'Guardar Cambios';
    }
    if (clearMsg && msg) msg.textContent = '';
  };

  if (sel) {
    sel.onchange = () => applySelectedMesa({ clearMsg: true });
  }

  if (delBtn) {
    delBtn.onclick = async () => {
      const id = sel ? sel.value : '';
      if (!id || !sb) return;
      const { error } = await sb.from('mesas').delete().eq('id', Number(id));
      if (error) {
        msg.textContent = `Error: ${error.message}`;
        msg.className = 'form-msg error';
        return;
      }
      msg.textContent = 'Mesa eliminada.';
      msg.className = 'form-msg ok';
      await loadMesasDropdown();
      sel.value = '';
      applySelectedMesa({ clearMsg: false });
      renderPosMesas();
      loadMesasSelect();
    };
  }

  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const id = sel ? sel.value : '';
      const nombre = document.getElementById('muNombre').value.trim();
      const capacidad = Number(document.getElementById('muCapacidad').value) || 0;
      const { error } = id
        ? await sb.from('mesas').update({ nombre, capacidad }).eq('id', Number(id))
        : await sb.from('mesas').insert([{ nombre, capacidad }]);
      if (error) {
        msg.textContent = `Error: ${error.message}`;
        msg.className = 'form-msg error';
        return;
      }
      msg.textContent = id ? 'Mesa actualizada.' : 'Mesa creada.';
      msg.className = 'form-msg ok';
      await loadMesasDropdown();
      sel.value = '';
      applySelectedMesa({ clearMsg: false });
      renderPosMesas();
      loadMesasSelect();
    };
  }
}
