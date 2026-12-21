/** @vitest-environment happy-dom */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DatabasePanel from './DatabasePanel';
import { api } from '../api';

vi.mock('../api', () => ({
  api: {
    listDatabases: vi.fn(),
    getDatabase: vi.fn(),
    applyDatabase: vi.fn(),
  },
}));

describe('DatabasePanel', () => {
  beforeEach(() => {
    vi.mocked(api.listDatabases).mockResolvedValue({
      entries: [{ id: 'marinov', kind: 'element', label: 'Marinov' }],
    });
    vi.mocked(api.getDatabase).mockResolvedValue({ data: { mass: 14 } });
    vi.mocked(api.applyDatabase).mockResolvedValue({ changedPaths: ['elements.N.mass'] });
  });

  it('loads databases and applies selection', async () => {
    const onApplied = vi.fn();
    const user = userEvent.setup();
    render(<DatabasePanel elements={[{ name: 'N' }]} onApplied={onApplied} />);
    await waitFor(() => expect(screen.getByText(/база параметров/i)).toBeTruthy());
    await user.click(screen.getByRole('button', { name: /применить к config\.yaml/i }));
    await waitFor(() => expect(api.applyDatabase).toHaveBeenCalledWith('marinov', { elementName: 'N' }));
    expect(onApplied).toHaveBeenCalled();
  });
});