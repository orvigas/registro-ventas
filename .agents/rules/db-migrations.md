# Regla de Migraciones y Respaldo de Base de Datos

Antes de aplicar **cualquier cambio estructural** en la base de datos de Supabase (`ALTER`, `DROP`, `TRUNCATE` o recreación de tablas):

1. **Respaldo obligatorio previo:** Ejecuta `python3 scripts/backup_supabase.py` para guardar un snapshot JSON de todas las tablas en `backups/<timestamp>/`.
2. **Migración incremental preferida:** Usa `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` siempre que sea posible para no perder datos ni IDs.
3. **Adaptación histórica:** Si una tabla debe recrearse, lee el último respaldo en `backups/`, adapta los datos al nuevo esquema (asignando valores por defecto a columnas nuevas) y reimpórtalos antes de dar por terminada la migración.
