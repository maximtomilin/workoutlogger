// Hue is from 0 to 360, saturation and value (brightness) from 0 to 1
export type Hsv = { h: number; s: number; v: number };

const WHITE = '#FFFFFF';
const INK = '#17181A';

// Accepts "3457e0", "#3457E0" and "#35e". Returns "#rrggbb" in lowercase, or null.
export function parseHex(text: string): string | null {
  const digits = text.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{6}$/.test(digits)) return `#${digits}`;
  if (/^[0-9a-f]{3}$/.test(digits)) return `#${[...digits].map((d) => d + d).join('')}`;
  return null;
}

// Red, green and blue, from 0 to 1
const toRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

export function hexToHsv(hex: string): Hsv {
  const [r, g, b] = toRgb(hex);
  const max = Math.max(r, g, b);
  const range = max - Math.min(r, g, b);
  let h = 0;
  if (range > 0) {
    if (max === r) h = ((g - b) / range + 6) % 6;
    else if (max === g) h = (b - r) / range + 2;
    else h = (r - g) / range + 4;
  }
  return { h: h * 60, s: max === 0 ? 0 : range / max, v: max };
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const channel = (n: number) => {
    const k = (n + h / 60) % 6;
    const value = v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
    return Math.round(value * 255).toString(16).padStart(2, '0');
  };
  return `#${channel(5)}${channel(3)}${channel(1)}`;
}

function luminance(hex: string): number {
  const [r, g, b] = toRgb(hex).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

// White or near-black, whichever is easier to read on this color
export const textOn = (fill: string): string =>
  contrast(fill, WHITE) >= contrast(fill, INK) ? WHITE : INK;

// The color itself, or the nearest shade of it that stands out as a thin line on the background
export function lineOn(color: string, background: string): string {
  const target = textOn(background);
  const from = toRgb(color);
  const to = toRgb(target);
  for (let step = 0; step < 20; step++) {
    const mixed = from.map((c, i) => Math.round((c + ((to[i] - c) * step) / 20) * 255));
    const hex = `#${mixed.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
    if (contrast(hex, background) >= 3) return hex;
  }
  return target;
}
