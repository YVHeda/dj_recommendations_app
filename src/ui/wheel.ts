// The Camelot wheel, drawn as SVG, and the colour each key gets.
//
// Each wheel number gets its own hue, spaced evenly around the colour
// circle, so neighbouring keys (the ones that mix) have neighbouring
// colours. Minor keys (A, inner ring) are a little deeper than major keys
// (B, outer ring). A result's key chip uses the same colour as its segment.

import { isKeyAllowed, keyRelationship, parseCamelot } from '../engine/camelot';
import type { KeyStrictness } from '../engine/types';

const MINOR_NAMES = ['G♯ minor', 'D♯ minor', 'B♭ minor', 'F minor', 'C minor', 'G minor', 'D minor', 'A minor', 'E minor', 'B minor', 'F♯ minor', 'C♯ minor'];
const MAJOR_NAMES = ['B major', 'F♯ major', 'D♭ major', 'A♭ major', 'E♭ major', 'B♭ major', 'F major', 'C major', 'G major', 'D major', 'A major', 'E major'];

/** "8A" -> "A minor". */
export function keyName(code: string): string {
  const k = parseCamelot(code);
  if (!k) return '';
  return (k.letter === 'A' ? MINOR_NAMES : MAJOR_NAMES)[k.number - 1];
}

function hue(n: number): number {
  return (150 + (n - 1) * 30) % 360;
}

/** CSS colour for a Camelot key. */
export function keyColor(code: string): string {
  const k = parseCamelot(code);
  if (!k) return 'oklch(0.7 0 0)';
  return k.letter === 'A' ? `oklch(0.70 0.14 ${hue(k.number)})` : `oklch(0.82 0.12 ${hue(k.number)})`;
}

function polar(cx: number, cy: number, r: number, deg: number): [number, number] {
  const rad = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
}

function segment(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number): string {
  const [x0, y0] = polar(cx, cy, r1, a0);
  const [x1, y1] = polar(cx, cy, r1, a1);
  const [x2, y2] = polar(cx, cy, r0, a1);
  const [x3, y3] = polar(cx, cy, r0, a0);
  const f = (n: number) => n.toFixed(2);
  return `M${f(x0)} ${f(y0)}A${r1} ${r1} 0 0 1 ${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}A${r0} ${r0} 0 0 0 ${f(x3)} ${f(y3)}Z`;
}

/**
 * The wheel with `current` lit, keys that mix with it (under the chosen
 * strictness) half lit, and the rest faint. 12 sits at the top, as on the
 * printed wheel.
 */
export function wheelSvg(current: string, strictness: KeyStrictness): string {
  const size = 132;
  const c = size / 2;
  const paths: string[] = [];
  for (const letter of ['B', 'A'] as const) {
    const [r0, r1] = letter === 'B' ? [44, 64] : [25, 43];
    for (let n = 1; n <= 12; n++) {
      const code = `${n}${letter}`;
      const mid = (n % 12) * 30;
      const rel = keyRelationship(current, code);
      const state = rel === 'same' ? 'now' : isKeyAllowed(rel, strictness) ? 'mix' : 'off';
      paths.push(
        `<path class="wseg wseg-${state}" d="${segment(c, c, r0, r1, mid - 14.4, mid + 14.4)}" style="fill:${keyColor(code)}"><title>${code} ${keyName(code)}</title></path>`,
      );
    }
  }
  return `<svg class="wheel" viewBox="0 0 ${size} ${size}" role="img" aria-label="Camelot wheel: ${current} ${keyName(current)} is playing; lit segments mix with it">
${paths.join('')}
<text x="${c}" y="${c + 7}" class="wheel-key">${current}</text>
</svg>`;
}

/**
 * The whole wheel in colour with every key named, for the start screen: a
 * reference to read before anything is playing.
 */
export function wheelReferenceSvg(): string {
  const size = 132;
  const c = size / 2;
  const parts: string[] = [];
  for (const letter of ['B', 'A'] as const) {
    const [r0, r1] = letter === 'B' ? [44, 64] : [25, 43];
    for (let n = 1; n <= 12; n++) {
      const code = `${n}${letter}`;
      const mid = (n % 12) * 30;
      const [x, y] = polar(c, c, (r0 + r1) / 2, mid);
      parts.push(
        `<path class="wseg" d="${segment(c, c, r0, r1, mid - 14.4, mid + 14.4)}" style="fill:${keyColor(code)}"><title>${code} ${keyName(code)}</title></path>`,
        `<text x="${x.toFixed(2)}" y="${y.toFixed(2)}" class="wheel-code">${code}</text>`,
      );
    }
  }
  return `<svg class="wheel" viewBox="0 0 ${size} ${size}" role="img" aria-label="Camelot wheel: keys next to each other mix">${parts.join('')}</svg>`;
}
