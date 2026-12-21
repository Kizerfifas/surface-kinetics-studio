import express from 'express';
import cors from 'cors';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { SURFACE_ATOMS_PATH, DEFAULT_SCHEME_FILE } from './config.js';
import { goBuild, goTest, runSimulation, runResultsCombiner } from './goRunner.js';
import {
  listSchemeFiles,
  readScheme,
  writeScheme,
  createScheme,
  saveSchemeAs,
  emptyScheme,
  schemeToYaml,
  yamlToScheme,
  EVENT_TYPES,
  BUILTIN_FORMULA_PRESETS,
  expandFormula,
  listPresetsForUI,
  mergeRegistries,
  validateSchemeExpressions,
} from './schemes.js';
import { collectSchemeWarnings, loadReactionCatalog } from './schemeValidator.js';
import {
  listResultRuns,
  getResultHtmlPath,
  parseResultXlsx,
  buildChartSeries,
  listResultFiles,
  getResultFilePath,
  xlsxDataToCsv,
  pickXlsxExportSheets,
  resolveRunDir,
} from './results.js';
import { buildTableXlsxBuffer } from './xlsxExport.js';
import { readStudioSettings, writeStudioSettings } from './studioSettings.js';
import { startRunJob, getRunJob, subscribeRunJob, prepareRunJobParams } from './runJobs.js';
import {
  readSimConfig,
  writeSimConfig,
  writeSimConfigYaml,
  parseConfigYaml,
  configToYamlText,
  normalizeConfig,
  validateConfig,
  presetSingleComponent,
  presetTwoComponent,
  setConfigSchemePath,
  CHECK_PARAM_NAMES,
  CONFIG_PATH,
} from './simConfig.js';
import { readConfigForRun, getGoBuildStatus } from './runSnapshot.js';
import {
  listDatabaseEntries,
  getDatabaseEntry,
  applyDatabaseEntry,
} from './databases.js';
import { runParameterSweep, computeAtomFlux } from './sweep.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '2mb' }));

  // --- Health & config ---
  app.get('/api/health', async (_req, res) => {
    try {
      const build = await getGoBuildStatus();
      res.json({
        ok: true,
        surfaceAtomsPath: SURFACE_ATOMS_PATH,
        configPath: CONFIG_PATH,
        build,
      });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  app.get('/api/run/readiness', async (_req, res) => {
    try {
      const [runContext, build] = await Promise.all([readConfigForRun(), getGoBuildStatus()]);
      res.json({ runContext, build });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

// --- Schemes ---
function isSchemeYamlFilename(name) {
  const base = path.basename(String(name || ''));
  return base.endsWith('.yaml') || base.endsWith('.yml');
}

app.get('/api/schemes', async (_req, res) => {
  try {
    const files = await listSchemeFiles();
    res.json({ files, defaultFile: DEFAULT_SCHEME_FILE, eventTypes: EVENT_TYPES });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Literal paths first (before /:filename) so "create" is not treated as a filename.
app.post('/api/schemes/new-file', async (req, res) => {
  try {
    const { filename, template, source } = req.body || {};
    if (!filename) return res.status(400).json({ error: 'filename required' });
    const { overwrite } = req.body || {};
    const out = await createScheme(filename, {
      template: template || 'empty',
      source,
      overwrite: !!overwrite,
    });
    res.json(out);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.post('/api/schemes/create', async (req, res) => {
  try {
    const { filename, template, source, overwrite } = req.body || {};
    if (!filename) return res.status(400).json({ error: 'filename required' });
    const out = await createScheme(filename, {
      template: template || 'empty',
      source,
      overwrite: !!overwrite,
    });
    res.json(out);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.post('/api/schemes/save-as', async (req, res) => {
  try {
    const { filename, scheme, overwrite } = req.body || {};
    if (!filename) return res.status(400).json({ error: 'filename required' });
    if (!scheme) return res.status(400).json({ error: 'scheme required' });
    const out = await saveSchemeAs(filename, scheme, { overwrite: !!overwrite });
    res.json(out);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.post('/api/schemes/validate', async (req, res) => {
  try {
    const { yaml: rawYaml, scheme: schemeBody } = req.body;
    const scheme = rawYaml != null ? yamlToScheme(rawYaml) : schemeBody;
    if (!scheme) throw new Error('Provide yaml or scheme');
    if (rawYaml == null && schemeBody) validateSchemeExpressions(schemeBody);
    const { warnings, errors } = await collectSchemeWarnings(scheme);
    if (errors.length) {
      return res.status(400).json({ valid: false, error: errors.join('; '), warnings });
    }
    res.json({ valid: true, warnings });
  } catch (e) {
    res.status(400).json({ valid: false, error: e.message });
  }
});

app.get('/api/schemes/reaction-catalog', async (_req, res) => {
  try {
    const catalog = await loadReactionCatalog();
    res.json(catalog);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/schemes/formula-presets', (req, res) => {
  const context = req.query.context || '';
  res.json({
    builtins: BUILTIN_FORMULA_PRESETS,
    presets: listPresetsForUI({}, context || undefined),
  });
});

app.post('/api/schemes/parse', (req, res) => {
  try {
    const { yaml: raw } = req.body || {};
    if (raw == null) return res.status(400).json({ error: 'yaml required' });
    const scheme = yamlToScheme(raw);
    res.json({ scheme, text: schemeToYaml(scheme) });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.post('/api/schemes/expand-expr', (req, res) => {
  try {
    const { expr, functions } = req.body || {};
    if (!expr) return res.status(400).json({ error: 'expr required' });
    const reg = mergeRegistries(functions || {});
    const expanded = expandFormula(expr, reg);
    res.json({ expr, expanded, unchanged: expanded === expr });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.get('/api/schemes/template/empty', (_req, res) => {
  res.json({ scheme: emptyScheme(), yaml: schemeToYaml(emptyScheme()) });
});

app.post('/api/schemes/serialize', (req, res) => {
  try {
    const { scheme } = req.body;
    if (!scheme) return res.status(400).json({ error: 'scheme required' });
    res.json({ yaml: schemeToYaml(scheme) });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.get('/api/schemes/:filename', async (req, res) => {
  try {
    if (!isSchemeYamlFilename(req.params.filename)) {
      return res.status(404).json({
        error: 'Ожидается имя файла .yaml/.yml. Перезапустите API (npm run dev:server).',
      });
    }
    const data = await readScheme(req.params.filename);
    res.json(data);
  } catch (e) {
    res.status(404).json({ error: e.message });
  }
});

app.post('/api/schemes/:filename', async (req, res) => {
  try {
    if (!isSchemeYamlFilename(req.params.filename)) {
      return res.status(400).json({
        error:
          'Имя файла должно оканчиваться на .yaml или .yml. Если создаёте схему — перезапустите сервер Studio (npm run dev).',
      });
    }
    const { scheme, yaml: rawYaml } = req.body;
    const out = rawYaml != null
      ? await writeScheme(req.params.filename, rawYaml, true)
      : await writeScheme(req.params.filename, scheme ?? emptyScheme(), false);
    res.json(out);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// --- Simulation config (config.yaml) ---
app.get('/api/config', async (_req, res) => {
  try {
    const data = await readSimConfig();
    res.json({
      config: data.config,
      text: data.text,
      checkParamNames: CHECK_PARAM_NAMES,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/config', async (req, res) => {
  try {
    const { config } = req.body;
    if (!config) return res.status(400).json({ error: 'config required' });
    const out = await writeSimConfig(config);
    res.json(out);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.post('/api/config/yaml', async (req, res) => {
  try {
    const { yaml: raw } = req.body;
    if (raw == null) return res.status(400).json({ error: 'yaml required' });
    const out = await writeSimConfigYaml(raw);
    res.json(out);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.post('/api/config/parse-yaml', (req, res) => {
  try {
    const { yaml: raw } = req.body || {};
    if (raw == null) return res.status(400).json({ error: 'yaml required' });
    res.json(parseConfigYaml(raw));
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.post('/api/config/serialize', (req, res) => {
  try {
    const { config } = req.body || {};
    if (!config) return res.status(400).json({ error: 'config required' });
    const normalized = normalizeConfig(config);
    validateConfig(normalized);
    res.json({ config: normalized, text: configToYamlText(normalized) });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.post('/api/config/preset/:name', async (req, res) => {
  try {
    const preset =
      req.params.name === 'single'
        ? presetSingleComponent()
        : req.params.name === 'two'
          ? presetTwoComponent()
          : null;
    if (!preset) return res.status(400).json({ error: 'Unknown preset (single | two)' });
    const out = await writeSimConfig(preset);
    res.json(out);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// --- Parameter databases ---
app.get('/api/databases', async (_req, res) => {
  try {
    res.json({ entries: await listDatabaseEntries() });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/databases/:id', async (req, res) => {
  try {
    res.json(await getDatabaseEntry(req.params.id));
  } catch (e) {
    res.status(404).json({ error: e.message });
  }
});

app.post('/api/databases/:id/apply', async (req, res) => {
  try {
    const { elementName } = req.body || {};
    res.json(await applyDatabaseEntry(req.params.id, { elementName }));
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.post('/api/physics/atom-flux', (req, res) => {
  try {
    const { mass, agDensity, temperature } = req.body || {};
    const T = Number(temperature);
    const m = Number(mass);
    const n = Number(agDensity);
    if (![T, m, n].every(Number.isFinite)) {
      return res.status(400).json({ error: 'mass, agDensity, temperature required' });
    }
    res.json({ atomFlux: computeAtomFlux(m, n, T) });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// --- Parameter sweep ---
app.get('/api/sweeps', async (_req, res) => {
  try {
    const dir = path.join(__dirname, '../data/sweeps');
    let files = [];
    try {
      files = (await fs.readdir(dir)).filter((f) => f.endsWith('.json')).sort().reverse();
    } catch {
      files = [];
    }
    res.json({ files });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/go/sweep', async (req, res) => {
  try {
    const result = await runParameterSweep(req.body || {});
    res.json({
      success: result.successCount === result.runs.length,
      successCount: result.successCount,
      total: result.runs.length,
      manifestPath: result.manifestPath,
      runs: result.runs,
    });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

  // Activate scheme in config.yaml (schemePath)
  app.post('/api/config/scheme-path', async (req, res) => {
    try {
      const { filename } = req.body;
      const out = await setConfigSchemePath(filename || DEFAULT_SCHEME_FILE);
      res.json({ schemePath: out.config.schemePath, config: out.config, text: out.text });
    } catch (e) {
      res.status(400).json({ error: e.message });
    }
  });

// --- Go build / test / run ---
app.post('/api/go/build', async (_req, res) => {
  try {
    const result = await goBuild();
    if (result.code === 0) {
      await writeStudioSettings({ lastGoBuildAt: new Date().toISOString() });
    }
    res.json({
      success: result.code === 0,
      code: result.code,
      stdout: result.stdout,
      stderr: result.stderr,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/go/test', async (_req, res) => {
  try {
    const result = await goTest();
    res.json({
      success: result.code === 0,
      code: result.code,
      stdout: result.stdout,
      stderr: result.stderr,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/go/combine-results', async (_req, res) => {
  try {
    const result = await runResultsCombiner();
    res.json({
      success: result.code === 0,
      code: result.code,
      stdout: result.stdout,
      stderr: result.stderr,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/settings/experiment', async (_req, res) => {
  try {
    res.json(await readStudioSettings());
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/settings/experiment', async (req, res) => {
  try {
    const { experimentsRoot, experimentName } = req.body || {};
    const next = await writeStudioSettings({
      ...(experimentsRoot != null ? { experimentsRoot: String(experimentsRoot) } : {}),
      ...(experimentName != null ? { experimentName: String(experimentName) } : {}),
    });
    res.json(next);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.post('/api/go/run', async (req, res) => {
  try {
    const params = await prepareRunJobParams(req.body || {});
    if (!Number.isFinite(params.temperature) || !Number.isFinite(params.simulationTime)) {
      return res.status(400).json({ error: 'Invalid temperature or simulationTime' });
    }
    const asyncRun = req.query.async === '1' || req.body?.async === true;
    if (asyncRun) {
      const jobId = startRunJob(params);
      return res.status(202).json({ jobId, async: true });
    }
    const result = await runSimulation(params.temperature, params.simulationTime);
    const runs = await listResultRuns();
    res.json({
      success: result.code === 0,
      code: result.code,
      stdout: result.stdout,
      stderr: result.stderr,
      latestRun: runs[0] ?? null,
      runContext: result.runContext ?? null,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/go/run/jobs/:jobId/events', (req, res) => {
  const job = getRunJob(req.params.jobId);
  if (!job) return res.status(404).json({ error: 'Job not found' });

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const send = (payload) => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  send({ event: 'status', status: job.status });

  const unsub = subscribeRunJob(req.params.jobId, (payload) => send(payload));
  req.on('close', () => {
    unsub?.();
  });
});

// --- Results ---
app.get('/api/results', async (_req, res) => {
  try {
    res.json(await listResultRuns());
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/results/:runId', async (req, res) => {
  try {
    const runs = await listResultRuns();
    const run = runs.find((r) => r.id === req.params.runId);
    if (!run) return res.status(404).json({ error: 'Run not found' });
    const dirPath = await resolveRunDir(req.params.runId);
    const xlsx = await parseResultXlsx(req.params.runId);
    const charts = xlsx ? buildChartSeries(xlsx) : [];
    res.json({ ...run, dirPath, xlsx, charts });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/results/:runId/files', async (req, res) => {
  try {
    res.json(await listResultFiles(req.params.runId));
  } catch (e) {
    res.status(404).json({ error: e.message });
  }
});

app.get('/api/results/:runId/download/:filename', async (req, res) => {
  try {
    const filePath = await getResultFilePath(req.params.runId, req.params.filename);
    res.download(filePath);
  } catch (e) {
    res.status(404).json({ error: e.message });
  }
});

app.get('/api/results/:runId/table.csv', async (req, res) => {
  try {
    const sheet = req.query.sheet != null ? String(req.query.sheet) : undefined;
    const xlsx = await parseResultXlsx(req.params.runId, { sheetName: sheet });
    if (!xlsx) return res.status(404).json({ error: 'No table data' });
    const exportSheets = pickXlsxExportSheets(xlsx, sheet);
    const table = exportSheets[0];
    if (!table?.headers?.length) return res.status(404).json({ error: 'No table data' });
    const csv = xlsxDataToCsv(table);
    const base = path.basename(req.params.runId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(`${base} table.csv`)}"`,
    );
    res.send(csv);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/results/:runId/table.xlsx', async (req, res) => {
  try {
    const sheet = req.query.sheet != null ? String(req.query.sheet) : undefined;
    const xlsx = await parseResultXlsx(req.params.runId, { sheetName: sheet });
    if (!xlsx) return res.status(404).json({ error: 'No table data' });
    const exportSheets = pickXlsxExportSheets(xlsx, sheet);
    if (!exportSheets.some((s) => s.headers?.length)) {
      return res.status(404).json({ error: 'No table data' });
    }
    const buffer = await buildTableXlsxBuffer(exportSheets);
    const base = path.basename(req.params.runId);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(`${base} table.xlsx`)}"`,
    );
    res.send(buffer);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/** Serve result HTML for iframe */
app.get('/api/results/:runId/html', async (req, res) => {
  try {
    const htmlPath = await getResultHtmlPath(req.params.runId);
    if (!htmlPath) return res.status(404).send('No HTML report');
    const html = await fs.readFile(htmlPath, 'utf8');
    res.type('html').send(html);
  } catch (e) {
    res.status(500).send(e.message);
  }
});

// Production: serve React build
const clientDist = path.join(__dirname, '../client/dist');
app.use(express.static(clientDist));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api')) return next();
  res.sendFile(path.join(clientDist, 'index.html'), (err) => {
    if (err) next();
  });
});

  return app;
}
