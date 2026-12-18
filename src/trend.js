import "./trend.css";

export const engineSignals = {
  Pressure: ["bar", (s, c) => c.pressure / 1e5],
  Temperature: ["K", (s, c) => c.temperature],
  "Oil pressure": ["bar", (s) => s.oil.pressure / 1e5],
  "Oil film": ["µm", (s) => s.oil.filmMicrons],
  "Oil loss": ["mL", (s) => s.oil.leakedLitres * 1000],
  Torque: ["N·m", (s) => s.assembly.metrics.torque],
  Power: ["kW", (s) => s.assembly.metrics.power / 1000],
  Fuel: ["L/h", (s) => s.assembly.metrics.fuelLitresPerHour],
  Speed: ["rpm", (s) => s.rpm],
};
export const vehicleSignals = {
  Speed: ["km/h", (s) => s.speed],
  Acceleration: ["m/s²", (s) => s.ax],
  Lateral: ["m/s²", (s) => s.ay],
  Braking: ["N", (s) => s.brakeForce],
  Drag: ["N", (s) => s.drag],
  "Body roll": ["°", (s) => (s.roll * 180) / Math.PI],
  "FL travel": ["mm", (s) => s.wheels[0].compression * 1000],
  "FL slip": ["%", (s) => s.wheels[0].slip * 100],
  "FL disc": ["°C", (s) => s.wheels[0].brakeTemp],
};

// Plot worker samples against simulation time. The UI may skip entire cycles
// at real time. This trace is independent of the crank-resolved data export.
export function trend(name, mount, signals) {
  const key = "kinetic.trend." + name;
  const node = document.createElement("section");
  node.className = "trend";
  node.id = name + "-trend";
  node.innerHTML = `<header><select aria-label="${name} trend"></select><b></b></header>
 <svg viewBox="0 0 200 52" preserveAspectRatio="none" aria-hidden="true">
 <defs><linearGradient id="${name}-fade" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".26"/><stop offset="1" stop-color="currentColor" stop-opacity=".01"/></linearGradient></defs>
 <path stroke="#ffffff18" stroke-dasharray="3 3" d="M0 5H200M0 26H200M0 47H200"/>
 <path class="fill" fill="url(#${name}-fade)"/><path class="line" stroke="currentColor" fill="none" stroke-width="1.6" vector-effect="non-scaling-stroke"/><circle r="2.5" fill="currentColor" cx="197" cy="26"/></svg>
 <div><span></span><span></span></div>`;
  mount.append(node);
  const select = node.querySelector("select"),
    labels = node.querySelectorAll("span"),
    value = node.querySelector("b"),
    line = node.querySelector(".line"),
    fill = node.querySelector(".fill"),
    dot = node.querySelector("circle");
  for (const k of Object.keys(signals)) select.add(new Option(k, k));
  try {
    const stored = localStorage.getItem(key);
    if (Object.hasOwn(signals, stored)) select.value = stored;
  } catch {}
  let trace = [],
    identity,
    latest;
  select.onchange = () => {
    try {
      localStorage.setItem(key, select.value);
    } catch {}
    trace = [];
    if (latest) update(...latest);
  };
  function update(time, id, s, c) {
    latest = [time, id, s, c];
    const [unit, read] = signals[select.value];
    const y = read(s, c);
    if (!Number.isFinite(y) || !Number.isFinite(time)) return;
    if (identity !== id || time < trace.at(-1)?.time) trace = [];
    identity = id;
    if (time === trace.at(-1)?.time) trace.pop();
    trace.push({ time, y });
    if (trace.length > 120) trace.shift();
    if (!node.getClientRects().length) return;
    const lo = Math.min(...trace.map((a) => a.y)),
      hi = Math.max(...trace.map((a) => a.y));
    const duration = time - trace[0].time;
    let cy;
    const d = trace
      .map((v, i) => {
        cy = hi === lo ? 26 : 47 - (42 * (v.y - lo)) / (hi - lo);
        return (
          (i ? "L" : "M") +
          (duration
            ? 3 + (194 * (v.time - trace[0].time)) / duration
            : 197
          ).toFixed(1) +
          " " +
          cy.toFixed(1)
        );
      })
      .join("");
    line.setAttribute("d", d);
    fill.setAttribute("d", duration ? d + "L197 52H3Z" : "");
    dot.setAttribute("cy", cy);
    const format = (n) =>
      n.toFixed(Math.abs(n) >= 100 ? 0 : Math.abs(n) >= 10 ? 1 : 2);
    value.textContent = format(y) + " " + unit;
    labels[0].textContent = format(lo) + " – " + format(hi);
    labels[1].textContent = duration.toFixed(3) + " s";
  }
  return update;
}
