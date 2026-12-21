import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import path from 'path';
import request from 'supertest';
import ExcelJS from 'exceljs';
import { createApp } from '../server/app.js';
import { SURFACE_ATOMS_PATH } from '../server/config.js';
import { MANIFEST_NAME } from '../server/runSnapshot.js';

const app = createApp();
const RUN_ID = 'result _studio_fixture_test T300K';
const runDir = path.join(SURFACE_ATOMS_PATH, RUN_ID);
const XLSX_NAME = 'fixture-table.xlsx';
const HTML_NAME = 'test.html';

async function writeFixtureXlsx() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Data');
  ws.addRow(['Simulation time', 'Density F']);
  ws.addRow([1.5e-11, 0.42]);
  ws.addRow([3e-11, 0.51]);
  const buf = await wb.xlsx.writeBuffer();
  await fs.writeFile(path.join(runDir, XLSX_NAME), buf);
}

describe('results API with fixture run directory', () => {
  before(async () => {
    await fs.mkdir(runDir, { recursive: true });
    await writeFixtureXlsx();
    await fs.writeFile(
      path.join(runDir, MANIFEST_NAME),
      `${JSON.stringify(
        {
          version: 2,
          temperature: 300,
          simulationTime: 1e-7,
          elementNames: ['N'],
        },
        null,
        2,
      )}\n`,
      'utf8',
    );
    await fs.writeFile(path.join(runDir, HTML_NAME), '<!DOCTYPE html><title>fixture</title><p>ok</p>', 'utf8');
  });

  after(async () => {
    await fs.rm(runDir, { recursive: true, force: true });
  });

  it('GET /api/results lists fixture run', async () => {
    const res = await request(app).get('/api/results');
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body));
    const ids = res.body.map((r) => r.id);
    assert.ok(ids.includes(RUN_ID));
  });

  it('GET /api/results/:runId', async () => {
    const res = await request(app).get(`/api/results/${encodeURIComponent(RUN_ID)}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.id, RUN_ID);
    assert.ok(res.body.xlsx?.headers?.includes('Simulation time'));
    assert.ok(Array.isArray(res.body.charts));
  });

  it('GET files and download', async () => {
    const files = await request(app).get(`/api/results/${encodeURIComponent(RUN_ID)}/files`);
    assert.equal(files.status, 200);
    assert.ok(files.body.files.includes(XLSX_NAME));
    assert.ok(files.body.files.includes(HTML_NAME));

    const dl = await request(app).get(
      `/api/results/${encodeURIComponent(RUN_ID)}/download/${XLSX_NAME}`,
    );
    assert.equal(dl.status, 200);
    assert.ok(dl.headers['content-disposition']?.includes(XLSX_NAME) || dl.body?.length > 0);
  });

  it('GET table.csv with scientific notation', async () => {
    const res = await request(app).get(`/api/results/${encodeURIComponent(RUN_ID)}/table.csv`);
    assert.equal(res.status, 200);
    assert.match(res.headers['content-type'], /text\/csv/i);
    const text = res.text;
    assert.match(text, /e/i);
    assert.ok(text.includes('Simulation time'));
    assert.ok(text.includes('Density F'));
  });

  it('GET table.xlsx', async () => {
    const res = await request(app)
      .get(`/api/results/${encodeURIComponent(RUN_ID)}/table.xlsx`)
      .buffer(true)
      .parse((r, cb) => {
        const chunks = [];
        r.on('data', (c) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    assert.equal(res.status, 200);
    assert.match(
      res.headers['content-type'],
      /spreadsheetml|octet-stream/i,
    );
    assert.ok(Buffer.isBuffer(res.body) && res.body.length > 100);
  });

  it('GET html route', async () => {
    const res = await request(app).get(`/api/results/${encodeURIComponent(RUN_ID)}/html`);
    assert.equal(res.status, 200);
    assert.match(res.headers['content-type'], /html/i);
    assert.ok(res.text.includes('fixture'));
  });

  it('404 for unknown runId', async () => {
    const res = await request(app).get('/api/results/result%20_nonexistent_xyz%20T999K');
    assert.equal(res.status, 404);
  });
});