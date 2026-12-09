// ── Núcleo: orquestador, sidebar, helpers y utilidades UI — extraído de render.js (v2.3) ──

// ── Orquestador ───────────────────────────────────────────────────────────
function renderAll() {
  actualizarStepperSemana();
  renderSidebar();
  if (pagina === 'tablero')      renderTablero();
  if (pagina === 'compromisos')  renderCompromisos();
  if (pagina === 'scores')       renderScores();
  if (pagina === 'admin')        renderAdmin();
  if (pagina === 'perfil')       renderPerfil();
}

// ── Stepper de semana (indicador + controles) ─────────────────────────────
// Número de semana grande + rango de fechas; marca "actual" cuando coincide con
// la semana de calendario en curso y deshabilita las flechas en los extremos.
function actualizarStepperSemana() {
  const cur = semanaActual();
  const num = document.getElementById('wk-num');
  const rng = document.getElementById('wk-range');
  const live = document.getElementById('wk-live');
  const prev = document.getElementById('wk-prev');
  const next = document.getElementById('wk-next');
  const step = document.getElementById('week-stepper');
  const hoy = document.getElementById('btn-sem-hoy');
  const esActual = sem === cur;
  if (num) num.textContent = 'Sem ' + sem;
  if (rng) rng.textContent = SEMANAS[sem] || '';
  if (live) live.hidden = !esActual;
  if (step) step.classList.toggle('is-actual', esActual);
  if (prev) prev.disabled = sem <= 1;
  if (next) next.disabled = sem >= TOTAL_SEM;
  if (hoy) hoy.disabled = esActual;
}

// ── Promedio del banner por MCI ───────────────────────────────────────────
// Devuelve { avg, raw, uni }. `avg` es 0..100 o null (progreso hacia la meta;
// ≥100 = meta alcanzada) y define SOLO el color del semáforo. `raw` es el
// valor capturado tal cual (sin transformar) — lo que se muestra en el número
// grande del banner cuando el elemento fuente ya es un porcentaje (ej. el %
// global de conservación): se alimenta directamente desde Administración y
// cada captura REEMPLAZA a la anterior (no se acumula ni promedia).
// 1) Si algún elemento con rol 'banner' tiene datos, usa ese.
// 2) Si no, según el tipo de gráfica del MCI:
//    - 'agrupada' (porcentajes): PROMEDIO del progreso de cada barra
//      (valor/meta·100). No se pueden sumar porcentajes.
//    - 'apilada' (conteos): SUMA de las barras / metaLinea del MCI.
// Sin datos → { avg:null, raw:null, uni:null }.
function bannerAvgMCI(n, ws) {
  const clamp = v => Math.min(100, Math.max(0, Math.round(v)));
  const banner = (ws || []).find(e => e.rol === 'banner' && wigTieneDatos(e.id));
  if (banner) {
    const raw = getWigVal(sem, banner.id);
    const avg = clamp(raw / (banner.meta || 100) * 100);
    const esPct = (banner.uni || '').trim() === '%';
    return esPct ? { avg, raw, uni: banner.uni } : { avg, raw: null, uni: null };
  }
  const bars = (ws || []).filter(e => e.rol !== 'banner' && wigTieneDatos(e.id));
  if (!bars.length) return { avg: null, raw: null, uni: null };
  const tipo = ST.mciCfg?.[n]?.tipo;
  if (tipo === 'apilada') {
    const sum = bars.reduce((a, b) => a + getWigVal(sem, b.id), 0);
    const metaLinea = ST.mciCfg?.[n]?.metaLinea || 100;
    return { avg: clamp(sum / metaLinea * 100), raw: null, uni: null };
  }
  // 'agrupada' (o default): promedio del progreso de cada barra hacia su meta.
  const prog = bars.map(b => getWigVal(sem, b.id) / (b.meta || 100) * 100);
  return { avg: clamp(prog.reduce((a, b) => a + b, 0) / prog.length), raw: null, uni: null };
}

