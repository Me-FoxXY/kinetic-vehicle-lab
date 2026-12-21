// Humidity displaces dry air. Retain the historical 20 °C road density
// at sea level so older dry tests are directly comparable.
export function vapourKPa(tempC, relative = 0) {
  return 0.006108 * relative * Math.exp((17.27 * tempC) / (tempC + 237.3));
}
export function environment(p, seaLevel = 101.325) {
  const pressure = Math.max(
    70,
    seaLevel * (1 - 2.25577e-5 * (p.altitude ?? 0)) ** 5.25588,
  );
  const vapour = vapourKPa(p.air, p.roadHumidity);
  return {
    pressure,
    density:
      (1.225 * (293.15 / (p.air + 273.15)) * (pressure - 0.378 * vapour)) /
      101.325,
  };
}
