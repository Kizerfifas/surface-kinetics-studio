import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE_XLSX = path.join(__dirname, '../fixtures/minimal_result.xlsx');

/**
 * Create a temp surface-atoms layout with one result run folder.
 * @param {string} root
 */
export async function seedStubResultRun(root) {
  await fs.mkdir(root, { recursive: true });
  const runName = 'result 2020-01-01 12_00_00 T300K';
  const runDir = path.join(root, runName);
  await fs.mkdir(runDir, { recursive: true });
  await fs.writeFile(path.join(runDir, 'report.html'), '<html><body>test</body></html>', 'utf8');
  await fs.copyFile(FIXTURE_XLSX, path.join(runDir, 'data.xlsx'));
  return runName;
}

/** Fake `go` binary: exits 0 and optionally creates a new result folder on `run`. */
export async function writeFakeGoRunner(root) {
  const script = `#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const cmd = process.argv[2];
const root = ${JSON.stringify(root)};
if (cmd === 'build' || cmd === 'test') process.exit(0);
if (cmd === 'run') {
  const temp = process.argv[4];
  const runName = 'result ' + new Date().toISOString().slice(0,10) + ' 00_00_00 T' + temp + 'K';
  const dir = path.join(root, runName);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'stub.html'), '<html></html>');
  process.exit(0);
}
process.exit(1);
`;
  const binDir = path.join(root, '.fake-bin');
  await fs.mkdir(binDir, { recursive: true });
  const runner = path.join(binDir, 'go');
  await fs.writeFile(runner, script, { mode: 0o755 });
  return binDir;
}