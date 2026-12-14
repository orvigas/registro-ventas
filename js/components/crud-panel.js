class CrudPanel extends HTMLElement {
  connectedCallback() {
    this.innerHTML = `
      <section class="panel form-panel" id="crudSection" style="display: none;" aria-label="Gestión CRUD">
        <div class="panel-header">
          <h2 class="panel-title" id="crudTitle">Gestionar Registro</h2>
          <button type="button" id="crudCancelBtn" class="btn-secondary" style="display: none;">Cancelar edición</button>
        </div>
        <form id="crudForm" class="venta-form"></form>
        <div id="crudMsg" class="form-msg" role="status" aria-live="polite"></div>
      </section>
    `;
  }
}

if (!customElements.get('crud-panel')) {
  customElements.define('crud-panel', CrudPanel);
}
