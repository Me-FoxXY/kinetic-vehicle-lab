import * as T from "three";

// The cluster has its own texture. A rear-facing camera samples the same road
// mesh from behind the tail, outside the passenger compartment.
export function makeCockpit(
  body,
  box,
  solid,
  ring,
  link,
  trim,
  alloy,
  rubber,
  paint,
) {
  const cabin = new T.Group();
  body.add(cabin);
  const v = (...xyz) => new T.Vector3(...xyz);
  const plastic = new T.MeshStandardMaterial({
    color: 0x161b20,
    roughness: 0.84,
  });
  const leather = new T.MeshStandardMaterial({
    color: 0x24272d,
    roughness: 0.74,
  });
  box(cabin, plastic, 0, 0.47, 0.69, 1.86, 0.68, 0.53, 0.055);
  box(cabin, leather, 0, 0.781, 0.73, 1.85, 0.082, 0.52, 0.032);
  box(cabin, alloy, 0, 0.725, 0.414, 1.79, 0.008, 0.009);
  box(cabin, paint, 0, 0.718, 0.413, 1.78, 0.004, 0.009);
  box(cabin, plastic, 0.33, 0.879, 0.668, 0.504, 0.221, 0.231, 0.034);
  box(cabin, trim, 0.33, 0.978, 0.66, 0.526, 0.024, 0.222, 0.011);
  box(cabin, leather, 0, 1.352, 0.305, 1.47, 0.04, 0.6);
  box(cabin, trim, 0.072, 1.338, 0.58, 0.105, 0.042, 0.167);
  for (const side of [-1, 1]) {
    box(cabin, plastic, side * 0.84, 0.55, 0.075, 0.1, 0.5, 1.2);
    link(
      cabin,
      rubber,
      0.052,
      v(side * 0.84, 0.76, 0.81),
      v(side * 0.63, 1.36, 0.045),
    );
    box(cabin, trim, side * 0.67, 0.66, 0.419, 0.2, 0.085, 0.032, 0.012);
    for (let i = -2; i <= 2; i++)
      box(
        cabin,
        plastic,
        side * 0.67,
        0.66 + i * 0.014,
        0.399,
        0.175,
        0.008,
        0.016,
      );
    box(cabin, trim, side * 0.9, 0.975, 0.54, 0.204, 0.107, 0.112, 0.04);
    box(cabin, alloy, side * 0.9, 0.976, 0.48, 0.176, 0.078, 0.01, 0.006);
  }
  const wheel = new T.Group();
  cabin.add(wheel);
  wheel.position.set(0.33, 0.7, 0.36);
  ring(wheel, rubber, 0.181, 0.022);
  ring(wheel, trim, 0.163, 0.007);
  box(wheel, paint, 0, 0.181, 0, 0.014, 0.045, 0.044);
  for (const a of [0, Math.PI, -Math.PI / 2]) {
    const spoke = new T.Group();
    wheel.add(spoke);
    spoke.rotation.z = a;
    box(spoke, alloy, 0.117, 0, 0, 0.112, 0.041, 0.022, 0.008);
    box(spoke, plastic, 0.115, 0, -0.013, 0.103, 0.03, 0.016, 0.007);
    if (a >= 0)
      for (let i = 0; i < 3; i++)
        box(spoke, alloy, 0.082 + 0.019 * i, 0, -0.024, 0.01, 0.014, 0.006);
  }
  box(wheel, leather, 0, 0, -0.01, 0.15, 0.109, 0.07, 0.031);
  for (let i = -1; i <= 1; i++)
    box(
      wheel,
      i ? alloy : paint,
      i * 0.016,
      0,
      -0.048,
      0.01,
      0.035,
      0.005,
    ).rotation.z = 0.48;

  // The headless geometry checks pose the same rig without a DOM.
  const canvas = globalThis.document?.createElement("canvas");
  if (canvas) {
    canvas.width = 768;
    canvas.height = 192;
  }
  const ctx = canvas?.getContext("2d");
  const texture = ctx ? new T.CanvasTexture(canvas) : null;
  if (texture) texture.colorSpace = T.SRGBColorSpace;
  const panel = (map, x, y, z, w, h) => {
    const screen = solid(
      cabin,
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map, toneMapped: false }),
      x,
      y,
      z,
    );
    screen.rotation.y = Math.PI;
    screen.castShadow = false;
    return screen;
  };
  panel(texture, 0.33, 0.909, 0.548, 0.448, 0.112);
  const camera = new T.PerspectiveCamera(19, 4, 0.1, 1400);
  const target = new T.WebGLRenderTarget(384, 96);
  target.texture.colorSpace = T.SRGBColorSpace;
  target.texture.repeat.x = -1;
  target.texture.offset.x = 1;
  box(cabin, plastic, 0.072, 1.253, 0.62, 0.312, 0.095, 0.042, 0.022);
  box(cabin, trim, 0.072, 1.325, 0.64, 0.032, 0.1, 0.026);
  const rear = panel(target.texture, 0.072, 1.253, 0.597, 0.286, 0.0715);
  let last = -Infinity,
    lastText = "";
  return {
    update(s) {
      cabin.visible = s.p.view === "Cockpit";
      if (!cabin.visible) {
        last = -Infinity;
        return;
      }
      rear.visible = s.p.course !== "Bench";
      wheel.rotation.z = ((s.steering * Math.PI) / 180) * 12;
      const ev = s.p.propulsion === "Electric";
      const rpm = Math.round(ev ? Math.abs(s.pack.rpm) : s.rpm);
      const gear =
        s.p.gear < 0
          ? "R"
          : s.p.gear === 0
            ? "N"
            : ev || s.pulleys
              ? "D"
              : s.p.gear;
      const speed = Math.round(s.speed);
      const key = [rpm, speed, gear, s.p.brake].join();
      if (!ctx || lastText === key) return;
      lastText = key;
      ctx.fillStyle = "#070e15";
      ctx.fillRect(0, 0, 768, 192);
      ctx.textAlign = "center";
      const label = (str, x, y, size, colour = "#eafafa") => {
        ctx.fillStyle = colour;
        ctx.font = "bold " + size + "px monospace";
        ctx.fillText(str, x, y);
      };
      for (let i = 0; i < 30; i++) {
        ctx.fillStyle =
          i / 30 < rpm / (ev ? 16000 : 6000)
            ? i > 24
              ? "#ff475f"
              : "#70e8ce"
            : "#233440";
        ctx.fillRect(24 + 24 * i, 13, 19, 18);
      }
      label(gear, 383, 124, 86, "#ffa860");
      label(speed, 168, 125, 82);
      label("km/h", 168, 165, 30, "#95baca");
      label(rpm, 584, 120, 64);
      label(
        s.p.brake ? "BRAKE" : "RPM",
        584,
        164,
        29,
        s.p.brake ? "#ff5b71" : "#95baca",
      );
      texture.needsUpdate = true;
    },
    mirror(renderer, scene, world, now) {
      if (!cabin.visible || !rear.visible || now - last < 100) return 0;
      last = now;
      camera.position
        .set(0, 1.27, -2.3)
        .multiplyScalar(6.5)
        .applyQuaternion(world.quaternion);
      camera.quaternion
        .copy(world.quaternion)
        .multiply(new T.Quaternion().setFromAxisAngle(v(1, 0, 0), -0.115));
      const prev = renderer.getRenderTarget(),
        shadow = renderer.shadowMap.needsUpdate;
      renderer.shadowMap.needsUpdate = false;
      rear.visible = false;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      const draws = renderer.info.render.calls;
      renderer.setRenderTarget(prev);
      rear.visible = true;
      renderer.shadowMap.needsUpdate = shadow;
      return draws;
    },
    dispose() {
      texture?.dispose();
      target.dispose();
    },
  };
}
