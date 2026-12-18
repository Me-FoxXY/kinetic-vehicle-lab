// All shaft speeds here are rad/s. Transmission ratios exclude the final drive.
import { planetary } from "./dynamics.js";
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const rpm = 30 / Math.PI;
export const gearboxDefaults = {
  transmission: "Automatic",
  syncTorque: 60,
  clutchCooling: 100,
  clutchWear: 0,
  oilCooling: 100,
  wearRate: 0.1,
  cvtTarget: 4200,
};
export function gearbox(p) {
  return {
    temperature: p.air,
    fade: 1,
    fault: "",
    cvt: p.ratio1,
    syncSpeed: 0,
    syncError: 0,
    syncHeat: 0,
    elapsed: 0,
    outgoing: 0,
    overlap: 0,
    secondary: 0,
    shifts: 0,
  };
}
export function gearRatio(p, box, gear = p.gear) {
  if (p.propulsion === "Electric") return Math.sign(gear);
  if (gear <= 0) return gear ? -3.28 : 0;
  if (p.dynamics === "Advanced" && p.transmission === "Automatic")
    return planetary(gear).ratio;
  return p.transmission === "CVT" ? box.cvt : p["ratio" + gear];
}
export function requestShift(car, gear) {
  const { p, box: b } = car;
  const dual =
    p.transmission === "DCT" &&
    gear > 0 &&
    p.gear > 0 &&
    (p.gear + gear) % 2 === 1 &&
    !car.shift;
  b.outgoing = dual ? p.gear : 0;
  b.overlap = dual ? 1 : 0;
  b.elapsed = 0;
  b.syncSpeed = ((car.outputRPM || 0) / rpm) * car.ratio;
  car.shift = gear && p.propulsion !== "Electric" ? 0.28 : 0;
  if (!dual) car.engagement = 0;
  p.gear = gear;
}
export function updateGear(car, dt, speed) {
  const { p, box: b } = car;
  b.secondary = 0;
  if (p.propulsion === "Electric" || b.fault) {
    car.shift = b.outgoing = b.overlap = b.syncError = 0;
    return;
  }
  const output = speed * p.final;
  if (p.transmission === "CVT" && p.gear > 0) {
    const demand = 1500 + (p.cvtTarget - 1500) * Math.sqrt(p.throttle / 100);
    const target = clamp(
      demand / Math.max(1, output * rpm),
      p.ratio6,
      p.ratio1,
    );
    b.cvt += clamp(target - b.cvt, -2.5 * dt, 2.5 * dt);
    car.shift = b.outgoing = b.overlap = b.syncError = 0;
    return;
  }
  if (p.auto && !car.shift && p.gear > 0) {
    const coupled = output * car.ratio * rpm;
    const rolling = (car.u / p.radius) * p.final * car.ratio * rpm;
    if (coupled > 5100 && rolling > 3450 && p.gear < 6)
      requestShift(car, p.gear + 1);
    else if (coupled < 1750 && rolling < 2000 && p.gear > 1)
      requestShift(car, p.gear - 1);
  }
  if (!car.shift) {
    b.syncError = 0;
    return;
  }
  // Reflected synchronizer inertia against the much larger vehicle inertia.
  const target = output * car.ratio,
    delta = target - b.syncSpeed;
  const max = (dt * p.syncTorque) / 0.015;
  const step = clamp(delta, -max, max);
  b.syncHeat += 0.015 * step * (delta - step / 2);
  b.syncSpeed += step;
  b.syncError = (target - b.syncSpeed) * rpm;
  b.elapsed += dt;
  const matched =
    Math.abs(b.syncError) < 20 && target * rpm < 6200 && target * rpm > -200;
  if (matched || car.shift > 0.16) {
    car.shift = Math.max(matched ? 0 : 0.16, car.shift - dt);
    if (b.outgoing) b.overlap = Math.min(1, car.shift / 0.16);
    if (!car.shift) {
      b.outgoing = 0;
      b.shifts++;
    }
  }
  if (!matched && b.elapsed >= 1.2) {
    b.fault = "Shift failed";
    car.shift = b.overlap = b.outgoing = 0;
  }
}
// Outgoing DCT clutch gets its share of the available friction impulse first.
// Bound the impulse by the speed difference to avoid reversing its slip.
export function outgoingImpulse(
  car,
  dt,
  omega,
  driven,
  reflected,
  inertia,
  limit,
) {
  const { p, box: b } = car;
  const ratio = gearRatio(p, b, b.outgoing) * p.final;
  const slip = omega - driven * ratio;
  const eta =
    slip * driven * ratio >= 0 ? p.efficiency / 100 : 100 / p.efficiency;
  const capacity = limit * b.overlap;
  b.secondary = clamp(
    slip / (dt * (1 / inertia + eta * ratio ** 2 * reflected)),
    -capacity,
    capacity,
  );
  return b.secondary * ratio * eta;
}
export const clutchCapacity = 4200;
export function clutchHeat(car, power, dt) {
  const { box: b, p } = car;
  car.heat += power * dt;
  const cooling = ((18 + 1.8 * Math.abs(car.u)) * p.clutchCooling) / 100;
  const rejected = cooling * (b.temperature - p.air);
  b.temperature += (dt * (power - rejected)) / clutchCapacity;
  b.fade = clamp(1 - (b.temperature - 220) / 240, 0.2, 1);
  if (b.temperature >= 380) b.fault = "Clutch overheated";
  return rejected;
}

// Open belt pitch geometry. Solve the common belt length at the requested ratio.
export function pulleyRadii(ratio) {
  const spacing = 0.174,
    length = 0.8;
  let lo = 0,
    hi = spacing / (1 + ratio);
  for (let i = 0; i < 24; i++) {
    const input = (hi + lo) / 2,
      output = input * ratio;
    const d = output - input;
    const path =
      Math.PI * (input + output) +
      2 * (Math.sqrt(spacing ** 2 - d ** 2) + d * Math.asin(d / spacing));
    if (path > length) hi = input;
    else lo = input;
  }
  return [lo, lo * ratio];
}
