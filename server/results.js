import fs from 'fs/promises';
import path from 'path';
import readXlsxFile, { readSheetNames } from 'read-excel-file/node';
import { formatTableCellValue } from './tableFormat.js';
import { SURFACE_ATOMS_PATH } from './config.js';
import { readRunManifest } from './runSnapshot.js';
import { readRunLocationIndex, setRunLocation } from './runLocations.js';
import { readStudioSettings } from './studioSettings.js';

/**
 * @param {{ simulationTimeEnd: number, simulatedTime: number|null, stopOnQuasiSteady?: boolean }} p
 */
export function inferQuasiSteadyFromProgress(p) {
  const end = Number(p.simulationTimeEnd);
  const got = p.simulatedTime;
  if (!p.stopOnQuasiSteady || !Number.isFinite(end) || end <= 0 || got == null) {
    return { stopped: false, stoppedAtTime: got ?? null, inferred: true };
  }
  const ratio = got / end;
  const stopped = ratio < 0.995;
  return {
    stopped,
    stoppedAtTime: got,
    inferred: true,
    note: stopped
      ? 'Остановка до t_end (вероятно квази-стационар; slog отключён в CLI surface-atoms)'
      : null,
  };
}

async function collectRunFromDir(dirPath, id) {
  const files = await fs.readdir(dirPath);
  const html = files.find((f) => f.endsWith('.html'));
  const xlsx = files.find((f) => f.endsWith('.xlsx'));
  const tempMatch = id.match(/T(\d+)K/);
  const manifest = await readRunManifest(dirPath);
  return {
    id,
    name: id,
    temperature: tempMatch ? Number(tempMatch[1]) : manifest?.temperature ?? null,
    htmlFile: html || null,
    xlsxFile: xlsx || null,
    mtime: (await fs.stat(dirPath)).mtime.toISOString(),
    manifest,
    dirPath,
  };
}

async function walkExperimentRuns(root, runs, seen) {
  let entries;
  try {
    entries = await fs.readdir(root, { withFileTypes: true });
  } catch {
    return;
  }
  for (const ent of entries) {
    if (!ent.isDirectory()) continue;
    const full = path.join(root, ent.name);
    if (ent.name.startsWith('result ') && !seen.has(ent.name)) {
      seen.add(ent.name);
      runs.push(await collectRunFromDir(full, ent.name));
      continue;
    }
    await walkExperimentRuns(full, runs, seen);
  }
}

/** List result directories under surface-atoms and indexed / experiment roots. */
export async function listResultRuns() {
  const seen = new Set();
  const runs = [];

  const entries = await fs.readdir(SURFACE_ATOMS_PATH, { withFileTypes: true }).catch(() => []);
  for (const ent of entries) {
    if (!ent.isDirectory() || !ent.name.startsWith('result ')) continue;
    seen.add(ent.name);
    runs.push(await collectRunFromDir(path.join(SURFACE_ATOMS_PATH, ent.name), ent.name));
  }

  const idx = await readRunLocationIndex();
  for (const [id, dirPath] of Object.entries(idx)) {
    if (seen.has(id)) continue;
    try {
      await fs.access(dirPath);
      seen.add(id);
      runs.push(await collectRunFromDir(dirPath, id));
    } catch {
      /* stale index entry */
    }
  }

  const settings = await readStudioSettings();
  if (settings.experimentsRoot?.trim()) {
    await walkExperimentRuns(settings.experimentsRoot.trim(), runs, seen);
  }

  runs.sort((a, b) => (a.mtime < b.mtime ? 1 : -1));
  return runs.map(({ dirPath, ...rest }) => rest);
}

export async function resolveRunDir(runId) {
  const safe = path.basename(runId);
  if (!safe.startsWith('result ')) throw new Error('Invalid result run id');

  const defaultPath = path.join(SURFACE_ATOMS_PATH, safe);
  try {
    await fs.access(defaultPath);
    return defaultPath;
  } catch {
    /* continue */
  }

  const idx = await readRunLocationIndex();
  if (idx[safe]) {
    await fs.access(idx[safe]);
    return idx[safe];
  }

  const settings = await readStudioSettings();
  if (settings.experimentsRoot?.trim()) {
    const found = await findRunUnder(settings.experimentsRoot.trim(), safe);
    if (found) return found;
  }

  throw new Error('Run not found');
}

async function findRunUnder(root, runId) {
  const target = path.basename(runId);
  const stack = [root];
  while (stack.length) {
    const dir = stack.pop();
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const ent of entries) {
      if (!ent.isDirectory()) continue;
      const full = path.join(dir, ent.name);
      if (ent.name === target) return full;
      stack.push(full);
    }
  }
  return null;
}

