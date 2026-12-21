/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Results from './Results';
import { api } from '../api';
import { renderWithRouter } from '../test/renderWithRouter';
import { sampleResultDetail } from '../test/fixtures';
import { formatTableCellValue } from '../lib/tableFormat';

vi.mock('echarts-for-react', () => ({
  default: () => null,
}));

vi.mock('../api', () => ({
  api: {
    listResults: vi.fn(),
    getResult: vi.fn(),
    combineResults: vi.fn(),
    resultHtmlUrl: vi.fn((id) => `/api/results/${id}/html`),
    resultDownloadUrl: vi.fn((id, file) => `/api/results/${id}/download/${file}`),
    resultTableCsvUrl: vi.fn((id, sheet) =>
      `/api/results/${id}/table.csv${sheet ? `?sheet=${encodeURIComponent(sheet)}` : ''}`,
    ),
    resultTableXlsxUrl: vi.fn((id, sheet) =>
      `/api/results/${id}/table.xlsx${sheet ? `?sheet=${encodeURIComponent(sheet)}` : ''}`,
    ),
  },
}));

describe('Results', () => {
  beforeEach(() => {
    vi.mocked(api.listResults).mockResolvedValue([
      { id: sampleResultDetail.id, name: sampleResultDetail.name, temperature: 300 },
    ]);
    vi.mocked(api.getResult).mockResolvedValue(sampleResultDetail);
  });

  it('renders scientific table cells and export links', async () => {
    expect(formatTableCellValue(1e-12)).toMatch(/e/i);
    expect(formatTableCellValue(1e15)).toMatch(/e/i);

    renderWithRouter(<Results />, {
      route: `/results/${encodeURIComponent(sampleResultDetail.id)}`,
      path: '/results/:runId',
    });

    await waitFor(() => {
      expect(screen.getAllByText(sampleResultDetail.name).length).toBeGreaterThan(0);
    });

    const table = screen.getByRole('table');
    const bodyText = within(table).getByText(/1\.2e-12/i);
    expect(bodyText).toBeTruthy();
    expect(within(table).getByText(/1\.5e\+?15/i)).toBeTruthy();

    const csvLink = screen.getByRole('link', { name: /экспорт таблицы \(csv\)/i });
    expect(csvLink.getAttribute('href')).toContain('table.csv');
    expect(csvLink.getAttribute('href')).toContain('Sheet1');

    const xlsxLink = screen.getByRole('link', { name: /^скачать excel$/i });
    expect(xlsxLink.getAttribute('href')).toContain('table.xlsx');
  });

  it('renders chart blocks when charts are present', async () => {
    const withCharts = {
      ...sampleResultDetail,
      charts: [{ title: 'Density', x: [0, 1e-7], y: [1, 2] }],
    };
    vi.mocked(api.getResult).mockResolvedValue(withCharts);
    renderWithRouter(<Results />, {
      route: `/results/${encodeURIComponent(sampleResultDetail.id)}`,
      path: '/results/:runId',
    });
    await waitFor(() => expect(screen.getByText('Графики (из Excel)')).toBeTruthy());
  });

  it('runs combine-results action', async () => {
    vi.mocked(api.combineResults).mockResolvedValue({
      success: true,
      stdout: 'combined',
      stderr: '',
    });
    renderWithRouter(<Results />, { route: '/results', path: '/results' });
    await waitFor(() => expect(screen.getByRole('button', { name: /объединить html/i })).toBeTruthy());
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /объединить html/i }));
    await waitFor(() => expect(api.combineResults).toHaveBeenCalled());
    expect(screen.getByText(/combined/)).toBeTruthy();
  });

  it('shows sheet selector when multiple sheets exist', async () => {
    const user = userEvent.setup();
    renderWithRouter(<Results />, {
      route: `/results/${encodeURIComponent(sampleResultDetail.id)}`,
      path: '/results/:runId',
    });
    await waitFor(() => expect(screen.getByText(/^Лист$/)).toBeTruthy());
    const select = screen.getByDisplayValue('Sheet1');
    expect(select).toBeTruthy();
    await user.selectOptions(select, 'Sheet2');
    expect(screen.getByText('other sheet')).toBeTruthy();
  });
});