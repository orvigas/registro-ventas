-- Reset operativo limpio para Birriería El Muñeco
-- Borra solo registros operativos (ventas, comandas, mermas) y reinicia IDs.
-- Mantiene intactos catálogos, recetas, gastos fijos, insumos, promociones y usuarios.

truncate table
  public.comanda_items,
  public.comandas,
  public.ventas_turno,
  public.mermas
restart identity cascade;
