// Shaft-angle spectrum. Precompute one period of sine and cosine per
// supported sample length. Amplitudes are single-sided peak N m.
const bases = new Map();
export function orders(signal, period, rpm, count = 18) {
  const n = signal.length;
  if (!bases.has(n))
    bases.set(
      n,
      Array.from({ length: n }, (_, i) => [
        Math.cos((2 * Math.PI * i) / n),
        Math.sin((2 * Math.PI * i) / n),
      ]),
    );
  const base = bases.get(n);
  const rows = [];
  for (
    let harmonic = 1;
    harmonic <= Math.min(count, Math.floor((n - 1) / 2));
    harmonic++
  ) {
    let real = 0,
      imag = 0;
    for (let i = 0; i < n; i++) {
      const v = signal[i],
        b = base[(i * harmonic) % n];
      real += v * b[0];
      imag -= v * b[1];
    }
    const amplitude = (2 * Math.hypot(real, imag)) / n;
    const order = (harmonic * 360) / period,
      hz = (order * rpm) / 60,
      w = 2 * Math.PI * hz;
    const roll = amplitude / Math.hypot(18000 - 4 * w * w, 165 * w);
    rows.push({ order, hz, amplitude, roll });
  }
  return rows.sort((a, b) => b.amplitude - a.amplitude);
}
