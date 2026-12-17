import { copyEngine, settleBoost } from "./dyno.js";
import { createOilState } from "./lubrication.js";
import { EngineRun } from "./runtime.js";

// Approximate readings from Honda's GX200 power curve, June 2022, page 6.
// The two published ratings used in the existing breathing fit are excluded
// from validation error. The last torque is derived from the power rating.
const gx = [
  [2000, 12.1],
  [2250, 12.35],
  [2500, 12.4],
  [2750, 12.4],
  [3000, 12.25],
  [3250, 12],
  [3500, 11.6],
  [3600, (4300 * 30) / (Math.PI * 3600)],
];
export function parseCurve(csv) {
  const lines = csv
    .trim()
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/);
  const header = lines
    .shift()
    .toLowerCase()
    .split(",")
    .map((s) => s.trim());
  const x = header.indexOf("rpm"),
    y = header.indexOf("torque_nm");
  if (x < 0 || y < 0 || lines.length < 4 || lines.length > 40)
    throw Error(
      "Use a CSV with rpm and torque_Nm columns and 4–40 full-throttle readings.",
    );
  const points = lines
    .map((line) => {
      const v = line.split(",").map((s) => s.trim());
      const rpm = Number(v[x]),
        torque = Number(v[y]);
      if (
        !v[x] ||
        !v[y] ||
        !(rpm >= 600 && rpm <= 6000 && torque > 0 && torque < 10000)
      )
        throw Error(
          "Expected 600–6000 RPM and positive torque below 10,000 N·m.",
        );
      return [rpm, torque];
    })
    .sort((a, b) => a[0] - b[0]);
  if (new Set(points.map((p) => p[0])).size !== points.length)
    throw Error("Use one reading per speed.");
  return points;
}
const rmse = (rows, key) =>
  Math.sqrt(
    rows.reduce((sum, r) => sum + (r[key] - r.measured_Nm) ** 2, 0) /
      rows.length,
  );
export function validateCurve(seed, o, progress = () => {}) {
  const custom = Boolean(o.csv);
  const points = custom ? parseCurve(o.csv) : gx;
  const r = custom
    ? copyEngine(seed, { mode: "governed", throttle: 100 })
    : new EngineRun({ model: "S1", throttle: 100 });
  if (r.stopped || r.loads.contacts.length)
    throw Error(
      "Resolve the engine failure or valve interference before calibration.",
    );
  const model = r.config.model;
  const rows = points.map(([rpm, measured_Nm], i) => ({
    rpm,
    model,
    throttle_pct: 100,
    measured_Nm,
    set: (custom ? i % 2 === 0 : rpm === 2500 || rpm === 3600)
      ? "Fit"
      : "Check",
  }));
  const predict = (row, scale, fit) => {
    r.configure({ rpm: row.rpm, chargeScale: scale, fit });
    settleBoost(r);
    return r.total.torque;
  };
  const start = r.config.chargeScale,
    fit = r.config.fit;
  const train = rows.filter((a) => a.set === "Fit"),
    check = rows.filter((a) => a.set === "Check");
  let scale = start,
    lowest = Infinity;
  if (custom) {
    // Coordinate search on training speeds only. Keep a bounded, single correction.
    const candidates = [...new Set([start, 65, 75, 85, 95, 105, 115, 125])];
    let done = 0;
    function trial(x) {
      const error = Math.sqrt(
        train.reduce(
          (sum, a) => sum + (predict(a, x, fit) - a.measured_Nm) ** 2,
          0,
        ) / train.length,
      );
      if (error < lowest) {
        scale = x;
        lowest = error;
      }
      progress(++done, candidates.length + 10);
    }
    for (const x of candidates) trial(x);
    const center = scale;
    for (let i = -5; i <= 5; i++)
      if (i) trial(Math.min(125, Math.max(65, center + i)));
  }
  for (const row of rows) {
    row.before_Nm = predict(row, start, custom ? fit : 0);
    row.fitted_Nm = predict(row, scale, fit);
    row.error_Nm = row.fitted_Nm - row.measured_Nm;
    row.charge_pct = scale;
  }
  const mae =
    check.reduce((sum, r) => sum + Math.abs(r.error_Nm), 0) / check.length;
  const bias = check.reduce((sum, r) => sum + r.error_Nm, 0) / check.length;
  const before = rmse(check, "before_Nm"),
    after = rmse(check, "fitted_Nm");
  const summary = `${custom ? model : "GX200"} · ${check.length} check speeds · RMSE ${before.toFixed(2)} → ${after.toFixed(2)} N·m · MAE ${mae.toFixed(2)} · Bias ${bias.toFixed(2)} N·m`;
  return {
    rows,
    before,
    after,
    mae,
    bias,
    custom,
    scale,
    summary,
    initialConfig: custom
      ? seed.config
      : new EngineRun({ model: "S1", throttle: 100 }).config,
    correction:
      custom && after < before && scale !== start
        ? { chargeScale: scale }
        : null,
  };
}

export function endurance(seed, o, progress = () => {}) {
  if (![15, 45, 90].includes(o.seconds)) throw Error("Choose a test duration.");
  const preset = {
    current: {},
    starvation: { oilCharge: 1.8, oilLeak: 4 },
    cooling: { pumpSpeed: 0, capPressure: 0, coolantLoss: 85 },
    timing: { timingSlip: 50 },
    pickup: { pickupRestriction: 95, drainRestriction: 85 },
  }[o.fault];
  if (!preset || (o.fault === "timing" && seed.config.period !== 720))
    throw Error("Choose a compatible fault.");
  const r = copyEngine(seed, {
    mode: "governed",
    rpm: o.rpm,
    throttle: o.throttle,
    ...preset,
  });
  if (r.stopped)
    throw Error("Reset or repair the engine before an endurance test.");
  if (o.fault === "starvation") r.oil = createOilState(preset.oilCharge);
  r.condition.events = [];
  r.rebuild();
  settleBoost(r);
  const initialOil = { ...r.oil },
    rows = [];
  const read = () => {
    const s = r.snapshot(),
      a = s.assembly.metrics;
    rows.push({
      model: s.config.model,
      elapsed_s: r.time,
      rpm: r.rpm,
      throttle_pct: r.config.throttle,
      oil_L: s.oil.sumpLitres + s.oil.circuitLitres,
      oil_bar: s.oil.pressure / 1e5,
      film_ratio: s.oil.filmRatio,
      friction_kW: a.frictionWatts / 1000,
      bearing_C: s.thermal.bearing - 273.15,
      coolant_C: s.thermal.coolant - 273.15,
      wear_pct: 100 * s.wear,
      bearing_damage_pct: 100 * s.condition.bearing,
      fatigue_pct: 100 * Math.max(...s.condition.fatigue),
      torque_Nm: a.torque,
      status: r.stopped ? (r.condition.failure?.reason ?? r.reason) : "Running",
    });
  };
  read();
  for (let i = 0; i < o.seconds * 2 && !r.stopped; i++) {
    r.advance(0.5);
    read();
    progress(i + 1, o.seconds * 2);
  }
  if (!r.stopped) rows.at(-1).status = "Completed";
  const summary = `${rows.at(-1).status} · ${r.time.toFixed(2)} s · ${o.rpm} RPM · ${o.throttle}% throttle`;
  return {
    rows,
    summary,
    events: r.condition.events,
    initialOil,
    initialConfig: r.config,
  };
}
