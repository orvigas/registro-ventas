import { sb, fmtMXN, toWeekly, parseCSV, getWeekRangeISO, escapeHTML } from './supabase.js';

export const DEFAULT_MARGEN_PONDERADO = 0.4167;

export function calcPuntoEquilibrio(fijosSem, margenPonderado = DEFAULT_MARGEN_PONDERADO) {
  const m = Number(margenPonderado);
  const ratio = Number.isFinite(m) && m > 0 && m <= 1 ? m : DEFAULT_MARGEN_PONDERADO;
  return (Number(fijosSem) || 0) / ratio;
}

export async function updateKPIs(margenPonderado = null) {
  try {
    let gastosRows = [];
    let insumosRows = [];

    if (sb) {
      const [gRes, iRes] = await Promise.all([
        sb.from('gastos_operativos').select('tipo_gasto,monto_mxn,periodicidad'),
        sb.from('insumos').select('insumo,porcentaje_merma,costo_unitario_real_mxn'),
      ]);
      if (!gRes.error && gRes.data) {
        gastosRows = gRes.data.map((r) => [null, null, null, r.tipo_gasto, r.monto_mxn, r.periodicidad]);
      }
      if (!iRes.error && iRes.data) {
        insumosRows = iRes.data.map((r) => [null, r.insumo, null, null, null, null, r.porcentaje_merma, r.costo_unitario_real_mxn]);
      }
    }

    if (gastosRows.length === 0) {
      const gCsv = parseCSV(await (await fetch('datos/gastos_operativos.csv')).text());
      gastosRows = gCsv.rows;
    }
    if (insumosRows.length === 0) {
      const iCsv = parseCSV(await (await fetch('datos/insumos.csv')).text());
      insumosRows = iCsv.rows;
    }

    let fijosSem = 0;
    let variablesSem = 0;
    gastosRows.forEach((r) => {
      const tipo = (r[3] || '').toLowerCase();
      if (tipo === 'fijo') {
        fijosSem += toWeekly(parseFloat(r[4]) || 0, r[5]);
      } else if (tipo === 'variable') {
        variablesSem += toWeekly(parseFloat(r[4]) || 0, r[5]);
      }
    });
    const gastosSem = fijosSem + variablesSem;

    let pe = calcPuntoEquilibrio(fijosSem, margenPonderado ?? DEFAULT_MARGEN_PONDERADO);
    document.getElementById('kpiFijos').textContent = fmtMXN(fijosSem);
    document.getElementById('kpiFijosNote').textContent = 'Calculado en vivo';
    document.getElementById('kpiPE').textContent = fmtMXN(pe);

    const carneRow = insumosRows.find((r) => (r[1] || '').toLowerCase().includes('carne'));
    if (carneRow) {
      document.getElementById('kpiCarne').textContent = `${fmtMXN(parseFloat(carneRow[7]) || 0)}/kg`;
      document.getElementById('kpiCarneNote').textContent = `Con ${carneRow[6]}% de merma`;
    }

    const peText = document.getElementById('peProgressText');
    const peFill = document.getElementById('peFill');
    if (sb && peText && peFill) {
      const now = new Date();
      const { mondayIso, sundayIso } = getWeekRangeISO(now);

      const { data: weekSales } = await sb
        .from('ventas_turno')
        .select('ingreso_bruto_mxn,producto_custom,catalogo_productos(nombre)')
        .gte('fecha', mondayIso)
        .lte('fecha', sundayIso);

      const ventaSem = (weekSales || []).reduce((s, r) => s + (Number(r.ingreso_bruto_mxn) || 0), 0);
      if (margenPonderado == null && ventaSem > 0) {
        const margenSem = (weekSales || []).reduce((s, r) => {
          const nom = r.producto_custom || (r.catalogo_productos ? r.catalogo_productos.nombre : '');
          const ing = Number(r.ingreso_bruto_mxn) || 0;
          const factor = /molote/i.test(nom) ? 0.40 : 0.55;
          return s + ing * factor;
        }, 0);
        const dynamicMargen = margenSem / ventaSem;
        pe = calcPuntoEquilibrio(fijosSem, dynamicMargen);
        document.getElementById('kpiPE').textContent = fmtMXN(pe);
      }
      const pct = pe > 0 ? Math.min(100, (ventaSem / pe) * 100) : 0;
      peFill.style.width = `${pct.toFixed(1)}%`;
      peFill.classList.toggle('ok', ventaSem >= pe);
      peText.textContent = `(${mondayIso} al ${sundayIso}) ${fmtMXN(ventaSem)} / ${fmtMXN(pe)} (${pct.toFixed(0)}%)`;

      const pnlIngresos = document.getElementById('pnlIngresos');
      const pnlGastos = document.getElementById('pnlGastos');
      const pnlFlujo = document.getElementById('pnlFlujoNeto');
      if (pnlIngresos && pnlGastos && pnlFlujo) {
        const flujo = ventaSem - gastosSem;
        pnlIngresos.textContent = fmtMXN(ventaSem);
        pnlGastos.textContent = fmtMXN(gastosSem);
        pnlFlujo.textContent = fmtMXN(flujo);
        pnlFlujo.classList.toggle('pnl-positive', flujo >= 0);
        pnlFlujo.classList.toggle('pnl-negative', flujo < 0);
      }

      const bannerText = document.getElementById('promoBannerText');
      if (bannerText) {
        const dow = now.getDay();
        const hr = now.getHours() + now.getMinutes() / 60;
        if (dow === 0 && hr >= 13.5) {
          bannerText.textContent = 'Domingo cierre: impulsa "Promo: Cierre Sin Merma ($105)" y "Paquete Familiar 10 Tacos ($270)" para liquidar carne cocida.';
        } else if (dow === 0 || dow === 6) {
          bannerText.textContent = pct < 50
            ? 'Fin de semana (meta <50%): prioriza "Paquete Familiar 6 Quesabirrias ($295)" y "Paquete Familiar 10 Tacos ($270)" para subir ticket.'
            : 'Fin de semana: promueve "Combo Pareja Birriera ($190)" (50.5% margen) para maximizar utilidad.';
        } else if (dow >= 2 && dow <= 5) {
          bannerText.textContent = 'Martes a Viernes: ofrece "Promo: Trío de Molotes ($85)" y "Combo Entre Semana ($75)" para diluir empaque y atraer tráfico.';
        } else {
          bannerText.textContent = 'Lunes de planeación: revisa tu avance semanal y prepara la compra de carne según si es quincena o semana normal.';
        }
      }

      const topBody = document.getElementById('topProductosBody');
      if (topBody) {
        const porProd = {};
        (weekSales || []).forEach((r) => {
          const nom = r.producto_custom || (r.catalogo_productos ? r.catalogo_productos.nombre : 'Otro');
          const ing = Number(r.ingreso_bruto_mxn) || 0;
          const factor = /molote/i.test(nom) ? 0.40 : 0.55;
          porProd[nom] = (porProd[nom] || 0) + ing * factor;
        });
        const top = Object.entries(porProd).sort((a, b) => b[1] - a[1]).slice(0, 5);
        topBody.innerHTML = top.length
          ? `<ol class="top-list">${top.map(([n, g]) => `<li><strong>${escapeHTML(n)}</strong>: ~${fmtMXN(g)} libres</li>`).join('')}</ol>`
          : 'Sin ventas registradas esta semana.';
      }
    }
  } catch (err) {
    console.error('Error calculando KPIs:', err);
  }
}

let carneCalcInitialized = false;
export function initCarneCalc() {
  if (carneCalcInitialized) return;
  const sel = document.getElementById('tipoSemanaSelect');
  const body = document.getElementById('carneCalcBody');
  if (!sel || !body) return;
  carneCalcInitialized = true;
  sel.addEventListener('change', () => {
    body.innerHTML = sel.value === 'quincena'
      ? '<strong>14 kg crudos</strong> (~201 piezas de 40g) — Inversión aprox: <strong>$2,366.00</strong>.'
      : '<strong>8 kg crudos</strong> (~115 piezas de 40g) — Ahorras <strong>$1,014.00</strong> vs 14 kg.';
  });
}
