import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Results from './Results';

vi.mock('../api', () => ({
  api: {
    listResults: vi.fn(),
    getResult: vi.fn(),
    combineResults: vi.fn(),
    resultHtmlUrl: (id) => `/api/results/${encodeURIComponent(id)}/html`,
  },
}));

import { api } from '../api';

const sampleRun = {
  id: 'result 2020-01-01 12_00_00 T300K',
  name: 'result 2020-01-01 12_00_00 T300K',
  temperature: 300,
  htmlFile: 'report.html',
  charts: [
    { title: 'Surface coverage', x: [0, 1e-6], y: [0.1, 0.5] },
  ],
  xlsx: {
    headers: ['Simulation time', 'Surface coverage'],
    data: [{ 'Simulation time': 0, 'Surface coverage': 0.1 }],
  },
};

function renderResults(initialPath = '/results') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/results" element={<Results />} />
        <Route path="/results/:runId" element={<Results />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Results', () => {
  beforeEach(() => {
    vi.mocked(api.listResults).mockResolvedValue([sampleRun]);
    vi.mocked(api.getResult).mockResolvedValue(sampleRun);
  });

  it('lists runs from API', async () => {
    renderResults();
    expect(await screen.findByText(/Результаты/)).toBeInTheDocument();
    expect(await screen.findByText(sampleRun.name)).toBeInTheDocument();
  });

  it('shows charts when run detail is loaded', async () => {
    renderResults(`/results/${encodeURIComponent(sampleRun.id)}`);
    expect(await screen.findByText(/Графики \(из Excel\)/)).toBeInTheDocument();
    expect(screen.getByTestId('echarts-mock')).toHaveAttribute(
      'data-title',
      'Surface coverage',
    );
  });
});