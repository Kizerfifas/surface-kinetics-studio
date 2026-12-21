import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { emptyScheme } from '../server/schemes.js';
import { collectSchemeWarnings } from '../server/schemeValidator.js';

describe('schemeValidator', () => {
  it('accepts default marinov scheme with no errors', async () => {
    const { errors, warnings } = await collectSchemeWarnings(emptyScheme());
    assert.equal(errors.length, 0);
  });

  it('warns on missing catalog rate', async () => {
    const scheme = emptyScheme();
    scheme.rates = scheme.rates.filter((r) => r.id !== 'r5');
    const { warnings } = await collectSchemeWarnings(scheme);
    assert.ok(warnings.some((w) => w.includes('r5')));
  });

  it('warns on unknown variable in expression', async () => {
    const scheme = emptyScheme();
    scheme.rates[0].expr = 'unknown_var * 2';
    const { warnings } = await collectSchemeWarnings(scheme);
    assert.ok(warnings.some((w) => w.includes('unknown_var')));
  });
});