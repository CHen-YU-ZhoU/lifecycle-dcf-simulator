import { registerMaterialTypography } from './material-bundle.js';
import {
  RETIRE_AGE,
  PROFILES,
  BENCHMARKS,
  DEFAULT_STATE,
  degreeLabel,
  fmtWan,
  computeModel,
} from './model.js';
import { THEME_SEEDS, applyMaterialTheme, hexToRgba } from './theme.js';
import Chart from 'chart.js/auto';

// Register official @material/web typescale classes on document
registerMaterialTypography();

// Application reactive state (model parameters + UI preferences)
const state = {
  ...DEFAULT_STATE,
  showStages: true,
  showMarkers: true,
  tableFilter: 'all',
  seedId: localStorage.getItem('dcf-m3-seed') || THEME_SEEDS[0].id,
  darkMode:
    localStorage.getItem('dcf-m3-dark') !== null
      ? localStorage.getItem('dcf-m3-dark') === 'true'
      : window.matchMedia('(prefers-color-scheme: dark)').matches,
};

let activePalette = null;
let lastResult = null;
let chart = null;

// DOM references
const el = {
  topBar: document.getElementById('topAppBar'),
  profileChips: document.getElementById('profileChips'),
  benchmarkChips: document.getElementById('benchmarkChips'),
  customChip: document.getElementById('customChip'),
  sliderStudy: document.getElementById('sliderStudy'),
  sliderLifespan: document.getElementById('sliderLifespan'),
  sliderRate: document.getElementById('sliderRate'),
  sliderCost: document.getElementById('sliderCost'),
  sliderIncome: document.getElementById('sliderIncome'),
  valStudy: document.getElementById('valStudy'),
  valLifespan: document.getElementById('valLifespan'),
  valRate: document.getElementById('valRate'),
  valCost: document.getElementById('valCost'),
  valIncome: document.getElementById('valIncome'),
  profileDesc: document.getElementById('profileDesc'),
  verdictBadge: document.getElementById('verdictBadge'),
  verdictIcon: document.getElementById('verdictIcon'),
  verdictText: document.getElementById('verdictText'),
  segStudy: document.getElementById('segStudy'),
  segWork: document.getElementById('segWork'),
  segRetire: document.getElementById('segRetire'),
  lblStudyYears: document.getElementById('lblStudyYears'),
  lblWorkYears: document.getElementById('lblWorkYears'),
  lblRetireYears: document.getElementById('lblRetireYears'),
  kpiIrrEnd: document.getElementById('kpiIrrEnd'),
  kpiIrr60: document.getElementById('kpiIrr60'),
  kpiStaticPP: document.getElementById('kpiStaticPP'),
  kpiStaticNote: document.getElementById('kpiStaticNote'),
  kpiDynPP: document.getElementById('kpiDynPP'),
  kpiDynNote: document.getElementById('kpiDynNote'),
  kpiNpvTitle: document.getElementById('kpiNpvTitle'),
  kpiNpv: document.getElementById('kpiNpv'),
  kpiUndisc: document.getElementById('kpiUndisc'),
  vizTabs: document.getElementById('vizTabs'),
  panelChart: document.getElementById('panelChart'),
  panelTable: document.getElementById('panelTable'),
  chartOptionsBar: document.getElementById('chartOptionsBar'),
  switchStages: document.getElementById('switchStages'),
  switchMarkers: document.getElementById('switchMarkers'),
  chartCanvas: document.getElementById('lifecycleChart'),
  chartFooterSummary: document.getElementById('chartFooterSummary'),
  tableFilterChips: document.getElementById('tableFilterChips'),
  cashflowBody: document.getElementById('cashflowBody'),
  btnExportCsv: document.getElementById('btnExportCsv'),
  btnFormula: document.getElementById('btnFormula'),
  btnReset: document.getElementById('btnReset'),
  btnThemeMenu: document.getElementById('btnThemeMenu'),
  themeMenu: document.getElementById('themeMenu'),
  btnDarkToggle: document.getElementById('btnDarkToggle'),
  formulaDialog: document.getElementById('formulaDialog'),
  btnCloseFormula: document.getElementById('btnCloseFormula'),
};

