import { fmtMXN } from './supabase.js';

let lastTicketData = null;
let btCharacteristic = null;

function buildEscPosTicket(data) {
  const esc = (arr) => String.fromCharCode(...arr);
  const lines = [
    esc([0x1b, 0x40]), // Initialize
    esc([0x1b, 0x61, 0x01]), // Center
    'BIRRIERIA EL MUNECO\n',
    'Autentica Birria de Res\n',
    '--------------------------------\n',
    esc([0x1b, 0x61, 0x00]), // Left
    `Fecha: ${data.fecha}\n`,
    `Turno: ${data.turno}\n`,
    `Mesa: ${data.mesa || 'Para llevar'}\n`,
    `Pago: ${data.metodo}\n`,
    '--------------------------------\n',
    ...data.lista.map((i) => `${i.unidades}x ${i.producto}\n  ${fmtMXN(i.precio)} c/u  ${fmtMXN(i.total)}\n`),
    '--------------------------------\n',
    esc([0x1b, 0x45, 0x01]), // Bold on
    `TOTAL: ${fmtMXN(data.total)}\n`,
    esc([0x1b, 0x45, 0x00]), // Bold off
    esc([0x1b, 0x61, 0x01]),
    '\nGracias por su preferencia!\n\n\n\n',
    esc([0x1d, 0x56, 0x00]), // Cut
  ];
  return new TextEncoder().encode(lines.join(''));
}

async function printViaBluetooth(data) {
  if (!navigator.bluetooth) {
    return window.alert('Web Bluetooth no está disponible en este navegador. Usa Chrome en Android o el botón Imprimir.');
  }
  try {
    if (!btCharacteristic || !btCharacteristic.service.device.gatt.connected) {
      const device = await navigator.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: ['000018f0-0000-1000-8000-00805f9b34fb', 'e7810a71-73ae-499d-8c15-faa9aef0c3f2'],
      });
      const server = await device.gatt.connect();
      const services = await server.getPrimaryServices();
      for (const svc of services) {
        const chars = await svc.getCharacteristics();
        const writable = chars.find((c) => c.properties.write || c.properties.writeWithoutResponse);
        if (writable) { btCharacteristic = writable; break; }
      }
      if (!btCharacteristic) throw new Error('No se encontró característica de escritura ESC/POS.');
    }
    const bytes = buildEscPosTicket(data);
    for (let i = 0; i < bytes.length; i += 20) {
      await btCharacteristic.writeValue(bytes.slice(i, i + 20));
    }
  } catch (err) {
    btCharacteristic = null;
    window.alert(`Error Bluetooth: ${err.message}`);
  }
}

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
  lastTicketData = { fecha, turno, mesa, total, metodo, lista };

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
  const btBtn = document.getElementById('ticketBtBtn');
  if (closeBtn && modal) closeBtn.onclick = () => { modal.style.display = 'none'; };
  if (printBtn) printBtn.onclick = () => window.print();
  if (btBtn) btBtn.onclick = () => { if (lastTicketData) printViaBluetooth(lastTicketData); };
}
