# Birriería El Muñeco — Control Financiero y Registro de Ventas

Aplicación web progresiva (**PWA**) alojada en **GitHub Pages** y conectada a **Supabase** (Postgres 3FN + Auth) para el control de ventas por turno, corte de caja diario, costos con merma, gastos operativos y punto de equilibrio.

## Estructura del Proyecto
- `index.html`: Panel principal, login con Supabase Auth, KPIs, barra de progreso semanal y vistas de tablas/formularios.
- `css/style.css`: Estilos responsivos (Material Design 3, móvil `390px` y escritorio `1440px`).
- `js/app.js`: Lógica de autenticación, catálogo dependiente (`Turno → Categoría → Producto`), CRUD en Supabase, exportación CSV y cola offline.
- `sql/supabase_setup.sql`: Esquema completo normalizado en **3FN** con datos iniciales.
- `datos/`: Archivos CSV de respaldo.
- `assets/icons/`: Favicon set y `site.webmanifest`.
- `sw.js`: Service Worker para soporte offline e instalación como PWA.
- `tests/finanzas.test.js`: Pruebas unitarias (`node --test tests/finanzas.test.js`).

## Configuración de Base de Datos (Supabase)
1. Crea los usuarios en **Authentication → Users** (marcando *Auto Confirm User*).
2. Ejecuta `sql/supabase_setup.sql` en el **SQL Editor** de Supabase (esto crea las tablas 3FN, vincula los usuarios en `perfiles_usuarios` y carga los datos iniciales).
3. Si agregas un usuario nuevo después, vuelve a ejecutar los `INSERT INTO public.perfiles_usuarios` para vincular su `id` y `rol`.

> [!IMPORTANT]
> **Detalle crítico de RLS en Supabase:** Al iniciar sesión con Supabase Auth, el rol del usuario en Postgres cambia de `anon` a `authenticated`. Por ello, todas las políticas RLS deben otorgar permisos `to anon, authenticated` (ya corregido en `sql/supabase_setup.sql`); de lo contrario, Postgres bloqueará cualquier `INSERT`, `UPDATE` o `DELETE` desde los formularios.

## Pruebas Unitarias
```bash
node --test tests/finanzas.test.js
```
