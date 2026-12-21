import child_process from 'node:child_process';
import fs from 'fs/promises';
import path from 'path';
import { SURFACE_ATOMS_PATH } from './config.js';
import { readConfigForRun, writeRunSnapshot } from './runSnapshot.js';
import { listResultRuns, resultDirPath } from './results.js';

const GO_BINARY = path.join(SURFACE_ATOMS_PATH, 'surface-atoms');

/** Prefer prebuilt binary when present (Docker/production); otherwise `go run .`. */
export async function simulationCommandArgs(temperature, simulationTime) {
  const timeStr = String(simulationTime).replace(/_/g, '');
  const runArgs = [String(temperature), timeStr];
  try {
    await fs.access(GO_BINARY, fs.constants.X_OK);
    return [GO_BINARY, ...runArgs];
  } catch {
    return ['go', 'run', '.', ...runArgs];
  }
}

/**
 * Run a command in surface-atoms directory.
 * @returns {Promise<{ stdout: string, stderr: string, code: number }>}
 */
export function runInSurfaceAtoms(args, options = {}) {
  const { timeoutMs = 600_000, onStdout, onStderr } = options;
  return new Promise((resolve, reject) => {
    const proc = child_process.spawn(args[0], args.slice(1), {
      cwd: SURFACE_ATOMS_PATH,
      env: { ...process.env, PATH: process.env.PATH },
      shell: false,
    });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      proc.kill('SIGTERM');
      reject(new Error(`Command timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    proc.stdout.on('data', (d) => {
      const chunk = d.toString();
      stdout += chunk;
      onStdout?.(chunk);
    });
    proc.stderr.on('data', (d) => {
      const chunk = d.toString();
      stderr += chunk;
      onStderr?.(chunk);
    });
    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    proc.on('close', (code) => {
      clearTimeout(timer);
      resolve({ stdout, stderr, code: code ?? 1 });
    });
  });
}

export async function goBuild() {
  return runInSurfaceAtoms(['go', 'build', '-o', 'surface-atoms', '.'], { timeoutMs: 120_000 });
}

export async function goTest() {
  return runInSurfaceAtoms(['go', 'test', './internal/scheme/...', './internal/simulator/...'], {
    timeoutMs: 120_000,
  });
}

/**
 * Spawn simulation without awaiting (for streaming jobs). Caller awaits returned promise.
 * @param {number} temperature
 * @param {number} simulationTime
 * @param {{ onStdout?: (s:string)=>void, onStderr?: (s:string)=>void }} hooks
 */
export function spawnSimulation(temperature, simulationTime, hooks = {}) {
  return simulationCommandArgs(temperature, simulationTime).then((args) =>
    runInSurfaceAtoms(args, {
      timeoutMs: 600_000,
      ...hooks,
    }),
  );
}

/** Run simulation: prebuilt binary or `go run .` <temperature> <simulationTime> */
export async function runSimulation(temperature, simulationTime) {
  const runContext = await readConfigForRun();
  const result = await spawnSimulation(temperature, simulationTime);

  if (result.code === 0) {
    try {
      const runs = await listResultRuns();
      const latest = runs[0];
      if (latest?.id) {
        await writeRunSnapshot(resultDirPath(latest.id), {
          temperature,
          simulationTime,
          runContext,
        });
      }
    } catch {
      /* snapshot is best-effort; run output still valid */
    }
  }

  return { ...result, runContext };
}

/** Merge HTML charts from multiple result folders (two-component runs). */
export async function runResultsCombiner() {
  return runInSurfaceAtoms(['go', 'run', './scripts/results_combiner/main.go'], {
    timeoutMs: 120_000,
  });
}

export { GO_BINARY };