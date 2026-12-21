// Output-side motor with a fixed reduction independent of the combustion gearbox.
// All power signals are positive on discharge. Capacity is usable chemical energy.
export const electricDefaults = {
  propulsion: "Combustion",
  motorNm: 300,
  motorKW: 145,
  reduction: 2.7,
  packKWh: 62,
  charge: 80,
  regen: 75,
  blend: 40,
  reserve: 20,
  adaptiveBlend: 0,
  motorCooling: 100,
  cellSpread: 15,
  initialHealth: 100,
  chargerKW: 0,
  chargeTarget: 90,
  regenMargin: 100,
};
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export function newPack(p) {
  return {
    soc: clamp(p.charge / 100),
    health: p.initialHealth / 100,
    motorTemp: p.air,
    motorCurrent: 0,
    emf: 0,
    copperW: 0,
    ironW: 0,
    motorLossW: 0,
    inverterW: 0,
    cellLow: (320 + 0.8 * p.charge) / 96 - p.cellSpread / 2000,
    cellHigh: (320 + 0.8 * p.charge) / 96 + p.cellSpread / 2000,
    gridW: 0,
    gridWh: 0,
    pluggedWh: 0,
    ageWh: 0,
    throughputAh: 0,
    cycles: 0,
    bms: "Ready",
    electricShare: 0,
    temp: p.air,
    usedWh: 0,
    recoveredWh: 0,
    heatWh: 0,
    angle: 0,
    rpm: 0,
    torque: 0,
    current: 0,
    volts: 320 + 0.8 * p.charge,
    watts: 0,
    shaftW: 0,
    axle: 0,
    regenNm: 0,
    limited: false,
  };
}
export function assistShare(p, b) {
  if (p.propulsion === "Electric") return 1;
  if (p.propulsion === "Combustion") return 0;
  // Reserve floor with a smooth transition back to mechanical drive.
  const reserve = clamp((b.soc - p.reserve / 100) / 0.12);
  // Prefer the motor on launch. Hand load back as back EMF grows
  // or headroom above the selected reserve shrinks.
  const launch = clamp(1 - Math.abs(b.rpm) / 7000);
  const extra =
    (p.adaptiveBlend / 100) *
    (0.42 * launch + (0.25 * p.throttle) / 100 - 0.22);
  return (
    clamp(p.blend / 100 + extra) *
    reserve *
    clamp((65 - b.temp) / 15) *
    clamp((165 - b.motorTemp) / 35) *
    clamp((b.soc - 0.01) / 0.05)
  );
}
export function stepMotor(car, speed, dt) {
  const { pack: b, p, wheels } = car;
  const ratio = p.final * p.reduction,
    omega = speed * ratio,
    abs = Math.abs(omega);
  b.angle = (b.angle + omega * dt) % (2 * Math.PI);
  b.rpm = (omega * 30) / Math.PI;
  const regen = p.brake > 0;
  const direction = regen ? -Math.sign(omega) : Math.sign(p.gear);
  const envelope =
    Math.min(p.motorNm, (p.motorKW * 1000) / Math.max(1, abs)) *
    clamp((1700 - abs) / 180);
  b.electricShare = assistShare(p, b);
  let request = (envelope * b.electricShare * car.traction * p.throttle) / 100;
  if (regen) {
    let allowed = Infinity;
    for (const w of wheels)
      if (w.share > 0) {
        const demand = w.pedal * w.modulation * w.fade;
        allowed = Math.min(
          allowed,
          demand / w.share,
          (Math.max(0, w.omega * Math.sign(speed)) * (w.inertia ?? 1.55)) /
            (dt * w.share),
        );
      }
    request =
      Math.min(envelope, (allowed * p.regen) / 100 / ratio) *
      clamp((abs - 12) / 50) *
      (p.regenMargin / 100);
  }
  if (!p.gear || !direction) request = 0;
  // 96 series groups. Extremes bracket the mean loaded voltage.
  const voc = 320 + 80 * b.soc;
  const spread = p.cellSpread / 2000;
  const resistance =
    0.075 * (1 + 2 * (1 - b.health) + Math.max(0, 20 - b.temp) * 0.018);
  const capacity = p.packKWh * 3.6e6 * b.health;
  const plug =
    p.chargerKW > 0 &&
    !p.gear &&
    !p.throttle &&
    Math.hypot(car.u, car.v) < 0.05 &&
    abs < 1;
  const charging = plug || direction * omega < 0;
  const thermal = clamp((65 - b.temp) / 15);
  const thermalMotor = clamp((165 - b.motorTemp) / 35);
  const upper = plug ? p.chargeTarget / 100 : 1;
  const room = Math.max(0, charging ? upper - b.soc : b.soc);
  const voltageLimit = Math.max(
    0,
    charging
      ? (96 * (4.2 - spread) - voc) / resistance
      : (voc - 96 * (2.85 + spread)) / resistance,
  );
  const currentLimit = charging
    ? 245 * thermal * clamp((b.temp + 5) / 15) * clamp(room / 0.04)
    : 540 * thermal * clamp(b.soc / 0.025);
  const limitI = Math.min(
    currentLimit,
    voltageLimit,
    (room * capacity) / (voc * dt),
  );
  const limitW = limitI * (voc + (charging ? 1 : -1) * resistance * limitI);

  // Equivalent DC machine, with Ke = Kt in SI and voltage-limited flux.
  const kt = Math.min(0.62, (0.88 * voc) / Math.max(1, abs));
  b.emf = abs * kt;
  const winding = 0.019 * (1 + 0.00393 * (b.motorTemp - 20));
  const amps = Math.min(
    780 * thermalMotor,
    charging ? b.emf / (2 * winding) : Math.max(0, (voc - b.emf) / winding),
  );
  const A = winding / (kt * kt),
    B = 0.8 + 0.035 * abs;
  // Solve terminal power as a quadratic in torque, staying on the
  // monotone part of the regeneration curve.
  const linear = charging ? abs - B : abs + B;
  let maxTorque = 0;
  if (linear > 0 && limitW > 0) {
    const disc = linear ** 2 + (charging ? -1 : 1) * 4 * A * limitW;
    maxTorque =
      disc <= 0 ? linear / (2 * A) : (2 * limitW) / (linear + Math.sqrt(disc));
  }
  const delivered = Math.min(request, kt * amps, maxTorque);
  b.limited = delivered + 1e-5 < request;
  b.torque = direction * delivered;
  b.axle = b.torque * ratio;
  b.regenNm = regen ? Math.abs(b.axle) : 0;
  b.shaftW = b.torque * omega;
  b.motorCurrent = delivered / kt;
  b.copperW = b.motorCurrent ** 2 * winding;
  b.ironW = 0.015 * abs * delivered;
  b.inverterW = (0.8 + 0.02 * abs) * delivered;
  b.motorLossW = b.copperW + b.ironW + b.inverterW;
  b.gridW = plug ? Math.min(p.chargerKW * 1000, limitW / 0.94) : 0;
  b.watts = b.shaftW + b.motorLossW - b.gridW * 0.94;
  b.current =
    (2 * b.watts) /
    (voc + Math.sqrt(Math.max(0, voc * voc - 4 * resistance * b.watts)));
  b.volts = voc - resistance * b.current;
  b.cellLow = b.volts / 96 - spread;
  b.cellHigh = b.volts / 96 + spread;
  b.bms =
    plug && !room
      ? "Charge complete"
      : !thermal
        ? "Pack hot"
        : charging && b.temp <= -5
          ? "Cold charge lock"
          : !voltageLimit
            ? "Cell voltage limit"
            : plug
              ? "Plug charging"
              : p.chargerKW
                ? "Charger interlock"
                : !thermalMotor
                  ? "Motor hot"
                  : b.limited
                    ? "Power limited"
                    : regen
                      ? "Brake blend"
                      : p.propulsion === "Hybrid" && !b.electricShare
                        ? "Hold reserve"
                        : "Ready";
  const chemical = voc * b.current * dt;
  b.soc = clamp(b.soc - chemical / capacity);
  b.usedWh += Math.max(0, chemical) / 3600;
  if (plug) b.pluggedWh -= chemical / 3600;
  else b.recoveredWh += Math.max(0, -chemical) / 3600;
  b.gridWh += (b.gridW * dt) / 3600;
  b.heatWh += (chemical + (b.gridW - b.shaftW) * dt) / 3600;
  b.throughputAh += (Math.abs(b.current) * dt) / 3600;
  const cycles = Math.abs(chemical) / (2 * p.packKWh * 3.6e6);
  b.cycles += cycles;
  const fade = Math.min(
    b.health - 0.4,
    ((cycles * 0.2) / 1500) * 2 ** ((b.temp - 25) / 20),
  );
  b.ageWh += b.soc * fade * p.packKWh * 1000;
  b.health -= fade;
  b.temp +=
    (dt * (b.current ** 2 * resistance - 110 * (b.temp - p.air))) /
    (50000 + 3800 * p.packKWh);
  b.motorTemp +=
    (dt *
      (b.copperW +
        b.ironW -
        (12 + p.motorCooling * 0.8) * (b.motorTemp - p.air))) /
    18500;
  return b.axle;
}
