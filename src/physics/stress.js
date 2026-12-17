// Reference shank section in mm². Positive axial stress denotes compression.
// Piston displacement and acceleration are positive towards the crank.
export const rodArea = 200;
export function rodStress(cycle, sample) {
  const { g, ambient, p } = cycle;
  if (g.rotary) return null;
  const pistonForce =
    (sample.pressure - ambient) * g.area -
    (p.recipMass / 1000) * sample.acceleration;
  const cosBeta = Math.sqrt(1 - (sample.crankX / g.l) ** 2);
  return pistonForce / (cosBeta * rodArea);
}
export function peakStress(maps) {
  if (maps[0].g.rotary) return null;
  let peak = 0;
  for (const c of new Set(maps))
    for (const sample of c.samples)
      peak = Math.max(peak, Math.abs(rodStress(c, sample)));
  return peak;
}
