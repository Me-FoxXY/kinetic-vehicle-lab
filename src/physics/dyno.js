import { EngineRun } from "./runtime.js";

// Independent copies keep the bench, sweep and road test from advancing each other.
export function copyEngine(seed = {}, config = {}) {
  if (seed.workshop?.removed?.length)
    throw Error("Complete the assembly first.");
  const r = new EngineRun({ ...seed.config, ...config });
  if (seed.systems?.feedback) r.feedback = { ...seed.systems.feedback };
  if (seed.condition) r.condition = structuredClone(seed.condition);
  if (seed.thermal) r.thermal = { ...seed.thermal };
  if (seed.oil) r.oil = { ...seed.oil };
  for (const key of ["damage", "wear", "age"])
    r[key] = Math.max(r[key], seed[key] ?? 0);
  r.steady = config.mode === "governed";
  r.fuseHeat = seed.systems?.fuseHeat ?? 0;
  r.fuseOpen = seed.systems?.fuseOpen ?? false;
  r.soc = seed.systems?.soc ?? r.soc;
  r.lostCoolant = seed.systems?.lostCoolant ?? 0;
  if (seed.catalyst) r.catalyst = { ...seed.catalyst };
  if (seed.rail) r.railBar = seed.rail.bar;
  r.externalCoolant = seed.cooling?.externalLitres ?? 0;
  r.ventedCoolant = seed.systems?.ventedCoolant ?? 0;
  if (r.damage >= 1) r.stop();
  else r.rebuild();
  return r;
}
export function settleBoost(r) {
  if (r.config.induction === "turbo") {
    for (let pass = 0; pass < 3; pass++) {
      const prev = r.systems.boost;
      r.rebuild();
      if (Math.abs(r.systems.boost - prev) < 0.05) break;
    }
  }
}
export const columns = [
  "rpm",
  "torque_Nm",
  "power_kW",
  "hp",
  "bsfc_g_kWh",
  "fuel_L_h",
  "efficiency_pct",
  "peak_bar",
  "knock_index",
  "bmep_bar",
  "boost_kPa",
  "charge_C",
  "accessories_W",
];
export function* sweep(seed, options = {}) {
  const { start = 1000, end = 6000, step = 250, throttle = 100 } = options;
  if (!(
    start >= 600 &&
    end <= 6000 &&
    start < end &&
    step >= 50 &&
    step <= 1000
  ))
    throw Error("Choose an increasing RPM range between 600 and 6,000.");
  const r = copyEngine(seed, { mode: "governed", throttle, rpm: start });
  if (r.stopped)
    throw Error("Reset the damaged engine before running a sweep.");
  for (let rpm = start; ; rpm = Math.min(rpm + step, end)) {
    if (rpm !== start) r.configure({ rpm });
    settleBoost(r);
    const m = r.total;
    yield {
      rpm,
      torque_Nm: m.torque,
      power_kW: m.power / 1000,
      hp: m.horsepower,
      bsfc_g_kWh: m.bsfc,
      fuel_L_h: m.fuelLitresPerHour,
      efficiency_pct: m.efficiency * 100,
      peak_bar: Math.max(...r.maps.map((c) => c.metrics.peakPressure)) / 1e5,
      knock_index: r.worstKnock,
      bmep_bar: m.bmep / 1e5,
      boost_kPa: r.systems.boost,
      charge_C: r.systems.chargeTemp,
      accessories_W: m.accessoryWatts,
    };
    if (rpm === end) break;
  }
}
export function tableCSV(rows, keys = columns) {
  return [
    keys.join(","),
    ...rows.map((r) =>
      keys
        .map((k) => {
          const v = r[k];
          if (typeof v === "string") return '"' + v.replaceAll('"', '""') + '"';
          return Number.isFinite(v) ? v : "";
        })
        .join(","),
    ),
  ].join("\n");
}
