import { convergence } from "./validation.js";
import { validateCurve, endurance } from "./experiments.js";
import { copyEngine, settleBoost } from "./dyno.js";
import { layouts } from "./layout.js";
import { peakStress } from "./stress.js";

const cases = [
  ["Baseline", {}],
  ["Hot intake", { intakeTemp: 60 }],
  ["Altitude", { ambientPressure: 78 }],
  ["Fuel cut", { fuelEnabled: 0 }],
  ["Oil leak", { oilLeak: 4 }],
  ["Bearing wear", { bearingFault: 85 }],
  ["Cooling fault", { pumpSpeed: 0, radiatorFault: 100, coolantLoss: 85 }],
  ["Ring leakage", { ringWear: 90 }],
];
function bench(seed, settings) {
  const r = copyEngine(seed, { mode: "governed", ...settings });
  if (r.stopped) throw Error("Reset the damaged engine before analysis.");
  return r;
}
function measure(r, label, initialLeak = 0) {
  const m = r.total,
    p = r.config,
    s = r.snapshot();
  return {
    label,
    model: p.model,
    rpm: p.rpm,
    throttle_pct: p.throttle,
    timing_deg: p.model === "D4" ? p.dieselAdvance : p.spark,
    afr_target: p.afr,
    torque_Nm: s.assembly.metrics.torque,
    power_kW: s.assembly.metrics.power / 1000,
    efficiency_pct: s.assembly.metrics.efficiency * 100,
    fuel_L_h: s.assembly.metrics.fuelLitresPerHour,
    peak_bar: r.stopped
      ? null
      : Math.max(...r.maps.map((c) => c.metrics.peakPressure)) / 1e5,
    peak_K: r.stopped
      ? null
      : Math.max(...r.maps.map((c) => c.metrics.peakTemperature)),
    rod_MPa: r.stopped ? null : peakStress(r.maps),
    knock: r.stopped ? null : r.worstKnock,
    bsfc_g_kWh: r.stopped ? null : m.bsfc,
    oil_bar: s.oil.pressure / 1e5,
    co_g_s: s.assembly.metrics.coGps,
    hc_g_s: s.assembly.metrics.hcGps,
    flex_um: r.stopped ? null : s.loads.flexMicrons,
    bearing_C: s.thermal.bearing - 273.15,
    oil_cav_pct: s.oil.cavitation * 100,
    leaked_mL: (s.oil.leakedLitres - initialLeak) * 1000,
    head_C: r.thermal.head - 273.15,
    coolant_C: r.thermal.coolant - 273.15,
    elapsed_s: r.time,
    status: r.stopped ? r.reason : "Complete",
  };
}
function axis(center, step, min, max) {
  const start = Math.min(max - 4 * step, Math.max(min, center - 2 * step));
  return Array.from({ length: 5 }, (_, i) => +(start + i * step).toFixed(2));
}
export function analyse(seed, o, progress = () => {}) {
  if (o.study === "convergence") return convergence(seed, o, progress);
  if (o.study === "validate") return validateCurve(seed, o, progress);
  if (o.study === "endurance") return endurance(seed, o, progress);
  const p = seed.config,
    rows = [];
  const point = { rpm: o.rpm, throttle: o.throttle };
  const push = (row, n) => {
    rows.push(row);
    progress(rows.length, n);
  };
  if (o.study === "compare") {
    if (!Object.hasOwn(layouts, o.reference))
      throw Error("Select a reference engine.");
    const a = bench(seed, point),
      b = bench(
        { config: { model: o.reference, fidelity: p.fidelity } },
        point,
      );
    for (const throttle of [100, 80, 60, 40, 20])
      for (let rpm = 1000; rpm <= 6000; rpm += 625)
        for (const engine of [a, b]) {
          engine.configure({ rpm, throttle });
          settleBoost(engine);
          push(measure(engine, engine === a ? "Configured" : "Factory"), 90);
        }
    return { rows };
  }
  if (o.study === "scenarios") {
    for (const [name, changes] of cases) {
      const r = bench(seed, { ...point, ...changes });
      const leak = r.oil.leakedLitres;
      settleBoost(r);
      r.advance(2);
      if (!r.stopped) r.rebuild();
      push(
        {
          ...measure(r, name, leak),
          inputs: Object.entries(changes)
            .map(([k, v]) => k + "=" + v)
            .join(" "),
        },
        cases.length,
      );
    }
    return { rows };
  }
  if (
    o.study !== "tune" ||
    !["torque_Nm", "efficiency_pct"].includes(o.objective)
  )
    throw Error("Unknown study or objective.");
  const r = bench(seed, point),
    diesel = p.model === "D4",
    key = diesel ? "dieselAdvance" : "spark";
  const timings = diesel ? axis(p[key], 3, 8, 32) : axis(p[key], 4, 0, 45);
  const mixtures = axis(p.afr, 1, 10, 20).reverse();
  settleBoost(r);
  const baseline = measure(r, "Baseline");
  let best = null;
  for (const afr of mixtures)
    for (const timing of timings) {
      r.configure({ afr, [key]: timing });
      settleBoost(r);
      const row = measure(r, "Candidate");
      row.status = r.loads.contacts.length
        ? "Valve contact"
        : row.knock >= 1
          ? "Knock"
          : row.peak_bar > o.limit
            ? "Pressure"
            : row.power_kW <= 0
              ? "No output"
              : "Eligible";
      if (
        row.status === "Eligible" &&
        (!best || row[o.objective] > best[o.objective])
      )
        best = row;
      push(row, 25);
    }
  if (best) best.label = "Best";
  return {
    rows,
    baseline,
    best: best ? { afr: best.afr_target, [key]: best.timing_deg } : null,
  };
}
