import { describe, it, expect } from 'vitest';
import { formatTableCellValue, coerceNumericCell } from './tableFormat';

describe('formatTableCellValue', () => {
  it('formats very small numbers without showing zero', () => {
    expect(formatTableCellValue(1.2e-12)).toMatch(/e/i);
    expect(formatTableCellValue(1.2e-12)).not.toBe('0');
  });

  it('coerces numeric strings', () => {
    expect(coerceNumericCell('3.14')).toBe(3.14);
  });
});