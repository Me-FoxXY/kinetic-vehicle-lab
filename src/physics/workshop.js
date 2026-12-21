// Directed access graph. Edges point to the parts that must come off first.
const access = {
  "Carbon intake plenum": [],
  "Intake runners": ["Carbon intake plenum"],
  "Exhaust headers": [],
  "Accessory drive": [],
  "Timing drive": ["Accessory drive"],
  "Cam cover": [],
  Camshaft: ["Timing drive", "Cam cover"],
  "Spark plug": [],
  Injector: [],
  Valve: ["Camshaft"],
  "Cylinder head": [
    "Intake runners",
    "Exhaust headers",
    "Camshaft",
    "Valve",
    "Spark plug",
    "Injector",
  ],
  "Oil sump": [],
  Piston: ["Cylinder head", "Oil sump"],
  "Connecting rod": ["Piston"],
  Flywheel: [],
  Crankshaft: ["Connecting rod", "Flywheel", "Timing drive", "Oil sump"],
  "Cylinder block": ["Cylinder head", "Crankshaft"],
  "Side plate": [],
  Rotor: ["Side plate"],
  "Eccentric shaft": ["Rotor"],
  "Rotor housing": ["Eccentric shaft", "Spark plug", "Injector"],
};
const individual = [
  "Piston",
  "Valve",
  "Injector",
  "Spark plug",
  "Connecting rod",
];
export function catalog(p) {
  if (p.period === 1080)
    return [
      "Side plate",
      "Rotor",
      "Eccentric shaft",
      "Rotor housing",
      "Spark plug",
      "Injector",
    ];
  return Object.keys(access)
    .slice(0, -4)
    .filter(
      (k) =>
        !(
          p.model === "T2" &&
          ["Cam cover", "Camshaft", "Valve", "Timing drive"].includes(k)
        ) && !(p.model === "D4" && k === "Spark plug"),
    );
}
export const partKey = (p, k, n) =>
  k + ":" + (p.period !== 1080 && individual.includes(k) ? n : 0);
