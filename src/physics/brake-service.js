// Illustrative dry lining and ventilated rotor dimensions, in mm.
export const gauges = {
  Pads: { nominal: 12, min: 3, max: 12.5 },
  Disc: { nominal: 28, min: 25, max: 28.2 },
};
export const sequence = ["Wheel", "Caliper", "Pads", "Disc"];
export const corners = ["FL", "FR", "RL", "RR"];
export function brakeSet() {
  return { depth: 0, Pads: 12, Disc: 28 };
}
export function brakeGain(w) {
  const { Pads, Disc } = w.parts;
  return Math.max(0.25, Math.min(1, Pads / 3, Disc / 25));
}
export function serviceBrake(car, { corner, action, part, mm }) {
  const w = car.wheels[corner];
  if (!w || !sequence.includes(part)) return "Choose a corner and component.";
  if (
    Math.hypot(car.u, car.v) > 0.04 ||
    car.wheels.some((x) => Math.abs(x.omega) > 0.3)
  )
    return "Stop the vehicle before service.";
  const set = w.parts,
    index = sequence.indexOf(part),
    removed = index < set.depth;
  const gauge = gauges[part];
  if (action === "Measure") {
    if (!gauge) return "Select Pads or Disc for a thickness check.";
    if (set.depth < index)
      return "Remove " + sequence[set.depth] + " for access.";
    const measured = set[part];
    return (
      corners[corner] +
      " · " +
      part +
      " " +
      measured.toFixed(2) +
      " mm · " +
      (measured >= gauge.min && measured <= gauge.max
        ? "Pass"
        : "Outside tolerance")
    );
  }
  if (action === "Remove") {
    if (removed) return part + " already removed.";
    if (index !== set.depth) return "Remove " + sequence[set.depth] + " first.";
    set.depth++;
  } else if (action === "Replace") {
    if (!gauge || !removed)
      return "Remove the pads or disc before replacement.";
    if (!Number.isFinite(mm) || mm < gauge.min || mm > gauge.max)
      return "Rejected · allowed " + gauge.min + "–" + gauge.max + " mm.";
    set[part] = mm;
    if (part === "Disc") w.brakeTemp = car.p.air;
    return (
      "Replacement accepted · " +
      mm.toFixed(2) +
      " mm. Install " +
      sequence[set.depth - 1] +
      "."
    );
  } else if (action === "Install") {
    if (!removed) return part + " already installed.";
    if (index !== set.depth - 1)
      return "Install " + sequence[set.depth - 1] + " first.";
    if (gauge && (set[part] < gauge.min || set[part] > gauge.max))
      return "Outside tolerance · replace " + part + ".";
    set.depth--;
  } else return "Choose a service action.";
  car.locked = car.wheels.some((x) => x.parts.depth);
  if (car.locked)
    return (
      corners[corner] +
      " · " +
      part +
      (removed ? " installed." : " removed.") +
      " Drive locked."
    );
  return "Assembly complete · ready to drive.";
}
