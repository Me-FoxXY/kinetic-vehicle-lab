// Heat capacities in J/K and cooling conductances in W/K. These effective
// thermal masses include nearby metal, not just the lubricant.
import { clutchHeat, clutchCapacity } from "./transmission.js";
const oilCapacity = 12500,
  diffCapacity = 9400;
export function heatState(p) {
  return {
    ambientStart: p.air,
    oilC: p.air,
    diffC: p.air,
    wearPct: 0,
    meshJ: 0,
    diffJ: 0,
    cooledJ: 0,
    storedJ: 0,
    inputJ: 0,
    residualJ: 0,
    lossW: 0,
    fuelWh: 0,
  };
}
export function drivelineHeat(car, slipW, biasW, syncJ, dt) {
  const { box: b, p, driveHeat: h } = car;
  const speed = Math.abs(car.u);
  const cooling = p.oilCooling / 100;
  const clutchW = clutchHeat(car, slipW, dt);
  const oilW = (23 + 2.1 * speed) * cooling * (h.oilC - p.air);
  const diffW = (16 + 1.3 * speed) * cooling * (h.diffC - p.air);
  // Final drive receives a share of the existing mesh loss. The limited-slip
  // coupling dissipates additional work when left and right speeds differ.
  const finalW = 0.28 * car.loss + biasW;
  const gearboxW = 0.72 * car.loss;
  h.meshJ += car.loss * dt;
  h.diffJ += biasW * dt;
  h.lossW = slipW + car.loss + biasW + syncJ / dt;
  h.oilC += ((gearboxW - oilW) * dt + syncJ) / oilCapacity;
  h.diffC += ((finalW - diffW) * dt) / diffCapacity;
  h.cooledJ += (clutchW + oilW + diffW) * dt;
  // Illustrative capacity loss per MJ of slip work increases when hot.
  const hot = 1 + Math.min(5, Math.max(0, b.temperature - 180) / 40);
  h.wearPct = Math.min(
    100,
    h.wearPct + ((slipW * dt) / 1e6) * p.wearRate * hot,
  );
  h.storedJ =
    (h.oilC - h.ambientStart) * oilCapacity +
    (h.diffC - h.ambientStart) * diffCapacity +
    (b.temperature - h.ambientStart) * clutchCapacity;
  h.inputJ = car.heat + b.syncHeat + h.meshJ + h.diffJ;
  h.residualJ = h.inputJ - h.storedJ - h.cooledJ;
  if (!car.engine.stopped)
    h.fuelWh +=
      (car.engine.total.fuelKgPerSecond *
        car.engine.config.fuelLhv *
        1e6 *
        dt) /
      3600;
}
