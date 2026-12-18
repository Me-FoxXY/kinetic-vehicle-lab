import test from "node:test";
import assert from "node:assert/strict";
import { EngineRun } from "../src/physics/runtime.js";
import { sweep, tableCSV, columns } from "../src/physics/dyno.js";
import { Vehicle, tyre, ackermann } from "../src/physics/vehicle.js";

const near = (x, y, eps = 1e-6) =>
  assert.ok(Math.abs(x - y) < eps, x + " != " + y);
test("brake hold on a grade needs sufficient torque and tyre friction", () => {
  const car = new Vehicle({}, { grade: 10, brake: 80 });
  car.advance(1);
  near(car.u, 0);
  near(car.distance, 0);
  car.configure({ brake: 1 });
  car.advance(0.5);
  assert.ok(car.u < -0.05);
  const ice = new Vehicle({}, { grade: 10, grip: 0.05, brake: 80 });
  ice.advance(0.5);
  assert.ok(ice.u < -0.1);
});
test("simultaneous throttle and braking can hold the wheels while the clutch heats", () => {
  const settings = {
    brake: 100,
    throttle: 35,
    brakeMax: 2600,
    capacity: 180,
    ratio1: 3.3,
  };
  // Isolate the rated torque limit from the slip-work wear model.
  const car = new Vehicle({}, { ...settings, wearRate: 0 });
  car.advance(0.75);
  near(car.ratio, 3.3);
  near(car.u, 0);
  near(car.wheels[2].omega, 0);
  near(car.wheelTorque, 180 * 3.3 * 3.42 * 0.93);
  assert.ok(car.heat > 0 && car.slipRPM > 0);
  const wearing = new Vehicle({}, settings);
  wearing.advance(0.75);
  const expectedWear = (wearing.heat / 1e6) * wearing.p.wearRate;
  near(wearing.driveHeat.wearPct, expectedWear, 1e-9);
  assert.ok(wearing.wheelTorque < car.wheelTorque);
  // The torque uses wear at the start of the final integration substep.
  near(wearing.wheelTorque, car.wheelTorque * (1 - expectedWear / 100), 0.001);
});
const rolling = (speed, settings = {}) => {
  const r = new Vehicle({}, { auto: false, gear: 0, ...settings });
  r.u = speed;
  for (const w of r.wheels) w.omega = speed / r.p.radius;
  return r;
};
test("bench sweep matches V12 work and does not alter engine state", () => {
  const e = new EngineRun({ trimCylinder: 7, missCylinder: 1, throttle: 75 });
  const seed = e.snapshot(),
    copy = structuredClone(seed);
  const rows = [
    ...sweep(seed, { start: 1800, end: 2400, step: 250, throttle: 75 }),
  ];
  assert.deepEqual(
    rows.map((r) => r.rpm),
    [1800, 2050, 2300, 2400],
  );
  near(rows[0].torque_Nm, e.total.torque);
  for (const r of rows)
    near(r.power_kW, (r.torque_Nm * r.rpm * Math.PI) / 30000);
  assert.deepEqual(seed, copy);
  const csv = tableCSV(rows).split("\n");
  assert.equal(csv.length, 5);
  for (const row of csv) assert.equal(row.split(",").length, columns.length);
  assert.throws(() => [...sweep(seed, { start: 6000, end: 1200 })]);
});
test("dyno responds to throttle and fuel cut, including negative brake power", () => {
  const points = (config) => [...sweep({ config }, { start: 2000, end: 2500 })];
  const full = points({}),
    cut = points({ fuelEnabled: 0 });
  const part = [...sweep({}, { start: 2000, end: 2500, throttle: 40 })];
  assert.ok(full[0].torque_Nm > part[0].torque_Nm);
  assert.ok(
    cut.every(
      (r) => r.fuel_L_h === 0 && r.power_kW < 0 && r.bsfc_g_kWh === null,
    ),
  );
});
test("upright static suspension supports the vehicle at the specified axle split", () => {
  const r = new Vehicle({}, { mass: 1850, front: 57 });
  r.advance(0.5);
  near(r.wheels[0].load * 2, 1850 * 9.80665 * 0.57);
  near(
    r.wheels.reduce((f, w) => f + w.load, 0),
    1850 * 9.80665,
  );
  near(r.u, 0);
  near(r.z, 0);
  near(r.roll, 0);
  near(r.pitch, 0);
});
test("Ackermann steering shares one turn centre, reverses and conserves tyre grip", () => {
  const [a, b] = ackermann(20, 2.7, 1.65);
  near(2.7 / Math.tan(b) - 2.7 / Math.tan(a), 1.65);
  near(ackermann(-20, 2.7, 1.65)[0], -b);
  for (const vx of [-12, 0, 12])
    for (const v of [-10, 0, 10])
      for (const omega of [-40, 0, 40]) {
        const w = tyre(vx, v, omega, 4200, 0.7);
        assert.ok(Math.hypot(w.fx, w.fy) <= 4200 * 0.7);
        assert.ok(w.fx * (vx - omega) + w.fy * v <= 1e-9);
      }
});
test("neutral, manual clutch release and reverse have distinct shaft behavior", () => {
  for (const controls of [{ gear: 0 }, { gear: 1, assist: false, clutch: 0 }]) {
    const r = new Vehicle({}, { ...controls, throttle: 55, auto: false });
    r.advance(0.45);
    near(r.u, 0);
    near(r.transfer, 0);
    assert.ok(r.engine.rpm > 1000);
  }
  const reverse = new Vehicle({}, { auto: false, gear: -1, throttle: 40 });
  reverse.advance(1);
  assert.ok(reverse.u < 0 && reverse.wheelTorque < 0);
});
test("locked clutch couples wheel speed and engine, transmits torque and loses power", () => {
  const r = rolling(15, {
    gear: 3,
    efficiency: 88,
    capacity: 1000,
    throttle: 45,
  });
  r.engine.rpm = ((r.u / r.p.radius) * r.ratio * r.p.final * 30) / Math.PI;
  r.engine.rebuild();
  r.advance(0.6);
  const rear = (r.wheels[2].omega + r.wheels[3].omega) / 2;
  near(r.slipRPM, 0);
  near(r.engine.rpm, (rear * r.ratio * r.p.final * 30) / Math.PI);
  near(r.wheelTorque, r.transfer * r.ratio * r.p.final * 0.88);
  near(r.loss, r.transfer * rear * r.ratio * r.p.final * 0.12);
  assert.ok(r.ax > 0 && r.heat >= 0);
});
test("accelerating with an automatic gearbox changes gear, loads rear wheels and crosses 100 km/h", () => {
  const r = new Vehicle({}, { throttle: 70 });
  r.advance(1);
  assert.ok(r.wheels[2].load > r.wheels[0].load && r.pitch > 0);
  r.advance(7);
  assert.ok(
    r.p.gear >= 3 && r.zero100 > 0 && r.zero100 < 8 && r.engine.rpm < 6000,
  );
  near(r.y, 0);
  near(r.rate, 0);
});
test("a stalled engine leaves a rolling chassis that can brake to a stop", () => {
  const r = new Vehicle(
    {},
    { auto: false, gear: 6, assist: false, throttle: 70 },
  );
  r.advance(1.5);
  assert.ok(r.engine.stopped && r.u > 0);
  const before = r.distance;
  r.configure({ brake: 100 });
  r.advance(2);
  assert.ok(r.distance > before);
  near(r.u, 0, 0.01);
});
test("braking transfers load forwards and stopping distance grows at low grip", () => {
  function stop(grip) {
    const r = rolling(20, { grip, brake: 80 });
    r.advance(0.3);
    assert.ok(
      r.ax < 0 &&
        r.brakeForce > 0 &&
        r.pitch < 0 &&
        r.wheels[0].load > r.wheels[2].load,
    );
    r.advance(6);
    near(r.u, 0, 0.01);
    return r.brakeDistance;
  }
  const dry = stop(1);
  assert.ok(dry > 18 && stop(0.5) > 1.45 * dry);
});
test("steering produces lateral acceleration, yaw, roll and an outside wheel load increase", () => {
  const r = rolling(14, { steer: 6 });
  r.advance(0.55);
  assert.ok(r.ay > 0 && r.yaw > 0 && r.y > 0 && r.roll > 0);
  assert.ok(r.wheels[1].load > r.wheels[0].load);
});
test("drag and downforce scale with speed squared, road profile reaches axles in sequence", () => {
  const r = rolling(10),
    q = rolling(20);
  r.step(0.0005, 850, 0, 0.65);
  q.step(0.0005, 850, 0, 0.65);
  near(q.drag, 4 * r.drag);
  near(q.downforce, 4 * r.downforce);
  r.bump();
  r.advance(0.18);
  assert.ok(r.wheels[0].road > 0.04 && r.wheels[2].road === 0);
  r.advance(0.27);
  assert.ok(r.wheels[2].road > 0.04 && r.wheels[0].road === 0);
  r.advance(2);
  assert.ok(Math.abs(r.wheels[2].compression) < 0.004);
});
