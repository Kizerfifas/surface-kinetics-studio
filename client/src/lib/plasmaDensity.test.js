import { describe, it, expect } from 'vitest';
import { plasmaDensitySummary } from './plasmaDensity';

describe('plasmaDensitySummary', () => {
  it('computes total and implied S from fi', () => {
    const s = plasmaDensitySummary({ fDensity: 1e14, sDensity: 1e14, fi: 0.5 });
    expect(s.total).toBeCloseTo(2e14);
    expect(s.impliedS).toBeCloseTo(1e14);
    expect(s.mismatch).toBe(false);
  });

  it('flags mismatch when sDensity diverges from fi×(F+S)', () => {
    const s = plasmaDensitySummary({ fDensity: 1e14, sDensity: 5e12, fi: 0.5 });
    expect(s.mismatch).toBe(true);
    expect(s.relTol).toBe(0.02);
  });

  it('returns null totals for invalid input', () => {
    expect(plasmaDensitySummary({ fDensity: 'x', sDensity: 1, fi: 0.5 }).total).toBeNull();
  });

  it('respects custom relative tolerance', () => {
    const loose = plasmaDensitySummary({ fDensity: 1e14, sDensity: 9.9e13, fi: 0.5 }, 0.01);
    const strict = plasmaDensitySummary({ fDensity: 1e14, sDensity: 9.9e13, fi: 0.5 }, 0.001);
    expect(loose.mismatch).toBe(false);
    expect(strict.mismatch).toBe(true);
  });
});