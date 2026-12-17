import test from "node:test";
import assert from "node:assert/strict";
import { EngineRun } from "../src/physics/runtime.js";
import { Vehicle } from "../src/physics/vehicle.js";
import { layout, preset, pinOffset } from "../src/physics/layout.js";
import { wheelSetup } from "../src/physics/chassis.js";
import { sweep } from "../src/physics/dyno.js";
const near = (a, b, t = 1e-6) =>
  assert.ok(Math.abs(a - b) < t, a + " differs from " + b);
for (const [family, count] of [
  ["I4", 4],
  ["V6", 6],
  ["V12", 12],
]) {
  test(
    family +
      " runs every induction mode with ECU, electrical load and oil leakage",
    () => {
      for (const induction of ["natural", "turbo", "super"]) {
        const e = new EngineRun({
          model: family,
          induction,
          ecu: 1,
          electrical: 600,
          rpm: 3200,
          throttle: 95,
          oilLeak: 1,
        });
        e.advance(1.5);
        const s = e.snapshot();
        const m = s.assembly.metrics;
        assert.equal(s.config.oilCharge, layout(s.config).oilCharge);
        assert.ok(s.codes.some((c) => c.code === "SIM06"));
        assert.ok(
          s.systems.exhaustFlow > 0 && s.systems.exhaustBackpressure > 0,
        );
        assert.equal(s.systems.boost > 0, induction !== "natural");
        assert.ok(m.power > 0 && m.accessoryWatts >= 600 / 0.67 - 1e-6);
        near(
          m.fuelPower,
          m.power +
            m.frictionWatts +
            m.accessoryWatts +
            m.blowbyPower +
            m.exhaustRemainderPower +
            m.wallWatts +
            m.unreleasedPower,
        );
        e.stop();
        const stopped = e.snapshot();
        near(stopped.systems.exhaustFlow, 0);
        near(stopped.systems.exhaustBackpressure, 0);
        near(stopped.systems.boost, 0);
      }
    },
  );
  test(
    family +
      " uses correctly phased journals, displacement, local faults and complete sweeps",
    () => {
      const cfg = preset(family),
        spec = layout(cfg),
        e = new EngineRun(cfg);
      const s = e.snapshot(),
        m = s.assembly.metrics;
      assert.equal(s.assembly.cylinders.length, count);
      near(s.assembly.displacement, e.cycle.g.swept * count);
      near(m.torque, count * s.metrics.torque);
      near(m.bmep, (4 * Math.PI * m.torque) / s.assembly.displacement);
      for (const c of s.assembly.cylinders) {
        near(c.pinAngle, (720 + pinOffset(spec, c.id - 1)) % 360);
        near(c.angle, (720 - (spec.order.indexOf(c.id) * 720) / count) % 720);
      }
      const run = [...sweep(s, { start: 1800, end: 2300, throttle: 70 })];
      near(run[0].torque_Nm, m.torque);
      e.configure({ trimCylinder: count, missCylinder: 1 });
      assert.ok(
        e
          .snapshot(count)
          .codes.some((c) => c.code === "P03" + String(count).padStart(2, "0")),
      );
      assert.equal(
        e.snapshot().assembly.cylinders.filter((c) => c.misfire).length,
        1,
      );
      const cold = new EngineRun(
        { ...cfg, mode: "free", load: 0, throttle: 0 },
        true,
      );
      cold.start();
      cold.advance(5);
      assert.equal(cold.snapshot().phase, "Idle");
    },
  );
  test(family + " can launch and brake with all drive configurations", () => {
    for (const drive of ["RWD", "FWD", "AWD"]) {
      const r = new Vehicle(
        { config: preset(family) },
        { drive, throttle: 70, abs: true, tc: true, esc: true, lsd: 50 },
      );
      r.advance(1.2);
      const s = r.snapshot();
      assert.ok(s.speed > 3 && s.wheelTorque > 0);
      near(
        s.wheels.reduce((a, w) => a + w.driveTorque, 0),
        s.wheelTorque,
      );
      const front = s.wheels[0].driveTorque + s.wheels[1].driveTorque;
      near(
        front / s.wheelTorque,
        drive === "FWD" ? 1 : drive === "RWD" ? 0 : 0.45,
      );
      r.configure({ brake: 100, throttle: 0 });
      r.advance(3);
      near(r.u, 0, 0.01);
      const heat = r.wheels[0].brakeTemp,
        wear = r.wheels[2].wear;
      assert.ok(heat > 20 && wear > 0);
      r.advance(0.5);
      assert.ok(r.wheels[0].brakeTemp < heat && r.wheels[0].brakeTemp > 20);
      assert.ok(r.wheels[2].wear >= wear);
    }
  });
}
test("turbo lag, wastegate and intercooling change charge state on the bench and road", () => {
  const cfg = { model: "I4", rpm: 3200, throttle: 100, induction: "turbo" };
  const e = new EngineRun(cfg);
  const initial = e.total.torque;
  near(e.systems.boost, 0);
  e.advance(0.4);
  const partial = e.systems.boost;
  e.advance(1);
  assert.ok(
    e.systems.boost > partial && partial > 0 && e.total.torque > initial,
  );
  e.configure({ wastegate: 100 });
  e.advance(1.5);
  assert.ok(e.systems.boost < 2);
  const measure = (intercooler) =>
    [
      ...sweep({ config: { ...cfg, intercooler } }, { start: 3200, end: 3400 }),
    ][0];
  assert.ok(measure(85).charge_C < measure(0).charge_C);
  const r = new Vehicle({ config: cfg });
  assert.ok(!r.engine.steady);
});
test("shaft accessories appear in the crank and energy balances", () => {
  const e = new EngineRun({ rpm: 3500, induction: "super", electrical: 1300 });
  const m = e.total;
  assert.ok(m.accessoryWatts > 1300 / 0.67);
  near(
    m.power + m.accessoryWatts + m.frictionWatts,
    (m.indicatedTorque * 3500 * Math.PI) / 30,
  );
  near(
    m.power +
      m.accessoryWatts +
      m.frictionWatts +
      m.wallWatts +
      m.blowbyPower +
      m.exhaustRemainderPower +
      m.unreleasedPower,
    m.fuelPower,
  );
  e.configure({ alternator: 0 });
  e.advance(3);
  assert.ok(e.soc < 0.9);
  assert.ok(e.snapshot().codes.some((c) => c.code === "SIM08"));
});
test("ECU maps interpolate and lift changes affect the valve curtain and trapped charge", () => {
  const r = new EngineRun({
    rpm: 2250,
    ecu: 1,
    advanceLow: -4,
    advanceMid: 4,
    fuelLow: 10,
    fuelMid: 20,
  });
  near(r.systems.spark, 22);
  near(r.systems.afr, 14.7 / 1.15);
  const before = r.cycle.trappedAir;
  r.configure({ lift: 45 });
  assert.notEqual(r.cycle.trappedAir, before);
  near(
    Math.max(...r.cycle.samples.map((s) => s.intakeLift)),
    0.009 * r.systems.lift,
  );
});
test("gasket loss is local, bearing damage lowers oil pressure and seizure stops the crank", () => {
  const r = new EngineRun({
    gasket: 85,
    trimCylinder: 4,
    coolantLeak: 2,
    radiatorFault: 100,
  });
  assert.ok(r.maps[3].metrics.peakPressure < r.maps[0].metrics.peakPressure);
  assert.ok(r.maps[3].metrics.blowbyMass > 0);
  near(r.snapshot().cooling.radiator, 0);
  r.advance(1);
  assert.ok(r.lostCoolant > 0.03);
  const healthy = r.snapshot().oil.pressure;
  r.configure({ bearingFault: 90 });
  assert.ok(r.snapshot().oil.pressure < healthy);
  r.configure({ pistonFault: 100 });
  assert.ok(r.stopped && r.damage === 1);
  assert.throws(() => [...sweep({ config: { pistonFault: 100 } })], /damaged/);
});
test("suspension arcs, pressure, weather, differential and electronic aids affect forces", () => {
  const r = new Vehicle(
    {},
    { throttle: 75, drive: "AWD", lsd: 100, tc: true, esc: true },
  );
  const a = wheelSetup(r.p, 0, 0.05, 0, 0),
    b = wheelSetup({ ...r.p, suspension: "strut" }, 0, 0.05, 0, 0);
  assert.notEqual(a.camber, b.camber);
  r.step(0.001, 1000, 200, 0.5);
  const mu = r.wheels[0].mu,
    d = r.wheels[0].deflection;
  r.configure({ surface: "gravel", weather: "rain", pressure: 155 });
  r.wheels[0].omega = 40;
  r.wheels[0].slip = 0.55;
  r.u = 12;
  r.rate = 1;
  r.step(0.001, 1000, 200, 0.5);
  assert.equal(r.wheels[0].biasTorque, -100);
  assert.ok(r.traction < 1);
  assert.ok(r.wheels.some((w) => w.stabilityBrake > 0));
  r.step(0.001, 1000, 200, 0.5);
  assert.ok(r.wheels[0].mu < mu && r.wheels[0].deflection > d);
});
test("ABS relieves locked wheels and hot discs lose braking capacity", () => {
  const r = new Vehicle({}, { brake: 100, abs: true, auto: false, gear: 0 });
  r.u = 20;
  for (const w of r.wheels) w.slip = -1;
  r.wheels[0].brakeTemp = 620;
  r.step(0.001, 850, 0, 0.6);
  assert.ok(
    r.wheels[0].fade < 0.5 &&
      r.wheels[0].capacity < r.wheels[1].capacity &&
      r.wheels[0].modulation < 1,
  );
});
