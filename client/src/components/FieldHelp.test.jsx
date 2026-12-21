/** @vitest-environment happy-dom */
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import FieldHelp from './FieldHelp';

describe('FieldHelp', () => {
  it('shows tooltip popover on icon click', () => {
    render(
      <FieldHelp
        label="fDensity"
        unit="см⁻²"
        tip="Подсказка по плотности F-центров"
        htmlFor="test-field"
      />,
    );
    const btn = screen.getByRole('button', { name: /подсказка/i });
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.click(btn);
    expect(screen.getByRole('tooltip').textContent).toContain('F-центров');
  });
});