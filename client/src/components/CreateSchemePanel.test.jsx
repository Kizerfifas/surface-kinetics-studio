/** @vitest-environment happy-dom */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CreateSchemePanel from './CreateSchemePanel';
import { api } from '../api';

vi.mock('../api', () => ({
  api: { createScheme: vi.fn() },
}));

describe('CreateSchemePanel', () => {
  it('creates scheme file via api', async () => {
    const onCreated = vi.fn();
    vi.mocked(api.createScheme).mockResolvedValue({});
    const user = userEvent.setup();
    render(<CreateSchemePanel sourceBasename={null} onCreated={onCreated} onCancel={vi.fn()} />);
    await user.type(screen.getByPlaceholderText('scheme_custom.yaml'), 'my_scheme.yaml');
    await user.click(screen.getByRole('button', { name: 'Создать' }));
    await waitFor(() => expect(api.createScheme).toHaveBeenCalled());
    expect(onCreated).toHaveBeenCalledWith('my_scheme.yaml');
  });
});