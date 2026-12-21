import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { coachwork } from "./vehicle-body.js";
import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { gearBatch } from "./gear-batch.js";

const V = (...a) => new T.Vector3(...a),
  half = Math.PI / 2,
  turn = Math.PI * 2;
// Bake only rigid, untextured parts. A wheel, brake and body still move independently.
function batchRigid(parent) {
  const buckets = new Map();
  parent.updateWorldMatrix(true, true);
  const inverse = parent.matrixWorld.clone().invert();
  parent.traverse((m) => {
    if (!m.isMesh || m.isInstancedMesh) return;
    if (!buckets.has(m.material)) buckets.set(m.material, []);
    buckets.get(m.material).push(m);
  });
  for (const [material, meshes] of buckets) {
    if (meshes.length < 2) continue;
    const geometries = meshes.map((mesh) => {
      const g = mesh.geometry;
      g.deleteAttribute("uv");
      if (!g.index)
        g.setIndex(
          Array.from({ length: g.attributes.position.count }, (_, i) => i),
        );
      return g.applyMatrix4(
        new T.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld),
      );
    });
    const merged = mergeGeometries(geometries);
    for (const mesh of meshes) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
    solid(parent, merged, material);
  }
}
function group(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  parent.add(g);
  g.position.set(x, y, z);
  return g;
}
function solid(parent, geometry, mat, x = 0, y = 0, z = 0) {
  const o = new T.Mesh(geometry, mat);
  o.castShadow = true;
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}
const box = (g, m, x, y, z, w, h, d, r = 0.005) =>
  solid(g, new RoundedBoxGeometry(w, h, d, 1, r), m, x, y, z);
