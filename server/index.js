import { createApp } from './app.js';
import { PORT, SURFACE_ATOMS_PATH } from './config.js';
import { CONFIG_PATH } from './simConfig.js';
import fs from 'fs/promises';

async function verifySurfaceAtomsPath() {
  try {
    await fs.access(SURFACE_ATOMS_PATH);
    await fs.access(CONFIG_PATH);
  } catch {
    console.warn(
      `[studio] surface-atoms not found at ${SURFACE_ATOMS_PATH}. ` +
        'Set SURFACE_ATOMS_PATH to the Go project (sibling ../surface-atoms).',
    );
  }
}

await verifySurfaceAtomsPath();

const app = createApp();
app.listen(PORT, () => {
  console.log(`Surface Kinetics Studio: http://localhost:${PORT}`);
  console.log(`surface-atoms: ${SURFACE_ATOMS_PATH}`);
  console.log(`config.yaml: ${CONFIG_PATH}`);
});