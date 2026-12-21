import { normalize } from "./engine.js";
import { layouts } from "./layout.js";
import { defaultsRoad } from "./vehicle.js";
import { environments } from "./course.js";

export const blueprints = {
  Coupe: ["V12", 1580, 52, 2.72, 1.64, 0.52, 2.1, 0.32, "RWD"],
  Hatchback: ["I3", 1120, 61, 2.53, 1.49, 0.53, 2.03, 0.3, "FWD"],
  "Sports sedan": ["I6", 1720, 51, 2.86, 1.61, 0.51, 2.24, 0.28, "RWD"],
  Supercar: ["V10", 1480, 43, 2.65, 1.72, 0.38, 1.91, 0.34, "AWD"],
  SUV: ["V6", 2110, 55, 2.94, 1.72, 0.73, 2.85, 0.38, "AWD"],
  Electric: ["I4", 1930, 48, 2.88, 1.62, 0.46, 2.28, 0.24, "RWD"],
  Hybrid: ["I4", 1540, 58, 2.7, 1.55, 0.51, 2.19, 0.26, "FWD"],
  Pickup: ["D4", 2250, 56, 3.17, 1.74, 0.77, 3, 0.44, "AWD"],
  Motorcycle: ["I4", 275, 49, 1.42, 0, 0.62, 0.62, 0.58, "RWD"],
};
export function blueprint(architecture) {
  if (!Object.hasOwn(blueprints, architecture))
    throw Error("Unknown vehicle architecture");
  const [model, mass, front, wheelbase, track, cg, area, drag, drive] =
    blueprints[architecture];
  const bike = architecture === "Motorcycle";
  const engine = normalize({
    model,
    ...(bike ? { bore: 65, stroke: 50, compression: 11 } : {}),
    ...(architecture === "Pickup" ? { induction: "turbo" } : {}),
  });
  const vehicle = {
    ...defaultsRoad,
    architecture,
    dynamics: "Advanced",
    mass,
    front,
    wheelbase,
    track,
    cg,
    area,
    drag,
    drive,
    propulsion: ["Electric", "Hybrid"].includes(architecture)
      ? architecture
      : "Combustion",
    ...(bike
      ? {
          transmission: "DCT",
          capacity: 150,
          unsprung: 10,
          tyreWidth: 150,
          brakeMax: 260,
          spring: 19,
          damping: 1.2,
          final: 4.8,
          frontBar: 0,
          rearBar: 0,
          radius: 0.31,
          downforce: 0,
          wingAngle: 0,
        }
      : {}),
    ...(architecture === "Supercar" ? { wingAngle: 15, downforce: 0.55 } : {}),
    ...(architecture === "Hybrid" ? { adaptiveBlend: 75 } : {}),
    ...(architecture === "Electric"
      ? { motorKW: 210, motorNm: 390, packKWh: 82 }
      : {}),
    ...(mass > 1900 ? { spring: 54, damping: 4.6, brakeMax: 2050 } : {}),
  };
  return { engine, vehicle };
}
export const roadChoices = {
  drive: ["RWD", "AWD", "FWD"],
  transmission: ["Automatic", "Manual", "DCT", "CVT"],
  dynamics: ["Standard", "Advanced"],
  weather: ["dry", "rain", "storm"],
  suspension: ["wishbone", "strut"],
  propulsion: ["Combustion", "Hybrid", "Electric"],
  surface: ["asphalt", "gravel", "snow", "ice", "concrete"],
  view: ["Chassis", "Body", "Exploded", "Cutaway", "Chase", "Cockpit"],
  course: [
    "Bench",
    "Straight",
    "Bends",
    "Proving ground",
    ...Object.keys(environments),
  ],
  architecture: Object.keys(blueprints),
};
export function project(name, engine, vehicle, bounds = {}) {
  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.length > 64 ||
    !Object.hasOwn(layouts, engine?.model) ||
    !vehicle
  )
    throw Error("Invalid project details");
  const e = {};
  const baseline = normalize({ model: engine.model });
  for (const key of Object.keys(baseline)) {
    const value = engine[key];
    if (value === undefined) continue;
    if (baseline[key] === null) {
      if (
        value !== null &&
        (!Array.isArray(value) ||
          value.length !== 25 ||
          !value.every(Number.isFinite))
      )
        throw Error("Invalid ECU table");
    } else if (
      typeof value !== typeof baseline[key] ||
      (typeof value === "number" && !Number.isFinite(value))
    )
      throw Error("Invalid engine setting " + key);
    e[key] = value;
  }
  const config = normalize(e);
  if (config.rod <= config.stroke / 2 || !Number.isInteger(config.loom))
    throw Error("Invalid engine geometry or wiring");
  const road = { ...defaultsRoad };
  const bike =
    vehicle.architecture === "Motorcycle"
      ? blueprint("Motorcycle").vehicle
      : null;
  for (const key of Object.keys(road)) {
    const value = vehicle[key];
    if (value === undefined) continue;
    const range =
      vehicle.architecture === "Motorcycle" &&
      ["mass", "track", "wheelbase", "area", "unsprung", "brakeMax"].includes(
        key,
      )
        ? [bike[key], bike[key]]
        : bounds[key];
    if (
      typeof value !== typeof road[key] ||
      (roadChoices[key] && !roadChoices[key].includes(value)) ||
      (typeof value === "number" &&
        (!Number.isFinite(value) ||
          (range && (value < range[0] || value > range[1]))))
    )
      throw Error("Invalid vehicle setting " + key);
    road[key] = value;
  }
  if (
    road.mass < 240 ||
    road.mass > 2600 ||
    road.unsprung < 8 ||
    road.unsprung > 75 ||
    road.mass <= road.unsprung * 6 ||
    road.wheelbase < 1.3 ||
    road.wheelbase > 3.2 ||
    road.radius < 0.28 ||
    road.radius > 0.39 ||
    road.track > 1.95 ||
    (road.architecture !== "Motorcycle" && road.track < 1.45)
  )
    throw Error("Check chassis dimensions and mass");
  if (road.architecture === "Motorcycle") {
    if (
      road.track !== 0 ||
      road.drive !== "RWD" ||
      road.dynamics !== "Advanced"
    )
      throw Error("Motorcycle requires single track, RWD and Advanced");
  }
  // Never restore live pedal positions or an active trial.
  Object.assign(road, {
    gear: 1,
    auto: road.transmission !== "Manual",
    throttle: 0,
    brake: 0,
    steer: 0,
  });
  return {
    schema: "kinetic/1",
    name: name.trim(),
    engine: config,
    vehicle: road,
  };
}
export function readProject(text, bounds) {
  if (text.length > 100000) throw Error("Project exceeds 100 kB");
  const data = JSON.parse(text);
  if (data?.schema !== "kinetic/1") throw Error("Unsupported project format");
  return project(data.name, data.engine, data.vehicle, bounds);
}
