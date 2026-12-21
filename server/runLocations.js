import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const INDEX_PATH = path.join(__dirname, '../data/run-locations.json');

/** @returns {Promise<Record<string, string>>} */
export async function readRunLocationIndex() {
  try {
    const raw = await fs.readFile(INDEX_PATH, 'utf8');
    return JSON.parse(raw);
  } catch (e) {
    if (e.code === 'ENOENT') return {};
    throw e;
  }
}

/** @param {string} runId
 * @param {string} absoluteDir
 */
export async function setRunLocation(runId, absoluteDir) {
  const idx = await readRunLocationIndex();
  idx[runId] = absoluteDir;
  await fs.mkdir(path.dirname(INDEX_PATH), { recursive: true });
  await fs.writeFile(INDEX_PATH, `${JSON.stringify(idx, null, 2)}\n`, 'utf8');
}