// ── Resumen "Actual / Meta" de un MCI general (formato 4DX) ───────────────
// Devuelve { actual, base, meta, uni } en la MISMA unidad del MCI, para el
// banner ("ACTUAL" + "De [base] a [meta] para el [fecha]"). No decide colores:
// el semáforo sigue saliendo de bannerAvgMCI.
// 1) Elemento con rol 'banner' y datos → su valor, su inicio y su meta.
// 2) 'apilada' (conteos) → suma de las barras; meta = metaLinea del MCI o,
//    si falta, la suma de las metas de las barras.
// 3) 'agrupada' / default (porcentajes) → promedio de valores, inicios y metas.
// `actual` es null si ningún elemento tiene datos capturados.
function resumenMCI(n, ws) {
  ws = ws || [];
  const cfg = ST.mciCfg?.[n] || {};
  const banner = ws.find(e => e.rol === 'banner' && wigTieneDatos(e.id))
              || ws.find(e => e.rol === 'banner');
  const bars = ws.filter(e => e.rol !== 'banner');
  const suma = (arr, f) => arr.reduce((a, e) => a + (Number(f(e)) || 0), 0);
  const prom = (arr, f) => arr.length ? suma(arr, f) / arr.length : 0;
  let r;
  if (banner) {
    r = { actual: wigTieneDatos(banner.id) ? getWigVal(sem, banner.id) : null,
          base: banner.inicio, meta: banner.meta, uni: banner.uni };
  } else if (!bars.length) {
    return { actual: null, base: null, meta: null, uni: '' };
  } else {
    const tipo = cfg.tipo || (bars.every(w => (w.uni || '').trim() === '%') ? 'agrupada' : 'apilada');
    const conDatos = bars.filter(w => wigTieneDatos(w.id));
    if (tipo === 'apilada') {
      r = { actual: conDatos.length ? suma(conDatos, w => getWigVal(sem, w.id)) : null,
            base: suma(bars, w => w.inicio),
            meta: cfg.metaLinea || suma(bars, w => w.meta), uni: bars[0].uni };
    } else {
      r = { actual: conDatos.length ? prom(conDatos, w => getWigVal(sem, w.id)) : null,
            base: prom(bars, w => w.inicio),
            meta: cfg.metaLinea || prom(bars, w => w.meta), uni: bars[0].uni };
    }
  }
  // Línea base explícita del MCI (Administración) tiene prioridad.
  if (cfg.base !== undefined && cfg.base !== null && cfg.base !== '') r.base = Number(cfg.base);
  r.uni = (r.uni || '').trim();
  return r;
}

// Número + unidad: "75%" pegado; cualquier otra unidad con espacio ("550 claves").
function fmtUni(v, uni) {
  if (v === null || v === undefined || isNaN(v)) return '—';
  const n = (Math.round(Number(v) * 10) / 10).toLocaleString('es-MX');
  uni = (uni || '').trim();
  return uni === '%' ? n + '%' : (uni ? n + ' ' + uni : n);
}

// Fecha ISO (AAAA-MM-DD) → "31-dic-2026". Vacía o inválida → ''.
function fmtFechaCorta(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return '';
  const MES = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
  return `${parseInt(m[3])}-${MES[parseInt(m[2]) - 1]}-${m[1]}`;
}

// Línea de meta bajo el nombre del MCI. Texto libre de Administración si
// existe; si no, la fórmula 4DX "De [base] a [meta] para el [fecha]"
// (sin "para el …" cuando no hay fecha límite capturada).
function textoMetaMCI(n, res) {
  const cfg = ST.mciCfg?.[n] || {};
  if ((cfg.textoMeta || '').trim()) return cfg.textoMeta.trim();
  if (res.meta === null || res.meta === undefined) return '';
  const f = fmtFechaCorta(cfg.fechaLimite);
  // "%" se repite en ambos extremos ("De 0% a 75%"); otras unidades solo al
  // final ("De 0 a 550 claves").
  const desde = res.uni === '%' ? fmtUni(res.base || 0, '%') : fmtUni(res.base || 0, '');
  return `De ${desde} a ${fmtUni(res.meta, res.uni)}${f ? ' para el ' + f : ''}`;
}

