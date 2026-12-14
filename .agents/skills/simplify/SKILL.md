---
name: simplify
description: Simplifica, refactoriza y limpia código en nuestro stack (Vanilla ES Modules, Supabase JS v2, PWA Service Worker, CSS M3, node:test y Playwright) sin alterar el comportamiento funcional.
---

# Skill: Simplify — Buenas Prácticas para Vanilla JS + Supabase + PWA

Usa esta guía al auditar o simplificar cualquier módulo del proyecto **Birriería El Muñeco**.

## 1. Principios de Simplificación (KISS, DRY, YAGNI)
- **Funciones pequeñas y de propósito único:** Si una función mezcla consulta a Supabase, transformación de datos y renderizado DOM, divídela en helpers claros.
- **Retornos tempranos (*early returns*):** Evita anidamientos profundos de `if/else`; valida precondiciones (`if (!sb || !el) return;`) al inicio.
- **Cero duplicación:** Si dos bloques renderizan tarjetas, modales o formularios similares, extrae un helper parametrizado.
- **Sin abstracciones prematuras:** No crees clases o wrappers complejos si una función pura y un `Map` resuelven el problema.

## 2. Vanilla ES Modules y DOM
- **Named exports:** Prefiere `export function ...` sobre `export default` para mantener nombres explícitos y refactors seguros.
- **Separar datos de vista:** Mantén las consultas a `sb` separadas de la construcción de HTML; usa `Map` para cruzar catálogos (ej. `prodMap` con `Number(id)`).
- **Seguridad en DOM:** Al interpolar texto de usuario o BD en `innerHTML`, evita inyección XSS y usa `title` + `text-overflow: ellipsis` en textos largos.
- **Delegación de eventos:** En listas dinámicas, asigna listeners limpios después de renderizar sin duplicar handlers.

## 3. Supabase JS v2, PostgREST y RLS
- **Cliente único:** Importa siempre `sb` desde `js/supabase.js`.
- **Columnas específicas:** Evita `select('*')` en producción cuando solo necesites campos puntuales (`select('id,nombre')`), reduciendo payload y memoria.
- **Consultas en paralelo:** Usa `Promise.all([...])` para tablas independientes (ej. `comandas` + `catalogo_productos`).
- **Joins en PostgREST:** Solo usa `tabla(col)` si existe una Foreign Key real en PostgreSQL; de lo contrario, consulta en paralelo y cruza en memoria.
- **Modificadores precisos:** Usa `.single()` o `.maybeSingle()` cuando esperes un único registro.
- **Rendimiento RLS:** En políticas SQL, envuelve `auth.uid()` en `(SELECT auth.uid())`, especifica el rol (`TO authenticated`) e indexa columnas de filtro (`usuario_id`, `turno_caja_id`).
- **RPC para cruces seguros:** Operaciones que cruzan usuarios (como validar PIN de administrador desde sesión de operador) deben ejecutarse vía funciones RPC `SECURITY DEFINER`.
- **Limpieza de Realtime:** Al cerrar sesión o desmontar vistas, limpia canales con `sb.removeChannel(ch)` o `sb.removeAllChannels()` para evitar fugas y listeners duplicados.

## 4. PWA y Service Worker (`sw.js`)
- **Estrategia *network-first*:** Sirve primero desde red y usa caché solo como respaldo offline; nunca cachees peticiones a `supabase.co`.
- **Invalidación de caché:** Al modificar archivos JS/CSS críticos, incrementa `CACHE_NAME` en `sw.js` para forzar la actualización en clientes.

## 5. Testing (`node:test` ESM + Playwright PWA)
- **Unitarias con `node:test`:** Usa inyección de dependencias y mocks nativos (`t.mock.method()`, `t.mock.fn()`) en lugar de librerías externas. Ejecuta cobertura con `node --test --experimental-test-coverage`.
- **E2E con Playwright:** Prefiere locators semánticos (`getByRole`, `getByLabel`) y aserciones *web-first* (sin `waitForTimeout`). Verifica estado offline/online (`context.setOffline`) y validez del manifiesto PWA.

## 6. Verificación Obligatoria
Después de cualquier simplificación:
1. Ejecuta `npm test` (`node --test tests/*.test.js`).
2. Ejecuta `npm run test:e2e` (`playwright test`).
3. Confirma que no haya errores en consola ni regresiones visuales.
