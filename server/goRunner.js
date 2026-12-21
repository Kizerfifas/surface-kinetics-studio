import child_process from 'node:child_process';
import path from 'path';
import { SURFACE_ATOMS_PATH } from './config.js';
import { readConfigForRun, writeRunSnapshot } from './runSnapshot.js';
import { listResultRuns, resultDirPath } from './results.js';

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
  const timeStr = String(simulationTime).replace(/_/g, '');
  return runInSurfaceAtoms(['go', 'run', '.', String(temperature), timeStr], {
    timeoutMs: 600_000,
    ...hooks,
  });
}

/** Run simulation: go run . <temperature> <simulationTime> */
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