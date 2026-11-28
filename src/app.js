import Chart from 'chart.js/auto';
import katex from 'katex';
import {
  RETIRE_AGE,
  PROFILES,
  BENCHMARKS,
  DEFAULT_STATE,
  fmtWan,
  computeModel,
} from './model.js';

const state = {
  ...DEFAULT_STATE,
  dark: localStorage.getItem('dcf-theme') === 'dark',
};

let lastResult = null;

// 高对比度双曲线色板（宝石蓝 vs 活力橙，浅/深色均一眼区分）
function getChartPalette(isDark) {
  if (isDark) {
    return {
      npvLine: '#3b82f6',
      npvFill: 'rgba(59, 130, 246, 0.16)',
      undiscLine: '#fb923c',
      staticMarker: '#fb923c',
      dynMarker: '#60a5fa',
      staticFail: '#f87171',
      dynFail: '#c084fc',
      zeroLine: '#94a3b8',
      stageStudy: 'rgba(248, 113, 113, 0.08)',
      stageWork: 'rgba(74, 222, 128, 0.07)',
      stageRetire: 'rgba(148, 163, 184, 0.08)',
      grid: 'rgba(148, 163, 184, 0.14)',
      tick: '#94a3b8',
      legend: '#e2e8f0',
      pillBg: '#161920',
      tooltipBg: '#1e2430',
      tooltipText: '#f8fafc',
      tooltipBorder: '#334155',
    };
  }
  return {
    npvLine: '#2563eb',
    npvFill: 'rgba(37, 99, 235, 0.12)',
    undiscLine: '#ea580c',
    staticMarker: '#ea580c',
    dynMarker: '#2563eb',
    staticFail: '#dc2626',
    dynFail: '#9333ea',
    zeroLine: '#475569',
    stageStudy: 'rgba(239, 68, 68, 0.045)',
    stageWork: 'rgba(34, 197, 94, 0.045)',
    stageRetire: 'rgba(100, 116, 139, 0.055)',
    grid: 'rgba(148, 163, 184, 0.22)',
    tick: '#475569',
    legend: '#0f172a',
    pillBg: '#ffffff',
    tooltipBg: '#0f172a',
    tooltipText: '#f8fafc',
    tooltipBorder: '#334155',
  };
}

let palette = getChartPalette(state.dark);

// 简洁万元格式（用于紧凑 KPI 卡片）
function fmtWanShort(v, sign = true) {
  const prefix = sign && v > 0 ? '+' : '';
  return `${prefix}${v.toFixed(2)} 万`;
}

