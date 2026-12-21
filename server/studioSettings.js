import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SETTINGS_PATH = path.join(__dirname, '../data/studio-settings.json');

const DEFAULTS = {
  experimentsRoot: '',
  experimentName: '',
  lastGoBuildAt: null,
};

export function settingsPath() {
  return SETTINGS_PATH;
}

/** @returns {Promise<typeof DEFAULTS>} */
export async function readStudioSettings() {
  try {
    const raw = await fs.readFile(SETTINGS_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return { ...DEFAULTS, ...parsed };
  } catch (e) {
    if (e.code === 'ENOENT') return { ...DEFAULTS };
    throw e;
  }
}

/** @param {Partial<typeof DEFAULTS>} patch */
export async function writeStudioSettings(patch) {
  const current = await readStudioSettings();
  const next = { ...current, ...patch };
  await fs.mkdir(path.dirname(SETTINGS_PATH), { recursive: true });
  await fs.writeFile(SETTINGS_PATH, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
  return next;
}