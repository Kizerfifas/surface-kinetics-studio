/**
 * Table display / CSV formatting (mirrors client/src/lib/tableFormat.js).
 */

function shouldUseScientificNotation(num) {
  if (!Number.isFinite(num)) return false;
  const abs = Math.abs(num);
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

export function formatTableCellValue(value) {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'number' && Number.isFinite(value)) return formatNumberForDisplay(value);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  const num = Number(value);
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(num)) {
    return formatNumberForDisplay(num);
  }
  return String(value);
}

export function coerceNumericCell(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const n = Number(value);
  if (Number.isFinite(n)) return n;
  return null;
}