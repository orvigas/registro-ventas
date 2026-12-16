import { fmtMXN, escapeHTML } from './supabase.js';

let lastTicketData = null;
let btDevice = null;
let btCharacteristic = null;
let usbPort = null;

const CP850_MAP = {
  '\u00a0': 0x20,
  'á': 0xa0, 'é': 0x82, 'í': 0xa1, 'ó': 0xa2, 'ú': 0xa3, 'ü': 0x81, 'ñ': 0xa4,
  'Á': 0xb5, 'É': 0x90, 'Í': 0xd6, 'Ó': 0xe0, 'Ú': 0xe9, 'Ü': 0x9a, 'Ñ': 0xa5,
  '¿': 0xa8, '¡': 0xad, '°': 0xf8,
};

export function encodeEscPosCP850(str) {
  const s = String(str || '');
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const code = ch.charCodeAt(0);
    if (code < 0x80) {
      out[i] = code;
    } else if (CP850_MAP[ch] !== undefined) {
      out[i] = CP850_MAP[ch];
    } else {
      const ascii = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      out[i] = ascii ? ascii.charCodeAt(0) & 0x7f : 0x3f;
    }
  }
  return out;
}

async function svgToEscPosRaster(src, size = 96) {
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

export async function buildEscPosTicket(data, paperSize = '58mm') {
  const esc = (arr) => String.fromCharCode(...arr);
  const lineW = paperSize === '80mm' ? 42 : 32;
  const sep = `${'-'.repeat(lineW)}\n`;
  const logoBytes = await svgToEscPosRaster('assets/icons/logo-lineart.svg', 96);

  const lines = [
    esc([0x1b, 0x40, 0x1b, 0x74, 0x02]), // Init + CP850
    esc([0x1b, 0x61, 0x01]),
    'BIRRIERÍA EL MUÑECO\n',
    'Auténtica Birria de Res\n',
    sep,
    esc([0x1b, 0x61, 0x00]),
  ];
  if (data.folio) lines.push(`Folio: ${data.folio}\n`);
  lines.push(
    `Fecha: ${data.fecha}\n`,
    `Turno: ${data.turno}\n`,
    `Mesa: ${data.mesa || 'Para llevar'}\n`,
    `Pago: ${data.metodo}\n`
  );
  if (data.ordenNotas) lines.push(`Nota: ${data.ordenNotas}\n`);
  lines.push(sep);

  (data.lista || []).forEach((i) => {
    lines.push(`${i.unidades}x ${i.producto}\n`);
    if (i.notas) lines.push(`   (${i.notas})\n`);
    lines.push(`  ${fmtMXN(i.precio)} c/u  ${fmtMXN(i.total)}\n`);
  });

  lines.push(
    sep,
    esc([0x1b, 0x45, 0x01]),
    `TOTAL: ${fmtMXN(data.total)}\n`,
    esc([0x1b, 0x45, 0x00])
  );
  if (data.metodo === 'Efectivo' && Number.isFinite(Number(data.recibido))) {
    lines.push(`Recibido: ${fmtMXN(data.recibido)}\n`);
    lines.push(`Cambio: ${fmtMXN(Math.max(0, Number(data.cambio) || 0))}\n`);
  }
  lines.push(
    esc([0x1b, 0x61, 0x01]),
    '\n¡Gracias por su preferencia!\n\n\n\n',
    esc([0x1d, 0x56, 0x00])
  );

  const textBytes = encodeEscPosCP850(lines.join(''));
  if (logoBytes.length === 0) return textBytes;
  const initCenter = new Uint8Array([0x1b, 0x40, 0x1b, 0x74, 0x02, 0x1b, 0x61, 0x01]);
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

async function printViaBluetooth(data, paperSize = '58mm') {
  try {
    if (!navigator.bluetooth) throw new Error('Web Bluetooth no está disponible en este navegador.');
    const char = await getWritableCharacteristic();
    const bytes = await buildEscPosTicket(data, paperSize);
    const chunkSize = char.properties.write ? 64 : 20;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const chunk = bytes.slice(i, i + chunkSize);
      if (char.properties.write) await char.writeValue(chunk);
      else await char.writeValueWithoutResponse(chunk);
      await new Promise((r) => setTimeout(r, 20));
    }
    if (typeof window.showToast === 'function') window.showToast('Ticket enviado por Bluetooth.', 'ok');
  } catch (err) {
    btCharacteristic = null;
    if (btDevice && btDevice.gatt && btDevice.gatt.connected) btDevice.gatt.disconnect();
    if (err && err.name !== 'NotFoundError' && typeof window.showToast === 'function') {
      window.showToast(`Bluetooth no disponible (${err.message}). Abriendo impresión del sistema...`, 'info');
    }
    window.print();
  }
}

async function printViaUsbSerial(data, paperSize = '58mm') {
  try {
    if (!('serial' in navigator)) throw new Error('WebSerial no está disponible en este navegador.');
    if (!usbPort) {
      usbPort = await navigator.serial.requestPort();
      await usbPort.open({ baudRate: 9600 });
    } else if (!usbPort.writable) {
      await usbPort.open({ baudRate: 9600 });
    }
    const writer = usbPort.writable.getWriter();
    try {
      const bytes = await buildEscPosTicket(data, paperSize);
      await writer.write(bytes);
    } finally {
      writer.releaseLock();
    }
    if (typeof window.showToast === 'function') window.showToast('Ticket enviado por USB Serial.', 'ok');
  } catch (err) {
    usbPort = null;
    if (err && err.name !== 'NotFoundError' && typeof window.showToast === 'function') {
      window.showToast(`USB Serial no disponible (${err.message}). Abriendo impresión del sistema...`, 'info');
    }
    window.print();
  }
}

export function openTicketPreview({
  folio = '',
  fecha,
  turno,
  mesa,
  producto,
  unidades,
  precio,
  total,
  metodo,
  recibido = null,
  cambio = null,
  ordenNotas = '',
  items,
}) {
  const modal = document.getElementById('ticketModal');
  const body = document.getElementById('ticketContent');
  const sizeSel = document.getElementById('ticketSize');
  const paper = document.getElementById('ticketPaper');
  if (!modal || !body || !paper) return;

  const applySize = () => {
    const sz = sizeSel ? sizeSel.value : '58mm';
    paper.style.width = sz === '58mm' ? '58mm' : sz === '80mm' ? '80mm' : '100%';
  };

  if (sizeSel) sizeSel.onchange = applySize;
  applySize();

  const lista = items && items.length > 0
    ? items
    : [{ producto, unidades, precio, total, notas: '' }];
  lastTicketData = { folio, fecha, turno, mesa, total, metodo, recibido, cambio, ordenNotas, lista };

  const pagoExtra = metodo === 'Efectivo' && recibido !== null && Number.isFinite(Number(recibido))
    ? `
      <div class="t-row"><span>Recibido</span><span>${fmtMXN(Number(recibido))}</span></div>
      <div class="t-row"><span>Cambio</span><strong>${fmtMXN(Math.max(0, Number(cambio) || 0))}</strong></div>
    `
    : '';

  body.innerHTML = `
    <div class="t-center">
      <img src="assets/icons/logo-lineart.svg" alt="Logo" class="t-logo">
      <div class="t-title">BIRRIERÍA EL MUÑECO</div>
      <div class="t-sub">Auténtica Birria de Res</div>
      <div class="t-line">--------------------------------</div>
    </div>
    <div class="t-meta">
      ${folio ? `<div>Folio: <strong>${escapeHTML(folio)}</strong></div>` : ''}
      <div>Fecha: ${escapeHTML(fecha)}</div>
      <div>Turno: ${escapeHTML(turno)}</div>
      <div>Mesa: ${escapeHTML(mesa || 'Para llevar')}</div>
      <div>Pago: ${escapeHTML(metodo)}</div>
      ${ordenNotas ? `<div>Nota: ${escapeHTML(ordenNotas)}</div>` : ''}
    </div>
    <div class="t-line">--------------------------------</div>
    ${lista.map((i) => `
      <div class="t-item">
        <div>${Number(i.unidades) || 0}x ${escapeHTML(i.producto)}</div>
        ${i.notas ? `<div style="font-size:10px;opacity:0.85;">  Nota: ${escapeHTML(i.notas)}</div>` : ''}
        <div class="t-row"><span>${fmtMXN(i.precio)} c/u</span><strong>${fmtMXN(i.total)}</strong></div>
      </div>
    `).join('')}
    <div class="t-line">--------------------------------</div>
    <div class="t-row t-total"><span>TOTAL</span><strong>${fmtMXN(total)}</strong></div>
    ${pagoExtra}
    <div class="t-center t-foot">¡Gracias por su preferencia!</div>
  `;

  modal.style.display = 'flex';
}

let ticketEscBound = false;

export function initTicketModal() {
  const modal = document.getElementById('ticketModal');
  const closeBtn = document.getElementById('ticketCloseBtn');
  const printBtn = document.getElementById('ticketPrintBtn');
  const sizeSel = document.getElementById('ticketSize');
  const protoSel = document.getElementById('ticketProtocol');
  if (closeBtn && modal) closeBtn.onclick = () => { modal.style.display = 'none'; };
  if (!ticketEscBound && typeof document !== 'undefined' && document.addEventListener) {
    ticketEscBound = true;
    document.addEventListener('keydown', (e) => {
      const m = document.getElementById('ticketModal');
      if (e.key === 'Escape' && m && m.style.display !== 'none' && m.style.display !== '') {
        m.style.display = 'none';
      }
    });
  }
  if (printBtn) {
    printBtn.onclick = async () => {
      if (printBtn.disabled) return;
      const sz = sizeSel ? sizeSel.value : '58mm';
      const proto = protoSel ? protoSel.value : 'auto';
      if (proto === 'system' || !lastTicketData) {
        return window.print();
      }
      printBtn.disabled = true;
      try {
        if (proto === 'bluetooth') {
          return await printViaBluetooth(lastTicketData, sz);
        }
        if (proto === 'usb') {
          return await printViaUsbSerial(lastTicketData, sz);
        }
        const isMobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
        if (isMobile && navigator.bluetooth) return await printViaBluetooth(lastTicketData, sz);
        return window.print();
      } finally {
        printBtn.disabled = false;
      }
    };
  }
}