function shaft(g, m, r, len, x = 0, y = 0, z = 0, axis = "z") {
  const o = solid(
    g,
    new T.CylinderGeometry(r, r, len, r < 0.01 ? 12 : 36),
    m,
    x,
    y,
    z,
  );
  if (axis === "z") o.rotation.x = half;
  if (axis === "x") o.rotation.z = half;
  return o;
}
function ring(g, m, r, t, x = 0, y = 0, z = 0) {
  return solid(g, new T.TorusGeometry(r, t, 10, 56), m, x, y, z);
}
function link(g, mat, r, a, b) {
  const rod = shaft(g, mat, r, 1, 0, 0, 0, "y");
  const move = (from, to) => {
    rod.visible = !from.equals(to);
    rod.position.copy(from).lerp(to, 0.5);
    rod.scale.y = from.distanceTo(to);
    rod.quaternion.setFromUnitVectors(
      V(0, 1, 0),
      to.clone().sub(from).normalize(),
    );
  };
  move(a, b);
  return move;
}
// Share geometry and a draw call across moving links of the same material.
// Rebuild only the active transforms, including the selected driven axles.
function linkInstances(parent, material, geometry, capacity) {
  const mesh = new T.InstancedMesh(geometry, material, capacity);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.count = 0;
  parent.add(mesh);
  const up = V(0, 1, 0),
    delta = V(),
    pose = new T.Object3D();
  return {
    reset() {
      mesh.count = 0;
    },
    add(a, b, radius = 1) {
      delta.subVectors(b, a);
      if (!delta.lengthSq()) return;
      pose.position.lerpVectors(a, b, 0.5);
      pose.scale.set(radius, delta.length(), radius);
      pose.quaternion.setFromUnitVectors(up, delta.normalize());
      pose.updateMatrix();
      mesh.setMatrixAt(mesh.count++, pose.matrix);
    },
    commit() {
      mesh.visible = mesh.count > 0;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
function teeth(g, mat, r, n, z, h) {
  const geom = new T.BoxGeometry(0.012, (r * 3) / n, h);
  const obj = new T.InstancedMesh(geom, mat, n),
    matrix = new T.Matrix4();
  for (let j = 0; j < n; j++) {
    const a = (turn * j) / n;
    matrix.makeRotationZ(a);
    matrix.setPosition(r * Math.cos(a), r * Math.sin(a), z);
    obj.setMatrixAt(j, matrix);
  }
  g.add(obj);
  return obj;
}
export function roadScene(scene) {
  const mat = (color, metalness = 0.7, roughness = 0.34) =>
    new T.MeshStandardMaterial({ color, metalness, roughness });
  const steel = mat(0x66717a),
    dark = mat(0x202831),
    rubber = mat(0x111416, 0.06, 0.78),
    alloy = mat(0xbfc6cb, 0.85),
    red = mat(0xb21f38, 0.5),
    gold = mat(0xf2a143, 0.65),
    disc = mat(0x7f8b90, 0.8, 0.5);
  const active = mat(0xf59b48, 0.55);
  active.emissive.setHex(0x733510);
  const world = group(scene),
    body = group(world),
    frame = group(body),
    drive = group(body),
    unit = group(drive, 0, 0.42, 0.23);
  world.scale.setScalar(6.5);
  const grid = new T.GridHelper(26, 52, 0x435059, 0x435059);
  grid.material.transparent = true;
  grid.material.opacity = 0.26;
  const ground = group(world);
  ground.add(grid);
  grid.position.y = 0.005;
  const ridge = solid(world, new T.CylinderGeometry(0.8, 0.8, 3, 40), dark);
  ridge.rotation.z = half;
  ridge.scale.x = 0.07;
  for (const s of [-1, 1]) {
    box(frame, dark, s * 0.48, 0.26, 0, 0.095, 0.135, 3.62, 0.022);
    box(frame, steel, s * 0.48, 0.33, 0, 0.057, 0.008, 3.55);
    for (const end of [-1, 1]) {
      link(
        frame,
        steel,
        0.024,
        V(s * 0.48, 0.31, end * 0.75),
        V(s * 0.42, 0.7, end * 1.35),
      );
      link(
        frame,
        steel,
        0.024,
        V(s * 0.48, 0.31, end * 1.7),
        V(s * 0.42, 0.7, end * 1.35),
      );
    }
    link(
      frame,
      steel,
      0.021,
      V(s * 0.47, 0.31, -0.85),
      V(-s * 0.47, 0.31, 0.67),
    );
    box(frame, red, s * 0.515, 0.27, 0, 0.04, 0.07, 1.42);
  }
  for (const end of [1, -1])
    box(frame, dark, 0, 0.29, end * 1.73, 1.11, 0.115, 0.11);
  for (const z of [-1.39, 1.29])
    shaft(frame, alloy, 0.022, 0.97, 0, 0.69, z, "x");
  for (const z of [-0.81, 0.7]) box(frame, steel, 0, 0.24, z, 1.04, 0.06, 0.07);
  // Rear silencer and two exhaust runs are separated from the frame in the teardown view.
  const exhaust = group(body);
  exhaust.name = "Exhaust and heat shields";
  for (const side of [-1, 1]) {
    const x = side * 0.315;
    link(exhaust, steel, 0.029, V(side * 0.25, 0.49, 1.17), V(x, 0.194, 0.675));
    shaft(exhaust, steel, 0.029, 2.21, x, 0.194, -0.429);
    shaft(exhaust, alloy, 0.071, 0.318, x, 0.194, 0.328);
    box(exhaust, alloy, x, 0.214, -1.635, 0.305, 0.159, 0.452, 0.068);
    shaft(exhaust, steel, 0.044, 0.32, x, 0.212, -1.986);
    shaft(exhaust, dark, 0.036, 0.012, x, 0.212, -2.146);
    for (let j = 0; j < 8; j++)
      box(exhaust, steel, x, 0.136, -1.79 + j * 0.045, 0.226, 0.011, 0.016);
  }
  batchRigid(exhaust);
  batchRigid(frame);
  // Axial clutch stack and parallel shaft gearbox with exposed teeth.
  const clutch = group(unit, 0, 0, 0.56),
    input = group(unit),
    shaftOut = group(unit, 0.174, 0, 0);
  shaft(clutch, steel, 0.196, 0.046);
  ring(clutch, alloy, 0.183, 0.012);
  teeth(clutch, alloy, 0.196, 60, 0, 0.036);
  for (let i = 0; i < 12; i++) {
    const a = (i * turn) / 12;
    shaft(clutch, alloy, 0.01, 0.062, 0.15 * Math.sin(a), 0.15 * Math.cos(a));
  }
  batchRigid(clutch);
  const plates = [];
  for (let i = 0; i < 5; i++)
    plates.push(
      shaft(
        i % 2 ? input : clutch,
        i % 2 ? gold : steel,
        0.149,
        0.013,
        0,
        0,
        i % 2 ? 0.51 - i * 0.016 : -0.05 - i * 0.016,
      ),
    );
  shaft(input, alloy, 0.03, 0.85, 0, 0, 0.07);
  shaft(shaftOut, steel, 0.036, 0.83, 0, 0, -0.13);
  const variator = group(unit, 0, 0, 0.08);
  const sheaves = [0, 1].map(() => {
    const hub = group(variator);
    for (const sign of [-1, 1]) {
      shaft(hub, steel, 1, 0.018, 0, 0, sign * 0.032);
      ring(hub, alloy, 0.93, 0.029, 0, 0, sign * 0.041);
      box(hub, gold, 0.62, 0, sign * 0.042, 0.44, 0.09, 0.003);
    }
    shaft(hub, dark, 0.97, 0.05);
    return hub;
  });
  const belt = [-1, 1].map(() =>
    box(variator, rubber, 0, 0, 0, 1, 0.008, 0.044, 0.002),
  );
  // Build the engaged epicyclic stage on demand. Speeds, tooth counts
  // and accumulated angles come from the vehicle worker.
  const stages = new Map();
  function activeStage(d, gear, spread) {
    for (const item of stages.values()) item.root.visible = false;
    if (!d?.stage) return;
    if (!stages.has(gear)) {
      const { sun, ring: annulus } = d.stage;
      const pitch = 0.186 / annulus,
        planet = (annulus - sun) / 2;
      const root = group(unit),
        solar = group(root),
        outer = group(root),
        carrier = group(root);
      const planets = [];
      shaft(solar, gold, sun * pitch - 0.004, 0.075);
      ring(outer, steel, 0.203, 0.014);
      ring(outer, alloy, 0.197, 0.009, 0, 0, 0.018);
      box(outer, red, 0.203, 0, 0.015, 0.03, 0.024, 0.023);
      function cogs(g, r, count, m) {
        const edge = teeth(g, m, r, count, 0, 0.062);
        edge.geometry.scale((pitch * 1.5) / 0.012, 0.48, 1);
      }
      cogs(solar, sun * pitch, sun, active);
      cogs(outer, annulus * pitch, annulus, alloy);
      const n = (annulus + sun) % 3 === 0 ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const a = (i * turn) / n,
          x = (sun + planet) * pitch * Math.cos(a),
          y = (sun + planet) * pitch * Math.sin(a);
        const hub = group(carrier, x, y);
        shaft(hub, steel, planet * pitch - 0.003, 0.067);
        shaft(hub, alloy, 0.01, 0.112);
        cogs(hub, planet * pitch, planet, alloy);
        link(carrier, red, 0.012, V(0, 0, -0.05), V(x, y, -0.05));
        planets.push(hub);
      }
      stages.set(gear, { root, solar, outer, carrier, planets });
    }
    const { root, solar, outer, carrier, planets } = stages.get(gear);
    root.visible = true;
    const [a, b, c, spin] = d.memberAngles;
    solar.rotation.z = a;
    outer.rotation.z = b;
    carrier.rotation.z = c;
    solar.position.z = 0.11 * spread;
    outer.position.z = -0.11 * spread;
    for (const hub of planets) hub.rotation.z = spin;
  }
  const gears = gearBatch(unit);
  const rails = group(unit);
  for (const y of [-0.155, 0.155]) {
    shaft(rails, steel, 0.012, 0.82, -0.03, y, 0);
    shaft(rails, steel, 0.012, 0.82, 0.202, y, 0);
  }
  batchRigid(rails);
  const prop = group(drive, 0, 0.37, -0.8);
  shaft(prop, dark, 0.054, 1.05);
  box(prop, gold, 0, 0.053, 0, 0.017, 0.006, 0.89);
  for (const z of [-0.43, 0.43]) {
    shaft(prop, alloy, 0.068, 0.09, 0, 0, z);
    ring(prop, red, 0.072, 0.009, 0, 0, z);
  }
  batchRigid(prop);
  link(drive, alloy, 0.048, V(0.174, 0.42, -0.13), V(0, 0.37, -0.38));
  const diff = group(drive, 0, 0.34, -1.41);
  shaft(diff, dark, 0.145, 0.34, 0, 0, 0, "x");
  shaft(diff, steel, 0.09, 0.36, 0, 0, 0.105);
  for (let i = -2; i <= 2; i++)
    shaft(diff, steel, 0.151, 0.014, i * 0.044, 0, 0, "x");
  batchRigid(diff);
  const pack = group(body, 0, 0.16, -0.17),
    motor = group(drive, 0.17, 0.37, -0.16),
    armature = group(motor);
  const teal = mat(0x24b7ad, 0.55),
    copper = mat(0xc5743c, 0.75);
  const cells = [];
  box(pack, dark, 0, 0, 0, 1.19, 0.11, 1.52);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 6; j++) {
      cells.push(
        box(
          pack,
          teal,
          (i - 1.5) * 0.283,
          0.057,
          (j - 2.5) * 0.239,
          0.265,
          0.033,
          0.219,
        ),
      );
      box(
        pack,
        copper,
        (i - 1.5) * 0.283,
        0.077,
        (j - 2.5) * 0.239,
        0.15,
        0.008,
        0.024,
      );
    }
  shaft(armature, steel, 0.095, 0.33);
  shaft(armature, alloy, 0.035, 0.43);
  for (let i = 0; i < 16; i++) {
    const a = (turn * i) / 16;
    box(
      armature,
      copper,
      0.1 * Math.cos(a),
      0.1 * Math.sin(a),
      0,
      0.022,
      0.024,
      0.28,
    ).rotation.z = a;
    if (i < 10)
      box(
        motor,
        teal,
        0.138 * Math.cos(a),
        0.138 * Math.sin(a),
        0,
        0.041,
        0.048,
        0.32,
      ).rotation.z = a;
  }
  for (const z of [-0.16, 0.16]) ring(motor, alloy, 0.139, 0.016, 0, 0, z);
  batchRigid(armature);
  const rack = group(body, 0, 0.35, 1);
  shaft(rack, steel, 0.038, 0.88, 0, 0, 0, "x");
  for (const x of [-0.4, 0.4]) shaft(rack, gold, 0.046, 0.09, x, 0, 0, "x");
  batchRigid(rack);
  function differential(parent) {
    const caseGroup = group(parent),
      carrier = group(caseGroup),
      pinion = group(caseGroup, 0, 0, 0.15);
    const crown = group(carrier, 0.068);
    crown.rotation.y = half;
    ring(crown, alloy, 0.122, 0.021);
    teeth(crown, gold, 0.143, 48, 0, 0.028);
    shaft(pinion, steel, 0.045, 0.124);
    teeth(pinion, alloy, 0.047, 14, 0, 0.055);
    const ends = [-1, 1].map((side) => {
      const g = group(caseGroup, 0.055 * side);
      shaft(g, steel, 0.068, 0.043, 0, 0, 0, "x");
      const gear = group(g);
      gear.rotation.y = half;
      teeth(gear, alloy, 0.068, 18, 0, 0.032);
      shaft(g, gold, 0.027, 0.15, side * 0.064, 0, 0, "x");
      return g;
    });
    for (const y of [-0.07, 0.07])
      shaft(carrier, copper, 0.043, 0.058, 0, y, 0, "y");
    shaft(carrier, dark, 0.014, 0.24, 0, 0, 0, "y");
    batchRigid(carrier);
    return (s, a, z, spread) => {
      caseGroup.position.set(0, 0.34, z);
      caseGroup.visible = a === 0 ? s.p.drive !== "RWD" : s.p.drive !== "FWD";
      carrier.rotation.x = s.carriers[a];
      pinion.rotation.z = s.shaft;
      ends.forEach((g, i) => {
        g.rotation.x = s.wheels[2 * a + 1 - i].rotation;
        g.position.x = (2 * i - 1) * (0.055 + spread * 0.14);
      });
    };
  }
  const frontGear = differential(drive),
    rearGear = differential(drive);
  const springPts = Array.from({ length: 97 }, (_, j) =>
    V(
      0.062 * Math.cos((j * turn) / 12),
      j / 96 - 0.5,
      0.062 * Math.sin((j * turn) / 12),
    ),
  );
  const cylinder = () => new T.CylinderGeometry(1, 1, 1, 16);
  const shafts = linkInstances(world, alloy, cylinder(), 6);
  const arms = linkInstances(world, steel, cylinder(), 16);
  const dampers = linkInstances(world, red, cylinder(), 4);
  const springs = linkInstances(
    world,
    gold,
    new T.TubeGeometry(new T.CatmullRomCurve3(springPts), 96, 0.011, 7),
    4,
  );
  const links = [shafts, arms, dampers, springs];
  const wheels = [];
  for (let i = 0; i < 4; i++) {
    const side = i % 2 ? -1 : 1;
    // Rear corners reuse the baked geometry of the matching front corner.
    // Clone the transforms so service offsets and wear remain independent.
    if (i >= 2) {
      const hub = wheels[i - 2].hub.clone();
      world.add(hub);
      const [spin, pads, caliper] = hub.children;
      const [rim, rotor] = spin.children;
      wheels.push({ rim, rotor, pads, caliper, hub, spin, side });
      continue;
    }
    const hub = group(world),
      spin = group(hub),
      rim = group(spin),
      rub = group(rim),
      rotor = group(spin),
      pads = group(hub);
    const surface = solid(
      rub,
      new T.LatheGeometry(
        [
          [0.225, -0.118],
          [0.29, -0.123],
          [0.322, -0.108],
          [0.335, -0.083],
          [0.335, 0.083],
          [0.322, 0.108],
          [0.29, 0.123],
          [0.225, 0.118],
        ].map((a) => new T.Vector2(...a)),
        64,
      ),
      rubber,
    );
    surface.rotation.z = half;
    for (const x of [-0.065, -0.025, 0.025, 0.065])
      ring(rub, dark, 0.334, 0.003, x).rotation.y = half;
    for (const s of [-1, 1]) {
      ring(rim, alloy, 0.224, 0.009, s * 0.115).rotation.y = half;
      ring(rim, dark, 0.246, 0.006, s * 0.118).rotation.y = half;
    }
    shaft(rotor, disc, 0.176, 0.025, side * 0.052, 0, 0, "x");
    shaft(spin, dark, 0.068, 0.12, side * 0.054, 0, 0, "x");
    for (let j = 0; j < 10; j++) {
      const a = (j * turn) / 10,
        arm = group(rim, side * 0.1);
      arm.rotation.x = a;
      box(arm, alloy, 0, 0.13, 0, 0.027, 0.183, 0.026).rotation.x = 0.14;
      if (j % 2 === 0)
        shaft(arm, alloy, 0.009, 0.036, side * 0.013, 0.035, 0, "x");
      for (let k = 0; k < 3; k++)
        shaft(
          arm,
          dark,
          0.004,
          0.028,
          -side * 0.048,
          0.114 + 0.021 * k,
          0.019 * k,
          "x",
        );
    }
    batchRigid(rim);
    for (const sign of [-1, 1])
      box(
        pads,
        copper,
        side * 0.052 + sign * 0.02,
        0,
        -0.137,
        0.012,
        0.12,
        0.048,
      );
    const caliper = box(
      hub,
      red,
      side * 0.048,
      0,
      -0.15,
      0.066,
      0.15,
      0.065,
      0.015,
    );
    batchRigid(pads);
    wheels.push({
      rim,
      rotor,
      pads,
      caliper,
      hub,
      spin,
      side,
    });
  }
  const frontDiff = shaft(drive, steel, 0.106, 0.42, 0, 0.34, 1, "x");
  const forwardShaft = shaft(drive, dark, 0.039, 1, 0.17, 0.36, 0.6);
  const updateShell = coachwork(body, world, {
    batchRigid,
    group,
    solid,
    box,
    ring,
    link,
    mat,
    dark,
    red,
    rubber,
    alloy,
  });
  // Single-track frame. Wheel angular position and lean are supplied by the solver.
  let cycle;
  function buildBike() {
    const bike = group(body);
    for (const side of [-1, 1]) {
      const x = side * 0.112;
      for (const [a, b] of [
        [
          [0.33, -0.7],
          [0.38, 0],
        ],
        [
          [0.38, 0],
          [0.88, 0.44],
        ],
        [
          [0.38, 0],
          [0.76, -0.34],
        ],
        [
          [0.76, -0.34],
          [0.88, 0.44],
        ],
        [
          [0.76, -0.34],
          [0.83, -0.72],
        ],
      ])
        link(bike, red, 0.025, V(x, ...a), V(x, ...b));
      link(bike, gold, 0.027, V(x, 0.94, 0.45), V(x, 0.31, 0.72));
      link(bike, alloy, 0.031, V(x, 0.36, 0.05), V(x, 0.32, -0.74));
      shaft(bike, steel, 0.048, 0.57, x, 0.33, -0.45);
    }
    box(bike, red, 0, 0.855, 0.18, 0.42, 0.32, 0.54, 0.13);
    box(bike, rubber, 0, 0.82, -0.42, 0.34, 0.1, 0.6, 0.045);
    box(bike, dark, 0, 0.5, 0.08, 0.4, 0.36, 0.4, 0.06);
    for (let i = 0; i < 7; i++)
      box(bike, alloy, 0, 0.42 + i * 0.033, 0.11, 0.44, 0.012, 0.39);
    shaft(bike, steel, 0.138, 0.45, 0, 0.386, -0.055, "x");
    const bars = new T.Group();
    bars.position.set(0, 0.997, 0.43);
    shaft(bars, alloy, 0.021, 0.66, 0, 0, 0, "x");
    for (const side of [-1, 1]) {
      shaft(bars, rubber, 0.028, 0.155, side * 0.32, 0, 0, "x");
      link(
        bars,
        steel,
        0.009,
        V(side * 0.206, 0, 0),
        V(side * 0.32, 0.16, 0.018),
      );
      box(bars, dark, side * 0.32, 0.16, 0.018, 0.125, 0.073, 0.03, 0.013);
      link(
        bike,
        steel,
        0.022,
        V(side * 0.086, 0.925, 0.444),
        V(side * 0.086, 0.997, 0.43),
      );
      box(bike, red, side * 0.12, 0.76, -0.605, 0.052, 0.09, 0.34, 0.024);
      ring(bike, alloy, 0.1, 0.013, side * 0.147, 0.32, -0.723).rotation.y =
        Math.PI / 2;
    }
    box(bike, red, 0, 0.77, -0.72, 0.29, 0.085, 0.2, 0.028);
    box(bike, dark, 0, 0.352, 0.18, 0.35, 0.1, 0.34);
    shaft(bike, alloy, 0.055, 0.31, 0, 0.495, -0.18, "x");
    shaft(bike, alloy, 0.111, 0.105, 0, 0.849, 0.548);
    ring(bike, dark, 0.114, 0.016, 0, 0.849, 0.604);
    for (const height of [0.22, 0.421])
      link(
        bike,
        dark,
        0.011,
        V(0.15, height, -0.69),
        V(0.15, 0.36 + (height - 0.32) * 0.56, -0.07),
      );
    batchRigid(bike);
    const jacket = mat(0x243747, 0.08, 0.68);
    const shell = mat(0xe3e6e8, 0.35, 0.2);
    const rider = group(bike, 0, 0.94, -0.29);
    box(rider, jacket, 0, 0.17, 0.119, 0.396, 0.52, 0.238, 0.101).rotation.x =
      0.57;
    box(rider, red, 0, 0.322, 0.209, 0.42, 0.108, 0.235, 0.052).rotation.x =
      0.57;
    const head = solid(
      rider,
      new T.SphereGeometry(0.153, 24, 16),
      shell,
      0,
      0.485,
      0.321,
    );
    head.scale.set(0.91, 1, 1.11);
    const visor = solid(
      rider,
      new T.SphereGeometry(0.161, 24, 9, 0.26, Math.PI - 0.52, 1.14, 0.72),
      mat(0x142638, 0.66, 0.17),
      0,
      0.485,
      0.321,
    );
    visor.scale.copy(head.scale);
    box(rider, shell, 0, 0.409, 0.41, 0.201, 0.092, 0.142, 0.04);
    box(rider, dark, 0, 0.413, 0.48, 0.094, 0.022, 0.012);
    for (const side of [-1, 1]) {
      const stripe = solid(
        rider,
        new T.SphereGeometry(
          0.156,
          5,
          24,
          side > 0 ? 3.03 : -0.11,
          0.22,
          0,
          1.13,
        ),
        red,
        0,
        0.485,
        0.321,
      );
      stripe.scale.copy(head.scale);
      solid(
        rider,
        new T.SphereGeometry(0.084, 12, 10),
        jacket,
        side * 0.174,
        0.311,
        0.202,
      );
      solid(
        rider,
        new T.SphereGeometry(0.081, 12, 10),
        red,
        side * 0.179,
        0.329,
        0.208,
      );
    }
    box(rider, rubber, 0, -0.008, 0, 0.34, 0.167, 0.269, 0.075);
    batchRigid(rider);
    const limbs = [];
    for (const side of [-1, 1]) {
      const knee = V(side * 0.221, 0.695, 0.088);
      solid(
        bike,
        new T.SphereGeometry(0.097, 14, 10),
        jacket,
        ...knee.toArray(),
      );
      solid(
        bike,
        new T.SphereGeometry(0.061, 14, 10),
        rubber,
        side * 0.285,
        0.689,
        0.104,
      );
      link(bike, jacket, 0.077, knee, V(side * 0.198, 0.355, -0.232));
      box(bike, rubber, side * 0.198, 0.35, -0.155, 0.123, 0.118, 0.282, 0.052);
      const thigh = link(bike, jacket, 0.096, knee, knee);
      const arm = link(bike, jacket, 0.069, knee, knee);
      const sleeve = link(bike, rubber, 0.054, knee, knee);
      const pad = solid(bike, new T.SphereGeometry(0.07, 12, 9), rubber);
      solid(
        bars,
        new T.SphereGeometry(0.057, 10, 8),
        rubber,
        side * 0.32,
        0,
        0,
      );
      limbs.push((shift) => {
        const elbow = V(side * 0.334 + shift * 0.5, 1.073, 0.023);
        const shoulder = V(side * 0.185, 0.315, 0.204)
          .applyQuaternion(rider.quaternion)
          .add(rider.position);
        const hand = V(side * 0.32, 0, 0)
          .applyQuaternion(bars.quaternion)
          .add(bars.position);
        thigh(knee, V(side * 0.104 + shift * 0.45, 0.929, -0.29));
        pad.position.copy(elbow);
        arm(shoulder, elbow);
        sleeve(elbow, hand);
      });
    }
    bike.userData.pose = (shift) => {
      rider.position.x = shift * 0.45;
      rider.rotation.z = -Math.asin((shift * 0.55) / 0.315);
      for (const update of limbs) update(shift);
    };
    bike.add(bars);
    bike.userData.bars = bars;
    return bike;
  }
  function update(s, detail) {
    updateShell(
      detail
        ? {
            ...s,
            p: { ...s.p, view: "Chassis", course: "Bench", vectors: false },
          }
        : s,
    );

    const { p } = s;
    body.rotation.set(-s.pitch, 0, s.roll);
    body.position.y =
      s.z + (p.dynamics === "Advanced" ? p.cg * (1 - Math.cos(s.roll)) : 0);
    body.position.x = p.dynamics === "Advanced" ? p.cg * Math.sin(s.roll) : 0;
    const exterior = !detail && ["Body", "Chase", "Cockpit"].includes(p.view);
    const single = !detail && p.architecture === "Motorcycle";
    if (single && !cycle) cycle = buildBike();
    if (cycle) cycle.visible = single && p.view !== "Cockpit";
    if (single) {
      body.position.x = 0;
      body.position.y = s.z;
      cycle.userData.bars.rotation.y = s.wheels[0].steer;
      cycle.userData.pose(s.riderOffset);
    }
    drive.visible = !exterior && !single;
    const spread = Number(!detail && p.view === "Exploded"),
      open = detail || spread || p.view === "Cutaway";
    const ev = p.propulsion === "Electric";
    exhaust.visible = !ev && !detail && !single && !exterior;
    exhaust.position.y = -spread * 0.54;
    exhaust.scale.z = p.wheelbase / 2.72;
    exhaust.position.z = p.wheelbase * (0.5 - p.front / 100);
    ground.visible = !detail && p.course === "Bench";
    ground.rotation.y = -s.yaw;
    grid.position.set(-(s.y % 0.5), 0.005, -(s.x % 0.5));
    ridge.visible = !detail && Math.abs(s.bumpAt - s.distance) < 4;
    if (ridge.visible)
      ridge.position.set(
        0,
        0,
        p.wheelbase * (1 - p.front / 100) + s.bumpAt - s.distance + 0.8,
      );
    rack.visible = frame.visible = !detail && !exterior && !single;
    pack.visible = !exterior && p.propulsion !== "Combustion";
    if (!exterior) {
      unit.visible = !ev;
      unit.position.y = 0.42 + spread * 0.12;
      motor.visible = pack.visible;
      motor.position.z = ev ? 0.29 : -0.29;
      motor.position.y = 0.37 + spread * 0.35;
      for (const [i, cell] of cells.entries())
        cell.material = i < s.pack.soc * cells.length ? teal : steel;
      teal.emissive.setHex(s.pack.watts < 0 ? 0x10a852 : 0x052e35);
      teal.emissiveIntensity = Math.min(1, Math.abs(s.pack.watts) / 30000);
      armature.rotation.z = s.pack.angle;
      pack.position.y = 0.16 - spread * 0.42;

      rack.position.z = p.wheelbase * (1 - p.front / 100) + 0.13;
      rack.position.x =
        p.dynamics === "Advanced" && s.rack
          ? s.rack.travel
          : 0.14 * Math.sin((s.steering * Math.PI) / 180);
      frontGear(s, 0, rack.position.z - 0.13, spread);
      rearGear(s, 1, (-p.wheelbase * p.front) / 100, spread);
      clutch.rotation.z = s.crank;
      input.rotation.z = s.input;
      shaftOut.rotation.z = s.pulleys ? s.shaft : -s.shaft;
      variator.visible = Boolean(s.pulleys);
      const epicyclic =
        p.dynamics === "Advanced" && p.transmission === "Automatic" && !ev;
      activeStage(epicyclic ? s.hydraulic : null, p.gear, spread);
      rails.visible = !variator.visible && !epicyclic;
      if (epicyclic) shaftOut.rotation.z = s.shaft;
      if (s.pulleys) {
        const spacing = 0.174 + spread * 0.19;
        const [r, R] = s.pulleys;
        const nx = (r - R) / spacing,
          ny = Math.sqrt(1 - nx * nx);
        sheaves.forEach((hub, i) => {
          hub.position.x = i * spacing;
          hub.scale.x = hub.scale.y = s.pulleys[i];
          hub.rotation.z = i ? s.shaft : s.input;
        });
        belt.forEach((span, i) => {
          const side = i ? 1 : -1;
          span.position.set(
            (spacing + nx * (r + R)) / 2,
            (side * ny * (r + R)) / 2,
            0,
          );
          span.rotation.z = -side * Math.asin(nx);
          span.scale.x = spacing * ny;
        });
      }
      plates.forEach(
        (o, i) =>
          (o.position.z =
            (i % 2 ? 0.51 : -0.05) -
            i *
              (0.016 +
                0.012 *
                  (1 - (epicyclic ? s.hydraulic.pressure : s.engagement)))),
      );
      shaftOut.position.x = epicyclic ? 0 : 0.174 + spread * 0.19;
      gears(s, spread, rails.visible);
      prop.visible = p.drive !== "FWD";
      diff.visible = prop.visible && !open;
      forwardShaft.visible = p.drive !== "RWD";
      frontDiff.visible = forwardShaft.visible && !open;
      frontDiff.position.z = p.wheelbase * (1 - p.front / 100);
      forwardShaft.scale.y = frontDiff.position.z;
      forwardShaft.position.z = frontDiff.position.z / 2;
      prop.rotation.z = s.shaft;
      diff.position.z = (-p.wheelbase * p.front) / 100;
      prop.position.z = (diff.position.z - 0.24) / 2;
      prop.scale.z = (-diff.position.z - 0.24) / 1.05;
    }
    for (const batch of links) batch.reset();
    wheels.forEach(({ rim, rotor, caliper, pads, hub, spin, side }, i) => {
      const w = s.wheels[i],
        front = i < 2;
      const z =
          p.dynamics === "Advanced" && w.station != null
            ? w.station
            : (Number(front) - p.front / 100) * p.wheelbase,
        x = side * (p.track / 2 + w.offset);
      hub.position.set(x, w.hubHeight, z);
      if (p.dynamics === "Advanced" && Math.abs(s.roll) > 0.4) {
        const y = (side * p.track) / 2;
        hub.position.x =
          body.position.x +
          y * Math.cos(s.roll) -
          w.hubHeight * Math.sin(s.roll);
      }
      const { depth, Disc, Pads } = w.parts;
      rim.visible = depth < 1 && p.view !== "Cutaway";
      caliper.visible = depth < 2;
      pads.visible = depth < 3;
      rotor.visible = depth < 4;
      rotor.scale.x = Disc / 28;
      pads.scale.x = Pads / 12;
      rim.position.x = side * spread * 0.55;
      caliper.position.x = side * (0.048 + spread * 0.32);
      pads.position.x = side * spread * 0.22;
      rotor.position.x = side * spread * 0.1;
      hub.rotation.order = "YXZ";
      hub.rotation.y = w.steer;
      hub.rotation.z = -side * w.camber;
      spin.rotation.x = w.rotation;
      hub.scale.set(p.radius / 0.335, w.radius / 0.335, p.radius / 0.335);
      hub.visible = !detail;
      if (single) {
        hub.visible = i % 2 === 0;
        hub.rotation.z = s.roll;
        hub.position.x = -w.hubHeight * Math.sin(s.roll);
        hub.position.y = w.hubHeight * Math.cos(s.roll);
        hub.scale.x *= 0.72;
        return;
      }
      if (front && !detail)
        shafts.add(
          V(
            x - side * 0.1 + 0.13 * Math.sin(w.steer),
            hub.position.y,
            z + 0.13 * Math.cos(w.steer),
          ),
          V(side * 0.44, 0, 0)
            .add(rack.position)
            .applyQuaternion(body.quaternion)
            .add(body.position),
          0.015,
        );
      const center = V(0, 0.34, z)
        .applyQuaternion(body.quaternion)
        .add(body.position);
      if (front ? p.drive !== "RWD" : p.drive !== "FWD")
        shafts.add(center, hub.position, 0.029);
      if (detail) return;
      const strut = front && p.suspension === "strut";
      const top = V(
        side * (strut ? 0.58 : 0.47),
        strut ? 0.82 : 0.69,
        z - (front ? 0.4 * Math.tan((p.caster * Math.PI) / 180) : 0),
      )
        .applyQuaternion(body.quaternion)
        .add(body.position);
      const bottom = V(x * 0.81, hub.position.y - 0.065, z);
      springs.add(bottom, top);
      dampers.add(bottom, top, 0.032);
      for (let j = strut ? 2 : 0; j < 4; j++) {
        const dy = j < 2 ? 0.08 : -0.082;
        const end = V(x * 0.88, hub.position.y + dy, z);
        const mount = V(0.44 * side, p.radius + dy, z + (j % 2 ? 0.17 : -0.17))
          .applyQuaternion(body.quaternion)
          .add(body.position);
        arms.add(end, mount, 0.018);
      }
    });
    for (const batch of links) batch.commit();
  }
  return {
    world,
    body,
    update,
    mirror: updateShell.mirror,
    dispose() {
      updateShell.dispose();
      world.removeFromParent();
      const materials = new Set([active, gold, steel, alloy]);
      const geometries = new Set();
      world.traverse((o) => {
        if (o.geometry) geometries.add(o.geometry);
        if (o.material) materials.add(o.material);
        if (o.isInstancedMesh) o.dispose();
      });
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
