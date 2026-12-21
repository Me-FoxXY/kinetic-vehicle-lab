import { environment } from "./environment.js";
import { railLoads } from "./structure.js";
import {
  dynamicsDefaults,
  newDrive,
  fluidDrive,
  patch,
  combined,
  rack,
  corner,
  aero,
  hull,
} from "./dynamics.js";
import { newPanels, movePanels } from "./panels.js";
import { rideDefaults, verticalStep, relaxForce } from "./ride.js";
import {
  pulleyRadii,
  gearboxDefaults,
  gearbox,
  gearRatio,
  requestShift,
  updateGear,
  outgoingImpulse,
} from "./transmission.js";
import { heatState, drivelineHeat } from "./driveline-heat.js";
import {
  chassis,
  controls,
  wheelSetup,
  thermalWheel,
  grip,
  surfaceGrip,
  weatherGrip,
} from "./chassis.js";
import { brakeGain, brakeSet, serviceBrake } from "./brake-service.js";
import {
  electricDefaults,
  newPack,
  stepMotor,
  assistShare,
} from "./traction.js";
import { copyEngine } from "./dyno.js";
import {
  courseState,
  roadFrame,
  verge,
  sector,
  trackHeight,
  trialDriver,
  interruptTrial,
  splitGrip,
  sampleTrial,
} from "./course.js";
const G = 9.80665,
  rad = Math.PI / 180,
  rpmToRad = Math.PI / 30,
  defaultWheelI = 1.55;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const wrap = (a) => a % (2 * Math.PI);
