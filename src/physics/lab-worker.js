import { commandPanel } from "./panels.js";
import { captureRun } from "./road-data.js";
import { startTrial } from "./course.js";
import { Vehicle } from "./vehicle.js";
import { sweep, tableCSV } from "./dyno.js";
let held = false;
let workerTicks = 0,
  entry,
  scored,
  trialRemainder = 0;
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
    density_kg_m3: s.atmosphere.density,
    ambient_kPa: s.atmosphere.pressure,
    altitude_m: s.p.altitude,
    frame_MPa: s.frame.stress,
    flex_mm: s.frame.flexMM,
    fatigue: s.frame.damage,
    rider_shift_mm: s.riderOffset * 1000,
    lean_target_rad: -s.leanTarget,
    gyro_Nm: s.gyroNm,
    sideslip_rad: s.sideslip,
    traction_factor: s.traction,
    entry_kmh: entry.entrySpeed,
    entry_mass_kg: entry.mass,
    entry_surface: entry.surface,
    entry_weather: entry.weather,
    entry_abs: Number(entry.abs),
    entry_course: entry.course,
    trial_timeout: Number(Boolean(s.trial?.timeout)),
    trial_peak_yaw_deg_s: s.trial?.peakYaw,
    skidpad_error_m: s.trial?.type === "Skidpad" ? s.trial.peakError : null,
    energy_Wh: s.driveHeat.fuelWh + s.pack.usedWh - s.pack.recoveredWh,
    fuel_Wh: s.driveHeat.fuelWh,
    oil_gear_C: s.driveHeat.oilC,
    diff_C: s.driveHeat.diffC,
    clutch_wear_pct: Math.min(100, s.p.clutchWear + s.driveHeat.wearPct),
    drive_loss_W: s.driveHeat.lossW,
    mesh_loss_J: s.driveHeat.meshJ,
    diff_bias_J: s.driveHeat.diffJ,
    drive_heat_J: s.driveHeat.inputJ,
    drive_stored_J: s.driveHeat.storedJ,
    drive_cooled_J: s.driveHeat.cooledJ,
    drive_residual_J: s.driveHeat.residualJ,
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
    motor_degC: s.pack.motorTemp,
    motor_A: s.pack.motorCurrent,
    motor_loss_W: s.pack.motorLossW,
    pack_health_pct: s.pack.health * 100,
    low_cell_V: s.pack.cellLow,
    high_cell_V: s.pack.cellHigh,
    grid_Wh: s.pack.gridWh,
    motor_share_pct: s.pack.electricShare * 100,
    rail_bar: car.engine.config.model === "D4" ? car.engine.railBar : null,
    catalyst_C: car.engine.catalyst.temperature - 273.15,
    tailpipe_CO2_g: car.engine.catalyst.co2G,
    tailpipe_CO_g: car.engine.catalyst.coG,
    tailpipe_HC_g: car.engine.catalyst.hcG,
    recovered_Wh: s.pack.recoveredWh,
    used_Wh: s.pack.usedWh,
    engine_Nm: s.torque,
    clutch_Nm: s.transfer,
    slip_rpm: s.slipRPM,
    axle_Nm: s.wheelTorque,
    braking_N: s.brakeForce,
    drag_N: s.drag,
    downforce_N: s.downforce,
    dynamics: s.p.dynamics,
    architecture: s.p.architecture,
    converter_slip_W: s.hydraulic.converterW,
    pack_pressure_fraction: s.hydraulic.pressure,
    shaft_twist_rad: s.hydraulic.twist,
    rack_force_N: s.rack?.force,
    steering_effort_Nm: s.rack?.hand,
    aero_side_N: s.airflow?.side,
    aero_front_N: s.airflow?.front,
    aero_rear_N: s.airflow?.rear,
    heave_m: s.z,
    pitch_rad: s.pitch,
    airborne_s: s.flight,
    hull_N: s.hullLoad,
    rollover: Number(s.rollover),
    lifted: s.lifted,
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
    row[name + "_abs_valve"] = wheel.valve;
    row[name + "_pressure_fraction"] = wheel.modulation;
    row[name + "_esc_fraction"] = wheel.stabilityBrake;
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
    row[name + "_patch_m2"] = wheel.patch?.area;
    row[name + "_water_lift_fraction"] = wheel.patch?.lift;
    row[name + "_bump_rad"] = wheel.bump;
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
    case "lessonHold":
      held = value;
      last = performance.now();
      return;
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
      entry = {
        ...car.p,
        entrySpeed: car.u * 3.6,
        engine: car.engine.config.model,
      };
      scored = null;
      trialRemainder = 0;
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
    case "panel":
      commandPanel(car, value);
      break;
    case "drop":
      car.drop(value);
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
    case "capture":
      try {
        postMessage({
          type: "captured",
          run: scored ?? captureRun(trace, entry, car.trial),
        });
      } catch (error) {
        postMessage({ type: "captured", error: error.message });
      }
      return;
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
  if (held || !active || !car || !playing) return;
  const runningTrial = car.trial && !car.trial.complete;
  workerTicks++;
  if (runningTrial) {
    // Quantize the scripted input stream independently of browser scheduling.
    trialRemainder += dt * scale;
    while (trialRemainder >= 0.002 && !car.trial.complete) {
      car.advance(0.002);
      trialRemainder -= 0.002;
      if (car.time + 1e-9 >= next && !car.trial.complete) {
        record();
        next += 0.1;
      }
    }
  } else car.advance(dt * scale);
  if (runningTrial && car.trial.complete) {
    playing = false;
    record();
    if (!car.trial.interrupted && !car.trial.timeout)
      scored = captureRun(trace, entry, car.trial);
    next = car.time + 0.1;
    publish();
    return;
  }
  if (!runningTrial && car.time >= next) {
    record();
    next += 0.1;
  }
  if (!pending) publish();
}, 1000 / 60);
