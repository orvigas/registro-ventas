# Regla de Frontend: Arquitectura Modular (ES Modules)

1. **Separación por responsabilidad:** El código JavaScript debe vivir en módulos ES (`js/*.js`) separados por dominio (`supabase.js`, `kpis.js`, `ventas.js`, `crud.js`, `main.js`).
2. **Carga bajo demanda:** Módulos exclusivos de un rol o vista (como `crud.js` para `administrador`) deben cargarse dinámicamente con `import()`.
3. **Pruebas obligatorias:** Toda función pura compartida (cálculos financieros, parseo CSV) debe exportarse desde `js/supabase.js` y validarse con `node --test tests/finanzas.test.js` después de cada cambio.
