/** @vitest-environment happy-dom */
import { describe, it, expect, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { applyTheme, getInitialTheme, useTheme } from './useTheme';

describe('useTheme', () => {
  beforeEach(() => {
    localStorage.clear();
    applyTheme('dark');
  });

  it('toggles and setTheme updates document dataset', () => {
    const { result } = renderHook(() => useTheme());
    expect(result.current.theme).toBe('dark');
    act(() => result.current.toggleTheme());
    expect(result.current.theme).toBe('light');
    act(() => result.current.setTheme('dark'));
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('uses prefers-color-scheme when storage empty', () => {
    localStorage.clear();
    window.matchMedia = (query) => ({
      matches: query.includes('light'),
      media: query,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    });
    expect(getInitialTheme()).toBe('light');
  });
});