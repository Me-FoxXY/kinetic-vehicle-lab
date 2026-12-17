import * as T from "three";
import { rotorDimensions as dim } from "./physics/advanced.js";
export function buildRotor(
  root,
  { group, layer, mesh, mats, axial, box, label },
  index = 0,
) {
  const R = dim.radius * 20,
    e = dim.eccentricity * 20,
    turn = Math.PI * 2;
  const polar = (a, r) => new T.Vector2(r * Math.cos(a), r * Math.sin(a));
  const path = (a, add = 0) => polar(a, R + add).add(polar(3 * a, e));
  const curve = (d) =>
    Array.from({ length: 181 }, (_, i) => path((turn * i) / 180, d));
  const extrude = (parent, shape, depth, mat, z) =>
    mesh(
      parent,
      new T.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.012,
        bevelSegments: 2,
      }),
      mat,
      0,
      0,
      z,
    );
  const housing = layer(
    group(root, "Rotor housing", "structure"),
    [0, 0, -1.7],
  );
  const plate = layer(
    group(root, "Side plate", "structure", true),
    [0, 0, 4.5],
  );
  const shaft = layer(group(root, "Eccentric shaft", "rotating"), [0, 0, -4]);
  const moving = layer(group(root, "Rotor", "rotating"), [0, 0, 1.3]);
  const rotor = group(moving, "Rotor", "rotating");
  function ring(parent, d, inner, z, depth, material) {
    const shape = new T.Shape(curve(d));
    shape.holes.push(new T.Path(curve(inner).reverse()));
    return extrude(parent, shape, depth, material, z);
  }
  ring(housing, 0.47, 0, -0.82, 1.64, mats.cast);
  ring(housing, 0.48, 0.24, 0.815, 0.04, mats.red);
  ring(housing, 0.1, 0, 0.83, 0.04, mats.chrome);
  for (let i = 0; i < 6; i++)
    ring(housing, 0.54, 0.45, -0.77 + i * 0.29, 0.073, mats.alloy);
  extrude(housing, new T.Shape(curve(0.43)), 0.15, mats.steel, -1);
  ring(plate, 0.46, 0.06, 0.98, 0.15, mats.alloy);
  const cover = new T.Shape(curve(0.07));
  cover.holes.push(new T.Path().absarc(0, 0, 0.55, 0, turn, true));
  extrude(plate, cover, 0.12, mats.red, 0.97);
  axial(plate, 0.54, 0.12, mats.steel, 0, 0, 1.12);
  for (let i = 0; i < 20; i++) {
    const { x, y } = path((turn * i) / 20, 0.32);
    axial(plate, 0.072, 0.11, mats.chrome, x, y, 1.17, 6);
    axial(housing, 0.065, 0.04, mats.steel, x, y, 0.88, 6);
  }
  const contour = new T.Shape();
  function flank(a, u) {
    const b = a + turn / 3;
    return polar(a, R - 0.025)
      .lerp(polar(b, R - 0.025), u)
      .add(polar(a + Math.PI / 3, 0.36 * 4 * u * (1 - u)));
  }
  const fields = [];
  for (let i = 0; i < 3; i++) {
    const a = (i * turn) / 3;
    for (let k = 0; k <= 36; k++) {
      const { x, y } = flank(a, k / 36);
      if (!i && !k) contour.moveTo(x, y);
      else contour.lineTo(x, y);
    }
    const point = polar(a, R - 0.06);
    axial(rotor, 0.058, 1.62, mats.chrome, point.x, point.y, 0);
    const fin = group(rotor, "Pocket", "rotating");
    fin.rotation.z = a;
    for (let j = 0; j < 3; j++)
      axial(fin, 0.11, 0.05, mats.black, 1.08 + j * 0.22, 0, 0.801);
    const g = new T.BufferGeometry(),
      index = [];
    for (let k = 0; k < 36; k++) {
      let v = k * 2;
      index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
    }
    g.setIndex(index);
    g.setAttribute(
      "position",
      new T.BufferAttribute(new Float32Array(37 * 6), 3),
    );
    const field = mesh(
      housing,
      g,
      new T.MeshBasicMaterial({
        side: T.DoubleSide,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      }),
    );
    field.userData.ownedMaterial = true;
    field.frustumCulled = false;
    fields.push(field);
  }
  contour.holes.push(new T.Path().absarc(0, 0, 0.69, 0, turn, true));
  extrude(rotor, contour, 1.53, mats.alloy, -0.765);
  axial(rotor, 0.67, 1.57, mats.steel);
  for (let i = 0; i < 36; i++) {
    const a = (turn * i) / 36,
      v = polar(a, 0.72);
    box(rotor, 0.086, 0.07, 0.04, mats.gold, v.x, v.y, 0.8).rotation.z = a;
  }
  axial(shaft, 0.285, 4.3, mats.chrome);
  axial(shaft, 0.45, 0.18, mats.steel, 0, 0, 2.12);
  axial(shaft, 0.44, 0.19, mats.gold, e, 0, 0.9);
  const plug = layer(group(root, "Spark plug", "ignition"), [0, -2, 0]);
  const nozzle = layer(group(root, "Injector", "induction"), [-2, 0, 0]);
  box(plug, 0.22, 0.85, 0.25, mats.ceramic, 0, -2.19, 0);
  box(nozzle, 0.8, 0.24, 0.24, mats.gold, -2.73, 0, 0);
  for (const sign of [-1, 1]) {
    axial(housing, 0.28, 0.7, mats.steel, sign * 1.6, 1.93, 0);
    axial(housing, 0.21, 0.72, mats.black, sign * 1.6, 1.93, 0);
    box(housing, 0.24, 1.6, 1, mats.steel, sign * 1.8, -2.4, 0);
    box(housing, 1, 0.12, 2, mats.black, sign * 1.8, -3.2, 0);
  }
  label(plate, "Side plate", [1, 1, 1]);
  label(housing, "Epitrochoid housing", [-2, 0.6, 0.8]);
  label(moving, "Rotor", [0.9, -0.4, 0.85]);
  label(shaft, "Eccentric shaft", [0, 0, -1.9]);
  return (s, system, view, solo, spread) => {
    const t = s.assembly.rotors[index];
    rotor.position.set(t.x * 20, t.y * 20, 0);
    rotor.rotation.z = t.rotor;
    shaft.rotation.z = t.shaft;
    for (let i = 0; i < 3; i++) {
      const f = fields[i],
        c = s.assembly.cylinders[index * 3 + ((3 - i) % 3)];
      f.visible =
        !solo &&
        system !== "damage" &&
        spread < 0.1 &&
        (view !== "assembled" || system !== "all");
      if (!f.visible) continue;
      f.material = f.userData.original;
      f.material.color.setHex(
        c.spark
          ? 0xffffff
          : c.burning
            ? 0xff9325
            : c.injection
              ? 0x2fbfea
              : c.stroke === "Intake"
                ? 0x469caf
                : 0x7e8889,
      );
      if (system === "pressure" || system === "temperature")
        f.material.color.setHSL(
          0.62 *
            (1 -
              Math.min(
                1,
                system === "pressure" ? c.pressure / 8e6 : c.temperature / 3000,
              )),
          0.92,
          0.55,
        );
      f.material.opacity = c.burning ? 0.98 : 0.5;
      const pos = f.geometry.attributes.position;
      for (let k = 0; k <= 36; k++) {
        const u = k / 36,
          a = t.rotor + (i * turn) / 3;
        const out = path(a + (u * turn) / 3),
          inner = flank(a, u);
        pos.setXYZ(2 * k, out.x, out.y, 0.78);
        pos.setXYZ(2 * k + 1, inner.x + t.x * 20, inner.y + t.y * 20, 0.78);
      }
      pos.needsUpdate = true;
    }
  };
}