// ── Sidebar ────────────────────────────────────────────────────────────────
function renderSidebar() {
  const s = getSem(sem), cs = s.comps || [];
  document.getElementById('sb-members').innerHTML = ST.miembros.filter(m => m.activo !== false).map(m => {
    // Match por primer apellido para tolerar "Zvi Mitrani" vs "Zvi" en compromisos legacy
    const mine = cs.filter(c => c.lider.split(' ')[0] === m.nombre.split(' ')[0]);
    const pct  = mine.length ? Math.round(mine.filter(c => c.done).length / mine.length * 100) : null;
    const dc   = pct === null ? 'dy' : pct >= 100 ? 'dg' : pct >= 50 ? 'dy' : 'dr';
    const isA  = mActivo === m.id;
    const dcLabel = pct === null ? 'Sin datos' : pct >= 100 ? 'Verde' : pct >= 50 ? 'Amarillo' : 'Rojo';
    return `<div class="mcard${isA ? ' active' : ''}" id="card-${m.id}"
      onclick="selectM('${m.id}')"
      tabindex="0" role="button"
      aria-label="${esc(m.nombre)}, ${esc(m.cargo.split('·')[0].trim())}${isA ? ', seleccionado' : ''}"
      onkeydown="if(event.key==='Enter'||event.key===' '){selectM('${m.id}');event.preventDefault()}">
      <div class="mav" style="background:${m.color}">${esc(m.ini)}</div>
      <div class="minfo">
        <div class="mname">${esc(m.nombre.split(' ').slice(0, 2).join(' '))}</div>
        <div class="mcargo">${esc(m.cargo.split('·')[0].trim())}</div>
      </div>
      <div style="display:flex;flex-direction:column;align-items:flex-end;gap:3px">
        ${pct !== null ? `<span style="font-size:12px;font-weight:800;color:#fff">${pct}%</span>` : ''}
        <div class="mdot ${dc}" aria-label="${dcLabel}" title="${dcLabel}"></div>
      </div>
    </div>`;
  }).join('');
  if (mActivo === 'todos') document.getElementById('card-todos')?.classList.add('active');
}

// ── Valor acumulativo de una predictiva (suma de todas las semanas) ────────
function predAcumVal(predId) {
  return Object.values(ST.semanas || {}).reduce(function(total, s) {
    var v = parseFloat(s.preds && s.preds[predId]);
    return total + (isNaN(v) || v <= 0 ? 0 : v);
  }, 0);
}

// Último valor semanal capturado de una medida predictiva hasta la semana n
// (calco de getWigVal en state.js, pero sin valor de respaldo "inicio" — los
// preds no tienen ese campo).
function getPredVal(n, predId) {
  for (let i = n; i >= 1; i--) {
    const s = ST.semanas[i];
    if (s && s.preds && s.preds[predId] !== undefined) return s.preds[predId];
  }
  return undefined;
}

// Valor de una medida predictiva "a fecha" de un mes dado (0-11), acotado por
// la semana `sem` vigente (mismo criterio que wigBarrasMes en render-tablero.js).
function predMesVal(predId, mes) {
  const lastWk = ULTIMA_SEM_MES[mes];
  const hasta = lastWk ? Math.min(lastWk, sem) : 0;
  return hasta < 1 ? undefined : getPredVal(hasta, predId);
}

// ── Captura semanal por gerencia (dashboards tipo 'renovacion') ────────────
// Mismo criterio que getWigVal/getPredVal: hereda hacia atrás el último valor
// capturado — nunca se acumula, cada captura semanal SUSTITUYE a la anterior.
// `field` es 'base' o 'pct'. Sin captura previa → undefined (a diferencia de
// los WIGs, una gerencia nueva no tiene "inicio" de respaldo).
function getRenovVal(n, gerId, field) {
  for (let i = n; i >= 1; i--) {
    const s = ST.semanas[i];
    const v = s && s.renov && s.renov[gerId] && s.renov[gerId][field];
    if (v !== undefined) return v;
  }
  return undefined;
}

// Valor de una gerencia "a fecha" de un mes dado (0-11), acotado por la
// semana `sem` vigente (mismo criterio que predMesVal).
function renovGerVal(gerId, mes, field) {
  const lastWk = ULTIMA_SEM_MES[mes];
  const hasta = lastWk ? Math.min(lastWk, sem) : 0;
  return hasta < 1 ? undefined : getRenovVal(hasta, gerId, field);
}

// ── Score de UN MCI contributivo ──────────────────────────────────────────
// Promedio de los % de sus medidas (cada una: valor actual manual vs meta).
// Ignora medidas sin valor; null si ninguna tiene.
function contribScoreAcum(c) {
  const preds = (c && c.preds) || [];
  const pcts = preds.map(p => {
    const a = p.semanal === true
      ? parseFloat(predMesVal(p.id, MES_DE_SEM[sem]))
      : parseFloat(p.actual);
    if (isNaN(a) || a <= 0) return null;
    return Math.min(100, Math.round(a / p.meta * 100));
  }).filter(x => x !== null);
  return pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : null;
}

