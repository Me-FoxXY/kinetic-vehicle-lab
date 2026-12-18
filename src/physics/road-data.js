// Compact, independent copies of the road logger's channels for local storage.
export const channels = {
  speed_kmh: "Speed · km/h",
  ay_m_s2: "Lateral · m/s²",
  ax_m_s2: "Longitudinal · m/s²",
  yaw_rate_deg_s: "Yaw rate · °/s",
  energy_Wh: "Net input · Wh",
  ...Object.fromEntries(
    ["FL", "FR", "RL", "RR"].map((k) => [k + "_rpm", k + " wheel · rpm"]),
  ),
  oil_gear_C: "Gearbox oil · °C",
  diff_C: "Differential · °C",
  drive_loss_W: "Drive loss · W",
};
export const keys = ["time_s", "distance_m", ...Object.keys(channels)];
export function captureRun(rows, entry, t) {
  if (t && (!t.complete || t.timeout || t.interrupted))
    throw Error("Only completed, uninterrupted tests can be saved.");
  if (rows.length < 2 || rows[0].time_s !== 0)
    throw Error(
      "Start a fresh run and record at least two samples within the log window.",
    );
  const data = rows.map((row) => keys.map((key) => +row[key].toFixed(6)));
  if (!data.every((r) => r.every(Number.isFinite)))
    throw Error("Run includes an invalid channel.");
  const last = data.at(-1);
  const position = Object.fromEntries(keys.map((k, i) => [k, i]));
  const stop = t && ["Brake", "Split"].includes(t.type) ? t.distance : null;
  return {
    type: t?.type ?? "Drive",
    entry,
    trial: t ? { ...t, entry: undefined } : null,
    data,
    summary: {
      time: last[position.time_s],
      distance: last[position.distance_m],
      stop,
      speed: last[position.speed_kmh],
      lateral: Math.max(...data.map((row) => Math.abs(row[position.ay_m_s2]))),
      energy: last[position.energy_Wh],
    },
  };
}

const units = {
  time_s: ["time_s", 1],
  time_ms: ["time_s", 0.001],
  speed_kmh: ["speed_kmh", 1],
  speed_m_s: ["speed_kmh", 3.6],
  yaw_rate_deg_s: ["yaw_rate_deg_s", 1],
  yaw_rate_rad_s: ["yaw_rate_deg_s", 180 / Math.PI],
  ax_m_s2: ["ax_m_s2", 1],
  ay_m_s2: ["ay_m_s2", 1],
  ax_g: ["ax_m_s2", 9.80665],
  ay_g: ["ay_m_s2", 9.80665],
};
for (const wheel of ["FL", "FR", "RL", "RR"]) {
  units[wheel + "_rpm"] = [wheel + "_rpm", 1];
  units[wheel + "_rad_s"] = [wheel + "_rpm", 30 / Math.PI];
}
export function sensorCSV(text) {
  if (text.length > 1048576) throw Error("Maximum file size is 1 MiB.");
  const [head, ...lines] = text.trim().split(/\r?\n/);
  const fields = head.split(",").map((s) => s.trim());
  if (lines.length < 3 || lines.length > 20000)
    throw Error("Provide 3 to 20,000 sensor samples.");
  const cols = fields.map((f) => {
    if (!Object.hasOwn(units, f))
      throw Error("Unknown channel or unit: " + f.slice(0, 40));
    return units[f];
  });
  const names = cols.map((c) => c[0]);
  if (
    names[0] !== "time_s" ||
    names.length < 2 ||
    new Set(names).size !== names.length
  )
    throw Error("Start with time_s or time_ms, then distinct channels.");
  let prev = -Infinity;
  const data = lines.map((line, i) => {
    const values = line.split(",").map((s) => s.trim());
    if (
      values.length !== cols.length ||
      values.some((v) => !/^[-+]?(?:\d+\.?\d*|\.\d+)(?:[Ee][-+]?\d+)?$/.test(v))
    )
      throw Error("Missing or invalid sample at line " + (i + 2));
    const row = values.map((v, j) => Number(v) * cols[j][1]);
    if (
      !row.every((v) => Number.isFinite(v) && Math.abs(v) < 1e9) ||
      row[0] <= prev
    )
      throw Error(
        "Check numeric range and increasing timestamps at line " + (i + 2),
      );
    prev = row[0];
    return row;
  });
  return { names, data };
}
// Measurement time = simulation time + sensor delay. Interpolate the
// simulation at corrected sensor timestamps, never extrapolate either end.
export function scoreSensors(run, sensor, delayMs) {
  if (!Number.isFinite(delayMs) || Math.abs(delayMs) > 5000)
    throw Error("Set delay between −5000 and +5000 ms.");
  const { data } = run;
  const stats = sensor.names
    .slice(1)
    .map((channel) => ({
      channel,
      index: keys.indexOf(channel),
      bias: 0,
      mae: 0,
      rmse: 0,
    }));
  let i = 1,
    n = 0;
  for (const row of sensor.data) {
    const x = row[0] - delayMs / 1000;
    if (x < data[0][0] - 1e-9 || x > data.at(-1)[0] + 1e-9) continue;
    while (i < data.length - 1 && data[i][0] < x) i++;
    const a = data[i - 1],
      b = data[i];
    if (b[0] - a[0] > 0.25) continue;
    const weight = Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0])));
    stats.forEach((s, j) => {
      const d = a[s.index] + weight * (b[s.index] - a[s.index]) - row[j + 1];
      s.bias += d;
      s.mae += Math.abs(d);
      s.rmse += d * d;
    });
    n++;
  }
  if (n < 3)
    throw Error(
      "Fewer than three overlapping samples. Check the trace and time units.",
    );
  return stats.map((s) => ({
    channel: s.channel,
    delay_ms: delayMs,
    n,
    excluded: sensor.data.length - n,
    bias: s.bias / n,
    mae: s.mae / n,
    rmse: Math.sqrt(s.rmse / n),
  }));
}
export function checkSensors(reference, heldOut) {
  if (
    reference.names.slice().sort().join() !==
    heldOut.names.slice().sort().join()
  )
    throw Error("Use the same measured channels on both runs.");
  const order = reference.names.map((key) => heldOut.names.indexOf(key));
  if (
    reference.data.length === heldOut.data.length &&
    reference.data.every((row, i) =>
      row.every((v, j) => Math.abs(v - heldOut.data[i][order[j]]) < 1e-8),
    )
  )
    throw Error(
      "Choose an independent check run. These recordings are identical.",
    );
}
