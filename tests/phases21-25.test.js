import test from "node:test";
import assert from "node:assert/strict";
import { EngineRun } from "../src/physics/runtime.js";
import { Vehicle } from "../src/physics/vehicle.js";
import { readTable } from "../src/physics/ecu.js";
import { copyEngine } from "../src/physics/dyno.js";
import { sequence } from "../src/physics/brake-service.js";
import { roadScene } from "../src/road-scene.js";
import * as THREE from "three";
const close = (x, y, e = 1e-6) =>
  assert.ok(Math.abs(x - y) < e, x + " vs " + y);
test("Odd radials share the master pin at fractional crank angles", () => {
  for (const model of ["A7", "A9"]) {
    const r = new EngineRun({ model, fidelity: "educational" });
    r.angle = 97.12;
    const a = r.snapshot().assembly;
    for (const c of a.cylinders) close(c.pinAngle, r.angle);
    assert.ok(Number.isFinite(r.profile.rms));
  }
});
test("Four-bank and sixteen-cylinder layouts retain individual timing and trim", () => {
  for (const model of ["W12", "W16", "V16", "V10"]) {
    const r = new EngineRun({
      model,
      fidelity: "educational",
      trimCylinder: 16,
      missCylinder: 1,
    });
    const a = r.snapshot().assembly;
    assert.equal(
      new Set(a.cylinders.map((c) => c.bankAngle)).size,
      model.startsWith("W") ? 4 : 2,
    );
    assert.ok(a.cylinders.at(-1).misfire);
    assert.ok(Number.isFinite(r.profile.rms));
  }
});
test("Wankel modules scale displacement and phase their eccentric shafts", () => {
  const base = new EngineRun({ model: "R1" }).snapshot();
  for (let n = 2; n <= 4; n++) {
    const s = new EngineRun({ model: "R" + n }).snapshot();
    close(s.assembly.displacement, n * base.assembly.displacement);
    close(
      s.assembly.rotors[0].shaft - s.assembly.rotors[1].shaft,
      (2 * Math.PI) / n,
    );
    assert.equal(s.assembly.cylinders.length, 3 * n);
  }
});
const ev = (args = {}) =>
  new Vehicle({}, { propulsion: "Electric", throttle: 70, ...args });
