/**
 * Official Material Design 3 Dynamic Color Engine
 * Uses @material/material-color-utilities (HCT + SchemeTonalSpot + MaterialDynamicColors)
 * to generate the complete set of official --md-sys-color-* tokens including all
 * Surface Container elevation roles and harmonized semantic finance tokens.
 */

import {
  Hct,
  SchemeTonalSpot,
  MaterialDynamicColors,
  argbFromHex,
  hexFromArgb,
  Blend,
  CorePalette,
} from '@material/material-color-utilities';

export const THEME_SEEDS = [
  { id: 'ocean',      label: '金融靛蓝', hex: '#1B5E8A' },
  { id: 'cobalt',     label: '深海群青', hex: '#2856A8' },
  { id: 'sage',       label: '松林青翠', hex: '#2E6A44' },
  { id: 'baseline',   label: 'M3 经典紫', hex: '#6750A4' },
  { id: 'terracotta', label: '暖陶赤褐', hex: '#8F4C38' },
];

const mdc = new MaterialDynamicColors();

/**
 * Generates harmonized semantic colors (positive / warning / negative)
 * following Material 3 Extended Color Roles (TonalPalette tones 40/90/10 in light, 80/30/90 in dark).
 */
function buildSemanticRole(sourceArgb, targetHex, isDark) {
  const harmonized = Blend.harmonize(argbFromHex(targetHex), sourceArgb);
  const tones = CorePalette.of(harmonized).a1;
  if (isDark) {
    return {
      color: hexFromArgb(tones.tone(80)),
      onColor: hexFromArgb(tones.tone(20)),
      container: hexFromArgb(tones.tone(30)),
      onContainer: hexFromArgb(tones.tone(90)),
    };
  }
  return {
    color: hexFromArgb(tones.tone(40)),
    onColor: hexFromArgb(tones.tone(100)),
    container: hexFromArgb(tones.tone(90)),
    onContainer: hexFromArgb(tones.tone(10)),
  };
}

/**
 * Applies full Material Design 3 Dynamic Color system tokens to :root.
 * Returns a plain map of resolved hex colors for canvas/Chart.js synchronization.
 */
export function applyMaterialTheme(seedHex, isDark) {
  const root = document.documentElement;
  const sourceArgb = argbFromHex(seedHex);
  const hct = Hct.fromInt(sourceArgb);
  const scheme = new SchemeTonalSpot(hct, isDark, 0.0);

  const tokens = {};
  for (const dc of mdc.allColors) {
    const cssName = dc.name.replace(/_/g, '-');
    const hex = hexFromArgb(dc.getArgb(scheme));
    root.style.setProperty(`--md-sys-color-${cssName}`, hex);
    tokens[cssName] = hex;
  }

  // Standard shadow & scrim tokens referenced by @material/web elevation & dialog
  const shadowHex = hexFromArgb(mdc.shadow().getArgb(scheme));
  const scrimHex = hexFromArgb(mdc.scrim().getArgb(scheme));
  const surfaceVariantHex = hexFromArgb(mdc.surfaceVariant().getArgb(scheme));
  const surfaceTintHex = hexFromArgb(mdc.surfaceTint().getArgb(scheme));
  root.style.setProperty('--md-sys-color-shadow', shadowHex);
  root.style.setProperty('--md-sys-color-scrim', scrimHex);
  root.style.setProperty('--md-sys-color-surface-variant', surfaceVariantHex);
  root.style.setProperty('--md-sys-color-surface-tint', surfaceTintHex);

  // Extended financial semantic roles harmonized with seed color
  const positive = buildSemanticRole(sourceArgb, '#1B7D46', isDark);
  const warning = buildSemanticRole(sourceArgb, '#B86E00', isDark);
  const teal = buildSemanticRole(sourceArgb, '#0F766E', isDark);

  root.style.setProperty('--app-color-positive', positive.color);
  root.style.setProperty('--app-color-on-positive', positive.onColor);
  root.style.setProperty('--app-color-positive-container', positive.container);
  root.style.setProperty('--app-color-on-positive-container', positive.onContainer);

  root.style.setProperty('--app-color-warning', warning.color);
  root.style.setProperty('--app-color-on-warning', warning.onColor);
  root.style.setProperty('--app-color-warning-container', warning.container);
  root.style.setProperty('--app-color-on-warning-container', warning.onContainer);

  root.style.setProperty('--app-color-static-line', teal.color);
  root.style.setProperty('--app-color-static-container', teal.container);

  root.dataset.themeMode = isDark ? 'dark' : 'light';
  root.style.colorScheme = isDark ? 'dark' : 'light';

  return {
    ...tokens,
    isDark,
    positive: positive.color,
    positiveContainer: positive.container,
    warning: warning.color,
    warningContainer: warning.container,
    staticLine: teal.color,
  };
}

export function hexToRgba(hex, alpha) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
