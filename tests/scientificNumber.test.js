import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatNumberForDisplay,
  parseNumberInput,
  shouldUseScientificNotation,
} from '../client/src/lib/scientificNumber.js';

describe('scientificNumber', () => {
  it('formats large values in exponential notation', () => {
    assert.equal(formatNumberForDisplay(1.5e15), '1.5e15');
    assert.ok(shouldUseScientificNotation(1.5e15));
  });

  it('keeps moderate integers plain', () => {
    assert.equal(formatNumberForDisplay(51000), '51000');
    assert.equal(shouldUseScientificNotation(51000), false);
  });

  it('parses exponential input', () => {
    assert.equal(parseNumberInput('1.5e15'), 1.5e15);
    assert.equal(parseNumberInput('1500000000000000'), 1.5e15);
  });
});