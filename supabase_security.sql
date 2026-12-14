-- Seguridad OWASP: Perfiles, Roles y RLS estricto para Birriería El Muñeco
-- Ejecuta este script en el SQL Editor de Supabase DESPUÉS de crear los 2 usuarios en Authentication -> Users.

create table if not exists public.perfiles_usuarios (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null,
  email text not null unique,
  rol text not null check (rol in ('administrador', 'operador'))
);

alter table public.perfiles_usuarios enable row level security;

-- Función auxiliar segura para consultar el rol del usuario autenticado
create or replace function public.mi_rol()
returns text
language sql
security definer
stable
as $$
  select rol from public.perfiles_usuarios where id = auth.uid();
$$;

-- Política para perfiles: cada usuario ve su propio perfil; admin ve todos
drop policy if exists "Ver propio perfil" on public.perfiles_usuarios;
create policy "Ver propio perfil" on public.perfiles_usuarios
  for select to authenticated
  using (id = auth.uid() or public.mi_rol() = 'administrador');

-- Eliminar políticas públicas anteriores (anon) en todas las tablas
do $$
declare t text;
begin
  foreach t in array array['turnos','categorias','metodos_pago','catalogo_productos','insumos','mermas','gastos_operativos','ventas_turno','promociones'] loop
    execute format('drop policy if exists "Acceso publico %s" on public.%I;', t, t);
  end loop;
end $$;

-- Catálogos y Promociones: lectura para authenticated; escritura solo administrador
do $$
declare t text;
begin
  foreach t in array array['turnos','categorias','metodos_pago','catalogo_productos','promociones'] loop
    execute format('drop policy if exists "Lectura autenticada %s" on public.%I;', t, t);
    execute format('create policy "Lectura autenticada %s" on public.%I for select to authenticated using (true);', t, t);
    execute format('drop policy if exists "Admin escritura %s" on public.%I;', t, t);
    execute format('create policy "Admin escritura %s" on public.%I for all to authenticated using (public.mi_rol() = ''administrador'') with check (public.mi_rol() = ''administrador'');', t, t);
  end loop;
end $$;

-- Tablas financieras sensibles: solo administrador
do $$
declare t text;
begin
  foreach t in array array['insumos','mermas','gastos_operativos'] loop
    execute format('drop policy if exists "Solo admin %s" on public.%I;', t, t);
    execute format('create policy "Solo admin %s" on public.%I for all to authenticated using (public.mi_rol() = ''administrador'') with check (public.mi_rol() = ''administrador'');', t, t);
  end loop;
end $$;

-- Ventas por turno: administrador todo; operador leer/insertar/editar (no borrar)
drop policy if exists "Ventas lectura" on public.ventas_turno;
create policy "Ventas lectura" on public.ventas_turno
  for select to authenticated using (true);

drop policy if exists "Ventas insertar" on public.ventas_turno;
create policy "Ventas insertar" on public.ventas_turno
  for insert to authenticated with check (public.mi_rol() in ('administrador', 'operador'));

drop policy if exists "Ventas actualizar" on public.ventas_turno;
create policy "Ventas actualizar" on public.ventas_turno
  for update to authenticated using (public.mi_rol() in ('administrador', 'operador'));

drop policy if exists "Ventas borrar admin" on public.ventas_turno;
create policy "Ventas borrar admin" on public.ventas_turno
  for delete to authenticated using (public.mi_rol() = 'administrador');

-- Vincular automáticamente los 2 usuarios creados en auth.users
insert into public.perfiles_usuarios (id, nombre, email, rol)
select id, 'Orlando Villegas', email, 'administrador' from auth.users where email = 'orvigas@gmail.com'
on conflict (email) do update set rol = 'administrador', nombre = 'Orlando Villegas';

insert into public.perfiles_usuarios (id, nombre, email, rol)
select id, 'Samantha Gutierrez', email, 'operador' from auth.users where email = 'dovg.samantha@gmail.com'
on conflict (email) do update set rol = 'operador', nombre = 'Samantha Gutierrez';
