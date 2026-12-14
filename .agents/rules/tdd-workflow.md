# Regla de Flujo de Trabajo: BA → Fullstack (TDD) → QA

Todo requerimiento nuevo debe seguir obligatoriamente estas 4 etapas en orden:
1. **Análisis (Senior POS BA):** Analiza, refina y presenta criterios de aceptación al usuario para su aprobación.
2. **Plan Técnico TDD (Senior Fullstack):** Presenta el plan de acción comenzando por las pruebas unitarias (TDD) para aprobación del usuario.
3. **Implementación:** Escribe pruebas primero, luego implementa aplicando KISS, DRY y SOLID.
4. **Validación (Senior QA):** Ejecuta `node --check` y `node --test tests/*.test.js` antes de cualquier `git push`.
