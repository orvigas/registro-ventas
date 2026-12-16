import { sb } from './supabase.js';

function promptAdminCredentials() {
  const modal = document.getElementById('adminPinModal');
  const emailInp = document.getElementById('adminPinEmail');
  const pinInp = document.getElementById('adminPinCode');
  const cancelBtn = document.getElementById('adminPinCancelBtn');
  const confirmBtn = document.getElementById('adminPinConfirmBtn');
  if (!modal || !emailInp || !pinInp || !cancelBtn || !confirmBtn) {
    const email = window.prompt('Autorización requerida: Correo del Administrador:');
    const pin = window.prompt('PIN de 6 dígitos del Administrador:');
    return Promise.resolve(email && pin ? { email: email.trim(), pin: pin.trim() } : null);
  }
  emailInp.value = '';
  pinInp.value = '';
  modal.showModal();
  emailInp.focus();
  return new Promise((resolve) => {
    let settled = false;
    const cleanup = (val) => {
      if (settled) return;
      settled = true;
      cancelBtn.onclick = null;
      confirmBtn.onclick = null;
      modal.oncancel = null;
      if (modal.open) modal.close();
      resolve(val);
    };
    cancelBtn.onclick = () => cleanup(null);
    confirmBtn.onclick = () => cleanup({ email: emailInp.value.trim(), pin: pinInp.value.trim() });
    modal.oncancel = (e) => {
      e.preventDefault();
      cleanup(null);
    };
  });
}

function failPin(msg) {
  window.alert(msg);
  return false;
}

export async function requireAdminPin(currentRole) {
  if (currentRole === 'administrador') return true;
  const creds = await promptAdminCredentials();
  if (!creds || !creds.email || !/^\d{6}$/.test(creds.pin)) {
    return failPin('Correo o PIN inválido. El PIN debe ser de 6 dígitos.');
  }
  if (!sb) return false;
  const { data: rpcOk, error: rpcErr } = await sb.rpc('verify_admin_pin', {
    p_email: creds.email,
    p_pin: creds.pin,
  });
  if (!rpcErr) return rpcOk ? true : failPin('Correo o PIN incorrecto. Operación cancelada.');
  const { data, error } = await sb
    .from('perfiles_usuarios')
    .select('id')
    .eq('rol', 'administrador')
    .ilike('email', creds.email)
    .eq('pin_admin', creds.pin)
    .eq('activo', true)
    .limit(1);
  if (error || !data || data.length === 0) return failPin('Correo o PIN incorrecto. Operación cancelada.');
  return true;
}
