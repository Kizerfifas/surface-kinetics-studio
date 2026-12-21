import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import SelectWrap from './SelectWrap';

export default function DatabasePanel({ elements, onApplied }) {
  const [entries, setEntries] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [elementName, setElementName] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);
  const [preview, setPreview] = useState(null);
  const [lastChanged, setLastChanged] = useState([]);

  const load = useCallback(async () => {
    const { entries: list } = await api.listDatabases();
    setEntries(list);
    setSelectedId((prev) => prev || list[0]?.id || '');
  }, []);

  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, [load]);

  useEffect(() => {
    if (!selectedId) return;
    api
      .getDatabase(selectedId)
      .then((r) => setPreview(r.data))
      .catch(() => setPreview(null));
  }, [selectedId]);

  useEffect(() => {
    if (elements?.length && !elementName) {
      setElementName(elements[0].name);
    }
  }, [elements, elementName]);

  const selected = entries.find((e) => e.id === selectedId);

  const handleApply = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const body =
        selected?.kind === 'element' && elementName ? { elementName } : {};
      const out = await api.applyDatabase(selectedId, body);
      setLastChanged(out.changedPaths || []);
      setMessage(
        out.changedPaths?.length
          ? `Применено к config.yaml (${out.kind}): обновлены ${out.changedPaths.join(', ')}`
          : `Применено: ${out.applied} (${out.kind})`,
      );
      onApplied?.(out);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card">
      <h3>База параметров</h3>
      <p className="hint">
        Записи ниже — это <strong>справочные YAML</strong> в{' '}
        <code className="mono">surface-kinetics-studio/databases/</code>, а не отдельная база данных
        симулятора. Кнопка «Применить» <strong>сливает</strong> выбранный файл в текущий{' '}
        <code>config.yaml</code> на диске и обновляет форму на этой странице: подсвечиваются изменённые
        поля (consts, элементы, schemePath). Редактирование формы после применения работает как обычно;
        пока не нажали «Сохранить» повторно, на диске уже лежит результат применения базы.
      </p>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      <div className="grid-2">
        <div className="field">
          <label>Запись</label>
          <SelectWrap>
            <select
              className="ui-select"
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
            >
              {entries.map((e) => (
                <option key={e.id} value={e.id}>
                  [{e.kind}] {e.label}
                </option>
              ))}
            </select>
          </SelectWrap>
          {selected?.description && <p className="hint">{selected.description}</p>}
        </div>

        {selected?.kind === 'element' && (
          <div className="field">
            <label>Подставить в элемент</label>
            <SelectWrap>
              <select
                className="ui-select"
                value={elementName}
                onChange={(e) => setElementName(e.target.value)}
              >
                {(elements || []).map((el) => (
                  <option key={el.name} value={el.name}>
                    {el.name}
                  </option>
                ))}
              </select>
            </SelectWrap>
          </div>
        )}
      </div>

      {preview && (
        <pre className="db-preview mono">{JSON.stringify(preview, null, 2)}</pre>
      )}

      {lastChanged.length > 0 && (
        <p className="hint db-changed-list">
          Последнее применение изменило: <code>{lastChanged.join(', ')}</code>
        </p>
      )}

      <button type="button" className="btn btn-primary" onClick={handleApply} disabled={busy || !selectedId}>
        {busy ? 'Применение…' : 'Применить к config.yaml'}
      </button>
    </section>
  );
}