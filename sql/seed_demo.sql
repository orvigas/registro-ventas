-- Seeder de datos operativos de prueba para Birriería El Muñeco
-- Ejecutar en Supabase -> SQL Editor para probar Corte de Caja, Barra PE, Top Productos y Tickets.

insert into public.ventas_turno (fecha, turno_id, producto_id, unidades_vendidas, precio_venta_mxn, costo_empaque_unitario_mxn, metodo_pago_id, notas)
select current_date, t.id, p.id, v.unidades, p.precio_mxn, 4.00, m.id, v.notas
from (values
  ('Fin de semana (8:00-15:00)', 'Orden de Quesabirrias (2 pzas + consome)', 4, 'Efectivo', 'Mesa 1 | Demo'),
  ('Fin de semana (8:00-15:00)', 'Quesabirria (pieza)', 6, 'Transferencia', 'Mesa 2 | Demo'),
  ('Fin de semana (8:00-15:00)', 'Taco de birria (pieza)', 10, 'Efectivo', 'Para llevar | Demo'),
  ('Fin de semana (8:00-15:00)', 'Agua de sabor 1 Litro', 3, 'Efectivo', 'Mesa 1 | Demo'),
  ('Martes a Viernes', 'Molote de Tinga', 12, 'Efectivo', 'Para llevar | Demo'),
  ('Martes a Viernes', 'Promo: Trio de Molotes', 3, 'Transferencia', 'Mesa 3 | Demo')
) as v(turno, prod, unidades, metodo, notas)
join public.turnos t on t.nombre = v.turno
join public.catalogo_productos p on p.nombre = v.prod and p.turno_id = t.id
join public.metodos_pago m on m.nombre = v.metodo;

-- Ventas rápidas de prueba
insert into public.ventas_turno (fecha, turno_id, producto_id, unidades_vendidas, precio_venta_mxn, costo_empaque_unitario_mxn, metodo_pago_id, notas)
select current_date, t.id, p.id, 1, p.precio_mxn, 4.00, m.id, 'Venta rápida'
from (values
  ('Fin de semana (8:00-15:00)', 'Orden de Quesabirrias (2 pzas + consome)'),
  ('Martes a Viernes', 'Molote de Tinga')
) as v(turno, prod)
join public.turnos t on t.nombre = v.turno
join public.catalogo_productos p on p.nombre = v.prod and p.turno_id = t.id
join public.metodos_pago m on m.nombre = 'Efectivo';

-- Comanda de prueba en Mesa 1
with nueva_comanda as (
  insert into public.comandas (fecha, turno_id, mesa_id, estado_id, metodo_pago_id, notas)
  select current_date, t.id, ms.id, e.id, mp.id, 'Comanda demo'
  from public.turnos t, public.mesas ms, public.estados_comanda e, public.metodos_pago mp
  where t.nombre = 'Fin de semana (8:00-15:00)' and ms.nombre = 'Mesa 1' and e.nombre = 'Cobrada' and mp.nombre = 'Efectivo'
  returning id
)
insert into public.comanda_items (comanda_id, producto_id, cantidad, precio_unitario_mxn)
select nc.id, p.id, 2, p.precio_mxn
from nueva_comanda nc, public.catalogo_productos p
where p.nombre = 'Orden de Quesabirrias (2 pzas + consome)' limit 1;

-- Ventas históricas de las últimas 2 semanas (para probar filtros por fecha y reportes)
insert into public.ventas_turno (fecha, turno_id, producto_id, unidades_vendidas, precio_venta_mxn, costo_empaque_unitario_mxn, metodo_pago_id, notas)
select (current_date - offs)::date, t.id, p.id, v.unidades, p.precio_mxn, 4.00, m.id, 'Histórico 2 semanas'
from unnest(array[14, 10, 7, 3, 1]) as offs
cross join (values
  ('Fin de semana (8:00-15:00)', 'Birriamen', 2, 'Efectivo'),
  ('Fin de semana (8:00-15:00)', 'Orden de Quesabirrias (2 pzas + consome)', 3, 'Transferencia'),
  ('Martes a Viernes', 'Molote de Tinga', 8, 'Efectivo')
) as v(turno, prod, unidades, metodo)
join public.turnos t on t.nombre = v.turno
join public.catalogo_productos p on p.nombre = v.prod and p.turno_id = t.id
join public.metodos_pago m on m.nombre = v.metodo;

-- Turno abierto de prueba por operador (para probar toma de caja por admin)
insert into public.turnos_caja (usuario_id, fecha, turno_id, fondo_inicial_mxn, estado, bloqueado_por_admin, notas)
select u.id, current_date, 1, 500.00, 'abierto', false, 'Turno demo operador'
from public.perfiles_usuarios u
where u.rol = 'operador'
limit 1;
