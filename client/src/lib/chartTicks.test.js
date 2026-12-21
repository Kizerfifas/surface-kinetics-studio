import { describe, it, expect } from 'vitest';
import { formatAxisNumber, pickAxisTicks } from './chartTicks';

describe('formatAxisNumber', () => {
  it('formats very small numbers in exponential notation', () => {
    expect(formatAxisNumber(1e-6)).toMatch(/e/i);
  });

  it('returns plain zero', () => {
    expect(formatAxisNumber(0)).toBe('0');
  });
});

describe('pickAxisTicks', () => {
  it('pads equal min/max', () => {
    const t = pickAxisTicks([1, 1, 1]);
    expect(t.max).toBeGreaterThan(t.min);
  });
});