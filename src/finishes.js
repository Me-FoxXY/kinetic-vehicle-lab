import * as T from "three";

// Tileable procedural surface grain. Reuse each map across the assembly.
export function surfaceMaps(mats) {
  let seed = 123456;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  function grain(repeat, brushed = false) {
    const pixels = new Uint8Array(128 * 128 * 4);
    for (let y = 0; y < 128; y++) {
      const line = random();
      for (let x = 0; x < 128; x++) {
        const v = brushed ? 0.78 * line + 0.22 * random() : random();
        pixels.set(
          [150 + 105 * v, 150 + 105 * v, 150 + 105 * v, 255],
          4 * (128 * y + x),
        );
      }
    }
    const map = new T.DataTexture(pixels, 128, 128);
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.repeat.set(repeat, repeat);
    map.generateMipmaps = true;
    map.minFilter = T.LinearMipmapLinearFilter;
    map.magFilter = T.LinearFilter;
    map.needsUpdate = true;
    return map;
  }
  const rough = grain(4),
    brush = grain(2, true);
  Object.assign(mats.cast, {
    bumpMap: rough,
    bumpScale: 0.018,
    roughnessMap: rough,
    roughness: 0.78,
  });
  Object.assign(mats.rubber, {
    bumpMap: rough,
    bumpScale: 0.007,
    roughnessMap: rough,
    roughness: 0.96,
  });
  Object.assign(mats.alloy, { roughnessMap: brush, roughness: 0.46 });
  Object.assign(mats.steel, { roughnessMap: brush, roughness: 0.36 });
  return () => {
    rough.dispose();
    brush.dispose();
  };
}

// A bevelled hex head with a recessed socket, modelled about local Y.
export function fastenerGeometry() {
  const profile = [
    [0, -0.04],
    [0.09, -0.04],
    [0.09, -0.023],
    [0.075, -0.021],
    [0.075, 0.03],
    [0.065, 0.04],
    [0.04, 0.04],
    [0.033, 0.032],
    [0.033, 0.006],
    [0, 0.006],
  ];
  const lathe = new T.LatheGeometry(
    profile.map(([r, y]) => new T.Vector2(r, y)),
    6,
  );
  const geo = lathe.toNonIndexed();
  lathe.dispose();
  geo.computeVertexNormals();
  return geo;
}
