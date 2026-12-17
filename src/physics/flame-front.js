// Spherical equivalent front centred at the chamber roof. Integrate the
// circular sections clipped by the bore, roof and instantaneous crown.
export function frontVolume(radius, boreRadius, height) {
  const h = Math.min(height, radius);
  const flat = Math.min(
    h,
    Math.sqrt(Math.max(0, radius ** 2 - boreRadius ** 2)),
  );
  return (
    Math.PI *
    (flat * boreRadius ** 2 +
      radius ** 2 * (h - flat) -
      (h ** 3 - flat ** 3) / 3)
  );
}
export function frontGeometry(volume, boreRadius, height) {
  const target = Math.max(
    0,
    Math.min(volume, Math.PI * boreRadius ** 2 * height),
  );
  const kernel = Math.cbrt((1.5 * target) / Math.PI);
  let r =
    kernel <= height
      ? kernel
      : Math.sqrt(target / (Math.PI * height) + height ** 2 / 3);
  if (r > boreRadius) {
    let lo = boreRadius,
      hi = Math.hypot(boreRadius, height);
    for (let i = 0; i < 20; i++) {
      const mid = (lo + hi) * 0.5;
      if (frontVolume(mid, boreRadius, height) < target) lo = mid;
      else hi = mid;
    }
    r = (lo + hi) / 2;
  }
  return {
    flameExtent: r,
    flameRadius: Math.min(r, boreRadius),
    flameDepth: Math.min(r, height),
  };
}
