import { tableCSV } from "./physics/dyno.js";
const $ = (id) => document.getElementById(id);
const n = (v, d = 0) => (Number.isFinite(v) ? v.toFixed(d) : "—");
export function download(name, csv, type = "text/csv") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function dynoPanel(parent, seed) {
  parent.innerHTML = `<div class="sweep-header"><div><div class="lab-kicker">TEST BENCH &nbsp; / &nbsp; <span id="dyn-model">Engine</span></div><h1>Engine dynamometer</h1></div><div class="lab-row"><button id="pin">Pin reference</button><button id="save-sweep">Export CSV ↓</button></div></div>
 <div class="sweep-layout"><aside class="glass sweep-options">
 <div class="lab-kicker">STEADY-STATE SWEEP</div>
 <label>Throttle <output id="dyn-throttle-out">100%</output><input id="dyn-throttle" aria-label="Sweep throttle" type="range" min="0" max="100" value="100"></label>
 <label>Start RPM<select id="dyn-start">${[600, 1000, 1500, 2000, 2500, 3000].map((v) => `<option ${v === 1000 ? "selected" : ""}>${v}</option>`).join("")}</select></label>
 <label>End RPM<select id="dyn-end">${[6000, 5500, 5000, 4500, 4000, 3500].map((v) => `<option>${v}</option>`).join("")}</select></label>
 <label>Step size<select id="dyn-step"><option>500</option><option selected>250</option><option>100</option></select></label>
 <button class="accent" id="sweep">Run sweep</button>
 <p id="sweep-status" role="status"></p>
 <p class="hint">Each run uses the current Engine setup with fixed fluid and metal temperatures. Pin a run, change a setting and run again to compare.</p>
 </aside>
 <div class="sweep-plot glass">
 <div class="sweep-stats" id="sweep-stats"></div>
 <div class="lab-row curve-key"><span>Torque · N·m</span><span>Power · kW</span><span id="reference"></span></div>
 <svg id="dyn-chart" role="img" aria-label="Engine torque and power by RPM"></svg>
 <input id="dyn-cursor" type="range" min="0" max="0" value="0" aria-label="Inspect RPM sample">
 <div id="dyn-values"></div>
 </div></div>`;
  const worker = new Worker(
    new URL("./physics/lab-worker.js", import.meta.url),
    { type: "module" },
  );
  let rows = [],
    reference = [],
    running = false,
    runLabel = "",
    refLabel = "",
    counter = 0,
    scaleX,
    canvasWidth;
  const chart = $("dyn-chart"),
    cursor = $("dyn-cursor");
  $("dyn-throttle").oninput = (e) =>
    ($("dyn-throttle-out").textContent = e.target.value + "%");
  function buttons() {
    $("save-sweep").disabled = running || !rows.length;
    $("pin").disabled = running || (!reference.length && !rows.length);
    $("pin").textContent = reference.length
      ? "Clear reference"
      : "Pin reference";
    $("sweep").disabled = running;
  }
  function run() {
    const state = seed();
    if (!state || running) return;
    const options = Object.fromEntries(
      ["throttle", "start", "end", "step"].map((k) => [
        k,
        Number($("dyn-" + k).value),
      ]),
    );
    runLabel = `${state.config.model} · Run ${++counter} · ${options.throttle}% throttle · ${state.config.spark}° BTDC`;
    running = true;
    rows = [];
    buttons();
    $("sweep-status").textContent = "Calculating…";
    $("sweep-stats").textContent = runLabel;
    chart.replaceChildren();
    $("dyn-values").textContent = "";
    cursor.disabled = true;
    worker.postMessage({ type: "dyno", value: { options, seed: state } });
  }
  $("sweep").onclick = run;
  $("save-sweep").onclick = () =>
    download("kinetic-dyno-" + counter + ".csv", tableCSV(rows));
  $("pin").onclick = () => {
    if (reference.length) reference = [];
    else {
      reference = rows;
      refLabel = runLabel;
    }
    buttons();
    plot();
  };
  function finish(message) {
    running = false;
    buttons();
    $("sweep-status").textContent = message;
  }
  worker.onmessage = ({ data: d }) => {
    if (d.type === "fault") return finish(d.message);
    if (d.type === "point") {
      $("sweep-status").textContent = "Solving " + d.point.rpm + " RPM…";
      return;
    }
    rows = d.points;
    cursor.max = rows.length - 1;
    cursor.value = Math.floor(rows.length / 2);
    cursor.disabled = false;
    finish(runLabel + " · " + rows.length + " points");
    plot();
  };
  worker.onerror = () => finish("Sweep failed. Check the engine settings.");
  function peak(list, k) {
    return list.reduce((a, b) => (a[k] > b[k] ? a : b));
  }
  function stat(title, value, unit, meta) {
    return `<div><small>${title}</small><b>${value} <em>${unit}</em></b><small>${meta}</small></div>`;
  }
  function plot() {
    $("reference").textContent = reference.length ? "┄ " + refLabel : "";
    if (!rows.length || !chart.clientWidth) return;
    const all = rows.concat(reference),
      t = peak(rows, "torque_Nm"),
      p = peak(rows, "power_kW");
    const delta = reference.length
      ? p.power_kW - peak(reference, "power_kW").power_kW
      : null;
    $("sweep-stats").innerHTML =
      stat("Peak torque", n(t.torque_Nm, 1), "N·m", t.rpm + " RPM") +
      stat("Peak power", n(p.power_kW, 1), "kW", p.rpm + " RPM") +
      (delta === null
        ? stat("Horsepower", n(p.hp, 1), "hp", p.rpm + " RPM")
        : stat(
            "Peak change",
            (delta > 0 ? "+" : "") + n(delta, 1),
            "kW",
            "vs. reference",
          ));
    const W = (canvasWidth = chart.clientWidth),
      H = chart.clientHeight,
      L = 40,
      R = W - 40,
      B = H - 28,
      T = 14;
    const low = Math.min(...all.map((r) => r.rpm)),
      high = Math.max(...all.map((r) => r.rpm));
    const x = (scaleX = (r) => L + ((R - L) * (r - low)) / (high - low));
    const keys = ["torque_Nm", "power_kW"],
      colors = ["#ffb169", "#68cfdc"];
    let html = "";
    const steps = 5;
    const limits = keys.map((k) => {
      const min = Math.min(0, ...all.map((r) => r[k])),
        max = Math.max(0, ...all.map((r) => r[k]));
      const interval = Math.max(
        5,
        Math.ceil(Math.max(max / steps, -min / steps) / 5) * 5,
      );
      return { interval, min, max };
    });
    const below = Math.max(
      ...limits.map(({ min, interval }) => Math.ceil(-min / interval)),
    );
    const above = Math.max(
      1,
      ...limits.map(({ max, interval }) => Math.ceil(max / interval)),
    );
    const y = (v) => B - ((B - T) * (v + below)) / (above + below);
    for (let i = -below; i <= above; i++) {
      html += `<path d="M${L} ${y(i)}H${R}" stroke="${i ? "#343a3c" : "#545d60"}"/>`;
      limits.forEach(
        (a, j) =>
          (html += `<text x="${j ? R + 7 : L - 7}" y="${y(i) + 4}" fill="${colors[j]}" text-anchor="${j ? "start" : "end"}">${i * a.interval}</text>`),
      );
    }
    const count = Math.max(2, Math.min(8, Math.floor((R - L) / 77)));
    for (let i = 0; i <= count; i++) {
      const rpm = Math.round(low + ((high - low) * i) / count);
      html += `<text x="${x(rpm)}" y="${B + 20}" text-anchor="middle" fill="#a2abad">${rpm}</text>`;
    }
    for (const line of [reference, rows]) {
      if (!line.length) continue;
      keys.forEach((k, j) => {
        const d = line
          .map(
            (r, i) =>
              `${i ? "L" : "M"}${x(r.rpm)} ${y(r[k] / limits[j].interval)}`,
          )
          .join(" ");
        html += `<path d="${d}" fill="none" stroke="${colors[j]}" stroke-width="2.4" stroke-linejoin="round" ${line === reference ? 'opacity=".55" stroke-dasharray="5 5"' : ""}/>`;
      });
    }
    chart.innerHTML =
      html +
      `<line id="dyn-line" y1="${T}" y2="${B}" stroke="#ffffff88" stroke-dasharray="3 3"/>`;
    inspect();
  }
  function inspect() {
    const r = rows[+cursor.value];
    if (!r || !$("dyn-line")) return;
    for (const a of ["x1", "x2"]) $("dyn-line").setAttribute(a, scaleX(r.rpm));
    $("dyn-values").innerHTML = [
      [r.rpm, "RPM"],
      [n(r.torque_Nm, 1), "N·m"],
      [n(r.power_kW, 1), "kW"],
      [n(r.fuel_L_h, 1), "L/h"],
      [n(r.bsfc_g_kWh), "g/kWh"],
      [n(r.peak_bar, 1), "bar peak"],
      [n(r.knock_index, 2), "knock index"],
    ]
      .map(([v, u]) => `<span>${v} <small>${u}</small></span>`)
      .join("");
  }
  cursor.oninput = inspect;
  chart.onpointermove = chart.onclick = (e) => {
    if (!rows.length || !scaleX) return;
    const x =
      ((e.clientX - chart.getBoundingClientRect().left) * canvasWidth) /
      chart.clientWidth;
    cursor.value = rows.reduce(
      (best, r, i) =>
        Math.abs(scaleX(r.rpm) - x) < Math.abs(scaleX(rows[best].rpm) - x)
          ? i
          : best,
      0,
    );
    inspect();
  };
  new ResizeObserver(plot).observe(chart);
  buttons();
  return () => {
    if ($("dyn-model")) $("dyn-model").textContent = seed().config.model;
    if (
      (!rows.length || !runLabel.startsWith(seed().config.model + " ")) &&
      !running
    )
      run();
    else plot();
  };
}