// ── Score de un contributivo (normal o tipo dashboard) ─────────────────────
// Renovación (tipo 'renovacion'): % 1er recibo global ponderado por base sobre
// los meses maduros. Normal: promedio de sus medidas (contribScoreAcum).
function contribScore(c) {
  if (c && c.tipo === 'renovacion' && c.dash) {
    return renovView(c.dash, 'todos').pct;
  }
  if (c && c.tipo === 'clavesagente' && c.claves) {
    const acum = (c.claves.meses || []).reduce((a, m) => a + (m.total || 0), 0);
    const tot = c.claves.metaTotal || 0;
    return tot ? Math.round(acum / tot * 100 * 10) / 10 : null;   // % hacia la meta anual
  }
  if (c && c.tipo === 'clavesvend') {
    // Claves de vendedores: acumulado de conteos semanales (≤ sem) vs metaTotal.
    return Math.min(100, Math.max(0, Math.round(
      clavesVendAcum(c, sem) / (c.clavesvend.metaTotal || 1) * 100)));
  }
  if (c && c.tipo === 'nps' && c.nps) {
    // NPS: % de la meta de NPS alcanzado con el acumulado hasta la semana `sem`.
    const t = npsTotal(c, sem);
    if (t.resp === 0) return null;
    return Math.min(100, Math.max(0, Math.round(t.nps / (c.nps.metaNps || 70) * 100)));
  }
  if (c && c.tipo === 'cps') {
    // Click Performance: avance de la meta del mes (mes de la semana `sem`).
    const v = cpsInicio(c, MES_DE_SEM[sem]);
    return (v && v.cumpl !== null) ? Math.min(100, Math.round(v.cumpl)) : null;
  }
  return contribScoreAcum(c);
}

// ── Click Performance (tipo 'cps', ej. Nataly) ─────────────────────────────
// El perfil embebe el Inicio del proyecto Click Performance (otro servidor,
// mismo equipo, puerto c.cps.puerto) y el banner refleja su tarjeta de
// cabecera. Los datos llegan vía /api/cps-inicio (proxy del server.py) y se
// guardan aquí; cpsInicio() replica las fórmulas de dash.js del CPS.
const CPS_DATA = {};       // { [puerto]: { capturas, metaMensual, uVerde, uAmarillo } | { error } }
const _cpsTs = {};         // { [puerto]: ms del último fetch }

function cpsPuerto(c) { return (c && c.cps && c.cps.puerto) || 8010; }

async function cpsCargar(puerto, forzar) {
  const ahora = Date.now();
  if (!forzar && _cpsTs[puerto] && ahora - _cpsTs[puerto] < 60000) return;
  _cpsTs[puerto] = ahora;
  let d;
  try {
    const res = await fetch('/api/cps-inicio?puerto=' + encodeURIComponent(puerto));
    d = res.ok ? await res.json() : { error: true };
  } catch (_) { d = { error: true }; }
  const antes = JSON.stringify(CPS_DATA[puerto] || null);
  CPS_DATA[puerto] = d;
  if (JSON.stringify(d) !== antes) renderAll();
}

// Carga los datos de todos los contributivos tipo 'cps' (en segundo plano).
function cpsCargarTodos(forzar) {
  const puertos = new Set();
  (ST.miembros || []).forEach(m => (m.contributivos || []).forEach(c => {
    if (c.tipo === 'cps') puertos.add(cpsPuerto(c));
  }));
  puertos.forEach(p => cpsCargar(p, forzar));
}

// Valores de la tarjeta de cabecera del Inicio para el mes `mes` (0-11).
// null = sin datos del CPS (no disponible o aún cargando).
function cpsInicio(c, mes) {
  const d = CPS_DATA[cpsPuerto(c)];
  if (!d || d.error) return null;
  const cap = (d.capturas || [])[mes] || {};
  const nulo = v => v === null || v === undefined;
  const meta = !nulo(cap.meta) ? cap.meta : (nulo(d.metaMensual) ? null : d.metaMensual);   // metaDe()
  const real = nulo(cap.confirmados) ? null : cap.confirmados;
  const cumpl = (meta === null || real === null || !meta) ? null : real / meta * 100;           // div()
  const uV = nulo(d.uVerde) ? 90 : d.uVerde;
  const uA = nulo(d.uAmarillo) ? 50 : d.uAmarillo;
  const estado = cumpl === null ? null : cumpl >= uV ? 'gana' : cumpl >= uA ? 'camino' : 'pierde';
  return { mes, meta, real, faltan: (meta === null || real === null) ? null : Math.max(0, meta - real), cumpl, estado };
}

