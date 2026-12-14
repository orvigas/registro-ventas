const tabs = document.querySelectorAll('.tab');
const searchInput = document.getElementById('searchInput');
const statusMsg = document.getElementById('statusMsg');
const thead = document.querySelector('#dataTable thead');
const tbody = document.querySelector('#dataTable tbody');

let currentHeaders = [];
let currentRows = [];

function parseCSV(text) {
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length === 0) return { headers: [], rows: [] };
  const splitLine = (line) => line.split(',').map((cell) => cell.trim());
  return {
    headers: splitLine(lines[0]),
    rows: lines.slice(1).map(splitLine),
  };
}

function renderTable(headers, rows) {
  thead.innerHTML = '';
  tbody.innerHTML = '';

  if (headers.length === 0) {
    statusMsg.textContent = 'El archivo está vacío.';
    return;
  }

  const trHead = document.createElement('tr');
  headers.forEach((h) => {
    const th = document.createElement('th');
    th.textContent = h.replace(/_/g, ' ');
    trHead.appendChild(th);
  });
  thead.appendChild(trHead);

  if (rows.length === 0) {
    statusMsg.textContent = 'No hay registros que coincidan con el filtro.';
    return;
  }

  statusMsg.textContent = `Mostrando ${rows.length} registro(s).`;
  rows.forEach((row) => {
    const tr = document.createElement('tr');
    headers.forEach((_, idx) => {
      const td = document.createElement('td');
      td.textContent = row[idx] ?? '';
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
}

async function loadCSV(filePath) {
  statusMsg.textContent = `Cargando ${filePath}...`;
  try {
    const res = await fetch(filePath);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const parsed = parseCSV(text);
    currentHeaders = parsed.headers;
    currentRows = parsed.rows;
    searchInput.value = '';
    renderTable(currentHeaders, currentRows);
  } catch (err) {
    thead.innerHTML = '';
    tbody.innerHTML = '';
    statusMsg.textContent = `No se pudo cargar ${filePath} (${err.message}). Si estás en local, usa un servidor web o GitHub Pages.`;
  }
}

tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    tabs.forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    loadCSV(tab.dataset.file);
  });
});

searchInput.addEventListener('input', (e) => {
  const q = e.target.value.toLowerCase();
  const filtered = currentRows.filter((row) =>
    row.some((cell) => cell.toLowerCase().includes(q))
  );
  renderTable(currentHeaders, filtered);
});

loadCSV('datos/promociones.csv');