// ============================================================================
// Chart.js 自定义叠加层：三阶段底色、y=0 回本线、高对比回本/跌破胶囊标签
// ============================================================================
const lifecycleOverlayPlugin = {
  id: 'lifecycleOverlay',
  beforeDatasetsDraw(chart) {
    const { ctx, chartArea, scales } = chart;
    if (!chartArea) return;
    const x = scales.x;
    const y = scales.y;

    ctx.save();
    const x0 = x.getPixelForValue(0);
    const xStudy = x.getPixelForValue(state.studyYears);
    const xRetire = x.getPixelForValue(RETIRE_AGE);
    const xEnd = x.getPixelForValue(state.lifespan);

    ctx.fillStyle = palette.stageStudy;
    ctx.fillRect(x0, chartArea.top, xStudy - x0, chartArea.height);

    ctx.fillStyle = palette.stageWork;
    ctx.fillRect(xStudy, chartArea.top, xRetire - xStudy, chartArea.height);

    ctx.fillStyle = palette.stageRetire;
    ctx.fillRect(xRetire, chartArea.top, xEnd - xRetire, chartArea.height);

    const y0 = y.getPixelForValue(0);
    if (y0 >= chartArea.top && y0 <= chartArea.bottom) {
      ctx.beginPath();
      ctx.strokeStyle = palette.zeroLine;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 4]);
      ctx.moveTo(chartArea.left, y0);
      ctx.lineTo(chartArea.right, y0);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  },

  afterDatasetsDraw(chart) {
    const meta = chart.$customMarkers || [];
    const { ctx, chartArea, scales } = chart;
    if (!chartArea || !meta.length) return;
    const x = scales.x;
    const y = scales.y;

    ctx.save();
    ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.textBaseline = 'middle';

    meta.forEach((m) => {
      const px = x.getPixelForValue(m.x);
      const py = y.getPixelForValue(0);
      if (px < chartArea.left || px > chartArea.right || py < chartArea.top || py > chartArea.bottom) return;

      // 坐标轴交点圆点
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fillStyle = m.color;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = palette.pillBg;
      ctx.stroke();

      // 带底色防遮挡胶囊标签
      const padX = 6;
      const pillH = 19;
      const textW = ctx.measureText(m.label).width;
      const pillW = textW + padX * 2;
      let pillX = px - pillW / 2;
      if (pillX < chartArea.left + 3) pillX = chartArea.left + 3;
      if (pillX + pillW > chartArea.right - 3) pillX = chartArea.right - 3 - pillW;

      let pillY = py + m.offsetY - pillH / 2;
      if (pillY < chartArea.top + 3) pillY = chartArea.top + 3;
      if (pillY + pillH > chartArea.bottom - 3) pillY = chartArea.bottom - 3 - pillH;

      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, pillH, 9.5);
      ctx.fillStyle = palette.pillBg;
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = m.color;
      ctx.stroke();

      ctx.fillStyle = m.color;
      ctx.textAlign = 'center';
      ctx.fillText(m.label, pillX + pillW / 2, pillY + pillH / 2 + 0.5);
    });
    ctx.restore();
  },
};

