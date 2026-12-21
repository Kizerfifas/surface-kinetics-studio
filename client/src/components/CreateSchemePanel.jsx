import { useState } from 'react';
import SelectWrap from './SelectWrap';
import { api } from '../api';
import { normalizeSchemeFilename, schemeFilenameError } from '../lib/schemeFilename';

/**
 * Create configs/<name>.yaml (empty or copy). Calls onCreated(filename) on success.
 */
export default function CreateSchemePanel({ sourceBasename, onCreated, onCancel }) {
  const [newName, setNewName] = useState('');
  const [template, setTemplate] = useState(sourceBasename ? 'copy' : 'empty');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const submit = async (overwrite = false) => {
    setError(null);
    const err = schemeFilenameError(newName);
    if (err) {
      setError(err);
      return;
    }
    const filename = normalizeSchemeFilename(newName);
    setBusy(true);
    try {
      const opts =
        template === 'copy' && sourceBasename
          ? { template: 'copy', source: sourceBasename, overwrite }
          : { template: template === 'marinov' ? 'marinov' : 'empty', overwrite };
      await api.createScheme(filename, opts);
      onCreated(filename);
    } catch (e) {
      const msg = e.message || String(e);
      if (!overwrite && msg.includes('уже существует')) {
        const ok = window.confirm(`${msg}\n\nПерезаписать файл?`);
        if (ok) await submit(true);
        else setError(msg);
      } else setError(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="new-scheme-panel" style={{ marginTop: '0.75rem' }}>
      <div className="grid-2">
        <div className="field">
          <label>Имя файла схемы</label>
          <input
            className="ui-input mono"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="scheme_custom.yaml"
            disabled={busy}
          />
          <p className="hint">Файл: surface-atoms/configs/</p>
        </div>
        <div className="field">
          <label>Шаблон</label>
          <SelectWrap>
            <select
              className="ui-select"
              value={template}
              onChange={(e) => setTemplate(e.target.value)}
              disabled={busy}
            >
              <option value="empty">Пустой (r1–r5, пресеты Marinov)</option>
              <option value="marinov">Копия scheme_marinov.yaml</option>
              {sourceBasename ? (
                <option value="copy">Копия текущей ({sourceBasename})</option>
              ) : null}
            </select>
          </SelectWrap>
        </div>
      </div>
      {error && <p className="hint" style={{ color: 'var(--danger, #c44)' }}>{error}</p>}
      <div className="btn-row">
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => submit(false)}>
          {busy ? 'Создание…' : 'Создать'}
        </button>
        {onCancel ? (
          <button type="button" className="btn" disabled={busy} onClick={onCancel}>
            Отмена
          </button>
        ) : null}
      </div>
    </div>
  );
}