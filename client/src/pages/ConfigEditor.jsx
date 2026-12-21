import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import SelectWrap from '../components/SelectWrap';
import DatabasePanel from '../components/DatabasePanel';
import ScientificNumberInput from '../components/ScientificNumberInput';
import FieldHelp from '../components/FieldHelp';
import CreateSchemePanel from '../components/CreateSchemePanel';
import HelpPopover from '../components/HelpPopover';
import { useSyncedEditorTabs } from '../lib/useSyncedEditorTabs';
import { setConfigDirty } from '../lib/studioDirty';
import { FIELD_HELP, CENTER_PLACEMENT_OPTIONS } from '../lib/configFieldHelp';
import { plasmaDensitySummary } from '../lib/plasmaDensity';

const CHECK_PARAM_NAMES = ['densityF', 'densityS', 'density', 'atomsOnSurface'];

const EMPTY_ELEMENT = {
  name: 'X',
  mass: 14,
  edes: 50000,
  edif: 25000,
  vdes: 1e15,
  vdif: 1e13,
  er: 14000,
  erlh: 0,
  agDensity: 8e14,
  sort: 1,
};

function fieldClass(highlightPaths, path) {
  return highlightPaths?.includes(path) ? 'field-highlight' : '';
}

function ElementsSection({ elements, onChange, highlightPaths }) {
  const updateEl = (idx, field, val) => {
    const next = elements.map((el, i) => (i === idx ? { ...el, [field]: val } : el));
    onChange(next);
  };

  const addElement = () => {
    const n = elements.length + 1;
    onChange([
      ...elements,
      {
        ...EMPTY_ELEMENT,
        name: `E${n}`,
        sort: n,
        agDensity: 1e14,
      },
    ]);
  };

  const removeElement = (idx) => {
    if (elements.length <= 1) return;
    const next = elements.filter((_, i) => i !== idx).map((el, i) => ({ ...el, sort: i + 1 }));
    onChange(next);
  };

  const num = (key, el, idx, onVal) => {
    const h = FIELD_HELP[key];
    const path = `elements.${el.name}.${key}`;
    return (
      <div className={fieldClass(highlightPaths, path)} key={key}>
        <ScientificNumberInput
          label={h.label}
          unit={h.unit}
          tip={h.tip}
          value={el[key]}
          onChange={(v) => onVal(v)}
          step={key === 'sort' ? '1' : 'any'}
        />
      </div>
    );
  };

  return (
    <section className="card">
      <div className="section-head">
        <h3>Элементы поверхности</h3>
        <span className="badge">
          {elements.length === 1
            ? '1 компонент'
            : `${elements.length} компонента · объединённый: ${elements.map((e) => e.name).join('+')}`}
        </span>
      </div>
      <p className="hint">
        Одна кинетическая схема (rates) применяется к каждому элементу; в формулах подставляются Edes,
        Edif, Er, Erlh, agDensity и T этого элемента. При двух и более элементах симулятор пишет
        колонки «N - …», «O - …» и суммарный «N+O - Formed count».
      </p>

      {elements.map((el, idx) => (
        <div
          key={idx}
          className={`element-card ${highlightPaths?.some((p) => p.startsWith(`elements.${el.name}`)) ? 'element-card-highlight' : ''}`}
        >
          <div className="element-card-head">
            <strong>{el.name || `Элемент ${idx + 1}`}</strong>
            {elements.length > 1 && (
              <span className="run-meta" title={FIELD_HELP.sort.tip}>
                порядок (sort): {el.sort ?? idx + 1}
              </span>
            )}
            {elements.length > 1 && (
              <button type="button" className="btn" onClick={() => removeElement(idx)}>
                Удалить
              </button>
            )}
          </div>
          <div className="grid-3">
            <div className={`field field-compact ${fieldClass(highlightPaths, `elements.${el.name}.name`)}`}>
              <label>Имя</label>
              <input
                className="ui-input"
                value={el.name}
                onChange={(e) => updateEl(idx, 'name', e.target.value)}
              />
            </div>
            {elements.length > 1 &&
              num('sort', el, idx, (v) => updateEl(idx, 'sort', v))}
            {num('mass', el, idx, (v) => updateEl(idx, 'mass', v))}
            {num('edes', el, idx, (v) => updateEl(idx, 'edes', v))}
            {num('edif', el, idx, (v) => updateEl(idx, 'edif', v))}
            {num('vdes', el, idx, (v) => updateEl(idx, 'vdes', v))}
            {num('vdif', el, idx, (v) => updateEl(idx, 'vdif', v))}
            {num('er', el, idx, (v) => updateEl(idx, 'er', v))}
            {num('erlh', el, idx, (v) => updateEl(idx, 'erlh', v))}
            {num('erlhS', el, idx, (v) => updateEl(idx, 'erlhS', v === '' ? undefined : v))}
            {num('erlhF', el, idx, (v) => updateEl(idx, 'erlhF', v === '' ? undefined : v))}
            {num('stickF', el, idx, (v) => updateEl(idx, 'stickF', v === '' ? undefined : v))}
            {num('stickS', el, idx, (v) => updateEl(idx, 'stickS', v === '' ? undefined : v))}
            {num('agDensity', el, idx, (v) => updateEl(idx, 'agDensity', v))}
          </div>
        </div>
      ))}

      <button type="button" className="btn" onClick={addElement}>
        + Элемент
      </button>
    </section>
  );
}

