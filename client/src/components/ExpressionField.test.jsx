/** @vitest-environment happy-dom */
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ExpressionField from './ExpressionField';

vi.mock('../api', () => ({
  api: { expandExpr: vi.fn().mockResolvedValue({ unchanged: true }) },
}));

describe('ExpressionField', () => {
  it('inserts function chip into expression', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <ExpressionField value="" onChange={onChange} context="rate" rateIds={[]} />,
    );
    await user.click(screen.getByRole('button', { name: 'exp()' }));
    expect(onChange).toHaveBeenCalled();
  });

  it('updates textarea and uses operator chips', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <ExpressionField value="T" onChange={onChange} context="rate" rateIds={['r1']} />,
    );
    const area = screen.getByRole('textbox');
    await user.type(area, '+1');
    await user.click(screen.getByRole('button', { name: '×' }));
    expect(onChange).toHaveBeenCalled();
  });
});