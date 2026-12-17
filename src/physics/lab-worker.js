import { startTrial } from "./course.js";
import { Vehicle } from "./vehicle.js";
import { sweep, tableCSV } from "./dyno.js";
let workerTicks = 0;
let pending = false,
  car,
  active = false,
  playing = true,
  scale = 1,
  last = performance.now(),
  trace = [],
  next = 0;
function publish() {
  if (!car) return;
  pending = true;
  postMessage({
    type: "road",
    state: {
      ...car.snapshot(),
      playing,
      scale,
      workerTicks,
      workerMs: performance.now(),
      engine: car.engine.snapshot(),
    },
  });
}
function record() {
  const s = car.snapshot(),
    w = s.wheels;
  const row = {
    time_s: s.time,
    distance_m: s.distance,
    grade_pct: s.courseState.grade,
    elevation_m: s.courseState.height,
    bank_deg: s.courseState.bank,
    normal_accel_m_s2: s.courseState.normalG,
    offset_m: s.courseState.offset,
    verge: Number(s.courseState.offRoad),
    speed_kmh: s.speed,
    rpm: s.rpm,
    gear: s.p.gear,
    gear_ratio: s.ratio,
    clutch_C: s.box.temperature,
    clutch_heat_J: s.heat,
    clutch_fade: s.box.fade,
    sync_error_rpm: s.box.syncError,
    sync_heat_J: s.box.syncHeat,
    shift_fault: Number(Boolean(s.box.fault)),
    outgoing_Nm: s.box.secondary,
    roll_deg: (s.roll * 180) / Math.PI,
    yaw_rate_deg_s: (s.rate * 180) / Math.PI,
    trial_peak_g: s.trial?.peakG,
    trial_complete: Number(Boolean(s.trial?.complete)),
    final_drive: s.p.final,
    throttle_pct: s.p.throttle,
    brake_pct: s.p.brake,
    steer_deg: s.steering,
    propulsion: s.p.propulsion,
    gearbox: s.p.propulsion === "Electric" ? "Fixed" : s.p.transmission,
    transmission_fault: s.box.fault,
    sector: s.courseState.sector,
    trial: s.trial?.type,
    trial_distance_m: s.trial?.distance,
    trial_interrupted: Number(Boolean(s.trial?.interrupted)),
    combined_kW: s.combinedKW,
    regen_axle_Nm: s.pack.regenNm,
    motor_rpm: s.pack.rpm,
    motor_Nm: s.pack.torque,
    motor_kW: s.pack.shaftW / 1000,
    pack_kW: s.pack.watts / 1000,
    pack_A: s.pack.current,
    pack_V: s.pack.volts,
    soc_pct: s.pack.soc * 100,
    pack_degC: s.pack.temp,
    recovered_Wh: s.pack.recoveredWh,
    used_Wh: s.pack.usedWh,
    engine_Nm: s.torque,
    clutch_Nm: s.transfer,
    slip_rpm: s.slipRPM,
    axle_Nm: s.wheelTorque,
    braking_N: s.brakeForce,
    drag_N: s.drag,
    downforce_N: s.downforce,
    ax_m_s2: s.ax,
    ay_m_s2: s.ay,
    yaw_rad: s.yaw,
    x_m: s.x,
    y_m: s.y,
  };
  w.forEach((wheel, i) => {
    const name = ["FL", "FR", "RL", "RR"][i];
    for (const k of [
      "temperature",
      "pressure",
      "wear",
      "brakeTemp",
      "fade",
      "driveTorque",
      "deflection",
      "camber",
    ])
      row[name + "_" + k] = wheel[k];
    row[name + "_pad_mm"] = wheel.parts.Pads;
    row[name + "_disc_mm"] = wheel.parts.Disc;
    row[name + "_hub_m_s"] = wheel.hubRate;
    row[name + "_arch_gap_mm"] = 1000 * wheel.archGap;
    row[name + "_damper_N"] = wheel.damperForce;
    row[name + "_tyre_mm"] = wheel.deflection * 1000;
    row[name + "_fx_N"] = wheel.fx;
    row[name + "_fy_N"] = wheel.fy;
    row[name + "_bar_N"] = wheel.barForce;
    row[name + "_bias_Nm"] = wheel.biasTorque;
    row[name + "_wet"] = Number(Boolean(wheel.wet));
    row[name + "_mu"] = wheel.mu;
    row[name + "_N"] = wheel.load;
    row[name + "_slip"] = wheel.slip;
    row[name + "_travel_mm"] = wheel.compression * 1000;
    row[name + "_brake_Nm"] = wheel.brakeTorque;
    row[name + "_rpm"] = (wheel.omega * 30) / Math.PI;
  });
  trace.push(row);
  if (trace.length > 6000) trace.shift();
}
onmessage = ({ data: { type, value } }) => {
  switch (type) {
    case "drawn":
      pending = false;
      return;
    case "dyno":
      try {
        const points = [];
        for (const point of sweep(value.seed, value.options)) {
          points.push(point);
          postMessage({ type: "point", point });
        }
        postMessage({ type: "done", points });
      } catch (error) {
        postMessage({ type: "fault", message: error.message });
      }
      return;
    case "active":
      active = value;
      last = performance.now();
      break;
    case "resetRoad":
      car = new Vehicle(value.seed, value.settings);
      if (value.profile) {
        car.x = 25;
        car.u = 25;
        for (const w of car.wheels) w.omega = car.u / car.p.radius;
      }
      workerTicks = 0;
      if (value.trial) startTrial(car, value.trial);
      trace = [];
      next = 0.1;
      record();
      playing = true;
      last = performance.now();
      break;
    case "drive":
      car.configure(value);
      break;
    case "serviceBrake":
      car.service(value);
      if (car.locked) playing = false;
      break;
    case "bump":
      car.bump();
      break;
    case "restart":
      if (car.locked || car.p.propulsion === "Electric") break;
      car.engine.start();
      playing = true;
      break;
    case "pause":
      playing = !car.locked && !playing;
      last = performance.now();
      break;
    case "scale":
      scale = value;
      break;
    case "download":
      postMessage({
        type: "download",
        csv: tableCSV(trace, Object.keys(trace[0])),
      });
      return;
  }
  if (active) publish();
};
setInterval(() => {
  const now = performance.now(),
    dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!active || !car || !playing) return;
  const runningTrial = car.trial && !car.trial.complete;
  workerTicks++;
  car.advance(dt * scale);
  if (runningTrial && car.trial.complete) {
    playing = false;
    record();
    next = car.time + 0.1;
    publish();
    return;
  }
  if (car.time >= next) {
    record();
    next += 0.1;
  }
  if (!pending) publish();
}, 1000 / 60);
