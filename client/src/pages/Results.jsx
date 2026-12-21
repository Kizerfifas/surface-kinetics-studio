import { useEffect, useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import ReactECharts from 'echarts-for-react';
import { api } from '../api';
import { echartsAxisFormatter, pickAxisTicks } from '../lib/chartTicks';
import { useContainerWidth } from '../lib/useContainerWidth';
import { formatTableCellValue } from '../lib/tableFormat';

function ManifestDigest({ manifest }) {
  if (!manifest) {
    return (
      <p className="hint">
        Нет studio-снимка (прогон до обновления Studio). Смотрите config.yaml в корне surface-atoms
        или колонки таблицы ниже.
      </p>
    );
  }
  const sim = manifest.simulating || {};
  const qs = manifest.quasiSteady;
  return (
    <div className="run-manifest">
      <p className="hint" style={{ marginBottom: '0.5rem' }}>
        Сводка параметров прогона (манифест в папке результата):
      </p>
      <ul className="manifest-list">
        <li>
          T = {manifest.temperature} K · t_end = {manifest.simulationTime} с
        </li>
        <li>Элементы: {(manifest.elementNames || []).join(' + ') || '—'}</li>
        <li>
          Схема: <code>{manifest.schemeDisplayName || manifest.schemePath || '—'}</code>
        </li>
        <li>
          fDensity = <code className="mono">{manifest.consts?.fDensity}</code> · fi ={' '}
          <code className="mono">{manifest.consts?.fi}</code> · sDensity ={' '}
          <code className="mono">{manifest.consts?.sDensity}</code>
        </li>
        <li>
          Квази-стационар: {sim.stopOnQuasiSteady ? 'вкл' : 'выкл'}
          {sim.checkParameters?.length > 0 && (
            <>
              {' '}
              · проверки:{' '}
              {sim.checkParameters.map((p) => p.name).join(', ')}
            </>
          )}
        </li>
        {qs?.stopped && (
          <li>
            Останов по квази-стационару ≈ {qs.stoppedAtTime?.toExponential?.(3) ?? qs.stoppedAtTime} с
            {qs.note && <span className="hint"> ({qs.note})</span>}
          </li>
        )}
        {manifest.wallElapsedSec != null && (
          <li>Время на стене: {manifest.wallElapsedSec.toFixed(1)} с</li>
        )}
      </ul>
      <p className="hint">
        Файлы: <code>studio-run-manifest.json</code>, <code>studio-config.yaml</code>,{' '}
        <code>studio-scheme.yaml</code>
      </p>
    </div>
  );
}

function CopyPath({ path: dirPath }) {
  const [copied, setCopied] = useState(false);
  if (!dirPath) return null;
  return (
    <p className="hint mono" style={{ wordBreak: 'break-all' }}>
      Папка: {dirPath}{' '}
      <button
        type="button"
        className="btn btn-small"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(dirPath);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            /* ignore */
          }
        }}
      >
        {copied ? 'Скопировано' : 'Копировать путь'}
      </button>
    </p>
  );
}

function ChartBlock({ chart }) {
  const { ref, width } = useContainerWidth();
  const xTicks = pickAxisTicks(chart.x);
  const yTicks = pickAxisTicks(chart.y);
  const formatter = echartsAxisFormatter();

  const option = {
    title: { text: chart.title, left: 'center', textStyle: { color: '#e8edf4', fontSize: 14 } },
    grid: { left: 64, right: 24, top: 48, bottom: 48 },
    tooltip: {
      trigger: 'axis',
      valueFormatter: (v) => formatter(v),
    },
    xAxis: {
      type: 'value',
      name: 'Simulation time',
      min: xTicks.min,
      max: xTicks.max,
      splitNumber: xTicks.splitNumber,
      nameTextStyle: { color: '#8b9cb3' },
      axisLine: { lineStyle: { color: '#2d3a4f' } },
      axisLabel: { color: '#8b9cb3', formatter },
    },
    yAxis: {
      type: 'value',
      name: chart.title,
      scale: true,
      min: yTicks.min,
      max: yTicks.max,
      splitNumber: yTicks.splitNumber,
      nameTextStyle: { color: '#8b9cb3' },
      axisLine: { lineStyle: { color: '#2d3a4f' } },
      axisLabel: { color: '#8b9cb3', formatter },
      splitLine: { lineStyle: { color: '#2d3a4f' } },
    },
    series: [
      {
        type: 'line',
        smooth: true,
        data: chart.x.map((x, i) => [x, chart.y[i]]),
        lineStyle: { color: '#3d9cf5', width: 2 },
        itemStyle: { color: '#3d9cf5' },
        showSymbol: false,
      },
    ],
    backgroundColor: 'transparent',
  };

  const height = 320;
  return (
    <div className="card chart-card" ref={ref}>
      <ReactECharts
        key={width}
        option={option}
        style={{ height, width: width || '100%' }}
        opts={{ renderer: 'canvas' }}
      />
    </div>
  );
}

