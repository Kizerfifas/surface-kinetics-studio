import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import path from 'path';
import request from 'supertest';
import { createApp } from '../server/app.js';
import {
  CONFIG_PATH,
  presetTwoComponent,
  readSimConfig,
} from '../server/simConfig.js';
import { SCHEMES_DIR, SURFACE_ATOMS_PATH, DEFAULT_SCHEME_FILE } from '../server/config.js';
import { emptyScheme, schemeToYaml } from '../server/schemes.js';

const app = createApp();

describe('health and readiness', () => {
  it('GET /api/health', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
    assert.ok(res.body.surfaceAtomsPath);
    assert.ok(res.body.configPath?.startsWith(SURFACE_ATOMS_PATH));
    assert.ok('build' in res.body);
  });

  it('GET /api/run/readiness', async () => {
    const res = await request(app).get('/api/run/readiness');
    assert.equal(res.status, 200);
    assert.ok(res.body.runContext?.config);
    assert.ok(res.body.build);
  });
});

describe('scheme listing and CRUD routes', () => {
  const apiWriteName = '_studio_api_routes_write.yaml';
  const apiWritePath = path.join(SCHEMES_DIR, apiWriteName);

  after(async () => {
    await fs.rm(apiWritePath, { force: true });
    await fs.rm(path.join(SCHEMES_DIR, '_studio_api_create.yaml'), { force: true });
  });

  it('GET /api/schemes', async () => {
    const res = await request(app).get('/api/schemes');
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body.files));
    assert.equal(res.body.defaultFile, DEFAULT_SCHEME_FILE);
    assert.ok(Array.isArray(res.body.eventTypes));
  });

  it('GET /api/schemes/:filename', async () => {
    const res = await request(app).get('/api/schemes/scheme_marinov.yaml');
    assert.equal(res.status, 200);
    assert.ok(res.body.scheme?.rates?.length);
    assert.ok(res.body.text);
  });

  it('GET /api/schemes/reaction-catalog', async () => {
    const res = await request(app).get('/api/schemes/reaction-catalog');
    assert.equal(res.status, 200);
    assert.ok(res.body.reactions || res.body.catalog || typeof res.body === 'object');
  });

  it('GET /api/schemes/formula-presets', async () => {
    const res = await request(app).get('/api/schemes/formula-presets');
    assert.equal(res.status, 200);
    assert.ok(res.body.builtins);
    assert.ok(Array.isArray(res.body.presets));
  });

  it('GET /api/schemes/template/empty', async () => {
    const res = await request(app).get('/api/schemes/template/empty');
    assert.equal(res.status, 200);
    assert.ok(res.body.scheme);
    assert.ok(res.body.yaml);
  });

  it('POST /api/schemes/parse', async () => {
    const yaml = schemeToYaml(emptyScheme());
    const res = await request(app).post('/api/schemes/parse').send({ yaml });
    assert.equal(res.status, 200);
    assert.ok(res.body.scheme);
    const bad = await request(app).post('/api/schemes/parse').send({});
    assert.equal(bad.status, 400);
  });

  it('POST /api/schemes/serialize', async () => {
    const scheme = emptyScheme();
    const res = await request(app).post('/api/schemes/serialize').send({ scheme });
    assert.equal(res.status, 200);
    assert.ok(res.body.yaml);
    const bad = await request(app).post('/api/schemes/serialize').send({});
    assert.equal(bad.status, 400);
  });

  it('POST /api/schemes/expand-expr', async () => {
    const res = await request(app)
      .post('/api/schemes/expand-expr')
      .send({ expr: 'arrhenius(1, 2)' });
    assert.equal(res.status, 200);
    assert.ok(res.body.expanded);
    const bad = await request(app).post('/api/schemes/expand-expr').send({});
    assert.equal(bad.status, 400);
  });

  it('POST /api/schemes/validate', async () => {
    const res = await request(app)
      .post('/api/schemes/validate')
      .send({ scheme: emptyScheme() });
    assert.equal(res.status, 200);
    assert.equal(res.body.valid, true);
  });

  it('POST /api/schemes/create and new-file validation', async () => {
    const missing = await request(app).post('/api/schemes/create').send({});
    assert.equal(missing.status, 400);
    assert.match(missing.body.error, /filename/i);

    const missingNew = await request(app).post('/api/schemes/new-file').send({});
    assert.equal(missingNew.status, 400);

    const createName = '_studio_api_create.yaml';
    await fs.rm(path.join(SCHEMES_DIR, createName), { force: true });
    const created = await request(app)
      .post('/api/schemes/create')
      .send({ filename: createName, template: 'empty' });
    assert.equal(created.status, 200);
    assert.equal(created.body.filename, createName);
  });

  it('POST /api/schemes/:filename with scheme and yaml', async () => {
    await fs.rm(apiWritePath, { force: true });
    const scheme = emptyScheme();
    scheme.rates[0].expr = '2+2';
    const viaScheme = await request(app)
      .post(`/api/schemes/${apiWriteName}`)
      .send({ scheme });
    assert.equal(viaScheme.status, 200);

    const yaml = schemeToYaml(emptyScheme());
    const viaYaml = await request(app)
      .post(`/api/schemes/${apiWriteName}`)
      .send({ yaml });
    assert.equal(viaYaml.status, 200);
    const disk = await fs.readFile(apiWritePath, 'utf8');
    assert.ok(disk.includes('rates'));
  });
});

