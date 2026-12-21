import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import request from 'supertest';
import { createApp } from '../server/app.js';

const clientDist = path.join(path.dirname(fileURLToPath(import.meta.url)), '../client/dist');
const indexPath = path.join(clientDist, 'index.html');

describe('production static serving', () => {
  const app = createApp();
  let hadIndex;
  let previousHtml;

  before(async () => {
    try {
      previousHtml = await fs.readFile(indexPath, 'utf8');
      hadIndex = true;
    } catch {
      hadIndex = false;
    }
    await fs.mkdir(clientDist, { recursive: true });
    await fs.writeFile(indexPath, '<!doctype html><html><body>studio-test</body></html>', 'utf8');
  });

  after(async () => {
    if (hadIndex) {
      await fs.writeFile(indexPath, previousHtml, 'utf8');
    } else {
      await fs.rm(indexPath, { force: true });
    }
  });

  it('GET / serves client index.html', async () => {
    const res = await request(app).get('/');
    assert.equal(res.status, 200);
    assert.match(res.text, /studio-test/);
  });

  it('GET unknown client route returns SPA shell', async () => {
    const res = await request(app).get('/config');
    assert.equal(res.status, 200);
    assert.match(res.text, /studio-test/);
  });

  it('API routes are not replaced by SPA fallback', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
  });
});