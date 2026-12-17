import { solveCycle } from "./engine.js";
import { copyEngine, settleBoost } from "./dyno.js";

// Reintegrate p dV from the exported samples independently of the solver's
// accumulated work. Report closed-charge heat balance separately.
export function integrateLoop(samples) {
  let work = 0;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1],
      b = samples[i];
    work += (a.pressure + b.pressure) * 0.5 * (b.volume - a.volume);
  }
  return work;
}

export function convergence(seed, { rpm, throttle }, progress) {
  if (!(rpm >= 600 && rpm <= 6000 && throttle >= 0 && throttle <= 100))
    throw Error("Choose 600–6000 RPM and 0–100% throttle.");
  const run = copyEngine(seed, {
    mode: "governed",
    fidelity: "engineering",
    rpm,
    throttle,
  });
  if (run.stopped)
    throw Error("Repair the engine before checking convergence.");
  settleBoost(run);
  const p = run.maps[0].p;
  const rows = [1, 0.5, 0.25].map((step, i) => {
    const cycle = solveCycle(p, run.thermal, run.oil, null, step);
    const m = cycle.metrics,
      loop = integrateLoop(cycle.samples);
    const row = {
      model: p.model,
      rpm,
      throttle_pct: throttle,
      step_deg: step,
      samples: cycle.samples.length,
      peak_bar: m.peakPressure / 1e5,
      work_J: loop,
      release_J: m.combustionHeat,
      wall_J: m.wallHeat,
      blowby_J: m.blowbyEnthalpy,
      closed_work_J: m.closedWork,
      delta_U_J: m.endU - m.startU,
      residual_mJ: 1000 * m.energyResidual,
      work_error_mJ: 1000 * (loop - m.work),
    };
    if (
      Object.values(row)
        .slice(1)
        .some((x) => !Number.isFinite(x))
    )
      throw Error("Non-finite cycle result. Check the engine settings.");
    progress(i + 1, 3);
    return row;
  });
  const fine = rows[2];
  for (const row of rows) {
    row.delta_work_J = row.work_J - fine.work_J;
    row.delta_peak_bar = row.peak_bar - fine.peak_bar;
  }
  const maxResidual = Math.max(...rows.map((r) => Math.abs(r.residual_mJ)));
  return {
    rows,
    initialConfig: run.config,
    summary: `${p.model} · Chamber 1 · 0.5° vs 0.25° · Δwork ${rows[1].delta_work_J.toFixed(3)} J · Δpeak ${rows[1].delta_peak_bar.toFixed(3)} bar · max |residual| ${maxResidual.toExponential(2)} mJ`,
  };
}
