import fs from 'fs/promises';
import path from 'path';
import yaml from 'js-yaml';
import { SCHEMES_DIR, DEFAULT_SCHEME_FILE } from './config.js';
import {
  BUILTIN_FORMULA_PRESETS,
  expandFormula,
  listPresetsForUI,
  mergeRegistries,
  validateSchemeExpressions,
} from './formulaPresets.js';

export {
  BUILTIN_FORMULA_PRESETS,
  expandFormula,
  listPresetsForUI,
  mergeRegistries,
  validateSchemeExpressions,
};

const EVENT_TYPES = [
  'adsorption_F',
  'adsorption_S',
  'desorption_F',
  'recomb_ER',
  'diffusion',
];

const RATE_UI_META = {
  r1: {
    label: 'Адсорбция на F-центрах',
    description: 'Поток атомов на несатурационные центры F.',
    reaction: 'X(g) + *F → X*F',
  },
  r2: {
    label: 'Десорбция с F',
    description: 'Термическая десорбция с F-центра (Arrhenius).',
    reaction: 'X*F → X(g) + *F',
  },
  r3: {
    label: 'Адсорбция на S-центрах',
    description: 'Поток на сатурационные центры S.',
    reaction: 'X(g) + *S → X*S',
  },
  r4: {
    label: 'Рекомбинация Эли–Ридела',
    description: 'E–R с барьером Er.',
    reaction: 'X*S + X → продукты',
  },
  r5: {
    label: 'Поверхностная диффузия',
    description: 'Прыжки по F; L–H и десорбция после диффузии — исходы, без отдельного rate.',
    reaction: 'X*F → X*F′',
  },
};

function rateRow(id, expr) {
  return { id, expr, ...RATE_UI_META[id] };
}

/** Starter scheme (Marinov-style presets, valid events). */
export function emptyScheme() {
  return {
    rates: [
      rateRow('r1', 'adsorption_flux()'),
      rateRow('r2', 'arrhenius(Vdes, Edes)'),
      rateRow('r3', 'adsorption_flux()'),
      rateRow('r4', 'er_with_r3(Er)'),
      rateRow('r5', 'arrhenius(Vdif, Edif)'),
    ],
    probabilities: [
      { id: 'recomb_S', expr: 'per(Er)' },
      { id: 'recomb_F', expr: 'plh(Erlh)' },
    ],
    events: [
      { event_type: 'adsorption_F', rate_id: 'r1', lambda_expr: 'bkl_sites_rate(free_F_sites, r1)' },
      { event_type: 'adsorption_S', rate_id: 'r3', lambda_expr: 'bkl_sites_rate(free_S_sites, r3)' },
      { event_type: 'desorption_F', rate_id: 'r2', lambda_expr: 'bkl_atoms_rate(atoms_on_F, r2)' },
      { event_type: 'recomb_ER', rate_id: 'r4', lambda_expr: 'bkl_atoms_rate(atoms_on_S, r4)' },
      { event_type: 'diffusion', rate_id: 'r5', lambda_expr: 'bkl_atoms_rate(atoms_on_F, r5)' },
    ],
  };
}

const SCHEME_NAME_RE = /^[a-zA-Z0-9_.-]+$/;

export function normalizeSchemeFilename(name) {
  const trimmed = String(name || '').trim();
  if (!trimmed) throw new Error('Укажите имя файла');
  if (trimmed.includes('..') || /[/\\]/.test(trimmed)) {
    throw new Error('Недопустимый путь к файлу');
  }
  const baseOnly = path.basename(trimmed).replace(/\.(ya?ml)$/i, '');
  if (!SCHEME_NAME_RE.test(baseOnly)) {
    throw new Error('Имя: только латиница, цифры, _, ., -');
  }
  return `${baseOnly}.yaml`;
}

function sanitizeSchemeFilename(name) {
  return normalizeSchemeFilename(name);
}

async function assertSchemeFileAvailable(full, safe, overwrite) {
  try {
    await fs.access(full);
    if (!overwrite) throw new Error(`Файл уже существует: ${safe}`);
  } catch (e) {
    if (e.code === 'ENOENT') return;
    throw e;
  }
}

/**
 * Create a new scheme file (fails if exists).
 * @param {'empty'|'marinov'|'copy'} template
 */
export async function createScheme(filename, { template = 'empty', source, overwrite = false } = {}) {
  const safe = sanitizeSchemeFilename(filename);
  const full = path.join(SCHEMES_DIR, safe);
  await assertSchemeFileAvailable(full, safe, overwrite);

  let scheme;
  if (template === 'marinov') {
    scheme = (await readScheme(DEFAULT_SCHEME_FILE)).scheme;
  } else if (template === 'copy') {
    if (!source) throw new Error('Для копии укажите source');
    scheme = (await readScheme(source)).scheme;
  } else {
    scheme = emptyScheme();
  }
  return writeScheme(safe, scheme);
}

/** Save scheme object under a new filename (Save as…). */
export async function saveSchemeAs(filename, scheme, { overwrite = false } = {}) {
  const safe = sanitizeSchemeFilename(filename);
  const full = path.join(SCHEMES_DIR, safe);
  await assertSchemeFileAvailable(full, safe, overwrite);
  return writeScheme(safe, scheme);
}

export function schemeToYaml(scheme) {
  return yaml.dump(scheme, { lineWidth: 120, noRefs: true });
}

export function yamlToScheme(text) {
  const parsed = yaml.load(text);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid scheme YAML');
  }
  validateSchemeExpressions(parsed);
  return parsed;
}

const NON_SCHEME_CONFIG_NAMES = new Set(['config.yaml', 'config.yml']);

export async function listSchemeFiles() {
  const files = await fs.readdir(SCHEMES_DIR);
  return files
    .filter((f) => (f.endsWith('.yaml') || f.endsWith('.yml')) && !NON_SCHEME_CONFIG_NAMES.has(f))
    .sort((a, b) => a.localeCompare(b));
}

export async function readScheme(filename = DEFAULT_SCHEME_FILE) {
  const safe = path.basename(filename);
  const full = path.join(SCHEMES_DIR, safe);
  const text = await fs.readFile(full, 'utf8');
  const scheme = yamlToScheme(text);
  return { filename: safe, text, scheme };
}

export async function writeScheme(filename, schemeOrText, asRawYaml = false) {
  const safe = path.basename(filename);
  if (!safe.endsWith('.yaml') && !safe.endsWith('.yml')) {
    throw new Error('Scheme file must be .yaml or .yml');
  }
  const full = path.join(SCHEMES_DIR, safe);
  const text = asRawYaml ? schemeOrText : schemeToYaml(schemeOrText);
  yamlToScheme(text); // validate
  await fs.writeFile(full, text, 'utf8');
  return { filename: safe, text, scheme: yamlToScheme(text) };
}

export { EVENT_TYPES, DEFAULT_SCHEME_FILE };
