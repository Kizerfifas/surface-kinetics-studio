import { PORT, SURFACE_ATOMS_PATH } from './config.js';
import { createApp } from './app.js';

const app = createApp();

app.listen(PORT, () => {
  console.log(`Surface Kinetics Studio: http://localhost:${PORT}`);
  console.log(`surface-atoms: ${SURFACE_ATOMS_PATH}`);
});