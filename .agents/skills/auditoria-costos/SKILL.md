---
name: auditoria-costos
description: Audita costos, mermas, precios de venta y punto de equilibrio de productos o turnos del negocio.
---

# Procedimiento de Auditoría de Costos y Rentabilidad

Cuando el usuario pida auditar costos, revisar precios o evaluar un producto nuevo:
1. Lee los archivos disponibles en `datos/` para extraer precios de insumos, rendimientos/mermas, mano de obra, combustible y empaques.
2. Calcula el costo directo por porción o platillo considerando el rendimiento real tras merma.
3. Compara el costo contra el precio de venta actual y muestra el margen bruto unitario.
4. Simula 3 escenarios de mejora (ajuste de precio, optimización de porción/merma o paquetes/combos) usando un script de Python si hay múltiples productos.
5. Guarda un resumen actualizado en `datos/reporte-rentabilidad.md` si el usuario aprueba los cambios.
