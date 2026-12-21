// Oxidation brick with a finite oxygen store. Rates in g/s, heat in watts.
export function newCatalyst(temperature) {
  return { temperature, oxygen: 0.45, coG: 0, hcG: 0, co2G: 0 };
}
export function convertExhaust(c, m, p, dt, turbineW = 0) {
  const ambient = p.ambientTemp + 273.15;
  const air = m.airKgPerSecond,
    fuel = m.fuelKgPerSecond;
  const flow = Math.max(0, air + fuel - m.blowbyKgPerSecond);
  const gasK =
    ambient +
    Math.min(
      1100,
      Math.max(0, m.exhaustRemainderPower - turbineW) /
        Math.max(1, flow * 1100),
    );
  const carbon = p.model === "D4" ? 0.86 : 0.85;
  const stoich = p.model === "D4" ? 14.5 : 14.7;
  const residualOxygen =
    (m.coGps * 16) / 28 + m.hcGps * ((carbon * 32) / 12 + (1 - carbon) * 8);
  const excess = Math.max(0, (air - stoich * fuel) * 232 + residualOxygen);
  const activity =
    (1 - p.catAge / 100) / (1 + Math.exp((530 - c.temperature) / 23));
  const contact = activity * (1 - Math.exp(-0.24 / Math.max(0.001, flow)));
  const co = m.coGps * contact,
    hc = m.hcGps * contact * 0.95;
  const oxygen = (co * 16) / 28 + hc * ((carbon * 32) / 12 + (1 - carbon) * 8);
  const available = excess + c.oxygen / dt;
  const scale = oxygen ? Math.min(1, available / oxygen) : 0;
  c.oxygen = Math.max(
    0,
    Math.min(1.5, c.oxygen + (excess - oxygen * scale) * dt),
  );
  const oxidized = scale * ((co * 12) / 28 + hc * carbon);
  c.coGps = m.coGps - scale * co;
  c.hcGps = m.hcGps - scale * hc;
  c.co2Gps = m.co2Gps + (oxidized * 44) / 12;
  c.coG += c.coGps * dt;
  c.hcG += c.hcGps * dt;
  c.co2G += c.co2Gps * dt;
  c.reactionW = scale * (co * 10100 + hc * p.fuelLhv * 1000);
  c.gasK = gasK;
  c.conversion = m.coGps ? 1 - c.coGps / m.coGps : 0;
  const gasW = flow * 1100 * 0.64 * (gasK - c.temperature);
  const coolingW =
    9 * (c.temperature - ambient) + 4e-9 * (c.temperature ** 4 - ambient ** 4);
  c.temperature += (dt * (gasW + c.reactionW - coolingW)) / 2200;
}

// Pressure change from plunger flow, injected mass and internal return.
// The regulator spills excess supply at the requested pressure.
export function advanceRail(r, dt) {
  const p = r.config,
    target = p.rail;
  const demand = (r.total.fuelKgPerSecond * 1e6) / 835;
  const capacity = (p.railPump * r.rpm) / 60000;
  const bleed = (0.35 * r.railBar) / 1000;
  const supply = Math.min(
    capacity,
    Math.max(
      0,
      demand + bleed + ((target - r.railBar) * p.railVolume) / (14000 * 0.035),
    ),
  );
  r.railBar = Math.min(
    target,
    Math.max(
      0,
      r.railBar + (dt * 14000 * (supply - demand - bleed)) / p.railVolume,
    ),
  );
  r.railFlow = supply;
}
