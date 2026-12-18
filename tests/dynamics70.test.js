import { Scene } from "three";
import { roadScene } from "../src/road-scene.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { Vehicle, defaultsRoad } from "../src/physics/vehicle.js";
import {
  planetary,
  fluidDrive,
  newDrive,
  combined,
  patch,
  rack,
  corner,
  aero,
} from "../src/physics/dynamics.js";
import {
  courseState,
  trackHeight,
  roadGrade,
  environments,
} from "../src/physics/course.js";
const p = { ...defaultsRoad, dynamics: "Advanced" };
const car = (extra) =>
  new Vehicle({}, { ...p, propulsion: "Electric", ...extra });
test("Planetary speeds obey Willis and the converter cannot create power at stall or coupling", () => {
  for (let n = 1; n <= 6; n++) {
    const g = planetary(n, 246);
    assert.ok(
      Math.abs(g.sun * g.ws + g.ring * g.wr - (g.sun + g.ring) * g.wc) < 1e-8,
    );
    assert.ok(Math.abs(246 / g.ratio - (n >= 5 ? g.wr : g.wc)) < 1e-8);
  }
  for (let speed = 0; speed < 320; speed += 2) {
    const d = { ...newDrive(), turbine: speed };
    const t = fluidDrive(d, p, 0.001, 250, 100, 500, 12);
    assert.ok(t * 250 >= t * d.torqueRatio * speed - 1e-8);
    assert.ok(d.converterW >= 0 && d.pressure < 0.05);
  }
});
test("Backlash, fill, torsion and planetary shifts reach wheels and dissipate heat", () => {
  const d = newDrive();
  fluidDrive(d, p, 0.001, 100, 0, 200, 12);
  assert.equal(d.output, 0);
  const v = new Vehicle({}, { ...p, throttle: 70 });
  v.advance(4);
  assert.ok(v.u > 10 && v.p.gear > 1 && v.hydraulic.pressure > 0.5);
  assert.ok(v.driveHeat.meshJ > 0 && Math.abs(v.driveHeat.residualJ) < 1e-4);
});
test("Combined forces respect adhesion, respond to curve shape and lose capacity in water", () => {
  for (let i = -30; i <= 30; i++) {
    const f = combined(p, 15, i, 28, 3500, 0.8);
    assert.ok(
      Math.hypot(f.fx, f.fy) <= 2800.0001 && f.fx >= 0 && f.fy * i <= 0,
    );
  }
  const w = { pressure: 220, load: 4400 };
  assert.equal(patch(p, w, 35, false).area, 0.02);
  assert.ok(
    patch({ ...p, water: 8 }, w, 35, false).lift > patch(p, w, 35, true).lift,
  );
  assert.ok(
    combined({ ...p, curveB: 7 }, 20, 0, 21, 1000, 1).fx <
      combined(p, 20, 0, 21, 1000, 1).fx,
  );
});
test("Rack assist reduces effort and tie-rod arc changes steer at individual corners", () => {
  const c = car({ powerAssist: 0 });
  c.wheels[0].fy = 1100;
  const effort = rack(c, 0.001).hand;
  c.p.powerAssist = 90;
  assert.ok(effort > rack(c, 0.001).hand);
  const w = { offset: 0, compression: 0.04, steer: 0 };
  corner(p, w, 1, 0.8, true);
  assert.ok(w.station < 1 && w.bump !== 0);
});
test("Wind load scales quadratically and changes with ride and rear wing", () => {
  const v = car({ headwind: 50, crosswind: 10 });
  const a = aero(v);
  v.p.headwind *= 2;
  assert.ok(Math.abs(aero(v).drag / a.drag - 4) < 1e-6 && a.side > 0);
  const b = aero(v);
  v.z = -0.035;
  v.p.wingAngle = 16;
  assert.ok(aero(v).rear > b.rear && aero(v).front > b.front);
  v.p.course = "Wind tunnel";
  v.advance(0.5);
  assert.equal(v.u, 0);
});
test("Drop fixture unloads all four tyres before impact and settles, tilt reaches side contact", () => {
  const v = car();
  v.drop(false);
  v.advance(0.05);
  assert.equal(v.lifted, 4);
  assert.ok(v.flight > 0);
  v.advance(2);
  assert.equal(v.lifted, 0);
  assert.ok(Math.abs(v.z) < 0.005);
  v.drop(true);
  let peak = 0;
  for (let i = 0; i < 200; i++) {
    v.advance(0.01);
    peak = Math.max(peak, v.hullLoad);
  }
  assert.ok(v.rollover && peak > 0 && Number.isFinite(v.roll));
});
test("All environments produce bounded contact and use track geometry", () => {
  for (const [course, settings] of Object.entries(environments)) {
    const v = car({ ...settings, course });
    v.u = 10;
    v.advance(0.1);
    assert.ok(Number.isFinite(v.snapshot().speed));
  }
  const v = car({ course: "Circuit" });
  v.x = 64;
  v.y = 64;
  assert.equal(courseState(v).offset, 0);
  assert.ok(roadGrade({ ...p, course: "Mountain" }, 70) > 9);
  assert.ok(
    trackHeight({ ...p, course: "Suspension rig", obstacle: 100 }, 12, 1) >
      0.09,
  );
});

test("Drivetrain poses and advanced road environments render with finite transforms", () => {
  const rig = roadScene(new Scene());
  try {
    const v = new Vehicle({}, { ...p, throttle: 40 });
    for (let i = 1; i <= 6; i++) {
      v.configure({ gear: i, auto: false });
      v.advance(0.01);
      rig.update(v.snapshot(), true);
      assert.ok(v.hydraulic.memberAngles.every(Number.isFinite));
    }
    for (const course of Object.keys(environments)) {
      v.configure({ course, view: "Body" });
      rig.update(v.snapshot(), false);
      rig.world.updateMatrixWorld(true);
      rig.world.traverseVisible((m) =>
        assert.ok(m.matrixWorld.elements.every(Number.isFinite)),
      );
    }
  } finally {
    rig.dispose();
  }
});