const ctx = document.getElementById('lifecycleChart').getContext('2d');
const chart = new Chart(ctx, {
  type: 'line',
  data: {
    datasets: [
      {
        label: '不折现累计现金流',
        data: [],
        borderColor: palette.undiscLine,
        backgroundColor: 'transparent',
        borderWidth: 2.2,
        borderDash: [6, 4],
        pointRadius: 0,
        pointHoverRadius: 5,
        tension: 0,
      },
      {
        label: '折现累计 NPV',
        data: [],
        borderColor: palette.npvLine,
        backgroundColor: palette.npvFill,
        borderWidth: 2.6,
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
        ticks: {
          stepSize: 10,
          callback: (v) => `${v}岁`,
        },
      },
      y: {
        ticks: {
          callback: (v) => `${v}万`,
        },
      },
    },
    plugins: {
      legend: {
        position: 'top',
        labels: {
          usePointStyle: true,
          boxWidth: 9,
          padding: 12,
          font: { size: 12, weight: '500' },
        },
      },
      tooltip: {
        padding: 10,
        cornerRadius: 8,
        borderWidth: 1,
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

function applyTheme() {
  document.documentElement.dataset.theme = state.dark ? 'dark' : 'light';
  localStorage.setItem('dcf-theme', state.dark ? 'dark' : 'light');
  document.getElementById('btnTheme').textContent = state.dark ? '浅色' : '深色';

  palette = getChartPalette(state.dark);
  chart.data.datasets[0].borderColor = palette.undiscLine;
  chart.data.datasets[1].borderColor = palette.npvLine;
  chart.data.datasets[1].backgroundColor = palette.npvFill;

  chart.options.scales.x.ticks.color = palette.tick;
  chart.options.scales.x.grid.color = palette.grid;
  chart.options.scales.y.ticks.color = palette.tick;
  chart.options.scales.y.grid.color = palette.grid;

  chart.options.plugins.legend.labels.color = palette.legend;
  chart.options.plugins.tooltip.backgroundColor = palette.tooltipBg;
  chart.options.plugins.tooltip.titleColor = palette.tooltipText;
  chart.options.plugins.tooltip.bodyColor = palette.tooltipText;
  chart.options.plugins.tooltip.borderColor = palette.tooltipBorder;

  if (lastResult) {
    updateChart(lastResult);
  }
}

// ============================================================================
// 渲染全部 LaTeX 公式（KaTeX）
// ============================================================================
function renderLatexFormulas() {
  document.querySelectorAll('.math-display[data-tex]').forEach((node) => {
    katex.render(node.dataset.tex, node, {
      displayMode: true,
      throwOnError: false,
      strict: false,
    });
  });
  document.querySelectorAll('.math-inline[data-tex]').forEach((node) => {
    katex.render(node.dataset.tex, node, {
      displayMode: false,
      throwOnError: false,
      strict: false,
    });
  });
}

// ============================================================================
// 按钮与事件绑定
// ============================================================================
function buildButtons() {
  const pWrap = document.getElementById('profileBtns');
  PROFILES.forEach((p) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pill-btn';
    btn.dataset.id = p.id;
    btn.textContent = p.label;
    btn.title = p.desc;
    btn.onclick = () => {
      state.profileId = p.id;
      state.cost = p.cost;
      state.netIncome = p.netIncome;
      syncControlsAndRender();
    };
    pWrap.appendChild(btn);
  });

  const bWrap = document.getElementById('benchmarkBtns');
  BENCHMARKS.forEach((b) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `pill-btn ${b.cn ? 'cn-tag' : ''}`;
    btn.dataset.id = b.id;
    btn.textContent = b.label;
    btn.onclick = () => {
      state.benchmarkId = b.id;
      state.rate = b.rate;
      syncControlsAndRender();
    };
    bWrap.appendChild(btn);
  });
}

function bindEvents() {
  document.getElementById('sliderStudy').oninput = (e) => {
    state.studyYears = parseInt(e.target.value, 10);
    render();
  };
  document.getElementById('sliderLifespan').oninput = (e) => {
    state.lifespan = parseInt(e.target.value, 10);
    render();
  };
  document.getElementById('sliderRate').oninput = (e) => {
    state.rate = parseFloat(e.target.value);
    state.benchmarkId = 'custom';
    render();
  };
  document.getElementById('sliderCost').oninput = (e) => {
    state.cost = parseFloat(e.target.value);
    state.profileId = 'custom';
    render();
  };
  document.getElementById('sliderIncome').oninput = (e) => {
    state.netIncome = parseFloat(e.target.value);
    state.profileId = 'custom';
    render();
  };

  document.getElementById('btnReset').onclick = () => {
    Object.assign(state, { ...DEFAULT_STATE });
    syncControlsAndRender();
  };

  document.getElementById('btnTheme').onclick = () => {
    state.dark = !state.dark;
    applyTheme();
  };

  document.getElementById('btnJumpFormula').onclick = () => {
    document.getElementById('formulaCard').open = true;
  };
}

function syncControlsAndRender() {
  document.getElementById('sliderStudy').value = state.studyYears;
  document.getElementById('sliderLifespan').value = state.lifespan;
  document.getElementById('sliderRate').value = state.rate;
  document.getElementById('sliderCost').value = state.cost;
  document.getElementById('sliderIncome').value = state.netIncome;
  render();
}

function updateChart(res) {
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
      color: palette.staticMarker,
      offsetY: -18,
      label: `静态回本 ${res.staticPP.toFixed(1)}岁`,
    });
  }
  if (res.staticFail !== null) {
    markers.push({
      x: res.staticFail,
      color: palette.staticFail,
      offsetY: -18,
      label: `静态跌破 ${res.staticFail.toFixed(1)}岁`,
    });
  }
  if (res.dynPP !== null) {
    markers.push({
      x: res.dynPP,
      color: palette.dynMarker,
      offsetY: 20,
      label: `动态回本 ${res.dynPP.toFixed(1)}岁`,
    });
  }
  if (res.dynFail !== null) {
    markers.push({
      x: res.dynFail,
      color: palette.dynFail,
      offsetY: 20,
      label: `动态跌破 ${res.dynFail.toFixed(1)}岁`,
    });
  }
  chart.$customMarkers = markers;
  chart.update();
}

