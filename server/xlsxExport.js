import ExcelJS from 'exceljs';
import { coerceNumericCell } from './tableFormat.js';

/** @typedef {{ headers: string[], data: Record<string, unknown>[], sheetName?: string }} TableSheet */

/**
 * @param {TableSheet[]} sheets
 * @returns {Promise<Buffer>}
 */
export async function buildTableXlsxBuffer(sheets) {
  const wb = new ExcelJS.Workbook();
  for (const sheet of sheets) {
    const name = (sheet.sheetName || 'Sheet1').slice(0, 31);
    const ws = wb.addWorksheet(name);
    const headers = sheet.headers || [];
    if (!headers.length) continue;

    const headerRow = ws.addRow(headers);
    headerRow.font = { bold: true };
    headerRow.eachCell((cell) => {
      cell.alignment = { vertical: 'middle', wrapText: true };
    });

    for (const row of sheet.data || []) {
      const values = headers.map((h) => {
        const raw = row[h];
        const num = coerceNumericCell(raw);
        return num !== null ? num : raw == null ? '' : String(raw);
      });
      ws.addRow(values);
    }

    headers.forEach((h, i) => {
      const col = ws.getColumn(i + 1);
      const sample = String(h);
      let maxLen = sample.length;
      for (const row of sheet.data || []) {
        const raw = row[h];
        const num = coerceNumericCell(raw);
        const len = num !== null ? formatColWidth(num) : String(raw ?? '').length;
        maxLen = Math.max(maxLen, len);
      }
      col.width = Math.min(48, Math.max(10, maxLen + 2));
    });

    ws.views = [{ state: 'frozen', ySplit: 1, activeCell: 'A2' }];
  }

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

function formatColWidth(num) {
  const s = Math.abs(num) >= 1e4 || (Math.abs(num) > 0 && Math.abs(num) < 1e-3)
    ? num.toExponential(6)
    : String(num);
  return s.length;
}