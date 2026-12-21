const API = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${API}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data;
}

export const api = {
  health: () => request('/health'),
  runReadiness: () => request('/run/readiness'),
  listSchemes: () => request('/schemes'),
  createScheme: (filename, { template = 'empty', source, overwrite = false } = {}) =>
    request('/schemes/new-file', {
      method: 'POST',
      body: JSON.stringify({ filename, template, source, overwrite }),
    }),
  saveSchemeAs: (filename, scheme, { overwrite = false } = {}) =>
    request('/schemes/save-as', {
      method: 'POST',
      body: JSON.stringify({ filename, scheme, overwrite }),
    }),
  getScheme: (filename) => request(`/schemes/${encodeURIComponent(filename)}`),
  saveScheme: (filename, body) =>
    request(`/schemes/${encodeURIComponent(filename)}`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  validateScheme: (body) =>
    request('/schemes/validate', { method: 'POST', body: JSON.stringify(body) }),
  getReactionCatalog: () => request('/schemes/reaction-catalog'),
  expandExpr: (expr, functions) =>
    request('/schemes/expand-expr', {
      method: 'POST',
      body: JSON.stringify({ expr, functions }),
    }),
  listFormulaPresets: (context) =>
    request(`/schemes/formula-presets${context ? `?context=${context}` : ''}`),
  emptyTemplate: () => request('/schemes/template/empty'),
  serializeScheme: (scheme) =>
    request('/schemes/serialize', { method: 'POST', body: JSON.stringify({ scheme }) }),
  parseSchemeYaml: (yaml) =>
    request('/schemes/parse', { method: 'POST', body: JSON.stringify({ yaml }) }),
  serializeConfig: (config) =>
    request('/config/serialize', { method: 'POST', body: JSON.stringify({ config }) }),
  parseConfigYaml: (yaml) =>
    request('/config/parse-yaml', { method: 'POST', body: JSON.stringify({ yaml }) }),
  setSchemePath: (filename) =>
    request('/config/scheme-path', { method: 'POST', body: JSON.stringify({ filename }) }),
  getConfig: () => request('/config'),
  saveConfig: (config) =>
    request('/config', { method: 'POST', body: JSON.stringify({ config }) }),
  saveConfigYaml: (yaml) =>
    request('/config/yaml', { method: 'POST', body: JSON.stringify({ yaml }) }),
  applyConfigPreset: (preset) =>
    request(`/config/preset/${preset}`, { method: 'POST' }),
  listDatabases: () => request('/databases'),
  getDatabase: (id) => request(`/databases/${encodeURIComponent(id)}`),
  applyDatabase: (id, body = {}) =>
    request(`/databases/${encodeURIComponent(id)}/apply`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  atomFlux: (mass, agDensity, temperature) =>
    request('/physics/atom-flux', {
      method: 'POST',
      body: JSON.stringify({ mass, agDensity, temperature }),
    }),
  listSweeps: () => request('/sweeps'),
  goSweep: (body) =>
    request('/go/sweep', { method: 'POST', body: JSON.stringify(body) }),
  combineResults: () => request('/go/combine-results', { method: 'POST' }),
  goBuild: () => request('/go/build', { method: 'POST' }),
  goTest: () => request('/go/test', { method: 'POST' }),
  goRun: (temperature, simulationTime, extra = {}) =>
    request('/go/run', {
      method: 'POST',
      body: JSON.stringify({ temperature, simulationTime, ...extra }),
    }),
  goRunAsync: (temperature, simulationTime, extra = {}) =>
    request('/go/run?async=1', {
      method: 'POST',
      body: JSON.stringify({ temperature, simulationTime, async: true, ...extra }),
    }),
  runJobEventsUrl: (jobId) => `${API}/go/run/jobs/${encodeURIComponent(jobId)}/events`,
  getExperimentSettings: () => request('/settings/experiment'),
  saveExperimentSettings: (body) =>
    request('/settings/experiment', { method: 'POST', body: JSON.stringify(body) }),
  listResults: () => request('/results'),
  getResult: (runId) => request(`/results/${encodeURIComponent(runId)}`),
  resultHtmlUrl: (runId) => `${API}/results/${encodeURIComponent(runId)}/html`,
  resultDownloadUrl: (runId, filename) =>
    `${API}/results/${encodeURIComponent(runId)}/download/${encodeURIComponent(filename)}`,
  resultTableCsvUrl: (runId, sheet) => {
    const q = sheet ? `?sheet=${encodeURIComponent(sheet)}` : '';
    return `${API}/results/${encodeURIComponent(runId)}/table.csv${q}`;
  },
  resultTableXlsxUrl: (runId, sheet) => {
    const q = sheet ? `?sheet=${encodeURIComponent(sheet)}` : '';
    return `${API}/results/${encodeURIComponent(runId)}/table.xlsx${q}`;
  },
};
