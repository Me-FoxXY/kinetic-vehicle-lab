import { directPoints, gasPoints } from "./physics/process-visuals.js";
import * as THREE from "three";

// Rendering only: every intensity, position and progression comes from a worker state.
// Representative tracers are deliberately larger than physical droplets for legibility.
export function createCylinderEffects(parent, deck, bore, side = 1) {
  // The solver sets the extent and heat rate. A rim gradient gives a clear
  // silhouette even when the chamber is projected onto a bright piston crown.
  const flameMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      intensity: { value: 0 },
      temperature: { value: 0 },
      layer: { value: 0 },
      knock: { value: 0 },
      progress: { value: 0 },
      extent: { value: 0 },
      depth: { value: 0 },
      wall: { value: bore },
    },
    vertexShader: `
      varying vec3 local;
      varying float facing;
      uniform float extent,depth,wall;
      void main(){
        float y=depth*(0.5-position.y*.5);
        float envelope=min(wall,sqrt(max(0.,extent*extent-y*y)));
        vec3 surface=vec3(position.x*envelope,-y,position.z*envelope);
        local=vec3(surface.x/max(extent,.00001),position.y,surface.z/max(extent,.00001));
        vec4 eye=modelViewMatrix*vec4(surface,1.);
        facing=abs(dot(normalize(normalMatrix*normal),normalize(-eye.xyz)));
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      varying vec3 local;
      varying float facing;
      uniform float intensity,temperature,progress,layer,knock;
      void main(){
        float r=length(local.xz);
        float ripple=.04*sin(17.*local.x+progress*7.)*sin(13.*local.z-progress*5.);
        float eddies=sin(local.z*21.+9.*progress+2.*sin(local.x*16.))
                    *sin(local.x*19.-progress*15.+local.y*6.);
        ripple+=.065*eddies*(1.-progress);
        float rim=smoothstep(.63,1.,r+ripple);
        float core=(1.-smoothstep(.08,.78,r+ripple))*temperature;
        vec3 col=mix(vec3(1.,.30,.035),vec3(1.,.75,.19),intensity);
        col=mix(col,vec3(1.,.97,.76),core);
        col=mix(col,vec3(.98,.12+.14*layer,.026),max(rim,1.-facing)*.94);
        col+=knock*rim*vec3(.4,.55,.92);
        float front=exp(-75.*pow(abs(r+ripple-.78),2.));
        col+=front*vec3(.23,.31,.16)*temperature;
        col*=.88+.12*eddies+.11*intensity;
        gl_FragColor=vec4(col,.29+.48*sqrt(intensity)+.18*front);
      }`,
  });
  const flame = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 2, 40, 14),
    flameMaterial,
  );
  flame.renderOrder = 10;
  flame.frustumCulled = false;
  parent.add(flame);
  const gap = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.035, -0.04, 0.015),
    new THREE.Vector3(-0.025, -0.068, 0),
    new THREE.Vector3(0.02, -0.1, 0),
  ]);
  const arc = new THREE.Mesh(
    new THREE.TubeGeometry(gap, 14, 0.014, 6),
    new THREE.MeshBasicMaterial({
      color: 0xe5fbff,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  const halo = new THREE.Mesh(
    new THREE.TubeGeometry(gap, 14, 0.043, 6),
    new THREE.MeshBasicMaterial({
      color: 0x3985ff,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  arc.renderOrder = 13;
  halo.renderOrder = 12;
  parent.add(arc, halo);
  const sprayMaterial = new THREE.MeshBasicMaterial({
    color: 0x7bdce9,
    transparent: true,
    opacity: 0.8,
  });
  const spray = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.025, 6, 4),
    sprayMaterial,
    directPoints,
  );
  spray.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  spray.frustumCulled = false;
  parent.add(spray);
  const transform = new THREE.Object3D();
  const exhaustColor = new THREE.Color();
  const flowMeshes = ["intake", "exhaust"].map((type) => {
    const m = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.035, 6, 4),
      new THREE.MeshBasicMaterial({
        color: type === "intake" ? 0x62aee6 : 0xe98b5c,
        transparent: true,
        opacity: 0.7,
      }),
      gasPoints,
    );
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    parent.add(m);
    return m;
  });
  return {
    update(c, peak, visible, inspection = false, plugInstalled = true) {
      // X-ray inspection makes the calculated envelope readable through valve geometry.
      flame.visible = visible && c.burning;
      arc.visible = halo.visible = visible && plugInstalled && c.spark;
      spray.visible = visible && c.fuelSpray.length > 0;
      for (const mesh of flowMeshes) mesh.visible = false;
      if (!visible) return;
      const crown = (c.loadedPistonY ?? c.pistonY) * 20 + 0.4,
        height = Math.max(0.02, deck - crown);
      if (flame.visible) {
        flameMaterial.depthTest = !inspection;
        flameMaterial.uniforms.extent.value = c.flameExtent * 20;
        flameMaterial.uniforms.depth.value = Math.min(
          height,
          c.flameDepth * 20,
        );
        flame.position.set(0, deck, 0);
        flameMaterial.uniforms.intensity.value = Math.min(
          1,
          c.heatReleaseRate / Math.max(1, peak),
        );
        flameMaterial.uniforms.temperature.value = Math.min(1, c.core / 3000);
        flameMaterial.uniforms.layer.value = Math.min(1, c.shell / 3000);
        flameMaterial.uniforms.knock.value = Math.min(1, c.knockPulse);
        flameMaterial.uniforms.progress.value = c.burned;
      }
      if (arc.visible) {
        arc.material.depthTest = halo.material.depthTest = !inspection;
        arc.position.y = halo.position.y = deck - 0.008;
        arc.scale.y = halo.scale.y = Math.min(1, (height - 0.01) / 0.1);
        halo.material.opacity = 0.3 + 0.5 * Math.min(1, c.sparkEnergy / 50);
      }
      sprayMaterial.depthTest = !inspection;
      spray.renderOrder = 9;
      spray.count = c.fuelSpray.length;
      for (let i = 0; i < c.fuelSpray.length; i++) {
        const p = c.fuelSpray[i];
        transform.position.set(
          side * (p.x * 20 - (c.direct && !c.diesel ? 0.2 : 0)),
          deck + p.y * 20,
          p.z * 20,
        );
        const drop = 0.5 + 0.7 * Math.min(1.5, c.dropMicrons / 70);
        transform.rotation.z = c.direct
          ? Math.atan2(side * p.x, Math.max(0.001, -p.y))
          : side * 1.13;
        transform.scale.set(drop * 0.7, drop * 2, drop * 0.7);
        transform.updateMatrix();
        spray.setMatrixAt(i, transform.matrix);
      }
      if (c.injection) spray.instanceMatrix.needsUpdate = true;
      for (let flow = 0; flow < 2; flow++) {
        const mesh = flowMeshes[flow],
          points = c.gasTracers[flow === 0 ? "intake" : "exhaust"];
        mesh.visible = points.length > 0;
        if (!mesh.visible) continue;
        mesh.material.depthTest = !inspection;
        mesh.renderOrder = 8;
        mesh.material.color.setHex(
          points[0].direction < 0 ? 0xc891ff : flow === 0 ? 0x56d9f7 : 0xff8d52,
        );
        mesh.count = points.length;
        for (let i = 0; i < points.length; i++) {
          const p = points[i];
          transform.position.set(side * p.x * 20, deck + p.y * 20, p.z * 20);
          transform.rotation.z = side * (flow === 0 ? -0.35 : 0.35);
          transform.scale.set(0.9 + Math.min(2, p.speed / 65), 0.7, 0.7);
          transform.updateMatrix();
          if (flow === 1 && p.direction > 0) {
            const warmth = THREE.MathUtils.clamp((p.gasK - 410) / 900, 0, 1);
            mesh.setColorAt(
              i,
              exhaustColor.setRGB(
                1,
                0.25 + warmth * 0.75,
                0.03 + warmth * 0.92,
              ),
            );
          } else if (mesh.instanceColor)
            mesh.setColorAt(i, exhaustColor.setRGB(1, 1, 1));
          mesh.setMatrixAt(i, transform.matrix);
        }
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      for (const o of [flame, halo, arc, spray, ...flowMeshes]) {
        parent.remove(o);
        o.dispose?.();
        o.geometry.dispose();
        o.material.dispose();
      }
    },
  };
}

export function createOilEffects(parent, length, rows = 12) {
  const group = new THREE.Group();
  parent.add(group);
  const dropletMaterial = new THREE.MeshStandardMaterial({
    color: 0xffbb39,
    roughness: 0.14,
    emissive: 0x7b3906,
    transparent: true,
    opacity: 0.96,
    toneMapped: false,
    depthWrite: false,
  });
  const drops = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.045, 6, 4),
    dropletMaterial,
    54 + rows * 12,
  );
  drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  drops.frustumCulled = false;
  drops.renderOrder = 6;
  group.add(drops);
  const route = [
    new THREE.Vector3(0, -1.5, -length / 2),
    new THREE.Vector3(1.4, -0.3, -length / 2),
    new THREE.Vector3(1.5, 2.4, -length / 2),
    new THREE.Vector3(1.5, 3.5, 0),
    new THREE.Vector3(1.5, 3.5, length / 2),
    new THREE.Vector3(0.4, 1.3, length / 2),
    new THREE.Vector3(0, -1.5, length / 2),
    new THREE.Vector3(0, -1.5, -length / 2),
  ];
  const curve = new THREE.CatmullRomCurve3(route);
  const path = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 100, 0.035, 8, false),
    new THREE.MeshBasicMaterial({
      color: 0xe8aa35,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  path.renderOrder = 5;
  group.add(path);
  const liquid = new THREE.Mesh(
    new THREE.BoxGeometry(2.9, 0.6, length - 0.6),
    new THREE.MeshPhysicalMaterial({
      color: 0xa55d10,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
      metalness: 0,
      roughness: 0.25,
      transparent: true,
      opacity: 0.8,
    }),
  );
  liquid.position.y = -1.6;
  group.add(liquid);
  const puddle = new THREE.Mesh(
    new THREE.CircleGeometry(1, 48),
    new THREE.MeshPhysicalMaterial({
      color: 0x39230d,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      metalness: 0,
      roughness: 0.12,
      transparent: true,
      opacity: 0.88,
    }),
  );
  puddle.rotation.x = -Math.PI / 2;
  parent.add(puddle);
  const marker = new THREE.Vector3(),
    transform = new THREE.Object3D();
  return {
    update(state, visible, explosion) {
      const v = state.oilVisuals;
      group.visible =
        visible || state.oil.leakedLitres > 0 || state.oil.leakFlow > 0;
      puddle.visible = state.oil.leakedLitres > 1e-8;
      if (!group.visible) return;
      let count = 0;
      path.visible = visible;
      liquid.visible = visible && v.sumpFraction > 0;
      dropletMaterial.depthTest = path.material.depthTest = !visible;
      liquid.scale.y = Math.max(0.02, v.sumpFraction);
      liquid.position.y = -1.9 + liquid.scale.y * 0.3 - 3.1 * explosion;
      const put = (x, y, z, size = 1, stretch = 1) => {
        transform.position.set(x, y, z);
        transform.scale.set(
          size / Math.sqrt(stretch),
          size * stretch,
          size / Math.sqrt(stretch),
        );
        transform.updateMatrix();
        drops.setMatrixAt(count++, transform.matrix);
      };
      if (visible) {
        for (const p of v.drain)
          put(p.x * 20, p.y * 20 - 3 * explosion, p.z * 20, 0.88, 1.6);
        for (const p of v.splash)
          if (p.active)
            put(p.x * 20, p.y * 20 - 1.5 * explosion, p.z * 20, v.splashScale);
        if (state.oil.galleryFlow > 1e-8)
          for (let i = 0; i < 24; i++) {
            const point = curve.getPoint(
              (v.circulationPhase + i / 24) % 1,
              marker,
            );
            put(point.x, point.y, point.z, 1.3);
          }
      }
      for (const p of v.leak)
        if (p.active)
          put(
            p.x * 20,
            p.y * 20 - 3 * explosion,
            p.z * 20,
            Math.max(0.38, p.radius * 1300),
            1 + Math.min(1.5, state.oil.pressure / 3e5),
          );
      drops.count = count;
      drops.instanceMatrix.needsUpdate = true;
      puddle.position.set(1.9, -4.28 - 3 * explosion, 3.6);
      puddle.scale.setScalar(Math.max(0.01, v.puddleRadius * 20));
    },
    dispose() {
      for (const o of [drops, path, liquid, puddle]) {
        o.dispose?.();
        o.geometry.dispose();
        o.material.dispose();
      }
      parent.remove(group);
      parent.remove(puddle);
    },
  };
}
