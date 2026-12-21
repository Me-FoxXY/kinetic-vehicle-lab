import { energyReference } from "./calibration.js";
import { dynoReference, testEngine, roadLoad } from "./reference80.js";
import { validateCurve } from "./experiments.js";
import { Vehicle } from "./vehicle.js";
import { startTrial } from "./course.js";

// Speed (mph), stopping distance (ft). Ezekiel (1930), R datasets::cars.
// Preserve source order and repeated speeds. See docs/phase70.md for provenance.
export const stops = [
  [4, 2],
  [4, 10],
  [7, 4],
  [7, 22],
  [8, 16],
  [9, 10],
  [10, 18],
  [10, 26],
  [10, 34],
  [11, 17],
  [11, 28],
  [12, 14],
  [12, 20],
  [12, 24],
  [12, 28],
  [13, 26],
  [13, 34],
  [13, 34],
  [13, 46],
  [14, 26],
  [14, 36],
  [14, 60],
  [14, 80],
  [15, 20],
  [15, 26],
  [15, 54],
  [16, 32],
  [16, 40],
  [17, 32],
  [17, 40],
  [17, 50],
  [18, 42],
  [18, 56],
  [18, 76],
  [18, 84],
  [19, 36],
  [19, 46],
  [19, 68],
  [20, 32],
  [20, 48],
  [20, 52],
  [20, 56],
  [20, 64],
  [22, 66],
  [23, 54],
  [24, 70],
  [24, 92],
  [24, 93],
  [24, 120],
  [25, 85],
].map(([v, d]) => [v * 1.609344, d * 0.3048]);
export function stopCSV(text) {
  const [header, ...lines] = text.trim().split(/\r?\n/);
  if (
    header.trim() !== "speed_kmh,distance_m" ||
    lines.length < 6 ||
    lines.length > 60
  )
    throw Error("Use speed_kmh,distance_m and 6–60 numeric data rows.");
  return lines.map((line) => {
    const [v, d, ...extra] = line.split(",").map(Number);
    if (extra.length || !(v >= 5 && v <= 160 && d > 0 && d <= 600))
      throw Error("Expected 5–160 km/h and a positive distance up to 600 m.");
    return [v, d];
  });
}
// d=t*v+k*v². Constrain reaction delay to non-negative values.
export function stoppingFit(points) {
  let a = 0,
    b = 0,
    c = 0,
    f = 0,
    g = 0;
  for (const [speed, d] of points) {
    const v = speed / 3.6;
    a += v * v;
    b += v ** 3;
    c += v ** 4;
    f += v * d;
    g += v * v * d;
  }
  const det = a * c - b * b;
  if (det <= a * c * 1e-10)
    throw Error("Include several speeds among odd-numbered fit rows.");
  const delay = Math.max(0, (c * f - b * g) / det);
  const k = (g - delay * b) / c;
  if (!(k > 0)) throw Error("Distances must increase consistently with speed.");
  return { delay, k, deceleration: 1 / (2 * k) };
}
function uncertainty(errors) {
  const rmse = (arr) =>
    Math.sqrt(arr.reduce((s, e) => s + e * e, 0) / arr.length);
  let state = 197;
  const bootstrap = Array.from({ length: 1000 }, () =>
    rmse(
      errors.map(() => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return errors[Math.floor((state / 2 ** 32) * errors.length)];
      }),
    ),
  ).sort((a, b) => a - b);
  return {
    rmse: rmse(errors),
    lower: bootstrap[24],
    upper: bootstrap[974],
    bias: errors.reduce((a, b) => a + b, 0) / errors.length,
  };
}
export function evidence({ type, csv, seed, road }, progress = () => {}) {
  let rows, fit, source, unit, xunit;
  if (type === "load") {
    const result = roadLoad(road);
    rows = result.rows;
    fit =
      "Effective drag area " +
      result.area.toFixed(3) +
      " m² · level, still air · calibrated against target coefficients";
    source = "US EPA · 2024 Camry road load";
    unit = "N";
    xunit = "km/h";
  } else if (type === "energy") {
    rows = energyReference(progress);
    source = "US EPA · Toyota high load · energy calibration";
    fit =
      "Seven fit speeds · fuel delivery and inferred indicated efficiency. Report only. Check torques and fuel rates are excluded from the fit.";
    unit = "N·m";
    xunit = "rpm";
  } else if (type === "toyota") {
    rows = dynoReference(progress);
    source = "US EPA · 2018 Toyota 2.5 L · high load";
    fit = "Charge by speed · 7 calibration points · 65–125% limits";
    unit = "N·m";
    xunit = "rpm";
  } else if (type === "engine") {
    const curve = validateCurve(seed, { csv }, progress);
    rows = curve.rows.map((r) => ({
      input: r.rpm,
      measured: r.measured_Nm,
      baseline: r.before_Nm,
      predicted: r.fitted_Nm,
      residual: r.error_Nm,
      set: r.set,
    }));
    fit = csv ? "Charge " + curve.scale + "%" : "GX200 factory fit";
    source = csv ? "Imported full-load curve" : "Honda GX200 · chart readings";
    unit = "N·m";
    xunit = "rpm";
  } else {
    const points = csv ? stopCSV(csv) : stops;
    const { delay, k, deceleration } = stoppingFit(
      points.filter((_, i) => !(i % 2)),
    );
    fit =
      "Delay " +
      delay.toFixed(3) +
      " s · effective deceleration " +
      deceleration.toFixed(2) +
      " m/s²";
    source = csv
      ? "Imported stopping distances"
      : "R cars · historical observations";
    unit = "m";
    xunit = "km/h";
    const cache = new Map();
    rows = points.map(([input, measured], i) => {
      if (!cache.has(input)) {
        // Neutral stop, no motive torque. Preserve tyre, brake and chassis settings.
        const v = new Vehicle(seed, {
          ...road,
          course: "Bench",
          grade: 0,
          bank: 0,
          headwind: 0,
          crosswind: 0,
          testSpeed: input,
        });
        v.engine.stop("Coasting");
        startTrial(v, "Brake");
        v.advance(30);
        if (v.trial.timeout)
          throw Error("Braking timed out. Review the vehicle setup.");
        cache.set(input, v.trial.distance);
      }
      const speed = input / 3.6,
        predicted = delay * speed + k * speed ** 2;
      progress(i + 1, points.length);
      return {
        input,
        measured,
        baseline: cache.get(input),
        predicted,
        residual: predicted - measured,
        set: i % 2 ? "Check" : "Fit",
      };
    });
  }
  const check = rows.filter((r) => r.set === "Check");
  return {
    source,
    reference: type,
    referenceEngine: ["energy", "toyota"].includes(type)
      ? testEngine
      : undefined,
    checkCount: check.length,
    mae: check.reduce((n, r) => n + Math.abs(r.residual), 0) / check.length,
    maxError: Math.max(...check.map((r) => Math.abs(r.residual))),
    fit,
    unit,
    xunit,
    rows,
    baseline: uncertainty(check.map((r) => r.baseline - r.measured)),
    ...uncertainty(check.map((r) => r.residual)),
  };
}
