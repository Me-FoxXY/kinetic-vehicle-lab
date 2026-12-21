// A high-load, engine-specific surrogate. No check fuel or check torque
// enters the fit. Separate filling error from apparent indicated efficiency.
import { EngineRun } from "./runtime.js";
import {
  testEngine,
  testConditions,
  toyota,
  operatingPoints,
} from "./reference80.js";
import { parseCurve } from "./experiments.js";

export function energyReference(
  progress = () => {},
  points = parseCurve(toyota),
) {
  const run = new EngineRun(testEngine);
  const rows = points.map(([rpm, measured], i) => {
    run.configure({ ...testConditions(rpm), rpm });
    const m = run.total,
      omega = (rpm * Math.PI) / 30;
    const losses = m.frictionTorque + m.accessoryWatts / omega;
    const [, , , , map, fuel] = operatingPoints.get(rpm);
    progress(i + 1, points.length);
    return {
      input: rpm,
      measured,
      set: i % 2 ? "Check" : "Fit",
      baseline: m.torque,
      measuredMAP_kPa: map,
      predictedMAP_kPa: run.cycle.manifold / 1000,
      measuredFuel_g_s: fuel,
      rawFuel_g_s: m.fuelKgPerSecond * 1000,
      friction_Nm: m.frictionTorque,
      accessories_Nm: m.accessoryWatts / omega,
      indicated_Nm: m.indicatedTorque,
      losses,
      omega,
      rawIndicatedEfficiency: (m.indicatedTorque * omega) / m.fuelPower,
      heatRelease_W: m.releasedPower,
      air_g_s: m.airKgPerSecond * 1000,
    };
  });
  const lhv = run.config.fuelLhv * 1000; // J/g
  const anchors = rows
    .filter((r) => r.set === "Fit")
    .map((r) => ({
      rpm: r.input,
      fill: r.measuredFuel_g_s / r.rawFuel_g_s,
      efficiency:
        ((r.measured + r.losses) * r.omega) / (r.measuredFuel_g_s * lhv),
    }));
  return rows.map((r, i) => {
    const a = anchors[Math.floor(i / 2)],
      b = anchors[Math.ceil(i / 2)] ?? a;
    const blend = a === b ? 0 : (r.input - a.rpm) / (b.rpm - a.rpm);
    const interp = (k) => a[k] + blend * (b[k] - a[k]);
    const filling = interp("fill"),
      efficiency = interp("efficiency");
    const predictedFuel_g_s = r.rawFuel_g_s * filling;
    const predicted =
      (predictedFuel_g_s * lhv * efficiency) / r.omega - r.losses;
    return {
      ...r,
      predictedFuel_g_s,
      filling,
      efficiency,
      predicted,
      residual: predicted - r.measured,
    };
  });
}
