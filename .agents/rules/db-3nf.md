# Regla de Base de Datos: Normalización 3FN e Integridad Referencial

Toda tabla creada o modificada en Supabase/Postgres para **Birriería El Muñeco** debe cumplir obligatoriamente con la **Tercera Forma Normal (3FN)**:

1. **1FN (Atomicidad):** Cada columna contiene un solo valor atómico; sin listas separadas por comas ni grupos repetitivos.
2. **2FN (Dependencia funcional completa):** Toda columna no clave depende de la clave primaria completa (`id`).
3. **3FN (Sin dependencias transitivas):** Ninguna columna no clave depende de otra columna no clave. Los catálogos (`turnos`, `categorias`, `metodos_pago`) viven en sus propias tablas y se asocian mediante llaves foráneas (`*_id REFERENCES tabla(id)`).
4. **Integridad referencial:** Toda relación entre tablas debe declararse explícitamente con `REFERENCES` y `ON UPDATE CASCADE`.