// ── Claves de vendedores (tipo 'clavesvend') ───────────────────────────────
// Suma de conteos por estado de UNA semana (Sem n). 0 si no hay payload.
function clavesVendSemana(c, n) {
  const sems = c && c.clavesvend && c.clavesvend.semanas;
  if (!sems) return 0;
  const wk = sems[n];
  if (!wk) return 0;
  return Object.values(wk).reduce((a, v) => a + (parseFloat(v) || 0), 0);
}

// Acumulado hasta la semana `hasta` (inclusive): suma todas las semanas con
// clave ≤ hasta. Respeta el navegador de semanas (KPI + score).
function clavesVendAcum(c, hasta) {
  const sems = c && c.clavesvend && c.clavesvend.semanas;
  if (!sems) return 0;
  return Object.keys(sems).reduce((tot, k) => {
    return (parseInt(k, 10) <= hasta) ? tot + clavesVendSemana(c, k) : tot;
  }, 0);
}

// ── NPS (tipo 'nps') ───────────────────────────────────────────────────────
// Payload: c.nps = { metaNps, metaPart, semanas:{ [n]:{ base, p, pa, d } } }.
// Conteos por semana (no acumulados, no heredados). Los agregados SUMAN p/pa/d
// y recalculan el NPS (nunca se promedian NPS semanales).
function npsCalc(o) {
  const x = o || {};
  const base = parseInt(x.base, 10) || 0;
  const p    = parseInt(x.p, 10)    || 0;
  const pa   = parseInt(x.pa, 10)   || 0;
  const d    = parseInt(x.d, 10)    || 0;
  const resp = p + pa + d;
  return {
    base, p, pa, d, resp,
    nps:  resp ? Math.round((p - d) / resp * 100) : null,
    part: base ? Math.round(resp / base * 100) : null,
  };
}

// Semanas capturadas con n ≤ hasta y al menos una respuesta, ascendente.
function npsSemanas(c, hasta) {
  const sems = c && c.nps && c.nps.semanas;
  if (!sems) return [];
  return Object.keys(sems)
    .map(k => parseInt(k, 10))
    .filter(n => !isNaN(n) && n <= hasta)
    .sort((a, b) => a - b)
    .map(n => Object.assign({ n, mes: MES_DE_SEM[n] }, npsCalc(sems[n])))
    .filter(w => w.resp > 0);
}

// Suma p/pa/d de un arreglo de semanas; base = la de la última semana.
function npsSuma(arr) {
  const a = arr || [];
  if (!a.length) return npsCalc({});
  const s = a.reduce((t, w) => ({ p: t.p + (w.p || 0), pa: t.pa + (w.pa || 0), d: t.d + (w.d || 0) }),
    { p: 0, pa: 0, d: 0 });
  s.base = a[a.length - 1].base || 0;
  return npsCalc(s);
}

// Agregado por mes (solo meses con ≥1 semana), ascendente.
function npsMeses(c, hasta) {
  const porMes = {};
  npsSemanas(c, hasta).forEach(w => { (porMes[w.mes] = porMes[w.mes] || []).push(w); });
  return Object.keys(porMes)
    .map(k => parseInt(k, 10))
    .sort((a, b) => a - b)
    .map(mes => Object.assign({ mes, semanas: porMes[mes] }, npsSuma(porMes[mes])));
}

// Total acumulado hasta la semana `hasta`.
function npsTotal(c, hasta) {
  return npsSuma(npsSemanas(c, hasta));
}

// Evolución semanal: NPS de la semana + NPS acumulado corrido + cierre de mes.
function npsEvolucion(c, hasta) {
  const ws = npsSemanas(c, hasta);
  let p = 0, pa = 0, d = 0;
  return ws.map((w, i) => {
    p += w.p; pa += w.pa; d += w.d;
    return {
      n: w.n, mes: w.mes, nps: w.nps,
      acum: npsCalc({ p, pa, d }).nps,
      cierreMes: (i === ws.length - 1) || ws[i + 1].mes !== w.mes,
    };
  });
}

