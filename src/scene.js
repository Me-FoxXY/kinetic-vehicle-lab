import { createRuler } from "./inspection.js";
import {
  batchRigid,
  bearingRing,
  compressionRing,
  pickedCylinder,
  pistonBoss,
  thrustSkirt,
  headPlate,
  camProfile,
  springPair,
} from "./engine-detail.js";
import { buildRotor } from "./rotary-scene.js";
import { GpuTimer } from "./gpu-timer.js";
import { FrameBudget } from "./render-quality.js";
import { surfaceMaps, fastenerGeometry } from "./finishes.js";
import { makeCircuits } from "./circuits.js";
import { roadScene } from "./road-scene.js";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import {
  CSS2DRenderer,
  CSS2DObject,
} from "three/addons/renderers/CSS2DRenderer.js";
import { defaults } from "./physics/engine.js";
import { layout, bankAngle, bankOffset } from "./physics/layout.js";
import { createCylinderEffects, createOilEffects } from "./process-effects.js";

const SCALE = 20,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  radians = (d) => (d * Math.PI) / 180;

export function createScene(container, onSelect = () => {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#090b0d");
  scene.fog = new THREE.Fog("#090b0d", 65, 140);
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance",
  });
  const gpu = new GpuTimer(renderer.getContext());
  const budget = new FrameBudget(devicePixelRatio);
  renderer.setPixelRatio(budget.ratio);
  renderer.shadowMap.autoUpdate = false;
  let qualityReadout,
    lastShadow = -Infinity;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.localClippingEnabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  container.append(renderer.domElement);
  renderer.domElement.setAttribute(
    "aria-label",
    "Interactive engine. Drag to orbit, scroll to zoom.",
  );
  let waitForPause = false;
  const ruler = createRuler(scene, renderer.domElement, SCALE);
  const studio = container.closest(".studio");
  const labelsRenderer = new CSS2DRenderer();
  labelsRenderer.domElement.className = "engine-labels";
  container.append(labelsRenderer.domElement);
  const environment = new RoomEnvironment(),
    pmrem = new THREE.PMREMGenerator(renderer),
    environmentTarget = pmrem.fromScene(environment, 0.05);
  scene.environment = environmentTarget.texture;
  scene.environmentIntensity = 0.82;
  environment.dispose();
  pmrem.dispose();
  scene.add(new THREE.HemisphereLight(0xe1e8f2, 0x28241e, 1));
  const key = new THREE.DirectionalLight(0xfff2dc, 3.5);
  key.position.set(10, 20, 12);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, {
    left: -20,
    right: 20,
    top: 20,
    bottom: -20,
    near: 1,
    far: 80,
  });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.023;
  key.shadow.radius = 2;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xb9d4ff, 2.7);
  rim.position.set(-14, 10, -12);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0xffffff, 1);
  fill.position.set(1, 3, 15);
  scene.add(fill);
  const studioFloor = document.createElement("canvas");
  studioFloor.width = studioFloor.height = 512;
  const surface = studioFloor.getContext("2d");
  const halo = surface.createRadialGradient(256, 256, 1, 256, 256, 110);
  for (const [stop, color] of [
    [0, "#2b343c"],
    [0.32, "#192228"],
    [0.7, "#10171b"],
    [1, "#090b0d"],
  ])
    halo.addColorStop(stop, color);
  surface.fillStyle = halo;
  surface.fillRect(0, 0, 512, 512);
  const floorMap = new THREE.CanvasTexture(studioFloor);
  floorMap.colorSpace = THREE.SRGBColorSpace;
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(250, 250),
    new THREE.MeshBasicMaterial({ map: floorMap, toneMapped: false }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -4.3;
  scene.add(floor);
  const floorShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(250, 250),
    new THREE.ShadowMaterial({ opacity: 0.45 }),
  );
  floorShadow.rotation.x = -Math.PI / 2;
  floorShadow.position.y = -4.29;
  floorShadow.receiveShadow = true;
  scene.add(floorShadow);
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 250),
    orbit = new OrbitControls(camera, renderer.domElement);
  orbit.enableDamping = true;
  orbit.minDistance = 12;
  orbit.maxDistance = 70;
  orbit.maxPolarAngle = Math.PI * 0.91;
  const material = (color, metalness = 0.7, roughness = 0.32) =>
    new THREE.MeshStandardMaterial({ color, metalness, roughness });
  const mats = {
    alloy: material(0xa5a9ab),
    steel: material(0x676e73, 0.85, 0.25),
    chrome: material(0xc1c5c9, 0.95, 0.2),
    lubricated: new THREE.MeshPhysicalMaterial({
      color: 0x988774,
      metalness: 0.87,
      roughness: 0.22,
      clearcoat: 1,
      clearcoatRoughness: 0.075,
      ior: 1.46,
    }),
    copper: material(0xb87547, 0.83, 0.32),
    cast: material(0x4c5255, 0.65, 0.55),
    red: new THREE.MeshPhysicalMaterial({
      color: 0xae1830,
      metalness: 0.38,
      roughness: 0.33,
      clearcoat: 0.72,
      clearcoatRoughness: 0.21,
    }),
    rubber: material(0x101316, 0.05, 0.85),
    black: material(0x25292c, 0.6, 0.37),
    gold: material(0x9f8162, 0.88, 0.28),
    ceramic: material(0xdad3bd, 0.1, 0.28),
    stand: material(0x202628, 0.72, 0.4),
  };
  const disposeMaps = surfaceMaps(mats);
  const textureCanvas = document.createElement("canvas");
  textureCanvas.width = textureCanvas.height = 64;
  const tx = textureCanvas.getContext("2d");
  tx.fillStyle = "#25282b";
  tx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      tx.fillStyle = (x + y) % 2 ? "#3c4044" : "#191c20";
      tx.fillRect(x * 8, y * 8, 7, 7);
    }
  const weave = new THREE.CanvasTexture(textureCanvas);
  weave.wrapS = weave.wrapT = THREE.RepeatWrapping;
  weave.repeat.set(6, 22);
  weave.colorSpace = THREE.SRGBColorSpace;
  mats.carbon = new THREE.MeshStandardMaterial({
    map: weave,
    metalness: 0.65,
    roughness: 0.32,
    color: 0x888888,
  });
  const badgeCanvas = document.createElement("canvas");
  badgeCanvas.width = 768;
  badgeCanvas.height = 96;
  const ctx = badgeCanvas.getContext("2d");
  ctx.fillStyle = "#15191e";
  ctx.fillRect(0, 0, 768, 96);
  ctx.fillStyle = "#f2455d";
  for (let i = 0; i < 3; i++) ctx.fillRect(26 + i * 22, 19, 12, 58);
  ctx.fillStyle = "#f2f4f5";
  ctx.font = "bold 78px Arial, sans-serif";
  ctx.textAlign = "center";
  Array.from("KINETIC").forEach((letter, i) =>
    ctx.fillText(letter, 145 + i * 93, 76),
  );
  const badge = new THREE.CanvasTexture(badgeCanvas);
  badge.colorSpace = THREE.SRGBColorSpace;
  badge.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  mats.badge = new THREE.MeshStandardMaterial({
    map: badge,
    metalness: 0.25,
    roughness: 0.45,
  });
  const ghost = new THREE.MeshStandardMaterial({
    color: 0x81949e,
    metalness: 0.2,
    roughness: 0.5,
    transparent: true,
    opacity: 0.09,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const clipped = new Map(),
    wires = new Map(),
    cutPlane = new THREE.Plane(V(-1, 0, 0), 0.04);
  let rotary,
    compressor,
    root,
    mechanisms = [],
    timingLinks = [],
    throws = [],
    cams = [],
    accessories = [],
    layers = [],
    labelObjects = [],
    coarseSprings,
    meshList = [],
    geometryKey = "";
  let oilEffects,
    circuits,
    part = "",
    isolate = false,
    spread = 1;
  const removed = new Set();
  const partName = (o) => {
    for (let n = o; n && n !== root; n = n.parent) {
      if (n.name.startsWith("Piston ")) return "Piston";
      if (
        [
          "Rotor",
          "Side plate",
          "Rotor housing",
          "Eccentric shaft",
          "Injector",
          "Valve",
          "Spark plug",
          "Connecting rod",
          "Camshaft",
          "Flywheel",
          "Cam cover",
          "Cylinder head",
          "Oil sump",
          "Crankshaft",
          "Cylinder block",
          "Exhaust headers",
          "Intake runners",
          "Carbon intake plenum",
          "Timing drive",
          "Accessory drive",
        ].includes(n.name)
      )
        return n.name;
    }
    return "";
  };
  function included(o) {
    if (!o.userData.part) return false;
    return (
      o.userData.part === part &&
      (!o.userData.partId || o.userData.partId === inspectedCylinder)
    );
  }
  const colorScale = (v, limit) =>
    new THREE.Color().setHSL(
      0.64 * (1 - Math.min(1, Math.max(0, v / limit))),
      0.88,
      0.53,
      THREE.SRGBColorSpace,
    );
  let current,
    view = "assembled",
    system = "all",
    inspectedCylinder = 1,
    labelsOn = false,
    explosion = 0,
    desiredExplosion = 0;
  const up = V(0, 1, 0),
    raycaster = new THREE.Raycaster();
  function group(parent, name, category = "structure", outer = false) {
    const g = new THREE.Group();
    g.name = name;
    g.userData = { category, outer };
    parent.add(g);
    return g;
  }
  function mesh(parent, geometry, mat, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(geometry, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    m.userData.original = mat;
    parent.add(m);
    meshList.push(m);
    return m;
  }
  function box(parent, w, h, d, mat, x = 0, y = 0, z = 0, round = 0) {
    return mesh(
      parent,
      round
        ? new RoundedBoxGeometry(w, h, d, 2, round)
        : new THREE.BoxGeometry(w, h, d),
      mat,
      x,
      y,
      z,
    );
  }
  function cyl(parent, r, h, mat, x = 0, y = 0, z = 0, segments = 24) {
    return mesh(
      parent,
      new THREE.CylinderGeometry(r, r, h, segments),
      mat,
      x,
      y,
      z,
    );
  }
  function axial(parent, r, h, mat, x = 0, y = 0, z = 0, segments = 32) {
    const m = cyl(parent, r, h, mat, x, y, z, segments);
    m.rotation.x = Math.PI / 2;
    return m;
  }
  function tube(parent, points, r, mat, segments = 36) {
    return mesh(
      parent,
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(points.map((p) => V(...p))),
        segments,
        r,
        10,
        false,
      ),
      mat,
    );
  }
  const fasteners = new Map();
  function bolt(parent, x, y, z) {
    if (!fasteners.has(parent)) fasteners.set(parent, []);
    fasteners.get(parent).push(new THREE.Matrix4().makeTranslation(x, y, z));
  }
  function instances(parent, geometry, material, matrices) {
    const m = new THREE.InstancedMesh(geometry, material, matrices.length);
    matrices.forEach((matrix, i) => m.setMatrixAt(i, matrix));
    m.castShadow = m.receiveShadow = true;
    m.userData.original = material;
    parent.add(m);
    meshList.push(m);
  }
  function batchFasteners() {
    for (const [parent, matrices] of fasteners)
      instances(parent, fastenerGeometry(), mats.chrome, matrices);
    fasteners.clear();
  }
  function layer(g, offset) {
    layers.push({ g, base: g.position.clone(), offset: V(...offset) });
    return g;
  }
  function label(parent, text, position) {
    const element = document.createElement("div");
    element.className = "part-anchor";
    const caption = document.createElement("span");
    caption.className = "part-label";
    caption.textContent = text;
    const leader = document.createElement("span");
    leader.className = "part-leader";
    element.append(leader, caption);
    const object = new CSS2DObject(element);
    object.userData.callout = { caption, leader, text };
    object.position.set(...position);
    parent.add(object);
    labelObjects.push(object);
  }
  const projected = new THREE.Vector3();
  function arrangeLabels() {
    if (roadMode || !labelsOn || isolate) return;
    const { width, height } = labelsRenderer.getSize();
    const top = height < 560 ? 67 : 100,
      bottom = height - (width < 761 ? 180 : 165);
    const pitch = width < 1010 ? 25 : 33;
    const halfGap = Math.max(
      14,
      Math.min(202, width / 2 - (width < 1010 ? 320 : 440)),
    );
    const sides = [[], []];
    for (const item of labelObjects) {
      if (item.element.style.display === "none") continue;
      const { caption, text } = item.userData.callout;
      const node = {
        "Oil sump": "oil",
        "Cylinder heads": "head",
        "Cam covers": "head",
        "Cylinder block": "wall",
        "Forged crankshaft": "bearing",
      }[text];
      const temperature = current?.thermal?.[node];
      const title =
        system === "temperature" && Number.isFinite(temperature)
          ? text + " · " + Math.round(temperature - 273.15) + " °C"
          : text;
      if (caption.textContent !== title) caption.textContent = title;
      projected.setFromMatrixPosition(item.matrixWorld).project(camera);
      const x = (projected.x * width) / 2,
        y = ((1 - projected.y) * height) / 2;
      const visible = Math.abs(projected.x) <= 1 && Math.abs(projected.y) <= 1;
      item.element.style.visibility = visible ? "visible" : "hidden";
      if (visible) sides[x < 0 ? 0 : 1].push({ item, x, y });
    }
    for (const [side, items] of sides.entries()) {
      items.sort((a, b) => a.y - b.y);
      let next = top;
      const capacity = Math.max(1, Math.floor((bottom - top) / pitch) + 1);
      for (const [i, { item, x, y }] of items.entries()) {
        if (i >= capacity) {
          item.element.style.visibility = "hidden";
          continue;
        }
        const { caption, leader } = item.userData.callout;
        const row = Math.min(
          bottom - (Math.min(capacity, items.length) - i - 1) * pitch,
          Math.max(next, y),
        );
        const dx = (side ? halfGap : -halfGap) - x,
          dy = row - y;
        next = row + pitch;
        caption.style.transform =
          "translate(" +
          dx +
          "px," +
          dy +
          "px) translate(" +
          (side ? 0 : -100) +
          "%,-50%)";
        leader.style.transform =
          "rotate(" +
          Math.atan2(dy, dx) +
          "rad) scaleX(" +
          Math.hypot(dx, dy) +
          ")";
      }
    }
  }
  function disposeRoot() {
    if (!root) return;
    for (const m of mechanisms) m.effects?.dispose();
    circuits?.dispose();
    oilEffects?.dispose();
    oilEffects = undefined;
    root.traverse((o) => {
      o.userData.mapMat?.dispose();
      if (o.isInstancedMesh) o.dispose();
      if (o.userData.detail) {
        o.userData.detail.dispose();
        o.userData.coarse.dispose();
      } else if (o.geometry) o.geometry.dispose();
      if (o.isCSS2DObject) o.element.remove();
      if (o.userData.ownedMaterial) {
        const original = o.userData.original;
        clipped.get(original)?.dispose();
        wires.get(original)?.dispose();
        clipped.delete(original);
        wires.delete(original);
        original.dispose();
      }
    });
    root.removeFromParent();
  }
  const detailLayers = [];
  function build(p) {
    detailLayers.length = 0;
    ruler.clear();
    disposeRoot();
    mechanisms = [];
    timingLinks = [];
    throws = [];
    cams = [];
    accessories = [];
    layers = [];
    labelObjects = [];
    coarseSprings = undefined;
    meshList = [];
    root = new THREE.Group();
    scene.add(root);
    const spec = layout(p),
      { order, rows, banks, angle, interval } = spec,
      center = (rows - 1) / 2,
      split = spec.split;
    compressor = null;
    rotary = null;
    if (p.period === 1080) {
      circuits = null;
      oilEffects = createOilEffects(root, 2);
      const modules = Array.from({ length: order.length / 3 }, (_, i) => {
        const station = group(root, "Module " + (i + 1), "rotating");
        const update = buildRotor(
          station,
          {
            group,
            layer,
            mesh,
            mats,
            axial,
            box,
            label: i === 0 ? label : () => {},
          },
          i,
        );
        return (...args) => {
          station.position.z =
            (i - (order.length / 3 - 1) / 2) * (2.28 + args[4] * 6);
          update(...args);
        };
      });
      rotary = (...args) => modules.forEach((update) => update(...args));
      tagParts();
      setCamera();
      return;
    }
    const r = (p.stroke / 2000) * SCALE,
      l = (p.rod / 1000) * SCALE,
      bore = (p.bore / 2000) * SCALE,
      pitch = Math.max(2.12, bore * 2 + 0.25),
      length = pitch * rows + 0.2;
    const crownOffset = 0.4,
      deck = r + l + crownOffset + (2 * r) / (p.compression - 1),
      base = l - r - 0.3;
    oilEffects = createOilEffects(root, length, rows);
    circuits = makeCircuits(root, {
      spec,
      angle,
      split,
      pitch,
      length,
      bore,
      deck,
      base,
      rows,
      banks,
    });
    const bed = layer(group(root, "Engine stand", "stand"), [0, -3, 0]);
    for (const x of [-3.1, 3.1]) {
      box(bed, 0.28, 0.35, length + 1, mats.stand, x, -3.85, 0);
      for (const z of [-length * 0.32, length * 0.32]) {
        box(bed, 1.8, 0.28, 0.45, mats.stand, x * 0.75, -1.52, z);
        box(bed, 0.24, 2.4, 0.3, mats.stand, x, -2.6, z);
        axial(bed, 0.24, 0.18, mats.rubber, x, -4.05, z);
      }
    }
    for (const z of [-length * 0.39, length * 0.39])
      box(bed, 6.4, 0.3, 0.3, mats.stand, 0, -3.8, z);
    const crankcase = layer(
      group(root, "Lower crankcase", "structure", true),
      [0, -0.4, 0],
    );
    box(crankcase, 3.5, 1.75, length, mats.cast, 0, -0.45, 0, 0.16);
    for (let i = 0; i <= rows; i++)
      box(
        crankcase,
        3.7,
        0.18,
        0.12,
        mats.alloy,
        0,
        -1.1,
        (i - rows / 2) * pitch,
      );
    const sump = layer(
      group(root, "Oil sump", "structure", true),
      [0, -3.1, 0],
    );
    box(sump, 3.25, 0.8, length - 0.4, mats.alloy, 0, -1.65, 0, 0.2);
    box(sump, 3.6, 0.12, length, mats.steel, 0, -1.2, 0);
    for (let i = 0; i < 14; i++)
      for (const x of [-1.65, 1.65])
        bolt(sump, x, -1.1, ((i - 6.5) * length) / 14);
    for (let i = -Math.floor(rows / 2); i <= rows / 2; i++)
      box(sump, 2.9, 0.08, 0.07, mats.steel, 0, -2.07, i * 1.5);
    label(sump, "Oil sump", [1.3, -1.5, length * 0.35]);
    const crankLayer = layer(
      group(root, "Crankshaft", "rotating"),
      [0, -1.5, 0],
    );
    axial(crankLayer, 0.23, length + 1, mats.lubricated);
    for (let i = 0; i < (split ? banks * rows : rows); i++) {
      const z =
          ((i % rows) - center) * pitch +
          (split ? bankOffset(spec, Math.floor(i / rows)) : 0),
        assembly = group(crankLayer, "Crank throw", "rotating");
      assembly.position.z = z;
      if (split) assembly.scale.z = banks === 4 ? 0.36 : 0.56;
      for (const dz of [-0.42, 0.42]) {
        const weight = axial(
          assembly,
          r * 0.97,
          0.22,
          mats.steel,
          0,
          -r * 0.3,
          dz,
        );
        weight.scale.x = 0.72;
        box(assembly, 0.42, r + 0.2, 0.2, mats.steel, 0, r / 2, dz, 0.08);
      }
      axial(assembly, 0.21, 0.9, mats.chrome, 0, r, 0);
      throws.push(assembly);
      axial(crankLayer, 0.33, 0.24, mats.steel, 0, 0, z + pitch / 2);
    }
    const flywheel = group(crankLayer, "Flywheel", "rotating");
    flywheel.position.z = -length / 2 - 0.5;
    axial(flywheel, 1.65, 0.25, mats.steel);
    axial(flywheel, 0.6, 0.4, mats.chrome);
    for (let i = 0; i < 8; i++)
      axial(
        flywheel,
        0.063,
        0.09,
        mats.black,
        0.43 * Math.cos((i * Math.PI) / 4),
        0.43 * Math.sin((i * Math.PI) / 4),
        -0.215,
        6,
      );
    const teeth = Array.from({ length: 50 }, (_, i) => {
      const a = (i * Math.PI * 2) / 50;
      return new THREE.Matrix4()
        .makeRotationZ(-a)
        .setPosition(Math.sin(a) * 1.65, Math.cos(a) * 1.65, 0);
    });
    instances(
      flywheel,
      new THREE.BoxGeometry(0.12, 0.12, 0.28),
      mats.alloy,
      teeth,
    );
    accessories.push({ g: flywheel, ratio: 1 });
    label(crankLayer, "Forged crankshaft", [0, -0.1, length / 2]);
    for (let bank = 0; bank < banks; bank++) {
      const beta = bankAngle(spec, bank),
        side = beta < 0 || beta > 180 ? -1 : 1,
        bankRoot = group(root, `Bank ${String.fromCharCode(65 + bank)}`);
      bankRoot.rotation.z = -radians(beta);
      bankRoot.position.z = bankOffset(spec, bank);
      const block = layer(
        group(bankRoot, "Cylinder block", "structure", true),
        [side * 0.65, 0, 0],
      );
      const shape = new THREE.Shape();
      shape.moveTo(-bore - 0.22, -length / 2);
      shape.lineTo(bore + 0.22, -length / 2);
      shape.lineTo(bore + 0.22, length / 2);
      shape.lineTo(-bore - 0.22, length / 2);
      shape.closePath();
      for (let i = 0; i < rows; i++) {
        const hole = new THREE.Path();
        hole.absarc(0, (i - center) * pitch, bore, 0, Math.PI * 2, true);
        shape.holes.push(hole);
      }
      const deckMesh = mesh(
        block,
        new THREE.ExtrudeGeometry(shape, {
          depth: 0.22,
          bevelEnabled: false,
          curveSegments: 24,
        }),
        mats.alloy,
        0,
        deck,
        0,
      );
      deckMesh.rotation.x = Math.PI / 2;
      for (const x of [-bore - 0.13, bore + 0.13]) {
        box(
          block,
          0.22,
          deck - base,
          length,
          mats.cast,
          x,
          (deck + base) / 2,
          0,
          0.06,
        );
        for (let j = 0; j < 5; j++)
          box(
            block,
            0.12,
            0.1,
            length,
            mats.alloy,
            x + Math.sign(x) * 0.12,
            base + 0.25 + (j * (deck - base - 0.4)) / 5,
            0,
          );
      }
      for (const x of [-bore - 0.05, bore + 0.05])
        box(block, 0.19, base, length, mats.cast, x, base / 2, 0, 0.06);
      // Coolant return and two clamped elbows on the exhaust face.
      const sx = side * (bore + 0.47);
      const high = deck - 0.43,
        low = base + 0.19,
        endZ = -length / 2 + 0.42;
      tube(
        block,
        [
          [side * (bore + 0.1), high, endZ],
          [sx, high, endZ],
          [sx + side * 0.2, high - 0.25, endZ],
          [sx + side * 0.2, low + 0.25, endZ],
          [sx, low, endZ],
          [side * (bore + 0.1), low, endZ],
        ],
        0.098,
        mats.rubber,
        22,
      );
      for (const y of [low, high])
        cyl(
          block,
          0.124,
          0.095,
          mats.chrome,
          sx - side * 0.055,
          y,
          endZ,
        ).rotation.z = Math.PI / 2;
      for (let station = 0; station < rows; station++) {
        const z = (station - center) * pitch;
        const y = base + (deck - base) * 0.52;
        for (const dir of [-1, 1]) {
          const x = dir * (bore + 0.27);
          cyl(block, 0.21, 0.1, mats.cast, x, y, z).rotation.z = Math.PI / 2;
          cyl(block, 0.16, 0.112, mats.steel, x, y, z).rotation.z = Math.PI / 2;
          cyl(block, 0.076, 0.14, mats.chrome, x, y, z, 6).rotation.z =
            Math.PI / 2;
          for (const offset of [-0.6, 0.6])
            box(
              block,
              0.12,
              deck - base - 0.12,
              0.11,
              mats.cast,
              x - dir * 0.045,
              (base + deck) / 2,
              z + offset,
            ).rotation.x = offset * 0.2;
        }
        // Liner shoulders and machined main bearing seats.
        mesh(
          block,
          bearingRing(bore, bore + 0.072, 0.128),
          mats.chrome,
          0,
          deck - 0.126,
          z,
        ).rotation.x = Math.PI / 2;
        mesh(
          block,
          bearingRing(0.336, 0.434, 0.25),
          mats.lubricated,
          0,
          0,
          z + pitch / 2,
        );
        // Split bearing cap, shell lips and paired clamping studs.
        for (const dz of [-0.127, 0.127])
          mesh(
            block,
            new THREE.TorusGeometry(0.355, 0.017, 5, 24),
            mats.copper,
            0,
            0,
            z + pitch / 2 + dz,
          );
        for (const dir of [-1, 1]) {
          box(
            block,
            0.18,
            0.156,
            0.24,
            mats.cast,
            dir * 0.407,
            -0.142,
            z + pitch / 2,
            0.025,
          );
          cyl(
            block,
            0.052,
            0.34,
            mats.steel,
            dir * 0.407,
            -0.06,
            z + pitch / 2,
            12,
          );
          bolt(block, dir * 0.407, -0.25, z + pitch / 2);
        }
        for (const dir of [-1, 1])
          box(
            block,
            bore - 0.18,
            0.24,
            0.23,
            mats.cast,
            dir * (bore / 2 + 0.27),
            0,
            z + pitch / 2,
          );
      }
      const head = layer(group(bankRoot, "Cylinder head", "valvetrain", true), [
        side * 0.8,
        2.15,
        0,
      ]);
      mesh(
        head,
        headPlate(bore, length, rows, pitch, p.model),
        mats.alloy,
        0,
        deck + 0.01,
      );
      mesh(
        head,
        new THREE.ExtrudeGeometry(shape, {
          depth: 0.018,
          bevelEnabled: false,
          curveSegments: 16,
        }).rotateX(-Math.PI / 2),
        mats.black,
        0,
        deck - 0.008,
      );
      // Service faces and oil feed. Passage liners and copper gasket beads
      // stay attached to their bank through sectioning and explosion.
      const passages = group(head, "Head galleries", "valvetrain");
      detailLayers.push(passages);
      const washers = [];
      const oilLine = side * (bore + 0.34);
      axial(passages, 0.056, length - 0.22, mats.copper, oilLine, deck + 0.32);
      for (let i = 0; i < rows; i++) {
        const z = (i - center) * pitch;
        mesh(
          passages,
          bearingRing(bore - 0.01, bore + 0.036, 0.022),
          mats.copper,
          0,
          deck - 0.014,
          z,
        ).rotation.x = Math.PI / 2;
        for (const sign of [-1, 1]) {
          const x = sign * (bore + 0.05);
          // Through-studs, compressed elastomer seats and oilway sealing beads.
          cyl(passages, 0.046, 0.66, mats.steel, x, deck + 0.132, z, 12);
          mesh(
            passages,
            new THREE.TorusGeometry(0.069, 0.014, 5, 18),
            mats.black,
            x,
            deck - 0.019,
            z,
          ).rotation.x = Math.PI / 2;
          washers.push(new THREE.Matrix4().makeTranslation(x, deck + 0.478, z));
          for (const dz of [-0.6, 0.6]) {
            mesh(
              passages,
              bearingRing(0.066, 0.083, 0.47),
              mats.lubricated,
              sign * (bore + 0.08),
              deck + 0.244,
              z + dz,
            ).rotation.x = Math.PI / 2;
          }
        }
        cyl(
          passages,
          0.085,
          0.114,
          mats.chrome,
          oilLine,
          deck + 0.32,
          z,
          6,
        ).rotation.z = Math.PI / 2;
        tube(
          passages,
          [
            [oilLine, deck + 0.32, z],
            [side * (bore + 0.44), deck + 0.23, z],
            [side * (bore + 0.42), deck + 0.11, z + 0.21],
            [side * (bore + 0.28), deck + 0.084, z + 0.25],
          ],
          0.034,
          mats.copper,
          9,
        );
      }
      instances(
        passages,
        new THREE.TorusGeometry(0.085, 0.014, 5, 16).rotateX(Math.PI / 2),
        mats.steel,
        washers,
      );
      if (p.delivery !== "direct") {
        const feed = group(head, "Fuel rail", "induction");
        const x = -side * (bore + 0.83);
        axial(feed, 0.078, length - 0.5, mats.steel, x, deck + 0.62);
        for (const fraction of [-0.32, 0.32]) {
          box(
            feed,
            0.64,
            0.085,
            0.14,
            mats.black,
            x + side * 0.29,
            deck + 0.57,
            length * fraction,
          );
          bolt(feed, x + side * 0.56, deck + 0.65, length * fraction);
        }
      }
      const covers = layer(group(bankRoot, "Cam cover", "valvetrain", true), [
        side * 1.4,
        3.9,
        0,
      ]);
      box(
        covers,
        2 * bore + 0.55,
        0.5,
        length + 0.1,
        mats.red,
        0,
        deck + 1.22,
        0,
        0.18,
      );
      box(
        covers,
        2 * bore + 0.5,
        0.055,
        length + 0.04,
        mats.rubber,
        0,
        deck + 0.975,
        0,
        0.022,
      );
      const harness = group(covers, "Harness", "ignition");
      detailLayers.push(harness);
      const edge = side * (bore + 0.21);
      axial(harness, 0.058, length - 0.18, mats.rubber, edge, deck + 1.35);
      for (let i = 0; i < rows; i++) {
        const z = (i - center) * pitch;
        box(
          harness,
          0.163,
          0.129,
          0.273,
          mats.black,
          edge,
          deck + 1.36,
          z,
          0.024,
        );
        box(
          harness,
          0.102,
          0.035,
          0.11,
          mats.copper,
          edge,
          deck + 1.423,
          z,
          0.01,
        );
        for (const dz of [-0.195, 0.195])
          axial(harness, 0.076, 0.046, mats.alloy, edge, deck + 1.35, z + dz);
        tube(
          harness,
          [
            [edge, deck + 1.354, z],
            [side * (bore + 0.322), deck + 1.32, z],
            [side * (bore + 0.347), deck + 0.94, z + 0.18],
            [side * (bore + 0.19), deck + 0.615, z + 0.22],
          ],
          0.031,
          mats.rubber,
          10,
        );
      }
      if (bank === 0) {
        const z = length * 0.31;
        cyl(covers, 0.31, 0.12, mats.steel, 0, deck + 1.54, z, 32);
        cyl(covers, 0.265, 0.12, mats.rubber, 0, deck + 1.63, z, 20);
        box(covers, 0.41, 0.05, 0.09, mats.gold, 0, deck + 1.71, z, 0.02);
      }
      if (p.model !== "D4") {
        axial(
          covers,
          0.056,
          length - 0.24,
          mats.rubber,
          side * 0.635,
          deck + 1.55,
        );
        for (let i = 0; i < rows; i++) {
          const z = (i - center) * pitch;
          tube(
            covers,
            [
              [side * 0.28, deck + 1.6, z],
              [side * 0.44, deck + 1.65, z],
              [side * 0.565, deck + 1.61, z + 0.11],
              [side * 0.635, deck + 1.55, z + 0.24],
            ],
            0.034,
            mats.rubber,
            10,
          );
          box(
            covers,
            0.16,
            0.16,
            0.075,
            mats.steel,
            side * 0.635,
            deck + 1.55,
            z - 0.18,
            0.026,
          );
        }
      }
      for (const x of [-0.4, 0, 0.4])
        box(covers, 0.045, 0.025, length - 0.8, mats.chrome, x, deck + 1.48, 0);
      for (let i = 0; i <= rows; i++)
        for (const x of [-bore + 0.05, bore - 0.05])
          bolt(covers, x, deck + 1.49, (i - rows / 2) * pitch * 0.92);
      for (let i = 0; i < rows; i++) {
        const z = (i - center) * pitch,
          id = bank * rows + i + 1;
        const sleeve = mesh(
          block,
          new THREE.CylinderGeometry(
            bore + 0.06,
            bore + 0.06,
            deck - base,
            32,
            1,
            true,
          ),
          mats.steel,
          0,
          (deck + base) / 2,
          z,
        );
        sleeve.userData.pickCylinder = id;
        const moving = layer(group(bankRoot, `Cylinder ${id}`, "rotating"), [
          side * 0.1,
          1.15,
          0,
        ]);
        moving.userData.cylinder = id;
        moving.position.z = z;
        layers[layers.length - 1].base.copy(moving.position);
        const piston = group(moving, `Piston ${id}`, "rotating");
        piston.userData.cylinder = id;
        const outer = bore - 0.008,
          pinOffset = outer * Math.sqrt(1 - 0.72 ** 2);
        cyl(piston, outer, 0.23, mats.alloy, 0, crownOffset - 0.115, 0, 48);
        for (const [index, gap] of [0.06, 0.125, 0.19].entries()) {
          const cut = (index * Math.PI * 2) / 3;
          mesh(
            piston,
            compressionRing(outer + 0.004, 0.029, cut),
            mats.black,
            0,
            crownOffset - gap,
          );
          for (const offset of index === 2 ? [-0.01, 0.01] : [0])
            mesh(
              piston,
              compressionRing(outer + 0.007, index === 2 ? 0.007 : 0.017, cut),
              mats.chrome,
              0,
              crownOffset - gap + offset,
            );
        }
        for (const dir of [-1, 1]) {
          mesh(piston, thrustSkirt(outer, dir), mats.alloy);
          mesh(
            piston,
            pistonBoss(outer * 0.72),
            mats.alloy,
            0,
            0,
            dir * pinOffset - (dir > 0 ? 0.12 : 0),
          );
          mesh(
            piston,
            new THREE.TorusGeometry(0.152, 0.012, 6, 32),
            mats.black,
            0,
            0,
            dir * pinOffset,
          );
        }
        mesh(
          piston,
          bearingRing(0.084, 0.139, pinOffset * 2 - 0.014),
          mats.chrome,
        );
        const rod = group(moving, "Connecting rod", "rotating");
        box(rod, 0.18, 1, 0.07, mats.steel);
        for (const side of [-1, 1])
          box(rod, 0.055, 0.9, 0.19, mats.alloy, side * 0.089, 0, 0, 0.014);
        const big = mesh(moving, bearingRing(0.215, 0.327, 0.24), mats.chrome),
          small = mesh(moving, bearingRing(0.142, 0.212, 0.2), mats.steel);
        big.name = small.name = "Connecting rod";
        const gasMat = new THREE.MeshBasicMaterial({
            color: 0xfdaa65,
            transparent: true,
            opacity: 0.18,
            depthWrite: false,
          }),
          gas = cyl(moving, bore - 0.07, 1, gasMat);
        gas.userData.ownedMaterial = true;
        gas.userData.cylinder = id;
        gas.castShadow = false;
        const valves = [];
        if (p.model !== "T2")
          for (const x of [-0.38, 0.38]) {
            const valve = group(head, "Valve", "valvetrain"),
              spring = group(head, "Valve", "valvetrain");
            valve.userData.cylinder = spring.userData.cylinder = id;
            valve.position.set(x, deck, z);
            spring.position.set(x, deck + 0.3, z);
            const coils = [];
            for (const dz of [-0.3, 0.3]) {
              mesh(
                passages,
                new THREE.TorusGeometry(0.068, 0.019, 6, 18),
                mats.rubber,
                x,
                deck + 0.51,
                z + dz,
              ).rotation.x = Math.PI / 2;
              cyl(
                passages,
                0.082,
                0.12,
                mats.copper,
                x,
                deck + 0.43,
                z + dz,
                12,
              );
              cyl(valve, 0.049, 0.74, mats.chrome, 0, 0.28, dz, 12);
              cyl(valve, 0.2, 0.055, mats.steel, 0, -0.015, dz);
              cyl(valve, 0.15, 0.06, mats.steel, 0, 0.7, dz, 16);
              mesh(
                head,
                new THREE.TorusGeometry(0.188, 0.019, 6, 24),
                mats.steel,
                x,
                deck + 0.014,
                z + dz,
              ).rotation.x = Math.PI / 2;
              const points = Array.from({ length: 73 }, (_, j) =>
                V(
                  0.115 * Math.cos((j * Math.PI * 14) / 72),
                  (j * 0.38) / 72,
                  dz + 0.115 * Math.sin((j * Math.PI * 14) / 72),
                ),
              );
              coils.push(new THREE.CatmullRomCurve3(points));
            }
            const pair = mesh(spring, springPair(coils, false), mats.chrome);
            pair.userData.dynamic = true;
            pair.userData.detail = pair.geometry;
            pair.userData.coarse = springPair(coils, true);
            valves.push({
              g: valve,
              spring,
              pair,
              intake: x * side < 0,
              base: deck,
            });
          }
        const plug = group(head, "Spark plug", "ignition");
        plug.userData.cylinder = id;
        plug.visible = p.model !== "D4";
        plug.position.set(0, deck + 0.25, z);
        cyl(plug, 0.085, 0.42, mats.ceramic);
        cyl(plug, 0.11, 0.12, mats.steel, 0, -0.2, 0, 6);
        for (let j = 0; j < 4; j++)
          cyl(plug, 0.098, 0.028, mats.ceramic, 0, 0.05 + j * 0.043, 0, 16);
        cyl(plug, 0.034, 0.115, mats.chrome, 0, -0.279, 0, 10);
        if (p.model !== "D4") {
          const coil = box(
            covers,
            0.26,
            0.19,
            0.4,
            mats.rubber,
            0,
            deck + 1.62,
            z,
            0.05,
          );
          coil.userData.pickCylinder = id;

          box(
            covers,
            0.25,
            0.085,
            0.12,
            mats.rubber,
            0.2 * side,
            deck + 1.595,
            z,
          );
          box(
            covers,
            0.105,
            0.045,
            0.088,
            mats.gold,
            0.26 * side,
            deck + 1.65,
            z,
          );
        }
        const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffe5b8 }),
          spark = mesh(
            plug,
            new THREE.SphereGeometry(0.11, 12, 8),
            sparkMat,
            0,
            -0.3,
            0,
          );
        spark.userData.ownedMaterial = true;
        // A thin cut section shows the chamber boundary and ring lands.
        const lip = mesh(
          moving,
          new THREE.TorusGeometry(bore - 0.018, 0.022, 8, 36),
          mats.chrome,
          0,
          deck,
          0,
        );
        lip.userData.dynamic = true;
        lip.rotation.x = Math.PI / 2;
        const rail = group(head, "Injector", "induction");
        rail.userData.cylinder = id;
        rail.position.set(-side * (bore + 0.45), deck + 0.45, z);
        rail.rotation.z = side * 1.15;
        if (p.delivery === "direct") {
          rail.position.set(p.model === "D4" ? 0 : -side * 0.2, deck, z);
          rail.rotation.z = p.model === "D4" ? 0 : side * 0.18;
        }
        cyl(rail, 0.085, 0.41, mats.steel, 0, 0.205, 0, 12);
        cyl(rail, 0.11, 0.07, mats.gold, 0, 0.03, 0, 12);
        cyl(rail, 0.105, 0.12, mats.black, 0, 0.37, 0, 12);
        mechanisms.push({
          effects: createCylinderEffects(moving, deck, bore, side),
          moving,
          lip,
          id,
          piston,
          rod,
          big,
          small,
          gas,
          spark,
          valves,
          crownOffset,
          deck,
          z,
        });
        for (const x of [-bore - 0.05, bore + 0.05])
          bolt(head, x, deck + 0.5, z);
      }
      const camLayer = layer(group(bankRoot, "Camshafts", "valvetrain"), [
        side * 0.8,
        2.15,
        0,
      ]);
      for (const x of [-0.38, 0.38]) {
        const cam = group(camLayer, "Camshaft", "valvetrain");
        cam.position.set(x, deck + 0.92, 0);
        axial(cam, 0.11, length + 0.4, mats.lubricated);
        for (let i = 0; i < rows; i++) {
          const phase = order.indexOf(bank * rows + i + 1);
          for (const dz of [-0.3, 0.3]) {
            mesh(
              cam,
              camProfile(phase * interval, x * side < 0, (p.lift ?? 100) / 100),
              mats.steel,
              0,
              0,
              (i - center) * pitch + dz,
            );
          }
          const bearing = box(
            camLayer,
            0.44,
            0.18,
            0.26,
            mats.alloy,
            x,
            deck + 1.01,
            (i - center) * pitch + 0.65,
            0.05,
          );
          bolt(camLayer, x, deck + 1.13, bearing.position.z);
        }
        cam.userData.intake = x * side < 0;
        cams.push(cam);
      }
      const exhaust = layer(group(bankRoot, "Exhaust headers", "exhaust"), [
        side * 1.8,
        0.2,
        0,
      ]);
      for (let i = 0; i < rows; i++) {
        const z = (i - center) * pitch;
        box(
          exhaust,
          0.12,
          0.55,
          0.72,
          mats.steel,
          side * (bore + 0.35),
          deck + 0.2,
          z,
          0.05,
        );
        for (const dz of [-0.265, 0.265])
          cyl(
            exhaust,
            0.068,
            0.115,
            mats.chrome,
            side * (bore + 0.44),
            deck + 0.2,
            z + dz,
            6,
          ).rotation.z = Math.PI / 2;
        cyl(
          exhaust,
          0.187,
          0.136,
          mats.steel,
          side * (bore + 0.465),
          deck + 0.19,
          z,
          20,
        ).rotation.z = Math.PI / 2;
        tube(
          exhaust,
          [
            [side * (bore + 0.38), deck + 0.2, z],
            [side * 2.1, deck, z],
            [side * (2.6 + i * 0.07), deck - 1.3, z + 0.6],
            [side * 2.9, 0, z + 1.4],
            [side * 2.6, -1.3, length / 2 + 0.2],
          ],
          0.15,
          mats.gold,
        );
      }
      tube(
        exhaust,
        [
          [side * 2.6, -1.3, length / 2],
          [side * 2.65, -1.8, length / 2 + 0.7],
          [side * 2.5, -2, length / 2 + 1.7],
        ],
        0.34,
        mats.chrome,
      );
      const intake = layer(
        group(bankRoot, "Intake runners", "induction"),
        [0, 3.1, 0],
      );
      for (let i = 0; i < rows; i++) {
        const z = (i - center) * pitch;
        tube(
          intake,
          [
            [-side * (bore + 0.3), deck + 0.2, z],
            ...(spec.radial
              ? [
                  [-side * 1.28, deck + 0.2, -0.85],
                  [-side * 0.8, deck - 0.3, -1.92],
                  [0, 2.45, -2.35 - bankRoot.position.z],
                ]
              : [
                  [-side * 1.3, deck + 0.7, z],
                  [-side * 1.2, deck + 1.55, z],
                ]),
          ],
          0.22,
          mats.alloy,
        );
        if (!spec.radial)
          cyl(intake, 0.26, 0.18, mats.red, -side * 1.2, deck + 1.48, z);
      }
      if (bank === banks - 1) {
        if (p.model !== "T2") label(covers, "Cam covers", [1.1, deck + 1.6, 1]);
        label(head, "Cylinder heads", [1.3, deck + 0.3, 3]);
        if (p.model !== "T2")
          label(camLayer, "Camshafts & valvetrain", [0.4, deck + 1.1, -2]);
        label(exhaust, "Tubular exhaust headers", [3, deck - 0.8, 0]);
        label(block, "Cylinder block", [bore + 0.25, deck - 0.6, -2]);
      }
    }
    const intakeTop = layer(
        group(root, "Carbon intake plenum", "induction", true),
        [0, 5.2, 0],
      ),
      airY = deck * Math.cos(radians(angle)) + 2;
    if (banks === 1) {
      intakeTop.position.x = -1.95;
      layers.at(-1).base.copy(intakeTop.position);
    }
    if (spec.radial) {
      mesh(
        intakeTop,
        new THREE.TorusGeometry(2.45, 0.32, 14, 80),
        mats.carbon,
        0,
        0,
        -2.35,
      );
      label(intakeTop, "Annular intake plenum", [0, 2.45, -2.35]);
    } else {
      box(intakeTop, 2.65, 1.25, length + 0.5, mats.carbon, 0, airY, 0, 0.5);
      const plateWidth = Math.min(4.3, length - 0.6);
      for (const dir of [-1, 1]) {
        box(
          intakeTop,
          0.07,
          plateWidth / 8 + 0.025,
          plateWidth + 0.06,
          mats.black,
          dir * 1.296,
          airY,
          0,
        );
        mesh(
          intakeTop,
          new THREE.PlaneGeometry(plateWidth, plateWidth / 8),
          mats.badge,
          dir * 1.333,
          airY,
          0,
        ).rotation.y = (dir * Math.PI) / 2;
        for (const end of [-1, 1])
          box(
            intakeTop,
            0.024,
            0.26,
            0.038,
            mats.chrome,
            dir * 1.331,
            airY,
            end * (plateWidth / 2 + 0.08),
          );
      }
      for (const x of [-0.63, 0.63]) {
        mesh(
          intakeTop,
          bearingRing(0.406, 0.48, 1.2),
          mats.black,
          x,
          airY,
          length / 2 + 0.65,
        );
        for (const dz of [0.4, 0.88])
          mesh(
            intakeTop,
            bearingRing(0.478, 0.5, 0.085),
            mats.steel,
            x,
            airY,
            length / 2 + dz,
          );
        mesh(
          intakeTop,
          new THREE.TorusGeometry(0.46, 0.055, 10, 32),
          mats.alloy,
          x,
          airY,
          length / 2 + 1.25,
        );
        axial(intakeTop, 0.408, 0.05, mats.rubber, x, airY, length / 2 + 0.44);
      }
      label(intakeTop, "Carbon intake plenum", [0, airY + 0.8, 0]);
    }
    compressor = null;
    if (p.induction !== "natural") {
      const turbo = p.induction === "turbo",
        x = banks === 1 ? 3.25 : 4.8,
        z = length / 2 - 0.15,
        y = 2;
      const charge = layer(
        group(root, turbo ? "Turbocharger" : "Supercharger", "induction"),
        [2.5, 1.2, 1],
      );
      compressor = group(charge, "Compressor shaft", "induction");
      compressor.position.set(x, y, z + 0.63);
      axial(charge, 0.78, 1.24, mats.cast, x, y, z);
      axial(charge, 0.73, 0.05, mats.black, x, y, z + 0.62);
      mesh(
        charge,
        new THREE.TorusGeometry(0.69, 0.15, 12, 48),
        mats.alloy,
        x,
        y,
        z + 0.62,
      );
      axial(compressor, 0.16, 0.33, mats.chrome, 0, 0, 0.07);
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        const blade = box(
          compressor,
          0.39,
          0.052,
          0.13,
          mats.alloy,
          0.35 * Math.cos(a),
          0.35 * Math.sin(a),
          0.08,
          0.018,
        );
        blade.rotation.z = a + 0.24;
        blade.rotation.x = 0.23;
      }
      if (turbo) {
        mesh(
          charge,
          new THREE.TorusGeometry(0.69, 0.24, 16, 40),
          mats.steel,
          x,
          y,
          z - 0.55,
        );
        tube(
          charge,
          [
            [x, y - 0.6, z - 0.5],
            [x, 0.45, z - 0.45],
            [x - 0.9, -1, z],
            [2.6, -1.3, z + 0.2],
          ],
          0.24,
          mats.steel,
        );
      } else {
        axial(compressor, 0.47, 0.21, mats.black, 0, 0, 0.25);
        for (const sign of [-1, 1])
          tube(
            charge,
            [
              [x, y + sign * 0.45, z + 0.91],
              [x * 0.45, 1 + sign * 0.42, z + 0.92],
              [0, sign * 0.42, z + 0.93],
            ],
            0.056,
            mats.rubber,
          );
      }
      const coreY = airY - 1.37;
      box(charge, 1.42, 1.36, 0.48, mats.steel, x, coreY, z, 0.1);
      for (let i = -5; i <= 5; i++)
        box(charge, 1.35, 0.05, 0.55, mats.alloy, x, coreY + i * 0.105, z);
      tube(
        charge,
        [
          [x, y + 0.58, z],
          [x, coreY - 0.62, z],
        ],
        0.21,
        mats.chrome,
      );
      tube(
        charge,
        [
          [x, coreY + 0.55, z],
          [x - 0.4, airY, z],
          [intakeTop.position.x + 0.76, airY, z],
        ],
        0.21,
        mats.alloy,
      );
      label(charge, turbo ? "Turbocharger" : "Belt supercharger", [
        x + 0.25,
        y,
        z + 0.8,
      ]);
      label(charge, "Charge cooler", [x, coreY, z + 0.3]);
    }
    const timing = layer(group(root, "Timing drive", "valvetrain"), [0, 0, 2]);
    timing.position.z = length / 2 + 0.35;
    layers[layers.length - 1].base.copy(timing.position);
    if (spec.radial) {
      const housing = group(timing, "Timing housing", "valvetrain", true);
      axial(housing, 1.97, 0.49, mats.cast, 0, 0, -0.33);
      axial(housing, 1.78, 0.22, mats.alloy, 0, 0, -0.02);
      axial(housing, 1.18, 0.2, mats.steel, 0, 0, 0.12);
      mesh(
        housing,
        new THREE.TorusGeometry(1.88, 0.054, 10, 64),
        mats.chrome,
        0,
        0,
        -0.072,
      );
      for (let j = 0; j < 2 * banks; j++) {
        const a = (Math.PI * j) / banks;
        axial(
          housing,
          0.083,
          0.21,
          mats.black,
          1.61 * Math.cos(a),
          1.61 * Math.sin(a),
          0.056,
          6,
        );
        axial(
          housing,
          0.051,
          0.22,
          mats.chrome,
          1.61 * Math.cos(a),
          1.61 * Math.sin(a),
          0.064,
          6,
        );
      }
    } else
      for (let j = 0; j < Math.max(2, banks); j++) {
        const beta = bankAngle(spec, j),
          side = banks === 1 ? (j ? 1 : -1) : Math.sign(beta);
        const camX =
            banks === 1 ? side * 0.52 : (deck + 0.92) * Math.sin(radians(beta)),
          camY = (deck + 0.92) * Math.cos(radians(beta));
        const housing = group(timing, "Timing housing", "valvetrain", true);
        const profile = new THREE.Shape();
        profile.moveTo(-side * 0.35, -0.65);
        profile.lineTo(side * 0.8, -0.65);
        profile.lineTo(camX + side * 0.72, camY + 0.2);
        profile.quadraticCurveTo(
          camX,
          camY + 0.95,
          camX - side * 0.72,
          camY + 0.2,
        );
        profile.lineTo(-side * 0.35, 0.4);
        profile.closePath();
        mesh(
          housing,
          new THREE.ExtrudeGeometry(profile, {
            depth: 0.15,
            bevelEnabled: true,
            bevelThickness: 0.045,
            bevelSize: 0.045,
            bevelSegments: 2,
          }),
          mats.alloy,
          0,
          0,
          -0.24,
        );
        for (const [x, y] of [
          [side * 0.5, -0.3],
          [camX - side * 0.52, camY],
          [camX + side * 0.52, camY],
          [camX * 0.55, camY * 0.45],
        ]) {
          axial(housing, 0.07, 0.2, mats.steel, x, y, -0.1, 6);
        }
        const belt = tube(
          timing,
          [
            [0.35, 0, 0],
            [camX + 0.5, camY, 0],
            [camX, camY + 0.5, 0],
            [camX - 0.5, camY, 0],
            [-0.35, 0, 0],
            [0, -0.4, 0],
            [0.35, 0, 0],
          ],
          0.055,
          mats.rubber,
        );
        belt.userData.dynamic = true;
        timingLinks.push(belt);
        const wheel = group(timing, "Cam sprocket", "valvetrain");
        wheel.position.set(camX, camY, 0);
        axial(wheel, 0.47, 0.14, mats.alloy);
        for (let tooth = 0; tooth < 36; tooth++) {
          const a = (tooth * Math.PI) / 18;
          box(
            wheel,
            0.044,
            0.062,
            0.14,
            mats.steel,
            0.488 * Math.sin(a),
            0.488 * Math.cos(a),
          ).rotation.z = -a;
        }
        axial(wheel, 0.16, 0.2, mats.steel);
        for (let j = 0; j < 6; j++) {
          const a = (j * Math.PI) / 3;
          axial(
            wheel,
            0.08,
            0.16,
            mats.black,
            Math.sin(a) * 0.31,
            Math.cos(a) * 0.31,
            0.03,
            12,
          );
        }
        accessories.push({ g: wheel, ratio: 0.5, cam: true });
      }
    const pulley = group(timing, "Crank pulley", "rotating");
    axial(pulley, 0.75, 0.45, mats.black, 0, 0, 0.2);
    axial(pulley, 0.23, 0.53, mats.chrome, 0, 0, 0.2);
    for (let j = 0; j < 6; j++) {
      const a = (j * Math.PI) / 3;
      axial(
        pulley,
        0.06,
        0.48,
        mats.chrome,
        Math.sin(a) * 0.5,
        Math.cos(a) * 0.5,
        0.2,
        6,
      );
    }
    accessories.push({ g: pulley, ratio: 1 });
    const alternator = group(root, "Accessory drive", "accessory");
    alternator.position.set(-2.1, -0.3, length / 2 + 0.35);
    axial(alternator, 0.57, 1.2, mats.alloy);
    for (let j = 0; j < 12; j++) {
      const a = (j * Math.PI) / 6;
      box(
        alternator,
        0.07,
        0.09,
        1.1,
        mats.black,
        Math.sin(a) * 0.54,
        Math.cos(a) * 0.54,
        0,
      );
    }
    const alt = group(alternator, "Alternator pulley", "accessory");
    axial(alt, 0.35, 0.13, mats.black, 0, 0, 0.7);
    accessories.push({ g: alt, ratio: 2 });
    tube(
      root,
      [
        [-2.4, -0.3, length / 2 + 1],
        [-2.1, 0.05, length / 2 + 1],
        [0, 0.7, length / 2 + 1],
        [0.72, 0, length / 2 + 1],
        [0, -0.72, length / 2 + 1],
        [-2.1, -0.65, length / 2 + 1],
        [-2.4, -0.3, length / 2 + 1],
      ],
      0.045,
      mats.rubber,
    );
    if (p.model !== "T2") label(timing, "Timing drive", [0, 1.5, 0.4]);
    else {
      root.traverse((o) => {
        if (
          ["Valve", "Camshafts", "Cam cover", "Timing drive"].includes(o.name)
        )
          o.visible = false;
      });
      for (const side of [-1, 1])
        box(
          root,
          0.34,
          0.45,
          0.52,
          side === 1 ? mats.steel : mats.gold,
          side * bore,
          base + 0.74,
          0,
        );
    }
    if (spec.radial) {
      for (const item of layers) {
        if (item.g === bed || item.g === sump) item.base.y -= 5;
        if (item.g === intakeTop) item.offset.set(0, 0, -3.4);
      }
    }
    tagParts();
  }
  function tagParts() {
    batchFasteners();
    meshList = batchRigid(meshList);
    for (const o of meshList) {
      if (!o.name && !o.userData.ownedMaterial && !o.userData.dynamic) {
        o.updateMatrix();
        o.matrixAutoUpdate = false;
      }
      o.userData.part = partName(o);
      o.userData.partId = [
        "Piston",
        "Injector",
        "Connecting rod",
        "Valve",
        "Spark plug",
      ].includes(o.userData.part)
        ? metadata(o, "cylinder")
        : 0;
    }
    applyAppearance();
  }
  function metadata(object, key) {
    for (let o = object; o && o !== root; o = o.parent) {
      if (o.userData[key] !== undefined) return o.userData[key];
    }
    return undefined;
  }
  const enclosedParts = new Set([
    "Piston",
    "Connecting rod",
    "Valve",
    "Camshaft",
  ]);
  function applyAppearance() {
    // Opaque closed assemblies conceal the reciprocating parts.
    const closed =
      view === "assembled" &&
      system === "all" &&
      !isolate &&
      !removed.size &&
      !labelsOn &&
      explosion < 0.001;

    for (const m of mechanisms) {
      m.moving.visible = !closed && !roadMode;
      if (closed) m.spark.visible = false;
    }
    ghost.opacity =
      system === "pressure" || system === "stress" || system === "damage"
        ? 0.012
        : system === "temperature"
          ? 0.025
          : system === "cooling"
            ? 0.045
            : 0.09;
    for (const m of meshList) {
      const original = m.userData.original,
        outer = metadata(m, "outer"),
        category = metadata(m, "category"),
        focus =
          system === "all" ||
          category === system ||
          category === "stand" ||
          (system === "combustion" &&
            ["ignition", "rotating", "valvetrain"].includes(category));
      const removedPart = removed.has(
        m.userData.part + ":" + (m.userData.partId || 0),
      );
      m.visible =
        !removedPart &&
        (!isolate || included(m)) &&
        !(closed && enclosedParts.has(m.userData.part));
      if (!m.visible) continue;
      m.castShadow = true;
      if (isolate) {
        m.material = original;
      } else if (
        system === "temperature" ||
        system === "pressure" ||
        system === "stress" ||
        system === "damage"
      ) {
        const name = m.userData.part;
        const thermalNode = {
          Piston: "piston",
          "Cylinder block": "wall",
          "Cylinder head": "head",
          "Cam cover": "head",
          "Oil sump": "oil",
          "Connecting rod": "bearing",
          Crankshaft: "bearing",
          Camshaft: "head",
          Valve: "head",
        }[name];
        if (
          (system === "temperature" && thermalNode && name !== "Cam cover") ||
          (system === "pressure" && name === "Piston") ||
          (system === "stress" && name === "Connecting rod") ||
          (system === "damage" &&
            [
              "Crankshaft",
              "Eccentric shaft",
              "Rotor",
              "Rotor housing",
              "Piston",
              "Valve",
              "Connecting rod",
              "Timing drive",
              "Cylinder head",
            ].includes(name))
        ) {
          if (!m.userData.mapMat)
            m.userData.mapMat = new THREE.MeshBasicMaterial({
              toneMapped: false,
            });
          m.userData.node = thermalNode;
          m.material = m.userData.mapMat;
        } else m.material = ghost;
        m.castShadow = false;
      } else if (view === "wireframe") {
        if (!wires.has(original))
          wires.set(
            original,
            new THREE.MeshBasicMaterial({
              color: original.color,
              wireframe: true,
              transparent: true,
              opacity: 0.45,
            }),
          );
        m.material = wires.get(original);
      } else if (
        (view === "xray" && outer) ||
        (["combustion", "lubrication"].includes(system) && outer) ||
        !focus
      ) {
        m.material = ghost;
        m.castShadow = false;
      } else if (view === "cutaway" && outer) {
        if (!clipped.has(original)) {
          const mat = original.clone();
          mat.clippingPlanes = [cutPlane];
          mat.clipShadows = true;
          mat.side = THREE.DoubleSide;
          clipped.set(original, mat);
        }
        m.material = clipped.get(original);
      } else m.material = original;
    }
    for (const label of labelObjects) label.visible = !isolate && labelsOn;
  }
  let profileCallback, savedQuality;
  let needsFrame = true,
    trackedPart,
    rig,
    roadMode,
    roadView;
  const pin = V(),
    wrist = V(),
    axis = V(),
    lastPosition = V(),
    shift = V();
  function interior(visible) {
    root.traverse((o) => {
      if (
        o.isGroup &&
        (["Engine stand", "Crank throw", "Valve", "Camshafts"].includes(
          o.name,
        ) ||
          /^Cylinder [0-9]+$/.test(o.name))
      )
        o.visible = visible;
    });
  }
  function pose() {
    needsFrame = true;
    if (!current) return;
    floor.position.y = roadMode
      ? roadView === "Exploded"
        ? -3.5
        : -0.01
      : (layout(current.config).radial ? -9.3 : -4.3) - 3 * explosion;
    floorShadow.position.y = floor.position.y + 0.01;
    oilEffects?.update(
      current,
      !isolate &&
        (!rotary || system === "lubrication") &&
        (system === "lubrication" ||
          (system === "all" && (view === "xray" || view === "cutaway"))),
      explosion,
    );
    circuits?.update(current, isolate ? "" : system);
    // Open a section of the chain path when the drive has fractured.
    for (const link of timingLinks)
      link.geometry.setDrawRange(
        current.condition.chain >= 1 ? 6 * 10 * 5 : 0,
        Infinity,
      );
    if (
      system === "temperature" ||
      system === "pressure" ||
      system === "stress" ||
      system === "damage"
    ) {
      const colors = {};
      for (const o of meshList) {
        if (
          !o.visible ||
          !o.userData.mapMat ||
          o.material !== o.userData.mapMat
        )
          continue;
        if (system === "damage") {
          const id = o.userData.part + ":" + (o.userData.partId || 0);
          colors[id] ??= colorScale(current.partCondition[id] ?? 0, 1);
          o.material.color.copy(colors[id]);
          continue;
        }
        const key =
          system === "temperature" ? o.userData.node : o.userData.partId;
        colors[key] ??=
          system === "temperature"
            ? colorScale(current.thermal[key] - 273.15, 250)
            : system === "stress"
              ? colorScale(
                  Math.abs(current.assembly.cylinders[key - 1].rodMPa),
                  250,
                )
              : colorScale(
                  current.assembly.cylinders[key - 1].pressure / 1e5,
                  80,
                );
        o.material.color.copy(colors[key]);
      }
    }
    for (const item of layers)
      item.g.position.copy(item.base).addScaledVector(item.offset, explosion);
    rotary?.(current, system, view, isolate, explosion);
    for (const m of mechanisms) {
      if (!m.moving.visible) continue;
      const c = current.assembly.cylinders[m.id - 1];
      m.piston.position.y = c.loadedPistonY * SCALE;
      const from = pin.set(c.pinX * SCALE, c.pinY * SCALE, 0),
        to = wrist.set(0, c.loadedPistonY * SCALE, 0);
      m.rod.position.copy(from).add(to).multiplyScalar(0.5);
      const rodAxis = axis.subVectors(to, from);
      m.rod.scale.y = rodAxis.length() - 0.44;
      m.rod.position.addScaledVector(rodAxis.normalize(), 0.05);
      m.rod.quaternion.setFromUnitVectors(up, rodAxis);
      m.big.position.copy(from);
      m.small.position.copy(to);
      const crown = c.loadedPistonY * SCALE + m.crownOffset,
        height = Math.max(0.015, m.deck - crown);
      m.gas.position.y = (m.deck + crown) / 2;
      m.gas.scale.y = height;
      const processVisible =
        !isolate &&
        ![
          "cooling",
          "lubrication",
          "temperature",
          "pressure",
          "stress",
          "damage",
        ].includes(system) &&
        (["combustion", "ignition", "induction"].includes(system) ||
          view !== "assembled");
      m.effects.update(
        c,
        current.metrics.peakHeatRelease,
        processVisible &&
          (system !== "combustion" || m.id === inspectedCylinder),
        system === "combustion",
        !removed.has("Spark plug:" + m.id),
      );
      m.lip.visible = processVisible;
      m.gas.visible = processVisible || (!isolate && system === "pressure");
      m.gas.renderOrder = system === "pressure" ? 4 : 0;
      m.gas.userData.original.toneMapped = false;
      m.gas.userData.original.color.setHex(
        c.burning ? 0xff983f : c.stroke === "Intake" ? 0x59bbce : 0xc9c6b8,
      );
      m.gas.userData.original.opacity = c.burning
        ? 0.05
        : Math.min(0.22, 0.04 + c.pressure / 2e7);
      if (system === "pressure") {
        m.gas.material = m.gas.userData.original;
        m.gas.material.color.copy(colorScale(c.pressure / 1e5, 80));
        m.gas.material.opacity = 0.84;
      }
      for (const valve of m.valves) {
        const travel = (valve.intake ? c.intakeLift : c.exhaustLift) * SCALE;
        valve.g.position.y = valve.base - travel;
        valve.spring.scale.y = Math.max(0.1, 1 - travel / 0.38);
      }
      m.spark.visible =
        !removed.has("Spark plug:" + m.id) &&
        c.spark &&
        processVisible &&
        (system !== "combustion" || inspectedCylinder === m.id);
    }
    for (let i = 0; i < throws.length; i++) {
      const cylinder = current.assembly.cylinders[i];
      throws[i].rotation.z = -radians(cylinder.pinAngle) - cylinder.twist;
      throws[i].position.y = -cylinder.shaftFlex * SCALE;
    }
    for (const cam of cams)
      cam.rotation.z = -radians(
        current.camAngle +
          current.config.timingSlip / 2 +
          (cam.userData.intake
            ? current.systems.intakeAdvance
            : current.systems.exhaustAdvance) /
            2,
      );
    // Effective mount deflection from the simulated alternating torque.
    root.rotation.z = current.mountAngle ?? 0;
    if (compressor) compressor.rotation.z = -current.systems.rotorAngle;
    for (const a of accessories)
      a.g.rotation.z = -radians(
        current.angle * a.ratio + (a.cam ? current.config.timingSlip / 2 : 0),
      );
    if (isolate && trackedPart) {
      trackedPart.getWorldPosition(shift).sub(lastPosition);
      lastPosition.add(shift);
      orbit.target.add(shift);
      camera.position.add(shift);
    }
  }
  function isRendered(o) {
    for (let member = o; member; member = member.parent)
      if (!member.visible) return false;
    return true;
  }
  function framePart() {
    const m = mechanisms.find((item) => item.id === inspectedCylinder);
    trackedPart =
      part === "Piston"
        ? m?.piston
        : part === "Connecting rod"
          ? m?.rod
          : undefined;
    trackedPart?.getWorldPosition(lastPosition);
    root.updateMatrixWorld(true);
    const bounds = new THREE.Box3();
    for (const o of meshList)
      if (included(o) && isRendered(o)) bounds.expandByObject(o);
    if (bounds.isEmpty()) return;
    bounds.getCenter(orbit.target);
    const span = bounds.getSize(V()).length();
    orbit.minDistance = 0.4;
    camera.position
      .copy(orbit.target)
      .addScaledVector(
        trackedPart
          ? V(0.55, 0.5, 1)
              .normalize()
              .applyQuaternion(
                m.moving.getWorldQuaternion(new THREE.Quaternion()),
              )
          : V(1, 0.55, 1).normalize(),
        Math.max(0.95, span * 1.98) * Math.max(1, 1 / camera.aspect),
      );
    orbit.update();
    needsFrame = true;
  }
  function setCamera(preset = "hero") {
    orbit.minDistance = 12;
    const factor =
        (rotary && !roadMode
          ? 0.54 + 0.08 * (current?.assembly.rotors.length ?? 1)
          : current && layout(current.config).radial
            ? 1.16
            : 1) *
        (camera.aspect < 1 ? 1.55 : camera.aspect < 1.35 ? 1.2 : 1) *
        (view === "exploded"
          ? rotary
            ? 1.24 + 0.225 * (current.assembly.rotors.length - 1)
            : 1.24
          : 1),
      positions = {
        hero: [23, 14, 25],
        front: [0, 7, 35],
        side: [37, 8, 0],
        top: [0, 38, 0.01],
        rear: [0, 9, -35],
      };
    camera.position
      .fromArray(positions[preset] || positions.hero)
      .multiplyScalar(factor);
    orbit.target.set(
      0,
      current && layout(current.config).radial
        ? -0.35
        : rotary
          ? 0.25
          : view === "exploded"
            ? 1.8
            : system === "lubrication"
              ? -0.8
              : system === "cooling"
                ? -0.45
                : 1.5,
      rotary && view === "exploded" ? 1.7 : 0,
    );
    orbit.update();
  }
  function shapeKey(p) {
    return [
      p.delivery,
      p.induction,
      p.model,
      p.bore,
      p.stroke,
      p.rod,
      p.compression,
      p.lift,
    ].join("/");
  }
  build(defaults);
  geometryKey = shapeKey(defaults);
  function framing(aspect) {
    if (roadMode === "vehicle") return Math.max(1, 1.03 / aspect);
    if (roadMode) return Math.max(1, 1.45 / aspect);
    return aspect < 1 ? 1.55 : aspect < 1.35 ? 1.2 : 1;
  }
  function resize() {
    needsFrame = true;
    const { width, height } = container.getBoundingClientRect();
    const oldFactor = framing(camera.aspect);
    renderer.setSize(width, height);
    labelsRenderer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const newFactor = framing(camera.aspect);
    camera.position
      .sub(orbit.target)
      .multiplyScalar(newFactor / oldFactor)
      .add(orbit.target);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();
  setCamera();
  let previous = performance.now();
  orbit.addEventListener("change", () => {
    needsFrame = true;
  });
  renderer.setAnimationLoop((now) => {
    const dt = Math.min((now - previous) / 1000, 0.05);
    previous = now;
    if (studio?.dataset.lab === "analysis" || studio?.dataset.lab === "dyno")
      return;
    if (Math.abs(desiredExplosion - explosion) > 0.001) {
      explosion += (desiredExplosion - explosion) * (1 - Math.exp(-dt * 7));
      if (Math.abs(desiredExplosion - explosion) <= 0.001) {
        explosion = desiredExplosion;
        applyAppearance();
      }
      pose();
    }
    orbit.update();
    if (!needsFrame) return;
    needsFrame = false;
    const fps = budget.sample(now);
    if (renderer.getPixelRatio() !== budget.ratio)
      renderer.setPixelRatio(budget.ratio);
    const economical =
      budget.mode === "performance" ||
      (budget.mode === "auto" && budget.ratio < 0.95);
    const microVisible =
      !economical ||
      isolate ||
      explosion > 0.01 ||
      camera.position.distanceTo(orbit.target) < 20;
    for (const layer of detailLayers) layer.visible = microVisible;
    if (economical !== coarseSprings) {
      coarseSprings = economical;
      for (const m of mechanisms)
        for (const { pair } of m.valves)
          pair.geometry = economical
            ? pair.userData.coarse
            : pair.userData.detail;
    }
    // A road shadow depends on the vehicle pose, not camera orbit or wheel spin.
    const roadShadow = roadMode && roadView !== "Cockpit";
    const distant =
      roadMode === "vehicle" && camera.position.distanceTo(orbit.target) > 28;
    if (
      now - lastShadow >=
        (economical
          ? 80
          : roadShadow
            ? distant
              ? 67
              : 40
            : budget.mode === "quality"
              ? 0
              : 32) ||
      !(roadMode || current?.running)
    ) {
      renderer.shadowMap.needsUpdate = true;
      lastShadow = now;
    }
    const gpuMs = profileCallback ? gpu.begin(roadView) : undefined;
    const mirrorCalls =
      roadView === "Cockpit" ? rig.mirror(renderer, scene, rig.world, now) : 0;
    renderer.render(scene, camera);
    gpu.end();
    renderer.info.render.calls += mirrorCalls;
    profileCallback?.(
      now,
      renderer.info,
      renderer.domElement.width,
      renderer.domElement.height,
      gpuMs,
    );
    if (qualityReadout && fps !== undefined)
      qualityReadout.textContent = `${Math.round(fps)} fps · ${budget.ratio.toFixed(2)}× · ${renderer.info.render.calls} draws`;
    const showLabels = labelsOn && !roadMode && !isolate;
    labelsRenderer.domElement.hidden = !showLabels;
    if (showLabels) {
      labelsRenderer.render(scene, camera);
      arrangeLabels();
    }
  });
  let down;
  renderer.domElement.addEventListener("pointerdown", (e) => {
    down = [e.clientX, e.clientY];
  });
  renderer.domElement.addEventListener("pointerup", (e) => {
    if (roadMode || e.button !== 0) return;
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5)
      return;
    const rect = renderer.domElement.getBoundingClientRect();
    // A view change can be followed by a click before the next WebGL frame.
    camera.updateMatrixWorld();
    raycaster.setFromCamera(
      new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        (-(e.clientY - rect.top) / rect.height) * 2 + 1,
      ),
      camera,
    );
    for (const hit of raycaster.intersectObjects(root.children, true)) {
      if (
        !isRendered(hit.object) ||
        !hit.object.userData.part ||
        hit.object.material === ghost ||
        hit.object.material.clippingPlanes?.some(
          (plane) => plane.distanceToPoint(hit.point) < 0,
        )
      )
        continue;
      if (ruler.active) {
        if (waitForPause) return;
        ruler.pick(hit.point, explosion > 0);
        needsFrame = true;
        return;
      }
      const id =
        pickedCylinder(hit.object, hit.faceIndex) ??
        metadata(hit.object, "cylinder");
      onSelect(id || inspectedCylinder, hit.object.userData.part);
      break;
    }
  });
  return {
    measure(report) {
      needsFrame = true;
      if (report) {
        if (explosion !== desiredExplosion) {
          explosion = desiredExplosion;
          applyAppearance();
          pose();
        }
        waitForPause = Boolean(current?.running);
        ruler.start(report);
      } else ruler.clear();
    },
    profileFrames(fn) {
      gpu.reset();
      profileCallback = fn;
      if (fn) {
        savedQuality = budget.mode;
        budget.set("quality");
        budget.ratio = 1;
      } else budget.set(savedQuality);
      needsFrame = true;
    },
    bindQuality(select, stats) {
      qualityReadout = stats;
      select.onchange = () => {
        budget.set(select.value);
        needsFrame = true;
        lastShadow = -Infinity;
        stats.textContent = `${budget.ratio.toFixed(2)}× resolution`;
      };
    },
    road(s, mode, resetCamera = false) {
      if (!mode) {
        if (!roadMode) return;
        scene.add(root);
        floor.visible = floorShadow.visible = true;
        root.visible = true;
        root.scale.setScalar(1);
        root.position.set(0, 0, 0);
        interior(true);
        rig.world.visible = false;
        roadMode = null;
        roadView = null;
        orbit.enabled = true;
        camera.fov = 36;
        camera.updateProjectionMatrix();
        scene.fog.near = 65;
        scene.fog.far = 140;
        scene.background.setHex(0x090b0d);
        scene.fog.color.copy(scene.background);
        orbit.maxDistance = 70;
        setCamera();
        pose();
        return;
      }
      const nextView =
        mode === "drivetrain"
          ? s.pulleys
            ? "Variator"
            : "Drivetrain"
          : s.p.view;
      const changed = roadMode !== mode || roadView !== nextView;
      if (changed || resetCamera) lastShadow = -Infinity;
      roadView = nextView;
      roadMode = mode;
      rig ??= roadScene(scene);
      rig.world.visible = true;
      explosion = desiredExplosion = 0;
      const exterior =
        mode === "vehicle" &&
        ["Body", "Chase", "Cockpit"].includes(nextView) &&
        !(nextView === "Body" && s.panels?.bonnet.angle > 0.015);
      // Hidden engine assemblies do not need piston, valve or fluid transforms.
      const showEngine =
        !exterior &&
        s.p.propulsion !== "Electric" &&
        (mode === "drivetrain" || s.p.architecture !== "Motorcycle");
      if (showEngine || changed) this.update(s.engine);
      else needsFrame = true;
      if (root.parent !== rig.body) {
        rig.body.add(root);
        root.scale.setScalar(0.05);
        root.position.set(0, 0.42, 0.88 + layout(s.engine.config).rows * 0.058);
        interior(false);
      }
      const detail = mode === "drivetrain";
      root.visible = showEngine;
      root.position.y = 0.42 + (!detail && s.p.view === "Exploded" ? 0.38 : 0);
      rig.update(s, detail);
      const cockpit = roadView === "Cockpit",
        chase = roadView === "Chase";
      const outside = s.p.course !== "Bench" && !detail;
      floor.visible = floorShadow.visible = !outside;
      rig.world.rotation.set(
        outside ? -Math.atan(s.courseState.forward) : 0,
        0,
        outside ? Math.atan(s.courseState.left) : 0,
      );
      if (camera.far !== (outside ? 1400 : 250)) {
        camera.far = outside ? 1400 : 250;
        camera.updateProjectionMatrix();
      }
      scene.background.setHex(outside ? 0x293849 : 0x090b0d);
      scene.fog.color.copy(scene.background);
      scene.fog.near = outside ? 62 : 65;
      scene.fog.far = outside ? (s.p.weather === "storm" ? 230 : 560) : 140;
      if (changed || resetCamera) {
        camera.fov = cockpit ? 68 : chase ? 48 : 36;
        camera.far = outside ? 1400 : 250;
        camera.updateProjectionMatrix();
        orbit.enabled = !(chase || cockpit);
      }
      if (cockpit || chase) {
        orbit.minDistance = 0.1;
        orbit.maxDistance = 150;
        const eye = cockpit
          ? (s.p.architecture === "Motorcycle"
              ? V(s.riderOffset, 1.48, 0.08)
              : V(0.33, 1.118, -0.18)
            )
              .applyQuaternion(rig.body.quaternion)
              .add(rig.body.position)
          : V(0, 2.47, -7.8);
        eye.applyQuaternion(rig.world.quaternion);
        camera.position.copy(eye).multiplyScalar(6.5);
        orbit.target
          .copy(eye)
          .add(
            V(0, cockpit ? -1.55 + s.pitch * 10 : -3.24, 12).applyQuaternion(
              rig.world.quaternion,
            ),
          )
          .multiplyScalar(6.5);
        orbit.update();
      } else if (changed || resetCamera) {
        orbit.minDistance = 4;
        orbit.maxDistance = 100;
        orbit.target.set(0, detail ? 2.05 : 1.1, detail ? 1 : 0);
        const offset = detail
          ? V(16.5, 11, -10)
          : s.p.architecture === "Motorcycle"
            ? V(19.5, 11, 15.5)
            : V(31, 24, 35);
        if (!detail && s.p.architecture === "Motorcycle") orbit.target.y = 3.95;
        if (roadView === "Variator") {
          orbit.target.set(0.55, 2.73, 2.01);
          offset.set(2.2, 4.6, -5.4);
        }
        camera.position
          .copy(orbit.target)
          .addScaledVector(offset, framing(camera.aspect));
        orbit.update();
      }
    },
    update(state) {
      if (ruler.active) {
        if (waitForPause) waitForPause = state.running;
        else if (
          state.running ||
          state.angle !== current?.angle ||
          state.workshop.removed.join() !== current?.workshop.removed.join()
        )
          ruler.clear();
      }
      current = state;
      const keys = state.workshop?.removed ?? [];
      if (keys.length !== removed.size || keys.some((k) => !removed.has(k))) {
        removed.clear();
        keys.forEach((k) => removed.add(k));
        applyAppearance();
      }
      const p = state.config,
        k = shapeKey(p);
      if (k !== geometryKey) {
        geometryKey = k;
        const hadRotor = Boolean(rotary);
        build(p);
        if ((hadRotor || layout(p).radial) && !rotary && !roadMode) setCamera();
        trackedPart = undefined;
        pose();
        if (isolate) framePart();
        return;
      }
      pose();
    },
    setView(value) {
      ruler.clear();
      view = value;
      desiredExplosion = value === "exploded" ? spread : 0;
      applyAppearance();
      setCamera("hero");
      pose();
    },
    section(axis, offset) {
      ruler.clear();
      cutPlane.normal.set(
        axis === "x" ? -1 : 0,
        axis === "y" ? -1 : 0,
        axis === "z" ? -1 : 0,
      );
      cutPlane.constant = offset;
      needsFrame = true;
    },
    spread(value) {
      ruler.clear();
      spread = value;
      if (view === "exploded") desiredExplosion = value;
    },
    inspect(name, solo) {
      ruler.clear();
      const wasSolo = isolate;
      part = name;
      isolate = solo;
      applyAppearance();
      pose();
      if (solo) framePart();
      else if (wasSolo) setCamera();
    },
    isRemoved() {
      return (
        removed.has(part + ":" + inspectedCylinder) || removed.has(part + ":0")
      );
    },
    togglePart() {
      const members = meshList.filter(included);
      const keys = new Set(
        members.map((o) => part + ":" + (o.userData.partId || 0)),
      );
      const remove = members.some(
        (o) => !removed.has(part + ":" + (o.userData.partId || 0)),
      );
      for (const key of keys)
        if (remove) removed.add(key);
        else removed.delete(key);
      applyAppearance();
      pose();
      return remove;
    },
    restore() {
      removed.clear();
      isolate = false;
      applyAppearance();
      pose();
    },
    setSystem(value) {
      system = value;
      applyAppearance();
      pose();
    },
    setLabels(value) {
      labelsOn = value;
      applyAppearance();
      pose();
    },
    selectCylinder(id) {
      ruler.clear();
      inspectedCylinder = id;
      if (isolate) {
        applyAppearance();
        pose();
        framePart();
        return;
      }
      if (system === "combustion") this.focusCylinder(id);
      else pose();
    },
    focusCylinder(id) {
      if (rotary) {
        setCamera("front");
        return;
      }
      const m = mechanisms.find((x) => x.id === id);
      if (!m) return;
      ruler.clear();
      inspectedCylinder = id;
      pose();
      root.updateMatrixWorld(true);
      const target = m.moving.localToWorld(V(0, m.deck - 0.25, 0));
      orbit.target.copy(target);
      camera.position
        .copy(target)
        .add(V(id <= layout(current.config).rows ? -11 : 11, 2, 5));
      orbit.update();
    },
    setCamera,
    dispose() {
      observer.disconnect();
      renderer.setAnimationLoop(null);
      ruler.dispose();
      orbit.dispose();
      disposeRoot();
      rig?.dispose();
      for (const m of Object.values(mats)) m.dispose();
      for (const m of [...clipped.values(), ...wires.values()]) m.dispose();
      ghost.dispose();
      disposeMaps();
      weave.dispose();
      badge.dispose();
      environmentTarget.dispose();
      gpu.reset();
      floorMap.dispose();
      floor.geometry.dispose();
      floor.material.dispose();
      floorShadow.geometry.dispose();
      floorShadow.material.dispose();
      renderer.dispose();
      labelsRenderer.domElement.remove();
    },
  };
}