function render() {
  document.querySelectorAll('#profileBtns .pill-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.id === state.profileId);
  });
  document.querySelectorAll('#benchmarkBtns .pill-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.id === state.benchmarkId);
  });
  document.getElementById('customBadge').hidden = state.profileId !== 'custom';

  document.getElementById('valStudy').textContent = `${state.studyYears} 岁`;
  document.getElementById('valLifespan').textContent = `${state.lifespan} 岁`;
  document.getElementById('valRate').textContent = `${state.rate.toFixed(1)}%`;
  document.getElementById('valCost').textContent = `${state.cost.toFixed(2)} 万/年`;
  document.getElementById('valIncome').textContent = `${state.netIncome.toFixed(2)} 万/年`;

  const res = computeModel(state);
  lastResult = res;

  // KPI 1: IRR
  const irrEl = document.getElementById('kpiIrrEnd');
  if (res.irrEnd === null) {
    irrEl.textContent = '无正收益';
    irrEl.className = 'kpi-value neg';
  } else {
    irrEl.textContent = `${res.irrEnd.toFixed(2)}%`;
    irrEl.className = `kpi-value ${res.irrEnd >= state.rate ? 'pos' : 'neg'}`;
  }
  document.getElementById('kpiIrr60').textContent =
    `60岁 IRR ${res.irr60 === null ? '无正收益' : res.irr60.toFixed(2) + '%'}`;

  // KPI 2: 静态回收期
  const sEl = document.getElementById('kpiStaticPP');
  const sNote = document.getElementById('kpiStaticNote');
  if (res.staticPP === null) {
    sEl.textContent = '未回本';
    sEl.className = 'kpi-value neg';
    sNote.textContent = '全程未覆盖投入';
    sNote.className = 'kpi-sub';
  } else if (res.staticFail !== null) {
    sEl.textContent = `${res.staticPP.toFixed(2)} 岁`;
    sEl.className = 'kpi-value warn';
    sNote.textContent = `${res.staticFail.toFixed(1)} 岁跌破`;
    sNote.className = 'kpi-sub warn';
  } else {
    sEl.textContent = `${res.staticPP.toFixed(2)} 岁`;
    sEl.className = 'kpi-value pos';
    sNote.textContent = '终局有效';
    sNote.className = 'kpi-sub';
  }

  // KPI 3: 动态回收期
  const dEl = document.getElementById('kpiDynPP');
  const dNote = document.getElementById('kpiDynNote');
  if (res.dynPP === null) {
    dEl.textContent = '未回本';
    dEl.className = 'kpi-value neg';
    dNote.textContent = `跑输 ${state.rate.toFixed(1)}%`;
    dNote.className = 'kpi-sub';
  } else if (res.dynFail !== null) {
    dEl.textContent = `${res.dynPP.toFixed(2)} 岁`;
    dEl.className = 'kpi-value warn';
    dNote.textContent = `${res.dynFail.toFixed(1)} 岁跌破`;
    dNote.className = 'kpi-sub warn';
  } else {
    dEl.textContent = `${res.dynPP.toFixed(2)} 岁`;
    dEl.className = 'kpi-value pos';
    dNote.textContent = `跑赢 ${state.rate.toFixed(1)}%`;
    dNote.className = 'kpi-sub';
  }

  // KPI 4: 终局 NPV
  document.getElementById('kpiNpvTitle').textContent = `${state.lifespan} 岁终局 NPV`;
  const npvEl = document.getElementById('kpiNpv');
  npvEl.textContent = fmtWanShort(res.endNpv);
  npvEl.className = `kpi-value ${res.endNpv >= 0 ? 'pos' : 'neg'}`;
  document.getElementById('kpiUndisc').textContent = `不折现 ${fmtWanShort(res.endU)}`;

  updateChart(res);
}

renderLatexFormulas();
buildButtons();
bindEvents();
applyTheme();
syncControlsAndRender();
