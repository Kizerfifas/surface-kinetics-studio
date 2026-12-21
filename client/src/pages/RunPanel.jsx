import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../api';
import SweepPanel from '../components/SweepPanel';
import { getDirtyState, subscribeDirty } from '../lib/studioDirty';

function configSummary(config) {
  if (!config) return null;
  const names = (config.elements || []).map((e) => e.name).join(' + ');
  const n = config.elements?.length || 0;
  const qs = config.simulating?.stopOnQuasiSteady ? 'вкл' : 'выкл';
  const scheme = config.schemePath || 'legacy Fill()';
  return { names, n, qs, scheme };
}

export default function RunPanel() {
  const location = useLocation();
  const [health, setHealth] = useState(null);
  const [simConfig, setSimConfig] = useState(null);
  const [configPath, setConfigPath] = useState('');
  const [buildStatus, setBuildStatus] = useState(null);
  const [dirty, setDirty] = useState(getDirtyState());
  const [temperature, setTemperature] = useState(300);
  const [simulationTime, setSimulationTime] = useState('1e-6');
  const [busy, setBusy] = useState(null);
  const [log, setLog] = useState('');
  const [lastRun, setLastRun] = useState(null);
  const [lastRunContext, setLastRunContext] = useState(null);
  const [error, setError] = useState(null);

  const refreshRunContext = useCallback(async () => {
    const ready = await api.runReadiness();
    setSimConfig(ready.runContext.config);
    setConfigPath(ready.runContext.configPath);
    setBuildStatus(ready.build);
  }, []);

  useEffect(() => {
  const unsub = subscribeDirty(setDirty);
    return unsub;
  }, []);

  useEffect(() => {
    if (location.pathname !== '/run') return;
    setError(null);
    Promise.all([api.health(), refreshRunContext()])
      .then(([h]) => setHealth(h))
      .catch((e) => setError(e.message));
  }, [location.pathname, refreshRunContext]);

  const appendLog = (label, result) => {
    const block = `=== ${label} (exit ${result.code}) ===\n${result.stdout || ''}\n${result.stderr || ''}\n`;
    setLog((prev) => prev + block);
    return result;
  };

  const handleBuild = async () => {
    setBusy('build');
    setError(null);
    try {
      const r = await api.goBuild();
      appendLog('go build', r);
      if (!r.success) setError('Сборка завершилась с ошибкой');
      else await refreshRunContext();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  };

  const handleTest = async () => {
    setBusy('test');
    setError(null);
    try {
      const r = await api.goTest();
      appendLog('go test', r);
      if (!r.success) setError('Тесты не прошли');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  };

  const handleRun = async () => {
    if (dirty.configDirty || dirty.schemeDirty) {
      const parts = [];
      if (dirty.configDirty) parts.push('конфигурация');
      if (dirty.schemeDirty) parts.push('схема');
      const ok = window.confirm(
        `В редакторе есть несохранённые изменения (${parts.join(' и ')}). ` +
          'Симуляция использует файлы на диске. Всё равно запустить?',
      );
      if (!ok) return;
    }

    setBusy('run');
    setError(null);
    const t = parseFloat(String(simulationTime).replace(/_/g, ''));
    if (!Number.isFinite(t)) {
      setError('Некорректное время симуляции');
      setBusy(null);
      return;
    }
    try {
      await refreshRunContext();
      const r = await api.goRun(temperature, t);
      appendLog('go run', r);
      if (r.runContext) setLastRunContext(r.runContext);
      if (r.latestRun) setLastRun(r.latestRun);
      if (r.success) await refreshRunContext();
      if (!r.success) setError('Симуляция завершилась с ошибкой');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  };

  const needsBuild = buildStatus?.needsGoBuild;

  return (
    <>
      <h1 className="page-title">Запуск симуляции</h1>
      <p className="page-desc">
        Сборка и тесты Go-проекта surface-atoms, затем KMC-симуляция (`go run` — читает{' '}
        <code className="mono">config.yaml</code> из каталога ниже).{' '}
        <Link to="/config">Настроить config.yaml →</Link>
      </p>

      {health && (
        <p className="hint mono" style={{ marginTop: 0 }}>
          surface-atoms: {health.surfaceAtomsPath}
          {configPath ? ` · config: ${configPath}` : ''}
        </p>
      )}

      {(dirty.configDirty || dirty.schemeDirty) && (
        <div className="alert alert-warn">
          Несохранённые правки в{' '}
          {dirty.configDirty && (
            <Link to="/config">конфигурации</Link>
          )}
          {dirty.configDirty && dirty.schemeDirty && ' и '}
          {dirty.schemeDirty && <Link to="/">схеме</Link>}. Сохраните файлы перед запуском, иначе
          прогон возьмёт старые данные с диска.
        </div>
      )}

      {needsBuild && (
        <div className="alert alert-warn">
          Исходники Go новее бинарника <code>surface-atoms</code> — выполните{' '}
          <strong>go build</strong>, если запускаете скомпилированный файл вручную. Кнопка «Запустить
          симуляцию» использует <code>go run</code> и YAML-схемы без пересборки.
        </div>
      )}

      {simConfig && (
        <div className="card config-summary">
          <strong>Текущая конфигурация на диске</strong>
          <ul>
            <li>
              Компоненты:{' '}
              {configSummary(simConfig).n === 1
                ? simConfig.elements[0].name
                : `${configSummary(simConfig).names} (${configSummary(simConfig).n} шт., в Excel — колонки по элементам)`}
            </li>
            <li>
              Схема: <code>{configSummary(simConfig).scheme}</code>
            </li>
            <li>Квази-стационар: {configSummary(simConfig).qs}</li>
            <li>
              fDensity: <code className="mono">{simConfig.consts?.fDensity}</code>
            </li>
          </ul>
          <button type="button" className="btn" onClick={() => refreshRunContext()} disabled={!!busy}>
            Обновить с диска
          </button>
        </div>
      )}

      {error && <div className="alert alert-error">{error}</div>}
      {lastRun && (
        <div className="alert alert-success">
          Последний прогон: <strong>{lastRun.name}</strong>{' '}
          <Link to={`/results/${encodeURIComponent(lastRun.id)}`}>Открыть результаты →</Link>
          {lastRunContext && (
            <div className="hint" style={{ marginTop: '0.35rem' }}>
              Использованы элементы: {lastRunContext.elementNames?.join(' + ')} · T={temperature} K ·
              t_end={simulationTime} с
            </div>
          )}
        </div>
      )}

      <SweepPanel
        elements={simConfig?.elements}
        simulationTime={simulationTime}
        onLog={(chunk) => setLog((prev) => prev + chunk)}
        onDone={() => {
          api.listResults().catch(() => {});
        }}
      />

      <div className="grid-2">
        <div className="card">
          <h3>Одиночный прогон</h3>
          <div className="field">
            <label>Температура, K</label>
            <input
              type="number"
              className="ui-input"
              value={temperature}
              onChange={(e) => setTemperature(Number(e.target.value))}
            />
          </div>
          <div className="field">
            <label>Время симуляции, с (например 1e-6)</label>
            <input
              value={simulationTime}
              onChange={(e) => setSimulationTime(e.target.value)}
              className="ui-input mono"
            />
          </div>
          <div className="btn-row">
            <button
              type="button"
              className={`btn${needsBuild ? ' btn-warn' : ''}`}
              onClick={handleBuild}
              disabled={!!busy}
            >
              {busy === 'build' ? 'Сборка…' : 'go build'}
            </button>
            <button type="button" className="btn" onClick={handleTest} disabled={!!busy}>
              {busy === 'test' ? 'Тесты…' : 'go test'}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleRun}
              disabled={!!busy}
            >
              {busy === 'run' ? 'Симуляция…' : 'Запустить симуляцию'}
            </button>
          </div>
        </div>

        <div className="card">
          <h3>Лог</h3>
          <button type="button" className="btn" onClick={() => setLog('')} style={{ marginBottom: '0.5rem' }}>
            Очистить
          </button>
          <div className="log-box">{log || 'Вывод команд появится здесь…'}</div>
        </div>
      </div>
    </>
  );
}