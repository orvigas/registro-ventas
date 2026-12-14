import { sb } from './supabase.js';

export async function requireAdminPin(currentRole) {
  if (currentRole === 'administrador') return true;
  const pin = window.prompt('Autorización requerida: Ingresa el PIN de 6 dígitos del Administrador:');
  if (!pin || !/^\d{6}$/.test(pin.trim())) {
    window.alert('PIN inválido. Debe ser de 6 dígitos.');
    return false;
  }
  if (!sb) return false;
  const { data: rpcOk, error: rpcErr } = await sb.rpc('verify_admin_pin', { p_pin: pin.trim() });
  if (!rpcErr) {
    if (!rpcOk) {
      window.alert('PIN incorrecto. Operación cancelada.');
      return false;
    }
    return true;
  }
  const { data, error } = await sb
    .from('perfiles_usuarios')
    .select('id')
    .eq('rol', 'administrador')
    .eq('pin_admin', pin.trim())
    .limit(1);
  if (error || !data || data.length === 0) {
    window.alert('PIN incorrecto. Operación cancelada.');
    return false;
  }
  return true;
}
