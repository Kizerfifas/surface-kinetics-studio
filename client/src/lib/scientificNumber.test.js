import { describe, it, expect } from 'vitest';
import {
  shouldUseScientificNotation,
  formatNumberForDisplay,
  parseNumberInput,
} from './scientificNumber';

describe('scientificNumber', () => {
  describe('shouldUseScientificNotation', () => {
    it('detects very large and very small magnitudes', () => {
      expect(shouldUseScientificNotation(1e6)).toBe(true);
      expect(shouldUseScientificNotation(1e-4)).toBe(true);
      expect(shouldUseScientificNotation(1e-3)).toBe(false);
      expect(shouldUseScientificNotation(999999)).toBe(false);
      expect(shouldUseScientificNotation(0)).toBe(false);
      expect(shouldUseScientificNotation('')).toBe(false);
    });
  });

  describe('formatNumberForDisplay', () => {
    it('formats small and large values in e-notation', () => {
      expect(formatNumberForDisplay(1.2e-12)).toMatch(/1\.2e-12/);
      expect(formatNumberForDisplay(1.5e15)).toMatch(/1\.5e\+?15/);
    });

    it('keeps ordinary numbers as plain strings', () => {
      expect(formatNumberForDisplay(42)).toBe('42');
      expect(formatNumberForDisplay(0.5)).toBe('0.5');
    });

    it('handles empty and invalid', () => {
      expect(formatNumberForDisplay('')).toBe('');
      expect(formatNumberForDisplay('not-a-num')).toBe('not-a-num');
    });
  });

  describe('parseNumberInput', () => {
    it('parses plain and scientific strings', () => {
      expect(parseNumberInput('1e-6')).toBe(1e-6);
      expect(parseNumberInput('  3,14 ')).toBe(3.14);
    });

    it('returns empty string or null for edge cases', () => {
      expect(parseNumberInput('')).toBe('');
      expect(parseNumberInput('   ')).toBe('');
      expect(parseNumberInput('abc')).toBeNull();
    });
  });
});