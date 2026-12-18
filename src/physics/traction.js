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
};
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export function newPack(p) {
  return {
    soc: clamp(p.charge / 100),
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
  return (p.blend / 100) * clamp(b.soc / 0.06) * clamp((65 - b.temp) / 15);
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
  let request =
    (envelope * assistShare(p, b) * car.traction * p.throttle) / 100;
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
      clamp((abs - 12) / 50);
  }
  if (!p.gear || !direction) request = 0;
  // Terminal power = I(Voc - I R). Bound current first, including end-of-step energy.
  const voc = 320 + 80 * b.soc,
    resistance = 0.075,
    joules = p.packKWh * 3.6e6;
  const generating = direction * omega < 0;
  const thermal = clamp((65 - b.temp) / 15);
  const maxI = generating
    ? -Math.min(
        ((1 - b.soc) * joules) / (voc * dt),
        245 * thermal * clamp((1 - b.soc) / 0.04),
      )
    : Math.min(
        (b.soc * joules) / (voc * dt),
        540 * thermal * clamp(b.soc / 0.025),
      );
  const limit = Math.abs(maxI * (voc - resistance * maxI));
  // Motor + inverter losses. A torque-dependent loss draws current even at rest.
  const perNm = generating ? abs * 0.88 : abs / 0.93 + 4;
  const delivered = Math.min(request, limit / Math.max(0.001, perNm));
  b.limited = delivered + 1e-5 < request;
  b.torque = direction * delivered;
  b.axle = b.torque * ratio;
  b.regenNm = regen ? Math.abs(b.axle) : 0;
  b.shaftW = b.torque * omega;
  b.watts = (generating ? -1 : 1) * delivered * perNm;
  b.current =
    (2 * b.watts) / (voc + Math.sqrt(voc * voc - 4 * resistance * b.watts));
  b.volts = voc - resistance * b.current;
  const chemical = voc * b.current * dt;
  b.soc = clamp(b.soc - chemical / joules);
  b.usedWh += Math.max(0, chemical) / 3600;
  b.recoveredWh += Math.max(0, -chemical) / 3600;
  b.heatWh += (chemical - b.shaftW * dt) / 3600;
  b.temp +=
    (dt * (b.current ** 2 * resistance - 110 * (b.temp - p.air))) /
    (50000 + 3800 * p.packKWh);
  return b.axle;
}
