// Virtual 5 V, three-wire pressure transducer. Ground and signal paths
// are separated so a probe can locate the fault on either end of the loom.
export const wiring = [
  "Healthy",
  "Signal open",
  "Short to ground",
  "Supply open",
  "Ground resistance",
  "CAN disconnected",
];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export function pressureCircuit(boost, fault = 0) {
  const supply = fault === 3 ? 0 : 5;
  const ground = fault === 4 ? 0.42 : 0;
  const sensor =
    fault === 2
      ? 0
      : supply
        ? ground + (supply - ground) * (0.1 + 0.8 * clamp(boost / 160, 0, 1))
        : 0;
  const pin = fault === 1 ? 5 : sensor;
  const valid = pin >= 0.25 && pin <= 4.75;
  return {
    supply,
    ground,
    sensor,
    pin,
    valid,
    measured: valid ? clamp((pin - 0.5) * 40, 0, 160) : null,
    code: valid ? null : pin < 0.25 ? "P0237" : "P0238",
  };
}
export function busSnapshot(s, speed = 0) {
  const pin = pressureCircuit(s.systems.boost, s.config.loom);
  const values = [
    [0x05, "Coolant", "°C", s.cooling.coolant - 273.15, 1, -40, 1],
    [0x0b, "Manifold", "kPa", s.manifold / 1000, 1, 0, 1],
    [0x0c, "Crank speed", "rpm", s.rpm, 0.25, 0, 2],
    [0x0d, "Road speed", "km/h", speed, 1, 0, 1],
    [0x11, "Throttle", "%", s.config.throttle, 100 / 255, 0, 1],
    [0x42, "Supply", "V", s.systems.voltage, 0.001, 0, 2],
  ];
  const offline = s.config.loom === 5;
  const frames = values.map(([pid, label, unit, raw, step, offset, n]) => {
    const code = clamp(Math.round((raw - offset) / step), 0, 256 ** n - 1);
    const data = n === 2 ? [code >> 8, code & 255] : [code];
    return {
      pid,
      label,
      unit,
      request: [2, 1, pid, 0, 0, 0, 0, 0],
      response: offline
        ? null
        : [n + 2, 0x41, pid, ...data, ...Array(5 - n).fill(0)],
      value: offline ? null : code * step + offset,
    };
  });
  return { pin, offline, frames };
}
export const hex = (bytes) =>
  bytes?.map((v) => v.toString(16).padStart(2, "0").toUpperCase()).join(" ") ??
  "No reply";
