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
    const cleanup = (val) => {
      modal.close();
      resolve(val);
    };
    cancelBtn.onclick = () => cleanup(null);
    confirmBtn.onclick = () => cleanup({ email: emailInp.value.trim(), pin: pinInp.value.trim() });
  });
}

export async function requireAdminPin(currentRole) {
  if (currentRole === 'administrador') return true;
  const creds = await promptAdminCredentials();
  if (!creds || !creds.email || !/^\d{6}$/.test(creds.pin)) {
    window.alert('Correo o PIN inválido. El PIN debe ser de 6 dígitos.');
    return false;
  }
  if (!sb) return false;
  const { data: rpcOk, error: rpcErr } = await sb.rpc('verify_admin_pin', {
    p_email: creds.email,
    p_pin: creds.pin,
  });
  if (!rpcErr) {
    if (!rpcOk) {
      window.alert('Correo o PIN incorrecto. Operación cancelada.');
      return false;
    }
    return true;
  }
  const { data, error } = await sb
    .from('perfiles_usuarios')
    .select('id')
    .eq('rol', 'administrador')
    .ilike('email', creds.email)
    .eq('pin_admin', creds.pin)
    .limit(1);
  if (error || !data || data.length === 0) {
    window.alert('Correo o PIN incorrecto. Operación cancelada.');
    return false;
  }
  return true;
}