test("EV launch and regen conserve stored energy and blend only the requested wheel moments", () => {
  const car = ev();
  car.advance(3);
  const b = car.pack;
  assert.ok(
    car.u > 9 && b.soc < 0.8 && b.watts > b.shaftW && car.engine.stopped,
  );
  close(car.engine.snapshot().assembly.metrics.fuelKgPerSecond, 0);
  const prior = b.soc;
  car.configure({ brake: 35, throttle: 0 });
  car.advance(0.3);
  assert.ok(
    b.soc > prior && b.recoveredWh > 0 && b.current < 0 && b.shaftW < b.watts,
  );
  close(b.current * b.volts, b.watts);
  close((0.8 - b.soc) * 62000, b.usedWh - b.recoveredWh);
  for (const w of car.wheels)
    close(w.brakeTorque + b.regenNm * w.share, w.pedal);
});
test("Empty pack, reverse, neutral, full-pack friction fallback and thermal limits", () => {
  const car = ev({ charge: 0 });
  car.advance(0.2);
  close(car.u, 0);
  car.configure({ charge: 80, gear: -1, auto: false });
  car.advance(1);
  assert.ok(car.u < 0);
  car.configure({ gear: 0 });
  car.advance(0.01);
  close(car.pack.axle, 0);
  car.configure({ charge: 100, gear: -1, brake: 20, throttle: 0 });
  car.advance(0.01);
  close(car.pack.current, 0);
  assert.ok(car.wheels[2].brakeTorque < 0);
  car.pack.temp = 70;
  car.configure({ brake: 0, throttle: 100 });
  car.advance(0.01);
  close(car.pack.torque, 0);
});
test("Hybrid demand splits at the pedal and combines at the driven axle", () => {
  const v = ev({ propulsion: "Hybrid", blend: 40 });
  v.advance(1);
  close(v.engine.config.throttle, 42);
  assert.ok(v.pack.axle > 0 && v.transfer > 0);
  close(
    v.wheelTorque,
    v.wheels.reduce((sum, w) => sum + w.driveTorque, 0),
  );
  v.configure({ propulsion: "Electric" });
  v.advance(0.1);
  close(v.engine.rpm, 0);
  close(v.transfer, 0);
});
test("Brake service guards access, dimensions, reverse order and motion", () => {
  const v = ev({ throttle: 0 });
  const act = (action, part, mm) => v.service({ corner: 1, action, part, mm });
  assert.match(act("Remove", "Disc"), /Wheel/);
  for (const part of sequence) act("Remove", part);
  assert.ok(v.locked);
  v.advance(0.2);
  close(v.time, 0);
  assert.match(act("Measure", "Disc"), /28.00 mm/);
  assert.match(act("Replace", "Disc", 24), /Rejected/);
  assert.match(act("Install", "Pads"), /Disc/);
  act("Replace", "Disc", 26);
  for (const part of [...sequence].reverse()) act("Install", part);
  assert.ok(!v.locked);
  close(v.wheels[1].parts.Disc, 26);
  v.configure({ throttle: 50 });
  v.advance(0.5);
  assert.match(act("Remove", "Wheel"), /Stop/);
});
test("The Three.js rig accepts steering, differential and workshop poses for each drive", () => {
  const rig = roadScene(new THREE.Scene());
  for (const drive of ["AWD", "FWD", "RWD"]) {
    const v = ev({ drive, steer: 12 });
    v.advance(0.1);
    for (const view of ["Chassis", "Exploded", "Cutaway", "Body", "Chase", "Cockpit"]) {
      v.configure({ view });
      rig.update(v.snapshot(), false);
      rig.world.updateMatrixWorld(true);
      rig.world.traverse((o) =>
        assert.ok(o.matrixWorld.elements.every(Number.isFinite)),
      );
    }
  }
  rig.dispose();
});
test("ECU interpolation, bounds, diesel timing and setup transfer", () => {
  const map = Array.from({ length: 25 }, (_, i) => i);
  close(readTable(map, 1625, 12.5), 3);
  const r = new EngineRun({
    ecu: 1,
    rpm: 1625,
    throttle: 12.5,
    fuelMap: map,
    timingMap: map,
    boostMap: map,
  });
  close(r.systems.fuelTrim, 3);
  close(r.systems.spark, 25);
  close(r.config.timingMap[24], 12);
  const clone = copyEngine(JSON.parse(JSON.stringify(r.snapshot())));
  close(clone.systems.fuelTrim, 3);
  const diesel = new EngineRun({
    model: "D4",
    ecu: 1,
    timingMap: Array(25).fill(4),
  });
  close(diesel.cycle.p.dieselAdvance, 24);
});
test("Lambda bias drives bounded correction and reports saturation, switching off resets it", () => {
  const r = new EngineRun({
    model: "I4",
    ecu: 1,
    feedbackEnabled: 1,
    o2Bias: 25,
    lambdaTarget: 0.8,
  });
  r.advance(1.4);
  assert.ok(r.systems.afr < 14.7);
  assert.ok(r.snapshot().codes.some((c) => c.code === "SIM21"));
  r.configure({ ecu: 0 });
  close(r.feedback.trim, 0);
  close(r.systems.afr, 14.7);
});
test("Boost tracks edited load targets with filtered pressure feedback", () => {
  const r = new EngineRun({
    model: "I4",
    ecu: 1,
    rpm: 3200,
    throttle: 100,
    induction: "turbo",
    boostMap: Array(25).fill(-20),
    feedbackEnabled: 1,
  });
  r.advance(0.3);
  close(r.systems.request, 45);
  assert.ok(
    r.feedback.boostTrim > 0 &&
      r.feedback.pressure > 0 &&
      r.feedback.pressure < r.systems.boost,
  );
});
