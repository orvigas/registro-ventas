# Manual de Usuario para Operadores (Caja y POS) — Birriería El Muñeco

> **Versión:** 1.0  
> **Dirigido a:** Operadores / Cajeros  
> **Módulo:** Pedidos y Caja (PWA Punto de Venta)

---

## Índice

1. [Bienvenida y Alcance del Rol Operador](#1-bienvenida-y-alcance-del-rol-operador)
2. [Inicio de Sesión](#2-inicio-de-sesión)
3. [Estructura de la Pantalla (Acordeón Exclusivo)](#3-estructura-de-la-pantalla-acordeón-exclusivo)
4. [Control de Turno y Caja (Apertura, Gastos, Arqueo y Cierre)](#4-control-de-turno-y-caja-apertura-gastos-arqueo-y-cierre)
5. [Punto de Venta (POS)](#5-punto-de-venta-pos)
6. [Cobro Rápido y Cambio](#6-cobro-rápido-y-cambio)
7. [Cuentas Abiertas (Mesas y Para Llevar)](#7-cuentas-abiertas-mesas-y-para-llevar)
8. [Impresión de Tickets (58 mm / 80 mm / Sistema)](#8-impresión-de-tickets-58-mm--80-mm--sistema)
9. [Historial y Registros](#9-historial-y-registros)
10. [Modo Sin Conexión (Cola Offline)](#10-modo-sin-conexión-cola-offline)
11. [Acciones que Requieren PIN de Administrador](#11-acciones-que-requieren-pin-de-administrador)
12. [Checklist Rápido del Turno y Solución de Problemas](#12-checklist-rápido-del-turno-y-solución-de-problemas)

---

## 1. Bienvenida y Alcance del Rol Operador

La aplicación de **Birriería El Muñeco** te permite abrir tu turno de caja, tomar pedidos para **Comer Aquí** o **Para Llevar**, administrar cuentas abiertas, cobrar en **Efectivo**, **Tarjeta** o **Transferencia**, imprimir tickets térmicos y cuadrar tu efectivo al final del día.

Por seguridad y orden operativo, el rol **Operador** únicamente tiene acceso a la pestaña **Pedidos y Caja**. Todas las demás pestañas administrativas (*Catálogo, Inventario, Mermas, Gastos, Reportes, Configuración, Usuarios y Logs*) permanecen ocultas.

![Ciclo completo del turno del operador](img/flujo-turno.svg)

---

## 2. Inicio de Sesión

1. Abre la aplicación en tu navegador (celular, tablet o computadora).
2. Ingresa tu **Correo electrónico** y tu **Contraseña** asignados.
3. Toca el botón **Entrar**.

![Pantalla de inicio de sesión](img/01-login.png)

> **Consejo:** En la esquina superior derecha verás tu nombre con el rol `(operador)`, el reloj en vivo y el botón **Cerrar sesión** para cuando termines tu jornada.

---

## 3. Estructura de la Pantalla (Acordeón Exclusivo)

Dentro de **Pedidos y Caja**, la pantalla se organiza en **4 secciones** con formato de acordeón exclusivo (al abrir una sección, las otras tres se pliegan automáticamente para mantener la pantalla limpia):

1. **Control de Turno y Caja** — Apertura de turno, arqueo en vivo, gastos del turno y cierre.
2. **Punto de Venta (POS)** — Catálogo de productos, notas, mesas y cobro directo.
3. **Cuentas Abiertas (Mesas y Para Llevar)** — Comandas activas pendientes de cobro.
4. **Historial y Registros** — Consulta de ventas del día y reimpresión de tickets.

> **Importante:** Si aún **no has abierto un turno**, las secciones **Punto de Venta (POS)** y **Cuentas Abiertas** permanecerán bloqueadas. Primero abre tu turno en **Control de Turno y Caja**.

---

## 4. Control de Turno y Caja (Apertura, Gastos, Arqueo y Cierre)

### 4.1 Abrir Turno / Caja

1. En **Control de Turno y Caja**, selecciona el **Turno** correspondiente:
   - **Fin de semana (8:00-15:00)** (Sábados y Domingos)
   - **Martes a Viernes**
2. Ingresa el **Fondo inicial ($)** con el que inicias la caja (por ejemplo, `500` para $500.00).
3. Presiona **Abrir Turno / Caja**.

![Apertura de turno y caja](img/02-turno-apertura.png)

Al abrir el turno, el sistema desbloquea automáticamente el **Punto de Venta (POS)** y **Cuentas Abiertas**, y cambia al POS para que comiences a cobrar.

### 4.2 Arqueo en Vivo y Gastos del Turno

En cualquier momento puedes abrir **Control de Turno y Caja** para consultar tu **Arqueo de caja en vivo**:

| Indicador | Qué muestra |
| :--- | :--- |
| **Fondo inicial** | Efectivo con el que abriste el turno. |
| **Ventas Efectivo** | Total cobrado en efectivo durante el turno. |
| **Ventas Tarjeta** | Total cobrado con terminal bancaria (no suma al efectivo en caja). |
| **Transferencias** | Total cobrado por transferencia (no suma al efectivo en caja). |
| **Gastos Turno** | Salidas de efectivo registradas durante el turno. |
| **Efectivo Esperado** | Cálculo automático: `Fondo inicial + Ventas Efectivo − Gastos Turno`. |
| **Diferencia cierre** | Al escribir tu efectivo contado, muestra en vivo si la caja está **Cuadrada ($0.00)**, si **Sobra** o si **Falta**. |

#### Registrar un gasto del turno
Si necesitas sacar dinero de la caja para insumos de emergencia (ej. hielo, limones, agua):
1. Escribe el **Concepto del gasto** (ej. `Hielo y limones`).
2. Escribe el **Monto ($)** (ej. `85.00`).
3. Presiona **Registrar**. El gasto se descontará automáticamente del **Efectivo Esperado**.

![Arqueo de caja en vivo y gastos del turno](img/03-arqueo-caja.png)

> **Nota:** Si te equivocaste al capturar un gasto, puedes eliminarlo con el ícono de basura; esta acción requiere **PIN de Administrador**.

### 4.3 Cierre de Caja

1. Asegúrate de **no tener cuentas abiertas** en *Cuentas Abiertas (Mesas y Para Llevar)*. Si queda alguna pendiente, el sistema te mostrará un aviso y no te dejará cerrar hasta cobrarla o cancelarla.
2. Cuenta físicamente el efectivo de tu gaveta.
3. Escribe la cantidad exacta en **Efectivo al cierre ($)** (no puede quedar vacío ni ser negativo; si es cero, escribe `0`).
4. Verifica el indicador **Diferencia cierre** y presiona **Cerrar Turno**.
5. Confirma el resumen final en la ventana emergente.

> **Revisión por Administrador:** Si un administrador toma tu caja para revisarla, verás el mensaje *"Caja en revisión por Administrador — espera un momento."* y los controles quedarán bloqueados hasta que el administrador la libere.

---

## 5. Punto de Venta (POS)

El **Punto de Venta (POS)** se divide en dos áreas: el **Catálogo** (izquierda en computadora/tablet horizontal, arriba en celular) y el **Ticket / Comanda** (derecha o debajo).

> **En celular o tablet vertical:** Para ver o editar el ticket actual, desliza la pantalla hacia abajo debajo de los productos.

![Punto de Venta con orden y notas](img/04-pos-orden.png)

### Cómo armar una orden paso a paso

1. **Selecciona el tipo de servicio:**
   - **Comer Aquí:** Elige la mesa correspondiente (`Mesa 1`, `Mesa 2`, etc.).
   - **Para Llevar:** Oculta las mesas. El costo de empaque (`$4.00`) es un registro interno de costeo y **NO se suma al total que paga el cliente**.
2. **Busca y agrega productos:**
   - Filtra por categoría: **Alimentos**, **Bebidas** o **Promociones**.
   - Usa el buscador **Buscar producto...** para encontrar cualquier producto sin importar la categoría.
   - Toca la tarjeta del producto o el botón **`+`** para sumar unidades, y **`−`** para restar.
3. **Agrega notas (opcional):**
   - **Nota general de la orden:** Toca **`+ Nota`** (cambiará a **`Nota ✓`** cuando tenga texto).
   - **Nota por producto:** Toca el ícono de lápiz/nota junto al producto en el ticket.
   - Puedes elegir etiquetas rápidas (*Sin cebolla, Con todo, Consomé aparte, Bien dorada*) o escribir texto libre.
4. **Elige qué hacer con la orden:**
   - **GUARDAR EN CUENTA:** Envía el pedido a **Cuentas Abiertas** para cobrarlo después (ideal para mesas o pedidos para llevar que aún se preparan).
   - **COBRAR $XX.XX:** Abre la ventana de cobro inmediato (puedes preseleccionar **Efectivo**, **Tarjeta** o **Transferencia** antes de presionar Cobrar).

---

## 6. Cobro Rápido y Cambio

Al presionar **COBRAR $XX.XX** (o el botón de cobro de una cuenta abierta) se abre el modal **Cobro Rápido**.

![Modal de cobro rápido con teclado numérico](img/05-cobro-modal.png)

### Cómo funciona el teclado y el monto inicial
- Al abrirse, **Monto Recibido ($)** muestra por defecto el **total exacto** de la cuenta.
- **El primer dígito que toques en el teclado numérico reemplaza automáticamente ese total inicial** (no necesitas borrarlo primero). Por ejemplo, si el total es `$180.00` y te pagan con `$200`, solo toca `2`, `0`, `0`.
- También puedes usar los **atajos rápidos** superiores: `Exacto ($...)`, `$200.00`, `$500.00`, `$1,000.00`.
- Si el monto en **Efectivo** es menor al total, el botón **Confirmar Cobro** permanece deshabilitado para evitar errores.
- Si el cliente paga con **Tarjeta** o **Transferencia**, selecciona el método arriba (o cámbialo si abriste desde *Cuentas Abiertas*, ya que ahí inicia en *Efectivo* por defecto) y presiona **Confirmar Cobro**.

Al confirmar, aparecerá una notificación en la parte inferior con el botón **Imprimir Ticket**.

---

## 7. Cuentas Abiertas (Mesas y Para Llevar)

En esta sección ves todas las cuentas activas del turno actual.

- **Mesas (Comer Aquí):** Si guardas otro pedido para la misma mesa (ej. `Mesa 2`), los nuevos productos se **agregan a la cuenta existente** de esa mesa.
- **Para Llevar:** Cada pedido guardado como *Para Llevar* crea una **cuenta independiente** para no mezclar pedidos de distintos clientes.

![Cuentas abiertas en mesas y para llevar](img/06-cuentas-abiertas.png)

### Botones de cada tarjeta de cuenta

| Botón | Acción |
| :--- | :--- |
| **Sartén (En cocina)** | Cambia el estado de la cuenta a `En cocina`. |
| **Ticket (Ver ticket)** | Abre la vista previa del ticket *Por cobrar* para llevarlo a la mesa o verificar la orden. |
| **Billete verde (Cobrar cuenta)** | Abre el modal **Cobro Rápido** (inicia en *Efectivo*, pero puedes cambiar a *Tarjeta* o *Transferencia*). |
| **Tache rojo (Cancelar cuenta)** | Cancela la cuenta completa (**requiere PIN de Administrador**). |
| **Bote de basura (junto a un producto)** | Elimina solo ese producto de la cuenta (**requiere PIN de Administrador**). |

---

## 8. Impresión de Tickets (58 mm / 80 mm / Sistema)

Al presionar **Imprimir Ticket** (después de cobrar) o **Ver ticket** (en una cuenta abierta), se abre la **Vista Previa de Ticket**.

![Vista previa de ticket térmico 58 mm](img/07-ticket-58mm.png)

### Configuración de papel y método de impresión

1. **Tamaño de papel:**
   - **58 mm** (estándar para mini impresora térmica portátil — predeterminado)
   - **80 mm** (impresora térmica de mostrador)
   - **Carta / A4** (hoja completa / PDF)
2. **Método de impresión:**
   - **Auto (BT / Sistema):** En celular/tablet compatible intenta imprimir directo por Bluetooth; si no está disponible, abre el diálogo del sistema.
   - **Bluetooth (ESC/POS):** Envía el ticket directo a la impresora térmica Bluetooth genérica de 58 mm / 80 mm.
   - **USB Serial (ESC/POS):** Envía el ticket por cable USB a la impresora térmica conectada a la computadora.
   - **Sistema / USB / PDF:** Abre el diálogo de impresión del navegador o sistema operativo (ideal para guardar PDF o usar AirPrint).

> **Compatibilidad de navegadores:**
> - **Bluetooth (ESC/POS)** y **USB Serial (ESC/POS)** requieren conexión segura (**HTTPS**) y un navegador basado en **Chromium** (Google Chrome, Microsoft Edge o Brave en Android, Windows, macOS o Linux).
> - En **iPhone y iPad (Safari)** Apple no permite Web Bluetooth ni WebSerial; la aplicación usará automáticamente el **diálogo de impresión del sistema**.

---

## 9. Historial y Registros

En la cuarta sección (**Historial y Registros**) puedes consultar las ventas registradas durante el día.

![Historial y registros del operador](img/08-historial.png)

- **Selector de fecha:** Cambia la fecha para revisar ventas de un día específico.
- **Búsqueda rápida en tabla...:** Escribe un producto, mesa, método de pago o nota para filtrar instantáneamente las filas visibles.
- **Acciones por fila:**
  - **Ticket:** Reimprime el ticket de esa venta.
  - **Eliminar:** Borra la venta cobrada (**requiere PIN de Administrador**).

*(Nota: Los botones de exportación CSV están pensados para respaldos administrativos; para tu consulta diaria usa el selector de fecha y la búsqueda rápida).*

---

## 10. Modo Sin Conexión (Cola Offline)

Si falla el internet durante el turno, el sistema te protege para que no dejes de cobrar, **con reglas importantes**:

![Flujo de cobro y respaldo offline](img/flujo-cobro-offline.svg)

- **Qué SÍ funciona sin internet:** El cobro directo desde el **Punto de Venta (POS)** mediante el botón **COBRAR $XX.XX**. La venta se guarda en la cola local del dispositivo (`birria_offline_queue`) y verás el aviso *"Sin conexión: venta guardada en cola local para sincronizar."*
- **Sincronización automática:** En cuanto regrese la señal de internet (o al recargar la app con conexión), las ventas pendientes se suben solas a Supabase y verás la confirmación *"Sincronizadas X venta(s) pendiente(s)."*
- **Qué SÍ requiere internet:** Abrir o cerrar turno de caja, registrar gastos del turno, guardar en **Cuentas Abiertas** (`GUARDAR EN CUENTA`) y cobrar/cancelar comandas existentes.

---

## 11. Acciones que Requieren PIN de Administrador

Para proteger el efectivo y evitar cancelaciones accidentales, el sistema pedirá el **Correo del Administrador** y su **PIN de 6 dígitos** en exactamente **4 acciones**:

1. **Cancelar una cuenta abierta** en *Cuentas Abiertas*.
2. **Eliminar un producto** de una cuenta abierta.
3. **Eliminar un gasto** registrado en *Control de Turno y Caja*.
4. **Eliminar una venta ya cobrada** en *Historial y Registros*.

---

## 12. Checklist Rápido del Turno y Solución de Problemas

### Checklist diario
- [ ] Iniciar sesión con usuario operador.
- [ ] Abrir turno en **Control de Turno y Caja** con el turno correcto y fondo inicial.
- [ ] Verificar que **Punto de Venta (POS)** y **Cuentas Abiertas** estén desbloqueados.
- [ ] Registrar cualquier salida de efectivo en **Registrar gasto del turno**.
- [ ] Antes de cerrar, cobrar o cancelar todas las **Cuentas Abiertas**.
- [ ] Contar efectivo físico, ingresar **Efectivo al cierre ($)**, revisar diferencia y presionar **Cerrar Turno**.
- [ ] Cerrar sesión si compartes el equipo.

### Solución rápida de problemas
| Situación | Causa probable | Qué hacer |
| :--- | :--- | :--- |
| El POS aparece gris y no deja tocar productos | No hay turno abierto, o un administrador está revisando la caja | Abre un turno en *Control de Turno y Caja* o espera a que el administrador libere la revisión. |
| No me deja cerrar el turno | Hay cuentas abiertas sin cobrar o el campo *Efectivo al cierre* está vacío | Cobra o cancela las cuentas en *Cuentas Abiertas* y escribe el monto contado (o `0`). |
| La impresora Bluetooth no aparece en iPhone/iPad | Safari en iOS no soporta Web Bluetooth | Usa **Sistema / USB / PDF** en el selector de impresión. |
| En Chrome no aparece la impresora Bluetooth o USB | La impresora está apagada, sin vincular o la página no está en HTTPS | Enciende la impresora térmica 58 mm, verifica HTTPS y vuelve a intentar desde Chrome. |
| Salió aviso de "cola local" al cobrar | Se perdió temporalmente el internet | Sigue cobrando directo en el POS; al volver la señal se sincronizará solo. |
