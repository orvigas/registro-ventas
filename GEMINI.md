# Birriería El Muñeco — Control Financiero y Costeo

Proyecto de seguimiento financiero, control de costos, mermas y rentabilidad para **Birriería El Muñeco** (estilo Los Altos de Jalisco).

## 1. Operación y Menú
- **Birria (Sábados y Domingos, 8:00–15:00 hrs):**
  - Orden de Quesabirrias (2 pzas + consomé pequeño): **\$90.00 MXN**
  - Quesabirria (pieza): **\$45.00 MXN**
  - Taco de birria (pieza): **\$30.00 MXN**
- **Molotes (Martes a Viernes):**
  - Precio actual: **\$25.00 MXN** (Recomendación CFO: subir tinga a **\$30.00–\$32.00 MXN**).

## 2. Estructura de Gastos
- **Gastos Fijos (\$4,742.31 MXN/semana):**
  - Renta del local: \$1,950.00/mes (~\$450.00/sem)
  - Luz eléctrica: \$800.00/bimestre (~\$92.31/sem)
  - Sueldo cocinera: \$1,800.00/semana
  - Sueldo administrador: \$1,800.00/semana
  - Asistente fines de semana: \$600.00/semana (\$300/día sáb y dom)
  - Sueldo fijo del dueño: **\$0.00 actual** (Meta recomendada: **\$1,500.00/semana** / \$6,500.00/mes)
- **Gastos Variables Operativos (\$500.00 MXN/semana):**
  - Gas LP: \$200.00/semana
  - Agua: \$200.00/semana
  - Artículos de limpieza: \$200.00/quincena (\$100.00/sem)
  - Empaque/embalaje: \$3.00–\$5.00 MXN por orden para llevar (promedio \$4.00)

## 3. Costeo Unitario Real (con Merma)
- **Carne de res (birria):** Compra \$169.00/kg crudo (13–15 kg/sem). Con **42.5% de merma** por cocción, el costo real es **\$293.91 MXN/kg cocido**.
  - **Taco de birria (\$30):** 40 g carne (\$11.76) + 40 g masa (\$0.60) = **\$12.36** | Margen: **\$17.64 (58.8%)**
  - **Quesabirria (\$45):** 40 g carne (\$11.76) + 40 g queso (\$6.80) + 40 g masa (\$0.60) = **\$19.16** | Margen: **\$25.84 (57.4%)**
  - **Orden Quesabirrias (\$90, c/empaque \$4):** **\$42.31** | Margen: **\$47.69 (53.0%)**
- **Molote de Tinga (\$25 actual):** 60 g masa (\$0.90) + 57.5 g tinga a \$200/kg (\$11.50) + acompañamientos (\$5.00) + aceite (\$200/sem).
  - Costo promedio sin empaque: **\$19.40** (Margen: **\$5.60 / 22.4%**)
  - Costo promedio con empaque (\$4): **\$23.40** (Margen: **\$1.60 / 6.4%**)

## 4. Escenarios Semanales y Punto de Equilibrio
- **Semana Buena** (\$10,000 birria + \$3,500 molotes = \$13,500): Flujo neto **+\$3,507.69** (sin sueldo dueño).
- **Semana Promedio** (\$9,000 total): Flujo neto **-\$992.31**. Punto de equilibrio actual: **\$11,381.55/semana**.
- **Semana Mala** (\$3,000 birria + \$1,500 molotes = \$4,500): Pérdida de **-\$5,492.31** si se compran los mismos 14 kg de carne.

## 5. Archivos de Datos (`datos/`)
- [insumos.csv](datos/insumos.csv): Precios de compra, mermas y costos reales.
- [mermas.csv](datos/mermas.csv): Registro de pérdidas por cocción o sobrantes.
- [gastos_operativos.csv](datos/gastos_operativos.csv): Gastos fijos, variables y sueldo del dueño.
- [ventas_turno.csv](datos/ventas_turno.csv): Registro de ventas por turno y producto.

## 6. Reglas de Seguimiento
1. Registrar ventas reales al cierre de cada día en `datos/ventas_turno.csv`.
2. En semanas no quincenales, ajustar compra de carne a **8 kg** en lugar de 14 kg.
3. Monitorear el volumen de molotes al subir el precio a **\$30.00 MXN** para calcular la elasticidad real.
4. Consultar con un contador el régimen fiscal adecuado (ej. RESICO).
