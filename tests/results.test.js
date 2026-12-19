import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';

async function loadResults() {
  vi.resetModules();
  return import('../server/results.js');
}

describe('resultDirPath', () => {
  it('rejects ids not starting with "result "', async () => {
    const { resultDirPath } = await loadResults();
    expect(() => resultDirPath('../../../etc/passwd')).toThrow(/Invalid result run id/);
    expect(() => resultDirPath('configs/scheme.yaml')).toThrow(/Invalid result run id/);
  });

  it('uses basename only (no directory traversal in join)', async () => {
    const { resultDirPath } = await loadResults();
    const runId = '../../../tmp/result 2020-01-01 12_00_00 T300K';
    const joined = resultDirPath(runId);
    expect(joined.endsWith('result 2020-01-01 12_00_00 T300K')).toBe(true);
    expect(joined).not.toMatch(/\.\./);
  });
});

describe('buildChartSeries', () => {
  it('builds time series from preferred columns', async () => {
    const { buildChartSeries } = await loadResults();
    const xlsx = {
      headers: ['Simulation time', 'Surface coverage', 'N - Surface coverage'],
      data: [
        { 'Simulation time': 0, 'Surface coverage': 0.1, 'N - Surface coverage': 0.05 },
        { 'Simulation time': 1e-6, 'Surface coverage': 0.5, 'N - Surface coverage': 0.25 },
      ],
    };
    const charts = buildChartSeries(xlsx);
    expect(charts.length).toBeGreaterThanOrEqual(2);
    const total = charts.find((c) => c.title === 'Surface coverage');
    expect(total.x).toEqual([0, 1e-6]);
    expect(total.y).toEqual([0.1, 0.5]);
  });

  it('returns empty array for missing data', async () => {
    const { buildChartSeries } = await loadResults();
    expect(buildChartSeries(null)).toEqual([]);
    expect(buildChartSeries({ headers: [], data: [] })).toEqual([]);
  });
});

describe('results I/O with stub surface-atoms dir', () => {
  let tmpRoot;
  let prevPath;

  beforeEach(async () => {
    tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'sks-results-'));
    prevPath = process.env.SURFACE_ATOMS_PATH;
    process.env.SURFACE_ATOMS_PATH = tmpRoot;
  });

  afterEach(async () => {
    if (prevPath === undefined) delete process.env.SURFACE_ATOMS_PATH;
    else process.env.SURFACE_ATOMS_PATH = prevPath;
    await fs.rm(tmpRoot, { recursive: true, force: true });
  });

  it('lists and reads a seeded result run', async () => {
    const { seedStubResultRun } = await import('./helpers/stubSurfaceAtoms.js');
    const runName = await seedStubResultRun(tmpRoot);
    const {
      listResultRuns,
      parseResultXlsx,
      getResultHtmlPath,
      buildChartSeries,
    } = await loadResults();

    const runs = await listResultRuns();
    expect(runs).toHaveLength(1);
    expect(runs[0].id).toBe(runName);
    expect(runs[0].temperature).toBe(300);
    expect(runs[0].htmlFile).toBe('report.html');

    const htmlPath = await getResultHtmlPath(runName);
    expect(htmlPath).toContain('report.html');

    const xlsx = await parseResultXlsx(runName);
    expect(xlsx.headers).toContain('Simulation time');
    expect(xlsx.headers).toContain('Surface coverage');
    expect(xlsx.data.length).toBe(2);
    const charts = buildChartSeries(xlsx);
    expect(charts.some((c) => c.title === 'Surface coverage')).toBe(true);
  });
});