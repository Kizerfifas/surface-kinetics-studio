import { describe, it, expect } from 'vitest';
import { echartsAxisFormatter, formatAxisNumber, pickAxisTicks } from './chartTicks';

describe('formatAxisNumber', () => {
  it('formats very small numbers in exponential notation', () => {
    expect(formatAxisNumber(1e-6)).toMatch(/e/i);
  });

  it('returns plain zero', () => {
    expect(formatAxisNumber(0)).toBe('0');
  });

  it('formats mid-range and invalid values', () => {
    expect(formatAxisNumber(42.5)).toBe('42.5');
    expect(formatAxisNumber(150)).toBe('150');
    expect(formatAxisNumber(NaN)).toBe('NaN');
    expect(echartsAxisFormatter()(1e5)).toMatch(/e/i);
  });
});

describe('pickAxisTicks', () => {
  it('pads equal min/max', () => {
    const t = pickAxisTicks([1, 1, 1]);
    expect(t.max).toBeGreaterThan(t.min);
  });

  it('returns defaults for empty input', () => {
    expect(pickAxisTicks([])).toEqual({ min: 0, max: 1 });
  });
});