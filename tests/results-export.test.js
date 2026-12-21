import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { formatTableCellValue } from '../server/tableFormat.js';
import { xlsxDataToCsv } from '../server/results.js';
import { buildTableXlsxBuffer } from '../server/xlsxExport.js';

describe('table cell formatting', () => {
  it('uses scientific notation for tiny simulation times', () => {
    const s = formatTableCellValue(1.2e-12);
    assert.match(s, /e/i);
    assert.notEqual(s, '0');
  });

  it('xlsxDataToCsv preserves small times in text', () => {
    const csv = xlsxDataToCsv({
      headers: ['Simulation time', 'Density F'],
      data: [{ 'Simulation time': 5e-8, 'Density F': 1.23e-4 }],
    });
    assert.match(csv, /e/i);
    assert.ok(csv.includes('Simulation time'));
  });
});

describe('xlsx table export', () => {
  it('buildTableXlsxBuffer writes numeric cells', async () => {
    const buf = await buildTableXlsxBuffer([
      {
        sheetName: 'Data',
        headers: ['Simulation time', 'Qty'],
        data: [{ 'Simulation time': 1.5e-11, Qty: 42 }],
      },
    ]);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf);
    const ws = wb.getWorksheet('Data');
    const timeCell = ws.getRow(2).getCell(1);
    assert.equal(typeof timeCell.value, 'number');
    assert.ok(Math.abs(timeCell.value - 1.5e-11) < 1e-18);
    assert.equal(ws.getRow(1).getCell(1).font?.bold, true);
  });
});