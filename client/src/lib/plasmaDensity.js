/** Derived plasma surface densities (does not change save semantics). */

const DEFAULT_REL_TOL = 0.02;

export function plasmaDensitySummary({ fDensity, sDensity, fi }, relTol = DEFAULT_REL_TOL) {
  const f = Number(fDensity);
  const s = Number(sDensity);
  const fraction = Number(fi);
  if ([f, s, fraction].some((x) => Number.isNaN(x))) {
    return { total: null, impliedS: null, impliedFi: null, mismatch: false };
  }
  const total = f + s;
  const impliedS = fraction * total;
  const impliedFi = total > 0 ? s / total : null;
  const rel =
    total > 0 && impliedS > 0 ? Math.abs(s - impliedS) / Math.max(impliedS, s) : Math.abs(s - impliedS);
  const mismatch = total > 0 && rel > relTol;
  return { total, impliedS, impliedFi, mismatch, relTol };
}