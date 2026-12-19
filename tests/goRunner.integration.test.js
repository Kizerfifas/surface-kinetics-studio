import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { writeFakeGoRunner } from './helpers/stubSurfaceAtoms.js';

/**
 * Optional integration: fake `go` on PATH, real spawn (no mock).
 */
describe('goRunner integration (fake go binary)', () => {
  let tmpRoot;
  let prevPath;
  let prevPathEnv;

  beforeEach(async () => {
    tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'sks-goint-'));
    prevPath = process.env.SURFACE_ATOMS_PATH;
    prevPathEnv = process.env.PATH;
    process.env.SURFACE_ATOMS_PATH = tmpRoot;
    const binDir = await writeFakeGoRunner(tmpRoot);
    process.env.PATH = `${binDir}:${prevPathEnv}`;
  });

  afterEach(async () => {
    process.env.SURFACE_ATOMS_PATH = prevPath;
    process.env.PATH = prevPathEnv;
    await fs.rm(tmpRoot, { recursive: true, force: true });
  });

  it('spawn uses fake go without real Go install', async () => {
    vi.resetModules();
    const { goBuild, runSimulation } = await import('../server/goRunner.js');
    const build = await goBuild();
    expect(build.code).toBe(0);

    const run = await runSimulation(300, 1e-6);
    expect(run.code).toBe(0);
    const entries = await fs.readdir(tmpRoot);
    expect(entries.some((n) => n.startsWith('result '))).toBe(true);
  });
});