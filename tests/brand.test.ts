import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COLOR_PRESETS, DEFAULT_COLORS, contrast, mainColors, token } from '../src/brand.ts';
const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const block = (start: string) => {
  const from = css.indexOf(start);
  const map: Record<string, string> = {};
  for (const [, k, v] of css.slice(from, css.indexOf('}', from)).matchAll(/(--c-\w+):\s*(#\w+);/g)) map[k] = v;
  return map;
};
const scopes = {
  light: block(':root {'),
  dark: block(':root[data-theme="dark"] {'),
  panel: block(":root[data-theme='dark'] .login-story"),
};
test('presets are painted exactly as shown', () => {
  for (const p of COLOR_PRESETS) {
    const m = mainColors(p, false);
    assert.deepEqual([m.primary, m.accent], [p.primary, p.accent], p.name);
  }
});
test('the original palette and invalid colors keep the original values', () => {
  for (const b of [{ primary: null, accent: null }, { primary: 'red;}', accent: 'url(x)' }])
    assert.deepEqual(mainColors(b, false), DEFAULT_COLORS);
});
test('any color keeps texts readable', () => {
  const steps = ['00', '55', 'aa', 'ff'];
  const colors = steps.flatMap((r) => steps.flatMap((g) => steps.map((b) => '#' + r + g + b)));
  for (const color of [...colors, ...COLOR_PRESETS.map((p) => p.primary)]) {
    const brand = { primary: color, accent: color };
    const at = (scope: keyof typeof scopes, k: string) => token('--c-' + k, scopes[scope]['--c-' + k], brand, scope);
    const check = (scope: keyof typeof scopes, a: string, b: string, min: number) => {
      const ratio = contrast(at(scope, a), at(scope, b));
      assert.ok(ratio >= min, `${color} ${scope} ${a}/${b} ${ratio.toFixed(2)}`);
    };
    for (const scope of ['light', 'dark'] as const) {
      check(scope, '176b55', 'ffffff', 4.5);
      check(scope, '176b55', 'e7f3ee', 4.5);
      check(scope, '697b77', 'ffffff', 4.5);
    }
    check('light', '155a47', 'b4d9c7', 4);
    check('panel', '176b55', 'ffffff', 7);
    check('panel', '155a47', 'b4d9c7', 4.5);
  }
});
