/** @vitest-environment happy-dom */
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ScientificNumberInput from './ScientificNumberInput';

describe('ScientificNumberInput', () => {
  it('parses scientific notation on blur', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <ScientificNumberInput label="Flux" value={1e14} onChange={onChange} />,
    );
    const input = screen.getByRole('textbox');
    await user.clear(input);
    await user.type(input, '2.5e13');
    await user.tab();
    expect(onChange).toHaveBeenCalledWith(2.5e13);
  });
});