import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { installSpawnMock, createMockedApp } from './helpers/spawnMock.js';

// api-go-mocked.test.js sorts first; stub spawn before other test files import app.js.
installSpawnMock({ stdout: 'mock ok\n', stderr: '', code: 0, simulateResultDir: true });

describe('Go CLI routes (spawn mocked)', () => {
  /** @type {import('express').Application} */
  let app;
  /** @type {import('node:test').MockFunctionContext} */
  let spawnMock;

  before(async () => {
    spawnMock = installSpawnMock({
      stdout: 'mock ok\n',
      stderr: '',
      code: 0,
      simulateResultDir: true,
    });
    app = await createMockedApp();
  });

  after(async () => {
    spawnMock.mock.restore();
    const { SURFACE_ATOMS_PATH } = await import('../server/config.js');
    const { readdir, rm } = await import('node:fs/promises');
    const { join } = await import('node:path');
    const entries = await readdir(SURFACE_ATOMS_PATH, { withFileTypes: true }).catch(() => []);
    await Promise.all(
      entries
        .filter((e) => e.isDirectory() && e.name.startsWith('result _mock_spawn'))
        .map((e) => rm(join(SURFACE_ATOMS_PATH, e.name), { recursive: true, force: true })),
    );
  });

  it('POST /api/go/build', async () => {
    const res = await request(app).post('/api/go/build');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.code, 0);
    assert.ok(spawnMock.mock.callCount() >= 1);
  });

  it('POST /api/go/test', async () => {
    const res = await request(app).post('/api/go/test');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.code, 0);
  });

  it('POST /api/go/combine-results', async () => {
    const res = await request(app).post('/api/go/combine-results');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.code, 0);
  });

  it('POST /api/go/run sync success', async () => {
    const res = await request(app)
      .post('/api/go/run')
      .send({ temperature: 300, simulationTime: 1e-7 });
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.code, 0);
    assert.ok('stdout' in res.body);
  });

  it('POST /api/go/run rejects invalid temperature', async () => {
    const res = await request(app)
      .post('/api/go/run')
      .send({ temperature: 'hot', simulationTime: 1e-7 });
    assert.equal(res.status, 400);
    assert.match(res.body.error, /Invalid temperature/i);
  });

  it('POST /api/go/run?async=1 returns 202 with jobId', async () => {
    const res = await request(app)
      .post('/api/go/run?async=1')
      .send({ temperature: 300, simulationTime: 1e-8 });
    assert.equal(res.status, 202);
    assert.ok(res.body.jobId);
    assert.equal(res.body.async, true);
  });

  it('GET /api/go/run/jobs/:jobId/events 404 for unknown job', async () => {
    const res = await request(app).get('/api/go/run/jobs/00000000-0000-4000-8000-000000000000/events');
    assert.equal(res.status, 404);
    assert.match(res.body.error, /not found/i);
  });

  it('POST /api/go/sweep validation error without sweep execution', async () => {
    const res = await request(app).post('/api/go/sweep').send({});
    assert.equal(res.status, 400);
    assert.ok(res.body.error);
  });
});