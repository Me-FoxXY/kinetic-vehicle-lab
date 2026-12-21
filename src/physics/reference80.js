import { EngineRun } from "./runtime.js";
import { parseCurve } from "./experiments.js";

// EPA NVFEL Toyota A25A-FKS Tier 2, version 2020-07, High Load Final.
// Mean speed and torque per nearest 10 rpm bin. See docs/phase80.md.
export const toyota = `rpm,torque_Nm
1003,159.064
1153,174.562
1326,183.167
1498,195.28
1728,197.731
2017,214.815
2535,224.455
2996,217.369
3571,226.072
4032,230.885
4493,234.541
4954,234.903
5415,232.194
5760,228.246`;

export const testEngine = {
  model: "I4",
  bore: 87.5,
  stroke: 103.4,
  compression: 13,
  rod: 160,
  ambientPressure: 98.4,
  ambientTemp: 26,
  throttle: 100,
  transient: 1,
  variation: 0,
  delivery: "direct",
  directAdvance: 150,
  injectorFlow: 650,
  octane: 95,
};

// EPA 2024 Camry test JTYX10046635, columns BC:BE in lbf, mph.
export const targetN = (mph) =>
  (24.843 + 0.40298 * mph + 0.015068 * mph ** 2) * 4.4482216152605;
export function roadLoad(road) {
  const samples = Array.from({ length: 11 }, (_, i) => {
    const mph = 10 + i * 5,
      input = mph * 1.609344;
    const q = 0.5 * 1.225 * (293.15 / (road.air + 273.15)) * (input / 3.6) ** 2;
    const resistance = road.mass * 9.80665 * road.rolling;
    const measured = targetN(mph);
    return {
      q,
      input,
      resistance,
      measured,
      baseline: resistance + q * road.drag * road.area,
      set: i % 2 ? "Check" : "Fit",
    };
  });
  const fit = samples.filter((r) => r.set === "Fit");
  const area = Math.max(
    0,
    fit.reduce((sum, r) => sum + r.q * (r.measured - r.resistance), 0) /
      fit.reduce((sum, r) => sum + r.q ** 2, 0),
  );
  return {
    area,
    rows: samples.map(({ q, input, resistance, measured, baseline, set }) => {
      const predicted = resistance + area * q;
      return {
        input,
        measured,
        baseline,
        set,
        predicted,
        residual: predicted - measured,
      };
    }),
  };
}

// Mean operating inputs by speed group. Spark in crank degrees BTDC,
// inlet °C, lambda, GDI MPa, MAP kPa, metered g/s, coolant °C.
export const operatingPoints = new Map([
  [1003, [2.974, 34.499, 0.886, 18.43, 97.058, 1.246, 83.261]],
  [1153, [-1.636, 34.136, 0.851, 19.112, 96.98, 1.699, 87.895]],
  [1326, [-1.866, 33.805, 0.783, 20.013, 96.828, 2.201, 86.959]],
  [1498, [-1.14, 33.716, 0.871, 20.004, 95.497, 2.237, 91.938]],
  [1728, [-1.085, 33.265, 0.736, 20.051, 96.416, 3.364, 85.033]],
  [2017, [2.103, 32.699, 0.824, 19.989, 96.69, 3.437, 86.524]],
  [2535, [2.669, 31.939, 0.86, 20.013, 96.619, 4.22, 88.057]],
  [2996, [6.996, 32.377, 0.88, 19.972, 96.695, 4.641, 85.983]],
  [3571, [5.848, 32.441, 0.869, 19.943, 96.562, 5.843, 91.945]],
  [4032, [5.796, 32.554, 0.856, 19.881, 96.378, 6.966, 89.11]],
  [4493, [6.122, 33.208, 0.861, 19.88, 95.981, 7.884, 89.866]],
  [4954, [6.753, 34.073, 0.867, 19.887, 96.068, 8.736, 91.936]],
  [5415, [7.443, 35.266, 0.86, 19.931, 95.937, 9.615, 92.861]],
  [5760, [9.092, 36.188, 0.851, 19.929, 94.872, 10.178, 86.61]],
]);

export function testConditions(rpm) {
  const [spark, intakeTemp, lambda, rail, , , coolant] =
    operatingPoints.get(rpm);
  return {
    spark: Math.max(0, spark),
    intakeTemp,
    afr: lambda * 14.7,
    rail: rail * 10,
    coolant,
  };
}

// The seven check torques never enter the optimizer. Search a bounded
// charge grid at alternating speeds. Interpolate in speed, hold at ends.
export function dynoReference(progress) {
  const points = parseCurve(toyota);
  const r = new EngineRun(testEngine);
  const predict = (rpm, chargeScale) => {
    r.configure({ ...testConditions(rpm), rpm, chargeScale });
    return r.total.torque;
  };
  const anchors = [];
  for (let i = 0; i < points.length; i += 2) {
    const [rpm, target] = points[i];
    let scale = 100,
      best = Infinity;
    for (let candidate = 65; candidate <= 125; candidate += 5) {
      const error = Math.abs(predict(rpm, candidate) - target);
      if (error < best) {
        best = error;
        scale = candidate;
      }
    }
    anchors.push({ rpm, scale });
    progress(anchors.length, Math.ceil(points.length / 2));
  }
  return points.map(([input, measured], i) => {
    const a = anchors[Math.floor(i / 2)],
      b = anchors[Math.ceil(i / 2)] ?? a;
    const chargeScale =
      a === b
        ? a.scale
        : a.scale + ((b.scale - a.scale) * (input - a.rpm)) / (b.rpm - a.rpm);
    const baseline = predict(input, 100);
    const predicted = predict(input, chargeScale);
    const condition = operatingPoints.get(input);
    return {
      input,
      measured,
      baseline,
      predicted,
      residual: predicted - measured,
      settings: { ...testConditions(input), chargeScale },
      set: i % 2 ? "Check" : "Fit",
      measuredMAP_kPa: condition[4],
      predictedMAP_kPa: r.cycle.manifold / 1000,
      measuredFuel_g_s: condition[5],
      predictedFuel_g_s: r.total.fuelKgPerSecond * 1000,
    };
  });
}
