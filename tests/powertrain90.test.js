import test from "node:test";
import assert from "node:assert/strict";
import { EngineRun } from "../src/physics/runtime.js";
import { Vehicle } from "../src/physics/vehicle.js";
import { convertExhaust, newCatalyst } from "../src/physics/exhaust.js";
import { stage } from "../src/physics/transient.js";
import { normalize } from "../src/physics/engine.js";

const ev = (settings) =>
  new Vehicle({}, { propulsion: "Electric", ...settings });
const close = (a, b, tol = 1e-6) =>
  assert.ok(Math.abs(a - b) < tol, a + " vs " + b);
test("Diesel rail capacity, volume and pilot share change pressure and delivery", () => {
  const run = (opts) => {
    const r = new EngineRun({
      model: "D4",
      transient: 1,
      pulses: 3,
      rpm: 3000,
      variation: 0,
      railPump: 25,
      ...opts,
    });
    r.advance(0.25);
    return r.snapshot();
  };
  const small = run({ railVolume: 16 }),
    large = run({ railVolume: 65 }),
    strong = run({ railPump: 500, pilotPct: 25 });
  assert.ok(
    small.rail.bar < large.rail.bar && large.rail.bar < strong.rail.bar,
  );
  assert.ok(strong.shots[0].mass > small.shots[0].mass);
  assert.ok(strong.assembly.metrics.railPumpW > 0);
  assert.ok(strong.shots[1].pressure < strong.rail.bar);
});
test("Motor losses close DC power and heat reduces torque", () => {
  const v = ev({ throttle: 80 });
  v.advance(0.5);
  const b = v.pack;
  assert.ok(b.motorTemp > 20 && b.copperW > 0 && b.emf > 0);
  close(b.volts * b.current, b.shaftW + b.motorLossW);
  b.motorTemp = 170;
  v.advance(0.01);
  close(b.torque, 0);
});
test("Plug charging respects neutral interlock, target and voltage ceilings", () => {
  const v = ev({
    gear: 0,
    auto: false,
    charge: 70,
    chargerKW: 150,
    packKWh: 10,
    chargeTarget: 71,
  });
  v.advance(0.7);
  const b = v.pack;
  assert.ok(b.gridWh > b.pluggedWh && b.pluggedWh > 0 && b.recoveredWh === 0);
  assert.ok(b.soc <= 0.71 && b.cellHigh <= 4.200001);
  close(b.gridWh, b.pluggedWh + b.heatWh);
  assert.ok(b.health < 1 && b.ageWh > 0);
  close((b.soc * b.health - 0.7) * 10000, b.pluggedWh - b.ageWh);
  v.configure({ gear: 1 });
  v.advance(0.01);
  close(v.pack.gridW, 0);
});
test("Hybrid reserve hands demand to the engine and cold packs inhibit regeneration", () => {
  const h = ev({ propulsion: "Hybrid", reserve: 60, charge: 40, throttle: 65 });
  h.advance(0.05);
  close(h.engine.config.throttle, 65);
  close(h.pack.torque, 0);
  h.configure({ reserve: 15 });
  h.advance(0.3);
  assert.ok(h.pack.torque > 0 && h.engine.config.throttle < 65);
  h.pack.temp = -10;
  h.configure({ brake: 45, throttle: 0 });
  h.advance(0.01);
  close(h.pack.regenNm, 0);
});
test("Compressor geometry alters map margin and blower speed costs shaft work", () => {
  const a = normalize({
    transient: 1,
    model: "I4",
    induction: "super",
    throttle: 100,
    rpm: 3500,
  });
  const slow = new EngineRun({ ...a, blowerRatio: 1 });
  const fast = new EngineRun({ ...a, blowerRatio: 3 });
  assert.ok(
    fast.systems.boost > slow.systems.boost && fast.systems.compressorWork > 0,
  );
  assert.ok(fast.systems.bypass > 0);
  const map = (size) =>
    stage({ ...a, compressorSize: size }, 0.07, 65, 7500, 0.6);
  assert.notEqual(map(75).margin, map(135).margin);
});
test("Hot catalyst converts more CO than cold, conserves carbon and runs out of oxygen", () => {
  const r = new EngineRun({ model: "I4", throttle: 90 });
  const m = r.total;
  const carbon = (x) =>
    (x.coGps * 12) / 28 + (x.co2Gps * 12) / 44 + x.hcGps * 0.85;
  const hot = newCatalyst(710),
    cold = newCatalyst(300);
  for (const c of [hot, cold]) {
    convertExhaust(c, m, r.config, 0.001);
    close(carbon(m), carbon(c));
  }
  assert.ok(hot.coGps < cold.coGps && hot.reactionW > 0);
  hot.oxygen = 0;
  convertExhaust(hot, { ...m, airKgPerSecond: 0 }, r.config, 0.001);
  close(hot.coGps, m.coGps);
  convertExhaust(hot, m, { ...r.config, catAge: 100 }, 0.001);
  close(hot.hcGps, m.hcGps);
});
