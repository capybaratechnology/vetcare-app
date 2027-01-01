import { useSyncExternalStore } from 'react';
// Clinic colors: a primary and an accent chosen in Configuración. null = the original VetCare
// palette. Every other tone is derived here, keeping the lightness of the original palette so
// texts stay readable whatever color the clinic picks.
export type BrandColors = { primary: string | null; accent: string | null };
export const DEFAULT_COLORS = { primary: '#0b1a6e', accent: '#ef2414' };
export const COLOR_PRESETS: { name: string; primary: string; accent: string }[] = [
  { name: 'Azul marino', ...DEFAULT_COLORS },
  { name: 'Azul', primary: '#1257a8', accent: '#d4570a' },
  { name: 'Turquesa', primary: '#0b5f6b', accent: '#d9482f' },
  { name: 'Verde', primary: '#14593f', accent: '#c8540f' },
  { name: 'Morado', primary: '#55288f', accent: '#d62f7f' },
  { name: 'Rosado', primary: '#a3195b', accent: '#6b3fa0' },
  { name: 'Vino', primary: '#7d1638', accent: '#a8650c' },
  { name: 'Terracota', primary: '#8f3a16', accent: '#1f7a72' },
  { name: 'Grafito', primary: '#333845', accent: '#b45f06' },
];
type Rgb = [number, number, number];
const parse = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as Rgb;
const toHex = (rgb: Rgb) =>
  '#' + rgb.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
function luminance(hex: string) {
  const [r, g, b] = parse(hex).map((v) =>
    v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
function hsl(hex: string) {
  const [r, g, b] = parse(hex);
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    d = max - min,
    l = (max + min) / 2;
  if (!d) return { h: 0, s: 0 };
  const h =
    max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: d / (1 - Math.abs(2 * l - 1)) };
}
function fromHsl(h: number, s: number, l: number): string {
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return toHex([f(0), f(8), f(4)]);
}
// Same hue and saturation at the requested luminance.
function atLuminance(h: number, s: number, target: number) {
  let low = 0,
    high = 1;
  for (let i = 0; i < 20; i++) {
    const mid = (low + high) / 2;
    if (luminance(fromHsl(h, s, mid)) < target) low = mid;
    else high = mid;
  }
  return fromHsl(h, s, low);
}
const HEX = /^#[0-9a-f]{6}$/i;
const valid = (c: string | null | undefined, fallback: string) =>
  c && HEX.test(c) ? c.toLowerCase() : fallback;
// Highest luminance that keeps the given contrast against white.
const maxFor = (ratio: number) => 1.05 / ratio - 0.05;
const DARK_PRIMARY = '#7b8ff7',
  DARK_ACCENT = '#df3224';
// The two colors as they are painted: darkened on light mode or lifted on dark mode when needed.
export function mainColors(brand: BrandColors, dark: boolean) {
  const p = valid(brand.primary, DEFAULT_COLORS.primary),
    a = valid(brand.accent, DEFAULT_COLORS.accent);
  const fit = (c: string, ok: boolean, target: number) => {
    if (ok) return c;
    const { h, s } = hsl(c);
    return atLuminance(h, s, target);
  };
  if (dark)
    return {
      primary:
        p === DEFAULT_COLORS.primary
          ? DARK_PRIMARY
          : fit(p, luminance(p) >= luminance(DARK_PRIMARY), luminance(DARK_PRIMARY)),
      accent:
        a === DEFAULT_COLORS.accent
          ? DARK_ACCENT
          : fit(a, luminance(a) >= luminance(DARK_ACCENT), luminance(DARK_ACCENT)),
    };
  return {
    // 5.6 also leaves room for primary text over the pale tinted surfaces.
    primary: fit(p, contrast(p, '#ffffff') >= 5.5, maxFor(5.6)),
    accent: fit(a, contrast(a, '#ffffff') >= 4, maxFor(4.1)),
  };
}
// Bluish tones of the original palette take the hue of the clinic; the rest (white, greens and
// oranges that mean a state) stay the same.
export function retint(value: string, primary: string, strong = false) {
  const base = value.slice(0, 7),
    from = hsl(base);
  if (from.s === 0 || from.h < 215 || from.h > 260) return value;
  const to = hsl(primary);
  const s = strong ? to.s : from.s * Math.min(1, to.s / 0.5);
  return atLuminance(to.h, s, luminance(base)) + value.slice(7);
}
const PRIMARY = '--c-176b55',
  PRIMARY_DEEP = '--c-155a47',
  SHADOWS = ['--c-17463330', '--c-1f443821'],
  ACCENTS = ['--c-197356', '--c-d4a557', '--c-dca440'];
export function token(
  key: string,
  value: string,
  brand: BrandColors,
  scope: 'light' | 'dark' | 'panel',
) {
  const main = mainColors(brand, scope === 'dark');
  if (ACCENTS.includes(key)) return main.accent;
  if (key === PRIMARY && scope !== 'panel') return main.primary;
  if (key === PRIMARY_DEEP && scope === 'light') {
    const { h, s } = hsl(main.primary);
    return atLuminance(h, s, luminance(main.primary) * 0.6);
  }
  return retint(
    value,
    main.primary,
    key === PRIMARY || key === PRIMARY_DEEP || SHADOWS.includes(key),
  );
}
const isDefault = (b: BrandColors) =>
  valid(b.primary, DEFAULT_COLORS.primary) === DEFAULT_COLORS.primary &&
  valid(b.accent, DEFAULT_COLORS.accent) === DEFAULT_COLORS.accent;
const STYLE_ID = 'clinic-colors';
// Repeats the token blocks of styles.css (light, dark and dark brand panels) with new values.
function buildCss(brand: BrandColors) {
  let css = '';
  for (const sheet of document.styleSheets) {
    if ((sheet.ownerNode as Element | null)?.id === STYLE_ID) continue;
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue; // Style sheet of another origin (browser extensions).
    }
    for (const rule of rules) {
      if (!(rule instanceof CSSStyleRule) || !rule.selectorText.startsWith(':root'))
        continue;
      const scope = rule.selectorText.includes('.login-story')
        ? 'panel'
        : rule.selectorText.includes('dark')
          ? 'dark'
          : 'light';
      let body = '';
      for (const key of rule.style) {
        const value = rule.style.getPropertyValue(key).trim();
        if (key.startsWith('--c-') && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(value))
          body += key + ':' + token(key, value, brand, scope) + ';';
      }
      if (body) css += rule.selectorText + '{' + body + '}\n';
    }
  }
  return css;
}
let current: BrandColors = { primary: null, accent: null };
const listeners = new Set<() => void>();
export function paintThemeColor() {
  const dark = document.documentElement.dataset.theme === 'dark';
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', dark ? '#11131b' : mainColors(current, false).primary);
}
export function setBrand(primary?: string | null, accent?: string | null) {
  const next = { primary: primary ?? null, accent: accent ?? null };
  if (next.primary === current.primary && next.accent === current.accent) return;
  current = next;
  document.getElementById(STYLE_ID)?.remove();
  if (!isDefault(next)) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = buildCss(next);
    document.head.append(style);
  }
  paintThemeColor();
  listeners.forEach((l) => l());
}
export const useBrand = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
    () => current,
  );
