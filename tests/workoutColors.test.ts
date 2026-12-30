import { describe, expect, it } from 'vitest';
import { contrast, hexToHsv, hsvToHex, lineOn, parseHex, textOn } from '../src/theme/colorMath';
import { getWorkoutColor, WORKOUT_COLORS } from '../src/theme/workoutColors';

const SAMPLES = ['#000000', '#ffffff', '#ff0000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#ff00ff', '#808080', '#3457e0', '#123abc'];

describe('custom workout colors', () => {
  it('reads color codes the way people type them', () => {
    expect(parseHex(' 3457E0 ')).toBe('#3457e0');
    expect(parseHex('#35E')).toBe('#3355ee');
    for (const wrong of ['', '#', '#12345', '#12345g', 'red']) expect(parseHex(wrong)).toBeNull();
  });

  it('survive the trip through the sliders', () => {
    for (const hex of SAMPLES) expect(hsvToHex(hexToHsv(hex))).toBe(hex);
    expect(hsvToHex({ h: 360, s: 1, v: 1 })).toBe('#ff0000');
  });

  it('keep text and lines readable', () => {
    for (const hex of SAMPLES) {
      expect(contrast(hex, textOn(hex))).toBeGreaterThan(4);
      for (const card of ['#FFFFFF', '#2A2B2F']) {
        expect(contrast(lineOn(hex, card), card)).toBeGreaterThanOrEqual(3);
      }
    }
    for (const { fill } of WORKOUT_COLORS) expect(textOn(fill)).toBe('#FFFFFF');
  });

  it('are used as they are, next to the names', () => {
    expect(getWorkoutColor('#ffe100', 'x')).toMatchObject({ name: '#ffe100', fill: '#ffe100' });
    expect(getWorkoutColor('teal', 'x')).toMatchObject({ name: 'teal', fill: '#0B7A8C' });
    expect(WORKOUT_COLORS.map((c) => c.fill)).toContain(getWorkoutColor('#nope', 'x').fill);
  });
});
