import { EngineRun } from "./runtime.js";
import { Vehicle } from "./vehicle.js";
import { blueprint } from "./projects.js";
import { startTrial } from "./course.js";
import { energyReference } from "./calibration.js";
import { optimize } from "./optimize.js";
import { curriculum } from "../lessons.js";

// Every checkpoint starts from a reproducible setup in the lesson worker.
// The live project never enters the worker or the exported report.
const roadCases = {
  clutch: (v) => [
    "Hatchback",
    {
      transmission: "Manual",
      gear: 1,
      auto: false,
      assist: false,
      clutch: v,
      throttle: 40,
    },
    0.2,
  ],
  gears: (v) => ["Electric", { final: v, throttle: 45 }, 0.2],
  brakes: (v) => [
    "Electric",
    { weather: v === "Rain" ? "rain" : "dry", abs: true, testSpeed: 80 },
    30,
  ],
  regen: (v) => [
    "Electric",
    { gear: v === "Drive" ? 1 : 0, auto: false, brake: 35, abs: true },
    1,
    60,
  ],
  charge: (v) => ["Electric", { gear: 0, auto: false, chargerKW: v }, 2],
  hybrid: (v) => ["Hybrid", { charge: 40, reserve: v, throttle: 60 }, 0.4],
  air: (v) => [
    "Sports sedan",
    { altitude: v, gear: 0, auto: false },
    0.002,
    100,
  ],
  ride: (v) => ["Electric", { gear: 0, auto: false }, 0.65, 36],
  rider: (v) => ["Motorcycle", { riderShift: v, steer: 4, throttle: 50 }, 3],
};
function roadPractice(id, value) {
  const [name, settings, time, start] = roadCases[id](value);
  const { engine, vehicle } = blueprint(name);
  const car = new Vehicle({ config: engine }, { ...vehicle, ...settings });
  if (start) {
    car.u = start / 3.6;
    for (const w of car.wheels) w.omega = car.u / w.radius;
  }
  if (id === "brakes") startTrial(car, "Brake");
  if (value === "Bump") car.bump();
  let travel = 0;
  const frames = [];
  const curve = [];
  function capture() {
    frames.push(
      structuredClone({ ...car.snapshot(), engine: car.engine.snapshot() }),
    );
    curve.push([
      car.time,
      id === "charge"
        ? car.pack.pluggedWh
        : id === "ride"
          ? car.wheels[0].compression * 1000
          : car.u * 3.6,
    ]);
  }
  capture();
  const step = id === "brakes" ? 0.05 : time / 40;
  while (car.time < time - 1e-8 && !car.trial?.complete) {
    car.advance(Math.min(step, time - car.time));
    travel = Math.max(
      travel,
      ...car.wheels.map((w) => Math.abs(w.compression) * 1000),
    );
    capture();
  }
  const s = car.snapshot(),
    b = s.pack;
  const readings = {
    clutch: [
      ["Engine", s.rpm, "rpm"],
      ["Slip", s.slipRPM, "rpm"],
      ["Transfer", s.transfer, "N·m"],
    ],
    gears: [
      ["Axle", b.axle, "N·m"],
      ["Motor", b.rpm, "rpm"],
      ["Speed", s.speed, "km/h"],
    ],
    brakes: [
      ["Distance", s.distance, "m"],
      ["Peak braking", s.trial?.peakG, "g"],
      ["Elapsed", s.time, "s"],
    ],
    regen: [
      ["Recovered", b.recoveredWh, "Wh"],
      ["Regen", b.regenNm, "N·m"],
      ["Speed", s.speed, "km/h"],
    ],
    charge: [
      ["From grid", b.gridWh, "Wh"],
      ["Stored", b.pluggedWh, "Wh"],
      ["Pack", b.current, "A"],
    ],
    hybrid: [
      ["Motor request", 100 * b.electricShare, "%"],
      ["Engine throttle", car.engine.config.throttle, "%"],
      ["Motor", b.torque, "N·m"],
    ],
    air: [
      ["Pressure", s.atmosphere.pressure, "kPa"],
      ["Air density", s.atmosphere.density, "kg/m³"],
      ["Drag", s.drag, "N"],
    ],
    ride: [
      ["Peak travel", travel, "mm"],
      ["Peak stress", s.frame.peak, "MPa"],
      ["Flex", s.frame.flexMM, "mm"],
    ],
    rider: [
      ["Shift", s.riderOffset * 1000, "mm"],
      ["Lean", (-s.roll * 180) / Math.PI, "°"],
      ["Lateral", s.ay, "m/s²"],
    ],
  }[id];
  const valid =
    id === "brakes"
      ? s.trial.complete && !s.trial.timeout
      : id === "charge"
        ? !value || b.gridWh > 0
        : id === "regen"
          ? value === "Drive"
            ? b.recoveredWh > 0
            : b.recoveredWh === 0
          : id === "rider"
            ? s.u > 4 && Math.abs(s.riderOffset * 1000 - value) < 1
            : true;
  const unit =
    id === "charge"
      ? "Stored Wh"
      : id === "ride"
        ? "Front travel mm"
        : "Speed km/h";
  return {
    frames,
    result: {
      road: frames.at(-1),
      readings,
      curve,
      axis: unit + " · seconds",
      valid,
    },
  };
}
function enginePractice(id, v) {
  const patch = {
    motion: { model: "V12", rpm: v },
    fuel: { rpm: 4000, slowFuel: v },
    diesel: { model: "D4", pulses: 3, rail: 1300, pilotPct: v, transient: 1 },
    oil: { oilLeak: v, rpm: 3000 },
    cooling: { rpm: 3800, throttle: 90, pumpSpeed: v },
    boost: {
      induction: "super",
      blowerRatio: v,
      throttle: 100,
      rpm: 3500,
      transient: 1,
    },
    exhaust: { catAge: v },
    circuit: { electrical: v === "Healthy" ? 120 : 1200, fuseRating: 20 },
    repair: { missCylinder: v === "Baseline" ? 0 : 1, trimCylinder: 1 },
    vibration: { rpm: v },
    dyno: { rpm: v, throttle: 80 },
    fit: { rpm: 5760 },
    search: { ...blueprint("Sports sedan").engine, throttle: 80 },
  }[id];
  const run = new EngineRun({ model: "I4", variation: 0, ...patch });
  let report;
  if (id === "repair" && v === "Service") {
    for (const op of ["remove", "replace", "install"])
      run.service({ op, name: "Spark plug", id: 1, condition: "new" });
    run.configure({ mode: "governed" });
    report = run.repairs;
  }
  if (id === "fit") report = energyReference().at(-1);
  if (id === "search") {
    const { engine, vehicle } = blueprint("Sports sedan");
    report = optimize({
      seed: { config: engine },
      road: vehicle,
      limit: v,
      goal: "torque",
    });
    if (report.best) run.configure(report.best.patch);
  }
  if (id === "circuit") {
    run.advance(0.25);
    if (v === "Repair") {
      run.stop();
      run.configure({ electrical: 120 });
      run.service({ op: "fuse" });
      run.configure({ mode: "governed" });
      run.advance(0.25);
    }
  }
  if (id === "oil" || id === "exhaust") run.advance(1);
  if (id === "cooling") run.advance(3);
  const angle = ["cycle", "valves", "spark"].includes(id)
    ? v
    : id === "motion"
      ? 90
      : 375;
  run.angle = angle;
  const s = run.snapshot(),
    c = s.assembly.cylinders[0],
    m = s.assembly.metrics;
  let readings;
  switch (id) {
    case "repair":
      readings = [
        ["Torque", m.torque, "N·m"],
        ["Peak", s.metrics.peakPressure / 1e5, "bar"],
        ["Misfires", s.assembly.cylinders.filter((c) => c.misfire).length, ""],
      ];
      break;
    case "vibration": {
      const { order, hz, amplitude } = s.harmonics[0];
      readings = [
        ["Order", order, "×"],
        ["Frequency", hz, "Hz"],
        ["Peak", amplitude, "N·m"],
      ];
      break;
    }
    case "motion":
      readings = [
        ["Travel", c.x * 1000, "mm"],
        ["Velocity", c.velocity, "m/s"],
        ["Acceleration", c.acceleration, "m/s²"],
      ];
      break;
    case "cycle":
    case "spark":
      readings = [
        ["Pressure", c.pressure / 1e5, "bar"],
        ["Gas", c.temperature, "K"],
        ["Burned", 100 * c.burned, "%"],
      ];
      break;
    case "valves":
      readings = [
        ["Intake lift", c.intakeLift * 1000, "mm"],
        ["Exhaust lift", c.exhaustLift * 1000, "mm"],
        ["Cam", c.camAngle, "°"],
      ];
      break;
    case "fuel":
      readings = [
        ["Vapour at spark", 100 * run.cycle.combustion.vaporFraction, "%"],
        ["Film", s.metrics.wallFilmKg * 1e6, "mg"],
        ["Torque", m.torque, "N·m"],
      ];
      break;
    case "diesel":
      readings = [
        ["Pilot", s.shots[0].mass * 1e6, "mg"],
        ["Main", s.shots[1].mass * 1e6, "mg"],
        ["Rail", s.rail.bar, "bar"],
      ];
      break;
    case "oil":
      readings = [
        ["Splash", s.oil.splashFlow * 60000, "L/min"],
        ["Lost", s.oil.leakedLitres * 1000, "mL"],
        ["Gallery", s.oil.pressure / 1e5, "bar"],
      ];
      break;
    case "cooling":
      readings = ["head", "coolant", "wall"].map((k) => [
        k,
        s.thermal[k] - 273.15,
        "°C",
      ]);
      break;
    case "boost":
      readings = [
        ["Boost", s.systems.boost, "kPa"],
        ["Drive", (s.systems.compressorWork * m.airKgPerSecond) / 1000, "kW"],
        ["Bypass", s.systems.bypass * 100, "%"],
      ];
      break;
    case "exhaust":
      readings = [
        ["CO out", s.catalyst.coGps * 1000, "mg/s"],
        ["Converted", 100 * s.catalyst.conversion, "%"],
        ["Catalyst", s.catalyst.temperature - 273.15, "°C"],
      ];
      break;
    case "circuit":
      readings = [
        ["Branch", s.systems.branchA, "A"],
        ["Load", s.systems.loadV, "V"],
        ["Fuse heat", s.systems.fuseHeat * 100, "%"],
      ];
      break;
    case "fit":
      readings = [
        ["Measured", report.measured, "N·m"],
        ["Estimate", v === "Raw" ? report.baseline : report.predicted, "N·m"],
        [
          "Residual",
          (v === "Raw" ? report.baseline : report.predicted) - report.measured,
          "N·m",
        ],
      ];
      break;
    case "search":
      readings = [
        ["Tested", report.rows.length, ""],
        ["Eligible", report.rows.filter((r) => !r.reason).length, ""],
        ["Baseline", report.baseline.score, "N·m"],
      ];
      break;
    default:
      readings = [
        ["Torque", m.torque, "N·m"],
        ["Output", m.power / 1000, "kW"],
        ["Efficiency", m.efficiency * 100, "%"],
      ];
  }
  const valid =
    !s.stopped &&
    s.angle === angle &&
    (id !== "circuit" || s.systems.fuseOpen === (v === "Overload")) &&
    (id !== "search" || Boolean(report.best) === (v === 140));
  const curve = run.cycle.samples
    .filter((s, i) => i % 6 === 0)
    .map((s) => [
      s.angle,
      id === "valves" ? s.intakeLift * 1000 : s.pressure / 1e5,
    ]);
  const result = {
    engine: s,
    readings,
    curve,
    axis:
      id === "valves" ? "Intake lift mm · crank °" : "Pressure bar · crank °",
    valid,
    report,
  };
  if (id === "vibration") {
    result.curve = s.harmonics
      .map((h) => [h.order, h.amplitude])
      .sort((a, b) => a[0] - b[0]);
    result.axis = "Peak N·m · shaft order";
    result.report = s.harmonics;
  }
  return { run, result };
}
export function practice(id, value) {
  const lesson = curriculum.find((l) => l.id === id);
  if (!lesson?.targets.includes(value)) throw Error("Unknown lesson setting");
  const experiment = roadCases[id]
    ? roadPractice(id, value)
    : enginePractice(id, value);
  const r = experiment.result;
  if (!r.valid || r.readings.some(([, v]) => !Number.isFinite(v)))
    throw Error("Unexpected result for " + id + " · " + value);
  return experiment;
}
