# Regla de Calidad: Validación Pre-Commit Obligatoria

Antes de ejecutar cualquier `git commit`:
1. Verifica sintaxis de todos los archivos JS modificados con `node --check js/*.js`.
2. Ejecuta la suite de pruebas unitarias con `node --test tests/finanzas.test.js` y confirma que todas pasen (`0` fallos).
3. Solo haz `git commit` cuando ambas validaciones terminen en código `0`.
