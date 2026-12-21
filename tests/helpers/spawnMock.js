import { mock } from 'node:test';
import child_process from 'node:child_process';
import { EventEmitter } from 'node:events';
import fs from 'fs/promises';
import path from 'path';
import { SURFACE_ATOMS_PATH } from '../../server/config.js';

/**
 * Stub `child_process.spawn` before dynamically importing the Express app (Go CLI not required).
 * @returns {import('node:test').MockFunctionContext}
 */
export function installSpawnMock({
  stdout = '',
  stderr = '',
  code = 0,
  /** Create a `result …` folder for async run jobs (avoids 180s wait). */
  simulateResultDir = false,
} = {}) {
  return mock.method(child_process, 'spawn', (_cmd, args) => {
    const proc = new EventEmitter();
    proc.stdout = new EventEmitter();
    proc.stderr = new EventEmitter();
    proc.kill = () => {};
    queueMicrotask(async () => {
      if (simulateResultDir) {
        const tempToken =
          args?.[1] === 'run' && args?.[3] != null
            ? args[3]
            : args?.[1] != null && args?.[0] !== 'go'
              ? args[1]
              : null;
        const T = tempToken != null ? Math.round(Number(tempToken)) : NaN;
        if (Number.isFinite(T)) {
          const dirName = `result _mock_spawn ${Date.now()} T${T}K`;
          await fs.mkdir(path.join(SURFACE_ATOMS_PATH, dirName), { recursive: true }).catch(() => {});
        }
      }
      if (stdout) proc.stdout.emit('data', stdout);
      if (stderr) proc.stderr.emit('data', stderr);
      proc.emit('close', code);
    });
    return proc;
  });
}

export async function createMockedApp() {
  const { createApp } = await import('../../server/app.js');
  return createApp();
}