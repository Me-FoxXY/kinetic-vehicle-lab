import * as T from "three";
import { centerline, roadHeight } from "./physics/course.js";
const vec = (...a) => new T.Vector3(...a);
export function coachwork(
  body,
  world,
  { group, solid, box, ring, link, mat, dark, red, rubber, alloy },
) {
  const shell = group(body),
    road = group(world),
    cabin = group(body);
  const paint = new T.MeshPhysicalMaterial({
    color: 0x9d1733,
    metalness: 0.47,
    roughness: 0.25,
    clearcoat: 1,
    side: T.DoubleSide,
  });
  const glass = new T.MeshPhysicalMaterial({
    color: 0x142734,
    metalness: 0.3,
    roughness: 0.12,
    clearcoat: 1,
    side: T.DoubleSide,
  });
  const graphite = mat(0x1d2027, 0.25, 0.42),
    stripe = mat(0x15191e, 0.3, 0.24);
  const lamp = new T.MeshBasicMaterial({ color: 0xdff6ff });
  const tail = new T.MeshBasicMaterial({ color: 0xff2635 });
  // Loft successive symmetric cross sections, with wheel cutouts along the sills.
  function loft(parent, material, sections, profile) {
    const xyz = [],
      indices = [],
      cols = profile(sections[0]).length;
    sections.forEach((s, i) => {
      const points = profile(s);
      points.forEach(([x, y], j) => {
        xyz.push(x, y, s[0]);
        if (!i || !j) return;
        const a = i * cols + j;
        indices.push(a - cols - 1, a - cols, a, a - cols - 1, a, a - 1);
      });
    });
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    solid(parent, g, material);
  }
  const stations = [
    [-2.14, 0.77, 0.65],
    [-2.05, 0.88, 0.78],
    [-1.78, 0.925, 0.81],
    [-1.42, 0.94, 0.85],
    [-1.06, 0.93, 0.84],
    [-0.6, 0.89, 0.8],
    [0.5, 0.88, 0.78],
    [1, 0.91, 0.8],
    [1.38, 0.94, 0.77],
    [1.74, 0.922, 0.72],
    [2, 0.89, 0.59],
    [2.17, 0.8, 0.495],
  ];
  const sections = [];
  for (let i = 1; i < stations.length; i++) {
    const a = stations[i - 1],
      b = stations[i];
    for (let j = 0; j <= 10; j++) {
      if (i > 1 && !j) continue;
      sections.push(a.map((v, k) => v + ((b[k] - v) * j) / 10));
    }
  }
  loft(shell, paint, sections, ([z, w, h]) => {
    const dz = Math.min(Math.abs(z - 1.36), Math.abs(z + 1.36));
    const y = dz < 0.404 ? 0.325 + Math.sqrt(0.404 ** 2 - dz ** 2) : 0.19;
    const side = [
      [w - 0.036, y],
      [w, Math.max(y, h - 0.14)],
      [w - 0.04, Math.max(y, h - 0.045)],
      [0.76 * w, h],
      [0.57 * w, h + 0.012],
    ];
    return [
      ...side.map(([x, y]) => [-x, y]),
      [0, h + 0.027],
      ...side.reverse(),
    ];
  });
  loft(
    shell,
    glass,
    [
      [-1.62, 0.7, 0.846],
      [-0.78, 0.69, 1.22],
      [-0.49, 0.68, 1.29],
      [0.13, 0.67, 1.285],
      [0.72, 0.75, 0.9],
      [0.89, 0.75, 0.79],
    ],
    ([z, w, h]) => [
      [-0.805, 0.78],
      [-w, h - 0.042],
      [-w + 0.07, h],
      [0, h + 0.022],
      [w - 0.07, h],
      [w, h - 0.042],
      [0.805, 0.78],
    ],
  );
  box(shell, stripe, 0, 1.287, -0.2, 1.29, 0.065, 0.78, 0.03);
  for (const side of [-1, 1]) {
    const s = side;
    for (const [a, b] of [
      [
        [0.79, 0.8, 0.86],
        [0.614, 1.28, 0.16],
      ],
      [
        [0.64, 1.28, -0.52],
        [0.82, 0.817, -1.42],
      ],
      [
        [0.672, 1.28, -0.35],
        [0.8, 0.795, -0.37],
      ],
    ])
      link(
        shell,
        paint,
        0.042,
        vec(s * a[0], a[1], a[2]),
        vec(s * b[0], b[1], b[2]),
      );
    box(shell, paint, s * 0.855, 0.998, 0.57, 0.24, 0.082, 0.147, 0.035);
    box(shell, stripe, s * 0.866, 0.18, 0, 0.104, 0.085, 1.92, 0.035);
    box(shell, alloy, s * 0.904, 0.69, -0.44, 0.02, 0.029, 0.155);
    box(shell, graphite, s * 0.625, 0.52, 2.115, 0.406, 0.137, 0.093, 0.038);
    box(shell, lamp, s * 0.62, 0.54, 2.169, 0.365, 0.031, 0.023);
    box(shell, lamp, s * 0.78, 0.482, 2.166, 0.029, 0.122, 0.018);
    box(shell, stripe, s * 0.474, 0.742, -2.125, 0.72, 0.106, 0.086, 0.035);
    box(shell, tail, s * 0.474, 0.747, -2.171, 0.661, 0.037, 0.025, 0.009);
    box(shell, stripe, s * 0.533, 0.88, -1.82, 0.042, 0.2, 0.086);
    ring(shell, alloy, 0.066, 0.011, s * 0.58, 0.263, -2.172);
    ring(shell, alloy, 0.066, 0.011, s * 0.73, 0.263, -2.172);
    for (const front of [-1, 1]) {
      const a = new T.Mesh(
        new T.TorusGeometry(0.396, 0.022, 6, 46, Math.PI),
        paint,
      );
      a.position.set(s * 0.91, 0.325, front * 1.36);
      a.rotation.y = Math.PI / 2;
      shell.add(a);
    }
  }
  box(shell, paint, 0, 0.436, -2.11, 1.665, 0.44, 0.14, 0.067);
  box(shell, graphite, 0, 0.244, -2.113, 1.72, 0.18, 0.116, 0.036);
  box(shell, stripe, 0, 0.993, -1.84, 1.79, 0.052, 0.216, 0.021);
  box(shell, stripe, 0, 0.349, 2.116, 1.61, 0.302, 0.125, 0.04);
  box(shell, paint, 0, 0.199, 2.092, 1.752, 0.067, 0.18, 0.024);
  for (let i = -8; i <= 8; i++)
    box(shell, rubber, i * 0.051, 0.35, 2.186, 0.018, 0.194, 0.02);
  for (let i = -3; i <= 3; i++)
    box(shell, rubber, i * 0.116, 0.22, -2.185, 0.024, 0.148, 0.157);
  const steering = group(cabin, 0.33, 0.855, 0.337);
  ring(steering, rubber, 0.183, 0.021);
  box(steering, graphite, 0, 0, 0, 0.151, 0.113, 0.075, 0.031);
  box(steering, red, 0, 0.18, 0, 0.019, 0.045, 0.044);
  for (const a of [0, Math.PI, -Math.PI / 2]) {
    const spoke = group(steering);
    spoke.rotation.z = a;
    box(spoke, alloy, 0.117, 0, 0, 0.112, 0.031, 0.025);
  }
  box(cabin, graphite, 0, 0.735, 0.714, 1.84, 0.151, 0.52, 0.066);
  for (const s of [-1, 1])
    link(
      cabin,
      rubber,
      0.041,
      vec(0.844 * s, 0.789, 0.84),
      vec(0.65 * s, 1.364, 0.045),
    );
  // Local strip centred on the car, transformed into the vehicle frame.
  const track = mat(0x30363c, 0.04, 0.84),
    verge = mat(0x182624, 0.02, 0.92);
  const white = new T.MeshBasicMaterial({
    color: 0xb3c2c3,
    side: T.DoubleSide,
  });
  const amber = new T.MeshBasicMaterial({
    color: 0xfcac41,
    side: T.DoubleSide,
  });
  const field = solid(road, new T.PlaneGeometry(700, 700), verge, 0, 0.001, 0);
  field.rotation.x = -Math.PI / 2;
  const strips = [];
  let lastBase, lastCourse;
  const wet = new T.MeshStandardMaterial({
    color: 0x315067,
    roughness: 0.13,
    metalness: 0.25,
  });
  const puddle = solid(road, new T.PlaneGeometry(10, 48), wet, 0, 0.016, 66);
  puddle.rotation.x = -Math.PI / 2;
  puddle.castShadow = false;
  puddle.receiveShadow = true;
  for (const [left, right, m, h] of [
    [-5, 5, track, 0.015],
    [-4.76, -4.68, white, 0.018],
    [4.68, 4.76, white, 0.018],
    [-0.043, 0.043, amber, 0.018],
  ]) {
    const g = new T.BufferGeometry(),
      idx = [],
      pos = new T.BufferAttribute(new Float32Array(721 * 6), 3);
    for (let i = 0; i < 720; i++) {
      if (m === amber && i % 24 >= 12) continue;
      const a = i * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    g.setAttribute("position", pos);
    g.setIndex(idx);
    const o = solid(road, g, m);
    o.frustumCulled = false;
    o.castShadow = false;
    o.receiveShadow = true;
    strips.push({ o, left, right, pos, h, g });
  }
  const posts = Array.from({ length: 48 }, (_, i) => {
    const p = group(road);
    box(p, alloy, 0, 0.32, 0, 0.085, 0.64, 0.085);
    box(p, i % 2 ? amber : white, 0, 0.62, 0, 0.09, 0.14, 0.09);
    return p;
  });
  const arrows = [
    0xff9739, 0x65dfc6, 0x88c7ff, 0x88c7ff, 0x88c7ff, 0x88c7ff,
  ].map((color) => {
    const arrow = new T.ArrowHelper(vec(0, 1, 0), vec(), 1, color, 0.12, 0.09);
    world.add(arrow);
    return arrow;
  });
  return (s) => {
    const p = s.p;
    const cockpit = p.view === "Cockpit";
    shell.visible = p.view === "Body" || p.view === "Chase";
    shell.scale.set(p.track / 1.64, 1, p.wheelbase / 2.72);
    shell.position.z = p.wheelbase * (0.5 - p.front / 100);
    tail.color.setHex(p.brake > 0 ? 0xff5665 : 0xc71430);
    cabin.visible = cockpit;
    steering.rotation.z = ((s.steering * Math.PI) / 180) * 12;
    road.visible = p.course !== "Bench";
    if (road.visible) {
      const base = Math.floor(s.x / 12) * 12;
      road.rotation.y = -s.yaw;
      track.color.setHex(
        {
          asphalt: 0x343a40,
          gravel: 0x765e47,
          ice: 0x7692ab,
          snow: 0xc2c8cc,
          concrete: 0x636668,
        }[p.surface],
      );
      track.roughness = p.weather === "dry" ? 0.92 : 0.32;
      // Cache a local mesh until the vehicle crosses a 12 m tile boundary.
      // Only the parent transform changes between tiles.
      const dirty = base !== lastBase || p.course !== lastCourse;
      lastBase = base;
      lastCourse = p.course;
      puddle.visible = p.course === "Proving ground";
      puddle.position.set(-s.y, 0.016, 66 - s.x);
      for (const strip of strips) {
        strip.o.position.set(-s.y, 0, base - s.x);
        if (!dirty) continue;
        const { left, right, pos, h } = strip;
        for (let i = 0; i <= 720; i++) {
          const dx = (i - 360) * 0.5,
            x = base + dx;
          const y = centerline(p.course, x),
            height = h + roadHeight(p.course, x);
          pos.setXYZ(2 * i, y + left, height, dx);
          pos.setXYZ(2 * i + 1, y + right, height, dx);
        }
        pos.needsUpdate = true;
      }
      if (dirty) strips[0].g.computeVertexNormals();
      posts.forEach((o, i) => {
        const x = base + (Math.floor(i / 2) - 12) * 12;
        o.position.set(
          centerline(p.course, x) - s.y + (i % 2 ? -5.3 : 5.3),
          0,
          x - s.x,
        );
      });
    }
    const forces = [s.drag, s.downforce, ...s.wheels.map((w) => w.load)];
    arrows.forEach((a, i) => {
      a.visible = p.vectors && !cockpit && forces[i] > 2;
      a.position.set(
        i < 2 ? 0 : (i % 2 ? -1 : 1) * p.track * 0.68,
        i < 2 ? 1.62 : 0.08,
        i === 1 ? -0.86 : i === 0 ? 0 : ((i < 4 ? 1 : -1) * p.wheelbase) / 2,
      );
      a.setDirection(
        i === 0 ? vec(0, 0, s.u >= 0 ? -1 : 1) : vec(0, i === 1 ? -1 : 1, 0),
      );
      a.setLength(
        Math.min(2, 0.13 + forces[i] / (i < 2 ? 420 : 4200)),
        0.115,
        0.07,
      );
    });
  };
}
