/** @vitest-environment happy-dom */
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ThemeToggle from './ThemeToggle';
import { applyTheme, getInitialTheme } from '../hooks/useTheme';

describe('ThemeToggle', () => {
  beforeEach(() => {
    localStorage.clear();
    applyTheme('dark');
  });

  it('toggles theme label and persists preference', async () => {
    const user = userEvent.setup();
    render(<ThemeToggle />);
    expect(screen.getByText('Светлая')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /переключить тему/i }));
    expect(screen.getByText('Тёмная')).toBeTruthy();
    expect(localStorage.getItem('studio-theme')).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('reads stored theme on init', () => {
    localStorage.setItem('studio-theme', 'light');
    expect(getInitialTheme()).toBe('light');
  });
});