export default function Results() {
  const { runId } = useParams();
  const [runs, setRuns] = useState([]);
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [combining, setCombining] = useState(false);
  const [combineLog, setCombineLog] = useState(null);
  const [tableSheet, setTableSheet] = useState(null);

  useEffect(() => {
    api.listResults().then(setRuns).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!runId) {
      setDetail(null);
      return;
    }
    setLoading(true);
    setError(null);
    api
      .getResult(runId)
      .then((d) => {
        setDetail(d);
        const names = d?.xlsx?.sheetNames;
        setTableSheet(names?.length ? names[0] : null);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [runId]);

  const activeTable = useMemo(() => {
    if (!detail?.xlsx) return null;
    const sheets = detail.xlsx.sheets?.length ? detail.xlsx.sheets : [detail.xlsx];
    if (tableSheet && sheets.length > 1) {
      return sheets.find((s) => s.sheetName === tableSheet) || sheets[0];
    }
    return sheets[0];
  }, [detail, tableSheet]);

  const xlsxName = detail?.xlsx?.fileName;
  const htmlName = detail?.htmlFile;

  return (
    <>
      <h1 className="page-title">Результаты</h1>
      <p className="page-desc">
        Каталоги <code>result … T*K</code> в surface-atoms с HTML-графиками и Excel. При двух
        компонентах в таблице есть суммарные колонки и «N - …», «O - …».
      </p>

      <div className="card">
        <button
          type="button"
          className="btn"
          disabled={combining}
          onClick={async () => {
            setCombining(true);
            setCombineLog(null);
            try {
              const r = await api.combineResults();
              setCombineLog(
                (r.success ? 'OK' : 'Ошибка') + `\n${r.stdout || ''}\n${r.stderr || ''}`,
              );
            } catch (e) {
              setCombineLog(e.message);
            } finally {
              setCombining(false);
            }
          }}
        >
          {combining ? 'Объединение…' : 'Объединить HTML-графики (results_combiner)'}
        </button>
        {combineLog && (
          <pre className="log-box" style={{ marginTop: '0.5rem' }}>
            {combineLog}
          </pre>
        )}
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="grid-2">
        <div className="card">
          <h3>Прогоны</h3>
          {runs.length === 0 ? (
            <p style={{ color: 'var(--text-muted)' }}>Пока нет результатов. Запустите симуляцию.</p>
          ) : (
            <ul className="run-list">
              {runs.map((r) => (
                <li key={r.id}>
                  <Link
                    to={`/results/${encodeURIComponent(r.id)}`}
                    className={runId === r.id ? 'active' : ''}
                  >
                    <span className="run-name">{r.name}</span>
                    {r.temperature != null && (
                      <span className="run-meta">{r.temperature} K</span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card">
          <h3>Детали</h3>
          {!runId && <p style={{ color: 'var(--text-muted)' }}>Выберите прогон слева.</p>}
          {loading && <p>Загрузка…</p>}
          {detail && (
            <>
              <p>
                <strong>{detail.name}</strong>
              </p>
              <CopyPath path={detail.dirPath} />
              <ManifestDigest manifest={detail.manifest} />
              <div className="btn-row" style={{ marginTop: '0.75rem', flexWrap: 'wrap' }}>
                {htmlName && (
                  <>
                    <a
                      className="btn"
                      href={api.resultHtmlUrl(detail.id)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Открыть HTML-отчёт
                    </a>
                    <a
                      className="btn"
                      href={api.resultDownloadUrl(detail.id, htmlName)}
                      download
                    >
                      Скачать HTML
                    </a>
                  </>
                )}
                {xlsxName && (
                  <a className="btn" href={api.resultDownloadUrl(detail.id, xlsxName)} download>
                    Скачать Excel ({xlsxName})
                  </a>
                )}
                {activeTable?.data?.length > 0 && (
                  <>
                    <a
                      className="btn"
                      href={api.resultTableCsvUrl(detail.id, tableSheet)}
                      download
                    >
                      Экспорт таблицы (CSV)
                    </a>
                    <a
                      className="btn btn-primary"
                      href={api.resultTableXlsxUrl(
                        detail.id,
                        detail.xlsx?.sheets?.length > 1 ? undefined : tableSheet,
                      )}
                      download
                    >
                      Скачать Excel
                    </a>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {detail?.charts?.length > 0 && (
        <section style={{ marginTop: '1rem' }}>
          <h2 style={{ fontSize: '1.1rem', marginBottom: '1rem' }}>Графики (из Excel)</h2>
          <div className="charts-grid">
            {detail.charts.map((c) => (
              <ChartBlock key={c.title} chart={c} />
            ))}
          </div>
        </section>
      )}

      {detail?.htmlFile && (
        <section className="card" style={{ marginTop: '1rem' }}>
          <h3>Отчёт Go (ECharts)</h3>
          <iframe
            title="Simulation HTML report"
            src={api.resultHtmlUrl(detail.id)}
            className="result-iframe"
          />
        </section>
      )}

      {activeTable?.data?.length > 0 && (
        <section className="card" style={{ marginTop: '1rem' }}>
          <div className="results-table-head">
            <h3>Таблица Excel</h3>
            {detail.xlsx?.sheetNames?.length > 1 && (
              <div className="field field-compact">
                <label>Лист</label>
                <select
                  className="ui-select"
                  value={tableSheet ?? ''}
                  onChange={(e) => setTableSheet(e.target.value)}
                >
                  {detail.xlsx.sheetNames.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  {activeTable.headers.map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {activeTable.data.slice(0, 200).map((row, i) => (
                  <tr key={i}>
                    {activeTable.headers.map((h) => (
                      <td key={h}>
                        {row[h] != null && row[h] !== ''
                          ? formatTableCellValue(row[h])
                          : '—'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {activeTable.data.length > 200 && (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              Показаны первые 200 строк из {activeTable.data.length}.
            </p>
          )}
        </section>
      )}
    </>
  );
}