/** Display large/small numbers in scientific notation; parse both plain and e-notation. */

export function shouldUseScientificNotation(num) {
  if (num === '' || num == null || Number.isNaN(Number(num))) return false;
  const abs = Math.abs(Number(num));
  if (abs === 0) return false;
  return abs >= 1e6 || abs < 1e-3;
}

export function formatNumberForDisplay(value) {
  if (value === '' || value == null) return '';
  const num = Number(value);
  if (Number.isNaN(num)) return String(value);
  if (!shouldUseScientificNotation(num)) return String(num);
  const exp = num.toExponential();
  const [mantissa, exponent] = exp.split('e');
  const expClean = exponent.replace('+', '');
  return `${mantissa}e${expClean}`;
}

/** @returns {number|null|''} — null if invalid */
export function parseNumberInput(raw) {
  if (raw === '' || raw == null) return '';
  const trimmed = String(raw).trim().replace(/\s/g, '').replace(',', '.');
  if (!trimmed) return '';
  const num = Number(trimmed);
  if (Number.isNaN(num)) return null;
  return num;
}