describe('simulation config API', () => {
  let configBackup;

  before(async () => {
    configBackup = await fs.readFile(CONFIG_PATH, 'utf8');
  });

  after(async () => {
    await fs.writeFile(CONFIG_PATH, configBackup, 'utf8');
  });

  it('GET /api/config', async () => {
    const res = await request(app).get('/api/config');
    assert.equal(res.status, 200);
    assert.ok(res.body.config);
    assert.ok(res.body.text);
    assert.ok(Array.isArray(res.body.checkParamNames));
  });

  it('POST /api/config', async () => {
    const cfg = presetTwoComponent();
    const res = await request(app).post('/api/config').send({ config: cfg });
    assert.equal(res.status, 200);
    const bad = await request(app).post('/api/config').send({});
    assert.equal(bad.status, 400);
  });

  it('POST /api/config/yaml and parse-yaml', async () => {
    const { text } = await readSimConfig();
    const writeYaml = await request(app).post('/api/config/yaml').send({ yaml: text });
    assert.equal(writeYaml.status, 200);

    const parsed = await request(app).post('/api/config/parse-yaml').send({ yaml: text });
    assert.equal(parsed.status, 200);
    assert.ok(parsed.body.config);

    const badParse = await request(app).post('/api/config/parse-yaml').send({});
    assert.equal(badParse.status, 400);
    const badYaml = await request(app).post('/api/config/yaml').send({});
    assert.equal(badYaml.status, 400);
  });

  it('POST /api/config/serialize', async () => {
    const cfg = presetTwoComponent();
    const res = await request(app).post('/api/config/serialize').send({ config: cfg });
    assert.equal(res.status, 200);
    assert.ok(res.body.text);
    const bad = await request(app).post('/api/config/serialize').send({});
    assert.equal(bad.status, 400);
  });

  it('POST /api/config/preset single, two, unknown', async () => {
    const single = await request(app).post('/api/config/preset/single');
    assert.equal(single.status, 200);
    const two = await request(app).post('/api/config/preset/two');
    assert.equal(two.status, 200);
    const unk = await request(app).post('/api/config/preset/unknown');
    assert.equal(unk.status, 400);
  });

  it('POST /api/config/scheme-path', async () => {
    const res = await request(app)
      .post('/api/config/scheme-path')
      .send({ filename: 'scheme_marinov.yaml' });
    assert.equal(res.status, 200);
    assert.match(res.body.schemePath, /scheme_marinov\.yaml$/);
  });
});

describe('databases API', () => {
  it('GET /api/databases and by id', async () => {
    const list = await request(app).get('/api/databases');
    assert.equal(list.status, 200);
    assert.ok(Array.isArray(list.body.entries));
    assert.ok(list.body.entries.length >= 1);
    const id = list.body.entries[0].id;
    const one = await request(app).get(`/api/databases/${id}`);
    assert.equal(one.status, 200);
    assert.equal(one.body.id, id);
  });

  it('GET /api/databases/:id 404 for bad id', async () => {
    const res = await request(app).get('/api/databases/__no_such_database__');
    assert.equal(res.status, 404);
  });

  it('POST /api/databases/:id/apply with bad id', async () => {
    const res = await request(app)
      .post('/api/databases/__no_such_database__/apply')
      .send({});
    assert.equal(res.status, 400);
  });
});

describe('physics, sweeps, settings', () => {
  it('POST /api/physics/atom-flux valid and invalid', async () => {
    const ok = await request(app)
      .post('/api/physics/atom-flux')
      .send({ mass: 14, agDensity: 1e16, temperature: 300 });
    assert.equal(ok.status, 200);
    assert.ok(Number.isFinite(ok.body.atomFlux));
    assert.ok(ok.body.atomFlux > 0);

    const bad = await request(app).post('/api/physics/atom-flux').send({ mass: 'x' });
    assert.equal(bad.status, 400);
  });

  it('GET /api/sweeps', async () => {
    const res = await request(app).get('/api/sweeps');
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body.files));
  });

  it('GET/POST /api/settings/experiment', async () => {
    const get0 = await request(app).get('/api/settings/experiment');
    assert.equal(get0.status, 200);

    const post = await request(app)
      .post('/api/settings/experiment')
      .send({ experimentsRoot: '/tmp/studio-test-root', experimentName: 'api_core' });
    assert.equal(post.status, 200);
    assert.equal(post.body.experimentName, 'api_core');

    const get1 = await request(app).get('/api/settings/experiment');
    assert.equal(get1.body.experimentName, 'api_core');
  });
});