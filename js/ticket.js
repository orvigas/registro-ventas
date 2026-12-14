import { fmtMXN } from './supabase.js';

export function openTicketPreview({ fecha, turno, mesa, producto, unidades, precio, total, metodo, items }) {
  const modal = document.getElementById('ticketModal');
  const body = document.getElementById('ticketContent');
  const sizeSel = document.getElementById('ticketSize');
  const paper = document.getElementById('ticketPaper');
  if (!modal || !body || !paper) return;

  const applySize = () => {
    const sz = sizeSel ? sizeSel.value : '80mm';
    paper.style.width = sz === '58mm' ? '58mm' : sz === '80mm' ? '80mm' : '100%';
  };

  if (sizeSel) sizeSel.onchange = applySize;
  applySize();

  const lista = items && items.length > 0
    ? items
    : [{ producto, unidades, precio, total }];

  body.innerHTML = `
    <div class="t-center">
      <img src="assets/icons/logo-lineart.svg" alt="Logo" class="t-logo">
      <div class="t-title">BIRRIERÍA EL MUÑECO</div>
      <div class="t-sub">Auténtica Birria de Res</div>
      <div class="t-line">--------------------------------</div>
    </div>
    <div class="t-meta">
      <div>Fecha: ${fecha}</div>
      <div>Turno: ${turno}</div>
      <div>Mesa: ${mesa || 'Para llevar'}</div>
      <div>Pago: ${metodo}</div>
    </div>
    <div class="t-line">--------------------------------</div>
    ${lista.map((i) => `
      <div class="t-item">
        <div>${i.unidades}x ${i.producto}</div>
        <div class="t-row"><span>${fmtMXN(i.precio)} c/u</span><strong>${fmtMXN(i.total)}</strong></div>
      </div>
    `).join('')}
    <div class="t-line">--------------------------------</div>
    <div class="t-row t-total"><span>TOTAL</span><strong>${fmtMXN(total)}</strong></div>
    <div class="t-center t-foot">¡Gracias por su preferencia!</div>
  `;

  modal.style.display = 'flex';
}

export function initTicketModal() {
  const modal = document.getElementById('ticketModal');
  const closeBtn = document.getElementById('ticketCloseBtn');
  const printBtn = document.getElementById('ticketPrintBtn');
  if (closeBtn && modal) closeBtn.onclick = () => { modal.style.display = 'none'; };
  if (printBtn) printBtn.onclick = () => window.print();
}
