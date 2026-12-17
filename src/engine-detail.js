import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { valveLift } from "./physics/exchange.js";

export function springPair(curves, coarse) {
  return mergeGeometries(
    curves.map(
      (curve) =>
        new T.TubeGeometry(
          curve,
          coarse ? 36 : 84,
          0.023,
          coarse ? 4 : 8,
          false,
        ),
    ),
  );
}
// Only bake local transforms of rigid siblings. Parents still carry the
// mechanism, explosion, inspection, clipping and workshop transforms.
export function batchRigid(meshes) {
  const batches = new Map(),
    removed = new Set();
  for (const m of meshes) {
    if (
      m.name ||
      m.isInstancedMesh ||
      m.userData.ownedMaterial ||
      m.material.transparent ||
      m.userData.dynamic
    )
      continue;
    const key = [
      m.parent.id,
      m.material.id,
      m.userData.cylinder ?? 0,
      Object.keys(m.geometry.attributes).sort().join(","),
    ].join("/");
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key).push(m);
  }
  for (const members of batches.values()) {
    if (members.length < 2) continue;
    const combined = mergeGeometries(
      members.map((m) => {
        m.updateMatrix();
        const geo = m.geometry.clone().applyMatrix4(m.matrix);
        if (!geo.index)
          geo.setIndex(
            Array.from({ length: geo.attributes.position.count }, (_, i) => i),
          );
        return geo;
      }),
    );
    if (!combined) continue;
    const [first, ...rest] = members;
    // A sleeve or coil belongs to the block or cover as a whole, but
    // its original cylinder must still be selectable after batching.
    if (members.some((m) => m.userData.pickCylinder)) {
      let end = 0;
      first.userData.pickRanges = members.map((m) => {
        end +=
          (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3;
        return { end, id: m.userData.pickCylinder };
      });
      delete first.userData.pickCylinder;
    }
    for (const m of members) m.geometry.dispose();
    first.geometry = combined;
    first.position.set(0, 0, 0);
    first.quaternion.identity();
    first.scale.setScalar(1);
    first.updateMatrix();
    for (const m of rest) {
      removed.add(m);
      m.removeFromParent();
    }
  }
  return meshes.filter((m) => !removed.has(m));
}

export function pickedCylinder(mesh, faceIndex) {
  return (
    mesh.userData.pickRanges?.find((r) => faceIndex < r.end)?.id ??
    mesh.userData.pickCylinder
  );
}

export function compressionRing(radius, height, gapAngle) {
  const path = new T.Shape(),
    start = gapAngle + 0.014,
    end = gapAngle + 2 * Math.PI - 0.014;
  path.absarc(0, 0, radius, start, end, false);
  path.absarc(0, 0, radius - 0.035, end, start, true);
  path.closePath();
  return new T.ExtrudeGeometry(path, {
    depth: height,
    bevelEnabled: false,
    curveSegments: 24,
  })
    .translate(0, 0, -height / 2)
    .rotateX(-Math.PI / 2);
}
// A cut-back skirt leaves room for the small end to swing. Flats on the
// two pin bosses sit on chords of the cylindrical thrust surfaces.
export function pistonBoss(halfWidth) {
  const shape = new T.Shape();
  shape.moveTo(-halfWidth, 0.172);
  shape.lineTo(-halfWidth, -0.32);
  shape.quadraticCurveTo(-halfWidth + 0.08, -0.21, 0, -0.225);
  shape.quadraticCurveTo(halfWidth - 0.08, -0.21, halfWidth, -0.32);
  shape.lineTo(halfWidth, 0.172);
  shape.closePath();
  const hole = new T.Path();
  hole.absarc(0, 0, 0.145, 0, 2 * Math.PI, true);
  shape.holes.push(hole);
  return new T.ExtrudeGeometry(shape, {
    depth: 0.12,
    bevelEnabled: false,
    curveSegments: 12,
  });
}
export function thrustSkirt(radius, side) {
  const section = new T.Shape(),
    a = Math.acos(0.72),
    mid = side > 0 ? 0 : Math.PI;
  section.absarc(0, 0, radius, mid - a, mid + a, false);
  section.absarc(0, 0, radius - 0.06, mid + a, mid - a, true);
  section.closePath();
  return new T.ExtrudeGeometry(section, {
    depth: 0.49,
    bevelEnabled: false,
    curveSegments: 10,
  })
    .rotateX(-Math.PI / 2)
    .translate(0, -0.32, 0);
}
export function bearingRing(inner, outer, depth) {
  const ring = new T.Shape(),
    hole = new T.Path();
  ring.absarc(0, 0, outer, 0, 2 * Math.PI, false);
  hole.absarc(0, 0, inner, 0, 2 * Math.PI, true);
  ring.holes.push(hole);
  return new T.ExtrudeGeometry(ring, {
    depth: depth - 0.024,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelThickness: 0.012,
    bevelSize: 0.008,
    curveSegments: 16,
  }).translate(0, 0, 0.012 - depth / 2);
}
export function headPlate(bore, length, rows, pitch, model) {
  const plate = new T.Shape();
  const w = bore + 0.3,
    h = length / 2;
  plate.moveTo(-w + 0.1, -h);
  for (const [x, y] of [
    [w, -h],
    [w, h],
    [-w, h],
    [-w, -h],
  ]) {
    const a = Math.sign(x) * 0.1,
      b = Math.sign(y) * 0.1;
    if (x * y < 0) {
      plate.lineTo(x - a, y);
      plate.quadraticCurveTo(x, y, x, y - b);
    } else {
      plate.lineTo(x, y - b);
      plate.quadraticCurveTo(x, y, x - a, y);
    }
  }
  const hole = (x, z, r) => {
    const path = new T.Path();
    path.absarc(x, -z, r, 0, Math.PI * 2, true);
    plate.holes.push(path);
  };
  for (let i = 0; i < rows; i++) {
    const z = (i - (rows - 1) / 2) * pitch;
    hole(0, z, 0.112);
    for (const sign of [-1, 1]) {
      hole(sign * (bore + 0.05), z, 0.066);
      for (const dz of [-0.3, 0.3]) {
        if (model !== "T2") hole(sign * 0.38, z + dz, 0.175);
        hole(sign * (bore + 0.08), z + dz * 2, 0.085);
      }
    }
  }
  return new T.ExtrudeGeometry(plate, {
    depth: 0.46,
    bevelEnabled: false,
    curveSegments: 6,
  }).rotateX(-Math.PI / 2);
}

// The half-speed cam turns clockwise. Sample the same 220 crank-degree
// envelope as the worker, with the follower below the shaft.
export function camProfile(phase, intake, liftScale) {
  const profile = new T.Shape(),
    start = intake ? 710 : 510;
  for (let i = 0; i < 72; i++) {
    const degrees = i * 5;
    const angle = ((degrees + phase / 2 - 90) * Math.PI) / 180;
    const r =
      0.19 + 20 * liftScale * valveLift(degrees * 2, start, start + 220);
    profile[i === 0 ? "moveTo" : "lineTo"](
      Math.cos(angle) * r,
      Math.sin(angle) * r,
    );
  }
  profile.closePath();
  return new T.ExtrudeGeometry(profile, {
    depth: 0.16,
    bevelEnabled: false,
  }).translate(0, 0, -0.08);
}
