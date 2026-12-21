import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import path from 'path';
import request from 'supertest';
import { createApp } from '../server/app.js';
import { CONFIG_PATH, readSimConfig, writeSimConfig, presetTwoComponent } from '../server/simConfig.js';
import { SURFACE_ATOMS_PATH } from '../server/config.js';
import { readRunManifest, MANIFEST_NAME } from '../server/runSnapshot.js';
const app = createApp();

describe('config.yaml write chain', () => {
  let backupText;

  before(async () => {
    backupText = await fs.readFile(CONFIG_PATH, 'utf8');
  });

  after(async () => {
    await fs.writeFile(CONFIG_PATH, backupText, 'utf8');
  });

  it('writeSimConfig updates disk and Go-visible element count', async () => {
    const marker = 1.234567e15;
    const cfg = presetTwoComponent();
    cfg.consts.fDensity = marker;
    await writeSimConfig(cfg);
    const disk = await fs.readFile(CONFIG_PATH, 'utf8');
    assert.ok(disk.includes(String(marker).replace('.', '')), 'fDensity written');

    const { config } = await readSimConfig();
    assert.equal(config.elements.length, 2);
    assert.deepEqual(
      config.elements.map((e) => e.name),
      ['N', 'O'],
    );
  });

  it('POST /api/config persists and GET /api/run/readiness reflects disk', async () => {
    const cfg = presetTwoComponent();
    cfg.consts.fi = 0.00333;
    const res = await request(app).post('/api/config').send({ config: cfg });
    assert.equal(res.status, 200);

    const ready = await request(app).get('/api/run/readiness');
    assert.equal(ready.status, 200);
    assert.equal(ready.body.runContext.config.consts.fi, 0.00333);
    assert.equal(ready.body.runContext.configPath, CONFIG_PATH);
    assert.ok(ready.body.runContext.configPath.startsWith(SURFACE_ATOMS_PATH));
  });

  it('POST /api/databases/:id/apply merges into config on disk', async () => {
    const res = await request(app)
      .post('/api/databases/silica_consts/apply')
      .send({});
    assert.equal(res.status, 200, res.body?.error);
    assert.ok(Array.isArray(res.body.changedPaths));
    const { config } = await readSimConfig();
    assert.ok(config.consts.fDensity > 0);
  });

  it('setConfigSchemePath keeps normalized yaml', async () => {
    const res = await request(app)
      .post('/api/config/scheme-path')
      .send({ filename: 'scheme_marinov.yaml' });
    assert.equal(res.status, 200);
    assert.match(res.body.schemePath, /scheme_marinov\.yaml$/);
    const { config } = await readSimConfig();
    assert.ok(config.elements.length >= 1);
  });
});

describe('run snapshot manifest', () => {
  it('writeRunSnapshot round-trip via readRunManifest', async () => {
    const { writeRunSnapshot, readConfigForRun } = await import('../server/runSnapshot.js');
    const runContext = await readConfigForRun();
    const tmpDir = path.join(SURFACE_ATOMS_PATH, 'result _studio_test_snapshot');
    await fs.mkdir(tmpDir, { recursive: true });
  try {
      await writeRunSnapshot(tmpDir, {
        temperature: 300,
        simulationTime: 1e-7,
        runContext,
      });
      const m = await readRunManifest(tmpDir);
      assert.equal(m.temperature, 300);
      assert.equal(m.simulationTime, 1e-7);
      assert.ok(Array.isArray(m.elementNames));
      await fs.access(path.join(tmpDir, MANIFEST_NAME));
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });
});