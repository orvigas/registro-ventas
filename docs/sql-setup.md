# Scripts SQL de Configuración — Supabase (Birriería El Muñeco)

Guía de referencia con todos los scripts SQL para ejecutar en el **SQL Editor** de Supabase. Cada bloque incluye su descripción y comentarios explicando qué hace cada instrucción.

---

## 1. Habilitar Realtime en `turnos_caja` (bloqueo automático en vivo)
**Descripción:** Permite que el navegador del operador reciba al instante el bloqueo o desbloqueo cuando un administrador toma o suelta su caja, sin necesidad de recargar la página.

```sql
-- Agrega la tabla turnos_caja a la publicación de Supabase Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE turnos_caja;

-- Garantiza que los eventos UPDATE envíen el registro completo al cliente
ALTER TABLE turnos_caja REPLICA IDENTITY FULL;
```

---

## 2. Columnas de control de turno y cierre en `turnos_caja`
**Descripción:** Agrega las columnas necesarias para registrar el bloqueo por administrador, el efectivo contado al cierre y la fecha/hora de cierre del turno.

```sql
ALTER TABLE turnos_caja
  -- Bandera automática para bloquear la terminal del operador cuando un admin toma su caja
  ADD COLUMN IF NOT EXISTS bloqueado_por_admin BOOLEAN NOT NULL DEFAULT false,
  -- Monto de efectivo contado físicamente al cerrar el turno
  ADD COLUMN IF NOT EXISTS efectivo_cierre_mxn NUMERIC(10, 2),
  -- Marca de tiempo exacta del cierre del turno
  ADD COLUMN IF NOT EXISTS cerrado_en TIMESTAMPTZ;
```

---

## 3. Columna de PIN de Administrador en `perfiles_usuarios`
**Descripción:** Almacena el PIN de 6 dígitos que utiliza el administrador para autorizar cancelaciones o eliminaciones de productos cuando un operador está en caja.

```sql
ALTER TABLE perfiles_usuarios
  -- PIN numérico de 6 dígitos asignado al administrador
  ADD COLUMN IF NOT EXISTS pin_admin VARCHAR(6);
```

---

## 4. Función RPC `verify_admin_pin` (validación segura con RLS activo)
**Descripción:** Permite que un operador valide el correo y PIN de 6 dígitos de un administrador sin exponer la tabla `perfiles_usuarios` a través de políticas RLS.

```sql
-- Elimina la versión anterior de 1 parámetro si existía
DROP FUNCTION IF EXISTS verify_admin_pin(TEXT);

-- Crea la función con SECURITY DEFINER para consultar perfiles_usuarios de forma segura
CREATE OR REPLACE FUNCTION verify_admin_pin(p_email TEXT, p_pin TEXT)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM perfiles_usuarios
    WHERE rol = 'administrador'
      AND LOWER(email) = LOWER(p_email) -- Comparación de correo sin distinguir mayúsculas
      AND pin_admin = p_pin             -- Coincidencia exacta del PIN de 6 dígitos
      AND activo = true                 -- Solo administradores activos
  );
$$;
```
