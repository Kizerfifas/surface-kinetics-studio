import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';

describe('api', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function mockJsonResponse(data, { ok = true, status = 200, statusText = 'OK' } = {}) {
    fetch.mockResolvedValueOnce({
      ok,
      status,
      statusText,
      json: async () => data,
    });
  }

  it('GET /health forwards JSON body', async () => {
    mockJsonResponse({ status: 'ok', surfaceAtomsPath: '/app/surface-atoms' });
    const data = await api.health();
    expect(fetch).toHaveBeenCalledWith('/api/health', expect.objectContaining({
      headers: expect.objectContaining({ 'Content-Type': 'application/json' }),
    }));
    expect(data.surfaceAtomsPath).toBe('/app/surface-atoms');
  });

  it('throws with server error message on failure', async () => {
    mockJsonResponse({ error: 'not found' }, { ok: false, status: 404, statusText: 'Not Found' });
    await expect(api.getConfig()).rejects.toThrow('not found');
  });

  it('POST saveConfig sends JSON body', async () => {
    mockJsonResponse({ config: { schemePath: 'x' }, text: 'yaml' });
    const config = { schemePath: 'configs/a.yaml' };
    await api.saveConfig(config);
    expect(fetch).toHaveBeenCalledWith(
      '/api/config',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ config }),
      }),
    );
  });

  it('encodes scheme filename in path', async () => {
    mockJsonResponse({ scheme: {}, text: '' });
    await api.getScheme('scheme with spaces.yaml');
    expect(fetch).toHaveBeenCalledWith(
      '/api/schemes/scheme%20with%20spaces.yaml',
      expect.any(Object),
    );
  });

  it('builds result download URLs with encoded segments', () => {
    expect(api.resultTableCsvUrl('run/id', 'Sheet 1')).toBe(
      '/api/results/run%2Fid/table.csv?sheet=Sheet%201',
    );
    expect(api.runJobEventsUrl('job-1')).toBe('/api/go/run/jobs/job-1/events');
  });

  it('goRunAsync appends async query flag', async () => {
    mockJsonResponse({ jobId: 'j1' });
    await api.goRunAsync(300, 1e-6);
    expect(fetch).toHaveBeenCalledWith(
      '/api/go/run?async=1',
      expect.objectContaining({
        method: 'POST',
        body: expect.stringContaining('"async":true'),
      }),
    );
  });

  it('covers common read/write helpers', async () => {
    fetch.mockImplementation(async () => ({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => ({}),
    }));
    await api.listSchemes();
    await api.validateScheme({ scheme: {} });
    await api.expandExpr('T', {});
    await api.listDatabases();
    await api.getDatabase('db1');
    await api.applyDatabase('db1', { elementName: 'N' });
    await api.atomFlux(14, 1e14, 300);
    await api.goBuild();
    await api.goTest();
    await api.goRun(300, 1e-6);
    await api.combineResults();
    await api.listResults();
    await api.getConfig();
    await api.createScheme('a.yaml', { template: 'empty' });
    await api.saveSchemeAs('b.yaml', {}, { overwrite: true });
    await api.getScheme('a.yaml');
    await api.saveScheme('a.yaml', { scheme: {} });
    await api.serializeConfig({});
    await api.parseConfigYaml('x: 1');
    await api.saveConfigYaml('x: 1');
    await api.applyConfigPreset('single');
    await api.setSchemePath('a.yaml');
    await api.serializeScheme({});
    await api.parseSchemeYaml('rates: []');
    await api.listFormulaPresets('rate');
    await api.emptyTemplate();
    await api.getExperimentSettings();
    await api.saveExperimentSettings({});
    await api.getResult('run1');
    expect(fetch.mock.calls.length).toBeGreaterThan(25);
  });
});