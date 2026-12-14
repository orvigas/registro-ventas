import { sb } from './supabase.js';

export function initUsersAdmin(onCreated) {
  const myPassForm = document.getElementById('myPassForm');
  const myPassMsg = document.getElementById('myPassMsg');
  const newUserForm = document.getElementById('newUserForm');
  const newUserMsg = document.getElementById('newUserMsg');

  if (myPassForm) {
    myPassForm.onsubmit = async (e) => {
      e.preventDefault();
      const password = document.getElementById('myNewPass').value;
      if (password.length < 6) {
        myPassMsg.textContent = 'Mínimo 6 caracteres.';
        myPassMsg.className = 'form-msg error';
        return;
      }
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

  if (newUserForm) {
    newUserForm.onsubmit = async (e) => {
      e.preventDefault();
      const nombre = document.getElementById('nuNombre').value.trim();
      const email = document.getElementById('nuEmail').value.trim().toLowerCase();
      const password = document.getElementById('nuPass').value;
      const rol = document.getElementById('nuRol').value;
      const pin_admin = document.getElementById('nuPin').value.trim() || null;

      if (pin_admin && !/^\d{6}$/.test(pin_admin)) {
        newUserMsg.textContent = 'El PIN debe ser de 6 dígitos.';
        newUserMsg.className = 'form-msg error';
        return;
      }

      const { data, error } = await sb.functions.invoke('admin-users', {
        body: { action: 'create', nombre, email, password, rol, pin_admin },
      });

      if (error || (data && data.error)) {
        newUserMsg.textContent = `Error: ${(data && data.error) || error.message}`;
        newUserMsg.className = 'form-msg error';
        return;
      }
      newUserForm.reset();
      newUserMsg.textContent = 'Usuario creado en Supabase.';
      newUserMsg.className = 'form-msg ok';
      if (onCreated) onCreated();
    };
  }
}
