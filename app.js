// ===== Estado global =====
let DATA = null;
let popMap = {};            // "c|y|x" -> población activa
const charts = {};
let occList = [];           // [{isco, desc}]

const state = {
  countries: new Set(),     // países seleccionados
  sexes: new Set(),         // sexos seleccionados
  year: null,               // año único
  substance: null,          // agente único
  levels: new Set(),        // niveles seleccionados
  occ: null,                // ocupación seleccionada (radar)
  tab: "panorama",
  heatmapMode: "agent",     // agent | global | all
  heatmapQuery: "",
  heatmapColor: "count",    // count | intensity
};

const DOMAIN_COLORS = {
  "Químico/Mineral": "#fb7185",
  "Físico": "#38bdf8",
  "Ergonómico": "#fbbf24",
  "Psicosocial": "#a78bfa",
};
const LEVEL_COLORS = { Low: "#34d399", Medium: "#fbbf24", High: "#fb7185", "N/A": "#64748b" };
const LEVEL_ES = { Low: "Bajo", Medium: "Medio", High: "Alto", "N/A": "Sin nivel" };
const LEVEL_RANK = { Low: 1, Medium: 2, High: 3 };       // orden de gravedad
const LEVEL_INTENSITY = { Low: 0.34, Medium: 0.67, High: 1 };
const LEVEL_LETTER = { Low: "B", Medium: "M", High: "A" };
const COUNTRY_PALETTE = { ES: "#22d3ee", DE: "#6366f1", FR: "#a78bfa", IT: "#34d399", UK: "#fb7185" };
const SEX_COLORS = { "1": "#38bdf8", "2": "#f472b6" };
const ALL_LEVELS = ["Low", "Medium", "High", "N/A"];
const GRID = "rgba(255,255,255,.06)";
const TICK = "#94a3b8";

const KPI_ICONS = {
  pop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  exposed: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="5" x2="5" y2="19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/></svg>',
  occ: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>',
  domain: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
};

// ===== Utilidades =====
const fmt = (n) => new Intl.NumberFormat("es-ES").format(Math.round(n));
function fmtShort(n) {
  if (n >= 1e6) return (n / 1e6).toLocaleString("es-ES", { maximumFractionDigits: 1 }) + " M";
  if (n >= 1e3) return (n / 1e3).toLocaleString("es-ES", { maximumFractionDigits: 1 }) + " k";
  return fmt(n);
}
const pct = (x) => x.toLocaleString("es-ES", { maximumFractionDigits: 1 }) + " %";
const subEs = (s) => (DATA.meta.substanceEs[s] || s);
const cName = (c) => (DATA.meta.countryNames[c] || c);

// ===== Carga =====
async function init() {
  const res = await fetch("data.json");
  DATA = await res.json();
  DATA.totalPop.forEach((r) => { popMap[`${r.c}|${r.y}|${r.x}`] = r.n; });

  occList = Object.keys(DATA.meta.isco)
    .map((isco) => ({ isco, desc: DATA.meta.isco[isco] }))
    .sort((a, b) => a.desc.localeCompare(b.desc));

  // Valores por defecto: España como foco principal (mercado español)
  state.countries.add(DATA.meta.countries.includes("ES") ? "ES" : DATA.meta.countries[0]);
  DATA.meta.sexes.forEach((s) => state.sexes.add(s));
  state.year = Math.max(...DATA.meta.years);
  ALL_LEVELS.forEach((l) => state.levels.add(l));
  state.substance = pickDefaultSubstance();

  setChartDefaults();
  buildFilters();
  buildTabs();
  render();
  document.getElementById("loader").classList.add("hide");
}

function pickDefaultSubstance() {
  let best = DATA.meta.substances[0], bestN = -1;
  DATA.meta.substances.forEach((s) => {
    const n = DATA.byLevel.filter((r) => r.s === s).reduce((a, r) => a + r.n, 0);
    if (n > bestN) { bestN = n; best = s; }
  });
  return best;
}

// ===== Filtros =====
function buildFilters() {
  const cc = document.getElementById("countryChips");
  DATA.meta.countries.forEach((c) => {
    cc.appendChild(chip(cName(c), state.countries.has(c), () => toggleSet(state.countries, c, true)));
  });
  const sc = document.getElementById("sexChips");
  DATA.meta.sexes.forEach((s) => {
    sc.appendChild(chip(DATA.meta.sexNames[s], state.sexes.has(s), () => toggleSet(state.sexes, s, true)));
  });

  const years = DATA.meta.years;
  const slider = document.getElementById("yearSlider");
  slider.min = 0; slider.max = years.length - 1; slider.step = 1;
  slider.value = years.indexOf(state.year);
  document.getElementById("yearLabel").textContent = state.year;
  slider.addEventListener("input", () => {
    state.year = years[+slider.value];
    document.getElementById("yearLabel").textContent = state.year;
    render();
  });
  document.getElementById("yearTicks").innerHTML = `<span>${years[0]}</span><span>${years[years.length - 1]}</span>`;

  buildAgentPicker();

  const lc = document.getElementById("levelChips");
  ALL_LEVELS.forEach((l) => {
    const el = chip(LEVEL_ES[l], state.levels.has(l), () => toggleSet(state.levels, l, true));
    lc.appendChild(el);
  });

  document.getElementById("resetBtn").addEventListener("click", resetFilters);

  // Buscador de ocupación (desplegable buscable propio)
  buildOccPicker();
  buildHeatmapControls();
}

