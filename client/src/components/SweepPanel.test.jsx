/** @vitest-environment happy-dom */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SweepPanel from './SweepPanel';
import { api } from '../api';
import { sampleConfig } from '../test/fixtures';

vi.mock('../api', () => ({
  api: {
    atomFlux: vi.fn(),
    goSweep: vi.fn(),
  },
}));

describe('SweepPanel', () => {
  beforeEach(() => {
    vi.mocked(api.atomFlux).mockResolvedValue({ atomFlux: 1e14 });
    vi.mocked(api.goSweep).mockResolvedValue({
      successCount: 2,
      total: 2,
      manifestPath: '/tmp/manifest.json',
    });
  });

  it('enables sweep grid and submits goSweep', async () => {
    const onLog = vi.fn();
    const user = userEvent.setup();
    render(
      <SweepPanel
        elements={sampleConfig.elements}
        simulationTime="1e-6"
        onLog={onLog}
        onDone={vi.fn()}
      />,
    );
    await user.click(screen.getByRole('checkbox'));
    await waitFor(() => expect(api.atomFlux).toHaveBeenCalled());
    await user.click(screen.getByRole('button', { name: /запустить sweep/i }));
    await waitFor(() => expect(api.goSweep).toHaveBeenCalled());
    expect(onLog).toHaveBeenCalled();
  });
});