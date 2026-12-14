# Regla de Diseño UI: Formulario CRUD Unificado sin Tablas Innecesarias

Para catálogos y configuraciones compactas (`perfiles_usuarios`, `mesas`, parámetros):

1. **Sin tabla de listado:** No renderizar una tabla HTML debajo del formulario.
2. **Selector superior (Dropdown):** Mostrar un `<select>` con la opción por defecto `+ Crear nuevo...` seguida de los registros existentes.
3. **Formulario único (Crear / Editar):** Si `+ Crear nuevo...` está seleccionado, el formulario inicia vacío en modo creación; si se elige un registro existente, se precarga para edición.
4. **Eliminación contextual:** El botón **Eliminar** (o **Desactivar**) aparece únicamente cuando hay un registro existente seleccionado en el dropdown.
