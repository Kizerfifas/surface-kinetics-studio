import { useCallback, useEffect, useState } from 'react';
import { useSyncedEditorTabs } from '../lib/useSyncedEditorTabs';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { setSchemeDirty } from '../lib/studioDirty';
import ExpressionField from '../components/ExpressionField';
import SelectWrap from '../components/SelectWrap';
import CreateSchemePanel from '../components/CreateSchemePanel';
import { normalizeSchemeFilename, schemeFilenameError } from '../lib/schemeFilename';

const EVENT_TYPES = [
  'adsorption_F',
  'adsorption_S',
  'desorption_F',
  'recomb_ER',
  'diffusion',
];

function schemeFunctionsToPresets(functions) {
  if (!functions || typeof functions !== 'object') return [];
  return Object.entries(functions).map(([name, def]) => ({
    name,
    insert:
      (def.params?.length ?? 0) > 0 ? `${name}(${def.params.join(', ')})` : `${name}()`,
    desc: def.desc || def.expr || name,
  }));
}

function RateInfoModal({ rate, onClose }) {
  if (!rate) return null;
  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div className="modal-card" role="dialog" onClick={(e) => e.stopPropagation()}>
        <h4>
          {rate.id}: {rate.label || 'Скорость'}
        </h4>
        {rate.reaction && (
          <p>
            <strong>Реакция:</strong> <span className="mono">{rate.reaction}</span>
          </p>
        )}
        {rate.description && <p>{rate.description}</p>}
        <p className="hint">
          Формула в YAML: <code className="mono">{rate.expr || '—'}</code>
        </p>
        <button type="button" className="btn btn-primary" onClick={onClose}>
          Закрыть
        </button>
      </div>
    </div>
  );
}

