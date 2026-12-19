import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { seedStubResultRun } from './helpers/stubSurfaceAtoms.js';

const goBuild = vi.fn();
const goTest = vi.fn();
const runSimulation = vi.fn();
const runResultsCombiner = vi.fn();

vi.mock('../server/goRunner.js', () => ({
  goBuild,
  goTest,
  runSimulation,
  runResultsCombiner,
}));

async function loadApp() {
  vi.resetModules();
  const { createApp } = await import('../server/app.js');
  return createApp();
}

describe('API routes', () => {
  let tmpRoot;
  let prevPath;

  beforeEach(async () => {
    tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'sks-api-'));
    prevPath = process.env.SURFACE_ATOMS_PATH;
    process.env.SURFACE_ATOMS_PATH = tmpRoot;
    goBuild.mockReset();
    goTest.mockReset();
    runSimulation.mockReset();
    runResultsCombiner.mockReset();
  });

  afterEach(async () => {
    if (prevPath === undefined) delete process.env.SURFACE_ATOMS_PATH;
    else process.env.SURFACE_ATOMS_PATH = prevPath;
    await fs.rm(tmpRoot, { recursive: true, force: true });
  });

  it('GET /api/health', async () => {
    const app = await loadApp();
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.surfaceAtomsPath).toBe(tmpRoot);
  });

  it('POST /api/go/build returns success from runner', async () => {
    goBuild.mockResolvedValue({ code: 0, stdout: 'built', stderr: '' });
    const app = await loadApp();
    const res = await request(app).post('/api/go/build');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.stdout).toBe('built');
  });

  it('POST /api/go/build handles runner errors', async () => {
    goBuild.mockRejectedValue(new Error('spawn ENOENT'));
    const app = await loadApp();
    const res = await request(app).post('/api/go/build');
    expect(res.status).toBe(500);
    expect(res.body.error).toMatch(/ENOENT/);
  });

  it('POST /api/go/run validates numeric params', async () => {
    const app = await loadApp();
    const bad = await request(app).post('/api/go/run').send({ temperature: 'hot', simulationTime: 1 });
    expect(bad.status).toBe(400);
    expect(bad.body.error).toMatch(/Invalid temperature/);
  });

  it('POST /api/go/run returns latest run after simulation', async () => {
    const runName = await seedStubResultRun(tmpRoot);
    runSimulation.mockResolvedValue({ code: 0, stdout: 'done', stderr: '' });
    const app = await loadApp();
    const res = await request(app)
      .post('/api/go/run')
      .send({ temperature: 300, simulationTime: 1e-6 });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.latestRun?.id).toBe(runName);
  });

  it('GET /api/results lists runs', async () => {
    await seedStubResultRun(tmpRoot);
    const app = await loadApp();
    const res = await request(app).get('/api/results');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
  });

  it('GET /api/results/:runId returns charts and xlsx', async () => {
    const runName = await seedStubResultRun(tmpRoot);
    const app = await loadApp();
    const res = await request(app).get(`/api/results/${encodeURIComponent(runName)}`);
    expect(res.status).toBe(200);
    expect(res.body.charts.length).toBeGreaterThan(0);
    expect(res.body.xlsx.data.length).toBe(2);
  });

  it('GET /api/results/:runId 404 for unknown run', async () => {
    const app = await loadApp();
    const res = await request(app).get('/api/results/result%209999');
    expect(res.status).toBe(404);
  });

  it('GET /api/results/:runId/html serves report', async () => {
    const runName = await seedStubResultRun(tmpRoot);
    const app = await loadApp();
    const res = await request(app).get(`/api/results/${encodeURIComponent(runName)}/html`);
    expect(res.status).toBe(200);
    expect(res.text).toContain('test');
  });

  it('blocks path traversal via invalid run id on html endpoint', async () => {
    const app = await loadApp();
    const res = await request(app).get('/api/results/..%2F..%2Fetc%2Fpasswd/html');
    expect(res.status).toBe(500);
    expect(res.text).toMatch(/Invalid result run id/);
  });

  it('GET /api/results 500 when surface-atoms path missing', async () => {
    process.env.SURFACE_ATOMS_PATH = path.join(tmpRoot, 'nonexistent-sub');
    const app = await loadApp();
    const res = await request(app).get('/api/results');
    expect(res.status).toBe(500);
    expect(res.body.error).toBeTruthy();
  });
});