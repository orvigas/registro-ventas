# Scripts SQL de Configuración — Supabase (Birriería El Muñeco)

Guía de referencia con los scripts SQL para ejecutar en el **SQL Editor** de Supabase.

## 1. Habilitar Realtime en `turnos_caja` (bloqueo automático en vivo)
Permite que el navegador del operador reciba al instante el bloqueo/desbloqueo cuando un administrador toma o suelta su caja:

```sql
ALTER PUBLICATION supabase_realtime ADD TABLE turnos_caja;
ALTER TABLE turnos_caja REPLICA IDENTITY FULL;
```

## 2. Columnas requeridas en `turnos_caja`
Si la tabla `turnos_caja` aún no cuenta con control de bloqueo por administrador o cierre:

```sql
ALTER TABLE turnos_caja
  ADD COLUMN IF NOT EXISTS bloqueado_por_admin BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS efectivo_cierre_mxn NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS cerrado_en TIMESTAMPTZ;
```

## 3. Validar PIN de Administrador desde sesión de Operador (`verify_admin_pin`)
Permite que un operador valide el PIN de 6 dígitos de un administrador sin exponer la tabla `perfiles_usuarios` por RLS:

```sql
CREATE OR REPLACE FUNCTION verify_admin_pin(p_email TEXT, p_pin TEXT)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1 FROM perfiles_usuarios
    WHERE rol = 'administrador'
      AND LOWER(email) = LOWER(p_email)
      AND pin_admin = p_pin
      AND activo = true
  );
$$;
```
