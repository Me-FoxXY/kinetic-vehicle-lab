import test from "node:test";
import assert from "node:assert/strict";
import {
  defaults,
  geometry,
  kinematics,
  solveCycle,
  sampleCycle,
  valveLift,
  burnFraction,
  advanceThermal,
  advanceRPM,
} from "../src/physics/engine.js";
const near = (a, b, tol = 1e-9) =>
  assert.ok(Math.abs(a - b) <= tol, `${a} != ${b} (±${tol})`);
test("slider crank reaches exact TDC/BDC and preserves connecting-rod length", () => {
  const g = geometry(defaults);
  near(kinematics(0, 1800, g).x, 0);
  near(kinematics(180, 1800, g).x, defaults.stroke / 1000);
  for (let a = 0; a < 720; a += 3) {
    const k = kinematics(a, 1800, g);
    near(Math.hypot(k.crankX, k.pistonY - k.crankY), g.l);
  }
  near(
    kinematics(180, 1800, g).volume / kinematics(0, 1800, g).volume,
    defaults.compression,
  );
});
test("analytic velocity and acceleration agree with numerical geometry derivatives", () => {
  const g = geometry(defaults),
    rpm = 2400,
    w = (rpm * Math.PI) / 30,
    h = 0.0001;
  for (const a of [20, 70, 140, 220, 310]) {
    const k = kinematics(a, rpm, g),
      lo = kinematics(a - (h * 180) / Math.PI, rpm, g),
      hi = kinematics(a + (h * 180) / Math.PI, rpm, g);
    near(k.velocity, ((hi.x - lo.x) / (2 * h)) * w, 1e-6);
    near(k.acceleration, ((hi.x - 2 * k.x + lo.x) / (h * h)) * w * w, 0.01);
  }
});
test("doubling RPM doubles velocity and quadruples acceleration", () => {
  const g = geometry(defaults),
    a = kinematics(50, 1500, g),
    b = kinematics(50, 3000, g);
  near(b.velocity, 2 * a.velocity);
  near(b.acceleration, 4 * a.acceleration);
});
test("valves wrap around the full four-stroke cycle and cam turns at half speed", () => {
  near(valveLift(710, 710, 210), 0);
  near(valveLift(210, 710, 210), 0);
  assert.ok(valveLift(0, 710, 210) > 0);
  near(valveLift(360, 710, 210), 0);
  const c = solveCycle();
  near(sampleCycle(c, 500).camAngle, 250);
  near(sampleCycle(c, 720).angle, 0);
  assert.equal(sampleCycle(c, 400).stroke, "Power");
});
test("closed-charge first law balances and combustion remains bounded", () => {
  const c = solveCycle();
  near(c.metrics.energyResidual, 0, 1e-8);
  near(burnFraction(300, 340, 50), 0);
  near(burnFraction(450, 340, 50), 1);
  assert.ok(c.metrics.torque > 0);
  assert.ok(c.metrics.efficiency > 0 && c.metrics.efficiency < 0.6);
  near(c.metrics.power, (c.metrics.torque * defaults.rpm * Math.PI) / 30, 1e-8);
  assert.ok(c.metrics.peakPressure > 1e6 && c.metrics.peakPressure < 15e6);
});
test("pressure-volume work quadrature agrees with thermodynamic closed work", () => {
  const c = solveCycle();
  let work = 0;
  for (let i = 1; i < c.samples.length; i++) {
    const a = c.samples[i - 1],
      b = c.samples[i];
    if (b.angle > 210 && b.angle <= 510)
      work += ((a.pressure + b.pressure) / 2) * (b.volume - a.volume);
  }
  assert.ok(Math.abs(work - c.metrics.closedWork) / Math.abs(work) < 0.005);
});
test("adiabatic pre-ignition compression follows pV^gamma", () => {
  const c = solveCycle({ fidelity: "educational" }),
    a = c.samples.find((x) => x.angle === 220),
    b = c.samples.find((x) => x.angle === 300);
  near(
    a.pressure * a.volume ** c.gamma,
    b.pressure * b.volume ** c.gamma,
    1e-8,
  );
});
test("throttle changes fuel and torque, cooling changes wall heat balance", () => {
  const low = solveCycle({ throttle: 20 }),
    high = solveCycle({ throttle: 100 });
  assert.ok(high.metrics.torque > low.metrics.torque);
  assert.ok(high.fuel > low.fuel);
  let a = { wall: 420, oil: 365, coolant: 370 },
    b = { ...a };
  const uncooled = solveCycle({ cooling: 0 }),
    cooled = solveCycle({ cooling: 150 });
  for (let i = 0; i < 1000; i++) {
    a = advanceThermal(a, uncooled, 0.1);
    b = advanceThermal(b, cooled, 0.1);
  }
  assert.ok(b.wall < a.wall);
  assert.ok(b.coolant < a.coolant);
});
test("supported operating extremes remain finite", () => {
  for (const rpm of [600, 1800, 6000])
    for (const afr of [10, 14.7, 20])
      for (const throttle of [0, 100]) {
        const c = solveCycle({
          rpm,
          afr,
          throttle,
          compression: 13,
          spark: 45,
        });
        for (const s of c.samples)
          assert.ok(
            Number.isFinite(s.pressure) &&
              s.pressure > 0 &&
              s.temperature > 0 &&
              s.volume > 0,
          );
        assert.ok(Number.isFinite(c.metrics.power));
        near(c.metrics.energyResidual, 0, 1e-7);
      }
});
test("rotational inertia responds to net torque and holds speed at equilibrium", () => {
  near(advanceRPM(1800, 12, 12, 1), 1800);
  near(advanceRPM(1800, 13, 12, 1), 1800 + 60 / (0.18 * 2 * Math.PI));
  assert.ok(advanceRPM(1800, 10, 20, 0.1) < 1800);
  near(advanceRPM(10, 0, 60, 1), 0);
});
