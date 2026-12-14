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

## 3. Supabase JS v2
- **Cliente único:** Importa siempre `sb` desde `js/supabase.js`.
- **Consultas en paralelo:** Usa `Promise.all([...])` cuando necesites varias tablas independientes (ej. `comandas` + `catalogo_productos`).
- **Joins en PostgREST:** Solo usa `tabla(col)` si existe una Foreign Key real en PostgreSQL; de lo contrario, consulta en paralelo y cruza en memoria.
- **RLS y seguridad:** Operaciones que cruzan usuarios (como validar PIN de administrador desde sesión de operador) deben ejecutarse mediante funciones RPC `SECURITY DEFINER`.

## 4. PWA y Service Worker (`sw.js`)
- **Estrategia *network-first*:** Sirve primero desde red y usa caché solo como respaldo offline; nunca cachees peticiones a `supabase.co`.
- **Invalidación de caché:** Al modificar archivos JS/CSS críticos, incrementa `CACHE_NAME` en `sw.js` para forzar la actualización en clientes.

## 5. Verificación Obligatoria
Después de cualquier simplificación:
1. Ejecuta `npm test` (`node --test tests/*.test.js`).
2. Ejecuta `npm run test:e2e` (`playwright test`).
3. Confirma que no haya errores en consola ni regresiones visuales.
