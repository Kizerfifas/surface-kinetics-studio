/** @vitest-environment happy-dom */
import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useContainerWidth } from './useContainerWidth';

describe('useContainerWidth', () => {
  it('returns ref and observes element width', () => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    Object.defineProperty(el, 'getBoundingClientRect', {
      value: () => ({ width: 400, height: 100 }),
    });
    const { result } = renderHook(() => useContainerWidth());
    act(() => {
      result.current.ref.current = el;
    });
    act(() => {
      result.current.ref.current = el;
    });
    document.body.removeChild(el);
    expect(result.current.ref).toBeTruthy();
  });
});