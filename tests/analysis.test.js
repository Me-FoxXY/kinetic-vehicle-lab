import test from "node:test";
import assert from "node:assert/strict";
import { EngineRun } from "../src/physics/runtime.js";
import { rodStress, peakStress } from "../src/physics/stress.js";
import { analyse } from "../src/physics/analysis.js";
import { exportStudy } from "../src/analysis-report.js";
import { exhaustWave } from "../src/engine-sound.js";
import { FrameBudget } from "../src/render-quality.js";
import { layouts } from "../src/physics/layout.js";
const point = { rpm: 2500, throttle: 80, objective: "torque_Nm", limit: 200 };
const seed = (model, extra = {}) =>
  new EngineRun({ model, ...extra }).snapshot();
test("Rod section converts N to MPa and subtracts piston inertia", () => {
  const c = {
    g: { area: 0.005, l: 0.15 },
    ambient: 100000,
    p: { recipMass: 500 },
  };
  const s = { acceleration: 2000, crankX: 0, pressure: 1100000 };
  assert.equal(rodStress(c, s), 20);
  assert.equal(rodStress(c, { ...s, pressure: 100000 }), -5);
  assert.ok(Math.abs(rodStress(c, { ...s, crankX: 0.09 }) - 25) < 1e-9);
});
test("All layouts deliver finite rod loads or an explicit rotary exclusion", () => {
  for (const model in layouts) {
    const r = new EngineRun({ model });
    const peak = peakStress(r.maps);
    for (const c of r.snapshot().assembly.cylinders)
      if (layouts[model].period === 1080) {
        assert.equal(peak, null);
        assert.equal(c.rodMPa, null);
      } else assert.ok(peak > 0 && peak >= Math.abs(c.rodMPa), model);
    r.stop();
    assert.ok(r.snapshot().assembly.cylinders.every((c) => !c.rodMPa));
  }
});
test("Operating map pairs equal speed and load with a factory engine", () => {
  const s = seed("I4", { fidelity: "educational" });
  const { rows } = analyse(s, { study: "compare", reference: "I4" });
  assert.equal(rows.length, 90);
  for (let i = 0; i < 90; i += 2) {
    const [a, b] = rows.slice(i, i + 2);
    assert.equal(a.rpm, b.rpm);
    assert.equal(a.throttle_pct, b.throttle_pct);
    assert.equal(a.power_kW, b.power_kW);
    assert.equal(a.rod_MPa, b.rod_MPa);
  }
});
test("Search respects constraints and uses injection advance for diesel", () => {
  for (const model of ["I4", "D4", "T2", "R1"]) {
    const s = seed(model);
    const options = {
      ...point,
      study: "tune",
      objective: model === "D4" ? "efficiency_pct" : "torque_Nm",
    };
    const { rows, best } = analyse(s, options);
    assert.equal(rows.length, 25);
    const winner = rows.find((r) => r.label === "Best");
    assert.ok(winner, model);
    assert.equal(
      best[model === "D4" ? "dieselAdvance" : "spark"],
      winner.timing_deg,
    );
    assert.ok(winner.peak_bar <= options.limit && winner.knock < 1);
    for (const row of rows.filter((r) => r.status === "Eligible"))
      assert.ok(row[options.objective] <= winner[options.objective]);
  }
  assert.equal(
    analyse(seed("I4"), { ...point, study: "tune", limit: 1 }).best,
    null,
  );
});
test("Fault runs preserve bench state and reports contain each case", () => {
  const s = seed("V6"),
    before = structuredClone(s),
    o = { ...point, study: "scenarios" };
  const r = analyse(s, o);
  assert.deepEqual(s, before);
  assert.equal(r.rows.length, 8);
  assert.ok(r.rows[4].leaked_mL > 0);
  assert.equal(r.rows[5].leaked_mL, 0);
  assert.equal(r.rows[3].fuel_L_h, 0);
  assert.ok(r.rows.every((row) => Math.abs(row.elapsed_s - 2) < 1e-6));
  const csv = exportStudy(s, o, r, false),
    html = exportStudy(s, o, r, true);
  assert.equal(csv.split("\n").length, 9);
  assert.ok(
    csv.includes("rod_MPa") &&
      html.includes("oilLeak=4") &&
      html.includes("thermal_K"),
  );
});
test("Refuse incomplete workshop assemblies", () => {
  const s = seed("V6");
  s.workshop.removed.push("Piston:1");
  assert.throws(() => analyse(s, { ...point, study: "scenarios" }), /assembly/);
});
test("Audio distinguishes bank firing order and missing pulses", () => {
  const a = exhaustWave(seed("V8")),
    b = exhaustWave(seed("V8F"));
  assert.notDeepEqual(a, b);
  assert.notDeepEqual(exhaustWave(seed("V8", { missCylinder: 1 })), a);
  assert.ok(
    exhaustWave(seed("V8", { fuelEnabled: 0 })).real.every((x) => x === 0),
  );
});
test("Frame budget requires sustained load, ignores idle time and respects fixed detail", () => {
  const b = new FrameBudget(2);
  let now = 0;
  const frames = (dt, n) => {
    while (n--) b.sample((now += dt));
  };
  frames(50, 21);
  assert.equal(b.ratio, 1.75);
  frames(50, 20);
  assert.equal(b.ratio, 1.55);
  frames(3000, 4);
  assert.equal(b.ratio, 1.55);
  frames(16, 320);
  assert.ok(b.ratio > 1.55);
  b.set("quality");
  frames(60, 100);
  assert.equal(b.ratio, 1.75);
  b.set("performance");
  frames(10, 800);
  assert.equal(b.ratio, 0.85);
});
