---
name: pos-restaurant-ux
description: Audita y rediseña interfaces PWA para puntos de venta (POS) de restaurantes, optimizando ergonomía táctil, velocidad de comanda, legibilidad y flujo de cobro.
---

# Reglas de Diseño UX/UI para POS de Restaurante (PWA)

Al analizar y rediseñar las vistas de esta aplicación, aplica estrictamente los siguientes criterios operativos:

## 1. Ergonomía Táctil y Velocidad (Ley de Fitts)
- **Áreas de toque:** Todos los botones interactivos (productos, modificadores, cantidades, cobrar) deben tener un tamaño mínimo de `48x48px` (ideal `56px` de alto) con una separación mínima de `8px` entre ellos para evitar toques accidentales.
- **Zona del pulgar:** Ubica las acciones críticas (Enviar comanda, Cobrar, Cancelar, Agregar producto) en la mitad inferior o lateral derecho de la pantalla en tabletas/móviles.
- **Cero scroll innecesario:** Las categorías principales y el resumen de la cuenta activa deben permanecer fijos (`sticky`) y visibles en todo momento.

## 2. Jerarquía Visual y Lectura Rápida
- **Enfoque en datos clave:** Destaca visualmente el **Total a pagar**, el **Número de mesa/orden**, la **Cantidad de piezas** y el **Estado de la comanda** (pendiente, en cocina, lista) usando alto contraste y tipografía tabular (`font-variant-numeric: tabular-nums`) para alinear precios y montos.
- **Prevención de saltos de línea:** Aplica `white-space: nowrap` en precios, códigos de orden, horas y etiquetas de estado para evitar que rompan la estructura de tarjetas o tablas de cuenta.
- **Código de color semántico:** Usa colores consistentes y de alto contraste (ej. Verde para cobrar/libre, Ámbar para en preparación/ocupada, Rojo para urgente/cancelar) evitando saturar toda la pantalla.

## 3. Optimización Específica para PWA
- **Ajuste de viewport:** Usa `100dvh` (dynamic viewport height) en lugar de `100vh` para evitar que la barra de navegación del navegador oculte los botones inferiores de cobro.
- **Estados táctiles claros:** Incluye retroalimentación visual inmediata (`:active`, transiciones rápidas de `<100ms`) ya que en pantallas táctiles no existe el `:hover`.
- **Modo alto contraste / Iluminación variable:** Asegura un ratio de contraste mínimo WCAG AA (4.5:1) pensando tanto en cocinas muy iluminadas como en salones con luz tenue.

## Stack Tecnológico del Frontend (Birriería El Muñeco)
- **Core:** HTML5 semántico, CSS3 (Variables CSS + Grid/Flexbox, Material Design 3) y JavaScript Vanilla con **ES Modules nativos** (`js/main.js`, `js/supabase.js`, `js/kpis.js`, `js/ventas.js`, `js/comandas.js`, `js/crud.js`, `js/ticket.js`).
- **Backend / BaaS:** Supabase (`@supabase/supabase-js@2` vía CDN) con Postgres 5FN, Auth y RLS.
- **PWA / Offline:** Service Worker (`sw.js`, *Network-First*) + `site.webmanifest` + cola offline en `localStorage`.
- **Impresión:** Tickets térmicos (`58mm`, `80mm`, `Carta`) con SVG lineart y `@media print`.
- **Calidad:** `node --check` y `node --test tests/finanzas.test.js`.

## Mejores Prácticas y Patrones de Mercado (POS Restaurante)
- **Ergonomía táctil:** Botones de acción frecuentes (Venta Rápida, Tabs, Cobrar) con altura mínima de `40px–44px` y separación clara para evitar toques accidentales en hora pico.
- **Flujo de Comanda Abierta:** Agrupar múltiples productos por mesa/para llevar en `comandas` + `comanda_items` hasta el cobro final, consolidando un solo ticket.
- **Resiliencia Offline:** Encolar pedidos localmente si cae la red y sincronizar automáticamente al reconectar (`online`).
- **Jerarquía Numérica:** Usar `font-variant-numeric: tabular-nums` y alineación a la derecha en precios, totales y cortes de caja.

## Anti-Patrones a Evitar
- **Formularios largos en hora pico:** Obligar al operador a llenar 6+ campos por cada taco o refresco en lugar de usar botones de **Venta Rápida (1 toque)**.
- **Tablas con desbordamiento horizontal en página:** Dejar que `<table>` rompa el ancho móvil (`390px`) en vez de envolver en `.table-wrap` con `overflow: auto` y `thead` sticky.
- **Un ticket por cada producto:** Cerrar y cobrar cada línea individualmente en lugar de acumular en cuenta abierta.
- **Hardcodear credenciales o lógica monolítica:** Mezclar todo en un solo `app.js` gigante o guardar contraseñas en texto plano en el frontend.
