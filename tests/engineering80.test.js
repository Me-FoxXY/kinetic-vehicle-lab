import assert from "node:assert/strict";
import test from "node:test";
import { EngineRun } from "../src/physics/runtime.js";
import { Vehicle, defaultsRoad } from "../src/physics/vehicle.js";
import { solveCycle } from "../src/physics/engine.js";
import { evidence } from "../src/physics/evidence.js";
import { roadSound } from "../src/engine-sound.js";
import { targetN } from "../src/physics/reference80.js";

test("Kernel extinction leaves injected fuel, zero combustion heat and a closed energy balance", () => {
  const base = { model: "I4", rpm: 2200, transient: 1 };
  const weak = solveCycle({ ...base, sparkEnergy: 1 }),
    healthy = solveCycle(base);
  assert.ok(weak.combustion.kernelFailed && weak.fuel > 0);
  assert.equal(weak.combustion.heat, 0);
  assert.ok(healthy.combustion.heat > 0);
  assert.ok(healthy.metrics.fmep > weak.metrics.fmep);
  assert.ok(healthy.samples.some((s) => s.heatFlux > 1e5));
  assert.ok(Math.abs(weak.metrics.energyResidual) < 1e-5);
  assert.equal(
    solveCycle({ ...base, model: "D4" }).combustion.kernelThresholdmJ,
    0,
  );
  assert.ok(solveCycle({ ...base, bore: 100 }).combustion.travel > 0);
  assert.ok(solveCycle({ ...base, bore: 75 }).combustion.travel < 0);
});
test("Chain fracture stops and latches until a new timing drive is fitted", () => {
  const run = new EngineRun({ model: "I4", chainFault: 100 });
  run.advance(0.02);
  assert.equal(run.condition.failure.part, "Timing drive");
  assert.equal(run.snapshot().partCondition["Timing drive:0"], 1);
  run.start();
  assert.ok(run.stopped);
  run.service({ op: "strip" });
  run.service({ op: "replace", name: "Timing drive", condition: "new" });
  run.service({ op: "restore" });
  assert.equal(run.condition.chain, 0);
  assert.equal(run.config.chainFault, 0);
  run.start();
  assert.ok(!run.stopped);
});
test("Accelerated timing-drive fatigue rises with speed and excludes two-stroke and rotary engines", () => {
  const damage = (rpm, model = "I4") => {
    const r = new EngineRun({ rpm, model, chainFault: 75 });
    r.advance(0.18);
    return r.condition.chain;
  };
  assert.ok(damage(4000) > damage(1000));
  assert.equal(damage(3000, "T2"), 0);
  assert.equal(damage(3000, "R2"), 0);
});
test("Road audio uses physical contact work and driven wheel speeds, including rolling with no engine", () => {
  const v = new Vehicle({}, { gear: 1, transmission: "Manual" });
  assert.ok(Object.values(roadSound(v.snapshot())).every(Number.isFinite));
  const s = v.snapshot();
  s.u = 10;
  s.transfer = 150;
  for (const w of s.wheels)
    Object.assign(w, {
      vx: 10,
      vy: 0,
      omega: 10 / w.radius,
      share: 0.25,
      fx: 500,
      fy: 0,
    });
  const moving = roadSound(s);
  assert.ok(moving.roll > 0 && moving.meshHz > 0 && moving.mesh > 0);
  s.wheels[0].omega *= 2;
  assert.ok(roadSound(s).scrubW > 4999);
  s.wheels[0].load = 0;
  assert.ok(roadSound(s).scrubW < 1e-6);
  s.p.dynamics = "Advanced";
  s.p.transmission = "Automatic";
  s.hydraulic.stage = { sun: 30, ws: 210, wc: 70 };
  assert.ok(Math.abs(roadSound(s).meshHz - 4200 / (2 * Math.PI)) < 1e-8);
  s.p.gear = 0;
  assert.equal(roadSound(s).mesh, 0);
});
test("EPA road-load target is evaluated in the original imperial units before conversion", () => {
  const result = evidence({ type: "load", road: defaultsRoad });
  assert.ok(Math.abs(targetN(10) - 135.13519) < 0.0001);
  assert.equal(result.checkCount, 5);
  assert.ok(result.rmse < result.baseline.rmse);
  assert.equal(result.rows[0].input, 16.09344);
});
test("EPA high-load report uses 14 distinct speed groups and interpolates the seven checks", () => {
  const r = evidence({ type: "toyota" });
  assert.equal(r.rows.length, 14);
  assert.equal(r.checkCount, 7);
  assert.equal(r.rows[0].measured, 159.064);
  for (const [i, v] of r.rows.entries()) {
    assert.ok(Number.isFinite(v.predictedFuel_g_s) && v.predictedMAP_kPa > 0);
    if (i % 2) {
      const a = r.rows[i - 1],
        b = r.rows[i + 1] ?? a;
      const t = b === a ? 0 : (v.input - a.input) / (b.input - a.input);
      assert.ok(
        Math.abs(
          v.settings.chargeScale -
            (a.settings.chargeScale * (1 - t) + b.settings.chargeScale * t),
        ) < 1e-8,
      );
    }
  }
  assert.ok(r.rmse > 0 && r.rmse < r.baseline.rmse);
});
