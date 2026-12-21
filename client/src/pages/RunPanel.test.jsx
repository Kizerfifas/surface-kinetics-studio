/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import RunPanel from './RunPanel';
import { api } from '../api';
import { renderWithRouter } from '../test/renderWithRouter';
import { sampleRunReadiness } from '../test/fixtures';

vi.mock('../api', () => ({
  api: {
    health: vi.fn(),
    runReadiness: vi.fn(),
    getExperimentSettings: vi.fn(),
    saveExperimentSettings: vi.fn(),
    goBuild: vi.fn(),
    goTest: vi.fn(),
    goRunAsync: vi.fn(),
    runJobEventsUrl: vi.fn(),
    listResults: vi.fn(),
    goSweep: vi.fn(),
    listSweeps: vi.fn(),
    atomFlux: vi.fn(),
  },
}));

describe('RunPanel', () => {
  let eventSourceInstance;

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    vi.mocked(api.health).mockResolvedValue({
      status: 'ok',
      surfaceAtomsPath: '/app/surface-atoms',
    });
    vi.mocked(api.runReadiness).mockResolvedValue(sampleRunReadiness);
    vi.mocked(api.getExperimentSettings).mockResolvedValue({
      experimentsRoot: '',
      experimentName: '',
    });
    vi.mocked(api.goBuild).mockResolvedValue({
      success: true,
      code: 0,
      stdout: 'build ok',
      stderr: '',
    });
    vi.mocked(api.listSweeps).mockResolvedValue({ sweeps: [] });
    vi.mocked(api.atomFlux).mockResolvedValue({ flux: 1e14 });
    vi.stubGlobal(
      'EventSource',
      vi.fn(function MockEventSource() {
        eventSourceInstance = this;
        this.close = vi.fn();
      }),
    );
    vi.mocked(api.goRunAsync).mockResolvedValue({ jobId: 'job-42' });
    vi.mocked(api.listResults).mockResolvedValue([
      { id: 'run-1', name: 'run 1', temperature: 300 },
    ]);
  });

  it('shows health/config summary and go build invokes api.goBuild', async () => {
    renderWithRouter(<RunPanel />, { route: '/run', path: '/run' });
    await waitFor(() => {
      expect(screen.getByText(/surface-atoms:/i)).toBeTruthy();
      expect(screen.getByText(/\/app\/surface-atoms/)).toBeTruthy();
    });
    expect(screen.getByText(/текущая конфигурация на диске/i)).toBeTruthy();
    expect(screen.getByText(/N \+ O/)).toBeTruthy();
    expect(screen.getByText(/scheme_marinov/i)).toBeTruthy();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'go build' }));
    await waitFor(() => expect(api.goBuild).toHaveBeenCalled());
    expect(screen.getByText(/build ok/)).toBeTruthy();
  });

  it('runs go test and refreshes config summary', async () => {
    vi.mocked(api.goTest).mockResolvedValue({
      success: true,
      code: 0,
      stdout: 'ok',
      stderr: '',
    });
    renderWithRouter(<RunPanel />, { route: '/run', path: '/run' });
    await waitFor(() => expect(screen.getByRole('button', { name: 'go test' })).toBeTruthy());
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'go test' }));
    await waitFor(() => expect(api.goTest).toHaveBeenCalled());
    await user.click(screen.getByRole('button', { name: /обновить с диска/i }));
    expect(api.runReadiness.mock.calls.length).toBeGreaterThan(1);
  });

  it('streams run job events until finished', async () => {
    renderWithRouter(<RunPanel />, { route: '/run', path: '/run' });
    await waitFor(() => expect(screen.getByRole('button', { name: /запустить симуляцию/i })).toBeTruthy());
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /запустить симуляцию/i }));
    await waitFor(() => expect(api.goRunAsync).toHaveBeenCalled());
    eventSourceInstance.onmessage({
      data: JSON.stringify({
        event: 'finished',
        success: true,
        runId: 'run-1',
        stdout: 'done',
        stderr: '',
        wallElapsedSec: 1.2,
      }),
    });
    await waitFor(() => expect(screen.getByText(/симуляция завершена/i)).toBeTruthy());
  });

  it('clears log output', async () => {
    renderWithRouter(<RunPanel />, { route: '/run', path: '/run' });
    await waitFor(() => expect(screen.getByRole('button', { name: /очистить/i })).toBeTruthy());
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'go build' }));
    await waitFor(() => expect(screen.getByText(/build ok/)).toBeTruthy());
    await user.click(screen.getByRole('button', { name: /очистить/i }));
    expect(screen.getByText(/вывод команд появится здесь/i)).toBeTruthy();
  });
});