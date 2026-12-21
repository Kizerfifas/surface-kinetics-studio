/** @vitest-environment happy-dom */
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import HelpPopover from './HelpPopover';

describe('HelpPopover', () => {
  it('shows tooltip on hover and hides on mouse leave', async () => {
    const user = userEvent.setup();
    render(<HelpPopover tip="Hover help text" />);
    const btn = screen.getByRole('button', { name: /подсказка/i });
    expect(screen.queryByRole('tooltip')).toBeNull();
    await user.hover(btn);
    expect(screen.getByRole('tooltip').textContent).toContain('Hover help text');
    await user.unhover(btn);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('click pins tooltip until Escape', async () => {
    const user = userEvent.setup();
    render(<HelpPopover tip="Pinned tip" />);
    const btn = screen.getByRole('button', { name: /подсказка/i });
    await user.click(btn);
    expect(screen.getByRole('tooltip').textContent).toContain('Pinned tip');
    fireEvent.mouseLeave(btn);
    fireEvent.blur(btn);
    expect(screen.getByRole('tooltip')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('outside mousedown dismisses pinned popover', async () => {
    const user = userEvent.setup();
    render(
      <div>
        <HelpPopover tip="Outside test" />
        <button type="button">Outside</button>
      </div>,
    );
    const helpBtn = screen.getByRole('button', { name: /подсказка/i });
    await user.click(helpBtn);
    fireEvent.mouseLeave(helpBtn);
    fireEvent.blur(helpBtn);
    expect(screen.getByRole('tooltip')).toBeTruthy();
    fireEvent.mouseDown(screen.getByRole('button', { name: 'Outside' }));
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('returns null when tip is empty', () => {
    const { container } = render(<HelpPopover tip="" />);
    expect(container.firstChild).toBeNull();
  });
});