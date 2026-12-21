import { EventEmitter } from 'events';
import { randomUUID } from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { SURFACE_ATOMS_PATH } from './config.js';
import { spawnSimulation } from './goRunner.js';
import { writeRunSnapshot } from './runSnapshot.js';
import { resultDirPath, inferQuasiSteadyFromProgress, rememberRunDir } from './results.js';
import { readStudioSettings } from './studioSettings.js';
import {
  listResultDirNames,
  waitForNewResultDir,
  readProgressFromXlsx,
  parseSimulatorLogLine,
} from './runProgress.js';

/** @typedef {'pending'|'running'|'success'|'failed'} JobStatus */

/** @type {Map<string, { emitter: EventEmitter, status: JobStatus, meta: object }>} */
const jobs = new Map();

export function getRunJob(jobId) {
  return jobs.get(jobId) ?? null;
}

/**
 * @param {{ temperature: number, simulationTime: number, experimentsRoot?: string, experimentName?: string }} params
 */
export function startRunJob(params) {
  const jobId = randomUUID();
  const emitter = new EventEmitter();
  jobs.set(jobId, {
    emitter,
    status: 'pending',
    meta: { ...params, startedAt: new Date().toISOString(), jobId },
  });

  void runJobAsync(jobId, params, emitter);
  return jobId;
}

async function runJobAsync(jobId, params, emitter) {
  const job = jobs.get(jobId);
  if (!job) return;
  job.status = 'running';
  const wallStart = Date.now();
  const { temperature, simulationTime, runContext } = params;

  const before = new Set(await listResultDirNames(SURFACE_ATOMS_PATH));
  let runDirName = null;
  let runDir = null;
  let pollTimer = null;

  const emit = (event, payload) => {
    emitter.emit('event', { event, ...payload });
  };

  emit('status', { status: 'running', wallElapsedSec: 0 });

  try {
    const childPromise = spawnSimulation(temperature, simulationTime, {
      onStdout: (chunk) => {
        for (const line of chunk.split(/\r?\n/)) {
          if (!line.trim()) continue;
          const parsed = parseSimulatorLogLine(line);
          emit('log', { stream: 'stdout', ...parsed });
        }
      },
      onStderr: (chunk) => {
        for (const line of chunk.split(/\r?\n/)) {
          if (!line.trim()) continue;
          const parsed = parseSimulatorLogLine(line);
          emit('log', { stream: 'stderr', ...parsed });
        }
      },
    });

    const detectDirPromise = (async () => {
      runDirName = await waitForNewResultDir(SURFACE_ATOMS_PATH, before, 180_000);
      if (!runDirName) return;
      runDir = resultDirPath(runDirName);
      emit('run_dir', { runId: runDirName, path: runDir });

      pollTimer = setInterval(async () => {
        const prog = await readProgressFromXlsx(runDir);
        const wallElapsedSec = (Date.now() - wallStart) / 1000;
        let percent = null;
        if (prog?.simulatedTime != null && simulationTime > 0) {
          percent = Math.min(100, (prog.simulatedTime / simulationTime) * 100);
        }
        emit('progress', {
          ...prog,
          simulationTimeEnd: simulationTime,
          percent,
          wallElapsedSec,
        });
      }, 750);
    })();

    const result = await childPromise;
    await detectDirPromise;
    if (pollTimer) clearInterval(pollTimer);

    const wallElapsedSec = (Date.now() - wallStart) / 1000;

    if (result.code !== 0) {
      job.status = 'failed';
      emit('finished', {
        success: false,
        code: result.code,
        wallElapsedSec,
        stderr: result.stderr,
        stdout: result.stdout,
      });
      return;
    }

    if (!runDirName) {
      const after = await listResultDirNames(SURFACE_ATOMS_PATH);
      runDirName = after.find((n) => !before.has(n)) ?? after[0] ?? null;
    }
    if (runDirName) runDir = resultDirPath(runDirName);

    let quasiSteady = null;
    if (runDir) {
      const prog = await readProgressFromXlsx(runDir);
      quasiSteady = inferQuasiSteadyFromProgress({
        simulationTimeEnd: simulationTime,
        simulatedTime: prog?.simulatedTime,
        stopOnQuasiSteady: runContext?.config?.simulating?.stopOnQuasiSteady,
      });
    }

    if (runDir) {
      await writeRunSnapshot(runDir, {
        temperature,
        simulationTime,
        runContext,
        quasiSteady,
        wallElapsedSec,
      });
      const relocation = await maybeRelocateRun(runDir, runDirName, params);
      await rememberRunDir(runDirName, relocation?.path ?? runDir);
    }

    job.status = 'success';
    emit('finished', {
      success: true,
      code: 0,
      wallElapsedSec,
      runId: runDirName,
      quasiSteady,
    });
  } catch (err) {
    if (pollTimer) clearInterval(pollTimer);
    job.status = 'failed';
    emit('finished', { success: false, error: err.message, wallElapsedSec: (Date.now() - wallStart) / 1000 });
  }
}

async function maybeRelocateRun(runDir, runId, params) {
  const settings = await readStudioSettings();
  const root = (params.experimentsRoot ?? settings.experimentsRoot ?? '').trim();
  const name = (params.experimentName ?? settings.experimentName ?? '').trim();
  if (!root || !name) return { relocated: false };

  const destParent = path.join(root, name);
  const destDir = path.join(destParent, runId);
  await fs.mkdir(destParent, { recursive: true });

  try {
    await fs.rename(runDir, destDir);
    return { relocated: true, path: destDir };
  } catch {
    await fs.cp(runDir, destDir, { recursive: true });
    await fs.rm(runDir, { recursive: true, force: true });
    return { relocated: true, path: destDir, copied: true };
  }
}

export async function prepareRunJobParams(body) {
  const { readConfigForRun } = await import('./runSnapshot.js');
  const runContext = await readConfigForRun();
  return {
    temperature: Number(body.temperature ?? 300),
    simulationTime: Number(body.simulationTime ?? 1e-6),
    experimentsRoot: body.experimentsRoot,
    experimentName: body.experimentName,
    runContext,
  };
}

export function subscribeRunJob(jobId, listener) {
  const job = jobs.get(jobId);
  if (!job) return null;
  job.emitter.on('event', listener);
  return () => job.emitter.off('event', listener);
}