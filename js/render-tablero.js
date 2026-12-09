// ── Vista Tablero MCI (WIGs + gráfico racetrack) — extraído de render.js (v2.3) ──

// ── Drilldown de MCI generales ────────────────────────────────────────────
// Mes abierto por MCI ({ [mciNum]: mes 0..11 }). Solo vive en memoria (no se
// guarda en la base): es una vista de consulta para cualquier usuario. Un
// mes abierto por MCI; abrir otro cierra el anterior.
const MCI_DRILL = {};
function toggleDrillMCI(n, m, porTeclado) {
  if (MCI_DRILL[n] === m) delete MCI_DRILL[n]; else MCI_DRILL[n] = m;
  renderTablero();
  // Al redibujar se pierde el foco: devolverlo a la columna del mismo mes.
  const el = document.querySelector(`[data-drill="${n}-${m}"]`);
  if (el && porTeclado) el.focus({ preventScroll: true });
}
// La gráfica puede tener scroll horizontal y cada render lo reinicia: tras
// dibujar, desplaza cada carril para que su mes abierto quede completo a la vista.
function scrollDrillsAVista() {
  Object.entries(MCI_DRILL).forEach(([n, m]) => {
    const el = document.querySelector(`[data-drill="${n}-${m}"]`);
    const box = el && el.closest('.wig-track-scroll');
    if (!box) return;
    const x = parseFloat(el.getAttribute('x')), w = parseFloat(el.getAttribute('width'));
    if (x + w > box.scrollLeft + box.clientWidth) box.scrollLeft = x + w - box.clientWidth + 8;
    else if (x < box.scrollLeft) box.scrollLeft = Math.max(0, x - 8);
  });
}
// Colores del desglose: la paleta de grupo SIN el color de la barra única,
// para que ningún elemento se confunda con el Total.
function paletaDrill(colorUnica) {
  const cu = (colorUnica || '').toLowerCase();
  const p = PALETA_DRILL.filter(c => c.toLowerCase() !== cu);
  return p.length ? p : PALETA_DRILL;
}
const PALETA_DRILL = ['#3E7CC9', '#EF6A4C', '#7c3aed', '#0f766e', '#b45309'];
function cerrarDrillMCI(n) {
  if (!(n in MCI_DRILL)) return;
  delete MCI_DRILL[n];
  renderTablero();
}
function drillKey(ev, n, m) {
  if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); toggleDrillMCI(n, m, true); }
}
document.addEventListener('keydown', ev => {
  if (ev.key !== 'Escape' || !Object.keys(MCI_DRILL).length) return;
  if (document.querySelector('.mov.open')) return;   // Esc de un modal no cierra el desglose
  Object.keys(MCI_DRILL).forEach(k => delete MCI_DRILL[k]);
  if (typeof pagina === 'undefined' || pagina === 'tablero') renderTablero();
});

