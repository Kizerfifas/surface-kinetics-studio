import { describe, it, expect, vi } from 'vitest';
import {
  clearAllDirty,
  getDirtyState,
  setConfigDirty,
  setSchemeDirty,
  subscribeDirty,
} from './studioDirty';

describe('studioDirty', () => {
  it('tracks config and scheme dirty flags', () => {
    clearAllDirty();
    setConfigDirty(true);
    setSchemeDirty(true);
    expect(getDirtyState()).toEqual({ configDirty: true, schemeDirty: true });
    setConfigDirty(false);
    clearAllDirty();
    expect(getDirtyState()).toEqual({ configDirty: false, schemeDirty: false });
  });

  it('notifies subscribers on change', () => {
    clearAllDirty();
    const spy = vi.fn();
    const unsub = subscribeDirty(spy);
    expect(spy).toHaveBeenCalledWith({ configDirty: false, schemeDirty: false });
    setSchemeDirty(true);
    expect(spy).toHaveBeenLastCalledWith({ configDirty: false, schemeDirty: true });
    unsub();
    setConfigDirty(true);
    expect(spy).toHaveBeenCalledTimes(2);
  });
});