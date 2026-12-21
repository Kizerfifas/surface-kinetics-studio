import { describe, it, expect } from 'vitest';
import { normalizeSchemeFilename, schemeFilenameError } from './schemeFilename';

describe('schemeFilename', () => {
  it('normalizes valid names', () => {
    expect(normalizeSchemeFilename('my-scheme')).toBe('my-scheme.yaml');
    expect(normalizeSchemeFilename('a.yaml')).toBe('a.yaml');
  });

  it('rejects invalid names', () => {
    expect(schemeFilenameError('bad name')).toMatch(/латиница/);
    expect(normalizeSchemeFilename('../x')).toBe('x.yaml');
  });
});