// ============================================================================
// Chart.js Custom M3 Lifecycle Overlay Plugin (3-Stage Shading, y=0 Line, Markers)
// ============================================================================
const lifecycleOverlayPlugin = {
  id: 'lifecycleOverlay',
  beforeDatasetsDraw(chartInstance) {
    const { ctx, chartArea, scales } = chartInstance;
    if (!chartArea || !activePalette) return;
    const x = scales.x;
    const y = scales.y;

    ctx.save();
    if (state.showStages) {
      const x0 = x.getPixelForValue(0);
      const xStudy = x.getPixelForValue(state.studyYears);
      const xRetire = x.getPixelForValue(RETIRE_AGE);
      const xEnd = x.getPixelForValue(state.lifespan);
      const alpha = activePalette.isDark ? 0.11 : 0.06;

      ctx.fillStyle = hexToRgba(activePalette.error, alpha);
      ctx.fillRect(x0, chartArea.top, xStudy - x0, chartArea.height);

      ctx.fillStyle = hexToRgba(activePalette.positive, alpha);
      ctx.fillRect(xStudy, chartArea.top, xRetire - xStudy, chartArea.height);

      ctx.fillStyle = hexToRgba(activePalette.outline, alpha * 1.15);
      ctx.fillRect(xRetire, chartArea.top, xEnd - xRetire, chartArea.height);

      // Subtle vertical stage boundary lines at T1 and T2=60
      ctx.strokeStyle = hexToRgba(activePalette.outline, 0.32);
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      [xStudy, xRetire].forEach((bx) => {
        ctx.beginPath();
        ctx.moveTo(bx, chartArea.top);
        ctx.lineTo(bx, chartArea.bottom);
        ctx.stroke();
      });
      ctx.setLineDash([]);
    }

    // Prominent y = 0 breakeven reference line
    const y0 = y.getPixelForValue(0);
    if (y0 >= chartArea.top && y0 <= chartArea.bottom) {
      ctx.beginPath();
      ctx.strokeStyle = activePalette['on-surface-variant'];
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 4]);
      ctx.moveTo(chartArea.left, y0);
      ctx.lineTo(chartArea.right, y0);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  },

  afterDatasetsDraw(chartInstance) {
    if (!state.showMarkers) return;
    const markers = chartInstance.$customMarkers || [];
    const { ctx, chartArea, scales } = chartInstance;
    if (!chartArea || !markers.length || !activePalette) return;

    const x = scales.x;
    const y = scales.y;

    ctx.save();
    ctx.font = '600 11px Roboto, "Noto Sans SC", -apple-system, sans-serif';
    ctx.textBaseline = 'middle';

    markers.forEach((m) => {
      const px = x.getPixelForValue(m.x);
      const py = y.getPixelForValue(0);
      if (px < chartArea.left || px > chartArea.right || py < chartArea.top || py > chartArea.bottom) {
        return;
      }

      // Outer ring + dot on y = 0 axis
      ctx.beginPath();
      ctx.arc(px, py, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = m.color;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = activePalette['surface-container-lowest'];
      ctx.stroke();

      // Pill badge with automatic edge clamping
      const padX = 7;
      const pillH = 20;
      const textW = ctx.measureText(m.label).width;
      const pillW = textW + padX * 2;
      let pillX = px - pillW / 2;
      if (pillX < chartArea.left + 4) pillX = chartArea.left + 4;
      if (pillX + pillW > chartArea.right - 4) pillX = chartArea.right - 4 - pillW;

      let pillY = py + m.offsetY - pillH / 2;
      if (pillY < chartArea.top + 4) pillY = chartArea.top + 4;
      if (pillY + pillH > chartArea.bottom - 4) pillY = chartArea.bottom - 4 - pillH;

      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, pillH, 10);
      ctx.fillStyle = activePalette['surface-container-lowest'];
      ctx.fill();
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = m.color;
      ctx.stroke();

      ctx.fillStyle = m.color;
      ctx.textAlign = 'center';
      ctx.fillText(m.label, pillX + pillW / 2, pillY + pillH / 2 + 0.5);
    });

    ctx.restore();
  },
};

