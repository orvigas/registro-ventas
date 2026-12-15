import { fmtMXN } from './supabase.js';

let lastTicketData = null;
let btDevice = null;
let btCharacteristic = null;

async function svgToEscPosRaster(src, size = 160) {
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = src;
    });
    const w = Math.ceil(size / 8) * 8;
    const h = size;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);
    const widthBytes = w / 8;
    const raster = new Uint8Array(8 + widthBytes * h);
    raster.set([0x1d, 0x76, 0x30, 0x00, widthBytes & 0xff, (widthBytes >> 8) & 0xff, h & 0xff, (h >> 8) & 0xff]);
    for (let y = 0; y < h; y++) {
      for (let xByte = 0; xByte < widthBytes; xByte++) {
        let byte = 0;
        for (let bit = 0; bit < 8; bit++) {
          const idx = (y * w + xByte * 8 + bit) * 4;
          const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
          if (lum < 160 && data[idx + 3] > 128) byte |= (0x80 >> bit);
        }
        raster[8 + y * widthBytes + xByte] = byte;
      }
    }
    return raster;
  } catch (_) {
    return new Uint8Array(0);
  }
}

async function buildEscPosTicket(data) {
  const esc = (arr) => String.fromCharCode(...arr);
  const clean = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const logoBytes = await svgToEscPosRaster('assets/icons/logo-lineart.svg', 160);
  const textBytes = new TextEncoder().encode([
    esc([0x1b, 0x40]),
    esc([0x1b, 0x61, 0x01]),
    'BIRRIERIA EL MUNECO\n',
    'Autentica Birria de Res\n',
    '--------------------------------\n',
    esc([0x1b, 0x61, 0x00]),
    `Fecha: ${clean(data.fecha)}\n`,
    `Turno: ${clean(data.turno)}\n`,
    `Mesa: ${clean(data.mesa || 'Para llevar')}\n`,
    `Pago: ${clean(data.metodo)}\n`,
    '--------------------------------\n',
    ...data.lista.map((i) => `${i.unidades}x ${clean(i.producto)}\n  ${fmtMXN(i.precio)} c/u  ${fmtMXN(i.total)}\n`),
    '--------------------------------\n',
    esc([0x1b, 0x45, 0x01]),
    `TOTAL: ${fmtMXN(data.total)}\n`,
    esc([0x1b, 0x45, 0x00]),
    esc([0x1b, 0x61, 0x01]),
    '\nGracias por su preferencia!\n\n\n\n',
    esc([0x1d, 0x56, 0x00]),
  ].join(''));
  if (logoBytes.length === 0) return textBytes;
  const initCenter = new Uint8Array([0x1b, 0x40, 0x1b, 0x61, 0x01]);
  const out = new Uint8Array(initCenter.length + logoBytes.length + 1 + textBytes.length);
  out.set(initCenter, 0);
  out.set(logoBytes, initCenter.length);
  out[initCenter.length + logoBytes.length] = 0x0a;
  out.set(textBytes, initCenter.length + logoBytes.length + 1);
  return out;
}

async function getWritableCharacteristic() {
  if (!btDevice) {
    btDevice = await navigator.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: ['000018f0-0000-1000-8000-00805f9b34fb', 'e7810a71-73ae-499d-8c15-faa9aef0c3f2'],
    });
    btDevice.addEventListener('gattserverdisconnected', () => { btCharacteristic = null; });
  }
  if (!btDevice.gatt.connected) {
    btCharacteristic = null;
    await btDevice.gatt.connect();
  }
  if (btCharacteristic) return btCharacteristic;
  const services = await btDevice.gatt.getPrimaryServices();
  for (const svc of services) {
    const chars = await svc.getCharacteristics();
    const writable = chars.find((c) => c.properties.writeWithoutResponse || c.properties.write);
    if (writable) { btCharacteristic = writable; return writable; }
  }
  throw new Error('No se encontró característica de escritura ESC/POS.');
}

async function printViaBluetooth(data) {
  try {
    const char = await getWritableCharacteristic();
    const bytes = await buildEscPosTicket(data);
    for (let i = 0; i < bytes.length; i += 20) {
      const chunk = bytes.slice(i, i + 20);
      if (char.properties.writeWithoutResponse) await char.writeValueWithoutResponse(chunk);
      else await char.writeValue(chunk);
      await new Promise((r) => setTimeout(r, 15));
    }
  } catch (err) {
    btCharacteristic = null;
    if (btDevice && btDevice.gatt && btDevice.gatt.connected) btDevice.gatt.disconnect();
    if (err && err.name === 'NotFoundError') return window.print();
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
  if (closeBtn && modal) closeBtn.onclick = () => { modal.style.display = 'none'; };
  if (printBtn) {
    printBtn.onclick = () => {
      const isMobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
      if (isMobile && navigator.bluetooth && lastTicketData) return printViaBluetooth(lastTicketData);
      window.print();
    };
  }
}
