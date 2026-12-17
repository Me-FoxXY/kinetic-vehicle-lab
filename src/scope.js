// Downsampled sensor traces use the same snapshots and wall clock as replay.
export const channels = {
  "Crank · RPM": (s) => s.rpm,
  "Oil · bar": (s) => s.oil.pressure / 1e5,
  "Film · µm": (s) => s.oil.filmMicrons,
  "Bearing · °C": (s) => s.thermal.bearing - 273.15,
  "Coolant · °C": (s) => s.thermal.coolant - 273.15,
  "Manifold · kPa": (s) => s.manifold / 1000,
  "Cylinder 1 · bar": (s) => s.assembly.cylinders[0].pressure / 1e5,
  "Torque · N·m": (s) => s.assembly.metrics.torque,
  "Bus · V": (s) => s.systems.voltage,
};
const roadChannels = {
  "Speed · km/h": (_, a) => a.speed,
  "Clutch · °C": (_, a) => a.box.temperature,
  "Slip · RPM": (_, a) => a.slipRPM,
  "Roll · °": (_, a) => (a.roll * 180) / Math.PI,
  "Lateral · m/s²": (_, a) => a.ay,
};
export function faultList(a) {
  const engine = a.engine ?? a;
  const codes = [...engine.codes];
  if (a.box?.fault) codes.push({ code: "TR01", label: a.box.fault });
  if (a.box?.fade < 1) codes.push({ code: "TR02", label: "Clutch fade" });
  return codes;
}
export function scopeFrame(s, at, last) {
  const codes = faultList(s);
  const active = codes.map((c) => c.code);
  const events = codes
    .filter((c) => !last?.active.includes(c.code))
    .map((c) => c.code + " · " + c.label);
  for (const c of last?.active ?? [])
    if (!active.includes(c)) events.push(c + " cleared");
  if (last && !last.s.stopped && s.stopped)
    events.push("Stopped · " + (s.status ?? s.phase));
  return { s, at, active, events };
}
export function scopePanel(element, jump) {
  element.innerHTML = `<div class="lab-kicker">OSCILLOSCOPE</div>
    <div class="scope-pair"><select aria-label="Scope channel A"></select><select aria-label="Scope channel B"></select></div>
    <canvas width="640" height="260" aria-label="Two sensor traces, independent vertical scales"></canvas>
    <small></small><div class="scope-events"></div>`;
  const selects = [...element.querySelectorAll("select")];
  const canvas = element.querySelector("canvas"),
    ctx = canvas.getContext("2d");
  const list = element.querySelector(".scope-events");
  let road, sources, data, index, locked, live;
  function draw(frames, cursor, recording, mode, streaming = false) {
    live = streaming;
    if (mode !== road) {
      road = mode;
      sources = road ? { ...roadChannels, ...channels } : channels;
      selects.forEach((select, i) => {
        select.replaceChildren(
          ...Object.keys(sources).map((label) => new Option(label, label)),
        );
        select.selectedIndex = i;
      });
    }
    data = frames;
    index = cursor;
    locked = recording;
    ctx.clearRect(0, 0, 640, 260);
    ctx.lineWidth = 1;
    ctx.strokeStyle = "#293944";
    ctx.beginPath();
    for (let x = 0; x <= 640; x += 64) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 260);
    }
    for (let y = 0; y <= 260; y += 26) {
      ctx.moveTo(0, y);
      ctx.lineTo(640, y);
    }
    ctx.stroke();
    list.replaceChildren();
    const note = element.querySelector("small");
    if (!frames.length) {
      note.textContent = "Record to capture waveforms and jump to faults.";
      return;
    }
    const frame = frames[cursor],
      span = Math.max(1, frames.at(-1).at - frames[0].at);
    const x = (f) => 2 + (636 * (f.at - frames[0].at)) / span;
    const time = road ? frame.s.time : frame.s.simTime;
    note.textContent = `${live ? "Live" : (frame.at / 1000).toFixed(2) + " s wall"} · ${time.toFixed(3)} s simulated · auto scales`;
    ctx.font = "21px monospace";
    selects.forEach((select, i) => {
      const read = sources[select.value];
      const values = frames.map(({ s }) => read(s.engine ?? s, s));
      const lo = Math.min(...values),
        hi = Math.max(...values);
      const top = i * 130;
      ctx.lineWidth = 3;
      ctx.strokeStyle = ctx.fillStyle = i ? "#ffc374" : "#66e3d4";
      ctx.fillText(
        `${values[cursor].toFixed(2)}    [${lo.toFixed(2)} … ${hi.toFixed(2)}]`,
        10,
        top + 24,
      );
      ctx.beginPath();
      values.forEach((v, j) =>
        ctx.lineTo(
          x(frames[j]),
          top + 120 - (hi === lo ? 42 : (84 * (v - lo)) / (hi - lo)),
        ),
      );
      ctx.stroke();
    });
    frames.forEach((f, i) => {
      if (!f.events.length) return;
      ctx.fillStyle = "#ff596b";
      ctx.fillRect(x(f) - 2, 0, 4, 260);
      const button = document.createElement("button");
      button.textContent =
        (f.at / 1000).toFixed(2) + " s · " + f.events.join(" / ");
      button.disabled = recording;
      button.onclick = () => jump(i);
      list.append(button);
    });
    ctx.fillStyle = "white";
    ctx.fillRect(x(frame) - 1, 0, 2, 260);
  }
  selects.forEach(
    (s) => (s.onchange = () => draw(data, index, locked, road, live)),
  );
  canvas.onclick = (e) => {
    if (!data.length || locked) return;
    const t =
      data[0].at +
      (e.offsetX / canvas.clientWidth) * (data.at(-1).at - data[0].at);
    jump(
      data.reduce(
        (j, f, i) => (Math.abs(f.at - t) < Math.abs(data[j].at - t) ? i : j),
        0,
      ),
    );
  };
  return draw;
}
