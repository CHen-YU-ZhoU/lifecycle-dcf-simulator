# 全生命周期经济账折现模拟器（Material Design 3）

基于 **Google 官方 Material Design 3 规范**（`@material/web@2.5.0` Web Components + `@material/material-color-utilities@0.4.0` HCT 动态色彩引擎）构建的**剔除通胀全生命周期折现现金流模型（实际口径 DCF）**交互式模拟器。

## 在线预览（GitHub Pages）

- **直接打开在线交互页面：** [https://chen-yu-zhou.github.io/lifecycle-dcf-simulator/](https://chen-yu-zhou.github.io/lifecycle-dcf-simulator/)

> 说明：GitHub 仓库文件页默认仅展示 HTML 源码，开启 **GitHub Pages** 后即可通过上述 `github.io` 链接直接渲染并交互体验完整应用。

---

## Material Design 3 架构特性

- **100% 官方 M3 源码控件（`@material/web@2.5.0`）**：
  - 卡片体系：`<md-elevated-card>`（4 项核心 KPI 看板）、`<md-outlined-card>`（参数控制台与图表工作区）、`<md-filled-card>`（终局结论与三阶段比例条）
  - 交互控件：`<md-chip-set>` / `<md-filter-chip>` / `<md-assist-chip>`、`<md-slider ticks labeled>`、`<md-switch icons>`、`<md-tabs>` / `<md-primary-tab>`、`<md-menu>` / `<md-menu-item>`、`<md-dialog>`、`<md-filled-tonal-button>`、`<md-outlined-button>`、`<md-icon-button toggle>`、`<md-divider>`、`<md-icon>`
  - 官方排版规范：直接挂载 `@material/web/typography/md-typescale-styles.js`
- **Material You HCT 动态取色引擎（`@material/material-color-utilities@0.4.0`）**：
  - 使用 `Hct` + `SchemeTonalSpot` + `MaterialDynamicColors` 实时生成全部 `--md-sys-color-*`（含 5 档 Surface Container 色彩层级）
  - 内置 5 套动态主题色与浅色 / 深色模式一键切换，Chart.js 曲线与语义色（正收益 / 预警 / 负值）自动通过 `Blend.harmonize` 同步协调
- **双视图分析**：
  - **累计曲线视图**：实时绘制不折现累计曲线 $U(k)$ 与折现净现值曲线 $NPV(k)$，支持阶段背景色与回本/二次跌破标记开关
  - **年度现金流明细视图**：按阶段或关键节点筛选逐年 $CF_t$、$PV_t$、$U(k)$、$NPV(k)$，并支持一键导出 UTF-8 CSV

---

## 核心算法（与原模型逐位一致）

底层财务计算逻辑封装在 [`src/model.js`](./src/model.js) 中，已通过 [`tests/verify-model.mjs`](./tests/verify-model.mjs) 对 504 组参数组合进行逐位数值一致性校验：

1. **费雪效应不变价口径**：直接代入实际现金流与扣除同期通胀后的实际机会成本 $r$，$PV_t = CF_{t,\text{实际}} / (1 + r)^t$。
2. **三阶段分段现金流**：出生起点（$t=0$）、脱产学习期（$1 \le t \le T_1$，$-C$）、工作生产期（$T_1 < t \le 60$，$+I$）、退休期（$60 < t \le N$，$-C$）。
3. **四大核心指标**：累计不折现/折现曲线、二分法求解双口径实际 IRR（全周期 $N$ 岁 vs 60 岁经济寿命）、线性插值静/动态回收期、非传统现金流（负 → 正 → 负）退休期二次跌破二次校验。
4. **一键判定**：以全周期 IRR 对比 $r$（等价于 $NPV(N)$ 正负）判定收益率，以动态回收期与终局跌破判定流动性与久期风险。

---

## 本地开发与构建

```bash
npm install
npm test        # 校验模型算法正确性与逐位一致性
npm run build   # 使用 esbuild 打包官方 @material/web 与依赖至 dist/bundle.js
```
