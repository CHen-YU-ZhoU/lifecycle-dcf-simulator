/**
 * 全生命周期经济账折现模型（实际口径 DCF）
 * 底层核心算法与原始版本 100% 保持一致：
 * - 费雪效应剔除通胀（不变购买力口径）
 * - 三阶段分段现金流（出生起点 / 脱产学习期 / 工作生产期至 60 岁 / 退休期）
 * - 二分法求解双口径实际 IRR（全周期 N 岁 & 60 岁经济寿命）
 * - 线性插值静态/动态回收期 & 退休期二次跌破校验
 */

export const RETIRE_AGE = 60;

// 2025 国家统计局真实数据画像（单位：万元/年）
export const PROFILES = [
  {
    id: 'rural_median',
    label: '农村中位数',
    cost: 2.03,
    netIncome: 1.72,
    desc: '2025 农村人均可支配中位数 2.07 万 × 乡村人口/就业比 1.81 → 在职年入 3.74 万，减支出 2.03 万',
  },
  {
    id: 'urban_private',
    label: '城镇私营工资',
    cost: 3.59,
    netIncome: 3.57,
    desc: '2025 城镇私营单位就业人员年平均工资 7.16 万（税前），减城镇人均消费支出 3.59 万',
  },
  {
    id: 'national_avg',
    label: '全国平均',
    cost: 2.95,
    netIncome: 5.46,
    desc: '2025 全国人均可支配收入 4.34 万 × 全国人口/就业比 1.94 → 在职年入 8.41 万，减支出 2.95 万',
  },
  {
    id: 'urban_median',
    label: '城镇中位数',
    cost: 3.59,
    netIncome: 6.67,
    desc: '2025 城镇人均可支配中位数 5.11 万 × 城镇人口/就业比 2.01 → 在职年入 10.26 万，减支出 3.59 万',
  },
  {
    id: 'urban_avg',
    label: '城镇平均',
    cost: 3.59,
    netIncome: 7.75,
    desc: '2025 城镇人均可支配收入 5.65 万 × 城镇人口/就业比 2.01 → 在职年入 11.34 万，减支出 3.59 万',
  },
  {
    id: 'shanghai_avg',
    label: '一线平均（上海）',
    cost: 5.48,
    netIncome: 12.98,
    desc: '2025 上海人均可支配收入 9.20 万 × 城镇人口/就业比 2.01 → 在职年入 18.46 万，减上海人均支出 5.48 万',
  },
];

// 中外宽基指数实际机会成本（扣除同期通胀）
export const BENCHMARKS = [
  { id: 'szse',        label: '深证成指(近15年) 0.3%', rate: 0.3,  cn: true },
  { id: 'hsi',         label: '恒生指数(近15年) 1.6%', rate: 1.6,  cn: true },
  { id: 'csi300',      label: '沪深300(近15年) 3.0%',  rate: 3.0,  cn: true },
  { id: 'global',      label: '全球宽基均值 5.5%',     rate: 5.5,  cn: false },
  { id: 'sp500',       label: '标普500 6.6%',          rate: 6.6,  cn: false },
  { id: 'nasdaq_comp', label: '纳指综指 7.6%',         rate: 7.6,  cn: false },
  { id: 'nasdaq100',   label: '纳指100 11.1%',         rate: 11.1, cn: false },
];

export const DEFAULT_STATE = {
  profileId: 'urban_median',
  benchmarkId: 'hsi',
  studyYears: 25,
  lifespan: 85,
  rate: 1.6,
  cost: 3.59,
  netIncome: 6.67,
};

export function degreeLabel(age) {
  if (age <= 22) return '本科';
  if (age <= 24) return '本/专硕';
  if (age === 25) return '硕士';
  if (age <= 27) return '硕/博';
  return '博士';
}

export function fmtWan(v, sign = true) {
  const prefix = sign && v > 0 ? '+' : '';
  return `${prefix}${v.toFixed(2)} 万元`;
}

// 核心 DCF / IRR / 回本与二次跌破计算（与原算法逐行一致）
export function computeModel({ cost, netIncome, rate, studyYears, lifespan }) {
  const r = rate / 100;
  const rows = [];
  let cumU = 0;
  let cumNpv = 0;

  for (let t = 0; t <= lifespan; t++) {
    let cf = 0;
    let stage = '出生起点';
    if (t >= 1 && t <= studyYears) {
      cf = -cost;
      stage = '脱产学习期';
    } else if (t > studyYears && t <= RETIRE_AGE) {
      cf = netIncome;
      stage = '工作生产期';
    } else if (t > RETIRE_AGE) {
      cf = -cost;
      stage = '退休期';
    }

    const pv = t === 0 ? 0 : cf / Math.pow(1 + r, t);
    cumU += cf;
    cumNpv += pv;
    rows.push({ age: t, stage, cf, pv, cumU, cumNpv });
  }

  // 二分法求实际 IRR（仅求非负根）
  function npvAt(rateDec, endT) {
    let s = 0;
    for (let t = 1; t <= endT; t++) {
      s += rows[t].cf / Math.pow(1 + rateDec, t);
    }
    return s;
  }

  function solveIrr(endT) {
    const v0 = npvAt(0, endT);
    if (v0 < -1e-9) return null;
    if (Math.abs(v0) <= 1e-9) return 0;
    let lo = 0;
    let hi = 3.0;
    for (let i = 0; i < 70; i++) {
      const mid = (lo + hi) / 2;
      if (npvAt(mid, endT) > 0) lo = mid;
      else hi = mid;
    }
    return ((lo + hi) / 2) * 100;
  }

  const irrEnd = solveIrr(lifespan);
  const irr60 = solveIrr(RETIRE_AGE);

  // 线性插值求回本点 & 退休期二次跌破点
  function findPayback(cumKey, flowKey) {
    let pp = null;
    for (let t = studyYears + 1; t <= RETIRE_AGE; t++) {
      if (rows[t][cumKey] >= 0 && rows[t - 1][cumKey] < 0) {
        pp = (t - 1) + Math.abs(rows[t - 1][cumKey]) / rows[t][flowKey];
        break;
      }
    }
    let failAge = null;
    if (pp !== null && rows[lifespan][cumKey] < 0) {
      for (let t = RETIRE_AGE + 1; t <= lifespan; t++) {
        if (rows[t][cumKey] < 0 && rows[t - 1][cumKey] >= 0) {
          failAge = (t - 1) + rows[t - 1][cumKey] / Math.abs(rows[t][flowKey]);
          break;
        }
      }
    }
    return { pp, failAge };
  }

  const staticRes = findPayback('cumU', 'cf');
  const dynRes = findPayback('cumNpv', 'pv');

  return {
    rows,
    irrEnd,
    irr60,
    staticPP: staticRes.pp,
    staticFail: staticRes.failAge,
    dynPP: dynRes.pp,
    dynFail: dynRes.failAge,
    endU: rows[lifespan].cumU,
    endNpv: rows[lifespan].cumNpv,
  };
}
