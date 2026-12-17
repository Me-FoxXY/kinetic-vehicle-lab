const spec = (
  name,
  order,
  banks,
  angle,
  inertia,
  load,
  oilCharge,
  settings = {},
  period = 720,
) => ({
  name,
  order,
  banks,
  angle,
  inertia,
  load,
  oilCharge,
  settings,
  period,
  interval: period / order.length,
  rows: order.length / banks,
});
function multiRotor(n) {
  const order = Array.from(
    { length: n * 3 },
    (_, i) => 1 + 3 * (i % n) + Math.floor(i / n),
  );
  return {
    ...spec(
      "Wankel · " + n + " rotors",
      order,
      1,
      0,
      0.16 + 0.11 * n,
      26 * n,
      3 + n,
      { compression: 9.5, injectorFlow: 650 },
      1080,
    ),
    rotors: n,
  };
}
function radial(n) {
  return {
    ...spec(
      "Radial · " + n,
      Array.from({ length: n }, (_, i) => 1 + ((2 * i) % n)),
      n,
      0,
      0.09 * n,
      12 * n,
      n,
    ),
    radial: true,
  };
}
export function bankAngle(s, i) {
  if (s.radial) return (i * 360) / s.banks;
  return s.banks === 1
    ? 0
    : (s.angle * (2 * i - (s.banks - 1))) / (s.banks - 1);
}
export function bankOffset(s, i) {
  if (s.radial) return (i - (s.banks - 1) / 2) * 0.055;
  if (s.banks === 4) return (i - 1.5) * (s.split ? 0.38 : 0.19);
  return s.banks === 1 ? 0 : (i ? 1 : -1) * (s.split ? 0.28 : 0.12);
}
export const layouts = {
  V10: spec("V10", [1, 6, 5, 10, 2, 7, 3, 8, 4, 9], 2, 36, 0.58, 120, 7),
  V16: spec(
    "V16",
    [1, 9, 5, 13, 3, 11, 7, 15, 2, 10, 6, 14, 4, 12, 8, 16],
    2,
    22.5,
    0.84,
    192,
    10,
  ),
  W12: {
    ...spec(
      "W12",
      [1, 4, 7, 10, 3, 6, 9, 12, 2, 5, 8, 11],
      4,
      60,
      0.64,
      144,
      8,
    ),
    split: true,
  },
  W16: spec(
    "W16",
    [1, 5, 9, 13, 4, 8, 12, 16, 2, 6, 10, 14, 3, 7, 11, 15],
    4,
    67.5,
    0.86,
    192,
    10,
  ),
  A7: radial(7),
  A9: radial(9),
  R2: multiRotor(2),
  R3: multiRotor(3),
  R4: multiRotor(4),
  S1: spec("Single · 196 cc", [1], 1, 0, 0.25, 4, 1, {
    bore: 68,
    stroke: 54,
    compression: 8.5,
    rod: 120,
    injectorFlow: 240,
    idleTarget: 1150,
    starterTorque: 60,
  }),
  I3: spec("Inline-three", [1, 3, 2], 1, 0, 0.27, 36, 3.5),
  I6: spec("Inline-six", [1, 5, 3, 6, 2, 4], 1, 0, 0.46, 72, 5.5),
  V8: spec("V8 · cross-plane", [1, 5, 4, 8, 6, 3, 7, 2], 2, 45, 0.52, 96, 6),
  V8F: spec("V8 · flat-plane", [1, 5, 3, 7, 4, 8, 2, 6], 2, 45, 0.49, 96, 6),
  B4: { ...spec("Boxer-four", [1, 4, 3, 2], 2, 90, 0.32, 48, 4), split: true },
  D4: spec("Diesel · I4", [1, 3, 4, 2], 1, 0, 0.39, 64, 5, {
    compression: 17,
    afr: 20,
    fuelLhv: 42.6,
    delivery: "direct",
    rail: 1200,
    pulses: 2,
    injectorFlow: 950,
    burnDuration: 25,
    spark: 0,
    starterTorque: 260,
  }),
  T2: spec(
    "Two-stroke",
    [1],
    1,
    0,
    0.25,
    8,
    1,
    {
      stroke: 60,
      bore: 72,
      compression: 10,
      rod: 120,
      delivery: "direct",
      rail: 90,
      injectorFlow: 650,
      starterTorque: 130,
      idleTarget: 1200,
    },
    360,
  ),
  R1: spec(
    "Wankel · 1 rotor",
    [1, 2, 3],
    1,
    0,
    0.27,
    26,
    4,
    { compression: 9.5, bore: 86, stroke: 86, injectorFlow: 650 },
    1080,
  ),

  V12: {
    name: "V12",
    order: [1, 7, 5, 11, 3, 9, 6, 12, 2, 8, 4, 10],
    banks: 2,
    rows: 6,
    angle: 30,
    interval: 60,
    inertia: 0.65,
    load: 144,
    oilCharge: 8,
  },
  V6: {
    split: true,
    name: "V6",
    order: [1, 4, 2, 5, 3, 6],
    banks: 2,
    rows: 3,
    angle: 30,
    interval: 120,
    inertia: 0.42,
    load: 72,
    oilCharge: 5,
  },
  I4: {
    name: "Inline-four",
    order: [1, 3, 4, 2],
    banks: 1,
    rows: 4,
    angle: 0,
    interval: 180,
    inertia: 0.31,
    load: 48,
    oilCharge: 4,
  },
};
export function layout(p) {
  return Object.hasOwn(layouts, p.model) ? layouts[p.model] : layouts.V12;
}
export function preset(model) {
  const { inertia, load, oilCharge, settings } = layout({ model });
  return { ...settings, model, inertia, load, oilCharge, trimCylinder: 1 };
}
export function pinOffset(spec, index) {
  return (
    spec.order.indexOf(index + 1) * -spec.interval +
    (spec.period === 360 ? 180 : 0) +
    bankAngle(spec, Math.floor(index / spec.rows))
  );
}
