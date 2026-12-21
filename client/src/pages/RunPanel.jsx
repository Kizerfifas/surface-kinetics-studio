import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../api';
import SweepPanel from '../components/SweepPanel';
import FieldHelp from '../components/FieldHelp';
import { RUN_FIELD_HELP } from '../lib/configFieldHelp';
import { getDirtyState, subscribeDirty } from '../lib/studioDirty';

function configSummary(config) {
  if (!config) return null;
  const names = (config.elements || []).map((e) => e.name).join(' + ');
  const n = config.elements?.length || 0;
  const qs = config.simulating?.stopOnQuasiSteady ? 'вкл' : 'выкл';
  const scheme = config.schemePath || 'legacy Fill()';
  return { names, n, qs, scheme };
}

function formatWall(sec) {
  if (sec == null || !Number.isFinite(sec)) return '—';
  if (sec < 60) return `${sec.toFixed(1)} с`;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m} мин ${s} с`;
}

export default function RunPanel() {
  const location = useLocation();
  const eventSourceRef = useRef(null);
  const [health, setHealth] = useState(null);
  const [simConfig, setSimConfig] = useState(null);
  const [configPath, setConfigPath] = useState('');
  const [buildStatus, setBuildStatus] = useState(null);
  const [dirty, setDirty] = useState(getDirtyState());
  const [temperature, setTemperature] = useState(300);
  const [simulationTime, setSimulationTime] = useState('1e-6');
  const [experimentsRoot, setExperimentsRoot] = useState('');
  const [experimentName, setExperimentName] = useState('');
  const [busy, setBusy] = useState(null);
  const [log, setLog] = useState('');
  const [lastRun, setLastRun] = useState(null);
  const [lastRunContext, setLastRunContext] = useState(null);
  const [error, setError] = useState(null);
  const [runPhase, setRunPhase] = useState('idle');
  const [progress, setProgress] = useState(null);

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
    return () => {
      eventSourceRef.current?.close();
    };
  }, []);

  useEffect(() => {
    if (location.pathname !== '/run') return;
    setError(null);
    Promise.all([api.health(), refreshRunContext(), api.getExperimentSettings()])
      .then(([h, , exp]) => {
        setHealth(h);
        setExperimentsRoot(exp.experimentsRoot || '');
        setExperimentName(exp.experimentName || '');
      })
      .catch((e) => setError(e.message));
  }, [location.pathname, refreshRunContext]);

  const appendLog = (label, result) => {
    const block = `=== ${label} (exit ${result.code}) ===\n${result.stdout || ''}\n${result.stderr || ''}\n`;
    setLog((prev) => prev + block);
    return result;
  };

  const persistExperimentSettings = async () => {
    try {
      await api.saveExperimentSettings({ experimentsRoot, experimentName });
    } catch (e) {
      setError(e.message);
    }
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
    setRunPhase('running');
    setProgress(null);
    const t = parseFloat(String(simulationTime).replace(/_/g, ''));
    if (!Number.isFinite(t)) {
      setError('Некорректное время симуляции');
      setBusy(null);
      setRunPhase('idle');
      return;
    }

    try {
      await persistExperimentSettings();
      await refreshRunContext();
      setLastRunContext(null);

      const { jobId } = await api.goRunAsync(temperature, t, {
        experimentsRoot: experimentsRoot.trim() || undefined,
        experimentName: experimentName.trim() || undefined,
      });

      eventSourceRef.current?.close();
      const es = new EventSource(api.runJobEventsUrl(jobId));
      eventSourceRef.current = es;

      es.onmessage = (ev) => {
        let msg;
        try {
          msg = JSON.parse(ev.data);
        } catch {
          return;
        }
        if (msg.event === 'log' && msg.line) {
          setLog((prev) => prev + `${msg.line}\n`);
          if (msg.percent != null) {
            setProgress((p) => ({ ...p, percent: msg.percent }));
          }
        }
        if (msg.event === 'progress') {
          setProgress(msg);
        }
        if (msg.event === 'run_dir') {
          setLog((prev) => prev + `Папка результата: ${msg.path}\n`);
        }
        if (msg.event === 'finished') {
          es.close();
          setBusy(null);
          if (msg.success) {
            setRunPhase('success');
            setProgress((p) => ({ ...p, percent: 100, wallElapsedSec: msg.wallElapsedSec }));
            appendLog('go run', {
              code: 0,
              stdout: msg.stdout || '',
              stderr: msg.stderr || '',
            });
            api.listResults().then((runs) => {
              const hit = runs.find((r) => r.id === msg.runId) || runs[0];
              if (hit) setLastRun(hit);
            });
            refreshRunContext().then(() =>
              api.runReadiness().then((r) => setLastRunContext(r.runContext)),
            );
          } else {
            setRunPhase('failed');
            setError(msg.error || 'Симуляция завершилась с ошибкой');
            appendLog('go run', {
              code: msg.code ?? 1,
              stdout: msg.stdout || '',
              stderr: msg.stderr || msg.error || '',
            });
          }
        }
      };

      es.onerror = () => {
        es.close();
        setBusy((b) => {
          if (b === 'run') {
            setRunPhase('failed');
            setError('Поток прогресса оборван (SSE)');
            return null;
          }
          return b;
        });
      };
    } catch (e) {
      setError(e.message);
      setRunPhase('failed');
      setBusy(null);
    }
  };

  const needsBuild = buildStatus?.needsGoBuild;
  const schemeStale = buildStatus?.schemeNeedsAttention;
  const tEnd = parseFloat(String(simulationTime).replace(/_/g, ''));
  const simTime = progress?.simulatedTime;
  const pct =
    progress?.percent ??
    (Number.isFinite(simTime) && Number.isFinite(tEnd) && tEnd > 0
      ? Math.min(100, (simTime / tEnd) * 100)
      : null);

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
          {dirty.configDirty && <Link to="/config">конфигурации</Link>}
          {dirty.configDirty && dirty.schemeDirty && ' и '}
          {dirty.schemeDirty && <Link to="/">схеме</Link>}. Сохраните файлы перед запуском, иначе
          прогон возьмёт старые данные с диска.
        </div>
      )}

      {(needsBuild || schemeStale) && (
        <div className="alert alert-warn">
          {needsBuild && (
            <>
              Исходники Go новее бинарника <code>surface-atoms</code> — выполните{' '}
              <strong>go build</strong> для актуального бинарника.{' '}
            </>
          )}
          {schemeStale && (
            <>
              Файл схемы <code>{buildStatus.schemePath}</code> изменён после последней сборки —
              при ручном запуске бинарника пересоберите проект.{' '}
            </>
          )}
          Кнопка «Запустить симуляцию» использует <code>go run</code> и YAML на диске.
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

      <div className="card" style={{ marginBottom: '1rem' }}>
        <h3>Папка эксперимента (необязательно)</h3>
        <p className="hint">
          Если указать корень и имя, результат будет перенесён в{' '}
          <code>&lt;корень&gt;/&lt;имя&gt;/&lt;папка прогона&gt;</code>. Настройки сохраняются на
          сервере.
        </p>
        <div className="field">
          <FieldHelp
            label={RUN_FIELD_HELP.experimentsRoot.label}
            unit={RUN_FIELD_HELP.experimentsRoot.unit}
            tip={RUN_FIELD_HELP.experimentsRoot.tip}
            htmlFor="experiments-root"
          />
          <input
            id="experiments-root"
            className="ui-input mono"
            value={experimentsRoot}
            onChange={(e) => setExperimentsRoot(e.target.value)}
            onBlur={persistExperimentSettings}
            placeholder="/home/user/science/experiments"
          />
        </div>
        <div className="field">
          <FieldHelp
            label={RUN_FIELD_HELP.experimentName.label}
            unit={RUN_FIELD_HELP.experimentName.unit}
            tip={RUN_FIELD_HELP.experimentName.tip}
            htmlFor="experiment-name"
          />
          <input
            id="experiment-name"
            className="ui-input"
            value={experimentName}
            onChange={(e) => setExperimentName(e.target.value)}
            onBlur={persistExperimentSettings}
            placeholder="marinov_N_O_series_1"
          />
        </div>
      </div>

      {runPhase !== 'idle' && (
        <div
          className={`alert ${
            runPhase === 'running'
              ? 'alert-warn'
              : runPhase === 'success'
                ? 'alert-success'
                : 'alert-error'
          }`}
        >
          <strong>
            {runPhase === 'running' && 'Симуляция выполняется…'}
            {runPhase === 'success' && 'Симуляция завершена'}
            {runPhase === 'failed' && 'Симуляция не удалась'}
          </strong>
          {pct != null && (
            <div style={{ marginTop: '0.5rem' }}>
              <div className="progress-bar">
                <div className="progress-bar-fill" style={{ width: `${Math.min(100, pct)}%` }} />
              </div>
              <p className="hint" style={{ marginBottom: 0 }}>
                Прогресс: {pct.toFixed(1)}% · модельное время{' '}
                {simTime != null ? simTime.toExponential(3) : '—'} /{' '}
                {Number.isFinite(tEnd) ? tEnd.toExponential(3) : '—'} с · прошло{' '}
                {formatWall(progress?.wallElapsedSec)}
              </p>
            </div>
          )}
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
            <FieldHelp
              label={RUN_FIELD_HELP.temperature.label}
              unit={RUN_FIELD_HELP.temperature.unit}
              tip={RUN_FIELD_HELP.temperature.tip}
              htmlFor="run-temperature"
            />
            <input
              id="run-temperature"
              type="number"
              className="ui-input"
              value={temperature}
              onChange={(e) => setTemperature(Number(e.target.value))}
            />
          </div>
          <div className="field">
            <FieldHelp
              label={RUN_FIELD_HELP.simulationTime.label}
              unit={RUN_FIELD_HELP.simulationTime.unit}
              tip={RUN_FIELD_HELP.simulationTime.tip}
              htmlFor="run-simulation-time"
            />
            <input
              id="run-simulation-time"
              value={simulationTime}
              onChange={(e) => setSimulationTime(e.target.value)}
              className="ui-input mono"
            />
          </div>
          <div className="btn-row">
            <button
              type="button"
              className={`btn${needsBuild || schemeStale ? ' btn-warn' : ''}`}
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