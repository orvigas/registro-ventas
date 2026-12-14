import { sb } from './supabase.js';

export const CRUD_SCHEMAS = {
  insumos: [
    { key: 'fecha_actualizacion', label: 'Fecha', type: 'date', required: true },
    { key: 'insumo', label: 'Insumo', type: 'text', required: true },
    { key: 'categoria', label: 'Categoría', type: 'text', required: true },
    { key: 'unidad_compra', label: 'Unidad', type: 'text', required: true },
    { key: 'costo_compra_mxn', label: 'Costo Compra ($)', type: 'number', min: 0.01, step: '0.01', required: true },
    { key: 'cantidad_compra', label: 'Cantidad', type: 'number', min: 0.01, step: '0.01', required: true },
    { key: 'porcentaje_merma', label: '% Merma', type: 'number', min: 0, max: 99, step: '0.1', required: true },
    { key: 'costo_unitario_real_mxn', label: 'Costo Real ($)', type: 'number', min: 0.01, step: '0.01', required: true },
    { key: 'proveedor', label: 'Proveedor', type: 'text', required: false },
    { key: 'notas', label: 'Notas', type: 'text', required: false },
  ],
  gastos_operativos: [
    { key: 'fecha', label: 'Fecha', type: 'date', required: true },
    { key: 'concepto', label: 'Concepto', type: 'text', required: true },
    { key: 'categoria', label: 'Categoría', type: 'text', required: true },
    { key: 'tipo_gasto', label: 'Tipo', type: 'select', options: ['Fijo', 'Variable'], required: true },
    { key: 'monto_mxn', label: 'Monto ($)', type: 'number', min: 0, step: '0.01', required: true },
    { key: 'periodicidad', label: 'Periodicidad', type: 'select', options: ['Semanal', 'Quincenal', 'Mensual', 'Bimestral'], required: true },
    { key: 'notas', label: 'Notas', type: 'text', required: false },
  ],
  mermas: [
    { key: 'fecha', label: 'Fecha', type: 'date', required: true },
    { key: 'cantidad', label: 'Cantidad', type: 'number', min: 0.01, step: '0.01', required: true },
    { key: 'unidad', label: 'Unidad', type: 'text', required: true },
    { key: 'costo_unitario_mxn', label: 'Costo Unit. ($)', type: 'number', min: 0.01, step: '0.01', required: true },
    { key: 'costo_total_merma_mxn', label: 'Costo Total ($)', type: 'number', min: 0.01, step: '0.01', required: true },
    { key: 'motivo', label: 'Motivo', type: 'text', required: true },
    { key: 'notas', label: 'Notas', type: 'text', required: false },
  ],
  promociones: [
    { key: 'nombre_promocion', label: 'Nombre Promoción', type: 'text', required: true },
    { key: 'productos_incluidos', label: 'Productos', type: 'text', required: true },
    { key: 'precio_regular_mxn', label: 'Precio Regular ($)', type: 'number', min: 1, step: '0.01', required: true },
    { key: 'precio_promo_mxn', label: 'Precio Promo ($)', type: 'number', min: 1, step: '0.01', required: true },
    { key: 'costo_real_estimado_mxn', label: 'Costo Real ($)', type: 'number', min: 0, step: '0.01', required: true },
    { key: 'margen_porcentaje', label: 'Margen %', type: 'text', required: true },
    { key: 'objetivo_financiero', label: 'Objetivo', type: 'text', required: false },
    { key: 'notas', label: 'Notas', type: 'text', required: false },
  ],
  mesas: [
    { key: 'nombre', label: 'Nombre de Mesa', type: 'text', required: true },
    { key: 'capacidad', label: 'Capacidad (personas)', type: 'number', min: 0, step: '1', required: true },
  ],
  perfiles_usuarios: [
    { key: 'nombre', label: 'Nombre Completo', type: 'text', required: true },
    { key: 'email', label: 'Correo', type: 'email', required: true },
    { key: 'rol', label: 'Rol', type: 'select', options: ['administrador', 'operador'], required: true },
    { key: 'pin_admin', label: 'PIN Admin (6 dígitos)', type: 'text', required: false },
  ],
};

let currentCrudTable = null;
let editingCrudId = null;

