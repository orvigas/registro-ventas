import { sb } from './supabase.js';

let cachedUsers = [];

export async function loadUsersDropdown() {
  const sel = document.getElementById('userSelect');
  if (!sel || !sb) return;
  const { data } = await sb
    .from('perfiles_usuarios')
    .select('id,nombre,email,rol,pin_admin,activo')
    .neq('activo', false)
    .order('nombre', { ascending: true });

  cachedUsers = data || [];
  sel.innerHTML = '<option value="">+ Crear nuevo usuario</option>';
  cachedUsers.forEach((u) => {
    const opt = document.createElement('option');
    opt.value = u.id;
    opt.textContent = `${u.nombre} (${u.rol})`;
    sel.appendChild(opt);
  });
}

export function initUsersAdmin() {
  const sel = document.getElementById('userSelect');
  const form = document.getElementById('userUnifiedForm');
  const msg = document.getElementById('newUserMsg');
  const delBtn = document.getElementById('userSoftDeleteBtn');
  const subBtn = document.getElementById('userSubmitBtn');
  const passInp = document.getElementById('nuPass');
  const passHint = document.getElementById('nuPassHint');
  const myPassForm = document.getElementById('myPassForm');
  const myPassMsg = document.getElementById('myPassMsg');

  const applySelectedUser = ({ clearMsg = true } = {}) => {
    const u = cachedUsers.find((x) => x.id === sel.value);
    if (!u) {
      form.reset();
      document.getElementById('nuEmail').disabled = false;
      passInp.required = true;
      if (passHint) passHint.textContent = '(mín. 6)';
      if (delBtn) delBtn.style.display = 'none';
      if (subBtn) subBtn.textContent = 'Crear Usuario';
    } else {
      document.getElementById('nuNombre').value = u.nombre || '';
      document.getElementById('nuEmail').value = u.email || '';
      document.getElementById('nuEmail').disabled = true;
      document.getElementById('nuRol').value = u.rol || 'operador';
      document.getElementById('nuPin').value = u.pin_admin || '';
      passInp.value = '';
      passInp.required = false;
      if (passHint) passHint.textContent = '(opcional)';
      if (delBtn) delBtn.style.display = 'inline-block';
      if (subBtn) subBtn.textContent = 'Guardar Cambios';
    }
    if (clearMsg && msg) msg.textContent = '';
  };

  if (sel) {
    sel.onchange = () => applySelectedUser({ clearMsg: true });
  }

  if (delBtn) {
    delBtn.onclick = async () => {
      const uid = sel ? sel.value : '';
      if (!uid || !sb) return;
      const { data: { session } } = await sb.auth.getSession();
      if (session && session.user && session.user.id === uid) {
        msg.textContent = 'No puedes desactivar tu propio usuario activo.';
        msg.className = 'form-msg error';
        return;
      }
      if (!window.confirm('¿Confirmas desactivar este usuario? No podrá iniciar sesión.')) return;
      const { error } = await sb.from('perfiles_usuarios').update({ activo: false }).eq('id', uid);
      if (error) {
        msg.textContent = `Error: ${error.message}`;
        msg.className = 'form-msg error';
        return;
      }
      msg.textContent = 'Usuario desactivado (soft delete).';
      msg.className = 'form-msg ok';
      await loadUsersDropdown();
      sel.value = '';
      applySelectedUser({ clearMsg: false });
    };
  }

  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const uid = sel ? sel.value : '';
      const nombre = document.getElementById('nuNombre').value.trim();
      const email = document.getElementById('nuEmail').value.trim().toLowerCase();
      const password = passInp.value;
      const rol = document.getElementById('nuRol').value;
      const pin_admin = document.getElementById('nuPin').value.trim() || null;

      if (pin_admin && !/^\d{6}$/.test(pin_admin)) {
        msg.textContent = 'El PIN debe ser de 6 dígitos.';
        msg.className = 'form-msg error';
        return;
      }

      if (!uid) {
        const { data, error } = await sb.functions.invoke('admin-users', {
          body: { action: 'create', nombre, email, password, rol, pin_admin },
        });
        if (error || (data && data.error)) {
          msg.textContent = `Error: ${(data && data.error) || error.message}`;
          msg.className = 'form-msg error';
          return;
        }
        msg.textContent = 'Usuario creado correctamente.';
      } else {
        const { error: upErr } = await sb
          .from('perfiles_usuarios')
          .update({ nombre, rol, pin_admin })
          .eq('id', uid);
        if (upErr) {
          msg.textContent = `Error: ${upErr.message}`;
          msg.className = 'form-msg error';
          return;
        }
        if (password) {
          const { data: passData, error: passErr } = await sb.functions.invoke('admin-users', {
            body: { action: 'updatePassword', userId: uid, password },
          });
          if (passErr || (passData && passData.error)) {
            msg.textContent = `Perfil actualizado, pero error al cambiar contraseña: ${(passData && passData.error) || passErr.message}`;
            msg.className = 'form-msg error';
            return;
          }
        }
        msg.textContent = 'Usuario actualizado correctamente.';
      }
      msg.className = 'form-msg ok';
      await loadUsersDropdown();
      sel.value = '';
      applySelectedUser({ clearMsg: false });
    };
  }

  if (myPassForm) {
    myPassForm.onsubmit = async (e) => {
      e.preventDefault();
      const password = document.getElementById('myNewPass').value;
      const { error } = await sb.auth.updateUser({ password });
      if (error) {
        myPassMsg.textContent = `Error: ${error.message}`;
        myPassMsg.className = 'form-msg error';
        return;
      }
      document.getElementById('myNewPass').value = '';
      myPassMsg.textContent = 'Tu contraseña se actualizó correctamente.';
      myPassMsg.className = 'form-msg ok';
    };
  }
}
