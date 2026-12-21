import fs from 'fs/promises';
import path from 'path';
import readXlsxFile from 'read-excel-file/node';

/**
 * List `result …` directory names under surface-atoms root.
 * @param {string} root
 */
export async function listResultDirNames(root) {
  const entries = await fs.readdir(root, { withFileTypes: true });
  return entries
    .filter((e) => e.isDirectory() && e.name.startsWith('result '))
    .map((e) => e.name);
}

/**
 * Wait for a new result folder after `before` set.
 * @param {string} root
 * @param {Set<string>} before
 * @param {number} timeoutMs
 */
export async function waitForNewResultDir(root, before, timeoutMs = 120_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const now = await listResultDirNames(root);
    const novel = now.find((n) => !before.has(n));
    if (novel) return novel;
    await new Promise((r) => setTimeout(r, 250));
  }
  return null;
}

/**
 * Read latest simulation progress from partial xlsx in result dir.
 * @param {string} runDir
 */
export async function readProgressFromXlsx(runDir) {
  let files;
  try {
    files = await fs.readdir(runDir);
  } catch {
    return null;
  }
  const xlsxName = files.find((f) => f.endsWith('.xlsx'));
  if (!xlsxName) return null;

  const full = path.join(runDir, xlsxName);
  let buf;
  try {
    buf = await fs.readFile(full);
  } catch {
    return null;
  }
  if (buf.length < 100) return { xlsxFile: xlsxName, rowCount: 0 };

  try {
    const rows = await readXlsxFile(buf);
    if (rows.length < 2) return { xlsxFile: xlsxName, rowCount: Math.max(0, rows.length - 1) };

    const headers = rows[0].map((h) => (h == null ? '' : String(h)));
    const timeIdx = headers.indexOf('Simulation time');
    const stepIdx = headers.findIndex((h) => h === 'Step N' || h === 'Step');
    const last = rows[rows.length - 1];
    const simulatedTime =
      timeIdx >= 0 && last[timeIdx] != null ? Number(last[timeIdx]) : null;
    const step = stepIdx >= 0 && last[stepIdx] != null ? Number(last[stepIdx]) : null;

    return {
      xlsxFile: xlsxName,
      rowCount: rows.length - 1,
      simulatedTime: Number.isFinite(simulatedTime) ? simulatedTime : null,
      step: Number.isFinite(step) ? step : null,
    };
  } catch {
    return { xlsxFile: xlsxName, rowCount: 0, parseError: true };
  }
}

/**
 * Parse streamed log line for slog text progress (`Simulated N%`, quasi-steady).
 * @param {string} line
 */
export function parseSimulatorLogLine(line) {
  const out = { line };
  const pct = line.match(/Simulated\s+(\d+)%/);
  if (pct) out.percent = Number(pct[1]);
  if (/quasi-steady|Quasi-steady/i.test(line)) out.quasiSteady = true;
  const phys = line.match(/physical[_\s]time[=:\s]+([0-9.eE+-]+)/i);
  if (phys) out.simulatedTime = Number(phys[1]);
  return out;
}