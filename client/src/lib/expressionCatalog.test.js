import { describe, it, expect } from 'vitest';
import {
  applyTextEdit,
  getCompletionItems,
  getWordBeforeCursor,
} from './expressionCatalog';

describe('expressionCatalog', () => {
  it('getCompletionItems merges presets, functions, and rate ids', () => {
    const items = getCompletionItems('rate', ['r2'], [
      { name: 'custom', insert: 'custom()', desc: 'x' },
    ]);
    expect(items.some((i) => i.name === 'exp')).toBe(true);
    expect(items.some((i) => i.name === 'r2')).toBe(true);
    expect(items.some((i) => i.name === 'custom')).toBe(true);
  });

  it('getWordBeforeCursor extracts identifier prefix', () => {
    expect(getWordBeforeCursor('arrhenius(Vdes', 14)).toBe('Vdes');
    expect(getWordBeforeCursor('1+2', 3)).toBe('');
  });

  it('applyTextEdit splices insert and moves caret', () => {
    const out = applyTextEdit('ab', 1, 1, 'Z', -1);
    expect(out.value).toBe('aZb');
    expect(out.selectionStart).toBe(1);
  });
});