const describe = (key) => key.replace(/:0$/, "").replace(":", " · #");
function requirements(p, key) {
  const [name, id] = key.split(":");
  return access[name]
    .filter((k) => catalog(p).includes(k))
    .flatMap((k) =>
      individual.includes(k) && !Number(id) && p.period !== 1080
        ? Array.from({ length: p.count }, (_, i) => partKey(p, k, i + 1))
        : [partKey(p, k, +id)],
    );
}
// Simulated training joint targets. These are not OEM service specifications.
export const joints = {
  "Cylinder head": [72, [2, 3, 1, 4]],
  "Side plate": [48, [1, 3, 2, 4]],
  "Connecting rod": [38, [1, 2]],
  Flywheel: [60, [1, 3, 2, 4]],
  "Cam cover": [10, [1, 3, 2, 4]],
  "Oil sump": [12, [1, 3, 2, 4]],
};
export function stripOrder(p) {
  const list = new Set();
  function visit(key) {
    if (list.has(key)) return;
    for (const dep of requirements(p, key)) visit(dep);
    list.add(key);
  }
  for (const name of catalog(p))
    for (let i = 1; i <= p.count; i++) visit(partKey(p, name, i));
  return [...list];
}
export function service(run, action) {
  const p = run.config,
    removed = run.removed,
    { name, id = 1, op } = action;
  if (op === "strip") {
    for (const k of stripOrder(p)) removed.add(k);
    run.fastening = {};
    run.stop("Workshop · assembly incomplete");
    return (
      "Stripped " +
      removed.size +
      " components. Install from the end of the list."
    );
  }
  if (op === "restore") {
    if (run.precision && removed.size)
      return "Precision build · reinstall each component.";
    run.fastening = {};
    removed.clear();
    return "Assembly complete.";
  }
  if (!catalog(p).includes(name) || id < 1 || id > p.count)
    return "Choose a component on this engine.";
  const key = partKey(p, name, id);
  if (op === "precision") {
    if (removed.size) return "Finish this assembly before changing checks.";
    run.precision = Boolean(action.enabled);
    return run.precision
      ? "Precision assembly enabled."
      : "Standard assembly enabled.";
  }
  if (op === "remove") {
    const missing = requirements(p, key).filter((k) => !removed.has(k));
    if (missing.length)
      return "Remove first · " + missing.map(describe).join(", ");
    removed.add(key);
    delete run.fastening[key];
    run.stop("Workshop · assembly incomplete");
    return "Removed " + describe(key);
  }
  if (!removed.has(key)) return "Remove this part before replacing it.";
  if (op === "install" || op === "tighten") {
    const blockers = [...removed].filter((k) =>
      requirements(p, k).includes(key),
    );
    if (blockers.length)
      return "Install first · " + blockers.map(describe).join(", ");
    if (run.precision) {
      if (name === "Piston" && run.clearance < 0.015)
        return "Fit rejected · check hot clearance.";
      if (
        name === "Connecting rod" &&
        (p.bearingClearance < 30 || p.bearingClearance > 75)
      )
        return "Fit rejected · check bearing clearance (30–75 µm).";
      const spec = joints[name];
      if (spec) {
        const [torque, sequence] = spec;
        const n = run.fastening[key]?.length ?? 0;
        if (n < sequence.length) {
          const prompt = "Bolt " + sequence[n] + " · " + torque + " N·m";
          if (op !== "tighten") return "Tighten first · " + prompt;
          if (action.bolt !== sequence[n]) return "Wrong order · " + prompt;
          if (
            !Number.isFinite(action.torque) ||
            Math.abs(action.torque - torque) > torque * 0.05
          )
            return "Torque outside ±5% · " + prompt;
          (run.fastening[key] ??= []).push(action.torque);
          return n + 1 === sequence.length
            ? "Joint checked · reinstall part."
            : "Next bolt " + sequence[n + 1] + " · " + torque + " N·m";
        }
      }
    }
    if (op === "tighten") return "No fastener pending.";
    removed.delete(key);
    if (!removed.size) run.reason = "Assembly complete · ready";
    return "Installed " + describe(key);
  }
  if (op !== "replace") return "Unknown operation";
  const worn = action.condition === "worn",
    severity = worn ? 65 : 0;
  const changes = {
    Piston: {
      ringWear: severity,
      pistonFault: severity,
      pistonOffset: action.offset ?? 0,
    },
    "Cylinder head": { gasket: severity, trimCylinder: id },
    "Oil sump": { oilLeak: worn ? 2 : 0 },
    "Spark plug": { missCylinder: Number(worn), trimCylinder: id },
    Injector: { trimFuel: worn ? -55 : 0, trimCylinder: id },
    "Accessory drive": { alternator: worn ? 20 : 100 },
    "Connecting rod": { bearingFault: severity },
    "Cylinder block": { ringWear: severity },
    "Timing drive": {
      timingSlip: 0,
      chainFault: severity,
      intakeAdvance: worn ? -12 : 0,
      exhaustAdvance: worn ? -12 : 0,
    },
    "Cam cover": { oilLeak: worn ? 1 : 0 },
    Camshaft: { lift: worn ? 65 : 100 },
    Valve: { valveLeak: worn ? 65 : 0, trimCylinder: id },
    "Exhaust headers": { backpressure: worn ? 42 : 2.5 },
    "Intake runners": { runner: worn ? 180 : 400 },
    "Carbon intake plenum": { residual: worn ? 19 : 3 },
    Flywheel: { inertia: action.inertia ?? p.inertia },
    Crankshaft: { bearingFault: severity, bearingClearance: worn ? 90 : 45 },
    "Eccentric shaft": { bearingFault: severity },
    Rotor: { ringWear: severity },
    "Rotor housing": { ringWear: severity },
    "Side plate": { oilLeak: worn ? 2 : 0 },
  }[name];
  if (
    name === "Piston" &&
    run.clearance + (p.pistonOffset - changes.pistonOffset) / 1000 < 0.015
  )
    return "Fit rejected · less than 15 µm of hot clearance.";
  const c = run.condition;
  if (!worn) {
    if (name === "Timing drive") c.chain = 0;
    if (name === "Valve") c.valve = 0;
    if (name === "Piston") c.scuff = 0;
    if (name === "Connecting rod") c.fatigue[id - 1] = 0;
    if (name === "Crankshaft" || name === "Eccentric shaft") {
      c.bearing = 0;
      run.wear = 0;
    }
    if (c.failure?.part === name && (!c.failure.id || c.failure.id === id)) {
      c.failure = null;
      run.damage = 0;
      run.reason = "Workshop · assembly incomplete";
    }
  }
  delete run.fastening[key];
  run.configure(changes);
  return (
    "Replacement fitted · " + describe(key) + " · " + (worn ? "worn" : "new")
  );
}
