import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import RunPanel from './RunPanel';

vi.mock('../api', () => ({
  api: {
    health: vi.fn(),
    getConfig: vi.fn(),
    goBuild: vi.fn(),
    goTest: vi.fn(),
    goRun: vi.fn(),
    listResults: vi.fn(),
    listSweeps: vi.fn(),
    goSweep: vi.fn(),
    atomFlux: vi.fn(),
  },
}));

import { api } from '../api';

function renderRun() {
  return render(
    <MemoryRouter>
      <RunPanel />
    </MemoryRouter>,
  );
}

describe('RunPanel', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.mocked(api.health).mockResolvedValue({ ok: true, surfaceAtomsPath: '/fake/atoms' });
    vi.mocked(api.getConfig).mockResolvedValue({
      config: {
        elements: [{ name: 'N', mass: 14 }],
        schemePath: 'configs/scheme.yaml',
        simulating: { stopOnQuasiSteady: false },
      },
    });
    vi.mocked(api.listSweeps).mockResolvedValue({ files: [] });
    vi.mocked(api.atomFlux).mockResolvedValue({ atomFlux: 1e15 });
    vi.mocked(api.goSweep).mockResolvedValue({ success: true, runs: [] });
  });

  it('renders health path and run controls', async () => {
    renderRun();
    expect(await screen.findByText(/Запуск симуляции/)).toBeInTheDocument();
    expect(screen.getByText('/fake/atoms')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Запустить симуляцию/ })).toBeInTheDocument();
  });

  it('shows error for invalid simulation time without calling API', async () => {
    const user = userEvent.setup();
    renderRun();
    await screen.findByRole('heading', { name: /Запуск симуляции/ });
    const timeInput = screen.getByDisplayValue('1e-6');
    await user.clear(timeInput);
    await user.type(timeInput, 'not-a-number');
    await user.click(screen.getByRole('button', { name: /Запустить симуляцию/ }));
    expect(await screen.findByText(/Некорректное время симуляции/)).toBeInTheDocument();
    expect(api.goRun).not.toHaveBeenCalled();
  });

  it('calls goRun with parsed time on success path', async () => {
    const user = userEvent.setup();
    vi.mocked(api.goRun).mockResolvedValue({
      success: true,
      code: 0,
      stdout: '',
      stderr: '',
      latestRun: { id: 'result 1', name: 'result 1' },
    });
    renderRun();
    await screen.findByRole('heading', { name: /Запуск симуляции/ });
    await user.click(screen.getByRole('button', { name: /Запустить симуляцию/ }));
    await waitFor(() => expect(api.goRun).toHaveBeenCalledWith(300, 1e-6));
    expect(await screen.findByText(/Последний прогон/)).toBeInTheDocument();
  });
});