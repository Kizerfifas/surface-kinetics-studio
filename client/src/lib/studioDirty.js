const listeners = new Set();

const state = {
  configDirty: false,
  schemeDirty: false,
};

function notify() {
  for (const fn of listeners) fn({ ...state });
}

export function getDirtyState() {
  return { ...state };
}

export function setConfigDirty(value) {
  state.configDirty = !!value;
  notify();
}

export function setSchemeDirty(value) {
  state.schemeDirty = !!value;
  notify();
}

export function clearAllDirty() {
  state.configDirty = false;
  state.schemeDirty = false;
  notify();
}

export function subscribeDirty(listener) {
  listeners.add(listener);
  listener({ ...state });
  return () => listeners.delete(listener);
}