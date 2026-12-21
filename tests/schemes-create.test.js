import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import path from 'path';
import request from 'supertest';
import { createApp } from '../server/app.js';
import {
  createScheme,
  saveSchemeAs,
  listSchemeFiles,
  emptyScheme,
  normalizeSchemeFilename,
} from '../server/schemes.js';
import { SCHEMES_DIR } from '../server/config.js';

const app = createApp();
const testName = '_studio_test_scheme_unit.yaml';
const testPath = path.join(SCHEMES_DIR, testName);

const hasSchemesDir = await fs
  .access(SCHEMES_DIR)
  .then(() => true)
  .catch(() => false);
const itSchemes = hasSchemesDir ? it : it.skip;

describe('scheme filename validation', () => {
  it('normalizeSchemeFilename adds .yaml and rejects bad chars', () => {
    assert.equal(normalizeSchemeFilename('my_scheme'), 'my_scheme.yaml');
    assert.throws(() => normalizeSchemeFilename('bad name'));
    assert.throws(() => normalizeSchemeFilename('../escape.yaml'));
  });
});

describe('scheme create / save-as', () => {
  after(async () => {
    await fs.rm(testPath, { force: true });
  });

  itSchemes('createScheme writes empty template', async () => {
    await fs.rm(testPath, { force: true });
    const out = await createScheme(testName, { template: 'empty' });
    assert.equal(out.filename, testName);
    const stat = await fs.stat(testPath);
    assert.ok(stat.isFile());
  });

  itSchemes('createScheme refuses overwrite without flag', async () => {
    await assert.rejects(() => createScheme(testName, { template: 'empty' }));
  });

  itSchemes('saveSchemeAs writes new file from scheme object', async () => {
    const asName = '_studio_test_save_as.yaml';
    const asPath = path.join(SCHEMES_DIR, asName);
    await fs.rm(asPath, { force: true });
    const scheme = emptyScheme();
    scheme.rates[0].expr = '1+1';
    const out = await saveSchemeAs(asName, scheme);
    assert.equal(out.filename, asName);
    const text = await fs.readFile(asPath, 'utf8');
    assert.match(text, /1\+1/);
    await fs.rm(asPath, { force: true });
  });

  itSchemes('listSchemeFiles excludes config.yaml', async () => {
    const files = await listSchemeFiles();
    assert.ok(!files.includes('config.yaml'));
  });
});

describe('scheme API', () => {
  const apiName = '_studio_api_scheme.yaml';

  after(async () => {
    await fs.rm(path.join(SCHEMES_DIR, apiName), { force: true });
    await fs.rm(path.join(SCHEMES_DIR, 'evil.yaml'), { force: true });
  });

  itSchemes('POST /api/schemes/new-file creates file', async () => {
    const res = await request(app)
      .post('/api/schemes/new-file')
      .send({ filename: apiName, template: 'empty' });
    assert.equal(res.status, 200);
    assert.equal(res.body.filename, apiName);
  });

  it('POST /api/schemes/save-as rejects path traversal', async () => {
    const res = await request(app)
      .post('/api/schemes/save-as')
      .send({ filename: '../../evil.yaml', scheme: emptyScheme() });
    assert.equal(res.status, 400);
  });
});