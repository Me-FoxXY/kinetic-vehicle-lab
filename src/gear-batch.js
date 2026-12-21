import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// The six pairs share a unit-radius blank, hub, groove and drilling pattern.
// The blank and teeth are tinted independently when a synchronizer engages.
export function gearBatch(parent) {
  const material = new T.MeshStandardMaterial({
    metalness: 0.76,
    roughness: 0.35,
  });
  const group = new T.Group();
  group.name = "Parallel gears";
  parent.add(group);
  const cylinder = (radius, width) =>
    new T.CylinderGeometry(radius, radius, width, 32).rotateX(Math.PI / 2);
  function batch(geometry, count, color) {
    const mesh = new T.InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    for (let i = 0; i < count; i++) mesh.setColorAt(i, new T.Color(color));
    group.add(mesh);
    return mesh;
  }
  const circle = (i, n) => (i * 2 * Math.PI) / n;
  const holes = Array.from({ length: 6 }, (_, i) =>
    cylinder(0.085, 0.061).translate(
      Math.cos(circle(i, 6)) * 0.55,
      Math.sin(circle(i, 6)) * 0.55,
      0,
    ),
  );
  const blanks = batch(cylinder(1, 0.058), 12, 0x66717a);
  const hubs = batch(cylinder(1, 0.072), 12, 0xbfc6cb);
  const trim = batch(
    mergeGeometries([
      ...holes,
      new T.TorusGeometry(0.76, 0.04, 6, 32).translate(0, 0, 0.029),
    ]),
    12,
    0x202831,
  );
  const teeth = batch(new T.BoxGeometry(1, 1, 0.053), 420, 0xbfc6cb);
  const pose = new T.Matrix4(),
    color = new T.Color();
  const rotation = new T.Matrix4(),
    scale = new T.Vector3();
  let signature = "",
    offsets = [];
  return (s, spread, visible) => {
    group.visible = visible;
    if (!visible) return;
    const key = [spread, s.p.gear, s.shift < 0.16, s.box.fault, s.box.outgoing];
    for (let i = 1; i <= 6; i++) key.push(s.p["ratio" + i]);
    // Rebuild the tooth pattern only when a ratio or engagement changes.
    if (key.join("/") !== signature) {
      signature = key.join("/");
      offsets = [];
      for (let i = 0; i < 6; i++) {
        const ratio = s.p["ratio" + (i + 1)];
        const selected =
          (s.p.gear === i + 1 && s.shift < 0.16 && !s.box.fault) ||
          s.box.outgoing === i + 1;
        const n = Math.round(70 / (1 + ratio));
        for (const side of [0, 1]) {
          const r = (0.174 * (side ? ratio : 1)) / (1 + ratio);
          const count = side ? 70 - n : n;
          const x = side * (0.174 + spread * 0.19),
            z = 0.32 - i * 0.12;
          const index = 2 * i + side;
          const hub = Math.min(0.037, 0.46 * r);
          hubs.setMatrixAt(
            index,
            pose.makeScale(hub, hub, 1).setPosition(x, 0, z),
          );
          blanks.setMatrixAt(
            index,
            pose.makeScale(r - 0.004, r - 0.004, 1).setPosition(x, 0, z),
          );
          blanks.setColorAt(
            index,
            color.setHex(selected ? 0xf2a143 : 0x66717a),
          );
          const parts = [];
          for (let k = 0; k < count; k++) {
            const a = circle(k, count) + (side ? Math.PI + Math.PI / count : 0);
            const local = new T.Matrix4()
              .makeRotationZ(a)
              .scale(new T.Vector3(0.012, (3 * r) / count, 1))
              .setPosition(r * Math.cos(a), r * Math.sin(a), 0);
            parts.push(local);
          }
          offsets.push({ x, z, r, ratio, side, parts, selected });
        }
      }
      let k = 0;
      for (const o of offsets) {
        color.setHex(o.selected ? 0xf59b48 : 0xbfc6cb);
        for (let n = 0; n < o.parts.length; n++) teeth.setColorAt(k++, color);
      }
      teeth.instanceColor.needsUpdate = blanks.instanceColor.needsUpdate = true;
      hubs.instanceMatrix.needsUpdate =
        blanks.instanceMatrix.needsUpdate = true;
    }
    let k = 0;
    for (const [i, o] of offsets.entries()) {
      const angle = o.side ? -s.input / o.ratio : s.input;
      pose.makeRotationZ(angle).setPosition(o.x, 0, o.z);
      for (const part of o.parts) {
        teeth.setMatrixAt(k++, rotation.multiplyMatrices(pose, part));
      }
      trim.setMatrixAt(i, pose.scale(scale.set(o.r, o.r, 1)));
    }
    teeth.instanceMatrix.needsUpdate = trim.instanceMatrix.needsUpdate = true;
  };
}
