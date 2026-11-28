# 全生命周期经济账折现模拟器

剔除通胀后的全生命周期折现现金流模型（实际口径 DCF），支持实时测算双口径实际 IRR、静/动态资金回收期及退休期二次跌破校验。

## 在线预览（GitHub Pages）

- [https://chen-yu-zhou.github.io/lifecycle-dcf-simulator/](https://chen-yu-zhou.github.io/lifecycle-dcf-simulator/)

## 特性

- **清爽极简风格**：保留原版高密度卡片风格，支持浅色 / 深色一键切换。
- **高对比双曲线**：不折现累计现金流（活力橙虚线）与折现累计 NPV（宝石蓝实线）清晰区分，回本与二次跌破胶囊标签独立着色。
- **横竖屏紧凑联动**：
  - 宽屏下图表与 5 项核心滑块左右紧贴同屏调节；
  - 竖屏/移动端下 KPI 与图表自动吸顶固定，紧邻滑块与预设按钮，边调参边看图，滑至底部公式区时自动释放吸顶。
- **标准 LaTeX 公式渲染**：内置离线 KaTeX，完整呈现费雪效应约消、分段现金流、双口径 IRR 与线性插值公式。
- **底层算法逐位一致**：通过 [`tests/verify-model.mjs`](./tests/verify-model.mjs) 对 504 组参数组合进行逐位数值校验。

## 本地构建与测试

```bash
npm install
npm test
npm run build
```
