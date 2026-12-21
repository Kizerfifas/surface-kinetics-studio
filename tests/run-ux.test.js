import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import path from 'path';
import request from 'supertest';
import { createApp } from '../server/app.js';
import { formatAxisNumber } from '../server/chartTicks.js';
import { inferQuasiSteadyFromProgress, xlsxDataToCsv } from '../server/results.js';
import { parseSimulatorLogLine } from '../server/runProgress.js';
import { settingsPath, readStudioSettings } from '../server/studioSettings.js';

const app = createApp();

describe('chart tick formatting', () => {
  it('uses exponential for tiny values', () => {
    assert.match(formatAxisNumber(0.000001), /e/i);
  });
});

describe('quasi-steady inference', () => {
  it('detects early stop when enabled', () => {
    const q = inferQuasiSteadyFromProgress({
      simulationTimeEnd: 1e-6,
      simulatedTime: 5e-7,
      stopOnQuasiSteady: true,
    });
    assert.equal(q.stopped, true);
  });
});

describe('log line parser', () => {
  it('extracts percent from slog text', () => {
    const p = parseSimulatorLogLine('INFO Simulated 30% physical time=1e-7');
    assert.equal(p.percent, 30);
  });
});

describe('experiment settings API', () => {
  let backup;

  before(async () => {
    try {
      backup = await fs.readFile(settingsPath(), 'utf8');
    } catch {
      backup = null;
    }
  });

  after(async () => {
    if (backup == null) {
      await fs.rm(settingsPath(), { force: true });
    } else {
      await fs.writeFile(settingsPath(), backup, 'utf8');
    }
  });

  it('GET/POST /api/settings/experiment persists', async () => {
    const post = await request(app)
      .post('/api/settings/experiment')
      .send({ experimentsRoot: '/tmp/exp-root', experimentName: 'test_exp' });
    assert.equal(post.status, 200);
    assert.equal(post.body.experimentName, 'test_exp');

    const get = await request(app).get('/api/settings/experiment');
    assert.equal(get.body.experimentsRoot, '/tmp/exp-root');
    const disk = await readStudioSettings();
    assert.equal(disk.experimentName, 'test_exp');
  });
});

describe('csv export helper', () => {
  it('xlsxDataToCsv escapes commas', () => {
    const csv = xlsxDataToCsv({
      headers: ['a', 'b'],
      data: [{ a: '1', b: 'hello, world' }],
    });
    assert.ok(csv.includes('"hello, world"'));
  });

  it('xlsxDataToCsv formats tiny simulation time', () => {
    const csv = xlsxDataToCsv({
      headers: ['Simulation time'],
      data: [{ 'Simulation time': 2.5e-9 }],
    });
    assert.match(csv, /e/i);
  });
});

describe('async run job API', () => {
  it('POST /api/go/run?async=1 returns jobId', async () => {
    const res = await request(app)
      .post('/api/go/run?async=1')
      .send({ temperature: 300, simulationTime: 1e-9 });
    assert.equal(res.status, 202);
    assert.ok(res.body.jobId);
  });
});