// Piezas SVG compartidas por las dos gráficas con desglose.
// Zona clicable de una columna de mes (encima de todo, transparente).
function drillHit(n, m, x, y, w, h, tip, abierto) {
  const acc = abierto ? 'cerrar el desglose' : 'desglosar por elemento';
  return `<rect class="drill-hit${abierto ? ' is-open' : ''}" data-drill="${n}-${m}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="6"
    fill="transparent" tabindex="0" role="button" aria-expanded="${abierto}"
    aria-label="${esc(tip)} · ${acc}"
    onclick="toggleDrillMCI(${n},${m})" onkeydown="drillKey(event,${n},${m})"><title>${esc(tip)}\nClic para ${acc}</title></rect>`;
}
// Fondo del mes abierto + botón ✕ (va después de drillHit para quedar encima).
function drillBanda(n, x, y, w, h, esActual) {
  return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="6"
    fill="rgba(27,58,107,.06)" stroke="${esActual ? 'var(--navy)' : 'rgba(27,58,107,.18)'}" stroke-width="1"${esActual ? ' stroke-dasharray="2 2"' : ''}/>`;
}
function drillCerrar(n, x, y) {
  return `<g class="drill-x" role="button" tabindex="0" aria-label="Cerrar desglose"
    onclick="cerrarDrillMCI(${n})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();cerrarDrillMCI(${n})}">
    <title>Cerrar desglose</title>
    <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7" fill="var(--navy)"/>
    <path d="M${(x - 2.6).toFixed(1)} ${(y - 2.6).toFixed(1)}l5.2 5.2M${(x + 2.6).toFixed(1)} ${(y - 2.6).toFixed(1)}l-5.2 5.2" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>
  </g>`;
}
// Ancho de la columna desglosada: un carril de 54px por barra.
const DRILL_SLOT = 54, DRILL_BW = 26, DRILL_PAD = 14;
// Nombre del elemento bajo su barra; si es largo y tiene espacios, en dos
// renglones (corte en el espacio más cercano a la mitad). Devuelve
// { svg, lineas } para que quien llama acomode lo que va debajo.
function drillLabel(x, y, label) {
  const t = String(label || '');
  let partes = [t];
  if (t.length > 11 && t.includes(' ')) {
    const mid = t.length / 2;
    let corte = -1;
    for (let i = 0; i < t.length; i++) if (t[i] === ' ' && (corte < 0 || Math.abs(i - mid) < Math.abs(corte - mid))) corte = i;
    partes = [t.slice(0, corte), t.slice(corte + 1)];
  }
  const tsp = partes.map((p, i) => `<tspan x="${x.toFixed(1)}" dy="${i ? 9 : 0}">${esc(p)}</tspan>`).join('');
  return { svg: `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="7.5" font-weight="700" fill="var(--text-2)" text-anchor="middle">${tsp}</text>`, lineas: partes.length };
}

// ── Tablero (WIGs + predictivas) ──────────────────────────────────────────
function renderTablero() {
  const s = getSem(sem);

  // Cabecera de miembro seleccionado
  const box = document.getElementById('mhdr-box');
  if (mActivo === 'todos') {
    box.innerHTML = '';
  } else {
    const m = ST.miembros.find(x => x.id === mActivo);
    if (!m) { box.innerHTML = ''; } else {
      const cs  = (s.comps || []).filter(c => c.lider.split(' ')[0] === m.nombre.split(' ')[0]);
      const pct = cs.length ? Math.round(cs.filter(c => c.done).length / cs.length * 100) : 0;
      const sc  = pct >= 100 ? '#4CAF50' : pct >= 50 ? '#FFC107' : '#E8220A';
      box.innerHTML = `<div class="mhdr">
        <div class="mhdr-av" style="background:${m.color}">${esc(m.ini)}</div>
        <div class="mhdr-info">
          <div class="mhdr-name">${esc(m.nombre)}</div>
          <div class="mhdr-cargo">${esc(m.cargo)}</div>
          <div class="mhdr-mci">${(() => { const cs = m.contributivos || []; return cs.length > 1 ? `${cs.length} MCI contributivos` : esc(cs[0]?.nombre || ''); })()}</div>
          ${(() => { const et = etiquetaMCI(m); return `<span class="tag ${et.tc}" style="margin-top:6px;display:inline-block">${esc(et.texto)}</span>`; })()}
        </div>
        <div class="mhdr-score">
          <div class="snum" style="color:${sc}">${pct}</div>
          <div style="font-size:16px;color:${sc};margin-top:-4px">%</div>
          <div class="sbarw"><div class="sbarf" style="width:${pct}%;background:${sc}"></div></div>
          <div class="slbl" style="margin-top:3px">score sem. ${sem}</div>
        </div>
      </div>`;
    }
  }

  // Tarjetas resumen
  const cs   = s.comps || [];
  const tot  = cs.length, dn = cs.filter(c => c.done).length;
  const pct2 = tot ? Math.round(dn / tot * 100) : 0;

  // Cabecera de tarjetas eliminada: cada MCI general se muestra como banner grande.
  const _sc = document.getElementById('scards');
  if (_sc) { _sc.innerHTML = ''; _sc.style.display = 'none'; }

  // Bloques MCI
  const ro = !canEdit();
  // Gráfico de barras mensual: por cada mes con dato, una barra = acumulado a la
  // última semana del mes + carril tenue = ritmo ideal del mes (meta × mes/12).
  // CADA barra se colorea con su semáforo MENSUAL: acumulado del mes vs. ritmo
  // ideal de ese mes (verde ≥100%, amarillo ≥50%, rojo <50%). Meses sin captura
  // quedan vacíos. Resalta el mes en curso.
  const MESES_G = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
  const _colFill = p => p >= 100 ? 'var(--green)'    : p >= 50 ? 'var(--yellow)'    : 'var(--cta)';
  const _colDk   = p => p >= 100 ? 'var(--green-dk)' : p >= 50 ? 'var(--yellow-dk)' : 'var(--red-dk)';
  // Tonos elegidos para pasar WCAG AA (≥4.5:1) tanto como texto sobre blanco
  // como texto blanco sobre el relleno (ver DESIGN.md: "leíble a distancia").
  const PALETA_GRUPO = ['#3E7CC9', '#EF6A4C', '#7c3aed', '#0f766e'];

  // Banner llamativo del encabezado de un MCI general: número enorme + semáforo
  // grande + pastilla de estado, para identificar de un vistazo si va bien o mal.
  // `info` acepta { avg, raw, uni } (bannerAvgMCI) o, por compatibilidad con el
  // fallback de un solo elemento, un número plano (avg). El semáforo SIEMPRE usa
  // `avg` (progreso hacia la meta); el número grande muestra `raw` tal cual
  // cuando existe (elemento fuente ya en %, capturado directo en Administración
  // y que se reemplaza cada vez, sin acumular) — si no, muestra `avg`.
  // `res` (resumenMCI) aporta el valor ACTUAL en la unidad del MCI y la meta;
  // el número grande muestra el actual y, debajo, el % de avance a la meta.
  function mciBannerHTML(num, tit, info, res) {
    const esObj = info !== null && typeof info === 'object';
    const avg = esObj ? info.avg : info;
    const st = avg === null ? { c:'#8a97a3', ct:'#8a97a3', cb:'var(--surf2)', txt:'Sin datos' }
      : avg >= 100 ? { c:'#2e9c46', ct:'#2e9c46', cb:'#eefaf0', txt:'VERDE · vamos bien' }
      : avg >= 50  ? { c:'#E0A800', ct:'#b87900', cb:'#fffaed', txt:'AMARILLO · atención' }
      :              { c:'#E02500', ct:'#E02500', cb:'#fff2ef', txt:'ROJO · vamos mal' };
    const metaTxt = res ? textoMetaMCI(num, res) : '';
    const hayActual = res && res.actual !== null && res.actual !== undefined;
    let bigNum, bigUni;
    if (hayActual) {
      const u = res.uni;
      bigNum = (Math.round(res.actual * 10) / 10).toLocaleString('es-MX');
      bigUni = u === '%' ? '%' : (u ? ' ' + u : '');
    } else {
      bigNum = avg === null ? '—' : avg;
      bigUni = avg === null ? '' : '%';
    }
    return `<div class="mci-banner" style="--c:${st.c};--ct:${st.ct};--cb:${st.cb}">
      <div class="mci-banner-dot"></div>
      <div class="mci-banner-mid">
        <div class="mci-banner-toprow">
          <div class="mci-num">${num}</div>
          <div class="mci-banner-titwrap">
            <div class="mci-banner-tit">${esc(tit)}</div>
            ${metaTxt ? `<div class="mci-banner-meta">${esc(metaTxt)}</div>` : ''}
          </div>
        </div>
        <span class="mci-banner-pill">${st.txt}</span>
      </div>
      <div class="mci-banner-right">
        ${hayActual ? '<div class="mci-banner-lbl">Actual</div>' : ''}
        <div class="mci-banner-big">${bigNum}<span>${esc(bigUni)}</span></div>
        ${hayActual && avg !== null ? `<div class="mci-banner-av">${avg}% de la meta</div>` : ''}
      </div>
    </div>`;
  }
  function wigBarrasMes(w) {
    const W = 360, H = 138, PL = 8, PR = 8, TOP = 20, BOT = 42;
    const baseY = H - BOT, usable = baseY - TOP;
    const a = getWigVal(sem, w.id);
    const vmax = Math.max(w.meta, a, 1);            // escala a la meta (o al valor si la rebasa)
    const hY = v => (v / vmax) * usable;
    const slot = (W - PL - PR) / 12;
    const barW = slot * 0.6;
    const bxOf = m => PL + slot * m + (slot - barW) / 2;
    const cxOf = m => PL + slot * m + slot / 2;
    const mesActual = MES_DE_SEM[sem];
    const fmt = v => (Math.round(v * 10) / 10).toString();
    // Primera pasada: qué meses tienen dato (captura explícita hasta la semana en curso)
    const conDato = {};
    let ultimoMes = -1;
    for (let m = 0; m < 12; m++) {
      const lastWk = ULTIMA_SEM_MES[m];
      const wkCap = lastWk ? Math.min(lastWk, sem) : 0;
      let tiene = false;
      if (lastWk) for (let k = 1; k <= wkCap; k++) {
        if (MES_DE_SEM[k] === m && ST.semanas[k] && ST.semanas[k].wigs && ST.semanas[k].wigs[w.id] !== undefined) { tiene = true; break; }
      }
      conDato[m] = tiene ? wkCap : 0;
      if (tiene) ultimoMes = m;
    }
    // Mes a resaltar: el mes en curso si tiene barra; si no, el último con dato.
    const mesResaltado = conDato[mesActual] ? mesActual : ultimoMes;
    // Meta mensual: 'fija' (= la meta cada mes) o 'rampa' (acumulada meta×mes/12).
    // Se decide por el flag explícito w.metaMensual; si no existe, se infiere por
    // la unidad (% → fija, conteo → rampa).
    const metaFijaMensual = w.metaMensual ? (w.metaMensual === 'fija')
                                          : ((w.uni || '').trim() === '%');
    let carriles = '', barras = '', valores = '', highlight = '', meses = '', metasMes = '';
    for (let m = 0; m < 12; m++) {
      const cx = cxOf(m);
      meses += `<text x="${cx.toFixed(1)}" y="${(baseY + 14).toFixed(1)}" font-size="9" fill="${conDato[m] ? '#666' : '#c2c2c2'}" text-anchor="middle">${MESES_G[m]}</text>`;
      if (!conDato[m]) continue;
      const val = getWigVal(conDato[m], w.id);
      const ideal = metaFijaMensual ? w.meta : w.meta * ((m + 1) / 12);
      // Semáforo MENSUAL de esta barra: acumulado del mes vs. ritmo ideal del mes
      const pMes = ideal > 0 ? (val / ideal) * 100 : (val > 0 ? 100 : 0);
      const bFill = _colFill(pMes), bDk = _colDk(pMes);
      const bx = bxOf(m), ch = hY(ideal), bh = Math.max(hY(val), 1.5);
      carriles += `<rect x="${bx.toFixed(1)}" y="${(baseY - ch).toFixed(1)}" width="${barW.toFixed(1)}" height="${ch.toFixed(1)}" rx="2" fill="rgba(5,23,46,.07)"/>`;
      barras   += `<rect x="${bx.toFixed(1)}" y="${(baseY - bh).toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="2" fill="${bFill}"/>`;
      valores  += `<text x="${cx.toFixed(1)}" y="${(baseY - Math.max(ch, bh) - 3).toFixed(1)}" font-size="8.5" font-weight="700" fill="${bDk}" text-anchor="middle">${fmt(val)}</text>`;
      // Valor de la META de este mes (ritmo ideal), bajo la etiqueta del mes.
      metasMes += `<text x="${cx.toFixed(1)}" y="${(baseY + 25).toFixed(1)}" font-size="8" font-weight="700" fill="var(--mid)" text-anchor="middle">${Math.round(ideal)}</text>`;
      metasMes += `<text x="${cx.toFixed(1)}" y="${(baseY + 33).toFixed(1)}" font-size="6.5" fill="#9aa" text-anchor="middle">meta</text>`;
      if (m === mesResaltado) {
        const hh = Math.max(ch, bh);
        highlight = `<rect x="${(bx - 2).toFixed(1)}" y="${(baseY - hh - 2).toFixed(1)}" width="${(barW + 4).toFixed(1)}" height="${(hh + 2).toFixed(1)}" rx="3" fill="none" stroke="var(--navy)" stroke-width="1.3"/>`;
      }
    }
    // Línea de meta: horizontal punteada al nivel de la meta (arriba si nadie la rebasa).
    const metaY = baseY - hY(w.meta);
    const metaLine = `<line x1="${PL}" y1="${metaY.toFixed(1)}" x2="${W - PR}" y2="${metaY.toFixed(1)}" stroke="var(--cta)" stroke-width="1" stroke-dasharray="5 3"/>`;
    return `<svg viewBox="0 0 ${W} ${H}" class="wig-bar-svg" aria-hidden="true">
      ${carriles}${metaLine}${barras}${highlight}${valores}
      <line x1="${PL}" y1="${baseY}" x2="${W - PR}" y2="${baseY}" stroke="rgba(5,23,46,.15)" stroke-width="1"/>
      <text x="${W - PR}" y="${(metaY - 3).toFixed(1)}" font-size="8" font-weight="700" fill="var(--cta)" text-anchor="end">meta ${fmt(w.meta)}</text>
      ${meses}${metasMes}
    </svg>`;
  }

  // Gráfica MENSUAL AGRUPADA: varias barras por mes (una por elemento), escala
  // 0–100%, con línea de meta de referencia. Para MCIs de elementos en % (ej.
  // conservación: Franquicias + Promotorías juntas).
  // Cada mes ocupa un ancho FIJO en px (no se reparte el total entre más
  // meses): así, sin importar cuántos meses lleve el año capturados, las
  // barras y sus etiquetas nunca se amontonan — si no caben en el ancho de
  // la tarjeta, el carril hace scroll horizontal (como cualquier gráfica de
  // serie temporal). Además dibuja, solo en meses ANTERIORES al actual, el
  // valor que tuvo el banner del MCI (ej. Conservación global) ese mes —
  // el mes en curso se omite porque ya se lee en el número grande del
  // banner y puede seguir cambiando.
  // Drilldown (solo en barra única): el mes de MCI_DRILL[num] se ensancha y
  // muestra una barra por elemento + el valor del banner (ej. Conservación
  // global) como barra azul marino; el resto de los meses no cambia.
  function wigBarrasMesGrupo(ws, metaLinea, bannerEl, barraUnica, colorUnica, num) {
    const COL = 64, PL = 34, PR = 14, TOP = 34, BOT = 48, H = 198;
    const baseY = H - BOT, usable = baseY - TOP, vmax = 100;
    const hY = v => (v / vmax) * usable;
    const mesActual = MES_DE_SEM[sem];
    const fmt = v => (Math.round(v * 10) / 10).toString();
    // Semana con dato de un WIG por mes (última captura del mes hasta `sem`).
    const calcCd = id => {
      const cd = {};
      for (let m = 0; m < 12; m++) {
        const lastWk = ULTIMA_SEM_MES[m], wkCap = lastWk ? Math.min(lastWk, sem) : 0;
        let tiene = false;
        if (lastWk) for (let k = 1; k <= wkCap; k++) {
          if (MES_DE_SEM[k] === m && ST.semanas[k] && ST.semanas[k].wigs && ST.semanas[k].wigs[id] !== undefined) { tiene = true; break; }
        }
        cd[m] = tiene ? wkCap : 0;
      }
      return cd;
    };
    const info = ws.map((w, j) => ({ w, j, cd: calcCd(w.id), color: PALETA_GRUPO[j % PALETA_GRUPO.length] }));
    const monthHas = m => info.some(x => x.cd[m]);
    // Solo se muestran los meses con información.
    const mcon = [];
    for (let m = 0; m < 12; m++) if (monthHas(m)) mcon.push(m);
    // Mes desglosado (si aplica) y sus barras: elementos con dato + banner.
    const mOpen = (barraUnica && num !== undefined && mcon.includes(MCI_DRILL[num])) ? MCI_DRILL[num] : null;
    const wkMes = m => { const lw = ULTIMA_SEM_MES[m]; return lw ? Math.min(lw, sem) : sem; };
    const itemsDrill = m => {
      const pal = paletaDrill(colorUnica);
      const its = info.filter(it => it.cd[m]).map(it => ({ label: it.w.label, val: getWigVal(it.cd[m], it.w.id), color: pal[it.j % pal.length] }));
      if (bannerEl && wigTieneDatos(bannerEl.id, wkMes(m))) {
        its.push({ label: bannerEl.label, val: getWigVal(wkMes(m), bannerEl.id), color: 'var(--navy)' });
      }
      return its;
    };
    const drillItems = mOpen !== null ? itemsDrill(mOpen) : [];
    const colW = m => m === mOpen ? Math.max(COL, drillItems.length * DRILL_SLOT + DRILL_PAD) : COL;
    const xs = []; { let x = PL; mcon.forEach((m, i) => { xs[i] = x; x += colW(m); }); }
    const W = PL + PR + (mcon.length ? mcon.reduce((a, m) => a + colW(m), 0) : COL);
    const cxAt = i => xs[i] + colW(mcon[i]) / 2;
    const grpW = COL * 0.7, bw = grpW / ws.length, bwv = bw - 3;
    const bwUnica = COL * 0.56;

    let grid = '', barras = '', valores = '', meses = '', highlight = '', bannerFila = '', hits = '', drillTop = '', banda = '';
    let bannerShown = false;
    [25, 50, 75, 100].forEach(p => {
      const y = baseY - hY(p);
      grid += `<line x1="${PL}" y1="${y.toFixed(1)}" x2="${(W - PR).toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(5,23,46,.07)" stroke-width="1"/>`;
      grid += `<text x="${(PL - 6).toFixed(1)}" y="${(y + 3).toFixed(1)}" font-size="8" fill="var(--text-4)" text-anchor="end">${p}</text>`;
    });
    mcon.forEach((m, i) => {
      const cx = cxAt(i);
      if (m === mOpen) {
        // ── Mes desglosado: una barra por elemento (+ banner) ──
        const x0 = xs[i], cw = colW(m);
        const lin = Math.max(1, ...drillItems.map(it => drillLabel(0, 0, it.label).lineas));
        banda += drillBanda(num, x0 + 2, TOP - 20, cw - 4, baseY - TOP + 41 + 9 * lin, m === mesActual);
        drillItems.forEach((it, k) => {
          const bcx = x0 + DRILL_PAD / 2 + DRILL_SLOT * k + DRILL_SLOT / 2;
          const bh = Math.max(hY(it.val), 1.5);
          barras += `<rect x="${(bcx - DRILL_BW / 2).toFixed(1)}" y="${(baseY - bh).toFixed(1)}" width="${DRILL_BW}" height="${bh.toFixed(1)}" rx="2" fill="${it.color}"><title>${esc(`${MESES_G[m]} · ${it.label}: ${fmt(it.val)}%`)}</title></rect>`;
          valores += bh >= 16
            ? `<text x="${bcx.toFixed(1)}" y="${(baseY - bh + 12).toFixed(1)}" font-size="9" font-weight="800" fill="#fff" text-anchor="middle">${fmt(it.val)}</text>`
            : `<text x="${bcx.toFixed(1)}" y="${(baseY - bh - 4).toFixed(1)}" font-size="9" font-weight="800" fill="${it.color}" text-anchor="middle">${fmt(it.val)}</text>`;
          meses += drillLabel(bcx, baseY + 11, it.label).svg;
        });
        meses += `<text x="${cx.toFixed(1)}" y="${(baseY + 15 + 9 * lin).toFixed(1)}" font-size="9.5" font-weight="800" fill="var(--navy)" text-anchor="middle">${MESES_G[m]}</text>`;
        hits += drillHit(num, m, x0 + 2, TOP - 20, cw - 4, baseY - TOP + 41 + 9 * lin, `${MESES_G[m]} desglosado`, true);
        drillTop += drillCerrar(num, x0 + cw - 12, TOP - 11);
        return;   // el valor del banner ya va como barra; no se repite abajo
      }
      meses += `<text x="${cx.toFixed(1)}" y="${(baseY + 16).toFixed(1)}" font-size="9.5" font-weight="600" fill="#666" text-anchor="middle">${MESES_G[m]}</text>`;
      if (barraUnica) {
        const conDatos = info.filter(it => it.cd[m]);
        if (!conDatos.length) return;
        const vals = conDatos.map(it => ({ it, val: getWigVal(it.cd[m], it.w.id) }));
        const avg = vals.reduce((a, x) => a + x.val, 0) / vals.length;
        const bx = cx - bwUnica / 2;
        const bh = Math.max(hY(avg), 1.5);
        const detalle = vals.map(x => `${x.it.w.label}: ${fmt(x.val)}%`).join(' · ');
        const tip = `${MESES_G[m]}: ${fmt(avg)}% (${detalle})`;
        barras += `<rect x="${bx.toFixed(1)}" y="${(baseY - bh).toFixed(1)}" width="${bwUnica.toFixed(1)}" height="${bh.toFixed(1)}" rx="2" fill="${colorUnica}"></rect>`;
        if (num !== undefined) hits += drillHit(num, m, xs[i] + 4, TOP - 20, colW(m) - 8, baseY - TOP + 46, tip, false);
        valores += bh >= 16
          ? `<text x="${cx.toFixed(1)}" y="${(baseY - bh + 12).toFixed(1)}" font-size="9" font-weight="800" fill="#fff" text-anchor="middle">${fmt(avg)}</text>`
          : `<text x="${cx.toFixed(1)}" y="${(baseY - bh - 4).toFixed(1)}" font-size="9" font-weight="800" fill="${colorUnica}" text-anchor="middle">${fmt(avg)}</text>`;
        if (m === mesActual) {
          highlight += `<rect x="${(bx - 3).toFixed(1)}" y="${TOP.toFixed(1)}" width="${(bwUnica + 6).toFixed(1)}" height="${(baseY - TOP).toFixed(1)}" rx="4" fill="none" stroke="var(--navy)" stroke-width="1" stroke-dasharray="2 2"/>`;
        }
      } else {
      const grpStart = cx - grpW / 2;
      info.forEach(it => {
        if (!it.cd[m]) return;
        const val = getWigVal(it.cd[m], it.w.id);
        const bx = grpStart + it.j * bw;
        const bh = Math.max(hY(val), 1.5);
        const cxLbl = bx + bwv / 2;
        barras += `<rect x="${bx.toFixed(1)}" y="${(baseY - bh).toFixed(1)}" width="${bwv.toFixed(1)}" height="${bh.toFixed(1)}" rx="2" fill="${it.color}"><title>${esc(it.w.label)} · ${MESES_G[m]}: ${fmt(val)}%</title></rect>`;
        // El valor va DENTRO de la barra (texto blanco) cuando hay alto
        // suficiente — así la línea de meta, que queda detrás de las barras
        // en el orden de dibujo, nunca atraviesa un número: donde cruzaría
        // un texto, la barra ya la tapa. Solo si la barra es demasiado baja
        // el valor se dibuja arriba, en el color de la serie.
        valores += bh >= 16
          ? `<text x="${cxLbl.toFixed(1)}" y="${(baseY - bh + 12).toFixed(1)}" font-size="9" font-weight="800" fill="#fff" text-anchor="middle">${fmt(val)}</text>`
          : `<text x="${cxLbl.toFixed(1)}" y="${(baseY - bh - 4).toFixed(1)}" font-size="9" font-weight="800" fill="${it.color}" text-anchor="middle">${fmt(val)}</text>`;
      });
      if (m === mesActual) {
        highlight += `<rect x="${(grpStart - 3).toFixed(1)}" y="${TOP.toFixed(1)}" width="${(grpW + 6).toFixed(1)}" height="${(baseY - TOP).toFixed(1)}" rx="4" fill="none" stroke="var(--navy)" stroke-width="1" stroke-dasharray="2 2"/>`;
      }
      }
      // Valor del banner (ej. Conservación global) para este mes: en TODOS
      // los meses ANTERIORES al actual (el mes en curso se omite porque ya
      // se lee en el número grande del banner y aún puede cambiar). Usa el
      // mismo criterio que el número grande del banner (getWigVal con
      // herencia hacia atrás), así que un mes sin captura propia hereda el
      // último valor conocido — se ve en TODOS los meses hasta enero, nunca
      // "sin dato". Va en una fila propia bajo el nombre del mes, así que
      // nunca compite por altura con las barras, la línea de meta ni sus
      // valores.
      if (bannerEl && m < mesActual) {
        const lastWk = ULTIMA_SEM_MES[m];
        const wk = lastWk ? Math.min(lastWk, sem) : sem;
        const val = getWigVal(wk, bannerEl.id);
        bannerFila += `<text x="${cx.toFixed(1)}" y="${(baseY + 30).toFixed(1)}" font-size="8.5" font-weight="800" fill="var(--navy)" text-anchor="middle">${fmt(val)}%</text>`;
        bannerShown = true;
      }
    });
    const metaY = baseY - hY(metaLinea);
    const metaLine = `<line x1="${PL}" y1="${metaY.toFixed(1)}" x2="${(W - PR).toFixed(1)}" y2="${metaY.toFixed(1)}" stroke="var(--cta)" stroke-width="1.2" stroke-dasharray="5 3"/>`;
    // Etiqueta de meta a la IZQUIERDA (junto al eje): a la derecha, pegada al
    // último grupo de barras, chocaba con sus valores y con la fila del banner.
    const metaLbl = `<text x="${(PL + 3).toFixed(1)}" y="${(metaY - 4).toFixed(1)}" font-size="8.5" font-weight="700" fill="var(--cta)" text-anchor="start">meta ${fmt(metaLinea)}%</text>`;

    const leyenda = mOpen !== null
      ? `<div class="chart-legend">
          <span class="chart-legend-item"><span class="chart-legend-sw" style="background:${colorUnica}"></span>Total (${info.map(it => esc(it.w.label)).join(' + ')})</span>
          <span class="chart-legend-item chart-legend-drill">${MESES_G[mOpen]}:</span>
          ${drillItems.map(it => `<span class="chart-legend-item"><span class="chart-legend-sw" style="background:${it.color}"></span>${esc(it.label)}</span>`).join('')}
        </div>`
      : barraUnica
      ? `<div class="chart-legend">
          <span class="chart-legend-item"><span class="chart-legend-sw" style="background:${colorUnica}"></span>Total (${info.map(it => esc(it.w.label)).join(' + ')})</span>
          ${bannerShown ? `<span class="chart-legend-item"><span class="chart-legend-sw" style="background:var(--navy)"></span>${esc(bannerEl.label)} · meses cerrados</span>` : ''}
          ${num !== undefined && mcon.length ? '<span class="chart-legend-hint">Clic en un mes para desglosarlo</span>' : ''}
        </div>`
      : `<div class="chart-legend">
          ${info.map(it => `<span class="chart-legend-item"><span class="chart-legend-sw" style="background:${it.color}"></span>${esc(it.w.label)}</span>`).join('')}
          ${bannerShown ? `<span class="chart-legend-item"><span class="chart-legend-sw" style="background:var(--navy)"></span>${esc(bannerEl.label)} · meses cerrados</span>` : ''}
        </div>`;

    const svgAttrs = num !== undefined && barraUnica
      ? `role="group" aria-label="Gráfica mensual; cada mes se puede desglosar por elemento"`
      : `aria-hidden="true"`;
    return `${leyenda}<div class="wig-track-scroll"><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="wig-bar-svg-grupo" ${svgAttrs}>
      ${banda}${grid}${metaLine}${barras}${highlight}${valores}
      <line x1="${PL}" y1="${baseY}" x2="${(W - PR).toFixed(1)}" y2="${baseY}" stroke="rgba(5,23,46,.15)" stroke-width="1"/>
      ${metaLbl}
      ${meses}${bannerFila}${hits}${drillTop}
    </svg></div>`;
  }

  // Gráfica MENSUAL APILADA: por cada mes con dato, una barra apilada con un
  // segmento por elemento (barra), apilados desde la base hacia arriba (el primer
  // elemento abajo). Escala al mayor entre metaTotal y el mayor total mensual.
  // Línea de meta punteada al nivel de metaTotal; leyenda arriba; resalta el mes
  // en curso; etiqueta con el total encima de cada barra.
  function wigBarrasApilada(ws, metaTotal, barraUnica, colorUnica, num) {
    const mesActual = MES_DE_SEM[sem];
    const fmt = v => (Math.round(v * 10) / 10).toString();
    // Semana con dato de cada elemento por mes (última captura del mes hasta sem).
    const info = ws.map((w, j) => {
      const cd = {};
      for (let m = 0; m < 12; m++) {
        const lastWk = ULTIMA_SEM_MES[m], wkCap = lastWk ? Math.min(lastWk, sem) : 0;
        let tiene = false;
        if (lastWk) for (let k = 1; k <= wkCap; k++) {
          if (MES_DE_SEM[k] === m && ST.semanas[k] && ST.semanas[k].wigs && ST.semanas[k].wigs[w.id] !== undefined) { tiene = true; break; }
        }
        cd[m] = tiene ? wkCap : 0;
      }
      return { w, j, cd, color: PALETA_GRUPO[j % PALETA_GRUPO.length] };
    });
    const monthHas = m => info.some(x => x.cd[m]);
    const totalMes = m => info.reduce((a, x) => a + (x.cd[m] ? getWigVal(x.cd[m], x.w.id) : 0), 0);
    const mcon = [];
    for (let m = 0; m < 12; m++) if (monthHas(m)) mcon.push(m);

    if (barraUnica) {
      // Mismo layout que wigBarrasMesGrupo para alineación perfecta en el grid.
      const COL = 80, PL = 34, PR = 14, TOP = 34, BOT = 48, H = 198;
      const baseY = H - BOT, usable = baseY - TOP;
      let vmax = metaTotal;
      mcon.forEach(m => { vmax = Math.max(vmax, totalMes(m)); });
      vmax = Math.max(vmax, 1);
      const hY = v => (v / vmax) * usable;
      // Drilldown: el mes de MCI_DRILL[num] se ensancha y muestra una barra
      // por elemento (lado a lado, misma escala), cada una con una marca de
      // SU meta (la línea punteada es la meta del total) y "total N" arriba.
      const uni = (ws[0]?.uni || '').trim();
      const mOpen = (num !== undefined && mcon.includes(MCI_DRILL[num])) ? MCI_DRILL[num] : null;
      const drillItems = mOpen === null ? [] : info.filter(it => it.cd[mOpen])
        .map(it => ({ label: it.w.label, val: getWigVal(it.cd[mOpen], it.w.id), meta: it.w.meta, color: paletaDrill(colorUnica)[it.j % paletaDrill(colorUnica).length] }));
      const colW = m => m === mOpen ? Math.max(COL, drillItems.length * DRILL_SLOT + DRILL_PAD) : COL;
      const xs = []; { let x = PL; mcon.forEach((m, i) => { xs[i] = x; x += colW(m); }); }
      const W = PL + PR + Math.max(mcon.reduce((a, m) => a + colW(m), 0), 6 * COL);
      const cxAt = i => xs[i] + colW(mcon[i]) / 2;
      const bwUnica = COL * 0.56;
      let grid = '', barras = '', valores = '', meses = '', highlight = '', hits = '', drillTop = '', banda = '';
      [25, 50, 75, 100].forEach(p => {
        const y = baseY - hY(vmax * p / 100);
        grid += `<line x1="${PL}" y1="${y.toFixed(1)}" x2="${(W - PR).toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(5,23,46,.07)" stroke-width="1"/>`;
      });
      const conU = v => `${fmt(v)}${uni ? ' ' + uni : ''}`;
      mcon.forEach((m, i) => {
        const cx = cxAt(i);
        if (m === mOpen) {
          const x0 = xs[i], cw = colW(m);
          const lin = Math.max(1, ...drillItems.map(it => drillLabel(0, 0, it.label).lineas));
          banda += drillBanda(num, x0 + 2, TOP - 20, cw - 4, baseY - TOP + 49 + 9 * lin, m === mesActual);
          const total = drillItems.reduce((a, it) => a + it.val, 0);
          drillItems.forEach((it, k) => {
            const bcx = x0 + DRILL_PAD / 2 + DRILL_SLOT * k + DRILL_SLOT / 2;
            const sh = Math.max(hY(it.val), 0.5), topY = baseY - sh;
            const pct = it.meta ? Math.round(it.val / it.meta * 100) : null;
            barras += `<rect x="${(bcx - DRILL_BW / 2).toFixed(1)}" y="${topY.toFixed(1)}" width="${DRILL_BW}" height="${sh.toFixed(1)}" rx="2" fill="${it.color}"><title>${esc(`${MESES_G[m]} · ${it.label}: ${conU(it.val)} de ${conU(it.meta)}${pct !== null ? ` (${pct}%)` : ''}`)}</title></rect>`;
            if (it.meta) {
              // Marca de la meta del elemento: raya horizontal sobre su carril.
              const my = baseY - hY(it.meta);
              barras += `<line x1="${(bcx - DRILL_BW / 2 - 4).toFixed(1)}" y1="${my.toFixed(1)}" x2="${(bcx + DRILL_BW / 2 + 4).toFixed(1)}" y2="${my.toFixed(1)}" stroke="var(--cta)" stroke-width="2" stroke-linecap="round"/>`;
            }
            valores += sh >= 16
              ? `<text x="${bcx.toFixed(1)}" y="${(topY + 12).toFixed(1)}" font-size="9" font-weight="800" fill="#fff" text-anchor="middle">${fmt(it.val)}</text>`
              : `<text x="${bcx.toFixed(1)}" y="${(topY - 4).toFixed(1)}" font-size="9" font-weight="800" fill="${it.color}" text-anchor="middle">${fmt(it.val)}</text>`;
            meses += drillLabel(bcx, baseY + 11, it.label).svg;
            if (it.meta) meses += `<text x="${bcx.toFixed(1)}" y="${(baseY + 11 + 9 * lin).toFixed(1)}" font-size="7" font-weight="700" fill="var(--cta)" text-anchor="middle">meta ${fmt(it.meta)}</text>`;
          });
          meses += `<text x="${cx.toFixed(1)}" y="${(baseY + 23 + 9 * lin).toFixed(1)}" font-size="9.5" font-weight="800" fill="var(--navy)" text-anchor="middle">${MESES_G[m]}</text>`;
          drillTop += `<text x="${(x0 + 10).toFixed(1)}" y="${(TOP - 8).toFixed(1)}" font-size="8.5" font-weight="800" fill="var(--navy)" text-anchor="start">total ${fmt(total)}</text>`;
          hits += drillHit(num, m, x0 + 2, TOP - 20, cw - 4, baseY - TOP + 49 + 9 * lin, `${MESES_G[m]} desglosado`, true);
          drillTop += drillCerrar(num, x0 + cw - 12, TOP - 11);
          return;
        }
        meses += `<text x="${cx.toFixed(1)}" y="${(baseY + 16).toFixed(1)}" font-size="9.5" font-weight="600" fill="#666" text-anchor="middle">${MESES_G[m]}</text>`;
        const conDatos = info.filter(it => it.cd[m]);
        if (!conDatos.length) return;
        const total = conDatos.reduce((a, it) => a + getWigVal(it.cd[m], it.w.id), 0);
        const sh = hY(total);
        const topY = baseY - sh;
        const bx = cx - bwUnica / 2;
        const detalle = conDatos.map(it => `${it.w.label}: ${conU(getWigVal(it.cd[m], it.w.id))}`).join(' · ');
        const tip = `${MESES_G[m]}: ${conU(total)} (${detalle})`;
        barras += `<rect x="${bx.toFixed(1)}" y="${topY.toFixed(1)}" width="${bwUnica.toFixed(1)}" height="${Math.max(sh, 0.5).toFixed(1)}" rx="2" fill="${colorUnica}"></rect>`;
        if (num !== undefined) hits += drillHit(num, m, xs[i] + 6, TOP - 20, colW(m) - 12, baseY - TOP + 46, tip, false);
        valores += sh >= 16
          ? `<text x="${cx.toFixed(1)}" y="${(topY + 12).toFixed(1)}" font-size="9" font-weight="800" fill="#fff" text-anchor="middle">${fmt(total)}</text>`
          : `<text x="${cx.toFixed(1)}" y="${(topY - 4).toFixed(1)}" font-size="9" font-weight="800" fill="${colorUnica}" text-anchor="middle">${fmt(total)}</text>`;
        if (m === mesActual) {
          highlight += `<rect x="${(bx - 3).toFixed(1)}" y="${TOP.toFixed(1)}" width="${(bwUnica + 6).toFixed(1)}" height="${(baseY - TOP).toFixed(1)}" rx="4" fill="none" stroke="var(--navy)" stroke-width="1" stroke-dasharray="2 2"/>`;
        }
      });
      const metaY = baseY - hY(metaTotal);
      const metaLine = `<line x1="${PL}" y1="${metaY.toFixed(1)}" x2="${(W - PR).toFixed(1)}" y2="${metaY.toFixed(1)}" stroke="var(--cta)" stroke-width="1.2" stroke-dasharray="5 3"/>`;
      const metaLbl = `<text x="${(PL + 3).toFixed(1)}" y="${(metaY - 4).toFixed(1)}" font-size="8.5" font-weight="700" fill="var(--cta)" text-anchor="start">meta ${fmt(metaTotal)}</text>`;
      const leyenda = `<div class="chart-legend">
        <span class="chart-legend-item"><span class="chart-legend-sw" style="background:${colorUnica}"></span>Total (${ws.map(w => esc(w.label)).join(' + ')})${uni ? ' · ' + uni : ''}</span>
        ${mOpen !== null
          ? `<span class="chart-legend-item chart-legend-drill">${MESES_G[mOpen]}:</span>${drillItems.map(it => `<span class="chart-legend-item"><span class="chart-legend-sw" style="background:${it.color}"></span>${esc(it.label)}</span>`).join('')}<span class="chart-legend-item"><span class="chart-legend-tick"></span>meta por elemento</span>`
          : (num !== undefined && mcon.length ? '<span class="chart-legend-hint">Clic en un mes para desglosarlo</span>' : '')}
      </div>`;
      const svgAttrs = num !== undefined
        ? `role="group" aria-label="Gráfica mensual; cada mes se puede desglosar por elemento"`
        : `aria-hidden="true"`;
      return `${leyenda}<div class="wig-track-scroll"><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="wig-bar-svg-grupo" ${svgAttrs}>
        ${banda}${grid}${metaLine}${barras}${highlight}${valores}
        <line x1="${PL}" y1="${baseY}" x2="${(W - PR).toFixed(1)}" y2="${baseY}" stroke="rgba(5,23,46,.15)" stroke-width="1"/>
        ${metaLbl}
        ${meses}${hits}${drillTop}
      </svg></div>`;
    }

    // Modo normal: apilada clásica (leyenda dentro del SVG, H=150).
    const W = 360, H = 150, PL = 8, PR = 8, TOP = 26, BOT = 42;
    const baseY = H - BOT, usable = baseY - TOP;
    let vmax = metaTotal;
    mcon.forEach(m => { vmax = Math.max(vmax, totalMes(m)); });
    vmax = Math.max(vmax, 1);
    const hY = v => (v / vmax) * usable;
    const slot = (W - PL - PR) / Math.max(mcon.length, 1);
    const barW = Math.min(slot * 0.58, 46);
    const bxAt = i => PL + slot * i + (slot - barW) / 2;
    const cxAt = i => PL + slot * i + slot / 2;
    let barras = '', valores = '', meses = '', highlight = '';
    mcon.forEach((m, i) => {
      const cx = cxAt(i);
      meses += `<text x="${cx.toFixed(1)}" y="${(baseY + 14).toFixed(1)}" font-size="9" fill="#666" text-anchor="middle">${MESES_G[m]}</text>`;
      const bx = bxAt(i);
      let cursorY = baseY, total = 0;
      info.forEach(it => {
        if (!it.cd[m]) return;
        const val = getWigVal(it.cd[m], it.w.id);
        total += val;
        const sh = hY(val);
        cursorY -= sh;
        const uni = (it.w.uni || '').trim();
        const tip = `${MESES_G[m]} · ${it.w.label}: ${fmt(val)}${uni ? ' ' + uni : ''}`;
        barras += `<rect x="${bx.toFixed(1)}" y="${cursorY.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(sh, 0.5).toFixed(1)}" rx="1.5" fill="${it.color}"><title>${esc(tip)}</title></rect>`;
      });
      const topY = cursorY;
      valores += `<text x="${cx.toFixed(1)}" y="${(topY - 3).toFixed(1)}" font-size="8.5" font-weight="800" fill="var(--ink)" text-anchor="middle">${fmt(total)}</text>`;
      if (m === mesActual) {
        highlight += `<rect x="${(bx - 2).toFixed(1)}" y="${TOP.toFixed(1)}" width="${(barW + 4).toFixed(1)}" height="${(baseY - TOP).toFixed(1)}" rx="3" fill="none" stroke="var(--navy)" stroke-width="1" stroke-dasharray="2 2"/>`;
      }
    });
    const metaY = baseY - hY(metaTotal);
    const metaLine = `<line x1="${PL}" y1="${metaY.toFixed(1)}" x2="${W - PR}" y2="${metaY.toFixed(1)}" stroke="var(--cta)" stroke-width="1.2" stroke-dasharray="5 3"/>`;
    let leyenda = '';
    info.forEach((it, i) => {
      const lx = PL + i * 92;
      leyenda += `<rect x="${lx}" y="4" width="9" height="9" rx="2" fill="${it.color}"/><text x="${lx + 12}" y="12" font-size="8.5" fill="var(--ink)">${esc(it.w.label)}</text>`;
    });
    return `<svg viewBox="0 0 ${W} ${H}" class="wig-bar-svg" aria-hidden="true">
      ${leyenda}${metaLine}${barras}${highlight}${valores}
      <line x1="${PL}" y1="${baseY}" x2="${W - PR}" y2="${baseY}" stroke="rgba(5,23,46,.15)" stroke-width="1"/>
      <text x="${W - PR}" y="${(metaY - 3).toFixed(1)}" font-size="8" font-weight="700" fill="var(--cta)" text-anchor="end">meta ${fmt(metaTotal)}</text>
      ${meses}
    </svg>`;
  }

  function mciBloque(num, tit, ws) {
    const barras = ws.filter(w => w.rol !== 'banner');
    const bannerEl = ws.find(w => w.rol === 'banner');
    // Tipo de gráfica: explícito en ST.mciCfg[num].tipo; si falta se infiere
    // ('agrupada' si toda barra está en %, si no 'apilada').
    const cfg = ST.mciCfg?.[num];
    const tipoDefault = barras.every(w => (w.uni || '').trim() === '%') ? 'agrupada' : 'apilada';
    // Se dibuja gráfica de conjunto cuando hay tipo explícito o varias barras;
    // MCIs de un solo elemento sin tipo caen al detalle por elemento (fallback).
    if (barras.length && (cfg?.tipo || barras.length > 1)) {
      const tipo = cfg?.tipo || tipoDefault;
      // El banner usa el helper compartido del modelo (no reinventar la media).
      const avgB = (typeof bannerAvgMCI === 'function') ? bannerAvgMCI(num, ws) : null;
      const colorUnica = cfg?.colorUnica || PALETA_GRUPO[(num - 1) % PALETA_GRUPO.length];
      const chart = tipo === 'apilada'
        ? wigBarrasApilada(barras, (cfg?.metaLinea ?? 550), cfg?.barraUnica, colorUnica, num)
        : wigBarrasMesGrupo(barras, (cfg?.metaLinea ?? 70), bannerEl, cfg?.barraUnica, colorUnica, num);
      return `<div class="mci-block">
        ${mciBannerHTML(num, tit, avgB, resumenMCI(num, ws))}
        <div class="wig-pair"><div class="wrow">
          <div class="wig-track">${chart}</div>
        </div></div>
      </div>`;
    }
    const rows = ws.map(w => {
      const conDatos = wigTieneDatos(w.id);
      const a   = getWigVal(sem, w.id);
      return `<div class="wig-pair">
        <div class="wrow">
          <span class="wnombre">${esc(w.label)}</span>
          <div class="wig-val-row">
            <span class="wactual">${conDatos ? a + esc(w.uni) : '—'}</span><span class="wmeta">→ meta ${w.meta}${esc(w.uni)}</span>${conDatos ? '' : '<span class="wmeta" style="font-style:italic">sin datos — no cuenta en semáforos</span>'}
          </div>
          <div class="wig-track">${wigBarrasMes(w)}</div>
          <div class="wfoot"><span>inicio: ${w.inicio}${esc(w.uni)}</span><span>${esc(w.sub || '')}</span></div>
        </div>
      </div>`;
    }).join('');
    // Promedio del bloque: solo elementos con datos capturados
    const avgs = ws.filter(w => wigTieneDatos(w.id)).map(w => {
      const a = getWigVal(sem, w.id);
      return Math.min(100, Math.max(0, Math.round(a / w.meta * 100)));
    });
    const avg = avgs.length ? Math.round(avgs.reduce((a, b) => a + b, 0) / avgs.length) : null;
    const bc  = avg === null ? 'by' : avg >= 100 ? 'bg' : avg >= 50 ? 'by' : 'br';
    const et  = avg === null ? 'Sin datos' : avg >= 100 ? 'Verde' : avg >= 50 ? 'Amarillo' : 'Rojo';

    return `<div class="mci-block">
      ${mciBannerHTML(num, tit, avg, resumenMCI(num, ws))}${rows}
    </div>`;
  }
  const mciNums = [...new Set(ST.wigs.map(w => w.mci))].sort((a,b) => a-b);
  const divMCI = `<div class="divisor" style="grid-column:1/-1">
    <div class="divisor-line"></div>
    <div class="divisor-pill">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <rect x="2" y="3" width="20" height="14" rx="2" ry="2"/>
        <line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>
      </svg>MCIs generales
    </div>
    <div class="divisor-line rev"></div>
  </div>`;
  document.getElementById('twigs').innerHTML =
    divMCI + mciNums.map(n => mciBloque(n, ST.mciTitulos?.[n] || `MCI ${n}`, ST.wigs.filter(w => w.mci === n))).join('');
  scrollDrillsAVista();

  // Predictivas — solo integrantes activos (activo !== false)
  const areas = ST.miembros.filter(m => m.activo !== false);
  const tit2 = 'MCI contributivo y medidas predictivas';
  const div = `<div class="divisor">
    <div class="divisor-line"></div>
    <div class="divisor-pill">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
      </svg>${tit2}
    </div>
    <div class="divisor-line rev"></div>
  </div>`;
  const bl = `<div class="contrib-grid">${areas.map(m => {
    const predScore = predScoreAcum(m);
    const sc  = predScore === null ? '#bbb' : predScore >= 75 ? '#4CAF50' : predScore >= 50 ? '#FFC107' : '#E02500';
    const bgc = predScore === null ? '#f8f8f8' : predScore >= 75 ? '#f0faf2' : predScore >= 50 ? '#fffbf0' : '#fff5f3';
    const R = 28, CX = 34, CY = 34, SW = 7;
    const circ = 2 * Math.PI * R;
    const filled = predScore !== null ? (predScore / 100) * circ : 0;
    const mciTags = mcisDeIntegrante(m).map(n =>
      `<span class="contrib-mci-tag">MCI ${n}</span>`).join('');
    return `<div class="contrib-card" style="background:${bgc};border-color:${sc}40"
        onclick="selectM('${m.id}')"
        tabindex="0" role="button"
        aria-label="Ver perfil de ${esc(m.nombre)}"
        onkeydown="if(event.key==='Enter'||event.key===' '){selectM('${m.id}');event.preventDefault()}"
        title="Ver perfil de ${esc(m.nombre)}">
      <div class="contrib-card-top">
        <div class="contrib-av" style="background:${m.color}">${esc(m.ini)}</div>
        <div class="contrib-info">
          <div class="contrib-name">${esc(m.nombre)}</div>
          <div class="contrib-cargo">${esc(m.cargo)}</div>
          ${mciTags ? `<div class="contrib-tags">${mciTags}</div>` : ''}
        </div>
      </div>
      <div class="contrib-score-row">
        <svg width="68" height="68" viewBox="0 0 68 68" style="flex-shrink:0">
          <circle cx="${CX}" cy="${CY}" r="${R}" fill="none" stroke="#e8e8e8" stroke-width="${SW}"/>
          <circle cx="${CX}" cy="${CY}" r="${R}" fill="none" stroke="${sc}" stroke-width="${SW}"
            stroke-dasharray="${filled.toFixed(1)} ${circ.toFixed(1)}" stroke-linecap="round"
            transform="rotate(-90 ${CX} ${CY})"/>
          <text x="${CX}" y="${CY + 4}" text-anchor="middle" fill="${sc}"
            font-size="11" font-weight="800" font-family="Lato,sans-serif">${predScore !== null ? predScore+'%' : '—'}</text>
        </svg>
        <div class="contrib-score-info">
          <div class="contrib-score-lbl">MCI Contributivo</div>
          <div class="contrib-score-num" style="color:${sc}">${predScore !== null ? predScore+'%' : 'Sin datos'}</div>
          <div class="contrib-score-sub">${(() => { const cs = m.contributivos || []; if (!cs.length) return 'Sin MCI contributivo'; if (cs.length > 1) return `${cs.length} MCI contributivos`; const nm = cs[0].nombre || ''; return esc(nm.length > 60 ? nm.slice(0,59)+'…' : nm); })()}</div>
        </div>
      </div>
    </div>`;
  }).join('')}</div>`;
  document.getElementById('tpreds').innerHTML = div + bl;
}

function updWIG(id, v) {
  if (!canEdit()) { toast('Sin permisos'); return; }
  if (!v && v !== 0) return;
  const s = getSem(sem);
  s.wigs[id] = parseFloat(v);
  if (!s.wigsExplicit) s.wigsExplicit = {};
  s.wigsExplicit[id] = true;
  renderTablero();
  guardarSemana(sem);
}

function updPred(id, v) {
  if (!canEdit()) { toast('Sin permisos'); return; }
  if (!v && v !== 0) return;
  getSem(sem).preds[id] = parseFloat(v);
  renderTablero();
  if (pagina === 'perfil') renderPerfil();
  guardarSemana(sem);
}

