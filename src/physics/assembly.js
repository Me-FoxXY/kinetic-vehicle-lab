import { shaftTwist } from "./mechanics.js";
import { shaftResponse } from "./durability.js";
import { rodStress, rodArea } from "./stress.js";
import { balance, rotaryPose } from "./advanced.js";
import { layouts, layout, bankAngle as angleAt } from "./layout.js";
import { sampleCycle } from "./engine.js";

export const FIRING_ORDER = Object.freeze(layouts.V12.order);
export const CYLINDER_COUNT = 12;
export const ENGINE_INERTIA = 0.65; // kg m², illustrative complete-engine inertia

// The V12 shares pins. The V6 uses split journals for even firing.
export function sampleAssembly(
  cycle,
  crankAngle,
  rpm = cycle.p.rpm,
  maps = null,
) {
  const spec = layout(cycle.p),
    { order, interval, rows } = spec;
  const cylinders = Array.from({ length: order.length }, (_, index) => {
    const id = index + 1;
    const firingIndex = order.indexOf(id);
    const bank = Math.floor(index / rows),
      bankAngle = angleAt(spec, bank);
    const map = maps?.[index] ?? cycle;
    const state = sampleCycle(map, crankAngle - firingIndex * interval, rpm);
    const rodMPa = rodStress(map, state);
    const force =
      rodMPa == null
        ? (state.pressure - map.ambient) * map.g.area
        : rodMPa * rodArea;
    return {
      ...state,
      rodMPa,
      rodShortening: rodMPa == null ? 0 : (rodMPa / 210000) * map.g.l,
      driveTorque:
        rodMPa == null
          ? state.gasTorque
          : ((state.pressure - map.ambient) * map.g.area -
              (state.acceleration * map.p.recipMass) / 1000) *
            state.dx,
      shaftFlex: shaftResponse(force, map.p).flexMicrons * 1e-6,
      id,
      misfire: map.fuel > 0 && map.combustion.heat === 0,
      bank,
      bankAngle,
      station: index % rows,
      firingIndex,
      pinAngle:
        (((state.angle + (cycle.g.two ? 180 : 0) + bankAngle) % 360) + 360) %
        360,
    };
  });
  const metrics = aggregate(cycle, maps);
  return {
    cylinders,
    torsion: cycle.g.rotary ? null : shaftTwist(cylinders, cycle.p, rows),
    metrics,
    gasTorque: cylinders.reduce((sum, c) => sum + c.gasTorque, 0),
    displacement:
      cycle.g.swept * (cycle.g.rotary ? order.length / 3 : order.length),
    balance: balance(cylinders, cycle.p),
    rotors: cycle.g.rotary
      ? Array.from({ length: order.length / 3 }, (_, i) =>
          rotaryPose(crankAngle - i * interval),
        )
      : [],
    rotor: cycle.g.rotary ? rotaryPose(crankAngle) : null,
    interval,
    firingOrder: order,
  };
}

export function aggregate(cycle, maps) {
  const count = layout(cycle.p).order.length;
  const metrics = { ...cycle.metrics };
  for (const key of [
    "co2Gps",
    "coGps",
    "hcGps",
    "unburnedGps",
    "torque",
    "indicatedTorque",
    "frictionTorque",
    "power",
    "horsepower",
    "fuelKgPerSecond",
    "fuelLitresPerHour",
    "work",
    "wallWatts",
    "frictionWatts",
    "fuelPower",
    "releasedPower",
    "unreleasedPower",
    "exhaustRemainderPower",
    "blowbyPower",
    "blowbyKgPerSecond",
    "airKgPerSecond",
    "railPumpW",
    "pumpWatts",
    "accessoryWatts",
  ]) {
    metrics[key] = maps
      ? maps.reduce((sum, c) => sum + c.metrics[key], 0)
      : metrics[key] * count;
  }
  metrics.efficiency =
    metrics.fuelPower > 0 ? metrics.power / metrics.fuelPower : 0;
  metrics.bsfc =
    metrics.power > 0
      ? (metrics.fuelKgPerSecond * 3.6e9) / metrics.power
      : null;
  metrics.imep = metrics.work / (cycle.g.swept * count);
  metrics.bmep =
    (((metrics.torque * cycle.p.period) / 180) * Math.PI) /
    (cycle.g.swept * count);
  return metrics;
}
