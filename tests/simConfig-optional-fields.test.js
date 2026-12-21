import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  configToYamlText,
  normalizeConfig,
  listConfigChanges,
} from '../server/simConfig.js';

describe('simConfig optional fields', () => {
  it('omits stickF when default 1 and writes erlhS when set', () => {
    const cfg = normalizeConfig({
      elements: [
        {
          name: 'N',
          mass: 14,
          edes: 1,
          edif: 1,
          vdes: 1,
          vdif: 1,
          er: 1,
          erlh: 0,
          agDensity: 1e14,
          erlhS: 12000,
          stickF: 1,
          stickS: 0.8,
        },
      ],
      consts: { fDensity: 1, fi: 0.1, sDensity: 1 },
      centerPlacement: 'uniform',
    });
    const text = configToYamlText(cfg);
    assert.match(text, /erlhS:\s*12000/);
    assert.match(text, /stickS:\s*0.8/);
    assert.doesNotMatch(text, /stickF:/);
    assert.match(text, /centerPlacement:\s*uniform/);
  });

  it('listConfigChanges reports element field updates', () => {
    const a = normalizeConfig({
      elements: [{ name: 'N', mass: 14, edes: 1, edif: 1, vdes: 1, vdif: 1, er: 1, erlh: 0, agDensity: 1 }],
      consts: { fDensity: 1, fi: 0.1, sDensity: 1 },
    });
    const b = normalizeConfig({
      ...a,
      consts: { ...a.consts, fi: 0.2 },
    });
    const paths = listConfigChanges(a, b);
    assert.ok(paths.includes('consts.fi'));
  });
});