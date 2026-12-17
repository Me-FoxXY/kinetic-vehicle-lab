import test from "node:test";
import assert from "node:assert/strict";
import { EngineRun } from "../src/physics/runtime.js";
import { solveCycle, sampleCycle } from "../src/physics/engine.js";
import { layouts, preset } from "../src/physics/layout.js";
import { Vehicle } from "../src/physics/vehicle.js";
import { sweep } from "../src/physics/dyno.js";
import { catalog } from "../src/physics/workshop.js";
const close = (a, b, t = 1e-6) =>
  assert.ok(Math.abs(a - b) < t, a + " vs " + b);
for (const [model, spec] of Object.entries(layouts)) {
  test(
    model +
      " completes its cycle, dyno and launch using the same shaft physics",
    () => {
      const r = new EngineRun({ model });
      const s = r.snapshot(),
        p = s.config,
        m = s.assembly.metrics;
      assert.equal(p.period, p.count * spec.interval);
      assert.equal(r.cycle.samples.at(-1).angle, p.period);
      close((m.indicatedTorque * p.period * Math.PI) / 180, m.work);
      close(
        m.airKgPerSecond,
        (r.cycle.trappedAir * p.count * p.rpm * 6) / p.period,
      );
      close(m.energyResidual, 0);
      assert.ok(m.power > 0 && m.co2Gps > 0);
      for (const c of s.assembly.cylinders) {
        close(
          c.angle,
          (p.period - spec.order.indexOf(c.id) * spec.interval) % p.period,
        );
        const wrapped = sampleCycle(r.cycle, c.angle + p.period);
        close(c.volume, wrapped.volume);
      }
      const d = [
        ...sweep(s, { start: 1800, end: 2300, step: 500, throttle: 70 }),
      ];
      close(d[0].torque_Nm, m.torque);
      const car = new Vehicle(s, { throttle: 80 });
      car.advance(1.5);
      assert.ok(car.snapshot().speed > 0.1 && !car.engine.stopped);
    },
  );
}
test("two zones share pressure, volume and total energy", () => {
  const c = solveCycle({ model: "I3", delivery: "direct", pulses: 3 });
  const a = c.samples.find((a) => a.burned > 0.45);
  assert.ok(a.hot > a.temperature && a.temperature > a.cold);
  close(a.hot * a.burned + a.cold * (1 - a.burned), a.temperature);
  close(a.volumeBurned, (a.hot * a.burned) / a.temperature);
  close(a.mass * 287 * a.temperature, a.pressure * a.volume);
  close(c.metrics.energyResidual, 0);
  assert.equal(c.combustion.shots.length, 3);
  for (const [i, shot] of c.combustion.shots.entries()) {
    assert.ok(sampleCycle(c, (shot.start + shot.end) / 2).injection);
    if (i)
      assert.ok(
        !sampleCycle(c, (c.combustion.shots[i - 1].end + shot.start) / 2)
          .injection,
      );
  }
  close(c.samples.at(-1).injectedFuel, c.fuel, 1e-12);
});
test("pressure reflections are delayed and optional, hot spots can precede spark", () => {
  const a = solveCycle({ runner: 200 }),
    b = solveCycle({ runner: 950 }),
    off = solveCycle({ waves: 0 });
  assert.ok(
    a.samples.some((x) => x.intakeWave !== 0) &&
      b.samples.some((x) => x.exhaustWave !== 0),
  );
  assert.ok(off.samples.every((x) => !x.exhaustWave && !x.intakeWave));
  assert.notEqual(a.trappedAir, b.trappedAir);
  const e = new EngineRun({ preIgnition: 24 });
  assert.ok(
    e.cycle.ignition < e.cycle.combustion.sparkAngle &&
      e.snapshot().codes.some((c) => c.code === "SIM10"),
  );
});
test("compression ignition, pilot parcel and cetane response survive spark cut", () => {
  const a = solveCycle({ model: "D4", cetane: 40 }),
    b = solveCycle({ model: "D4", cetane: 60 });
  assert.equal(a.combustion.events.spark, null);
  assert.ok(a.metrics.ca50 > b.metrics.ca50 && b.metrics.peakPressure > 0);
  assert.ok(
    a.combustion.parcels.length === 2 && !a.samples.some((x) => x.sparkActive),
  );
  close(sampleCycle(a, a.metrics.ca50).burned, 0.5);
  close(solveCycle({ model: "D4", fuelEnabled: 0 }).metrics.releasedPower, 0);
});
test("single-cylinder fit reproduces both calibration points only when enabled", () => {
  const at = (rpm, fit = 1) =>
    new EngineRun({ model: "S1", throttle: 100, rpm, fit }).total;
  close(at(2500).torque, 12.4, 0.01);
  close(at(3600).power, 4300, 2);
  assert.ok(Math.abs(at(2500, 0).torque - 12.4) > 1);
});
test("two-stroke transfer pressure changes fresh charge and combustion", () => {
  const a = solveCycle({ model: "T2", scavenge: 0 }),
    b = solveCycle({ model: "T2", scavenge: 45 });
  assert.ok(b.metrics.fresh > a.metrics.fresh);
  assert.equal(b.timing.period, 360);
  assert.ok(sampleCycle(b, 0).volume > sampleCycle(b, 180).volume);
  close(b.metrics.fuelKgPerSecond, (b.fuel * b.p.rpm) / 60);
});
test("rotary chamber volume sum, eccentric orbit and rotor reduction", () => {
  const e = new EngineRun({ model: "R1" });
  const sum = () =>
    e.snapshot().assembly.cylinders.reduce((v, c) => v + c.volume, 0);
  const first = sum();
  for (const angle of [30, 112, 401, 823, 1079]) {
    e.angle = angle;
    const s = e.snapshot(),
      t = s.assembly.rotor;
    close(sum(), first, 1e-12);
    close(t.rotor * 3, t.shaft);
    close(Math.hypot(t.x, t.y), 0.015);
    close(s.assembly.displacement * 1e6, 654.715, 1);
  }
});
test("cross-plane and flat-plane crank geometries, boxer balance", () => {
  const pins = (model) =>
    new EngineRun({ model })
      .snapshot()
      .assembly.cylinders.slice(0, 4)
      .map((x) => x.pinAngle);
  assert.equal(new Set(pins("V8")).size, 4);
  assert.equal(new Set(pins("V8F")).size, 2);
  const b = new EngineRun({ model: "B4" });
  b.angle = 53;
  close(b.snapshot().assembly.balance.lateral, 0);
});
test("verge and grade change actual wheel forces", () => {
  const r = new Vehicle({}, { course: "Bends" });
  r.advance(0.01);
  const grip = r.wheels[0].mu;
  r.x = 60;
  r.advance(0.01);
  assert.ok(r.snapshot().courseState.offRoad && r.wheels[0].mu < grip);
  assert.ok(r.snapshot().courseState.grade > 3);
});
test("workshop enforces access order, clearance, start and dyno interlocks", () => {
  const r = new EngineRun(preset("S1"));
  const act = (name, op = "remove", extra = {}) =>
    r.service({ name, id: 1, op, ...extra });
  assert.match(act("Piston"), /Remove first/);
  assert.equal(r.removed.size, 0);
  for (const n of catalog(r.config).slice(
    0,
    catalog(r.config).indexOf("Piston") + 1,
  ))
    assert.match(act(n), /Removed/);
  r.start();
  assert.ok(r.stopped);
  assert.throws(() => [...sweep(r.snapshot())], /assembly/);
  assert.match(act("Oil sump", "install"), /Install first/);
  assert.match(act("Piston", "replace", { offset: 200 }), /rejected/);
  assert.match(
    act("Piston", "replace", { condition: "worn", offset: 0 }),
    /fitted/,
  );
  assert.ok(r.config.ringWear > 0);
  act("Piston", "replace", { condition: "new" });
  close(r.config.ringWear, 0);
  act("Piston", "restore");
  r.start();
  assert.ok(!r.stopped);
});
test("rotary workshop uses its own components and reverse installation order", () => {
  const r = new EngineRun(preset("R1"));
  for (const name of ["Side plate", "Rotor"])
    assert.match(r.service({ name, op: "remove" }), /Removed/);
  assert.match(
    r.service({ name: "Side plate", op: "install" }),
    /Install first/,
  );
  for (const name of ["Rotor", "Side plate"])
    assert.match(r.service({ name, op: "install" }), /Installed/);
  assert.equal(r.removed.size, 0);
});