function initChart() {
  const ctx = el.chartCanvas.getContext('2d');
  chart = new Chart(ctx, {
    type: 'line',
    data: {
      datasets: [
        {
          label: '累计净现金流（不折现）',
          data: [],
          borderColor: '#0f766e',
          backgroundColor: 'rgba(15, 118, 110, 0.08)',
          borderWidth: 2,
          borderDash: [5, 4],
          pointRadius: 0,
          pointHoverRadius: 5,
          tension: 0,
        },
        {
          label: '累计折现净现值 (NPV)',
          data: [],
          borderColor: '#1b5e8a',
          backgroundColor: 'rgba(27, 94, 138, 0.14)',
          borderWidth: 2.75,
          fill: 'origin',
          pointRadius: 0,
          pointHoverRadius: 5,
          tension: 0,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      interaction: { mode: 'nearest', axis: 'x', intersect: false },
      scales: {
        x: {
          type: 'linear',
          min: 0,
          max: 85,
          title: { display: true, text: '年龄（岁）', font: { weight: '500', size: 12 } },
          ticks: { stepSize: 5 },
          grid: { color: 'rgba(114, 120, 126, 0.15)' },
        },
        y: {
          title: { display: true, text: '累计金额（万元）', font: { weight: '500', size: 12 } },
          ticks: {
            callback: (v) => `${v} 万`,
          },
          grid: { color: 'rgba(114, 120, 126, 0.15)' },
        },
      },
      plugins: {
        legend: {
          position: 'top',
          align: 'start',
          labels: {
            usePointStyle: true,
            boxWidth: 10,
            padding: 16,
            font: { size: 12.5, weight: '500' },
          },
        },
        tooltip: {
          padding: 12,
          cornerRadius: 12,
          displayColors: true,
          callbacks: {
            title: (items) => {
              const raw = items[0]?.raw;
              return raw ? `${raw.x} 岁 · ${raw.stage}` : '';
            },
            label: (item) => {
              const raw = item.raw;
              if (item.datasetIndex === 0) {
                return ` 不折现累计：${fmtWan(raw.y)}（当年 ${fmtWan(raw.cf)}）`;
              }
              return ` 折现累计 NPV：${fmtWan(raw.y)}（当年现值 ${fmtWan(raw.pv)}）`;
            },
          },
        },
      },
    },
    plugins: [lifecycleOverlayPlugin],
  });
}

function applyThemeToChart(palette) {
  if (!chart) return;
  const gridColor = hexToRgba(palette['outline-variant'], palette.isDark ? 0.35 : 0.65);
  const textColor = palette['on-surface-variant'];
  const primaryColor = palette.primary;
  const staticColor = palette.staticLine;

  chart.data.datasets[0].borderColor = staticColor;
  chart.data.datasets[0].backgroundColor = hexToRgba(staticColor, 0.08);
  chart.data.datasets[1].borderColor = primaryColor;
  chart.data.datasets[1].backgroundColor = hexToRgba(primaryColor, palette.isDark ? 0.22 : 0.14);

  chart.options.scales.x.ticks.color = textColor;
  chart.options.scales.x.title.color = textColor;
  chart.options.scales.x.grid.color = gridColor;

  chart.options.scales.y.ticks.color = textColor;
  chart.options.scales.y.title.color = textColor;
  chart.options.scales.y.grid.color = gridColor;

  chart.options.plugins.legend.labels.color = palette['on-surface'];
  chart.options.plugins.tooltip.backgroundColor = palette['inverse-surface'];
  chart.options.plugins.tooltip.titleColor = palette['inverse-on-surface'];
  chart.options.plugins.tooltip.bodyColor = palette['inverse-on-surface'];
}

// ============================================================================
// Dynamic Color & Theme Management
// ============================================================================
function updateTheme() {
  const seed = THEME_SEEDS.find((s) => s.id === state.seedId) || THEME_SEEDS[0];
  activePalette = applyMaterialTheme(seed.hex, state.darkMode);
  localStorage.setItem('dcf-m3-seed', seed.id);
  localStorage.setItem('dcf-m3-dark', String(state.darkMode));

  el.btnDarkToggle.selected = state.darkMode;
  el.themeMenu.querySelectorAll('md-menu-item').forEach((item) => {
    item.selected = item.dataset.seed === seed.id;
  });

  applyThemeToChart(activePalette);
  if (lastResult) {
    updateChartData(lastResult);
  }
}

function buildThemeMenu() {
  el.themeMenu.innerHTML = '';
  THEME_SEEDS.forEach((seed) => {
    const item = document.createElement('md-menu-item');
    item.dataset.seed = seed.id;
    item.selected = seed.id === state.seedId;

    const dot = document.createElement('span');
    dot.slot = 'start';
    dot.className = 'seed-dot';
    dot.style.backgroundColor = seed.hex;

    const headline = document.createElement('div');
    headline.slot = 'headline';
    headline.textContent = seed.label;

    item.appendChild(dot);
    item.appendChild(headline);
    item.addEventListener('click', () => {
      state.seedId = seed.id;
      updateTheme();
    });
    el.themeMenu.appendChild(item);
  });
}

// ============================================================================
// Build Official @material/web Filter Chips & Controls
// ============================================================================
function buildPresetChips() {
  el.profileChips.innerHTML = '';
  PROFILES.forEach((p) => {
    const chip = document.createElement('md-filter-chip');
    chip.label = p.label;
    chip.dataset.id = p.id;
    chip.selected = p.id === state.profileId;
    chip.addEventListener('click', (e) => {
      // Keep active preset selected if clicked again; otherwise let md-filter-chip select itself
      if (state.profileId === p.id) {
        e.preventDefault();
        return;
      }
      state.profileId = p.id;
      state.cost = p.cost;
      state.netIncome = p.netIncome;
      syncControlsAndRender();
    });
    el.profileChips.appendChild(chip);
  });

  el.benchmarkChips.innerHTML = '';
  BENCHMARKS.forEach((b) => {
    const chip = document.createElement('md-filter-chip');
    chip.label = b.label;
    chip.dataset.id = b.id;
    chip.selected = b.id === state.benchmarkId;
    if (b.cn) chip.classList.add('cn-benchmark');
    chip.addEventListener('click', (e) => {
      if (state.benchmarkId === b.id) {
        e.preventDefault();
        return;
      }
      state.benchmarkId = b.id;
      state.rate = b.rate;
      syncControlsAndRender();
    });
    el.benchmarkChips.appendChild(chip);
  });
}

function bindEvents() {
  // Sticky Top App Bar tonal elevation on scroll
  window.addEventListener(
    'scroll',
    () => {
      el.topBar.classList.toggle('scrolled', window.scrollY > 4);
    },
    { passive: true },
  );

  // 5 Official <md-slider> bindings
  el.sliderStudy.addEventListener('input', (e) => {
    state.studyYears = Math.round(Number(e.target.value));
    render();
  });

  el.sliderLifespan.addEventListener('input', (e) => {
    state.lifespan = Math.round(Number(e.target.value));
    render();
  });

  el.sliderRate.addEventListener('input', (e) => {
    state.rate = Math.round(Number(e.target.value) * 10) / 10;
    state.benchmarkId = 'custom';
    render();
  });

  el.sliderCost.addEventListener('input', (e) => {
    state.cost = Math.round(Number(e.target.value) * 100) / 100;
    state.profileId = 'custom';
    render();
  });

  el.sliderIncome.addEventListener('input', (e) => {
    state.netIncome = Math.round(Number(e.target.value) * 100) / 100;
    state.profileId = 'custom';
    render();
  });

  // Restore default urban_median when clicking custom badge chip
  el.customChip.addEventListener('click', () => {
    const def = PROFILES.find((p) => p.id === DEFAULT_STATE.profileId);
    if (def) {
      state.profileId = def.id;
      state.cost = def.cost;
      state.netIncome = def.netIncome;
      syncControlsAndRender();
    }
  });

  // Top App Bar actions
  el.btnFormula.addEventListener('click', () => {
    el.formulaDialog.show();
  });

  el.btnCloseFormula.addEventListener('click', () => {
    el.formulaDialog.close();
  });

  el.btnReset.addEventListener('click', () => {
    Object.assign(state, { ...DEFAULT_STATE });
    syncControlsAndRender();
  });

  el.btnThemeMenu.addEventListener('click', () => {
    el.themeMenu.open = !el.themeMenu.open;
  });

  el.btnDarkToggle.addEventListener('change', () => {
    state.darkMode = el.btnDarkToggle.selected;
    updateTheme();
  });

  // Official <md-tabs> switching
  el.vizTabs.addEventListener('change', () => {
    const idx = el.vizTabs.activeTabIndex;
    el.panelChart.hidden = idx !== 0;
    el.panelTable.hidden = idx !== 1;
    el.chartOptionsBar.style.display = idx === 0 ? 'flex' : 'none';
    if (idx === 0 && chart) {
      chart.resize();
    } else if (idx === 1 && lastResult) {
      renderTable(lastResult);
    }
  });

  // Official <md-switch> chart overlay toggles
  el.switchStages.addEventListener('change', () => {
    state.showStages = el.switchStages.selected;
    if (chart) chart.update();
  });

  el.switchMarkers.addEventListener('change', () => {
    state.showMarkers = el.switchMarkers.selected;
    if (chart) chart.update();
  });

  // Table stage filter chips
  el.tableFilterChips.querySelectorAll('md-filter-chip').forEach((chip) => {
    chip.addEventListener('click', (e) => {
      if (state.tableFilter === chip.dataset.filter) {
        e.preventDefault();
        return;
      }
      state.tableFilter = chip.dataset.filter;
      el.tableFilterChips.querySelectorAll('md-filter-chip').forEach((c) => {
        c.selected = c.dataset.filter === state.tableFilter;
      });
      if (lastResult) renderTable(lastResult);
    });
  });

  // Export annual DCF CSV
  el.btnExportCsv.addEventListener('click', () => {
    if (!lastResult) return;
    const header = ['年龄(岁)', '阶段', '当年净现金流CF(万元)', '折现现值PV(万元)', '累计不折现U(万元)', '累计净现值NPV(万元)'];
    const lines = [header.join(',')];
    lastResult.rows.forEach((r) => {
      lines.push(
        [r.age, r.stage, r.cf.toFixed(4), r.pv.toFixed(4), r.cumU.toFixed(4), r.cumNpv.toFixed(4)].join(','),
      );
    });
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lifecycle-dcf-study${state.studyYears}-life${state.lifespan}-r${state.rate.toFixed(1)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  });
}

function syncControlsAndRender() {
  el.sliderStudy.value = state.studyYears;
  el.sliderLifespan.value = state.lifespan;
  el.sliderRate.value = state.rate;
  el.sliderCost.value = state.cost;
  el.sliderIncome.value = state.netIncome;
  render();
}

// ============================================================================
// Chart & Table Rendering
// ============================================================================
function updateChartData(res) {
  if (!chart || !activePalette) return;

  chart.options.scales.x.max = state.lifespan;
  chart.data.datasets[0].data = res.rows.map((r) => ({
    x: r.age,
    y: r.cumU,
    stage: r.stage,
    cf: r.cf,
    pv: r.pv,
  }));
  chart.data.datasets[1].data = res.rows.map((r) => ({
    x: r.age,
    y: r.cumNpv,
    stage: r.stage,
    cf: r.cf,
    pv: r.pv,
  }));

  const markers = [];
  if (res.staticPP !== null) {
    markers.push({
      x: res.staticPP,
      color: activePalette.staticLine,
      offsetY: -20,
      label: `静态回本 ${res.staticPP.toFixed(1)}岁`,
    });
  }
  if (res.staticFail !== null) {
    markers.push({
      x: res.staticFail,
      color: activePalette.error,
      offsetY: -20,
      label: `静态跌破 ${res.staticFail.toFixed(1)}岁`,
    });
  }
  if (res.dynPP !== null) {
    markers.push({
      x: res.dynPP,
      color: activePalette.primary,
      offsetY: 22,
      label: `动态回本 ${res.dynPP.toFixed(1)}岁`,
    });
  }
  if (res.dynFail !== null) {
    markers.push({
      x: res.dynFail,
      color: activePalette.warning,
      offsetY: 22,
      label: `动态跌破 ${res.dynFail.toFixed(1)}岁`,
    });
  }

  chart.$customMarkers = markers;
  chart.update();
}

function renderTable(res) {
  const milestoneAges = new Set([0, state.studyYears, RETIRE_AGE, state.lifespan]);
  if (res.staticPP !== null) milestoneAges.add(Math.ceil(res.staticPP));
  if (res.dynPP !== null) milestoneAges.add(Math.ceil(res.dynPP));
  if (res.staticFail !== null) milestoneAges.add(Math.ceil(res.staticFail));
  if (res.dynFail !== null) milestoneAges.add(Math.ceil(res.dynFail));

  const filtered = res.rows.filter((r) => {
    if (state.tableFilter === 'all') return true;
    if (state.tableFilter === 'study') return r.stage === '脱产学习期';
    if (state.tableFilter === 'work') return r.stage === '工作生产期';
    if (state.tableFilter === 'retire') return r.stage === '退休期';
    if (state.tableFilter === 'milestone') return milestoneAges.has(r.age);
    return true;
  });

  const stageClass = (s) => {
    if (s === '脱产学习期') return 'study';
    if (s === '工作生产期') return 'work';
    if (s === '退休期') return 'retire';
    return 'origin';
  };

  const frag = document.createDocumentFragment();
  filtered.forEach((r) => {
    const tr = document.createElement('tr');
    if (r.age === state.studyYears || r.age === RETIRE_AGE || r.age === state.lifespan) {
      tr.className = 'milestone-row';
    }
    tr.innerHTML = `
      <td class="md-typescale-body-medium">${r.age} 岁</td>
      <td><span class="stage-tag ${stageClass(r.stage)}">${r.stage}</span></td>
      <td class="md-typescale-body-medium ${r.cf > 0 ? 'tone-pos' : r.cf < 0 ? 'tone-neg' : ''}">${fmtWan(r.cf)}</td>
      <td class="md-typescale-body-medium ${r.pv > 0 ? 'tone-pos' : r.pv < 0 ? 'tone-neg' : ''}">${fmtWan(r.pv)}</td>
      <td class="md-typescale-body-medium ${r.cumU >= 0 ? 'tone-pos' : 'tone-neg'}">${fmtWan(r.cumU)}</td>
      <td class="md-typescale-body-medium ${r.cumNpv >= 0 ? 'tone-pos' : 'tone-neg'}">${fmtWan(r.cumNpv)}</td>
    `;
    frag.appendChild(tr);
  });

  el.cashflowBody.innerHTML = '';
  el.cashflowBody.appendChild(frag);
}

// ============================================================================
// Main Render Loop
// ============================================================================
function render() {
  // Sync chip selection state
  el.profileChips.querySelectorAll('md-filter-chip').forEach((chip) => {
    chip.selected = chip.dataset.id === state.profileId;
  });
  el.benchmarkChips.querySelectorAll('md-filter-chip').forEach((chip) => {
    chip.selected = chip.dataset.id === state.benchmarkId;
  });
  el.customChip.hidden = state.profileId !== 'custom';

  // Slider header labels & official <md-slider> teardrop valueLabel
  const workYears = RETIRE_AGE - state.studyYears;
  const retireYears = state.lifespan - RETIRE_AGE;

  el.valStudy.textContent = `${state.studyYears} 岁（${degreeLabel(state.studyYears)}）`;
  el.valLifespan.textContent = `${state.lifespan} 岁（退休 ${retireYears} 年）`;
  el.valRate.textContent = `${state.rate.toFixed(1)}%`;
  el.valCost.textContent = `${state.cost.toFixed(2)} 万元/年`;
  el.valIncome.textContent = `${state.netIncome.toFixed(2)} 万元/年`;

  el.sliderStudy.valueLabel = `${state.studyYears}`;
  el.sliderLifespan.valueLabel = `${state.lifespan}`;
  el.sliderRate.valueLabel = `${state.rate.toFixed(1)}%`;
  el.sliderCost.valueLabel = `${state.cost.toFixed(2)}`;
  el.sliderIncome.valueLabel = `${state.netIncome.toFixed(2)}`;

  // Lifecycle stage proportions
  el.segStudy.style.width = `${(state.studyYears / state.lifespan) * 100}%`;
  el.segWork.style.width = `${(workYears / state.lifespan) * 100}%`;
  el.segRetire.style.width = `${(retireYears / state.lifespan) * 100}%`;
  el.lblStudyYears.textContent = `学习 ${state.studyYears} 年`;
  el.lblWorkYears.textContent = `工作 ${workYears} 年（至 60 岁）`;
  el.lblRetireYears.textContent = `退休 ${retireYears} 年`;

  const curProfile = PROFILES.find((p) => p.id === state.profileId);
  el.profileDesc.textContent = curProfile
    ? curProfile.desc
    : `自定义收支口径：脱产/退休年支出 ${state.cost.toFixed(2)} 万元，工作期年净流入 ${state.netIncome.toFixed(2)} 万元`;

  // Compute exact DCF / IRR / Payback model
  const res = computeModel(state);
  lastResult = res;

  // Update verdict banner (Step 4 summary logic)
  if (res.endNpv >= 0 && res.dynPP !== null && res.dynFail === null) {
    el.verdictBadge.className = 'verdict-badge positive md-typescale-label-large';
    el.verdictIcon.textContent = 'check_circle';
    el.verdictText.textContent = `跑赢 ${state.rate.toFixed(1)}% 机会成本基准 · ${res.dynPP.toFixed(1)} 岁动态回本且终局保持盈余`;
  } else if (res.dynPP !== null && res.dynFail !== null) {
    el.verdictBadge.className = 'verdict-badge warning md-typescale-label-large';
    el.verdictIcon.textContent = 'warning';
    el.verdictText.textContent = `中途假回本预警：${res.dynPP.toFixed(1)} 岁曾回本，但退休后于 ${res.dynFail.toFixed(1)} 岁二次跌破`;
  } else {
    el.verdictBadge.className = 'verdict-badge negative md-typescale-label-large';
    el.verdictIcon.textContent = 'trending_down';
    el.verdictText.textContent = `跑输当前 ${state.rate.toFixed(1)}% 机会成本 · 全周期终局净现值为负`;
  }

  // Update KPI 1: Dual IRR
  if (res.irrEnd === null) {
    el.kpiIrrEnd.textContent = '无正收益';
    el.kpiIrrEnd.className = 'kpi-value tabular-nums tone-neg';
  } else {
    el.kpiIrrEnd.textContent = `${res.irrEnd.toFixed(2)}%`;
    el.kpiIrrEnd.className = `kpi-value tabular-nums ${res.irrEnd >= state.rate ? 'tone-pos' : 'tone-neg'}`;
  }
  const irr60Text = res.irr60 === null ? '无正收益' : `${res.irr60.toFixed(2)}%`;
  const irrDrag =
    res.irrEnd !== null && res.irr60 !== null
      ? `（退休折损 ${(res.irr60 - res.irrEnd).toFixed(2)} pp）`
      : '';
  el.kpiIrr60.textContent = `60 岁经济寿命 IRR：${irr60Text}${irrDrag}`;

  // Update KPI 2: Static Payback
  if (res.staticPP === null) {
    el.kpiStaticPP.textContent = '全程未回本';
    el.kpiStaticPP.className = 'kpi-value tabular-nums tone-neg';
    el.kpiStaticNote.textContent = '工作期累计净流入未覆盖前端投入';
    el.kpiStaticNote.className = 'kpi-sub md-typescale-body-small';
  } else if (res.staticFail !== null) {
    el.kpiStaticPP.textContent = `${res.staticPP.toFixed(2)} 岁`;
    el.kpiStaticPP.className = 'kpi-value tabular-nums tone-warn';
    el.kpiStaticNote.textContent = `终局跌破：${res.staticFail.toFixed(1)} 岁再转负`;
    el.kpiStaticNote.className = 'kpi-sub md-typescale-body-small tone-warn';
  } else {
    el.kpiStaticPP.textContent = `${res.staticPP.toFixed(2)} 岁`;
    el.kpiStaticPP.className = 'kpi-value tabular-nums tone-pos';
    el.kpiStaticNote.textContent = `终局有效（${state.lifespan} 岁保持盈余）`;
    el.kpiStaticNote.className = 'kpi-sub md-typescale-body-small';
  }

  // Update KPI 3: Dynamic Payback
  if (res.dynPP === null) {
    el.kpiDynPP.textContent = '全程未回本';
    el.kpiDynPP.className = 'kpi-value tabular-nums tone-neg';
    el.kpiDynNote.textContent = `跑输当前 ${state.rate.toFixed(1)}% 机会成本`;
    el.kpiDynNote.className = 'kpi-sub md-typescale-body-small';
  } else if (res.dynFail !== null) {
    el.kpiDynPP.textContent = `${res.dynPP.toFixed(2)} 岁`;
    el.kpiDynPP.className = 'kpi-value tabular-nums tone-warn';
    el.kpiDynNote.textContent = `中途假回本：${res.dynFail.toFixed(1)} 岁再跌破`;
    el.kpiDynNote.className = 'kpi-sub md-typescale-body-small tone-warn';
  } else {
    el.kpiDynPP.textContent = `${res.dynPP.toFixed(2)} 岁`;
    el.kpiDynPP.className = 'kpi-value tabular-nums tone-pos';
    el.kpiDynNote.textContent = `跑赢 ${state.rate.toFixed(1)}% 基准且终局有效`;
    el.kpiDynNote.className = 'kpi-sub md-typescale-body-small';
  }

  // Update KPI 4: Terminal NPV
  el.kpiNpvTitle.textContent = `${state.lifespan} 岁终局净现值 (NPV)`;
  el.kpiNpv.textContent = fmtWan(res.endNpv);
  el.kpiNpv.className = `kpi-value tabular-nums ${res.endNpv >= 0 ? 'tone-pos' : 'tone-neg'}`;
  el.kpiUndisc.textContent = `不折现累计净额：${fmtWan(res.endU)}`;

  // Chart footer peak summary
  const peakNpvRow = res.rows[RETIRE_AGE];
  el.chartFooterSummary.textContent = `60 岁退休峰值：不折现累计 ${fmtWan(peakNpvRow.cumU)} · 折现 NPV ${fmtWan(peakNpvRow.cumNpv)}`;

  updateChartData(res);
  if (!el.panelTable.hidden) {
    renderTable(res);
  }
}

// Bootstrap
buildThemeMenu();
buildPresetChips();
initChart();
updateTheme();
bindEvents();
syncControlsAndRender();
