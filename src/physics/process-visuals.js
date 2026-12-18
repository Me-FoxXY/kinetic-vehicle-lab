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
    return Array.from({ length: directPoints }, (_, i) => {
      const d = p.penetration? Math.min(depth,p.penetration)*(i+1)/directPoints :
        ((speed * (angle - p.injectionStart)) / (p.rpm * 6) +
          (i * depth) / directPoints) %
        depth;
      return {
        x: Math.sin(i * 2.4) * d * 0.58,
        y: -d,
        z: Math.cos(i * 2.4) * d * 0.58,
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
    const age = p.penetration?Math.min(flight,p.penetration/speed)*(i+1)/portPoints:(time + (i * flight) / portPoints) % flight,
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
  const speed = 0.12 * Math.sqrt((2 * flow.pressure) / 850),
    height = 0.135;
  const flight =
    (2 * height) / (Math.sqrt(speed * speed + 2 * 9.81 * height) + speed);
  for (let i = 0; i < 14; i++) {
    const age = (time + (i * flight) / 14) % flight;
    leak.push({
      x: 0.095,
      y: -0.08 - speed * age - 4.905 * age * age,
      z: 0.18,
      active: flow.leakFlow > 1e-10,
    });
  }
  return {
    splash,
    drain,
    leak,
    circulationPhase,
    puddleRadius: Math.sqrt(inventory.leakedLitres / 1000 / (Math.PI * 0.003)),
    sumpFraction: Math.min(1, inventory.sumpLitres / 9),
  };
}
