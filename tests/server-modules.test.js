import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import path from 'path';
import ExcelJS from 'exceljs';
import { pickAxisTicks } from '../server/chartTicks.js';
import { mergeDatabaseIntoConfig } from '../server/databases.js';
import { expandFormula, validateSchemeExpressions, mergeRegistries } from '../server/formulaPresets.js';
import { readRunLocationIndex, setRunLocation } from '../server/runLocations.js';
import {
  linspace,
  logspace,
  rangeFromSpec,
  computeAtomFlux,
} from '../server/sweep.js';
import { coerceNumericCell, formatTableCellValue } from '../server/tableFormat.js';
import {
  pickXlsxExportSheets,
  buildChartSeries,
  xlsxDataToCsv,
} from '../server/results.js';
import { readProgressFromXlsx } from '../server/runProgress.js';
import { presetTwoComponent } from '../server/simConfig.js';
import { emptyScheme } from '../server/schemes.js';
import { settingsPath } from '../server/studioSettings.js';

describe('chartTicks pickAxisTicks', () => {
  it('pads degenerate range', () => {
    const t = pickAxisTicks([5, 5, 5], 4);
    assert.ok(t.min < t.max);
    assert.equal(t.splitNumber, 4);
  });

  it('empty values default range', () => {
    const t = pickAxisTicks([], 6);
    assert.equal(t.min, 0);
    assert.equal(t.max, 1);
  });
});

describe('databases mergeDatabaseIntoConfig', () => {
  it('merges consts kind', () => {
    const base = presetTwoComponent();
    const next = mergeDatabaseIntoConfig(
      base,
      { consts: { fDensity: 9.87e14 } },
      'consts',
    );
    assert.equal(next.consts.fDensity, 9.87e14);
    assert.equal(next.elements.length, base.elements.length);
  });
});

describe('formulaPresets expand and validate', () => {
  it('expandFormula expands arrhenius preset', () => {
    const reg = mergeRegistries({});
    const out = expandFormula('arrhenius(Vdes, Edes)', reg);
    assert.ok(out.includes('Vdes'));
    assert.notEqual(out, 'arrhenius(Vdes, Edes)');
  });

  it('validateSchemeExpressions accepts empty scheme', () => {
    assert.doesNotThrow(() => validateSchemeExpressions(emptyScheme()));
  });
});

describe('runLocations set and read', () => {
  const testRunId = 'result _studio_index_test';
  const testDir = '/tmp/studio-run-location-test-dir';
  let indexBackup;

  before(async () => {
    const idxPath = path.join(path.dirname(settingsPath()), 'run-locations.json');
    try {
      indexBackup = await fs.readFile(idxPath, 'utf8');
    } catch {
      indexBackup = null;
    }
    await setRunLocation(testRunId, testDir);
  });

  after(async () => {
    const idxPath = path.join(path.dirname(settingsPath()), 'run-locations.json');
    if (indexBackup == null) {
      await fs.rm(idxPath, { force: true });
    } else {
      await fs.writeFile(idxPath, indexBackup, 'utf8');
    }
  });

  it('setRunLocation updates index', async () => {
    const idx = await readRunLocationIndex();
    assert.equal(idx[testRunId], testDir);
  });
});

describe('sweep linspace logspace rangeFromSpec computeAtomFlux', () => {
  it('linspace endpoints', () => {
    const v = linspace(0, 10, 3);
    assert.deepEqual(v, [0, 5, 10]);
  });

  it('logspace is geometric', () => {
    const v = logspace(1, 1000, 3);
    assert.equal(v[0], 1);
    assert.equal(v[2], 1000);
  });

  it('rangeFromSpec explicit values', () => {
    assert.deepEqual(rangeFromSpec({ values: [1, 2, 3] }), [1, 2, 3]);
  });

  it('rangeFromSpec rejects missing bounds', () => {
    assert.throws(() => rangeFromSpec({ count: 3 }));
  });

  it('computeAtomFlux positive at 300K', () => {
    const flux = computeAtomFlux(14, 1e16, 300);
    assert.ok(flux > 0);
  });
});

describe('tableFormat coerceNumericCell', () => {
  it('parses numeric strings and blanks', () => {
    assert.equal(coerceNumericCell('1.5e-11'), 1.5e-11);
    assert.equal(coerceNumericCell(''), null);
    assert.equal(coerceNumericCell('abc'), null);
    assert.match(formatTableCellValue(1.5e-11), /e/i);
  });
});

describe('results pickXlsxExportSheets and buildChartSeries', () => {
  const table = {
    headers: ['Simulation time', 'Density F'],
    data: [
      { 'Simulation time': 1e-8, 'Density F': 0.1 },
      { 'Simulation time': 2e-8, 'Density F': 0.2 },
    ],
    sheetName: 'Data',
    sheets: [
      {
        sheetName: 'Data',
        headers: ['Simulation time', 'Density F'],
        data: [
          { 'Simulation time': 1e-8, 'Density F': 0.1 },
          { 'Simulation time': 2e-8, 'Density F': 0.2 },
        ],
      },
    ],
  };

  it('pickXlsxExportSheets honors sheet filter', () => {
    const sheets = pickXlsxExportSheets(table, 'Data');
    assert.equal(sheets.length, 1);
    assert.equal(sheets[0].sheetName, 'Data');
  });

  it('buildChartSeries builds Density F series', () => {
    const charts = buildChartSeries(table);
    const density = charts.find((c) => c.title === 'Density F');
    assert.ok(density);
    assert.equal(density.y.length, 2);
    assert.ok(density.x.every((v) => Number.isFinite(v)));
  });

  it('xlsxDataToCsv scientific small times', () => {
    const csv = xlsxDataToCsv({
      headers: ['Simulation time', 'Density F'],
      data: [{ 'Simulation time': 1.5e-11, 'Density F': 1 }],
    });
    assert.match(csv, /e/i);
  });
});

describe('runProgress readProgressFromXlsx', () => {
  const tmpRun = path.join('/tmp', 'studio-read-progress-xlsx');

  before(async () => {
    await fs.mkdir(tmpRun, { recursive: true });
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Data');
    ws.addRow(['Simulation time', 'Step N', 'Density F']);
    ws.addRow([1e-9, 10, 0.3]);
    ws.addRow([2e-9, 20, 0.4]);
    await wb.xlsx.writeFile(path.join(tmpRun, 'progress.xlsx'));
  });

  after(async () => {
    await fs.rm(tmpRun, { recursive: true, force: true });
  });

  it('readProgressFromXlsx reads last row', async () => {
    const p = await readProgressFromXlsx(tmpRun);
    assert.ok(p);
    assert.equal(p.xlsxFile, 'progress.xlsx');
    assert.equal(p.rowCount, 2);
    assert.equal(p.step, 20);
    assert.ok(Math.abs(p.simulatedTime - 2e-9) < 1e-15);
  });
});