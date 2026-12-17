import * as T from "three";
import { makeCockpit } from "./cockpit.js";
import { centerline, trackHeight } from "./physics/course.js";
const vec = (...a) => new T.Vector3(...a);
export function coachwork(
  body,
  world,
  { group, solid, box, ring, link, mat, dark, red, rubber, alloy, batchRigid },
) {
  const shell = group(body),
    road = group(world);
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
    const y = dz < 0.42 ? 0.33 + Math.sqrt(0.42 ** 2 - dz ** 2) : 0.19;
    h = Math.max(h, y + 0.027);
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
    // Door shut lines follow the sill and shoulder stations.
    for (const z of [-0.77, 0.81]) {
      const a = vec(s * 0.87, 0.22, z),
        b = vec(s * 0.909, 0.66, z);
      link(shell, graphite, 0.005, a, b);
      link(shell, graphite, 0.005, b, vec(s * 0.842, 0.796, z - 0.03));
    }
    link(
      shell,
      graphite,
      0.005,
      vec(s * 0.86, 0.225, -0.77),
      vec(s * 0.86, 0.225, 0.81),
    );
    link(
      shell,
      graphite,
      0.028,
      vec(s * 0.77, 0.832, 0.54),
      vec(s * 0.965, 0.961, 0.57),
    );
    box(shell, paint, s * 0.962, 0.976, 0.57, 0.232, 0.101, 0.134, 0.038);
    box(shell, stripe, s * 0.962, 0.976, 0.498, 0.209, 0.088, 0.028, 0.026);
    box(shell, alloy, s * 0.962, 0.978, 0.479, 0.183, 0.068, 0.012, 0.022);
    box(shell, lamp, s * 0.995, 0.977, 0.637, 0.135, 0.01, 0.013);
    // Joint around the bonnet and the louvred air outlets.
    let previous;
    for (const [z, w, h] of stations.filter((a) => a[0] >= 1)) {
      const point = vec(s * w * 0.59, h + 0.012, z);
      if (previous) link(shell, graphite, 0.004, previous, point);
      previous = point;
    }
    const duct = box(
      shell,
      graphite,
      s * 0.325,
      0.795,
      1.295,
      0.206,
      0.014,
      0.272,
      0.006,
    );
    duct.rotation.x = 0.077;
    for (let k = 0; k < 5; k++)
      box(
        shell,
        stripe,
        s * 0.325,
        0.807 - 0.0034 * k,
        1.205 + k * 0.044,
        0.188,
        0.014,
        0.023,
      ).rotation.x = 0.31;
    box(shell, stripe, s * 0.91, 0.336, -0.77, 0.035, 0.18, 0.244, 0.015);
    for (let j = 0; j < 4; j++)
      box(
        shell,
        graphite,
        s * 0.936,
        0.278 + j * 0.039,
        -0.77,
        0.018,
        0.014,
        0.203,
      );
    box(shell, graphite, s * 0.687, 0.34, 2.175, 0.265, 0.12, 0.061, 0.026);
    for (let j = 0; j < 3; j++)
      box(shell, alloy, s * 0.687, 0.309 + 0.03 * j, 2.208, 0.23, 0.006, 0.008);
    for (const x of [0.529, 0.662]) {
      box(shell, graphite, s * x, 0.465, 2.151, 0.118, 0.114, 0.06, 0.027);
      ring(shell, alloy, 0.043, 0.006, s * x, 0.465, 2.184);
      ring(shell, lamp, 0.032, 0.005, s * x, 0.465, 2.186);
    }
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
        new T.TorusGeometry(0.42, 0.015, 8, 54, Math.PI),
        paint,
      );
      a.position.set(s * 0.916, 0.33, front * 1.36);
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
  box(shell, graphite, 0, 0.154, 0, 1.6, 0.046, 1.91, 0.018);
  box(shell, stripe, 0, 0.158, 2.095, 1.805, 0.029, 0.31, 0.014);
  box(shell, graphite, 0, 0.453, -2.192, 0.522, 0.139, 0.019, 0.009);
  box(shell, alloy, 0, 0.454, -2.205, 0.451, 0.1, 0.011);
  for (let k = -1; k <= 1; k++)
    box(
      shell,
      paint,
      k * 0.051,
      0.451,
      -2.215,
      0.032,
      0.071,
      0.009,
    ).rotation.z = -0.35;
  box(shell, graphite, 0, 0.191, -1.925, 1.516, 0.037, 0.542).rotation.x = 0.12;
  for (const x of [-0.58, 0.58, -0.73, 0.73]) {
    const bore = solid(
      shell,
      new T.CylinderGeometry(0.059, 0.059, 0.032, 24),
      rubber,
      x,
      0.263,
      -2.18,
    );
    bore.rotation.x = Math.PI / 2;
  }
  for (const z of [-1.36, 1.36]) {
    const well = solid(
      shell,
      new T.CylinderGeometry(0.359, 0.359, 1.11, 44),
      rubber,
      0,
      0.36,
      z,
    );
    well.rotation.z = Math.PI / 2;
  }
  batchRigid(shell);
  const cockpitView = makeCockpit(
    body,
    box,
    solid,
    ring,
    link,
    graphite,
    alloy,
    rubber,
    red,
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
  road.matrixAutoUpdate = false;
  const strips = [];
  let lastBase, lastCourse;
  const wet = new T.MeshStandardMaterial({
    color: 0x315067,
    roughness: 0.13,
    metalness: 0.25,
  });
  for (const [left, right, m, h] of [
    [-5, 5, track, 0],
    [-5, 5, wet, 0.002],
    ...[-250, -11, -9, -7, 5, 7, 9, 11].map((left, i) => [
      left,
      [-11, -9, -7, -5, 7, 9, 11, 250][i],
      verge,
      -0.005,
    ]),
    [-4.76, -4.68, white, 0.004],
    [4.68, 4.76, white, 0.004],
    [-0.043, 0.043, amber, 0.004],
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
    strips.push({ o, left, right, pos, h, g, m });
  }
  // Instances are local to the cached strip, so only the parent moves each frame.
  const posts = group(road);
  const markers = [alloy, amber, white].map((m, i) => {
    const mesh = new T.InstancedMesh(
      i
        ? new T.BoxGeometry(0.09, 0.14, 0.09)
        : new T.BoxGeometry(0.085, 0.64, 0.085),
      m,
      i ? 24 : 48,
    );
    posts.add(mesh);
    return mesh;
  });
  const matrix = new T.Matrix4();
  const arrows = [
    0xff9739, 0x65dfc6, 0x88c7ff, 0x88c7ff, 0x88c7ff, 0x88c7ff,
  ].map((color) => {
    const arrow = new T.ArrowHelper(vec(0, 1, 0), vec(), 1, color, 0.12, 0.09);
    world.add(arrow);
    return arrow;
  });
  function update(s) {
    const p = s.p;
    const cockpit = p.view === "Cockpit";
    shell.visible = p.view === "Body" || p.view === "Chase";
    shell.scale.set(p.track / 1.64, 1, p.wheelbase / 2.72);
    shell.position.z = p.wheelbase * (0.5 - p.front / 100);
    tail.color.setHex(p.brake > 0 ? 0xff5665 : 0xc71430);
    cockpitView.update(s);
    road.visible = p.course !== "Bench";
    if (road.visible) {
      const base = Math.floor(s.x / 12) * 12;
      // Coordinates relative to the chassis tangent plane. Three's X is world left.
      const c = s.courseState;
      road.matrix.makeRotationY(-s.yaw);
      road.matrix.elements[1] = -c.gy;
      road.matrix.elements[9] = -c.gx;
      road.matrix.elements[13] = -c.height;
      road.matrixWorldNeedsUpdate = true;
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
      const key = [p.course, p.grade, p.bank, p.bankGain].join("/");
      const dirty = base !== lastBase || key !== lastCourse;
      lastBase = base;
      lastCourse = key;
      for (const { o, left, right, pos, h, g, m } of strips) {
        o.position.set(-s.y, 0, base - s.x);
        if (m === wet) {
          const first = Math.max(0, 2 * (42 - base + 180)),
            end = Math.min(720, 2 * (90 - base + 180));
          o.visible = p.course === "Proving ground" && first < end;
          if (o.visible) g.setDrawRange(first * 6, (end - first) * 6);
        }
        if (!dirty) continue;
        for (let i = 0; i <= 720; i++) {
          const dx = (i - 360) * 0.5,
            x = base + dx,
            y = centerline(p.course, x);
          pos.setXYZ(2 * i, y + left, h + trackHeight(p, x, y + left), dx);
          pos.setXYZ(
            2 * i + 1,
            y + right,
            h + trackHeight(p, x, y + right),
            dx,
          );
        }
        pos.needsUpdate = true;
        if (!m.isMeshBasicMaterial) g.computeVertexNormals();
      }
      posts.position.set(-s.y, 0, base - s.x);
      if (dirty) {
        for (let i = 0; i < 48; i++) {
          const z = (Math.floor(i / 2) - 12) * 12;
          const y = centerline(p.course, base + z) + (i % 2 ? -5.3 : 5.3);
          markers[0].setMatrixAt(
            i,
            matrix.makeTranslation(y, trackHeight(p, base + z, y) + 0.32, z),
          );
          markers[i % 2 ? 1 : 2].setMatrixAt(
            Math.floor(i / 2),
            matrix.makeTranslation(y, trackHeight(p, base + z, y) + 0.62, z),
          );
        }
        for (const m of markers) {
          m.instanceMatrix.needsUpdate = true;
          m.computeBoundingSphere();
        }
      }
    }
    if (!p.vectors || cockpit) {
      for (const a of arrows) a.visible = false;
      return;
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
  }
  update.mirror = cockpitView.mirror;
  update.dispose = cockpitView.dispose;
  return update;
}