export function getCrudState() {
  return { currentCrudTable };
}

export function setEditingCrudId(id) {
  editingCrudId = id;
}

export function renderCrudForm(tableName, rowData = null) {
  const crudSection = document.getElementById('crudSection');
  const crudTitle = document.getElementById('crudTitle');
  const crudForm = document.getElementById('crudForm');
  const crudCancelBtn = document.getElementById('crudCancelBtn');
  if (!crudSection || !crudForm) return;

  const schema = CRUD_SCHEMAS[tableName];
  if (!schema) {
    crudSection.style.display = 'none';
    currentCrudTable = null;
    return;
  }
  currentCrudTable = tableName;
  crudSection.style.display = 'block';
  crudTitle.textContent = rowData ? `Editar en ${tableName}` : `Agregar en ${tableName}`;
  crudCancelBtn.style.display = rowData ? 'inline-block' : 'none';
  crudForm.innerHTML = '';

  schema.forEach((f) => {
    const lbl = document.createElement('label');
    lbl.textContent = f.label;
    let inp;
    if (f.type === 'select') {
      inp = document.createElement('select');
      f.options.forEach((o) => {
        const opt = document.createElement('option');
        opt.value = o;
        opt.textContent = o;
        inp.appendChild(opt);
      });
    } else {
      inp = document.createElement('input');
      inp.type = f.type;
      if (f.min !== undefined) inp.min = f.min;
      if (f.max !== undefined) inp.max = f.max;
      if (f.step) inp.step = f.step;
    }
    inp.id = `crud_${f.key}`;
    inp.required = f.required;
    if (rowData && rowData[f.key] !== undefined) inp.value = rowData[f.key];
    else if (f.type === 'date') inp.valueAsDate = new Date();
    lbl.appendChild(inp);
    crudForm.appendChild(lbl);
  });

  const act = document.createElement('div');
  act.className = 'form-actions';
  const btn = document.createElement('button');
  btn.type = 'submit';
  btn.className = 'btn-primary';
  btn.textContent = rowData ? 'Actualizar' : 'Guardar';
  act.appendChild(btn);
  crudForm.appendChild(act);
}

export function initCrudHandlers(onSaved) {
  const crudForm = document.getElementById('crudForm');
  const crudMsg = document.getElementById('crudMsg');
  const crudCancelBtn = document.getElementById('crudCancelBtn');

  if (crudCancelBtn) {
    crudCancelBtn.onclick = () => {
      editingCrudId = null;
      renderCrudForm(currentCrudTable);
      if (crudMsg) crudMsg.textContent = '';
    };
  }

  if (crudForm) {
    crudForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!sb || !currentCrudTable) return;
      const schema = CRUD_SCHEMAS[currentCrudTable];
      const payload = {};
      for (const f of schema) {
        const val = document.getElementById(`crud_${f.key}`).value.trim();
        if (f.required && !val) {
          crudMsg.textContent = `El campo ${f.label} es obligatorio.`;
          crudMsg.className = 'form-msg error';
          return;
        }
        if (f.type === 'number') {
          const num = Number(val);
          if (Number.isNaN(num) || (f.min !== undefined && num < f.min)) {
            crudMsg.textContent = `${f.label} debe ser un número válido (>= ${f.min ?? 0}).`;
            crudMsg.className = 'form-msg error';
            return;
          }
          payload[f.key] = num;
        } else {
          payload[f.key] = val.replace(/,/g, ';');
        }
      }

      if (currentCrudTable === 'mermas' || currentCrudTable === 'promociones') payload.turno_id = 1;
      if (currentCrudTable === 'gastos_operativos') payload.metodo_pago_id = 3;

      const { error } = editingCrudId
        ? await sb.from(currentCrudTable).update(payload).eq('id', editingCrudId)
        : await sb.from(currentCrudTable).insert([payload]);

      if (error) {
        crudMsg.textContent = `Error: ${error.message}`;
        crudMsg.className = 'form-msg error';
        return;
      }
      editingCrudId = null;
      crudMsg.textContent = 'Registro guardado en Supabase.';
      crudMsg.className = 'form-msg ok';
      renderCrudForm(currentCrudTable);
      onSaved(currentCrudTable);
    });
  }
}
