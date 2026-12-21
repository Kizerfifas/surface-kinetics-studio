import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import path from 'path';
import { SURFACE_ATOMS_PATH } from '../server/config.js';
import { simulationCommandArgs, GO_BINARY } from '../server/goRunner.js';

describe('simulationCommandArgs (binary vs go run)', () => {
  const dummyBinary = GO_BINARY;
  /** @type {'missing' | 'restored'} */
  let binaryState = 'missing';
  let backupBytes = null;
  let backupMode = null;

  after(async () => {
    if (binaryState === 'missing') {
      await fs.rm(dummyBinary, { force: true });
    } else if (backupBytes != null) {
      await fs.writeFile(dummyBinary, backupBytes);
      if (backupMode != null) await fs.chmod(dummyBinary, backupMode);
    }
  });

  it('uses go run when surface-atoms binary is missing', async () => {
    try {
      backupBytes = await fs.readFile(dummyBinary);
      backupMode = (await fs.stat(dummyBinary)).mode;
      binaryState = 'restored';
      await fs.rm(dummyBinary, { force: true });
    } catch {
      binaryState = 'missing';
    }
    const args = await simulationCommandArgs(300, 1e-7);
    assert.deepEqual(args.slice(0, 4), ['go', 'run', '.', '300']);
    assert.match(String(args[4]), /1e-7|1E-7/i);
  });

  it('uses prebuilt binary when executable exists', async () => {
    await fs.writeFile(dummyBinary, '#!/bin/sh\nexit 0\n');
    await fs.chmod(dummyBinary, 0o755);
    binaryState = 'restored';
    backupBytes = Buffer.from('#!/bin/sh\nexit 0\n');
    backupMode = 0o755;
    const args = await simulationCommandArgs(400, 2e-6);
    assert.equal(args[0], dummyBinary);
    assert.equal(args[1], '400');
    assert.equal(Number(args[2]), 2e-6);
  });
});