function buildHeatmapControls() {
  document.querySelectorAll(".hm-mode-btn").forEach((btn) => {
    if (btn.dataset.bound === "1") return;
    btn.dataset.bound = "1";
    btn.addEventListener("click", () => {
      state.heatmapMode = btn.dataset.hmMode;
      if (state.heatmapMode !== "all") state.heatmapQuery = "";
      renderHeatmap();
      renderRadar();
    });
  });

  document.querySelectorAll(".hm-color-btn").forEach((btn) => {
    if (btn.dataset.bound === "1") return;
    btn.dataset.bound = "1";
    btn.addEventListener("click", () => {
      state.heatmapColor = btn.dataset.hmColor;
      renderHeatmap();
    });
  });

  const search = document.getElementById("heatmapSearch");
  if (search && search.dataset.bound !== "1") {
    search.dataset.bound = "1";
    search.addEventListener("input", () => {
      state.heatmapQuery = search.value;
      state.heatmapMode = "all";
      renderHeatmap();
      renderRadar();
    });
  }
}

// ===== Selector de ocupación (combobox propio) =====
let occActiveIdx = -1;   // índice resaltado en el menú
let occMatches = [];     // resultados visibles actuales
let occBrowsing = false; // true al enfocar (muestra toda la lista para explorar)

