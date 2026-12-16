class TicketModal extends HTMLElement {
  connectedCallback() {
    this.innerHTML = `
      <div id="ticketModal" class="ticket-modal" style="display: none;" role="dialog" aria-label="Vista previa de ticket">
        <div class="ticket-dialog">
          <div class="panel-header no-print">
            <h2 class="panel-title">Vista Previa de Ticket</h2>
            <div class="header-controls">
              <select id="ticketSize" class="search-box" style="min-width: 95px;" aria-label="Tamaño de papel">
                <option value="58mm" selected>58 mm</option>
                <option value="80mm">80 mm</option>
                <option value="full">Carta / A4</option>
              </select>
              <select id="ticketProtocol" class="search-box" style="min-width: 145px;" aria-label="Método de impresión">
                <option value="auto" selected>Auto (BT / Sistema)</option>
                <option value="system">Sistema / USB / PDF</option>
                <option value="bluetooth">Bluetooth (ESC/POS)</option>
                <option value="usb">USB Serial (ESC/POS)</option>
              </select>
              <button type="button" id="ticketPrintBtn" class="btn-primary" style="min-width: 100px;">Imprimir</button>
              <button type="button" id="ticketCloseBtn" class="btn-secondary">Cerrar</button>
            </div>
          </div>
          <div class="ticket-stage">
            <div id="ticketPaper" class="ticket-paper">
              <div id="ticketContent"></div>
            </div>
          </div>
        </div>
      </div>
    `;
  }
}

if (!customElements.get('ticket-modal')) {
  customElements.define('ticket-modal', TicketModal);
}