// Mes (0-11) que muestra "Semanas del mes": el de la última semana con datos.
function npsMesVista(c, hasta) {
  const ws = npsSemanas(c, hasta);
  return ws.length ? ws[ws.length - 1].mes : null;
}

// ── Score del INTEGRANTE ────────────────────────────────────────────────────
// Promedio simple de los scores de sus contributivos con datos (ignora null).
function predScoreAcum(m) {
  const scores = (m.contributivos || [])
    .map(c => contribScore(c))
    .filter(x => x !== null);
  return scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length * 10) / 10 : null;
}


// ── Utilidades UI ──────────────────────────────────────────────────────────
function closeModal(id) {
  const mov = document.getElementById(id);
  if (!mov) return;
  mov.classList.remove('open');
  // Resetear posición de arrastre para que vuelva a centrarse la próxima vez
  const modal = mov.querySelector('.modal');
  if (modal) { modal.style.position = ''; modal.style.left = ''; modal.style.top = ''; modal.style.margin = ''; }
}

// Convierte el h3 de cada .modal en handle de arrastre. Idempotente (no duplica listeners).
function setupDraggable() {
  document.querySelectorAll('.modal').forEach(modal => {
    const h = modal.querySelector('h3');
    if (!h || h.dataset.drag) return;
    h.dataset.drag = '1';
    h.style.cursor = 'move';
    h.style.userSelect = 'none';
    h.addEventListener('mousedown', e => {
      const r  = modal.getBoundingClientRect();
      modal.style.position = 'fixed';
      modal.style.margin   = '0';
      modal.style.left     = r.left + 'px';
      modal.style.top      = r.top  + 'px';
      const ox = e.clientX - r.left;
      const oy = e.clientY - r.top;
      const move = e => {
        modal.style.left = Math.max(0, Math.min(e.clientX - ox, innerWidth  - modal.offsetWidth))  + 'px';
        modal.style.top  = Math.max(0, Math.min(e.clientY - oy, innerHeight - modal.offsetHeight)) + 'px';
      };
      const up = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); };
      document.addEventListener('mousemove', move);
      document.addEventListener('mouseup', up);
      e.preventDefault();
    });
  });
}

// Notificación efímera. tipo: 'ok' (default) | 'error' | 'warn' | 'info'.
let _toastTimer = null;
function toast(msg, tipo = 'ok') {
  const el = document.getElementById('tst');
  el.textContent = msg;
  el.className = 'toast toast-' + tipo;          // reinicia variante
  // reflow para reiniciar la animación si hay toasts consecutivos
  void el.offsetWidth;
  el.classList.add('show');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => el.classList.remove('show'),
                           tipo === 'error' ? 3200 : 2200);
}

// Diálogo de confirmación con estilo de marca (reemplaza al confirm() nativo).
// Devuelve una Promise<boolean>. Usar con await en acciones destructivas.
function confirmar({ titulo = 'Confirmar', mensaje = '', ok = 'Confirmar',
                     cancelar = 'Cancelar', peligro = false } = {}) {
  return new Promise(resolve => {
    const mov = document.createElement('div');
    mov.className = 'mov';
    mov.innerHTML =
      `<div class="modal modal-confirm" role="alertdialog" aria-modal="true">
         <h3>${esc(titulo)}</h3>
         <p class="confirm-msg">${esc(mensaje)}</p>
         <div class="confirm-actions">
           <button type="button" class="bcancel" data-act="cancel">${esc(cancelar)}</button>
           <button type="button" class="${peligro ? 'bdanger' : 'bconfirm'}" data-act="ok">${esc(ok)}</button>
         </div>
       </div>`;
    document.body.appendChild(mov);
    requestAnimationFrame(() => mov.classList.add('open'));   // dispara la animación de entrada

    function onKey(e) { if (e.key === 'Escape') cerrar(false); }
    function cerrar(val) {
      document.removeEventListener('keydown', onKey);
      mov.classList.remove('open');
      setTimeout(() => mov.remove(), 260);   // espera a la transición de salida
      resolve(val);
    }
    mov.addEventListener('click', e => {
      if (e.target === mov) return cerrar(false);            // click fuera = cancelar
      const act = e.target.getAttribute('data-act');
      if (act === 'ok') cerrar(true);
      else if (act === 'cancel') cerrar(false);
    });
    document.addEventListener('keydown', onKey);
    setTimeout(() => mov.querySelector('[data-act="ok"]')?.focus(), 60);
  });
}
