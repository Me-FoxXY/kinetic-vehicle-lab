import { copyEngine, settleBoost } from "./dyno.js";
import { Vehicle } from "./vehicle.js";
import { startTrial } from "./course.js";

const axis = (x, step, min, max) => [
  ...new Set([x, Math.max(min, x - step), Math.min(max, x + step)]),
];
const speeds = [1800, 3000, 4500];

function enginePoint(seed, patch, rpm) {
  const run = copyEngine(seed, {
    ...patch,
    mode: "governed",
    rpm,
    throttle: 80,
  });
  if (run.stopped) throw Error("Reset the engine before starting a study.");
  settleBoost(run);
  return {
    rpm,
    torque: run.total.torque,
    efficiency: 100 * run.total.efficiency,
    pressure: Math.max(...run.maps.map((m) => m.metrics.peakPressure)) / 1e5,
    knock: run.worstKnock,
    contact: run.loads.contacts.length > 0,
  };
}
function engineTest({ seed, limit, goal }, patch) {
  const points = speeds.map((rpm) => enginePoint(seed, patch, rpm));
  const pressure = Math.max(...points.map((t) => t.pressure));
  const knock = Math.max(...points.map((t) => t.knock));
  const score = points.reduce((n, t) => n + t[goal], 0) / points.length;
  const reason = points.some((t) => t.contact)
    ? "Valve contact"
    : points.some((t) => !(t.torque > 0))
      ? "No output"
      : knock >= 1
        ? "Knock"
        : pressure > limit
          ? "Pressure"
          : "";
  return { patch, score, pressure, knock, reason, points };
}
function stopTest({ seed, road }, patch) {
  const car = new Vehicle(seed, {
    ...road,
    ...patch,
    course: "Bench",
    grade: 0,
    bank: 0,
    headwind: 0,
    crosswind: 0,
    abs: true,
    gear: 0,
    throttle: 0,
  });
  car.engine.stop("Coasting");
  startTrial(car, "Brake");
  car.advance(30);
  const { distance, peakYaw, timeout, complete, elapsed } = car.trial;
  return {
    patch,
    score: distance,
    elapsed,
    peakYaw,
    reason: timeout || !complete ? "Timeout" : car.rollover ? "Rollover" : "",
  };
}
export function optimize(data, progress = () => {}) {
  const { goal, seed, road, limit } = data;
  const stop = goal === "distance";
  if (
    !stop &&
    (!["torque", "efficiency"].includes(goal) ||
      !Number.isFinite(limit) ||
      limit < 1 ||
      limit > 300)
  )
    throw Error("Choose a study and a pressure limit between 1 and 300 bar.");
  const p = seed.config;
  const [x, y] = stop
    ? [
        ["bias", axis(road.bias, 6, 40, 80)],
        ["absSlip", axis(road.absSlip, 5, 5, 30)],
      ]
    : p.model === "D4"
      ? [
          ["dieselAdvance", axis(p.dieselAdvance, 3, 8, 32)],
          ["rail", axis(p.rail, 200, 400, 1800)],
        ]
      : [
          ["spark", axis(p.spark, 4, 0, 45)],
          ["afr", axis(p.afr, 1, 10, 20)],
        ];
  const rows = [];
  for (const a of x[1])
    for (const b of y[1]) {
      const patch = { [x[0]]: a, [y[0]]: b };
      const row = stop ? stopTest(data, patch) : engineTest(data, patch);
      if (!Number.isFinite(row.score)) row.reason = "Invalid output";
      rows.push({ ...row, baseline: !rows.length });
      progress(rows.length, x[1].length * y[1].length);
    }
  const baseline = rows[0];
  rows.sort(
    (a, b) =>
      Number(!!a.reason) - Number(!!b.reason) ||
      (stop ? 1 : -1) * (a.score - b.score),
  );
  const best = rows.find((r) => !r.reason) ?? null;
  const conditions = stop
    ? {
        testSpeed: road.testSpeed,
        course: "Bench",
        grade: 0,
        bank: 0,
        headwind: 0,
        crosswind: 0,
        abs: true,
        gear: 0,
        throttle: 0,
        brake: 85,
      }
    : { rpm: speeds, throttle: 80, limit, knockBelow: 1 };
  return { goal, conditions, rows, baseline, best };
}
