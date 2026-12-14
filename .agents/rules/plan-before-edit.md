# Regla Obligatoria: Plan Antes de Modificar

Nunca modifiques archivos ni ejecutes cambios de código sin antes mostrarle al usuario tu plan de acción de forma clara y concisa, para que lo entienda y lo valide explícitamente.

## Flujo Obligatorio
1. **Analizar:** Lee los archivos relevantes y diagnostica el problema o requerimiento.
2. **Presentar el Plan:** Explica brevemente qué archivos se van a tocar, qué cambios se harán y por qué.
3. **Esperar Validación:** No edites ningún archivo hasta recibir la confirmación del usuario (ej. "sí", "adelante", "aprobado").
4. **Ejecutar y Verificar:** Una vez aprobado, aplica los cambios, corre las pruebas (`npm test` y `npm run test:e2e`) y haz commit/push.
