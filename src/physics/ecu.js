import { pressureCircuit } from "./network.js";
export const speeds = [1000, 2250, 3500, 4750, 6000],
  loads = [0, 25, 50, 75, 100];
export const tables = {
  fuelMap: ["Fuel trim · %", 25],
  timingMap: ["Timing trim · °", 12],
  boostMap: ["Boost trim · kPa", 80],
};
const bound = (x, a, b) => Math.min(b, Math.max(a, x));
export function normalizeTables(p) {
  for (const [key, [, limit]] of Object.entries(tables)) {
    const input = p[key];
    if (!input) {
      p[key] = null;
      continue;
    }
    p[key] = Array.from({ length: 25 }, (_, i) =>
      Number.isFinite(input[i]) ? bound(input[i], -limit, limit) : 0,
    );
  }
}
export function weights(rpm, pedal) {
  const x = bound((rpm - 1000) / 1250, 0, 4),
    y = bound(pedal / 25, 0, 4);
  const c = Math.min(3, Math.floor(x)),
    r = Math.min(3, Math.floor(y)),
    i = r * 5 + c;
  const u = x - c,
    v = y - r;
  return [
    [i, (1 - u) * (1 - v)],
    [i + 1, u * (1 - v)],
    [i + 5, (1 - u) * v],
    [i + 6, u * v],
  ];
}
export function readTable(map, rpm, pedal) {
  return map ? weights(rpm, pedal).reduce((v, [i, w]) => v + w * map[i], 0) : 0;
}
export function resetFeedback() {
  return {
    trim: 0,
    retard: 0,
    boostTrim: 0,
    lambda: null,
    pressure: 0,
    knock: 0,
  };
}
// Update from the previous completed charge calculation. Never advance on render or inspection.
export function feedback(run, dt) {
  const p = run.config,
    f = run.feedback;
  const alpha = 1 - Math.exp(-dt / 0.09);
  const raw =
    run.total.fuelKgPerSecond > 0
      ? run.total.airKgPerSecond /
        run.total.fuelKgPerSecond /
        (p.model === "D4" ? 14.5 : 14.7)
      : null;
  const measured = raw === null ? null : raw * (1 + p.o2Bias / 100);
  f.lambda =
    measured === null
      ? null
      : (f.lambda ?? measured) + alpha * (measured - (f.lambda ?? measured));
  f.knock += alpha * (run.worstKnock - f.knock);
  const input = pressureCircuit(run.spool, p.loom);
  f.pressure +=
    alpha *
    (Math.max(0, (input.measured ?? run.spool) + p.pressureBias) - f.pressure);
  if (!p.ecu || !p.feedbackEnabled || run.stopped || run.rpm < 600) return;
  if (p.model !== "D4" && f.lambda !== null && !run.limiter) {
    const error = f.lambda - p.lambdaTarget;
    f.trim = bound(f.trim + dt * 85 * error, -20, 20);
  }
  f.retard = bound(f.retard + dt * (f.knock > 0.85 ? 24 : -3), 0, 12);
  if (!input.valid) {
    f.boostTrim = 0;
    return;
  }
  const error = run.systems.request - f.pressure;
  f.boostTrim =
    p.induction === "turbo" && run.systems.request > 0
      ? bound(f.boostTrim + dt * (error * 1.6 - 0.5 * f.boostTrim), -25, 25)
      : 0;
}
