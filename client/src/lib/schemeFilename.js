const SCHEME_NAME_RE = /^[a-zA-Z0-9_.-]+$/;

/** @returns {string|null} normalized `name.yaml` or null if invalid */
export function normalizeSchemeFilename(name) {
  const trimmed = String(name || '').trim();
  if (!trimmed) return null;
  const baseOnly = trimmed.split(/[/\\]/).pop().replace(/\.(ya?ml)$/i, '');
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