export function resultDirPath(runId) {
  return path.join(SURFACE_ATOMS_PATH, path.basename(runId));
}

export async function rememberRunDir(runId, absoluteDir) {
  await setRunLocation(runId, absoluteDir);
}

export async function getResultHtmlPath(runId) {
  const dir = await resolveRunDir(runId);
  const files = await fs.readdir(dir);
  const html = files.find((f) => f.endsWith('.html'));
  if (!html) return null;
  return path.join(dir, html);
}

export async function listResultFiles(runId) {
  const dir = await resolveRunDir(runId);
  const files = await fs.readdir(dir);
  return { dirPath: dir, files };
}

export async function getResultFilePath(runId, filename) {
  const base = path.basename(filename);
  const dir = await resolveRunDir(runId);
  const full = path.join(dir, base);
  if (!full.startsWith(dir)) throw new Error('Invalid path');
  await fs.access(full);
  return full;
}

function rowsToTable(rows, sheetName) {
  if (rows.length < 2) {
    return { headers: [], data: [], sheetName };
  }
  const headers = rows[0].map((h) => (h == null ? '' : String(h)));
  const data = rows.slice(1).map((row) => {
    const obj = {};
    headers.forEach((h, i) => {
      const v = row[i];
      obj[h] = v === null || v === undefined ? null : v;
    });
    return obj;
  });
  return { headers, data, sheetName };
}

export async function parseResultXlsx(runId, { sheetName: sheetFilter } = {}) {
  const dir = await resolveRunDir(runId);
  const files = await fs.readdir(dir);
  const xlsxName = files.find((f) => f.endsWith('.xlsx'));
  if (!xlsxName) return null;

  const buf = await fs.readFile(path.join(dir, xlsxName));
  const names = await readSheetNames(buf);
  const sheetNames = names.length ? names : ['Sheet1'];
  const sheets = [];
  for (const name of sheetNames) {
    const rows = await readXlsxFile(buf, { sheet: name });
    sheets.push(rowsToTable(rows, name));
  }

  const active =
    sheetFilter != null
      ? sheets.find((s) => s.sheetName === sheetFilter) || sheets[0]
      : sheets[0];

  return {
    headers: active?.headers ?? [],
    data: active?.data ?? [],
    sheetName: active?.sheetName ?? 'Sheet1',
    sheetNames: sheets.map((s) => s.sheetName),
    sheets,
    fileName: xlsxName,
  };
}

/** Tables to export (one or selected sheet). */
export function pickXlsxExportSheets(xlsxData, sheetName) {
  const sheets = xlsxData?.sheets?.length ? xlsxData.sheets : [xlsxData];
  if (sheetName) {
    const one = sheets.find((s) => s.sheetName === sheetName);
    return one ? [one] : sheets.slice(0, 1);
  }
  return sheets;
}

export function xlsxDataToCsv(xlsxData) {
  if (!xlsxData?.headers?.length) return '';
  const esc = (v) => {
    const s = v == null ? '' : formatTableCellValue(v);
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const lines = [xlsxData.headers.map(esc).join(',')];
  for (const row of xlsxData.data) {
    lines.push(xlsxData.headers.map((h) => esc(row[h])).join(','));
  }
  return `${lines.join('\n')}\n`;
}

const PREFERRED_CHART_KEYS = [
  'Surface coverage',
  'Density F',
  'Density S',
  'Qty atoms on surface',
  'Recomb Er',
];

/** Build chart series from xlsx for React ECharts (1- and 2-component). */
export function buildChartSeries(xlsxData) {
  if (!xlsxData?.data?.length) return [];
  const timeKey = 'Simulation time';
  const headers = xlsxData.headers.filter((h) => h !== timeKey);

  const totals = PREFERRED_CHART_KEYS.filter((k) => headers.includes(k)).map((yKey) => ({
    title: yKey,
    yKey,
  }));

  const perElement = headers
    .filter((h) => h.includes(' - '))
    .map((h) => {
      const [el, metric] = h.split(' - ', 2);
      return { title: h, yKey: h, element: el, metric };
    })
    .filter((c) =>
      ['Surface coverage', 'Density F', 'Density S', 'Qty atoms on surface'].includes(c.metric),
    );

  const series = [...totals, ...perElement];
  const seen = new Set();

  return series
    .filter((c) => {
      if (seen.has(c.yKey)) return false;
      seen.add(c.yKey);
      return true;
    })
    .map((c) => ({
      title: c.title,
      x: xlsxData.data.map((r) => Number(r[timeKey]) ?? 0),
      y: xlsxData.data.map((r) => Number(r[c.yKey]) ?? 0),
    }));
}