import { layout, pinOffset } from "./layout.js";
import { splashTrajectory } from "./lubrication.js";
export const directPoints = 18,
  portPoints = 10,
  gasPoints = 8;
export function sampleFuelSpray(p, angle, active) {
  if (!active) return [];
  if (p.delivery === "direct") {
    const speed =
      0.38 *
      Math.sqrt(
        (2 * (p.deltaP ?? p.rail) * 1e5) / (p.model === "D4" ? 835 : 745),
      );
    const depth = Math.min(0.047, p.depth * 0.92);
    // Wider plume at low chamber density, narrowing as ambient density rises.
    const slope = Math.max(
      0.22,
      Math.min(0.75, 0.58 * (1.2 / (p.gasDensity || 1.2)) ** 0.18),
    );
    return Array.from({ length: directPoints }, (_, i) => {
      const d = p.penetration
        ? (Math.min(depth, p.penetration) * (i + 1)) / directPoints
        : ((speed * (angle - p.injectionStart)) / (p.rpm * 6) +
            (i * depth) / directPoints) %
          depth;
      const spread = Math.min(d * slope, p.bore * 0.00047);
      return {
        x: Math.sin(i * 2.4) * spread,
        y: -d,
        z: Math.cos(i * 2.4) * spread,
      };
    });
  }
  const startX = -p.bore / 2000 - 0.0225,
    dx = -0.0175 - startX,
    dy = -0.02,
    length = Math.hypot(dx, dy);
  const speed = 0.4 * Math.sqrt((2 * p.fuelPressure * 1e5) / 745),
    flight = length / speed;
  const time = (angle - p.injectionStart) / (p.rpm * 6);
  return Array.from({ length: portPoints }, (_, i) => {
    const age = p.penetration
        ? (Math.min(flight, p.penetration / speed) * (i + 1)) / portPoints
        : (time + (i * flight) / portPoints) % flight,
      t = age / flight,
      spread = 0.004 * t;
    return {
      x: startX + dx * t,
      y: 0.0225 + dy * t - 4.905 * age * age + Math.sin(i * 2.4) * spread,
      z: Math.cos(i * 2.4) * spread,
    };
  });
}
export function sampleGasTracers(state, rpm) {
  if (!rpm) return { intake: [], exhaust: [] };
  const density = state.pressure / (287 * state.temperature),
    time = state.angle / (rpm * 6);
  const points = (flow, intake) => {
    if (Math.abs(flow) < 1e-8) return [];
    const speed = Math.max(
      0.1,
      Math.abs(flow) / (density * Math.PI * 0.008 ** 2),
    );
    const length = 0.07,
      flight = length / speed;
    return Array.from({ length: gasPoints }, (_, i) => {
      const phase = ((time + (i * flight) / gasPoints) % flight) / flight;
      const t = flow < 0 ? 1 - phase : phase;
      return {
        x: intake ? -0.085 + t * 0.07 : 0.015 + t * 0.07,
        y:
          0.016 - 0.018 * (intake ? t : 1 - t) ** 2 + Math.sin(i * 2.4) * 0.002,
        z: (i % 2 ? 1 : -1) * 0.015 * (intake ? t : 1 - t),
        // Steady 1-D convection with an effective port conductance of 3 W/K.
        gasK: intake
          ? state.temperature
          : 410 +
            (state.temperature - 410) *
              Math.exp((-3 * t) / (Math.abs(flow) * 1100)),
        direction: Math.sign(flow),
        speed,
      };
    });
  };
  return {
    intake: points(state.intakeMassFlow, true),
    exhaust: points(state.exhaustMassFlow, false),
  };
}
// Representative trajectories in metres. These are derived flow indicators,
// not resolved droplet sizes or a free-surface fluid solver.
export function sampleOilVisuals(p, rpm, angle, time, flow, inventory) {
  const r = p.stroke / 2000,
    pitch = Math.max(0.106, p.bore / 1000 + 0.0125),
    splash = [];
  const spec = layout(p);
  for (let station = 0; station < spec.rows; station++)
    for (let i = 0; i < 12; i++) {
      const age = (time + i * 0.0097 + station * 0.013) % 0.13;
      const droplet = splashTrajectory(
        angle +
          pinOffset(spec, station + (i % spec.banks) * spec.rows) -
          rpm * 6 * age,
        rpm,
        r,
        age,
      );
      splash.push({
        ...droplet,
        z: (station - (spec.rows - 1) / 2) * pitch + (i % 2 ? 0.01 : -0.01),
        active:
          flow.galleryFlow > 1e-7 &&
          Math.abs(droplet.x) < 0.13 &&
          droplet.y > -0.09 &&
          droplet.y < 0.13,
      });
    }
  // Return-path tracers follow integrated drained volume through the gallery.
  const drain = [];
  if (flow.returnLps > 1e-5 && rpm > 0) {
    for (let i = 0; i < 16; i++) {
      const u = ((inventory.drainPhase ?? 0) + i / 16) % 1;
      drain.push({
        x: i % 2 ? 0.057 : -0.057,
        y: 0.16 - 0.23 * u,
        z: (spec.rows - 1) * pitch * 0.43,
      });
    }
  }
  const circulationPhase = inventory.circulationPhase;
  const leak = [];
  // A pressure-dependent leak jet falls under gravity from a lower gallery seal.
  const speed = p.oilLeak > 0 ? flow.leakFlow / (p.oilLeak * 1e-6) : 0,
    height = 0.135;
  const flight =
    (2 * height) / (Math.sqrt(speed * speed + 2 * 9.81 * height) + speed);
  for (let i = 0; i < 14; i++) {
    const age = (time + (i * flight) / 14) % flight;
    leak.push({
      x: 0.095,
      y: -0.08 - speed * age - 4.905 * age * age,
      z: 0.18,
      radius: Math.sqrt(
        flow.leakFlow / (Math.PI * Math.max(0.001, speed + 9.81 * age)),
      ),
      active: flow.leakFlow > 1e-10,
    });
  }
  return {
    splash,
    drain,
    leak,
    circulationPhase,
    jetSpeed: speed,
    splashScale: Math.min(
      1.5,
      Math.cbrt(Math.max(0, flow.splashFlow) / 0.00008),
    ),
    puddleRadius: Math.sqrt(inventory.leakedLitres / 1000 / (Math.PI * 0.003)),
    sumpFraction: Math.min(1, inventory.sumpLitres / 9),
  };
}

// External radiator drain through a nominal 3 mm opening. Rate is the
// user-specified leak. Gasket losses and venting never enter the puddle.
export function coolantStream(lpm, litres, time, height) {
  const speed = lpm / (60000 * Math.PI * 0.0015 ** 2);
  const flight =
    (2 * height) / (Math.sqrt(speed ** 2 + 19.62 * height) + speed);
  return {
    speed,
    radius: Math.sqrt(litres / (1000 * Math.PI * 0.002)),
    drops:
      lpm > 0
        ? Array.from({ length: 14 }, (_, i) => {
            const t = (time + (i * flight) / 14) % flight;
            return speed * t + 4.905 * t * t;
          })
        : [],
  };
}
