import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import path from 'path';
import { SURFACE_ATOMS_PATH } from '../server/config.js';
import {
  writeRunSnapshot,
  readRunManifest,
  readConfigForRun,
  MANIFEST_NAME,
  CONFIG_SNAPSHOT_NAME,
  SCHEME_SNAPSHOT_NAME,
} from '../server/runSnapshot.js';

describe('writeRunSnapshot artifacts', () => {
  it('copies config, scheme, and manifest with expected fields', async () => {
    const runContext = await readConfigForRun();
    const tmpDir = path.join(SURFACE_ATOMS_PATH, 'result _studio_test_snapshot_artifacts');
    await fs.mkdir(tmpDir, { recursive: true });
    try {
      await writeRunSnapshot(tmpDir, {
        temperature: 300,
        simulationTime: 2.5e-7,
        runContext,
        quasiSteady: { stopped: false },
        wallElapsedSec: 1.25,
      });

      await fs.access(path.join(tmpDir, CONFIG_SNAPSHOT_NAME));
      await fs.access(path.join(tmpDir, MANIFEST_NAME));

      const configSnap = await fs.readFile(path.join(tmpDir, CONFIG_SNAPSHOT_NAME), 'utf8');
      assert.ok(configSnap.includes('elements'));
      assert.equal(configSnap, runContext.text);

      const m = await readRunManifest(tmpDir);
      assert.equal(m.version, 2);
      assert.equal(m.temperature, 300);
      assert.equal(m.simulationTime, 2.5e-7);
      assert.ok(Array.isArray(m.elementNames));
      assert.equal(m.configPath, runContext.configPath);
      assert.equal(m.schemePath, runContext.schemePath);
      assert.equal(m.wallElapsedSec, 1.25);
      assert.equal(m.surfaceAtomsPath, SURFACE_ATOMS_PATH);
      assert.ok(m.capturedAt);
      assert.ok(m.simulating);

      if (runContext.schemePath) {
        await fs.access(path.join(tmpDir, SCHEME_SNAPSHOT_NAME));
        const schemeFull = path.join(SURFACE_ATOMS_PATH, runContext.schemePath);
        const original = await fs.readFile(schemeFull, 'utf8');
        const copied = await fs.readFile(path.join(tmpDir, SCHEME_SNAPSHOT_NAME), 'utf8');
        assert.equal(copied, original);
        assert.equal(m.schemeDisplayName, path.basename(runContext.schemePath));
      }
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });
});