// Normaliza para buscar sin distinguir acentos ni mayúsculas
function normTxt(s) {
  return (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}

function occFilter(q) {
  q = normTxt(q);
  if (!q) return occList; // sin texto: lista completa para explorar
  // prioriza coincidencia por código, luego por inicio de nombre, luego subcadena (sin acentos)
  const byCode = occList.filter((o) => o.isco.includes(q));
  const byStart = occList.filter((o) => normTxt(o.desc).startsWith(q));
  const byPart = occList.filter((o) => normTxt(o.desc).includes(q));
  const seen = new Set();
  const out = [];
  for (const o of [...byCode, ...byStart, ...byPart]) {
    if (seen.has(o.isco)) continue;
    seen.add(o.isco); out.push(o);
  }
  return out;
}

function renderOccMenu(q) {
  const menu = document.getElementById("occMenu");
  occMatches = occFilter(q);
  occActiveIdx = -1;
  if (!occMatches.length) {
    menu.innerHTML = `<div class="occ-empty">Sin coincidencias</div>`;
    return;
  }
  menu.innerHTML = occMatches.map((o, i) =>
    `<div class="occ-item${o.isco === state.occ ? " sel" : ""}" role="option" data-idx="${i}" data-isco="${o.isco}">
       <span>${o.desc}</span><span class="occ-code">${o.isco}</span>
     </div>`).join("");
  // desplaza hasta la ocupación seleccionada al explorar
  const sel = menu.querySelector(".occ-item.sel");
  if (sel) sel.scrollIntoView({ block: "center" });
}

function openOccMenu() {
  const picker = document.getElementById("occPicker");
  const menu = document.getElementById("occMenu");
  // al explorar (foco) mostramos todo; al escribir filtramos por el texto
  renderOccMenu(occBrowsing ? "" : document.getElementById("occInput").value);
  menu.hidden = false;
  picker.classList.add("open");
  document.getElementById("occInput").setAttribute("aria-expanded", "true");
}

function closeOccMenu() {
  const picker = document.getElementById("occPicker");
  const menu = document.getElementById("occMenu");
  const input = document.getElementById("occInput");
  menu.hidden = true;
  picker.classList.remove("open");
  input.setAttribute("aria-expanded", "false");
  occBrowsing = false;
  // restaura la etiqueta de la ocupación seleccionada (si el campo quedó vacío o a medias)
  if (state.occ) input.value = DATA.meta.isco[state.occ] || state.occ;
}

function setOccActive(idx) {
  const items = document.querySelectorAll("#occMenu .occ-item");
  if (!items.length) return;
  occActiveIdx = (idx + items.length) % items.length;
  items.forEach((el, i) => el.classList.toggle("active", i === occActiveIdx));
  items[occActiveIdx].scrollIntoView({ block: "nearest" });
}

function buildOccPicker() {
  const input = document.getElementById("occInput");
  const menu = document.getElementById("occMenu");

  // Al enfocar: modo explorar. Limpiamos el campo y mostramos TODA la lista para
  // que cualquier tecla empiece una búsqueda nueva sin concatenar al nombre actual.
  input.addEventListener("focus", () => { occBrowsing = true; input.value = ""; openOccMenu(); });
  // Clic en el input cuando el menú está cerrado: reábrelo en modo explorar.
  input.addEventListener("mousedown", () => {
    if (menu.hidden) { occBrowsing = true; input.value = ""; setTimeout(openOccMenu, 0); }
  });
  input.addEventListener("input", () => { occBrowsing = false; openOccMenu(); });

  input.addEventListener("keydown", (e) => {
    if (menu.hidden && (e.key === "ArrowDown" || e.key === "ArrowUp")) { occBrowsing = true; openOccMenu(); }
    if (e.key === "ArrowDown") { e.preventDefault(); setOccActive(occActiveIdx + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setOccActive(occActiveIdx - 1); }
    else if (e.key === "Enter") {
      e.preventDefault();
      const pick = occActiveIdx >= 0 ? occMatches[occActiveIdx] : occMatches[0];
      if (pick) { setOccupation(pick.isco); closeOccMenu(); input.blur(); }
    } else if (e.key === "Escape") { closeOccMenu(); input.blur(); }
  });

  menu.addEventListener("mousedown", (e) => {
    // mousedown para que el click se procese antes del blur del input
    const item = e.target.closest(".occ-item");
    if (!item) return;
    e.preventDefault();
    setOccupation(item.dataset.isco);
    closeOccMenu();
  });

  document.addEventListener("click", (e) => {
    if (!document.getElementById("occPicker").contains(e.target)) closeOccMenu();
  });

  // Cierre al salir del campo (p. ej. con Tab); el retardo deja que el clic en un
  // ítem se procese antes que el blur.
  input.addEventListener("blur", () => {
    setTimeout(() => {
      if (!document.getElementById("occPicker").contains(document.activeElement)) closeOccMenu();
    }, 120);
  });
}

function setOccupation(code) {
  state.occ = code;
  const inp = document.getElementById("occInput");
  if (inp) inp.value = DATA.meta.isco[code] || code;
  if (state.tab === "combinacion") { renderHeatmap(); renderRadar(); }
}

// ===== Selector de agente (desplegable propio) =====
function buildAgentPicker() {
  const menu = document.getElementById("agentMenu");
  const byDomain = {};
  DATA.meta.substances.forEach((s) => {
    const d = DATA.meta.domains[s] || "Otros";
    (byDomain[d] = byDomain[d] || []).push(s);
  });
  menu.innerHTML = "";
  Object.keys(byDomain).forEach((d) => {
    const lbl = document.createElement("div");
    lbl.className = "agent-group-label"; lbl.textContent = d;
    lbl.style.color = DOMAIN_COLORS[d] || "";
    menu.appendChild(lbl);
    byDomain[d].forEach((s) => {
      const it = document.createElement("div");
      it.className = "agent-item" + (s === state.substance ? " sel" : "");
      it.dataset.sub = s;
      it.innerHTML = `<span class="agent-dot" style="color:${DOMAIN_COLORS[d]};background:${DOMAIN_COLORS[d]}"></span>${subEs(s)}`;
      it.addEventListener("click", () => { setSubstance(s); closeAgentMenu(); });
      menu.appendChild(it);
    });
  });
  menu.hidden = true;

  const trigger = document.getElementById("agentTrigger");
  trigger.onclick = (e) => {
    e.stopPropagation();
    const open = document.getElementById("agentSelect").classList.toggle("open");
    menu.hidden = !open;
    trigger.setAttribute("aria-expanded", String(open));
  };
  document.addEventListener("click", (e) => {
    if (!document.getElementById("agentSelect").contains(e.target)) closeAgentMenu();
  });
  updateAgentTrigger();
}
function closeAgentMenu() {
  document.getElementById("agentSelect").classList.remove("open");
  document.getElementById("agentMenu").hidden = true;
  document.getElementById("agentTrigger").setAttribute("aria-expanded", "false");
}
function updateAgentTrigger() {
  const d = DATA.meta.domains[state.substance] || "Otros";
  document.getElementById("agentLabel").textContent = subEs(state.substance);
  const dot = document.getElementById("agentDot");
  dot.style.background = DOMAIN_COLORS[d]; dot.style.color = DOMAIN_COLORS[d];
  document.querySelectorAll("#agentMenu .agent-item").forEach((it) => {
    it.classList.toggle("sel", it.dataset.sub === state.substance);
  });
}
function setSubstance(s) {
  state.substance = s;
  updateAgentTrigger();
  render();
}

function activateTab(name) {
  state.tab = name;
  document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("active", x.dataset.tab === name));
  document.getElementById("tab-panorama").hidden = name !== "panorama";
  document.getElementById("tab-combinacion").hidden = name !== "combinacion";
  if (location.hash.slice(1) !== name) history.replaceState(null, "", "#" + name);
}
function buildTabs() {
  document.querySelectorAll(".tab").forEach((t) => {
    t.addEventListener("click", () => { activateTab(t.dataset.tab); render(); });
  });
  const initial = location.hash.slice(1);
  activateTab(initial === "combinacion" ? "combinacion" : "panorama");
}

function chip(label, active, onClick) {
  const el = document.createElement("div");
  el.className = "chip" + (active ? " active" : "");
  el.textContent = label;
  el.addEventListener("click", () => { onClick(); el.classList.toggle("active"); });
  return el;
}
function toggleSet(set, val, keepOne) {
  if (set.has(val)) { if (keepOne && set.size === 1) return; set.delete(val); }
  else set.add(val);
  render();
}
function resetFilters() {
  state.countries = new Set(DATA.meta.countries);
  state.sexes = new Set(DATA.meta.sexes);
  state.levels = new Set(ALL_LEVELS);
  state.year = Math.max(...DATA.meta.years);
  state.substance = pickDefaultSubstance();
  document.querySelectorAll(".chips").forEach((c) => (c.innerHTML = ""));
  buildFilters();
  render();
}

// ===== Cálculos =====
function popFor(year, countries, sexes) {
  let p = 0;
  countries.forEach((c) => sexes.forEach((x) => { p += popMap[`${c}|${year}|${x}`] || 0; }));
  return p;
}
function exposedFor(year, countries, sexes, substance, levels) {
  let n = 0;
  for (const r of DATA.byLevel) {
    if (r.y === year && r.s === substance && countries.has(r.c) && sexes.has(r.x) && levels.has(r.l)) n += r.n;
  }
  return n;
}
// Agrega por ocupación: {isco: n} para un agente y filtros dados
function occAgg(year, countries, sexes, substance, levels) {
  const agg = {};
  countries.forEach((c) => sexes.forEach((x) => levels.forEach((l) => {
    const o = DATA.byOcc[`${c}|${year}|${x}|${substance}|${l}`];
    if (o) for (const k in o) agg[k] = (agg[k] || 0) + o[k];
  })));
  return agg;
}
// Exposición de UNA ocupación a UN agente
function occExposure(isco, year, countries, sexes, substance, levels) {
  let n = 0;
  countries.forEach((c) => sexes.forEach((x) => levels.forEach((l) => {
    const o = DATA.byOcc[`${c}|${year}|${x}|${substance}|${l}`];
    if (o && o[isco]) n += o[isco];
  })));
  return n;
}

// ===== Render principal =====
function render() {
  renderKpis();
  renderHeaderMeta();
  updateSubInfo();
  if (state.tab === "panorama") {
    renderCountryChart();
    renderLevelChart();
    renderTrendChart();
    renderSexChart();
    renderSubstanceChart();
  } else {
    renderHeatmap();
    renderRadar();
    renderOccTable();
  }
}

function updateSubInfo() {
  const d = DATA.meta.domains[state.substance] || "Otros";
  const color = DOMAIN_COLORS[d] || "#888";
  document.getElementById("domainHint").innerHTML =
    `Dominio: <span class="domain-badge" style="background:${color}22;color:${color}">${d}</span>`;
  const cList = [...state.countries].map(cName).join(", ");
  document.getElementById("prevSub").textContent = `${subEs(state.substance)} · ${state.year}`;
  document.getElementById("trendSub").textContent = `${subEs(state.substance)} · ${cList}`;
  const heatSub = document.getElementById("heatSub");
  if (heatSub) heatSub.textContent = `${state.year} · ${cList}`;
  const occSub = document.getElementById("occSub");
  if (occSub) occSub.textContent = `${subEs(state.substance)} · ${state.year}`;
}

function renderHeaderMeta() {
  const pop = popFor(state.year, state.countries, state.sexes);
  document.getElementById("headerMeta").innerHTML =
    `<div><span>Año</span><b>${state.year}</b></div>
     <div><span>Población</span><b>${fmtShort(pop)}</b></div>`;
}

function renderKpis() {
  const pop = popFor(state.year, state.countries, state.sexes);
  const exposed = exposedFor(state.year, state.countries, state.sexes, state.substance, state.levels);
  const prev = pop ? (exposed / pop) * 100 : 0;
  const d = DATA.meta.domains[state.substance] || "Otros";
  const agg = occAgg(state.year, state.countries, state.sexes, state.substance, state.levels);
  const occCount = Object.values(agg).filter((v) => v > 0).length;

  const kpis = [
    { label: "Población de referencia", value: fmtShort(pop), sub: `${state.countries.size} país(es) · ${state.year}`, color: "#38bdf8", icon: KPI_ICONS.pop },
    { label: "Trabajadores expuestos", value: fmtShort(exposed), sub: subEs(state.substance), color: DOMAIN_COLORS[d], icon: KPI_ICONS.exposed },
    { label: "Prevalencia", value: pct(prev), sub: "expuestos ÷ población", color: "#34d399", icon: KPI_ICONS.prev },
    { label: "Ocupaciones afectadas", value: fmt(occCount), sub: "con exposición > 0", color: "#fbbf24", icon: KPI_ICONS.occ },
    { label: "Dominio del agente", value: d, sub: subEs(state.substance), color: DOMAIN_COLORS[d], small: true, icon: KPI_ICONS.domain },
  ];
  document.getElementById("kpis").innerHTML = kpis.map((k) => `
    <div class="kpi" style="--accent:${k.color}">
      <div class="kpi-icon">${k.icon}</div>
      <div class="k-label">${k.label}</div>
      <div class="k-value" style="${k.small ? "font-size:19px;" : ""}">${k.value}</div>
      <div class="k-sub">${k.sub}</div>
    </div>`).join("");
}

function setChartDefaults() {
  if (!window.Chart) return;
  Chart.defaults.font.family = '"Manrope", system-ui, sans-serif';
  Chart.defaults.font.weight = 600;
  Chart.defaults.color = TICK;
  Chart.defaults.plugins.tooltip.backgroundColor = "rgba(7,11,22,.95)";
  Chart.defaults.plugins.tooltip.borderColor = "rgba(255,255,255,.12)";
  Chart.defaults.plugins.tooltip.borderWidth = 1;
  Chart.defaults.plugins.tooltip.padding = 11;
  Chart.defaults.plugins.tooltip.cornerRadius = 10;
  Chart.defaults.plugins.tooltip.titleColor = "#fff";
  Chart.defaults.plugins.tooltip.bodyColor = "#cbd5e1";
  Chart.defaults.plugins.tooltip.boxPadding = 5;
}

// Degradado vertical (barras) / horizontal a partir de un color base
function gradient(baseColors, horizontal) {
  return (ctx) => {
    const base = Array.isArray(baseColors) ? baseColors[ctx.dataIndex] : baseColors;
    const { chart } = ctx;
    const area = chart.chartArea;
    if (!area) return base;
    const g = horizontal
      ? chart.ctx.createLinearGradient(area.left, 0, area.right, 0)
      : chart.ctx.createLinearGradient(0, area.bottom, 0, area.top);
    g.addColorStop(0, hexAlpha(base, horizontal ? 0.85 : 0.45));
    g.addColorStop(1, hexAlpha(base, 1));
    return g;
  };
}
function areaFill(color) {
  return (ctx) => {
    const { chart } = ctx; const area = chart.chartArea;
    if (!area) return hexAlpha(color, 0.05);
    const g = chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
    g.addColorStop(0, hexAlpha(color, 0.28));
    g.addColorStop(1, hexAlpha(color, 0.0));
    return g;
  };
}

function makeChart(id, config) {
  const cv = document.getElementById(id);
  if (!cv) return;
  if (charts[id]) charts[id].destroy();
  charts[id] = new Chart(cv, config);
}

// ===== PANORAMA =====
function renderCountryChart() {
  const labels = DATA.meta.countries.map(cName);
  const vals = DATA.meta.countries.map((c) => {
    const pop = popFor(state.year, new Set([c]), state.sexes);
    const exp = exposedFor(state.year, new Set([c]), state.sexes, state.substance, state.levels);
    return pop ? (exp / pop) * 100 : 0;
  });
  const colors = DATA.meta.countries.map((c) => state.countries.has(c) ? (COUNTRY_PALETTE[c] || "#6366f1") : "#334155");
  makeChart("chartCountry", {
    type: "bar",
    data: { labels, datasets: [{ label: "Prevalencia (%)", data: vals, backgroundColor: gradient(colors), borderRadius: 8, maxBarThickness: 64 }] },
    options: {
      maintainAspectRatio: false, responsive: true,
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => " " + pct(c.parsed.y) } } },
      scales: { x: { ticks: { color: TICK }, grid: { display: false } },
                y: { ticks: { color: TICK, callback: (v) => v + "%" }, grid: { color: GRID }, beginAtZero: true } },
    },
  });
}
function renderLevelChart() {
  const present = ALL_LEVELS
    .map((l) => ({ l, v: exposedFor(state.year, state.countries, state.sexes, state.substance, new Set([l])) }))
    .filter((o) => o.v > 0);
  makeChart("chartLevel", {
    type: "doughnut",
    data: { labels: present.map((o) => LEVEL_ES[o.l]),
            datasets: [{ data: present.map((o) => o.v), backgroundColor: present.map((o) => LEVEL_COLORS[o.l]),
              borderColor: "rgba(7,11,22,.9)", borderWidth: 3, hoverOffset: 8, borderRadius: 4 }] },
    options: {
      maintainAspectRatio: false, responsive: true, cutout: "66%",
      plugins: { legend: { position: "bottom", labels: { color: TICK, boxWidth: 10, boxHeight: 10, padding: 14, usePointStyle: true, pointStyle: "circle" } },
                 tooltip: { callbacks: { label: (c) => ` ${c.label}: ${fmtShort(c.parsed)}` } } },
    },
  });
}
function renderTrendChart() {
  const years = DATA.meta.years;
  const single = state.countries.size === 1;
  const datasets = [...state.countries].map((c) => {
    const col = COUNTRY_PALETTE[c] || "#6366f1";
    return {
      label: cName(c),
      data: years.map((y) => {
        const pop = popFor(y, new Set([c]), state.sexes);
        const exp = exposedFor(y, new Set([c]), state.sexes, state.substance, state.levels);
        return pop ? +((exp / pop) * 100).toFixed(2) : null;
      }),
      borderColor: col,
      backgroundColor: single ? areaFill(col) : hexAlpha(col, 0.06),
      fill: single, tension: .38, spanGaps: true, pointRadius: 0, pointHoverRadius: 5,
      pointHoverBackgroundColor: col, pointHoverBorderColor: "#fff", pointHoverBorderWidth: 2,
      borderWidth: 2.5,
    };
  });
  makeChart("chartTrend", {
    type: "line",
    data: { labels: years, datasets },
    options: {
      maintainAspectRatio: false, responsive: true, interaction: { mode: "index", intersect: false },
      plugins: { legend: { position: "bottom", labels: { color: TICK, boxWidth: 10, boxHeight: 10, padding: 14, usePointStyle: true, pointStyle: "circle" } },
                 tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${c.parsed.y == null ? "s/d" : pct(c.parsed.y)}` } } },
      scales: { x: { ticks: { color: TICK }, grid: { display: false } },
                y: { ticks: { color: TICK, callback: (v) => v + "%" }, grid: { color: GRID }, beginAtZero: true } },
    },
  });
}
function renderSexChart() {
  const labels = DATA.meta.sexes.map((s) => DATA.meta.sexNames[s]);
  const vals = DATA.meta.sexes.map((s) => {
    const pop = popFor(state.year, state.countries, new Set([s]));
    const exp = exposedFor(state.year, state.countries, new Set([s]), state.substance, state.levels);
    return pop ? (exp / pop) * 100 : 0;
  });
  const colors = DATA.meta.sexes.map((s) => state.sexes.has(s) ? (SEX_COLORS[s] || "#38bdf8") : "#334155");
  makeChart("chartSex", {
    type: "bar",
    data: { labels, datasets: [{ data: vals, backgroundColor: gradient(colors), borderRadius: 8, maxBarThickness: 80 }] },
    options: {
      maintainAspectRatio: false, responsive: true,
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => " " + pct(c.parsed.y) } } },
      scales: { x: { ticks: { color: TICK }, grid: { display: false } },
                y: { ticks: { color: TICK, callback: (v) => v + "%" }, grid: { color: GRID }, beginAtZero: true } },
    },
  });
}
function renderSubstanceChart() {
  const rows = DATA.meta.substances.map((s) => ({
    s, n: exposedFor(state.year, state.countries, state.sexes, s, state.levels), d: DATA.meta.domains[s] || "Otros",
  })).sort((a, b) => b.n - a.n);
  const baseColors = rows.map((r) => DOMAIN_COLORS[r.d] || "#6366f1");
  makeChart("chartSubstance", {
    type: "bar",
    data: { labels: rows.map((r) => subEs(r.s)),
            datasets: [{ data: rows.map((r) => r.n),
              backgroundColor: gradient(baseColors, true),
              borderColor: rows.map((r) => r.s === state.substance ? "#fff" : "transparent"),
              borderWidth: rows.map((r) => r.s === state.substance ? 1.5 : 0), borderRadius: 7, maxBarThickness: 26 }] },
    options: {
      indexAxis: "y", maintainAspectRatio: false, responsive: true,
      onClick: (e, els) => { if (els.length) setSubstance(rows[els[0].index].s); },
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => ` ${fmt(c.parsed.x)} personas` } } },
      scales: { x: { ticks: { color: TICK, callback: (v) => fmtShort(v) }, grid: { color: GRID }, beginAtZero: true },
                y: { ticks: { color: "#e8edf6", font: { weight: 600 } }, grid: { display: false } } },
    },
  });
}

// Leyenda del mapa de calor, según el modo de color activo
function renderHeatmapLegend() {
  const el = document.getElementById("hmLegend");
  if (!el) return;
  if (state.heatmapColor === "intensity") {
    el.innerHTML =
      `<span><i class="hm-leg" style="background:${hexAlpha(LEVEL_COLORS.High, 0.92)}"></i>A = nivel alto</span>` +
      `<span><i class="hm-leg" style="background:${hexAlpha(LEVEL_COLORS.Medium, 0.89)}"></i>M = nivel medio</span>` +
      `<span><i class="hm-leg" style="background:${hexAlpha(LEVEL_COLORS.Low, 0.56)}"></i>B = nivel bajo</span>` +
      `<span><i class="hm-leg hm-leg-na"></i>s/n = exposición sin nivel de intensidad</span>` +
      `<span><i class="hm-leg hm-leg-empty"></i>Vacío = sin exposición con los filtros actuales</span>`;
  } else {
    el.innerHTML =
      `<span><i class="hm-leg hm-leg-color"></i>Color = nº de trabajadores expuestos (volumen)</span>` +
      `<span><i class="hm-leg hm-leg-na"></i>s/n = exposición sin nivel de intensidad</span>` +
      `<span><i class="hm-leg hm-leg-empty"></i>Vacío = sin exposición con los filtros actuales</span>`;
  }
}

// ===== COMBINACIÓN: heatmap =====
function renderHeatmap() {
  const subs = DATA.meta.substances;
  // exposición por ocupación y agente
  const perSub = {};        // sub -> {isco:n}  (total sobre niveles seleccionados)
  const perSubLevels = {};  // sub -> {isco:{Low,Medium,High,N/A}}
  const total = {};         // isco -> total
  subs.forEach((s) => {
    const agg = {};
    const byLvl = {};
    ALL_LEVELS.forEach((l) => {
      if (!state.levels.has(l)) return;
      const aggL = occAgg(state.year, state.countries, state.sexes, s, new Set([l]));
      for (const isco in aggL) {
        agg[isco] = (agg[isco] || 0) + aggL[isco];
        (byLvl[isco] || (byLvl[isco] = {}))[l] = aggL[isco];
      }
    });
    perSub[s] = agg;
    perSubLevels[s] = byLvl;
    for (const k in agg) total[k] = (total[k] || 0) + agg[k];
  });
  const topAll = Object.keys(total).sort((a, b) => total[b] - total[a]);
  const selectedAgg = perSub[state.substance] || {};
  const topSelected = Object.keys(selectedAgg).sort((a, b) => selectedAgg[b] - selectedAgg[a]);
  const query = normTxt(state.heatmapQuery);
  const allMatching = Object.keys(DATA.meta.isco)
    .filter((isco) => !query || isco.includes(query) || normTxt(DATA.meta.isco[isco]).includes(query))
    .sort((a, b) => (total[b] || 0) - (total[a] || 0));

  let topIscos;
  let modeLabel;
  if (state.heatmapMode === "global") {
    topIscos = topAll.slice(0, 20);
    modeLabel = "Top carga global";
  } else if (state.heatmapMode === "all") {
    topIscos = allMatching.slice(0, query ? 50 : 80);
    modeLabel = query ? `Búsqueda: “${state.heatmapQuery.trim()}”` : "Todas / buscar";
  } else {
    topIscos = topSelected.slice(0, 20);
    modeLabel = `Top ${subEs(state.substance)}`;
  }

  const isExplicitSearch = state.heatmapMode === "all" && !!query;
  if (!isExplicitSearch && state.occ && DATA.meta.isco[state.occ] && !topIscos.includes(state.occ) && topIscos.length) {
    topIscos[topIscos.length - 1] = state.occ;
  }
  document.querySelectorAll(".hm-mode-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.hmMode === state.heatmapMode);
  });
  document.querySelectorAll(".hm-color-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.hmColor === state.heatmapColor);
  });
  renderHeatmapLegend();
  const search = document.getElementById("heatmapSearch");
  if (search) {
    search.hidden = state.heatmapMode !== "all";
    search.value = state.heatmapQuery;
  }
  const availableCount = state.heatmapMode === "agent"
    ? topSelected.length
    : state.heatmapMode === "global"
      ? topAll.length
      : allMatching.length;
  const heatSub = document.getElementById("heatSub");
  if (heatSub) {
    heatSub.textContent = `Mostrando ${topIscos.length} de ${availableCount} ocupaciones · ${modeLabel}`;
  }
  // máximo por columna (riesgo) para normalizar
  const colMax = {};
  subs.forEach((s) => { colMax[s] = Math.max(1, ...topIscos.map((i) => perSub[s][i] || 0)); });

  // Solo establece una ocupación por defecto si aún no hay ninguna seleccionada;
  // nunca revierte una elección válida del usuario aunque quede fuera del top-20.
  if ((!state.occ || !DATA.meta.isco[state.occ]) && topIscos.length) state.occ = topIscos[0];

  const wrap = document.getElementById("heatmap");
  const cols = subs.length;
  const grid = document.createElement("div");
  grid.className = "heatmap";
  grid.style.gridTemplateColumns = `220px repeat(${cols}, 1fr)`;

  // fila de cabeceras
  const corner = document.createElement("div");
  corner.className = "hm-corner";
  grid.appendChild(corner);
  subs.forEach((s) => {
    const h = document.createElement("div"); h.className = "hm-colhead"; h.textContent = subEs(s);
    grid.appendChild(h);
  });
  // filas de ocupaciones
  topIscos.forEach((isco) => {
    const rh = document.createElement("div");
    rh.className = "hm-rowhead" + (isco === state.occ ? " sel" : "");
    rh.textContent = DATA.meta.isco[isco] || isco;
    rh.title = `${DATA.meta.isco[isco]} [${isco}] — ver perfil`;
    rh.addEventListener("click", () => setOccupation(isco));
    grid.appendChild(rh);
    subs.forEach((s) => {
      const lvls = perSubLevels[s][isco] || {};
      const v = perSub[s][isco] || 0;
      const vNoLevel = lvls["N/A"] || 0;
      const onlyNoLevel = v > 0 && vNoLevel === v;
      const mixedNoLevel = v > 0 && vNoLevel > 0 && vNoLevel < v;
      // nivel máximo de gravedad presente (excluye N/A)
      const topLevel = ["High", "Medium", "Low"].find((l) => (lvls[l] || 0) > 0) || null;
      const d = DATA.meta.domains[s] || "Otros";
      const c = document.createElement("div");

      if (state.heatmapColor === "intensity") {
        // Color por gravedad: A/M/B; las celdas solo-N/A quedan como s/n
        c.className = "hm-cell" + (!v ? " empty" : !topLevel ? " no-level" : "");
        if (!v) {
          c.style.background = "rgba(255,255,255,.02)";
        } else if (topLevel) {
          c.style.background = hexAlpha(LEVEL_COLORS[topLevel], 0.22 + LEVEL_INTENSITY[topLevel] * 0.7);
          c.textContent = LEVEL_LETTER[topLevel];
        } else {
          c.textContent = "s/n";
        }
      } else {
        // Color por nº de expuestos (volumen)
        const ratio = v / colMax[s];
        c.className = "hm-cell" + (!v ? " empty" : onlyNoLevel ? " no-level" : mixedNoLevel ? " mixed-level" : "");
        c.style.background = v ? hexAlpha(DOMAIN_COLORS[d], 0.1 + ratio * 0.85) : "rgba(255,255,255,.02)";
        c.textContent = onlyNoLevel ? "s/n" : "";
      }

      const parts = ALL_LEVELS
        .filter((l) => (lvls[l] || 0) > 0)
        .map((l) => `${LEVEL_ES[l]}: ${fmt(lvls[l])}`);
      let detail = "";
      if (!v) detail = "\nSin exposición para esta ocupación con los filtros actuales";
      else if (onlyNoLevel) detail = "\nIntensidad: sin nivel (N/A)";
      else detail = `\nPor nivel — ${parts.join(" · ")}`;
      c.title = `${DATA.meta.isco[isco]}\n${subEs(s)}: ${fmt(v)} expuestos${detail}`;
      grid.appendChild(c);
    });
  });
  wrap.innerHTML = "";
  wrap.appendChild(grid);
}

function hexAlpha(hex, a) {
  const h = (hex || "#888888").replace("#", "");
  const r = parseInt(h.substring(0, 2), 16), g = parseInt(h.substring(2, 4), 16), b = parseInt(h.substring(4, 6), 16);
  return `rgba(${r},${g},${b},${a.toFixed(3)})`;
}

// ===== COMBINACIÓN: radar =====
function renderRadar() {
  if (!state.occ) return;
  const subs = DATA.meta.substances;
  const vals = subs.map((s) => occExposure(state.occ, state.year, state.countries, state.sexes, s, state.levels));
  document.getElementById("radarSub").textContent = `${DATA.meta.isco[state.occ] || state.occ} · ${state.year}`;
  const input = document.getElementById("occInput");
  if (input && !input.value) input.value = DATA.meta.isco[state.occ] || state.occ;
  makeChart("chartRadar", {
    type: "radar",
    data: { labels: subs.map((s) => subEs(s)),
            datasets: [{ label: "Trabajadores expuestos", data: vals,
              backgroundColor: "rgba(34,211,238,.16)", borderColor: "#22d3ee", borderWidth: 2,
              pointBackgroundColor: "#34d399", pointBorderColor: "rgba(7,11,22,.8)", pointRadius: 3, pointHoverRadius: 5 }] },
    options: {
      maintainAspectRatio: false, responsive: true,
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => ` ${fmt(c.parsed.r)} expuestos` } } },
      scales: { r: { ticks: { color: "#64748b", backdropColor: "transparent", callback: (v) => fmtShort(v), font: { size: 9 } },
                     grid: { color: "rgba(255,255,255,.08)" }, angleLines: { color: "rgba(255,255,255,.08)" },
                     pointLabels: { color: "#cbd5e1", font: { size: 10, weight: 600 } } } },
    },
  });
}

// ===== COMBINACIÓN: tabla =====
function renderOccTable() {
  const agg = occAgg(state.year, state.countries, state.sexes, state.substance, state.levels);
  const rows = Object.entries(agg).map(([isco, n]) => ({ isco, n })).sort((a, b) => b.n - a.n).slice(0, 20);
  const max = rows.length ? rows[0].n : 1;
  const tbody = document.querySelector("#occTable tbody");
  tbody.innerHTML = rows.map((r, i) => {
    const w = (r.n / max) * 100;
    return `<tr data-isco="${r.isco}">
      <td class="rank">${i + 1}</td>
      <td class="bar-cell">${DATA.meta.isco[r.isco] || "—"} <span class="rank">[${r.isco}]</span>
        <div style="height:3px;margin-top:5px;border-radius:3px;width:${w}%;background:linear-gradient(90deg,#6366f1,#22d3ee)"></div>
      </td>
      <td class="num">${fmt(r.n)}</td>
    </tr>`;
  }).join("") || `<tr><td colspan="3" style="text-align:center;color:#9aa7b8;padding:20px">Sin datos para esta selección</td></tr>`;
  tbody.querySelectorAll("tr[data-isco]").forEach((tr) => {
    tr.style.cursor = "pointer";
    tr.addEventListener("click", () => setOccupation(tr.dataset.isco));
  });
}

init();
