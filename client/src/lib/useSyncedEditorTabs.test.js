/** @vitest-environment happy-dom */
import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useSyncedEditorTabs } from './useSyncedEditorTabs';

describe('useSyncedEditorTabs', () => {
  it('syncs form to yaml when leaving form tab', async () => {
    const setTab = vi.fn();
    const setError = vi.fn();
    const syncFormToYaml = vi.fn().mockResolvedValue(undefined);
    const syncYamlToForm = vi.fn();
    const { result, rerender } = renderHook(
      ({ tab }) =>
        useSyncedEditorTabs({ tab, setTab, setError, syncFormToYaml, syncYamlToForm }),
      { initialProps: { tab: 'form' } },
    );
    await act(async () => {
      await result.current('yaml');
    });
    expect(syncFormToYaml).toHaveBeenCalled();
    expect(setTab).toHaveBeenCalledWith('yaml');
    rerender({ tab: 'yaml' });
    await act(async () => {
      await result.current('form');
    });
    expect(syncYamlToForm).toHaveBeenCalled();
  });

  it('sets error when sync fails', async () => {
    const setTab = vi.fn();
    const setError = vi.fn();
    const syncFormToYaml = vi.fn().mockRejectedValue(new Error('bad yaml'));
    const { result } = renderHook(() =>
      useSyncedEditorTabs({
        tab: 'form',
        setTab,
        setError,
        syncFormToYaml,
        syncYamlToForm: vi.fn(),
      }),
    );
    await act(async () => {
      await result.current('yaml');
    });
    expect(setError).toHaveBeenCalledWith(expect.stringContaining('Не удалось обновить YAML'));
    expect(setTab).not.toHaveBeenCalled();
  });
});