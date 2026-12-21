import { bankAngle, bankOffset } from "./physics/layout.js";
import * as T from "three";

// Transparent sectioned jackets, cooler, filter and branches. Only route geometry
// lives here. Volume transport and jet speed are supplied by the simulation.
export function makeCircuits(
  root,
  { spec, pitch, length, bore, deck, base, rows, banks, angle, split },
) {
  const cooling = new T.Group(),
    oil = new T.Group();
  root.add(cooling, oil);
  const steel = new T.MeshStandardMaterial({
    color: 0x66777e,
    metalness: 0.72,
    roughness: 0.32,
  });
  const dark = new T.MeshStandardMaterial({
    color: 0x223237,
    metalness: 0.5,
    roughness: 0.4,
  });
  const cold = new T.MeshPhysicalMaterial({
    color: 0x20c9ff,
    roughness: 0.19,
    clearcoat: 1,
    clearcoatRoughness: 0.13,
    emissive: 0x073443,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });
  const hot = cold.clone();
  hot.color.setHex(0xff7550);
  hot.emissive.setHex(0x321307);
  const amber = cold.clone();
  amber.color.setHex(0xffa522);
  amber.emissive.setHex(0x452408);
  const sphere = new T.SphereGeometry(0.055, 8, 6);
  const dot = new T.MeshBasicMaterial({
    color: 0xbdfcff,
    toneMapped: false,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const jet = dot.clone();
  jet.color.setHex(0xffbd38);
  const markers = new T.InstancedMesh(sphere, dot, 32 * banks + 22),
    jets = new T.InstancedMesh(sphere, jet, rows * banks * 8);
  for (const m of [markers, jets]) {
    m.frustumCulled = false;
    m.renderOrder = 7;
  }
  cooling.add(markers);
  oil.add(jets);
  const jetEnd = new T.Vector3(),
    pose = new T.Object3D(),
    v = new T.Vector3();
  function mesh(parent, g, m, x, y, z) {
    const o = new T.Mesh(g, m);
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  }
  const box = (x, y, z, w, h, d, m) =>
    mesh(cooling, new T.BoxGeometry(w, h, d), m, x, y, z);
  function route(parent, points, mat, r = 0.09) {
    const path = new T.CatmullRomCurve3(
      points.map((pt) => new T.Vector3(...pt)),
    );
    mesh(parent, new T.TubeGeometry(path, 48, r, 8), mat, 0, 0, 0);
    return path;
  }
  const branches = [],
    nozzles = [];
  for (let j = 0; j < banks; j++) {
    const beta = bankAngle(spec, j),
      offset = bankOffset(spec, j),
      side = beta < 0 || beta > 180 ? -1 : 1,
      sine = side * Math.sin((beta * Math.PI) / 180),
      cosine = Math.cos((beta * Math.PI) / 180);
    const x = side * deck * sine,
      y = deck * cosine;
    const feed = route(
      cooling,
      [
        [0, 0.25, length / 2 + 1],
        [x, 1, length / 2 + 0.5],
        [x, y - 0.65, length / 2],
        [x, y - 0.65, -length / 2],
      ],
      cold,
    );
    const ret = route(
      cooling,
      [
        [x, y - 0.65, -length / 2],
        [x, y + 0.4, -length / 2],
        [x, y + 0.5, 0],
        [x, y + 0.5, length / 2],
        [4.9, 3.15, length / 2 + 1.5],
      ],
      hot,
    );
    branches.push([feed, 16, false], [ret, 16, true]);
    const bank = new T.Group();
    bank.rotation.z = (-beta * Math.PI) / 180;
    bank.position.z = offset;
    cooling.add(bank);
    for (let i = 0; i < rows; i++) {
      const z = (i - (rows - 1) / 2) * pitch;
      mesh(
        bank,
        new T.CylinderGeometry(
          bore + 0.12,
          bore + 0.12,
          deck - base - 0.2,
          28,
          1,
          true,
        ),
        cold,
        0,
        (deck + base) / 2,
        z,
      );
      for (const h of [deck - 0.18, base + 0.15]) {
        const ring = mesh(
          bank,
          new T.TorusGeometry(bore + 0.12, 0.05, 6, 30),
          cold,
          0,
          h,
          z,
        );
        ring.rotation.x = Math.PI / 2;
      }
      const start = [side * 0.65, 0.48, z + offset],
        end = [side * (base * sine + 0.18), base * cosine - 0.1, z + offset];
      route(oil, [start, end], amber, 0.045);
      mesh(oil, new T.CylinderGeometry(0.055, 0.095, 0.24, 8), steel, ...end);
      nozzles.push({
        side,
        z: end[2],
        origin: new T.Vector3(...end),
        sine,
        cosine,
        id: i + j * rows,
      });
    }
  }
  const z = length / 2 + 1.5;
  box(4.9, 1.24, z, 3.3, 3.65, 0.22, dark);
  for (let i = 0; i < 26; i++)
    box(3.38 + i * 0.12, 1.24, z + 0.13, 0.036, 3.54, 0.13, steel);
  for (const y of [-0.62, 3.1]) box(4.9, y, z, 3.5, 0.21, 0.42, steel);
  branches.push([
    route(
      cooling,
      [
        [4.9, 3.15, z],
        [6.35, 3, z],
        [6.35, -0.55, z],
        [4, -0.62, z],
        [0, 0.25, length / 2 + 1],
      ],
      cold,
      0.13,
    ),
    22,
    true,
  ]);
  const spill = new T.InstancedMesh(sphere, dot, 14);
  spill.frustumCulled = false;
  const puddle = new T.Mesh(new T.CircleGeometry(1, 48), cold.clone());
  puddle.rotation.x = -Math.PI / 2;
  puddle.material.opacity = 0.6;
  cooling.add(spill, puddle);
  const pump = mesh(
    cooling,
    new T.CylinderGeometry(0.52, 0.52, 0.46, 32),
    steel,
    0,
    0.25,
    length / 2 + 1,
  );
  pump.rotation.x = Math.PI / 2;
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    mesh(
      cooling,
      new T.CylinderGeometry(0.053, 0.053, 0.15, 6),
      dark,
      0.38 * Math.cos(a),
      0.25 + 0.38 * Math.sin(a),
      length / 2 + 1.24,
    ).rotation.x = Math.PI / 2;
  }
  mesh(
    oil,
    new T.CylinderGeometry(0.45, 0.45, 1.26, 32),
    dark,
    2,
    -0.8,
    -length / 2 + 0.45,
  );
  for (const y of [-1.38, -0.25])
    mesh(
      oil,
      new T.CylinderGeometry(0.47, 0.47, 0.09, 32),
      steel,
      2,
      y,
      -length / 2 + 0.45,
    );
  route(
    oil,
    [
      [0, -1.5, -length / 2],
      [2, -1.4, -length / 2 + 0.45],
      [2, -0.15, -length / 2 + 0.45],
      [1.4, 0.47, -length / 2],
      [1.4, 0.47, length / 2],
    ],
    amber,
  );
  function put(m, i, point) {
    pose.position.copy(point);
    pose.updateMatrix();
    m.setMatrixAt(i, pose.matrix);
  }
  return {
    update(s, system) {
      cooling.visible = system === "cooling";
      oil.visible = system === "lubrication";
      if (cooling.visible) {
        const { drops, radius } = s.cooling.leak;
        spill.count = drops.length;
        drops.forEach((d, i) => put(spill, i, v.set(6.39, -0.7 - d * 20, z)));
        spill.instanceMatrix.needsUpdate = true;
        puddle.visible = radius > 0;
        puddle.position.set(6.39, spec.radial ? -9.27 : -4.27, z);
        puddle.scale.setScalar(radius * 20);
        if (s.cooling.outletK != null)
          cold.color.setHSL(
            0.54 -
              0.38 * Math.min(1, Math.max(0, (s.cooling.outletK - 310) / 90)),
            0.9,
            0.54,
          );
        hot.opacity = 0.18 + 0.34 * Math.min(1, s.cooling.radiatorFlow / 30);
        cold.opacity = 0.18 + 0.35 * Math.min(1, s.cooling.pumpFlow / 45);
        let n = 0;
        for (const [curve, count, radiator] of branches) {
          if ((radiator ? s.cooling.radiatorFlow : s.cooling.pumpFlow) <= 0)
            continue;
          for (let i = 0; i < count; i++)
            put(
              markers,
              n++,
              curve.getPoint(
                (i / count +
                  (radiator ? s.cooling.radiatorPhase : s.cooling.phase)) %
                  1,
                v,
              ),
            );
        }
        markers.count = n;
        markers.instanceMatrix.needsUpdate = true;
        hot.color.setHSL(
          0.52 - 0.5 * Math.min(1, Math.max(0, (s.thermal.coolant - 310) / 80)),
          0.94,
          0.57,
        );
      }
      if (oil.visible) {
        amber.opacity = 0.15 + 0.45 * Math.min(1, s.oil.pressure / 400000);
        let n = 0;
        for (const nozzle of nozzles) {
          const c = s.assembly.cylinders[nozzle.id];
          const h = c.pistonY * 20 - 0.35;
          const end = jetEnd.set(
            nozzle.side * h * nozzle.sine,
            h * nozzle.cosine,
            nozzle.z,
          );
          for (let i = 0; i < 8 && s.oil.jetFlow > 1e-9; i++)
            put(
              jets,
              n++,
              v.lerpVectors(nozzle.origin, end, (s.jetPhase + i / 8) % 1),
            );
        }
        jets.count = n;
        jets.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      const resources = new Set();
      for (const g of [cooling, oil]) {
        g.traverse((o) => {
          if (o.geometry) {
            resources.add(o.geometry);
            resources.add(o.material);
            o.dispose?.();
          }
        });
        root.remove(g);
      }
      for (const r of resources) r.dispose();
    },
  };
}