function QuasiSteadySection({ simulating, onSimulatingChange }) {
  const params = simulating.checkParameters || [];

  const setSim = (patch) => onSimulatingChange({ ...simulating, ...patch });

  const updateParam = (idx, field, value) => {
    const checkParameters = params.map((p, i) => (i === idx ? { ...p, [field]: value } : p));
    setSim({ checkParameters });
  };

  const addParam = () => {
    setSim({
      checkParameters: [
        ...params,
        { name: 'densityS', tolerance: 1, valuesWindowSize: 100 },
      ],
    });
  };

  const removeParam = (idx) => {
    setSim({ checkParameters: params.filter((_, i) => i !== idx) });
  };

  return (
    <section className="card">
      <h3>Квази-стационарная остановка</h3>
      <label className="checkbox-row">
        <input
          type="checkbox"
          checked={!!simulating.stopOnQuasiSteady}
          onChange={(e) => setSim({ stopOnQuasiSteady: e.target.checked })}
        />
        <span>
          stopOnQuasiSteady — останавливать симуляцию при стабилизации{' '}
          <HelpPopover tip={FIELD_HELP.stopOnQuasiSteady.tip} />
        </span>
      </label>
      <div className="grid-2" style={{ marginTop: '0.75rem' }}>
        <ScientificNumberInput
          label={FIELD_HELP.requiredStableChecks.label}
          unit={FIELD_HELP.requiredStableChecks.unit}
          tip={FIELD_HELP.requiredStableChecks.tip}
          value={simulating.requiredStableChecks}
          onChange={(v) => setSim({ requiredStableChecks: v })}
          step="1"
        />
      </div>

      <h4>checkParameters</h4>
      <p className="hint">
        Для каждого наблюдаемого параметра (например суммарный <code>densityF</code>) считается среднее
        по последним <strong>valuesWindowSize</strong> точкам лога; если относительное изменение меньше{' '}
        <strong>tolerance (%)</strong> подряд <strong>requiredStableChecks</strong> раз — квази-стационар
        достигнут. Лимит <code>simulationTime</code> на вкладке «Запуск» при этом остаётся страховкой от
        бесконечного прогона.
      </p>
      {params.map((p, i) => (
        <div key={i} className="param-card">
          <div className="param-card-fields">
            <label className="param-field">
              <span>Параметр</span>
              <SelectWrap>
                <select
                  className="ui-select"
                  value={p.name}
                  onChange={(e) => updateParam(i, 'name', e.target.value)}
                >
                  {CHECK_PARAM_NAMES.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </SelectWrap>
            </label>
            <ScientificNumberInput
              label={FIELD_HELP.tolerance.label}
              unit={FIELD_HELP.tolerance.unit}
              tip={FIELD_HELP.tolerance.tip}
              value={p.tolerance}
              onChange={(v) => updateParam(i, 'tolerance', v)}
            />
            <ScientificNumberInput
              label={FIELD_HELP.valuesWindowSize.label}
              unit={FIELD_HELP.valuesWindowSize.unit}
              tip={FIELD_HELP.valuesWindowSize.tip}
              value={p.valuesWindowSize}
              onChange={(v) => updateParam(i, 'valuesWindowSize', v)}
              step="1"
            />
          </div>
          <button
            type="button"
            className="btn btn-icon"
            onClick={() => removeParam(i)}
            title="Удалить"
            aria-label="Удалить параметр"
          >
            ×
          </button>
        </div>
      ))}
      <button type="button" className="btn" onClick={addParam}>
        + Параметр проверки
      </button>
    </section>
  );
}

export default function ConfigEditor() {
  const [config, setConfig] = useState(null);
  const [yamlText, setYamlText] = useState('');
  const [schemeFiles, setSchemeFiles] = useState([]);
  const [tab, setTab] = useState('form');
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [unsaved, setUnsaved] = useState(false);
  const [highlightPaths, setHighlightPaths] = useState([]);
  const [schemeCreateOpen, setSchemeCreateOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [{ config: c, text }, { files }] = await Promise.all([api.getConfig(), api.listSchemes()]);
      setConfig(c);
      setYamlText(text);
      setSchemeFiles(files);
      setConfigDirty(false);
      setUnsaved(false);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!highlightPaths.length) return;
    const t = setTimeout(() => setHighlightPaths([]), 12000);
    return () => clearTimeout(t);
  }, [highlightPaths]);

  const markDirty = () => {
    setConfigDirty(true);
    setUnsaved(true);
  };

  const setSimulating = (simulating) => {
    markDirty();
    setConfig((c) => ({ ...c, simulating }));
  };

  const applyPreset = async (preset) => {
    setError(null);
    try {
      const { config: c, text } = await api.applyConfigPreset(preset);
      setConfig(c);
      setYamlText(text);
      setMessage(preset === 'two' ? 'Пресет: N + O (двухкомпонентная)' : 'Пресет: только N');
      setConfigDirty(false);
      setUnsaved(false);
    } catch (e) {
      setError(e.message);
    }
  };

  const syncFormToYaml = useCallback(async () => {
    const { text } = await api.serializeConfig(config);
    setYamlText(text);
  }, [config]);

  const syncYamlToForm = useCallback(async () => {
    const { config: c, text } = await api.parseConfigYaml(yamlText);
    setConfig(c);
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
      let configToSave = config;
      if (tab === 'yaml') {
        const parsed = await api.parseConfigYaml(yamlText);
        configToSave = parsed.config;
        setConfig(parsed.config);
        setYamlText(parsed.text);
      } else {
        const { text } = await api.serializeConfig(config);
        setYamlText(text);
      }
      const { config: c, text } = await api.saveConfig(configToSave);
      setConfig(c);
      setYamlText(text);
      setMessage('config.yaml сохранён');
      setConfigDirty(false);
      setUnsaved(false);
    } catch (e) {
      setError(e.message);
    }
  };

  if (loading || !config) {
    return <p>Загрузка конфигурации…</p>;
  }

  const schemeBasename = (config.schemePath || '').replace(/^configs\//, '');
  const plasma = plasmaDensitySummary(config.consts);

  return (
    <>
      <h1 className="page-title">Конфигурация симуляции</h1>
      <p className="page-desc">
        <code>surface-atoms/config.yaml</code> — матрица, константы плазмы, элементы N/O, квази-стационар,
        путь к схеме. Редактируйте здесь перед запуском на вкладке «Запуск».
      </p>

      {error && <div className="alert alert-error">{error}</div>}
      {unsaved && (
        <div className="alert alert-warn">
          Есть несохранённые изменения. Симуляция читает файл на диске — нажмите «Сохранить», иначе
          прогон использует старый config.yaml.
        </div>
      )}
      {message && <div className="alert alert-success">{message}</div>}

      <div className="card">
        <h3>Пресеты</h3>
        <div className="btn-row">
          <button type="button" className="btn" onClick={() => applyPreset('single')}>
            1 компонент (N)
          </button>
          <button type="button" className="btn btn-primary" onClick={() => applyPreset('two')}>
            2 компонента (N + O)
          </button>
        </div>
      </div>

      <DatabasePanel
        elements={config.elements}
        onApplied={async (result) => {
          const { config: fresh, text } = await api.getConfig();
          setConfig(fresh);
          setYamlText(text);
          if (result?.changedPaths?.length) {
            setHighlightPaths(result.changedPaths);
            setMessage(
              `База параметров применена — обновлены поля: ${result.changedPaths.join(', ')}`,
            );
          } else {
            setMessage('База параметров записана в config.yaml');
          }
          setConfigDirty(false);
          setUnsaved(false);
        }}
      />

      <div className="tabs">
        <button type="button" className={tab === 'form' ? 'active' : ''} onClick={() => switchTab('form')}>
          Форма
        </button>
        <button type="button" className={tab === 'yaml' ? 'active' : ''} onClick={() => switchTab('yaml')}>
          YAML
        </button>
        <button type="button" className="btn btn-primary" style={{ marginLeft: 'auto' }} onClick={save}>
          Сохранить
        </button>
        <span className="tabs-sync-hint">
          Синхронизация при смене вкладки · на диск пишет только «Сохранить» (или пресет / база)
        </span>
      </div>

      {tab === 'form' ? (
        <>
          <section className="card">
            <h3>Кинетическая схема</h3>
            <div className="field scheme-path-field">
              <FieldHelp
                label={FIELD_HELP.schemePath.label}
                unit={FIELD_HELP.schemePath.unit}
                tip={FIELD_HELP.schemePath.tip}
              />
              <div className="scheme-file-controls">
                <SelectWrap className="scheme-path-select">
                  <select
                    className="ui-select"
                    value={schemeBasename}
                    onChange={(e) => {
                      markDirty();
                      setConfig((c) => ({
                        ...c,
                        schemePath: e.target.value ? `configs/${e.target.value}` : '',
                      }));
                    }}
                  >
                    <option value="">— без схемы (legacy Fill) —</option>
                    {schemeFiles.map((f) => (
                      <option key={f} value={f}>
                        configs/{f}
                      </option>
                    ))}
                  </select>
                </SelectWrap>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setSchemeCreateOpen((v) => !v)}
                >
                  {schemeCreateOpen ? 'Отмена' : 'Создать новую схему…'}
                </button>
              </div>
            </div>
            {schemeCreateOpen && (
              <CreateSchemePanel
                sourceBasename={schemeBasename || null}
                onCancel={() => setSchemeCreateOpen(false)}
                onCreated={async (filename) => {
                  const { files } = await api.listSchemes();
                  setSchemeFiles(files);
                  markDirty();
                  setConfig((c) => ({ ...c, schemePath: `configs/${filename}` }));
                  setSchemeCreateOpen(false);
                  setMessage(`Создана схема configs/${filename} — не забудьте сохранить config.yaml`);
                }}
              />
            )}
          </section>

          <section className="card">
            <h3>Плазма, сетка KMC и расстановка центров</h3>
            <p className="hint">
              Константы <code>fDensity</code>, <code>sDensity</code>, <code>fi</code> задают поверхность в
              схеме адсорбции; <code>matrixLenX/Y</code> — размер матрицы состояния (независимо от
              плотностей, но задаёт дискретизацию того же прогона).
            </p>
            <div className="grid-3">
              <div className={fieldClass(highlightPaths, 'consts.fDensity')}>
                <ScientificNumberInput
                  label={FIELD_HELP.fDensity.label}
                  unit={FIELD_HELP.fDensity.unit}
                  tip={FIELD_HELP.fDensity.tip}
                  value={config.consts.fDensity}
                  onChange={(v) => {
                    markDirty();
                    setConfig((c) => ({ ...c, consts: { ...c.consts, fDensity: v } }));
                  }}
                />
              </div>
              <div className={fieldClass(highlightPaths, 'consts.fi')}>
                <ScientificNumberInput
                  label={FIELD_HELP.fi.label}
                  unit={FIELD_HELP.fi.unit}
                  tip={FIELD_HELP.fi.tip}
                  value={config.consts.fi}
                  onChange={(v) => {
                    markDirty();
                    setConfig((c) => ({ ...c, consts: { ...c.consts, fi: v } }));
                  }}
                />
              </div>
              <div className={fieldClass(highlightPaths, 'consts.sDensity')}>
                <ScientificNumberInput
                  label={FIELD_HELP.sDensity.label}
                  unit={FIELD_HELP.sDensity.unit}
                  tip={FIELD_HELP.sDensity.tip}
                  value={config.consts.sDensity}
                  onChange={(v) => {
                    markDirty();
                    setConfig((c) => ({ ...c, consts: { ...c.consts, sDensity: v } }));
                  }}
                />
              </div>
              <ScientificNumberInput
                label={FIELD_HELP.matrixLenX.label}
                unit={FIELD_HELP.matrixLenX.unit}
                tip={FIELD_HELP.matrixLenX.tip}
                value={config.simulating.matrixLenX}
                onChange={(v) => setSimulating({ ...config.simulating, matrixLenX: v })}
                step="1"
              />
              <ScientificNumberInput
                label={FIELD_HELP.matrixLenY.label}
                unit={FIELD_HELP.matrixLenY.unit}
                tip={FIELD_HELP.matrixLenY.tip}
                value={config.simulating.matrixLenY}
                onChange={(v) => setSimulating({ ...config.simulating, matrixLenY: v })}
                step="1"
              />
              <div className="field field-compact">
                <FieldHelp
                  label={FIELD_HELP.centerPlacement.label}
                  unit={FIELD_HELP.centerPlacement.unit}
                  tip={FIELD_HELP.centerPlacement.tip}
                />
                <SelectWrap>
                  <select
                    className="ui-select"
                    value={config.centerPlacement || 'random'}
                    onChange={(e) => {
                      markDirty();
                      setConfig((c) => ({ ...c, centerPlacement: e.target.value }));
                    }}
                  >
                    {CENTER_PLACEMENT_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </SelectWrap>
              </div>
            </div>

            {plasma.total != null && (
              <div className={`plasma-derived ${plasma.mismatch ? 'plasma-derived-warn' : ''}`}>
                <strong>Сводка плотностей (только подсказка, в YAML не пишется):</strong>
                <span className="mono">
                  {' '}
                  F+S = {plasma.total.toExponential(3)} см⁻² · доля S из fi → s ≈{' '}
                  {plasma.impliedS.toExponential(3)} см⁻² (фактическое sDensity ={' '}
                  {Number(config.consts.sDensity).toExponential(3)})
                </span>
                {plasma.mismatch && (
                  <p className="plasma-warn-text">
                    sDensity заметно отличается от fi×(F+S) (порог {(plasma.relTol * 100).toFixed(0)}%).
                    Это не ошибка сохранения — проверьте согласованность входных данных Marinov.
                  </p>
                )}
              </div>
            )}

            <div className="grid-3" style={{ marginTop: '1rem' }}>
              <ScientificNumberInput
                label={FIELD_HELP.logPercent.label}
                unit={FIELD_HELP.logPercent.unit}
                tip={FIELD_HELP.logPercent.tip}
                value={config.simulating.logPercent}
                onChange={(v) => setSimulating({ ...config.simulating, logPercent: v })}
              />
              <ScientificNumberInput
                label={FIELD_HELP.floatPrecision.label}
                unit={FIELD_HELP.floatPrecision.unit}
                tip={FIELD_HELP.floatPrecision.tip}
                value={config.simulating.floatPrecision}
                onChange={(v) => setSimulating({ ...config.simulating, floatPrecision: v })}
                step="1"
              />
            </div>
          </section>

          <ElementsSection
            elements={config.elements}
            highlightPaths={highlightPaths}
            onChange={(elements) => {
              markDirty();
              setConfig((c) => ({ ...c, elements }));
            }}
          />

          <QuasiSteadySection simulating={config.simulating} onSimulatingChange={setSimulating} />
        </>
      ) : (
        <div className="card">
          <div className="field">
            <label>config.yaml</label>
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