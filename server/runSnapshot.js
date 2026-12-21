import fs from 'fs/promises';
import path from 'path';
import { SURFACE_ATOMS_PATH } from './config.js';
import { CONFIG_PATH, readSimConfig } from './simConfig.js';

export const MANIFEST_NAME = 'studio-run-manifest.json';
export const CONFIG_SNAPSHOT_NAME = 'studio-config.yaml';
export const SCHEME_SNAPSHOT_NAME = 'studio-scheme.yaml';

const GO_BINARY = path.join(SURFACE_ATOMS_PATH, 'surface-atoms');

/** @returns {Promise<{ needsGoBuild: boolean, binaryPath: string, binaryMtime: string | null, newestSourceMtime: string | null }>} */
export async function getGoBuildStatus() {
  let binaryMtime = null;
  try {
    const st = await fs.stat(GO_BINARY);
    binaryMtime = st.mtime.toISOString();
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }

  const newestSource = await findNewestGoSourceMtime(SURFACE_ATOMS_PATH);
  const needsGoBuild =
    newestSource != null &&
    (binaryMtime == null || new Date(newestSource) > new Date(binaryMtime));

  const schemeStatus = await getSchemeBuildHint(binaryMtime);

  return {
    needsGoBuild,
    ...schemeStatus,
    binaryPath: GO_BINARY,
    binaryMtime,
    newestSourceMtime: newestSource,
  };
}

/** Scheme YAML newer than binary → worth rebuilding before using compiled binary. */
async function getSchemeBuildHint(binaryMtime) {
  try {
    const { config } = await readSimConfig();
    const schemePath = config.schemePath;
    if (!schemePath) {
      return { schemeNeedsAttention: false, schemePath: null, schemeMtime: null };
    }
    const full = path.join(SURFACE_ATOMS_PATH, schemePath);
    const st = await fs.stat(full);
    const schemeMtime = st.mtime.toISOString();
    const schemeNeedsAttention =
      binaryMtime == null || st.mtime > new Date(binaryMtime);
    return { schemeNeedsAttention, schemePath, schemeMtime };
  } catch {
    return { schemeNeedsAttention: false, schemePath: null, schemeMtime: null };
  }
}

async function findNewestGoSourceMtime(root) {
  let newest = null;
  const stack = [root];
  const skip = new Set(['vendor', '.git', 'result ']);

  while (stack.length) {
    const dir = stack.pop();
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const ent of entries) {
      if (ent.name.startsWith('result ')) continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        if (skip.has(ent.name)) continue;
        stack.push(full);
      } else if (ent.name.endsWith('.go')) {
        const mtime = (await fs.stat(full)).mtime;
        if (!newest || mtime > newest) newest = mtime;
      }
    }
  }
  return newest ? newest.toISOString() : null;
}

/** Summary of config.yaml on disk (what go run will read). */
export async function readConfigForRun() {
  const { config, text, path: configPath } = await readSimConfig();
  const schemePath = config.schemePath || '';
  let schemeMtime = null;
  if (schemePath) {
    try {
      schemeMtime = (await fs.stat(path.join(SURFACE_ATOMS_PATH, schemePath))).mtime.toISOString();
    } catch {
      schemeMtime = null;
    }
  }
  let configMtime = null;
  try {
    configMtime = (await fs.stat(configPath)).mtime.toISOString();
  } catch {
    /* ignore */
  }

  return {
    config,
    text,
    configPath,
    configMtime,
    schemePath,
    schemeMtime,
    elementNames: (config.elements || []).map((e) => e.name),
    consts: config.consts,
  };
}

/**
 * Copy config + scheme used for this run into the result folder.
 * @param {string} runDir - absolute path to `result …` directory
 */
export async function writeRunSnapshot(
  runDir,
  { temperature, simulationTime, runContext, quasiSteady = null, wallElapsedSec = null },
) {
  await fs.mkdir(runDir, { recursive: true });

  const sim = runContext.config?.simulating ?? {};
  const manifest = {
    version: 2,
    capturedAt: new Date().toISOString(),
    temperature,
    simulationTime,
    configPath: runContext.configPath,
    configMtime: runContext.configMtime,
    schemePath: runContext.schemePath,
    schemeMtime: runContext.schemeMtime,
    schemeDisplayName: runContext.schemePath
      ? path.basename(runContext.schemePath)
      : 'legacy Fill()',
    elementNames: runContext.elementNames,
    consts: runContext.consts,
    simulating: {
      stopOnQuasiSteady: Boolean(sim.stopOnQuasiSteady),
      requiredStableChecks: sim.requiredStableChecks ?? null,
      checkParameters: sim.checkParameters ?? [],
      logPercent: sim.logPercent ?? null,
    },
    quasiSteady,
    wallElapsedSec,
    surfaceAtomsPath: SURFACE_ATOMS_PATH,
  };

  await fs.writeFile(path.join(runDir, MANIFEST_NAME), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  await fs.writeFile(path.join(runDir, CONFIG_SNAPSHOT_NAME), runContext.text, 'utf8');

  if (runContext.schemePath) {
    const schemeFull = path.join(SURFACE_ATOMS_PATH, runContext.schemePath);
    await fs.copyFile(schemeFull, path.join(runDir, SCHEME_SNAPSHOT_NAME));
  }
}

export async function readRunManifest(runDir) {
  try {
    const raw = await fs.readFile(path.join(runDir, MANIFEST_NAME), 'utf8');
    return JSON.parse(raw);
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
}