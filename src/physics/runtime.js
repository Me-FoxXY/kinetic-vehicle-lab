import { orders } from "./orders.js";
import { dynamic, cycleDeviation, advanceRotor, slosh } from "./transient.js";
import {
  loads,
  newCondition,
  advanceCondition,
  recordEvent,
  fail,
  partCondition,
} from "./durability.js";
import { resetFeedback, feedback } from "./ecu.js";
import { service } from "./workshop.js";
import { equipmentState, diagnostics } from "./systems.js";
import {
  solveCycle,
  normalize,
  advanceRPM,
  advanceThermal,
  thermalFlows,
} from "./engine.js";
import { advanceRail, newCatalyst, convertExhaust } from "./exhaust.js";
import { layout } from "./layout.js";
import { aggregate, sampleAssembly } from "./assembly.js";
import {
  oilCircuit,
  createOilState,
  advanceOil,
  oilBalance,
  refillOil,
} from "./lubrication.js";
import { sampleOilVisuals, coolantStream } from "./process-visuals.js";

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export function torqueProfile(maps) {
  // Integrate the zero-mean part of cylinder pressure torque alongside the
  // high resolution cycle mean. Sample every 2 crank degrees.
  const { order, interval } = layout(maps[0].p);
  const period = maps[0].p.period,
    N = period / 2;
  const torque = new Float64Array(N);
  let mean = 0;
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < order.length; j++) {
      const c = maps[order[j] - 1];
      const pos = ((2 * i - j * interval + period) % period) / c.step,
        k = Math.floor(pos),
        a = c.samples[k],
        b = c.samples[k + 1] ?? a;
      const first = (a.pressure - c.ambient) * a.dx;
      torque[i] +=
        c.g.area *
        (first + (pos - k) * ((b.pressure - c.ambient) * b.dx - first));
    }
    mean += torque[i] / N;
  }
  let variance = 0;
  for (let i = 0; i < N; i++) {
    torque[i] -= mean;
    variance += torque[i] ** 2 / N;
  }
  return { torque, rms: Math.sqrt(variance) };
}
export class EngineRun {
  constructor(config = {}, cold = false) {
    this.removed = new Set();
    this.freezeFrame = null;
    this.fastening = {};
    this.precision = false;
    this.serviceNote = "Select a part to inspect or remove.";
    this.config = normalize(config);
    this.rotorEnergy = this.cycleNumber = 0;
    this.condition = newCondition(this.config.count);
    this.feedback = resetFeedback();
    this.fuseOpen = false;
    this.fuseHeat = 0;
    this.repairs = [];
    this.soc = 0.9;
    this.externalCoolant = 0;
    this.ventedCoolant = this.rotorAngle = this.spool = this.lostCoolant = 0;
    const k = this.config.ambientTemp + 273.15;
    this.thermal = cold
      ? { wall: k, oil: k, coolant: k, head: k, piston: k, bearing: k }
      : {
          wall: 390,
          oil: 363,
          coolant: 358.15,
          head: 398,
          piston: 422,
          bearing: 370,
        };
    this.railBar = cold ? 0 : this.config.rail;
    this.railFlow = 0;
    this.catalyst = newCatalyst(cold ? k : 600);
    this.oil = createOilState(this.config.oilCharge);
    this.rpm = cold ? 0 : this.config.rpm;
    this.angle =
      this.time =
      this.radiatorPhase =
      this.pumpPhase =
      this.jetPhase =
      this.wear =
      this.age =
      this.damage =
      this.sinceMap =
        0;
    this.mountAngle = this.mountSpeed = 0;
    this.idleIntegral = 0.105;
    this.starter = false;
    this.stopped = cold;
    this.reason = cold ? "Ready to crank" : "";
    this.rebuild();
  }
  service(action) {
    if (action.op === "fuse") {
      if (!this.stopped || !this.fuseOpen)
        return (this.serviceNote = "Stop the engine with a blown fuse first.");
      this.fuseHeat = 0;
      this.fuseOpen = false;
      this.serviceNote = "Accessory fuse replaced";
      this.rebuild();
    } else this.serviceNote = service(this, action);
    this.repairs.push({
      time: this.time,
      action: action.op,
      note: this.serviceNote,
    });
    if (this.repairs.length > 50) this.repairs.shift();
    if (!this.removed.size && this.reason === "Workshop · assembly incomplete")
      this.reason = "Assembly complete · ready";
    return this.serviceNote;
  }
  configure(changes) {
    this.config = normalize({ ...this.config, ...changes });
    if (!this.config.ecu || !this.config.feedbackEnabled)
      this.feedback = resetFeedback();
    if (
      !this.removed.size &&
      this.config.mode === "governed" &&
      this.damage < 1 &&
      (!this.stopped || changes.mode === "governed")
    ) {
      this.rpm = this.config.rpm;
      this.stopped = this.starter = false;
      this.reason = "";
    }
    this.rebuild();
  }
  start() {
    if (this.damage >= 1 || this.removed.size) return;
    if (this.soc <= 0) return this.stop("Battery depleted");
    if (this.config.mode === "governed") {
      this.config.throttle = 0;
      this.config.load = 0;
    }
    this.config.mode = "free";
    this.starter = true;
    this.stopped = false;
    this.reason = "";
    this.crankTime = 0;
    this.rebuild();
  }
  stop(reason = "Stopped") {
    if (this.damage >= 1)
      reason =
        (this.condition.failure?.reason ?? "Damage limit") +
        " · reset required";
    this.feedback = resetFeedback();
    this.reason = reason;
    this.spool = 0;
    this.stopped = true;
    this.starter = false;
    this.rpm = 0;
    this.rebuild();
  }
  refill() {
    this.oil = refillOil(this.oil, this.config.oilCharge);
    this.rebuild();
  }
  get skirtGrowth() {
    const skirt = 0.4 * this.thermal.piston + 0.6 * this.thermal.wall;
    return this.config.bore * 23e-6 * (skirt - 293.15);
  }
  get clearance() {
    return (
      this.config.bore * (0.0019 + 11e-6 * (this.thermal.wall - 293.15)) -
      this.skirtGrowth -
      this.config.pistonOffset / 1000
    );
  }
  rebuild() {
    if (this.config.period !== 1080 && this.config.pistonFault >= 100) {
      if (!this.condition.failure) {
        this.condition.failure = {
          part: "Piston",
          id: this.config.trimCylinder,
          reason: "Seized piston",
          angle: this.angle,
          time: this.time,
        };
        this.condition.scuff = 1;
        recordEvent(this, "Seized piston");
      }
      this.damage = 1;
      this.stopped = true;
      this.starter = false;
      this.rpm = this.spool = 0;
      this.reason = "Seized piston · reset required";
    }
    const p = this.config,
      rpm = Math.max(120, this.rpm);
    const firing = !this.stopped && !this.limiter && this.rpm >= 155;
    const idleAir =
      clamp(this.idleIntegral + 0.00085 * (p.idleTarget - this.rpm), 0, 0.38) *
      (1 - Math.min(1, p.throttle / 7));
    if (!dynamic(p) || p.induction !== "turbo" || this.stopped) {
      this.rotorEnergy = 0;
      this.liveStage = null;
    }
    const a = (this.systems = equipmentState(this));
    const params = {
      liveRail:
        dynamic(p) && p.model === "D4" && !this.steady ? this.railBar : p.rail,
      hotSurfaceK: Math.max(this.thermal.head, this.thermal.bridge ?? 0),
      cycleDeviation: cycleDeviation(this.cycleNumber, p.variation),
      journalLoadMPa: this.loads?.values.journalMPa,
      ...p,
      valveLeak: 0,
      chargeTemp: a.chargeTemp,
      exhaustP: a.exhaustP,
      boost: a.boost,
      compressorWork: a.compressorWork,
      alternatorWatts: a.generation / 0.67,
      intakeAdvance: a.intakeAdvance,
      liftFactor: a.lift,
      spark: a.spark,
      dieselAdvance: a.dieselAdvance,
      afr: a.afr,
      coolantLoss: a.coolantLoss,
      cooling: p.cooling * (1 - p.radiatorFault / 100),
      rubbing: clamp(
        p.period === 1080
          ? 0
          : (0.015 - this.clearance) / 0.035 +
              p.pistonFault / 55 +
              this.condition.scuff,
        0,
        1,
      ),
      rpm,
      cranking: rpm < 600,
      idleAir,
      // Effective steel-backed shell and steel journal on a 25 mm radius.
      growth:
        p.journalDiameter *
        500 *
        (13e-6 * (this.thermal.bearing - 363) -
          11e-6 * (this.thermal.oil - 363)),
      filmWear: Math.min(
        1,
        this.wear + p.bearingFault / 100 + this.condition.bearing * 0.45,
      ),
      damage: this.damage,
      age: this.age,
      ringWear: Math.min(100, p.ringWear + this.damage * 80),
      fuelEnabled: firing ? p.fuelEnabled : 0,
      sparkEnergy: firing ? p.sparkEnergy : 0,
    };
    this.cycle = solveCycle(params, this.thermal, this.oil);
    this.maps = Array(p.count).fill(this.cycle);
    const leak =
      p.period === 720
        ? Math.min(100, p.valveLeak + this.condition.valve * 40)
        : 0;
    if (p.trimFuel || p.trimSpark || p.missCylinder || p.gasket || leak) {
      this.maps[p.trimCylinder - 1] = solveCycle(
        {
          ...params,
          valveLeak: leak,
          fuelCorrection: p.trimFuel,
          spark: a.spark + p.trimSpark,
          gasketLeak: p.gasket,
          misfireTest: p.missCylinder,
          sparkEnergy: p.missCylinder ? 0 : params.sparkEnergy,
        },
        this.thermal,
        this.oil,
      );
    }
    this.loads = loads(this.maps);
    this.cycle.p.journalLoadMPa = this.loads.values.journalMPa;
    this.profile = torqueProfile(this.maps);
    this.harmonics = orders(this.profile.torque, p.period, this.rpm);
    this.total = aggregate(this.cycle, this.maps);
    this.thermalMap = {
      roadSpeed: this.thermalMap?.roadSpeed,
      p: this.cycle.p,
      metrics: {
        wallWatts: this.total.wallWatts / p.count,
        frictionWatts: this.total.frictionWatts / p.count,
      },
      lubrication: this.cycle.lubrication,
    };
    this.worstKnock = Math.max(
      ...this.maps.map((m) => m.metrics.knockIntegral),
    );
    this.sinceMap = 0;
  }
  advance(seconds, driveline = null) {
    if (this.stopped) return;
    const p = this.config;
    while (seconds > 1e-10) {
      const dt = Math.min(seconds, 0.001, 1 / Math.max(1, this.rpm)); // <=6 crank degrees
      seconds -= dt;
      const index = this.angle / 2,
        i = Math.floor(index),
        t = index - i;
      const ripple =
        this.profile.torque[i] * (1 - t) +
        this.profile.torque[(i + 1) % this.profile.torque.length] * t;
      // A single roll degree of freedom for the engine on compliant mounts.
      this.mountSpeed +=
        ((-ripple - 18000 * this.mountAngle - 165 * this.mountSpeed) * dt) / 4;
      this.mountAngle += this.mountSpeed * dt;
      if (p.mode === "free") {
        this.idleIntegral = clamp(
          this.idleIntegral + (p.idleTarget - this.rpm) * 0.00055 * dt,
          0,
          0.34,
        );
        const motor = this.starter
          ? p.starterTorque * Math.max(0, 1 - this.rpm / 520)
          : 0;
        const netTorque = this.total.torque + ripple + motor;
        const load = driveline
          ? driveline.step(dt, this.rpm, netTorque, p.inertia)
          : p.load;
        this.rpm = advanceRPM(this.rpm, netTorque, load, dt, p.inertia);
        if (driveline && (this.limiter ? this.rpm < 5500 : this.rpm > 5800)) {
          this.limiter = !this.limiter;
          this.rebuild();
        }
        if (this.starter) {
          this.crankTime += dt;
          if (this.rpm > 490) this.starter = false;
          else if (this.crankTime > 4) return this.stop("Start failed");
        } else if (this.rpm < 110) return this.stop("Stalled");
        if (this.rpm > 6000) return this.stop("Overspeed trip");
      }
      if (this.loads.contacts.length) {
        let first,
          delta = Infinity;
        for (const hit of this.loads.contacts) {
          const da = (hit.angle - this.angle + 720) % 720;
          if (da <= this.rpm * 6 * dt && da < delta) {
            first = hit;
            delta = da;
          }
        }
        if (first) {
          this.time += delta / (this.rpm * 6);
          this.angle = first.angle;
          this.condition.valve = 1;
          return fail(
            this,
            "Valve",
            "Valve impact · cylinder " + first.id,
            first.id,
          );
        }
      }
      this.time += dt;
      if (!this.fuseOpen) {
        const overload = (this.systems.branchA / p.fuseRating) ** 2;
        this.fuseHeat += (overload - this.fuseHeat) * -Math.expm1(-dt / 2);
        if (this.fuseHeat >= 1) {
          this.fuseHeat = 1;
          this.fuseOpen = true;
          this.rebuild();
        }
      }
      if (dynamic(p) && p.model === "D4") advanceRail(this, dt);
      else this.railBar = p.rail;
      convertExhaust(
        this.catalyst,
        this.total,
        p,
        dt,
        this.liveStage?.turbineW ?? this.systems.turbine,
      );
      if (dynamic(p) && p.induction === "turbo") advanceRotor(this, dt);
      else {
        this.rotorAngle =
          (this.rotorAngle + ((this.systems.rotorRPM * Math.PI) / 30) * dt) %
          (Math.PI * 2);
        this.spool +=
          (this.systems.target - this.spool) *
          (1 - Math.exp(-dt / (this.systems.target > this.spool ? 0.6 : 0.24)));
      }
      this.soc = clamp(
        this.soc + (this.systems.batteryWatts * dt) / (12 * 60 * 3600),
        0,
        1,
      );
      if (this.soc === 0 && this.systems.batteryWatts < 0)
        return this.stop("Battery depleted");
      const beforeLeak = this.lostCoolant;
      this.lostCoolant = Math.min(
        Math.max(this.lostCoolant, 8 * (1 - p.coolantLoss / 100)),
        this.lostCoolant + ((p.coolantLeak + p.gasket * 0.006) * dt) / 60,
      );
      if (p.coolantLeak > 0)
        this.externalCoolant +=
          ((this.lostCoolant - beforeLeak) * p.coolantLeak) /
          (p.coolantLeak + p.gasket * 0.006);
      const nextAngle = this.angle + this.rpm * 6 * dt;
      const wrapped = nextAngle >= p.period;
      this.angle = nextAngle % p.period;
      if (wrapped) this.cycleNumber++;
      if (dynamic(p)) {
        slosh(
          this.oil,
          p,
          driveline?.ax ?? p.benchG * 9.80665,
          driveline?.ay ?? 0,
          dt,
        );
        this.thermalMap.roadSpeed = driveline
          ? Math.hypot(driveline.u, driveline.v)
          : p.ramSpeed / 3.6;
      }
      const oil = oilCircuit(
        this.cycle.p,
        this.rpm,
        this.thermal.oil,
        this.oil,
      );
      this.thermalMap.p.coolantLoss = Math.min(
        100,
        p.coolantLoss + this.lostCoolant * 12.5,
      );
      this.thermalMap.lubrication = oil;
      this.thermalMap.runningRPM = this.rpm;
      this.thermal = advanceThermal(this.thermal, this.thermalMap, dt);
      if (this.thermal.ventLitres > 0) {
        this.ventedCoolant += this.thermal.ventLitres;
        this.lostCoolant += this.thermal.ventLitres;
        this.thermalMap.p.coolantLoss = Math.min(
          100,
          p.coolantLoss + this.lostCoolant * 12.5,
        );
        recordEvent(this, "Coolant venting");
      }
      this.oil = advanceOil(this.oil, p, this.rpm, this.thermal.oil, dt, oil);
      const flows = thermalFlows(this.thermal, this.thermalMap);
      this.pumpPhase = (this.pumpPhase + (flows.pumpFlow * dt) / 600) % 1;
      this.radiatorPhase =
        (this.radiatorPhase + (flows.radiatorFlow * dt) / 600) % 1;
      this.jetPhase = (this.jetPhase + (oil.jetFlow * dt) / 1.2e-5) % 1;
      this.age = clamp(
        this.age +
          (dt *
            Math.pow(2, (this.thermal.oil - 373.15) / 15) *
            (1 + p.contamination / 10)) /
            360000,
        0,
        1,
      );
      const contact = Math.max(0, 1 - oil.filmRatio);
      this.wear = clamp(
        this.wear +
          (dt *
            (contact ** 2 / 35 +
              p.bearingFault / 3500 +
              this.cycle.p.rubbing / 65 +
              this.age / 7200 +
              p.contamination / 360000) *
            this.rpm) /
            1800,
        0,
        1,
      );
      advanceCondition(this, dt, oil, flows, contact);
      if (this.stopped) return;
      const hot = Math.max(
        0,
        Math.max(
          this.thermal.head - 455,
          this.thermal.bearing - 430,
          this.thermal.coolant - 400,
        ) / 45,
      );
      this.damage = clamp(
        this.damage +
          dt *
            (hot ** 2 / 24 +
              p.pistonFault / 1700 +
              p.gasket / 12000 +
              Math.max(0, this.wear - 0.25) / 15 +
              Math.max(0, this.worstKnock - 1) / 130),
        0,
        1,
      );
      if (this.damage >= 1) {
        if (this.thermal.bearing > 430 || this.wear > 0.25)
          return fail(
            this,
            p.period === 1080 ? "Eccentric shaft" : "Crankshaft",
            "Bearing overload",
          );
        return fail(
          this,
          p.period === 1080 ? "Rotor housing" : "Cylinder head",
          this.worstKnock > 1 ? "Knock damage" : "Thermal damage",
        );
      }
      if (p.ecu) feedback(this, dt);
      this.sinceMap += dt;
      if (
        (wrapped && dynamic(p) && p.variation > 0) ||
        (!this.steady &&
          p.model === "D4" &&
          dynamic(p) &&
          this.sinceMap > 0.008 &&
          Math.abs(this.railBar - this.cycle.p.liveRail) > 6) ||
        this.rpm >= 155 !== this.cycle.p.rpm >= 155 ||
        this.sinceMap >= (p.ecu && p.feedbackEnabled ? 0.05 : 0.25) ||
        (this.sinceMap > 0.05 &&
          p.induction === "turbo" &&
          Math.abs(this.spool - this.systems.boost) > 1) ||
        (this.sinceMap >= 0.025 &&
          Math.abs(this.rpm - this.cycle.p.rpm) > Math.max(30, 0.04 * this.rpm))
      )
        this.rebuild();
    }
  }
  snapshot(id = 1) {
    const map = this.maps[id - 1],
      p = this.config;
    const oil = oilCircuit(this.cycle.p, this.rpm, this.thermal.oil, this.oil);
    const assembly = sampleAssembly(
      this.cycle,
      this.angle,
      this.rpm,
      this.maps,
    );
    const cooling = thermalFlows(this.thermal, {
      ...this.thermalMap,
      runningRPM: this.rpm,
    });
    const phase = this.stopped
      ? this.reason
      : this.starter
        ? "Cranking"
        : p.mode === "governed"
          ? "Governed"
          : p.throttle === 0 && Math.abs(this.rpm - p.idleTarget) < 100
            ? "Idle"
            : "Free running";
    if (this.stopped) {
      for (const c of assembly.cylinders)
        Object.assign(c, {
          pressure: map.ambient,
          hot: this.thermal.wall,
          cold: this.thermal.wall,
          intakeWave: 0,
          exhaustWave: 0,
          temperature: this.thermal.wall,
          gasTorque: 0,
          rodMPa: map.g.rotary ? null : 0,
          shaftFlex: 0,
          rodShortening: 0,
          driveTorque: 0,
          twist: 0,
          pinX: c.crankX,
          pinY: c.crankY,
          loadedPistonY: c.pistonY,
          valveSeparation: 0,
          intakeMassFlow: 0,
          exhaustMassFlow: 0,
          heatFlux: 0,
          gasTracers: { intake: [], exhaust: [] },
          process: this.reason,
        });
      if (assembly.torsion)
        assembly.torsion = { endTwist: 0, shearMPa: 0, flywheelTorque: 0 };
      assembly.gasTorque = 0;
      for (const k of Object.keys(assembly.metrics)) assembly.metrics[k] = 0;
      assembly.metrics.bsfc = null;
    }
    const metrics = assembly.metrics;
    const state = {
      loads: this.stopped
        ? {
            ...this.loads.values,
            flexMicrons: 0,
            journalMPa: 0,
            peakForce: 0,
            bendingMPa: 0,
          }
        : this.loads.values,
      rail: { bar: this.railBar, flow: this.railFlow },
      catalyst: {
        ...this.catalyst,
        ...(this.stopped
          ? { coGps: 0, hcGps: 0, co2Gps: 0, conversion: 0, reactionW: 0 }
          : {}),
      },
      condition: structuredClone(this.condition),
      partCondition: partCondition(this),
      workshop: {
        removed: [...this.removed],
        note: this.serviceNote,
        repairs: this.repairs,
        precision: this.precision,
        fastening: structuredClone(this.fastening),
      },
      systems: {
        ...this.systems,
        fuseOpen: this.fuseOpen,
        fuseHeat: this.fuseHeat,
        stage: this.liveStage ?? this.systems.compressor,
        cycleNumber: this.cycleNumber,
        cycleFactor: map.combustion.cycleFactor,
        feedback: { ...this.feedback },
        exhaustBackpressure: this.stopped
          ? 0
          : (map.exhaustP - map.ambient) / 1000,
        exhaustFlow:
          metrics.airKgPerSecond +
          metrics.fuelKgPerSecond -
          metrics.blowbyKgPerSecond,
        rotorAngle: this.rotorAngle,
        soc: this.soc,
        lostCoolant: this.lostCoolant,
        ventedCoolant: this.ventedCoolant,
      },
      sparkEnergy: map.p.sparkEnergy,
      sparkAdvance: map.p.spark,
      mountAngle: this.mountAngle,
      angle: this.angle,
      camAngle: p.period === 720 ? this.angle / 2 : 0,
      events: this.stopped
        ? { injection: null, spark: null, burn: null, exhaust: null }
        : map.combustion.events,
      assembly,
      rpm: this.rpm,
      thermal: this.thermal,
      oil: { ...this.oil, ...oil, balance: oilBalance(this.oil) },
      oilVisuals: sampleOilVisuals(
        p,
        this.rpm,
        this.angle,
        this.time,
        oil,
        this.oil,
      ),
      simTime: this.time,
      metrics: this.stopped
        ? {
            ...assembly.metrics,
            actualAfr: null,
            ca50: null,
            peakPressure: map.ambient,
            peakTemperature: this.thermal.wall,
          }
        : map.metrics,
      manifold: this.stopped ? map.ambient : map.manifold,
      holdingTorque: assembly.metrics.torque - p.load,
      config: p,
      cooling: {
        ...cooling,
        externalLitres: this.externalCoolant,
        leak: coolantStream(
          this.stopped || this.lostCoolant >= 8 * (1 - p.coolantLoss / 100)
            ? 0
            : p.coolantLeak,
          this.externalCoolant,
          this.time,
          (layout(p).radial ? 9.3 - 0.7 : 4.3 - 0.7) / 20,
        ),
        phase: this.pumpPhase,
        radiatorPhase: this.radiatorPhase,
      },
      jetPhase: this.jetPhase,
      phase,
      stopped: this.stopped,
      starter: this.starter,
      damage: this.damage,
      wear: this.wear,
      age: this.age,
      knock: this.worstKnock,
      harmonics: this.stopped ? [] : this.harmonics,
      ripple: this.stopped ? 0 : this.profile.rms,
      expansion: this.skirtGrowth,
      clearance: this.clearance,
      journalGap:
        this.cycle.p.bearingClearance +
        this.cycle.p.growth +
        35 * this.cycle.p.filmWear,
      shots: map.combustion.shots,
    };
    state.codes = diagnostics(state);
    if (!this.freezeFrame && state.codes.length) {
      this.freezeFrame = {
        code: state.codes[0].code,
        rpm: state.rpm,
        time: state.simTime,
        voltage: state.systems.voltage,
      };
    }
    state.freezeFrame = this.freezeFrame;
    if (
      this.maps.some((m) => m.combustion.preIgnition && m.combustion.heat > 0)
    )
      state.codes.push({ code: "SIM10", label: "Pre-ignition" });
    return state;
  }
}
