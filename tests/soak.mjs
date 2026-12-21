// Accelerated solver endurance. This does not measure renderer wall-clock performance.
import assert from "node:assert/strict";
import { blueprint } from "../src/physics/projects.js";
import { Vehicle } from "../src/physics/vehicle.js";
const { engine, vehicle } = blueprint("Electric");
const car = new Vehicle(
  { config: engine },
  { ...vehicle, tc: true, abs: true, roadHumidity: 55, altitude: 400 },
);
const start = performance.now();
const report = [];
for (let minute = 1; minute <= 60; minute++) {
  for (const [throttle, brake, seconds] of [
    [35, 0, 10],
    [8, 0, 30],
    [0, 35, 10],
    [0, 0, 10],
  ]) {
    car.configure({ throttle, brake });
    car.advance(seconds);
    const b = car.pack;
    assert.ok(
      [
        car.u,
        car.v,
        car.distance,
        car.frame.stress,
        b.soc,
        b.temp,
        b.motorTemp,
        b.health,
        car.wheels[0].brakeTemp,
      ].every(Number.isFinite),
    );
    assert.ok(b.soc >= 0 && b.soc <= 1 && b.health <= 1 && b.health > 0.4);
    const error =
      (b.soc * b.health - 0.8) * vehicle.packKWh * 1000 +
      b.usedWh -
      b.recoveredWh +
      b.ageWh;
    assert.ok(Math.abs(error) < 0.01, "energy error Wh " + error);
  }
  if (minute % 10 === 0)
    report.push({
      minute,
      km: car.distance / 1000,
      soc: car.pack.soc,
      usedWh: car.pack.usedWh,
      regenWh: car.pack.recoveredWh,
      heapMiB: process.memoryUsage().heapUsed / 1048576,
    });
}
assert.ok(Math.abs(car.time - 3600) < 1e-4);
console.log(
  JSON.stringify(
    {
      node: process.version,
      elapsedSeconds: (performance.now() - start) / 1000,
      report,
    },
    null,
    2,
  ),
);
