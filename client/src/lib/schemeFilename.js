const SCHEME_NAME_RE = /^[a-zA-Z0-9_.-]+$/;

/** @returns {string|null} normalized `name.yaml` or null if invalid */
export function normalizeSchemeFilename(name) {
  const trimmed = String(name || '').trim();
  if (!trimmed) return null;
  if (trimmed.includes('..') || /[/\\]/.test(trimmed)) return null;
  const baseOnly = trimmed.replace(/\.(ya?ml)$/i, '').split(/[/\\]/).pop();
  if (!SCHEME_NAME_RE.test(baseOnly)) return null;
  return `${baseOnly}.yaml`;
}

export function schemeFilenameError(name) {
  if (!String(name || '').trim()) return 'Укажите имя файла';
  if (normalizeSchemeFilename(name) == null) {
    return 'Имя: только латиница, цифры, _, ., -';
  }
  return null;
}