export const ratios = [0, 3.6, 2.23, 1.56, 1.19, 0.96, 0.78];
export const defaultsRoad = {
  ...dynamicsDefaults,
  ...chassis,
  ...rideDefaults,
  ...gearboxDefaults,
  ...electricDefaults,
  altitude: 0,
  roadHumidity: 0,
  testSpeed: 80,
  course: "Bench",
  view: "Body",
  vectors: false,
  mass: 1580,
  front: 52,
  wheelbase: 2.72,
  track: 1.64,
  cg: 0.52,
  radius: 0.335,
  spring: 36,
  damping: 3.2,
  grip: 1,
  rolling: 0.013,
  drag: 0.32,
  area: 2.1,
  downforce: 0.12,
  grade: 0,
  brakeMax: 1600,
  bias: 62,
  capacity: 640,
  final: 3.42,
  efficiency: 93,
  ...Object.fromEntries(ratios.slice(1).map((n, i) => ["ratio" + (i + 1), n])),
  auto: true,
  assist: true,
  gear: 1,
  clutch: 100,
  brake: 0,
  steer: 0,
  throttle: 0,
};
export function ackermann(deg, base, track) {
  if (!deg) return [0, 0];
  const radius = base / Math.tan(deg * rad);
  return [
    Math.atan(base / (radius - track / 2)),
    Math.atan(base / (radius + track / 2)),
  ];
}
export function tyre(vx, vy, surface, load, mu) {
  // Regularize the slip denominator near rest to avoid a low speed singularity.
  const slip = (surface - vx) / Math.max(3, Math.abs(vx), Math.abs(surface));
  const angle = Math.atan2(vy, Math.max(2, Math.abs(vx)));
  const x = 10 * slip,
    y = -7 * angle;
  const scale = (load * mu) / Math.sqrt(1 + x * x + y * y);
  return { slip, angle, fx: x * scale, fy: y * scale };
}
// Opposing wheel moments are bounded by the angular momentum available.
function afterBrake(w, drive, dt) {
  const free = w.free + (drive * dt) / w.inertia;
  return free - clamp(free, -w.resistance, w.resistance);
}
function roadProfile(d) {
  if (d < 0 || d > 1.6) return 0;
  return 0.0275 * (1 - Math.cos((2 * Math.PI * d) / 1.6));
}
export class Vehicle {
  constructor(seed = {}, settings = {}) {
    this.p = { ...defaultsRoad, ...settings };
    const p = this.p;
    if (p.propulsion === "Electric" && p.gear > 0) p.gear = 1;
    if (settings.transmission === "Manual") p.auto = false;
    if (!settings.transmission && !p.auto) p.transmission = "Manual";
    this.box = gearbox(p);
    this.driveHeat = heatState(p);
    this.panels = newPanels();
    this.hydraulic = newDrive();
    this.flight = 0;
    this.rollover = false;
    this.lifted = 0;
    this.frame = {
      stress: 0,
      peak: 0,
      flexMM: 0,
      damage: 0,
      direction: 0,
      halfCycles: 0,
    };
    this.riderOffset = this.gyroNm = this.leanTarget = 0;
    this.pack = newPack(p);
    this.locked = false;
    this.carriers = [0, 0];
    this.serviceNote = "Stop the vehicle and remove a wheel to begin.";
    this.seaLevel = seed.config?.ambientPressure ?? 101.325;
    this.atmosphere = environment(p, this.seaLevel);
    this.engine = copyEngine(seed, {
      ambientPressure: this.atmosphere.pressure,
      humidity: p.roadHumidity,
      ambientTemp: p.air,
      mode: "free",
      rpm: seed.config?.idleTarget ?? 850,
      throttle: this.enginePedal(),
      load: 0,
    });
    if (p.propulsion === "Electric") this.engine.stop("Electric drive");
    this.x =
      this.y =
      this.yaw =
      this.u =
      this.v =
      this.rate =
      this.distance =
      this.time =
        0;
    this.z = this.roll = this.pitch = this.dz = this.droll = this.dpitch = 0;
    this.ax = this.ay = this.drag = this.downforce = this.steering = 0;
    this.shaft =
      this.input =
      this.crank =
      this.transfer =
      this.wheelTorque =
      this.heat =
      this.loss =
      this.slipRPM =
        0;
    this.engagement =
      this.shift =
      this.brakeForce =
      this.brakeDistance =
      this.elapsed100 =
        0;
    this.zero100 = null;
    this.braking = false;
    this.bumpAt = Infinity;
    this.wheels = Array.from({ length: 4 }, (_, i) => ({
      inertia: p.architecture === "Motorcycle" ? 0.34 : defaultWheelI,
      parts: brakeSet(),
      temperature: p.air,
      brakeTemp: p.air,
      modulation: 1,
      pressure: p.pressure,
      wear: 0,
      fade: 1,
      share: 0,
      driveTorque: 0,
      camber: 0,
      offset: 0,
      deflection: 0,
      radius: p.radius,
      stabilityBrake: 0,
      omega: 0,
      rotation: 0,
      steer: 0,
      compression: 0,
      road: 0,
      hubZ: 0,
      hubRate: 0,
      hubHeight: p.radius,
      archGap: 0.75 - 2 * p.radius,
      damperForce: 0,
      slip: 0,
      angle: 0,
      fx: 0,
      fy: 0,
      brakeTorque: 0,
      load: (p.mass * G * (i < 2 ? p.front : 100 - p.front)) / 200,
    }));
  }
  service(action) {
    if (action.action !== "Measure") interruptTrial(this);
    return (this.serviceNote = serviceBrake(this, action));
  }
  enginePedal() {
    return this.p.throttle * (1 - assistShare(this.p, this.pack));
  }
  get ratio() {
    return gearRatio(this.p, this.box);
  }
  configure(changes) {
    if (
      Object.keys(changes).some(
        (key) =>
          key !== "view" && key !== "vectors" && changes[key] !== this.p[key],
      )
    )
      interruptTrial(this);
    if (changes.transmission && changes.transmission !== this.p.transmission) {
      this.p.transmission = changes.transmission;
      this.shift = this.engagement = this.box.outgoing = this.box.overlap = 0;
      this.p.auto = changes.transmission !== "Manual";
      if (this.p.auto && (this.p.gear < 1 || changes.transmission === "CVT"))
        this.p.gear = 1;
    }
    if (changes.gear !== undefined && changes.gear !== this.p.gear)
      requestShift(this, changes.gear);
    if (changes.propulsion === "Combustion")
      Object.assign(this.pack, {
        gridW: 0,
        motorLossW: 0,
        copperW: 0,
        ironW: 0,
        inverterW: 0,
        axle: 0,
        shaftW: 0,
        watts: 0,
        torque: 0,
        current: 0,
        regenNm: 0,
        limited: false,
        rpm: 0,
      });
    const wasEV = this.p.propulsion === "Electric";
    if (
      ["dynamics", "transmission", "propulsion"].some(
        (k) => k in changes && changes[k] !== this.p[k],
      ) ||
      changes.transmission
    )
      this.hydraulic = newDrive();
    Object.assign(this.p, changes);
    if (["altitude", "roadHumidity", "air"].some((k) => k in changes)) {
      this.atmosphere = environment(this.p, this.seaLevel);
      this.engine.configure({
        ambientPressure: this.atmosphere.pressure,
        humidity: this.p.roadHumidity,
        ambientTemp: this.p.air,
      });
    }
    if (changes.dynamics === "Standard") {
      this.rack = null;
      this.airflow = null;
      this.rollover = false;
      this.hullLoad = 0;
      for (const w of this.wheels) {
        w.patch = null;
        w.bump = 0;
      }
    }
    if (
      changes.charge !== undefined ||
      changes.packKWh !== undefined ||
      changes.initialHealth !== undefined
    )
      this.pack = newPack(this.p);
    const ev = this.p.propulsion === "Electric";
    if (ev && this.p.gear > 0) this.p.gear = 1;
    if (ev !== wasEV) {
      this.engagement = 0;
      if (ev) this.engine.stop("Electric drive");
      else this.engine.start();
    }
    if (this.engine.config.throttle !== this.enginePedal())
      this.engine.configure({ throttle: this.enginePedal() });
    if (changes.auto && this.p.gear < 1) this.configure({ gear: 1 });
  }
  drop(tilt) {
    if (
      this.locked ||
      this.p.dynamics !== "Advanced" ||
      Math.hypot(this.u, this.v) > 0.1 ||
      this.p.throttle ||
      (this.trial && !this.trial.complete) ||
      this.flight > 0 ||
      this.rollover
    )
      return;
    this.roll = tilt ? 1.23 : 0;
    this.z = tilt ? 0.85 : 0.25;
    this.droll = tilt ? 3.8 : 0;
    this.dz = 0;
    this.wheels.forEach((w, i) => {
      const y = (i % 2 ? -1 : 1) * this.p.track * 0.5;
      w.hubZ =
        this.z +
        y * Math.sin(this.roll) +
        this.p.cg * (1 - Math.cos(this.roll));
      w.hubRate =
        this.droll *
        (y * Math.cos(this.roll) + this.p.cg * Math.sin(this.roll));
    });
  }
  bump() {
    interruptTrial(this);
    this.bumpAt = this.distance + 1;
  }
  advance(seconds) {
    if (this.locked) return;
    const e = this.engine;
    if (
      this.p.propulsion === "Hybrid" &&
      Math.abs(e.config.throttle - this.enginePedal()) > 0.1
    )
      e.configure({ throttle: this.enginePedal() });
    if (this.trial && !this.trial.complete && seconds > 0.002) {
      // Stop both solvers near the first crossing instead of finishing a display frame.
      while (seconds > 1e-9 && !this.trial.complete) {
        const dt = Math.min(seconds, 0.002);
        this.advance(dt);
        seconds -= dt;
      }
      return;
    }
    const start = this.time;
    if (!e.stopped) e.advance(seconds, this);
    seconds -= this.time - start;
    if (e.stopped)
      while (seconds > 1e-9) {
        const dt = Math.min(0.001, seconds);
        this.step(dt, 0, 0, e.config.inertia);
        seconds -= dt;
      }
  }
  step(dt, rpm, torque, inertia) {
    const p = this.p,
      ws = this.wheels;
    this.time += dt;
    movePanels(this, dt);
    const bike = p.architecture === "Motorcycle";
    const wheelI = ws[0].inertia;
    const advanced = p.dynamics === "Advanced";
    const automatic =
      advanced &&
      p.transmission === "Automatic" &&
      !this.engine.stopped &&
      p.propulsion !== "Electric";
    const frontShare =
      p.drive === "FWD" ? 1 : p.drive === "AWD" ? p.frontSplit / 100 : 0;
    let drivenSpeed = 0,
      reflected = 0;
    for (let i = 0; i < 4; i++) {
      const w = ws[i];
      w.share = (i < 2 ? frontShare : 1 - frontShare) / 2;
      drivenSpeed += w.share * w.omega;
      reflected += (w.share * w.share) / wheelI;
    }
    trialDriver(this);
    controls(this, dt);
    for (const [i, w] of ws.entries()) {
      w.pedal =
        p.brakeMax *
        p.brake *
        0.0002 *
        (i < 2 ? p.bias : 100 - p.bias) *
        brakeGain(w);
    }
    const electric = p.propulsion !== "Combustion";
    const assistTorque = electric ? stepMotor(this, drivenSpeed, dt) : 0;
    const syncBefore = this.box.syncHeat;
    updateGear(this, dt, drivenSpeed);
    const box = this.box;
    const ratio = this.ratio * p.final,
      omega = rpm * rpmToRad,
      inputSpeed = drivenSpeed * ratio;
    const assist = p.assist || p.auto;
    const target =
      !ratio ||
      (this.shift >= 0.16 && !box.outgoing) ||
      box.fault ||
      this.engine.stopped ||
      this.engine.starter ||
      (assist &&
        (Math.abs(inputSpeed) > 5900 * rpmToRad ||
          (p.throttle === 0 && inputSpeed < 1000 * rpmToRad)))
        ? 0
        : assist
          ? clamp((rpm - 760) / 800, 0, 1)
          : p.clutch / 100;
    this.engagement += clamp(target - this.engagement, -dt * 14, dt * 5);
    if (!ratio || this.engine.stopped || box.fault) this.engagement = 0;
    const capacityLimit =
      this.engagement *
      p.capacity *
      this.traction *
      box.fade *
      Math.max(0, 1 - (p.clutchWear + this.driveHeat.wearPct) / 100);
    const oldDrive = box.outgoing
      ? outgoingImpulse(
          this,
          dt,
          omega + (torque * dt) / inertia,
          drivenSpeed,
          reflected,
          inertia,
          capacityLimit,
        )
      : 0;
    torque -= box.secondary;
    if (advanced) this.rack = rack(this, dt);
    else this.steering += clamp(p.steer - this.steering, -dt * 85, dt * 85);
    const lastFork = ws[0].steer;
    const angles = ackermann(this.steering, p.wheelbase, p.track);
    if (bike) {
      // Transient countersteer as the rider starts the lean.
      const nudge =
        clamp((p.steer - this.steering) * 0.6, -3, 3) *
        Math.min(1, Math.abs(this.u) / 8);
      angles.fill((this.steering - nudge) * rad);
    }
    const speed = Math.hypot(this.u, this.v);
    const q = 0.5 * this.atmosphere.density * speed * speed * p.area;
    this.drag = q * p.drag;
    this.downforce = q * p.downforce;
    this.airflow = advanced ? aero(this) : null;
    if (advanced) {
      this.drag = Math.abs(this.airflow.drag);
      this.downforce = this.airflow.front + this.airflow.rear;
    }
    const frame = roadFrame(this);
    const weight = Math.max(0, p.mass * frame.normalG);
    const sprung = p.mass - 4 * p.unsprung;
    let fx = 0,
      fy = 0,
      mz = 0,
      fz = -this.downforce,
      mp = 0,
      mr = 0;
    if (advanced) {
      const body = bike ? { force: 0, moment: 0 } : hull(this);
      this.hullLoad = body.force;
      this.rollover ||= Math.cos(this.roll) < 0;
      fz += body.force;
      mr += body.moment + this.airflow.roll;
      mp += this.airflow.pitch;
      fy += this.airflow.side;
      fx -= this.airflow.drag;
      mz += this.airflow.yaw;
      const drag = (0.5 * body.force) / Math.max(1, speed);
      fx -= drag * this.u;
      fy -= drag * this.v;
    }
    const braking = p.brake > 0;
    // At rest, static contact can support a grade up to both brake and
    // tyre limits. The regularized moving-slip law alone creeps downhill.
    const gradeForce = p.mass * frame.gravity * frame.forward;
    const bankForce = p.mass * frame.gravity * frame.left;
    const staticX = gradeForce - fx,
      staticY = bankForce - fy;
    const held =
      braking &&
      weight > 0 &&
      !p.throttle &&
      this.engagement === 0 &&
      speed < 0.04 &&
      Math.abs(this.rate) < 0.01 &&
      ws.every(
        (w, i) =>
          Math.abs(w.omega) < 0.2 &&
          (Math.hypot(staticX, staticY) * w.load) / weight <=
            Math.min(
              p.grip *
                surfaceGrip[p.surface] *
                weatherGrip[p.weather] *
                w.load *
                (w.offRoad ? 0.45 : 1),
              (((p.brakeMax * p.brake) / 100) *
                2 *
                (i < 2 ? p.bias : 100 - p.bias)) /
                100 /
                p.radius,
            ),
      );
    if (held) this.u = this.v = this.rate = 0;
    if (braking && !this.braking) this.brakeDistance = 0;
    this.braking = braking;
    this.brakeForce = 0;
    let biasW = 0;
    for (let i = 0; i < 4; i++) {
      const w = ws[i],
        front = i < 2;
      // Body axes forward and left. Pitch and roll are positive nose-up and left-up.
      const x = (front ? 1 - p.front / 100 : -p.front / 100) * p.wheelbase;
      const y = ((i % 2 === 0 ? 1 : -1) * p.track) / 2;
      const station = this.x + x * frame.co - y * frame.si;
      const lateral = this.y + x * frame.si + y * frame.co;
      const road =
        trackHeight(p, station, lateral) -
        frame.height -
        frame.forward * x -
        frame.left * y +
        roadProfile(this.distance - this.bumpAt - (front ? 0 : p.wheelbase));
      const reaction = verticalStep(
        this,
        w,
        ws[i ^ 1],
        dt,
        x,
        y,
        front,
        road,
        frame.normalG,
      );
      fz += reaction;
      mp += x * reaction;
      mr += advanced
        ? (y * Math.cos(this.roll) + p.cg * Math.sin(this.roll)) * reaction
        : y * reaction;
      const u = this.u - this.rate * y,
        v = this.v + this.rate * x;
      Object.assign(
        w,
        wheelSetup(p, i, w.compression, angles[i] ?? 0, this.roll),
      );
      if (advanced) corner(p, w, x, y, front);
      if (bike) {
        w.steer = angles[i] ?? 0;
        w.camber = 0;
        w.offset = 0;
        w.lateral = 0;
        w.station = x;
        w.bump = 0;
      }
      w.offRoad = verge(p, station, lateral);
      w.wet = sector(p.course, station) === "Wet strip";
      w.mu =
        grip(
          w.wet && p.weather === "dry" ? { ...p, weather: "rain" } : p,
          w,
          speed,
        ) *
        (w.offRoad ? 0.45 : 1) *
        splitGrip(this, lateral);
      if (advanced) {
        w.patch = patch(p, w, speed, w.wet);
        w.mu *= 1 - w.patch.lift;
      }
      const c = Math.cos(w.steer),
        s = Math.sin(w.steer);
      const vx = u * c + v * s,
        vy = v * c - u * s;
      w.vx = vx;
      w.vy = vy;
      const slide = 1 - 0.17 * clamp((Math.abs(w.slip) - 0.22) / 0.6, 0, 1);
      const camberInput = bike
        ? -0.09 * Math.sin(this.roll)
        : (i % 2 ? -1 : 1) * 0.14 * w.camber;
      relaxForce(
        w,
        advanced
          ? combined(
              p,
              vx,
              vy - camberInput * Math.abs(vx),
              w.omega * w.radius,
              w.load,
              w.mu,
            )
          : tyre(
              vx,
              vy - camberInput * Math.abs(vx),
              w.omega * w.radius,
              w.load,
              w.mu * slide,
            ),
        vx,
        p.relaxation,
        dt,
      );
      if (held) {
        const force = (staticX * w.load) / weight;
        const lateralForce = (staticY * w.load) / weight;
        Object.assign(w, {
          omega: 0,
          slip: 0,
          angle: 0,
          fx: force * c + lateralForce * s,
          fy: -force * s + lateralForce * c,
        });
      }
      const X = w.fx * c - w.fy * s,
        Y = w.fx * s + w.fy * c;
      fx += X;
      fy += Y;
      mz += advanced ? w.station * Y - w.lateral * X : x * Y - y * X;
      if (braking) this.brakeForce -= X * Math.sign(this.u);
      // Free wheel prediction. Opposing brake and rolling moments cannot reverse the wheel.
      const mate = ws[i ^ 1];
      const diffLimit =
        p.lsd + (Math.abs(this.wheelTorque * w.share) * p.diffRamp) / 100;
      const coupling =
        w.share > 0
          ? clamp(
              ((mate.omega - w.omega) * wheelI) / (2 * dt),
              -diffLimit,
              diffLimit,
            )
          : 0;
      w.biasTorque = coupling;
      // Count each pair once. Integrate the torque over the mean relative
      // speed of the coupling impulse, allowing for both wheel inertias.
      if (i % 2 === 0)
        biasW += coupling * (mate.omega - w.omega - (coupling * dt) / wheelI);
      const free = w.omega + ((coupling - w.fx * w.radius) * dt) / wheelI;
      const capacity = Math.max(
        0,
        (w.pedal + p.brakeMax * w.stabilityBrake) * w.modulation * w.fade -
          (electric ? this.pack.regenNm * w.share : 0),
      );
      // Add electric impulse before solving clutch closure, exactly once.
      w.free = free + ((assistTorque + oldDrive) * w.share * dt) / wheelI;
      w.capacity = capacity;
      w.resistance = ((capacity + w.load * p.rolling * p.radius) * dt) / wheelI;
      w.predicted = afterBrake(w, 0, dt);
    }
    // Solve the clutch impulse that would equalize the predicted shaft speeds.
    // Use the torque fractions to reflect the wheel inertias. Invert efficiency on overrun.
    const drivenFree = ws.reduce((v, w) => v + w.predicted * w.share, 0);
    const mismatch = omega + (torque * dt) / inertia - drivenFree * ratio;
    const efficiency = p.efficiency / 100;
    const eta =
      mismatch * drivenFree * ratio >= 0 ? efficiency : 1 / efficiency;
    const required =
      mismatch / (dt * (1 / inertia + eta * ratio * ratio * reflected));
    const limit = capacityLimit * (1 - box.overlap);
    this.transfer = clamp(required, -limit, limit);
    // The closed-form solution assumes no wheel crosses the static braking
    // threshold. Solve the monotone residual only when that constraint binds.
    const residual = (t) => {
      let speed = 0;
      for (const w of ws)
        if (w.share)
          speed += w.share * afterBrake(w, t * ratio * eta * w.share, dt);
      return omega + ((torque - t) * dt) / inertia - speed * ratio;
    };
    if (limit > 0 && Math.abs(residual(this.transfer)) > 1e-9) {
      let lo = -limit,
        hi = limit;
      if (residual(lo) <= 0) this.transfer = lo;
      else if (residual(hi) >= 0) this.transfer = hi;
      else {
        for (let i = 0; i < 32; i++) {
          const mid = (lo + hi) * 0.5;
          if (residual(mid) > 0) lo = mid;
          else hi = mid;
        }
        this.transfer = (hi + lo) * 0.5;
      }
    }
    let transmitted = this.transfer;
    if (!automatic && this.hydraulic.gear) this.hydraulic = newDrive();
    if (automatic) {
      this.transfer = fluidDrive(
        this.hydraulic,
        p,
        dt,
        omega,
        drivenFree * ratio,
        limit,
        ratio,
      );
      transmitted = this.hydraulic.output;
    }
    const meshEfficiency = automatic
      ? transmitted * drivenFree * ratio >= 0
        ? efficiency
        : 1 / efficiency
      : eta;
    const mechanical = transmitted * ratio * meshEfficiency;
    this.wheelTorque = mechanical + assistTorque + oldDrive;
    for (let i = 0; i < 4; i++) {
      const w = ws[i],
        drive = w.share * mechanical;
      w.driveTorque =
        drive + w.biasTorque + (assistTorque + oldDrive) * w.share;
      w.omega = afterBrake(w, drive, dt);
      w.brakeTorque = clamp(
        (w.free * wheelI) / dt + drive,
        -w.capacity,
        w.capacity,
      );
    }
    for (const w of ws) thermalWheel(p, w, w.vx, w.vy, dt, speed);
    this.slipRPM =
      (automatic ? omega - this.hydraulic.turbine : residual(this.transfer)) /
      rpmToRad;

    const out = ws.reduce((v, w) => v + w.share * w.omega, 0);
    const oldRatio = gearRatio(p, box, box.outgoing) * p.final;
    const oldSlip =
      omega + ((torque - this.transfer) * dt) / inertia - oldRatio * out;
    const slipW = automatic
      ? this.hydraulic.packW
      : Math.abs(this.transfer * this.slipRPM * rpmToRad) +
        Math.abs(box.secondary * oldSlip);
    this.outputRPM = (out * p.final) / rpmToRad;
    this.loss =
      Math.abs((transmitted * ratio - mechanical) * out) +
      (automatic ? this.hydraulic.converterW + this.hydraulic.dampingW : 0) +
      Math.abs((box.secondary * oldRatio - oldDrive) * out);
    drivelineHeat(this, slipW, biasW, box.syncHeat - syncBefore, dt);
    this.shaft = wrap(this.shaft + out * p.final * dt);
    this.input += automatic
      ? this.hydraulic.turbine * dt
      : (this.shift >= 0.16 ? box.syncSpeed : ratio ? out * ratio : omega) * dt;
    this.crank = wrap(this.crank + omega * dt);
    for (let axle = 0; axle < 2; axle++)
      this.carriers[axle] = wrap(
        this.carriers[axle] +
          ((ws[axle * 2].omega + ws[axle * 2 + 1].omega) * dt) / 2,
      );
    for (const w of ws) w.rotation = wrap(w.rotation + w.omega * dt);
    this.lifted = ws.reduce((n, w) => n + Number(w.load === 0), 0);
    if (bike) this.lifted /= 2;
    this.flight =
      this.lifted === (bike ? 2 : 4) && !this.hullLoad ? this.flight + dt : 0;
    const dragFactor = !advanced && speed > 0 ? this.drag / speed : 0;
    for (const w of ws) w.hubZ += dt * w.hubRate;
    this.ax = (fx - dragFactor * this.u - gradeForce) / p.mass;
    this.ay = (fy - dragFactor * this.v - bankForce) / p.mass;
    this.dz += (fz / sprung) * dt;
    this.dpitch +=
      ((mp + p.cg * (fx + (this.airflow?.drag ?? 0))) /
        (sprung * p.wheelbase ** 2 * 0.22)) *
      dt;
    if (bike) {
      // The rider is included in total mass. A positive shift moves the
      // combined CG left and reduces required frame lean in a left turn.
      this.riderOffset +=
        (p.riderShift / 1000 - this.riderOffset) *
        (1 - Math.exp((-1000 * dt) / p.riderTime));
      this.leanTarget = clamp(
        -Math.atan2(this.ay, G) +
          Math.atan2(75 * this.riderOffset, p.mass * p.cg),
        -0.88,
        0.88,
      );
      const forkRate = (angles[0] - lastFork) / dt;
      this.gyroNm =
        wheelI *
        ((ws[0].omega + ws[1].omega) * (this.rate + forkRate) +
          (ws[2].omega + ws[3].omega) * this.rate);
      const gain = p.balance / 100;
      this.droll +=
        dt *
        (65 * gain * (this.leanTarget - this.roll) -
          13 * Math.sqrt(gain) * this.droll +
          this.gyroNm / (sprung * p.cg ** 2));
    } else
      this.droll +=
        ((mr + p.cg * (fy - (this.airflow?.side ?? 0))) /
          (sprung * p.track ** 2 * 0.18)) *
        dt;
    this.z += this.dz * dt;
    this.pitch += this.dpitch * dt;
    this.roll += this.droll * dt;
    // Integrate momentum in world axes, then project into the new body frame.
    const U = this.u + this.ax * dt,
      V = this.v + this.ay * dt;
    this.rate +=
      (mz / (p.mass * (p.wheelbase ** 2 + p.track ** 2) * 0.17)) * dt;
    if (held) this.rate = this.ax = this.ay = 0;
    const a = this.rate * dt;
    this.u = held ? 0 : U * Math.cos(a) + V * Math.sin(a);
    this.v = held ? 0 : V * Math.cos(a) - U * Math.sin(a);
    this.yaw += a;
    this.x += (this.u * Math.cos(this.yaw) - this.v * Math.sin(this.yaw)) * dt;
    this.y += (this.u * Math.sin(this.yaw) + this.v * Math.cos(this.yaw)) * dt;
    if (p.course === "Wind tunnel") {
      this.x =
        this.y =
        this.u =
        this.v =
        this.rate =
        this.ax =
        this.ay =
        this.yaw =
          0;
    }
    this.distance += speed * dt;
    if (braking) this.brakeDistance += speed * dt;
    if (this.zero100 === null && (this.elapsed100 || speed > 0.05)) {
      this.elapsed100 += dt;
      if (this.u >= 100 / 3.6) this.zero100 = this.elapsed100;
    }
    railLoads(this, sprung);
    sampleTrial(this);
    this.transfer += box.secondary;
    return this.transfer;
  }
  snapshot() {
    const { engine, ...data } = this;
    const ev = this.p.propulsion === "Electric";
    return {
      ...data,
      courseState: courseState(this),
      pulleys:
        this.p.transmission === "CVT" && !ev ? pulleyRadii(this.box.cvt) : null,
      ratio: this.ratio,
      rpm: engine.rpm,
      combinedKW:
        (engine.stopped ? 0 : engine.total.power / 1000) +
        this.pack.shaftW / 1000,
      torque: engine.stopped ? 0 : engine.total.torque,
      power: engine.stopped ? 0 : engine.total.power / 1000,
      stopped: !ev && engine.stopped,
      status: this.locked
        ? "Workshop locked"
        : ev
          ? this.pack.soc <= 0
            ? "Pack empty"
            : this.pack.regenNm
              ? "Regenerating"
              : this.p.gear
                ? "Electric drive"
                : "Neutral"
          : this.box.fault ||
            (engine.stopped
              ? engine.reason
              : engine.starter
                ? "Cranking"
                : engine.limiter
                  ? "Fuel cut"
                  : this.shift
                    ? "Shifting"
                    : !this.p.gear
                      ? "Neutral"
                      : this.engagement < 0.01
                        ? "Clutch open"
                        : Math.abs(this.slipRPM) > 1
                          ? "Slipping"
                          : "Coupled"),
      speed: Math.hypot(this.u, this.v) * 3.6,
      damage: engine.damage,
    };
  }
}
