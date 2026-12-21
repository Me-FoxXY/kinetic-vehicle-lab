import * as T from "three";
import { makeCockpit } from "./cockpit.js";
import { circuitRadius, centerline, trackHeight } from "./physics/course.js";
const vec = (...a) => new T.Vector3(...a);
export function coachwork(
  body,
  world,
  { group, solid, box, ring, link, mat, dark, red, rubber, alloy, batchRigid },
) {
  const shell = group(body),
    road = group(world);
  const leftDoor = new T.Group(),
    rightDoor = new T.Group(),
    bonnet = new T.Group();
  const paint = new T.MeshPhysicalMaterial({
    color: 0x9d1733,
    metalness: 0.47,
    roughness: 0.25,
    clearcoat: 1,
    side: T.DoubleSide,
  });
  const glass = new T.MeshPhysicalMaterial({
    color: 0x22384b,
    transparent: true,
    opacity: 0.47,
    depthWrite: false,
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
      groups = new Map(),
      cols = profile(sections[0]).length;
    sections.forEach((s, i) => {
      const points = profile(s);
      points.forEach(([x, y], j) => {
        xyz.push(x, y, s[0]);
        if (!i || !j) return;
        const a = i * cols + j;
        const middle = (sections[i - 1][0] + s[0]) / 2;
        let owner = parent;
        if (material === paint) {
          if (middle >= 0.89 && (j === 5 || j === 6)) owner = bonnet;
          if (middle >= -0.77 && middle < 0.81) {
            if (j <= 3) owner = rightDoor;
            if (j >= 8) owner = leftDoor;
          }
          // Open the cabin between the bulkheads.
          if (middle > -0.78 && middle < 0.81 && j >= 4 && j <= 7) return;
        } else if (middle > -0.78 && middle < 0.72) {
          if (j === 1) owner = rightDoor;
          if (j === 6) owner = leftDoor;
        }
        if (!groups.has(owner)) groups.set(owner, []);
        groups
          .get(owner)
          .push(a - cols - 1, a - cols, a, a - cols - 1, a, a - 1);
      });
    });
    for (const [owner, indices] of groups) {
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
      g.setIndex(indices);
      g.computeVertexNormals();
      solid(owner, g, material);
    }
  }
  const stations = [
    [-2.14, 0.77, 0.65],
    [-2.05, 0.88, 0.78],
    [-1.78, 0.925, 0.81],
    [-1.42, 0.94, 0.85],
    [-1.06, 0.93, 0.84],
    [-0.77, 0.904, 0.816],
    [-0.6, 0.89, 0.8],
    [0.5, 0.88, 0.78],
    [0.81, 0.899, 0.792],
    [0.89, 0.904, 0.795],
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
      [0.79, h],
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
    const door = side === 1 ? leftDoor : rightDoor;
    // Door shut lines follow the sill and shoulder stations.
    for (const z of [-0.77, 0.81]) {
      const a = vec(s * 0.87, 0.22, z),
        b = vec(s * 0.909, 0.66, z);
      link(door, graphite, 0.005, a, b);
      link(door, graphite, 0.005, b, vec(s * 0.842, 0.796, z - 0.03));
    }
    link(
      door,
      graphite,
      0.005,
      vec(s * 0.86, 0.225, -0.77),
      vec(s * 0.86, 0.225, 0.81),
    );
    link(
      door,
      graphite,
      0.028,
      vec(s * 0.77, 0.832, 0.54),
      vec(s * 0.965, 0.961, 0.57),
    );
    box(door, paint, s * 0.962, 0.976, 0.57, 0.232, 0.101, 0.134, 0.038);
    box(door, stripe, s * 0.962, 0.976, 0.498, 0.209, 0.088, 0.028, 0.026);
    box(door, alloy, s * 0.962, 0.978, 0.479, 0.183, 0.068, 0.012, 0.022);
    box(door, lamp, s * 0.995, 0.977, 0.637, 0.135, 0.01, 0.013);
    // Joint around the bonnet and the louvred air outlets.
    let previous;
    for (const [z, w, h] of stations.filter((a) => a[0] >= 1)) {
      const point = vec(s * w * 0.59, h + 0.012, z);
      if (previous) link(bonnet, graphite, 0.004, previous, point);
      previous = point;
    }
    const duct = box(
      bonnet,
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
        bonnet,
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
    box(door, alloy, s * 0.898, 0.686, -0.44, 0.03, 0.029, 0.155, 0.008);
    box(door, graphite, s * 0.81, 0.537, 0.02, 0.067, 0.43, 1.47, 0.032);
    box(door, stripe, s * 0.764, 0.55, 0.04, 0.075, 0.055, 0.65, 0.023);
    box(door, alloy, s * 0.756, 0.663, 0.23, 0.035, 0.022, 0.16, 0.009);
    box(door, paint, s * 0.829, 0.757, 0.02, 0.089, 0.07, 1.55, 0.03);
    // Bucket seats, contrast bolsters and harness slots.
    const cx = s * 0.357;
    box(shell, rubber, cx, 0.36, -0.19, 0.52, 0.15, 0.55, 0.065);
    box(shell, rubber, cx, 0.676, -0.456, 0.51, 0.61, 0.134, 0.06).rotation.x =
      -0.17;
    box(shell, stripe, cx, 1.004, -0.541, 0.312, 0.19, 0.14, 0.06);
    for (const edge of [-1, 1]) {
      box(
        shell,
        graphite,
        cx + edge * 0.218,
        0.639,
        -0.39,
        0.09,
        0.52,
        0.18,
        0.044,
      ).rotation.x = -0.17;
      box(
        shell,
        paint,
        cx + edge * 0.17,
        0.69,
        -0.379,
        0.022,
        0.431,
        0.024,
        0.009,
      ).rotation.x = -0.17;
      box(
        shell,
        alloy,
        cx + edge * 0.089,
        0.89,
        -0.414,
        0.105,
        0.042,
        0.035,
        0.015,
      );
    }
    box(shell, graphite, s * 0.44, 0.196, 0.02, 0.102, 0.069, 3.48, 0.025);
    for (let n = 0; n < 6; n++)
      box(shell, alloy, s * 0.35, 0.158, -0.65 + n * 0.21, 0.45, 0.018, 0.033);
    link(
      shell,
      alloy,
      0.04,
      vec(s * 0.27, 0.172, -1.92),
      vec(s * 0.27, 0.172, 1.28),
    );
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
  // Separate wheel tubs leave the engine bay and boot clear.
  for (const side of [-1, 1]) {
    for (const z of [-1.36, 1.36]) {
      solid(
        shell,
        new T.CylinderGeometry(0.368, 0.368, 0.19, 44),
        rubber,
        side * 0.61,
        0.36,
        z,
      ).rotation.z = Math.PI / 2;
    }
    const door = side === 1 ? leftDoor : rightDoor;
    link(
      door,
      stripe,
      0.013,
      vec(side * 0.69, 1.185, -0.78),
      vec(side * 0.68, 1.248, -0.49),
    );
    link(
      door,
      stripe,
      0.013,
      vec(side * 0.68, 1.248, -0.49),
      vec(side * 0.67, 1.243, 0.13),
    );
    link(
      door,
      stripe,
      0.013,
      vec(side * 0.67, 1.243, 0.13),
      vec(side * 0.75, 0.858, 0.72),
    );
    // Strut towers and captive nuts.
    const cx = side * 0.464;
    for (const [r, h, y, material] of [
      [0.096, 0.18, 0.525, graphite],
      [0.077, 0.026, 0.623, alloy],
      [0.044, 0.04, 0.641, stripe],
    ])
      solid(shell, new T.CylinderGeometry(r, r, h, 24), material, cx, y, 1.34);
    for (let j = 0; j < 3; j++)
      solid(
        shell,
        new T.CylinderGeometry(0.009, 0.009, 0.02, 6),
        alloy,
        cx + 0.059 * Math.cos(2.094 * j),
        0.645,
        1.34 + 0.059 * Math.sin(2.094 * j),
      );
    link(
      shell,
      alloy,
      0.016,
      vec(cx, 0.633, 1.3),
      vec(0.28 * side, 0.682, 0.91),
    );
    box(shell, graphite, cx, 0.395, 1.41, 0.098, 0.085, 1.18, 0.01);
    box(shell, rubber, side * 0.38, 0.51, 1.745, 0.195, 0.189, 0.248, 0.023);
    box(
      shell,
      side === 1 ? alloy : red,
      side * 0.38,
      0.612,
      1.745,
      0.169,
      0.02,
      0.224,
      0.008,
    );
    link(
      shell,
      rubber,
      0.023,
      vec(0.28 * side, 0.49, 1.74),
      vec(0.17 * side, 0.45, 1.52),
    );
    box(shell, graphite, 0.56 * side, 0.61, -0.405, 0.05, 0.055, 0.32, 0.01);
  }
  box(shell, graphite, 0, 0.303, 1.39, 1.03, 0.04, 1.04, 0.01);
  box(shell, graphite, 0, 0.444, 1.944, 1.027, 0.236, 0.044, 0.018);
  for (let n = 0; n < 22; n++)
    box(shell, alloy, -0.464 + 0.044 * n, 0.45, 1.917, 0.008, 0.19, 0.009);
  link(shell, graphite, 0.024, vec(-0.48, 0.583, 1.91), vec(0.48, 0.583, 1.91));
  box(shell, graphite, 0, 0.28, -0.03, 1.55, 0.1, 1.72, 0.03);
  box(shell, graphite, 0, 0.667, 0.573, 1.586, 0.242, 0.37, 0.068);
  box(shell, rubber, 0, 0.419, -0.012, 0.193, 0.237, 1.124, 0.05);
  box(shell, stripe, 0, 0.627, -0.798, 1.52, 0.426, 0.072, 0.022);
  box(shell, stripe, 0, 0.615, 0.834, 1.52, 0.443, 0.08, 0.022);
  ring(shell, rubber, 0.166, 0.02, 0.357, 0.796, 0.221);
  for (const angle of [0, 2.1, 4.2])
    link(
      shell,
      alloy,
      0.012,
      vec(0.357, 0.796, 0.221),
      vec(
        0.357 + 0.163 * Math.cos(angle),
        0.796 + 0.163 * Math.sin(angle),
        0.221,
      ),
    );
  box(shell, stripe, 0.357, 0.796, 0.221, 0.124, 0.11, 0.07, 0.035);
  box(shell, alloy, 0, 0.592, 0.082, 0.04, 0.154, 0.04, 0.016);
  box(shell, graphite, 0, 0.682, 0.082, 0.074, 0.064, 0.07, 0.026);
  // Inner stiffeners and a latch on the bonnet underside.
  for (const side of [-1, 1]) {
    link(
      bonnet,
      graphite,
      0.015,
      vec(side * 0.4, 0.762, 0.94),
      vec(-side * 0.4, 0.557, 2.02),
    );
    box(shell, graphite, side * 0.58, 0.644, 1.18, 0.16, 0.142, 0.49, 0.04);
  }

  box(bonnet, alloy, 0, 0.54, 2.068, 0.14, 0.035, 0.043);
  // Cabin hardware stays attached to each independently hinged door.
  for (const side of [-1, 1]) {
    const door = side > 0 ? leftDoor : rightDoor;
    box(door, graphite, side * 0.802, 0.48, 0, 0.053, 0.48, 1.38, 0.026);
    box(door, stripe, side * 0.742, 0.53, 0.08, 0.12, 0.068, 0.57, 0.024);
    box(door, alloy, side * 0.77, 0.66, 0.23, 0.018, 0.026, 0.156);
    for (let j = -3; j <= 3; j++)
      box(
        door,
        rubber,
        side * 0.773,
        0.38 + j * 0.015,
        0.48,
        0.009,
        0.009,
        0.17 - j * j * 0.006,
      );
    for (const x of [0.29, 0.43])
      link(
        shell,
        alloy,
        0.012,
        vec(x * side, 0.81, -0.44),
        vec(x * side, 1.02, -0.48),
      );
    box(shell, stripe, side * 0.36, 1.025, -0.48, 0.248, 0.19, 0.108, 0.047);
  }
  for (let j = 0; j < 3; j++) {
    const x = 0.24 + 0.117 * j;
    link(shell, alloy, 0.011, vec(x, 0.55, 0.64), vec(x, 0.41, 0.53));
    box(shell, rubber, x, 0.41, 0.52, 0.072, 0.078, 0.026).rotation.x = 0.45;
  }
  batchRigid(shell);
  const luggage = group(shell),
    utility = group(shell),
    aero = group(shell);
  luggage.name = "Extended cabin";
  utility.name = "Utility rails";
  aero.name = "Splitter and diffuser";
  box(luggage, paint, 0, 1.265, -1.077, 1.35, 0.075, 1.09, 0.034).rotation.x =
    -0.07;
  box(luggage, glass, 0, 1.017, -1.76, 1.38, 0.476, 0.026).rotation.x = 0.64;
  for (const side of [-1, 1]) {
    box(
      luggage,
      glass,
      side * 0.737,
      1.017,
      -1.19,
      0.018,
      0.406,
      0.872,
    ).rotation.z = side * 0.28;
    link(
      luggage,
      paint,
      0.064,
      vec(side * 0.72, 0.814, -1.92),
      vec(side * 0.633, 1.226, -1.59),
    );
    link(
      utility,
      alloy,
      0.022,
      vec(0.56 * side, 1.306, -1.45),
      vec(0.56 * side, 1.358, 0.093),
    );
    for (const z of [-1.377, -0.08])
      box(utility, graphite, side * 0.56, 1.307, z, 0.073, 0.094, 0.118);
    box(utility, graphite, side * 0.929, 0.18, 0, 0.156, 0.064, 1.69);
    box(aero, stripe, side * 0.911, 0.202, 0, 0.125, 0.086, 1.772);
  }
  box(aero, stripe, 0, 0.164, 2.06, 1.84, 0.044, 0.417, 0.019);
  for (let i = -3; i <= 3; i++)
    box(
      aero,
      graphite,
      i * 0.191,
      0.159,
      -1.975,
      0.022,
      0.137,
      0.476,
    ).rotation.x = 0.22;
  for (const part of [luggage, utility, aero]) batchRigid(part);
  const colors = {
    SUV: 0x366575,
    Pickup: 0x50604a,
    Hatchback: 0xe99a32,
    "Sports sedan": 0x234f91,
    Electric: 0xb7cfde,
    Hybrid: 0x207b73,
    Supercar: 0xef401a,
  };
  const wing = box(shell, stripe, 0, 0.993, -1.84, 1.79, 0.052, 0.216, 0.021);
  function hinge(name, part, x, y, z) {
    batchRigid(part);
    const pivot = group(shell, x, y, z);
    pivot.name = name;
    part.position.set(-x, -y, -z);
    pivot.add(part);
    return pivot;
  }
  const leftPivot = hinge("Left door", leftDoor, 0.845, 0.63, 0.81);
  const rightPivot = hinge("Right door", rightDoor, -0.845, 0.63, 0.81);
  const hoodPivot = hinge("Bonnet", bonnet, 0, 0.8, 0.89);
  const bed = group(shell);
  box(bed, rubber, 0, 0.857, -1.55, 1.47, 0.04, 1.01);
  for (const sign of [-1, 1])
    box(bed, paint, sign * 0.755, 0.963, -1.55, 0.11, 0.24, 1.11);
  box(bed, paint, 0, 0.96, -2.067, 1.56, 0.24, 0.08);
  for (let i = -5; i <= 5; i++)
    box(bed, graphite, i * 0.122, 0.894, -1.56, 0.038, 0.028, 0.89);
  batchRigid(bed);
  const battery = group(shell);
  box(battery, graphite, 0, 0.458, 1.38, 0.614, 0.243, 0.55, 0.052);
  box(battery, alloy, 0, 0.579, 1.38, 0.558, 0.03, 0.443, 0.015);
  for (let i = -4; i <= 4; i++)
    box(battery, stripe, i * 0.042, 0.601, 1.384, 0.012, 0.014, 0.31);
  batchRigid(battery);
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
  const roadside = new T.InstancedMesh(
    new T.BoxGeometry(),
    mat(0xffffff, 0.12, 0.68),
    800,
  );
  posts.add(roadside);
  const tone = new T.Color();
  function furnish(p, base) {
    let count = 0;
    function block(x, y, z, w, h, d, color) {
      roadside.setMatrixAt(
        count,
        matrix.makeScale(w, h, d).setPosition(x, y, z),
      );
      roadside.setColorAt(count++, tone.setHex(color));
    }
    for (let z = -144; z < 144; z += 12)
      for (const side of [-1, 1]) {
        const station = base + z,
          middle = centerline(p.course, station);
        const floor = trackHeight(p, station, middle + side * 6);
        const seed = Math.abs(Math.sin(station * 1.15 + side));
        if (p.course === "Urban") {
          const levels = 2 + Math.round(4 * seed);
          const x = middle + side * 11.5;
          block(
            x,
            floor + levels * 1.55,
            z,
            8,
            levels * 3.1,
            10,
            seed > 0.55 ? 0x647589 : 0x908884,
          );
          for (let j = 0; j < levels; j++)
            block(
              x - side * 4.02,
              floor + j * 3.1 + 1.63,
              z,
              0.06,
              1.37,
              8.7,
              0x263d51,
            );
          block(middle + side * 6.5, floor + 0.05, z, 1.8, 0.16, 12, 0xa4a5a2);
        } else if (p.course === "Highway") {
          block(middle + side * 5.7, floor + 0.37, z, 0.3, 0.74, 12, 0x858d94);
          block(middle + side * 2.4, floor + 0.014, z, 0.11, 0.02, 6, 0xe5e6d9);
        } else if (p.course === "Wind tunnel") {
          block(side * 6.2, 2.75, z, 0.45, 5.5, 12, 0x536370);
          for (let j = 0; j < 4; j++)
            block(side * 5.96, 1 + j, z, 0.04, 0.065, 12, 0x88e7ea);
        } else if (p.course === "Mountain" || p.course === "Off-road") {
          block(
            middle + side * (10 + seed * 3),
            floor + 1.7,
            z,
            0.5,
            4,
            0.5,
            0x584133,
          );
          block(
            middle + side * (10 + seed * 3),
            floor + 4,
            z,
            2.8,
            3 + seed * 3,
            2.8,
            0x31513c,
          );
        }
      }
    roadside.count = count;
    roadside.visible = count > 0;
    roadside.instanceMatrix.needsUpdate = true;
    if (roadside.instanceColor) roadside.instanceColor.needsUpdate = true;
    roadside.computeBoundingSphere();
  }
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
    shell.visible =
      p.architecture !== "Motorcycle" &&
      (p.view === "Body" || p.view === "Chase");
    battery.visible =
      p.propulsion === "Electric" && s.panels?.bonnet.angle > 0.01;
    leftPivot.rotation.y = -(s.panels?.left.angle ?? 0);
    rightPivot.rotation.y = s.panels?.right.angle ?? 0;
    hoodPivot.rotation.x = -(s.panels?.bonnet.angle ?? 0);
    paint.color.setHex(colors[p.architecture] ?? 0x9d1733);
    luggage.visible = ["Hatchback", "SUV"].includes(p.architecture);
    utility.visible = p.architecture === "SUV";
    aero.visible = p.architecture === "Supercar";
    bed.visible = p.architecture === "Pickup";
    wing.visible = ["Coupe", "Supercar", "Sports sedan"].includes(
      p.architecture,
    );
    wing.rotation.x =
      p.dynamics === "Advanced" ? (p.wingAngle * Math.PI) / 180 : 0;
    const roofScale = {
      SUV: 1.22,
      Pickup: 1.18,
      Hatchback: 1.11,
      "Sports sedan": 1.06,
      Electric: 1.07,
      Hybrid: 1.09,
      Supercar: 0.93,
    };
    shell.scale.set(
      Math.max(0.1, p.track / 1.64),
      roofScale[p.architecture] ?? 1,
      p.wheelbase / 2.72,
    );
    shell.position.z = p.wheelbase * (0.5 - p.front / 100);
    tail.color.setHex(p.brake > 0 ? 0xff5665 : 0xc71430);
    cockpitView.update(s);
    road.visible = p.course !== "Bench";
    if (road.visible) {
      const circle = p.course === "Circuit";
      const base = circle ? 0 : Math.floor(s.x / 12) * 12;
      posts.visible = !circle;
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
      const key = [p.course, p.grade, p.bank, p.bankGain, p.obstacle].join("/");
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
          if (circle) {
            const a = (i * Math.PI) / 360;
            for (const [k, edge] of [left, right].entries()) {
              const r = Math.max(0, circuitRadius - edge);
              const x = r * Math.sin(a),
                y = circuitRadius - r * Math.cos(a);
              pos.setXYZ(2 * i + k, y, h + trackHeight(p, x, y), x);
            }
            continue;
          }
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
        furnish(p, base);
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
        i === 0
          ? vec(0, 0, (s.airflow?.drag ?? s.u) >= 0 ? -1 : 1)
          : vec(0, i === 1 ? -1 : 1, 0),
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