function SchemeForm({ scheme, onChange, catalog, validationWarnings }) {
  const [rateInfo, setRateInfo] = useState(null);
  const updateRates = (idx, field, value) => {
    const rates = [...(scheme.rates || [])];
    rates[idx] = { ...rates[idx], [field]: value };
    onChange({ ...scheme, rates });
  };
  const addRate = () => {
    const n = (scheme.rates?.length || 0) + 1;
    onChange({
      ...scheme,
      rates: [...(scheme.rates || []), { id: `r${n}`, expr: '' }],
    });
  };
  const removeRate = (idx) => {
    onChange({ ...scheme, rates: scheme.rates.filter((_, i) => i !== idx) });
  };

  const updateProbs = (idx, field, value) => {
    const probabilities = [...(scheme.probabilities || [])];
    probabilities[idx] = { ...probabilities[idx], [field]: value };
    onChange({ ...scheme, probabilities });
  };
  const addProb = () => {
    onChange({
      ...scheme,
      probabilities: [...(scheme.probabilities || []), { id: 'recomb_S', expr: '' }],
    });
  };
  const removeProb = (idx) => {
    onChange({ ...scheme, probabilities: scheme.probabilities.filter((_, i) => i !== idx) });
  };

  const updateEvents = (idx, field, value) => {
    const events = [...(scheme.events || [])];
    events[idx] = { ...events[idx], [field]: value };
    onChange({ ...scheme, events });
  };
  const addEvent = () => {
    onChange({
      ...scheme,
      events: [...(scheme.events || []), { event_type: 'adsorption_F', rate_id: 'r1' }],
    });
  };
  const removeEvent = (idx) => {
    onChange({ ...scheme, events: scheme.events.filter((_, i) => i !== idx) });
  };

  const rateIds = (scheme.rates || []).map((r) => r.id).filter(Boolean);
  const extraPresets = schemeFunctionsToPresets(scheme.functions);
  const presetProps = { extraPresets, schemeFunctions: scheme.functions || null };

  const catalogById = Object.fromEntries((catalog?.rates || []).map((r) => [r.id, r]));

  return (
    <div className="scheme-form">
      {validationWarnings?.length > 0 && (
        <div className="alert alert-warn">
          <strong>Предупреждения валидатора:</strong>
          <ul className="warn-list">
            {validationWarnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <section className="card">
        <h3>Именованные пресеты</h3>
        <p className="hint" style={{ marginTop: 0 }}>
          В полях ниже можно вставить пресет (<code>arrhenius(Vdes, Edes)</code>,{' '}
          <code>per(Er)</code>, …) или написать формулу целиком вручную. Свои пресеты — секция{' '}
          <code>functions:</code> во вкладке YAML (как в LoKI PropertyFunctions).
        </p>
      </section>

      <section className="card">
        <h3>Скорости (rates)</h3>
        <p className="hint">
          Стандарт Marinov: r1 — адсорбция F, r2 — десорбция, r3 — адсорбция S, r4 — E–R, r5 — диффузия
          (частоты с⁻¹). Рекомбинация L–H и десорбция после диффузии —{' '}
          <strong>исходы r5</strong>, отдельных rates и шага времени для них нет. Каталог:{' '}
          <code>docs/reaction-catalog.md</code> в репозитории Studio.
        </p>
        {(scheme.rates || []).map((r, i) => {
          const meta = catalogById[r.id] || {};
          const label = r.label || meta.label;
          return (
            <div key={i} className="expr-row-block">
              <div className="scheme-row expr-row-head rate-row-head">
                <input
                  className="ui-input mono"
                  value={r.id}
                  onChange={(e) => updateRates(i, 'id', e.target.value)}
                  placeholder="id"
                  style={{ width: '4rem' }}
                />
                {label && <span className="rate-human-label">{label}</span>}
                <button
                  type="button"
                  className="btn btn-icon"
                  title="Реакция и описание"
                  onClick={() =>
                    setRateInfo({
                      ...meta,
                      ...r,
                      id: r.id,
                      expr: r.expr,
                    })
                  }
                >
                  ?
                </button>
                <button type="button" className="btn" onClick={() => removeRate(i)} title="Удалить">
                  ×
                </button>
              </div>
              <ExpressionField
                value={r.expr || ''}
                onChange={(expr) => updateRates(i, 'expr', expr)}
                context="rate"
                rateIds={rateIds.slice(0, i)}
                placeholder="arrhenius(Vdes, Edes) или Vdes * exp(-Edes / (R * T))"
                {...presetProps}
              />
            </div>
          );
        })}
        <button type="button" className="btn" onClick={addRate}>
          + Скорость
        </button>
      </section>

      <RateInfoModal rate={rateInfo} onClose={() => setRateInfo(null)} />

      <section className="card">
        <h3>Вероятности (probabilities)</h3>
        {(scheme.probabilities || []).map((p, i) => (
          <div key={i} className="expr-row-block">
            <div className="scheme-row expr-row-head">
              <input
                className="ui-input mono"
                value={p.id}
                onChange={(e) => updateProbs(i, 'id', e.target.value)}
                style={{ width: '6rem' }}
              />
              <button type="button" className="btn" onClick={() => removeProb(i)}>
                ×
              </button>
            </div>
            <ExpressionField
              value={p.expr || ''}
              onChange={(expr) => updateProbs(i, 'expr', expr)}
              context="probability"
              rateIds={rateIds}
              placeholder="per(Er) или exp(-Er / (R * T))"
              {...presetProps}
            />
          </div>
        ))}
        <button type="button" className="btn" onClick={addProb}>
          + Вероятность
        </button>
      </section>

      <section className="card">
        <h3>События BKL (events)</h3>
        <p className="hint" style={{ marginTop: 0 }}>
          <code>lambda_expr</code> — формула λ BKL. Пусто — значение по умолчанию для{' '}
          <code>event_type</code>.
        </p>
        {(scheme.events || []).map((e, i) => (
          <div key={i} className="event-block">
            <div className="scheme-row">
              <SelectWrap className="select-wrap-flex">
                <select
                  className="ui-select"
                  value={e.event_type}
                  onChange={(ev) => updateEvents(i, 'event_type', ev.target.value)}
                >
                  {EVENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </SelectWrap>
              <SelectWrap className="select-wrap-flex">
                <select
                  className="ui-select"
                  value={e.rate_id}
                  onChange={(ev) => updateEvents(i, 'rate_id', ev.target.value)}
                >
                  {rateIds.map((id) => (
                    <option key={id} value={id}>
                      {id}
                    </option>
                  ))}
                </select>
              </SelectWrap>
              <button type="button" className="btn" onClick={() => removeEvent(i)}>
                ×
              </button>
            </div>
            <ExpressionField
              value={e.lambda_expr || ''}
              onChange={(expr) => updateEvents(i, 'lambda_expr', expr)}
              context="lambda"
              rateIds={rateIds}
              placeholder="bkl_sites_rate(free_F_sites, r1) или вручную"
              rows={1}
              {...presetProps}
            />
          </div>
        ))}
        <button type="button" className="btn" onClick={addEvent}>
          + Событие
        </button>
      </section>
    </div>
  );
}

export default function SchemeEditor() {
  const [files, setFiles] = useState([]);
  const [filename, setFilename] = useState('scheme_marinov.yaml');
  const [scheme, setScheme] = useState({ rates: [], probabilities: [], events: [] });
  const [yamlText, setYamlText] = useState('');
  const [tab, setTab] = useState('form');
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [saveAsName, setSaveAsName] = useState('');
  const [catalog, setCatalog] = useState(null);
  const [validationWarnings, setValidationWarnings] = useState([]);

  const loadList = useCallback(async () => {
    const { files: f } = await api.listSchemes();
    setFiles(f);
  }, []);

  const loadScheme = useCallback(async (name) => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getScheme(name);
      setFilename(data.filename);
      setScheme(data.scheme);
      setYamlText(data.text);
      setSchemeDirty(false);
      setUnsaved(false);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const markDirty = () => {
    setSchemeDirty(true);
    setUnsaved(true);
  };

  useEffect(() => {
    loadList();
    loadScheme('scheme_marinov.yaml');
    api.getReactionCatalog().then(setCatalog).catch(() => setCatalog(null));
  }, [loadList, loadScheme]);

  const refreshValidation = useCallback(async (schemeObj) => {
    try {
      const res = await api.validateScheme({ scheme: schemeObj });
      setValidationWarnings(res.warnings || []);
    } catch {
      setValidationWarnings([]);
    }
  }, []);

  useEffect(() => {
    if (scheme?.rates) refreshValidation(scheme);
  }, [scheme, refreshValidation]);

  const syncFormToYaml = useCallback(async () => {
    const { yaml } = await api.serializeScheme(scheme);
    setYamlText(yaml);
  }, [scheme]);

  const syncYamlToForm = useCallback(async () => {
    const { scheme: s, text } = await api.parseSchemeYaml(yamlText);
    setScheme(s);
    setYamlText(text);
  }, [yamlText]);

  const switchTab = useSyncedEditorTabs({
    tab,
    setTab,
    setError,
    syncFormToYaml,
    syncYamlToForm,
  });

  const save = async () => {
    setError(null);
    setMessage(null);
    try {
      let schemeToSave = scheme;
      if (tab === 'yaml') {
        const parsed = await api.parseSchemeYaml(yamlText);
        schemeToSave = parsed.scheme;
        setScheme(parsed.scheme);
        setYamlText(parsed.text);
      } else {
        const { yaml } = await api.serializeScheme(scheme);
        setYamlText(yaml);
      }
      const validation = await api.validateScheme({ scheme: schemeToSave });
      setValidationWarnings(validation.warnings || []);
      const { text, scheme: saved } = await api.saveScheme(filename, { scheme: schemeToSave });
      setYamlText(text);
      if (saved) setScheme(saved);
      setMessage(`Сохранено: configs/${filename}`);
      setSchemeDirty(false);
      setUnsaved(false);
    } catch (e) {
      setError(e.message);
    }
  };

  const activateInConfig = async () => {
    setError(null);
    try {
      const { schemePath } = await api.setSchemePath(filename);
      setMessage(`В config.yaml установлено: ${schemePath}`);
    } catch (e) {
      setError(e.message);
    }
  };

  const resolveSchemeForSave = async () => {
    if (tab === 'yaml') {
      const parsed = await api.parseSchemeYaml(yamlText);
      setScheme(parsed.scheme);
      setYamlText(parsed.text);
      return parsed.scheme;
    }
    const { yaml } = await api.serializeScheme(scheme);
    setYamlText(yaml);
    return scheme;
  };

  const handleSaveAs = async (overwrite = false) => {
    setError(null);
    setMessage(null);
    const err = schemeFilenameError(saveAsName);
    if (err) {
      setError(err);
      return;
    }
    const target = normalizeSchemeFilename(saveAsName);
    try {
      const schemeToSave = await resolveSchemeForSave();
      const { filename: created, text, scheme: saved } = await api.saveSchemeAs(
        target,
        schemeToSave,
        { overwrite },
      );
      await loadList();
      setFilename(created);
      setScheme(saved);
      setYamlText(text);
      setSaveAsOpen(false);
      setSaveAsName('');
      setSchemeDirty(false);
      setUnsaved(false);
      setMessage(`Сохранено как configs/${created}`);
    } catch (e) {
      const msg = e.message || String(e);
      if (!overwrite && msg.includes('уже существует')) {
        const ok = window.confirm(`${msg}\n\nПерезаписать файл?`);
        if (ok) await handleSaveAs(true);
        else setError(msg);
      } else setError(msg);
    }
  };

  return (
    <>
      <h1 className="page-title">Редактор схемы</h1>
      <p className="page-desc">
        Кинетическая схема для surface-atoms. Сохраняется в{' '}
        <code>surface-atoms/configs/</code>. Одна схема для всех элементов из{' '}
        <Link to="/config">config.yaml</Link> — в формулах подставляются Edes, Er, agDensity, T.
        В полях выражений: автодополнение, шаблоны Marinov, кнопки <code>exp</code> и операторов.
      </p>

      {error && <div className="alert alert-error">{error}</div>}
      {unsaved && (
        <div className="alert alert-warn">
          Схема изменена, но не сохранена на диск. Сохраните файл схемы до запуска симуляции.
        </div>
      )}
      {message && <div className="alert alert-success">{message}</div>}

      <div className="card">
        <div className="scheme-file-toolbar">
          <span className="scheme-file-label">Файл схемы</span>
          <div className="scheme-file-controls">
            <SelectWrap className="scheme-file-select">
              <select
                className="ui-select"
                value={filename}
                onChange={(e) => {
                  setFilename(e.target.value);
                  loadScheme(e.target.value);
                }}
                disabled={loading}
              >
                {files.length === 0 && <option value={filename}>{filename}</option>}
                {files.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </SelectWrap>
            <button
              type="button"
              className="btn btn-primary scheme-file-new-btn"
              onClick={() => setNewOpen((v) => !v)}
            >
              {newOpen ? 'Отмена' : '+ Новая схема'}
            </button>
          </div>
        </div>

        {newOpen && (
          <CreateSchemePanel
            sourceBasename={filename}
            onCancel={() => setNewOpen(false)}
            onCreated={async (created) => {
              await loadList();
              await loadScheme(created);
              setNewOpen(false);
              setTab('form');
              setMessage(`Создан файл configs/${created}`);
            }}
          />
        )}

        {saveAsOpen && (
          <div className="new-scheme-panel">
            <div className="field">
              <label>Сохранить как</label>
              <input
                className="ui-input mono"
                value={saveAsName}
                onChange={(e) => setSaveAsName(e.target.value)}
                placeholder="scheme_copy.yaml"
              />
              <p className="hint">Текущее содержимое (форма или YAML) будет записано в новый файл.</p>
            </div>
            <div className="btn-row">
              <button type="button" className="btn btn-primary" onClick={() => handleSaveAs(false)}>
                Сохранить как…
              </button>
              <button type="button" className="btn" onClick={() => setSaveAsOpen(false)}>
                Отмена
              </button>
            </div>
          </div>
        )}

        <div className="scheme-file-actions">
          <button type="button" className="btn btn-primary" onClick={save}>
            Сохранить
          </button>
          <button type="button" className="btn" onClick={() => setSaveAsOpen((v) => !v)}>
            {saveAsOpen ? 'Отмена' : 'Сохранить как…'}
          </button>
          <button type="button" className="btn" onClick={activateInConfig}>
            Подключить в config.yaml
          </button>
        </div>
      </div>

      <div className="tabs">
        <button type="button" className={tab === 'form' ? 'active' : ''} onClick={() => switchTab('form')}>
          Форма
        </button>
        <button type="button" className={tab === 'yaml' ? 'active' : ''} onClick={() => switchTab('yaml')}>
          YAML
        </button>
        <span className="tabs-sync-hint">При переключении вкладок данные синхронизируются</span>
      </div>

      {tab === 'form' ? (
        <SchemeForm
          scheme={scheme}
          catalog={catalog}
          validationWarnings={validationWarnings}
          onChange={(next) => {
            markDirty();
            setScheme(next);
          }}
        />
      ) : (
        <div className="card">
          <div className="field">
            <label>{filename}</label>
            <textarea
              className="ui-textarea mono"
              value={yamlText}
              onChange={(e) => {
                markDirty();
                setYamlText(e.target.value);
              }}
              spellCheck={false}
            />
          </div>
        </div>
      )}
    </>
  );
}
