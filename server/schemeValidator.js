import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  BUILTIN_FORMULA_PRESETS,
  RESERVED_MATH_NAMES,
  mergeRegistries,
  expandFormula,
} from './formulaPresets.js';
import { EVENT_TYPES } from './schemes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CATALOG_PATH = path.join(__dirname, '../docs/reaction-catalog.json');

let catalogCache;

export async function loadReactionCatalog() {
  if (catalogCache) return catalogCache;
  const raw = await fs.readFile(CATALOG_PATH, 'utf8');
  catalogCache = JSON.parse(raw);
  return catalogCache;
}

const RATE_VARS = new Set([
  'F_density',
  'S_density',
  'T',
  'atomFlux',
  'Edes',
  'Edif',
  'Vdes',
  'Vdif',
  'Er',
  'Erlh',
  'R',
]);

const LAMBDA_VARS = new Set([
  ...RATE_VARS,
  'free_F_sites',
  'free_S_sites',
  'atoms_on_F',
  'atoms_on_S',
]);

function collectIdents(expr) {
  const ids = new Set();
  if (!expr?.trim()) return ids;
  const re = /[a-zA-Z_][a-zA-Z0-9_]*/g;
  let m;
  while ((m = re.exec(expr))) ids.add(m[0]);
  return ids;
}

function validateExprIds(expr, allowedNames, registry, warnings, where) {
  const ids = collectIdents(expr);
  for (const id of ids) {
    if (RESERVED_MATH_NAMES.has(id)) continue;
    if (allowedNames.has(id)) continue;
    if (registry[id]) continue;
    if (/^r\d+$/.test(id) && allowedNames.has(id)) continue;
    warnings.push(`Неизвестный идентификатор «${id}» в ${where}`);
  }
}

/**
 * @returns {{ warnings: string[], errors: string[] }}
 */
export async function collectSchemeWarnings(scheme) {
  const warnings = [];
  const errors = [];
  const catalog = await loadReactionCatalog();
  const catalogRateIds = (catalog.rates || []).map((r) => r.id);
  const reg = mergeRegistries(scheme.functions || {});

  const rates = scheme.rates || [];
  const events = scheme.events || [];
  const rateIds = rates.map((r) => r.id).filter(Boolean);

  if (catalogRateIds.length && rates.length !== catalogRateIds.length) {
    warnings.push(
      `Число rates (${rates.length}) не совпадает с каталогом Marinov (${catalogRateIds.length}: ${catalogRateIds.join(', ')}).`,
    );
  }

  for (const expected of catalogRateIds) {
    if (rates.length && !rateIds.includes(expected)) {
      warnings.push(`В каталоге ожидается скорость ${expected}, но её нет в схеме.`);
    }
  }

  for (const ev of events) {
    if (ev.event_type && !EVENT_TYPES.includes(ev.event_type)) {
      warnings.push(`Неизвестный event_type: ${ev.event_type}`);
    }
    if (ev.rate_id && !rateIds.includes(ev.rate_id)) {
      warnings.push(`Событие ссылается на rate_id «${ev.rate_id}», которого нет в rates.`);
    }
  }

  const eventTypesPresent = new Set(events.map((e) => e.event_type));
  for (const row of catalog.rates || []) {
    if (row.event_type && !eventTypesPresent.has(row.event_type)) {
      warnings.push(`Нет события BKL для ${row.id} (${row.event_type}).`);
    }
  }

  for (const r of rates) {
    try {
      if (r.expr) expandFormula(r.expr, reg);
    } catch (e) {
      errors.push(`rates[${r.id || '?'}]: ${e.message}`);
    }
    validateExprIds(r.expr, new Set([...RATE_VARS, ...rateIds]), reg, warnings, `rate ${r.id || '?'}`);
  }

  for (const p of scheme.probabilities || []) {
    try {
      if (p.expr) expandFormula(p.expr, reg);
    } catch (e) {
      errors.push(`probabilities[${p.id}]: ${e.message}`);
    }
    validateExprIds(
      p.expr,
      new Set([...RATE_VARS, ...rateIds]),
      reg,
      warnings,
      `probability ${p.id}`,
    );
  }

  for (const e of events) {
    if (!e.lambda_expr) continue;
    try {
      expandFormula(e.lambda_expr, reg);
    } catch (err) {
      errors.push(`events[${e.event_type}]: ${err.message}`);
    }
    const lambdaAllowed = new Set([...LAMBDA_VARS, ...rateIds]);
    validateExprIds(e.lambda_expr, lambdaAllowed, reg, warnings, `λ ${e.event_type}`);
  }

  return { warnings, errors };
}