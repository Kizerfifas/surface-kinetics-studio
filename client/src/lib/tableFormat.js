import { formatNumberForDisplay } from './scientificNumber';

/** Human-readable table cell (UI and CSV text export). */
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

/** Coerce spreadsheet cell to number for export, or null. */
export function coerceNumericCell(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const n = Number(value);
  if (Number.isFinite(n)) return n;
  return null;
}