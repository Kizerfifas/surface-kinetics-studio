/**
 * Sensible axis tick labels for very small/large simulation times and densities.
 */

export function formatAxisNumber(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value ?? '');
  const abs = Math.abs(n);
  if (abs === 0) return '0';
  if (abs >= 1e4 || abs < 1e-3) return n.toExponential(2).replace('+', '');
  if (abs >= 100) return n.toFixed(0);
  if (abs >= 1) return n.toFixed(2).replace(/\.?0+$/, '');
  return n.toPrecision(3).replace(/\.?0+$/, '');
}

/** ECharts axisLabel formatter factory. */
export function echartsAxisFormatter() {
  return (val) => formatAxisNumber(val);
}

/**
 * @param {number[]} values
 * @param {number} [targetTicks=6]
 */
export function pickAxisTicks(values, targetTicks = 6) {
  if (!values?.length) return { min: 0, max: 1 };
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (min === max) {
    const pad = min === 0 ? 1 : Math.abs(min) * 0.1;
    min -= pad;
    max += pad;
  }
  return { min, max, splitNumber: targetTicks };
}