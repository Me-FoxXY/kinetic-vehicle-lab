import { fmt, notes } from "./analysis-report.js";
const $ = (name) => document.getElementById("an-" + name);
const channels = {
  oil_bar: ["Oil pressure", "bar"],
  film_ratio: ["Film ratio", ""],
  bearing_C: ["Bearing temperature", "°C"],
  oil_L: ["Oil remaining", "L"],
  friction_kW: ["Friction", "kW"],
  coolant_C: ["Coolant", "°C"],
  wear_pct: ["Wear", "%"],
  bearing_damage_pct: ["Bearing damage", "%"],
  torque_Nm: ["Torque", "N·m"],
  fatigue_pct: ["Rod fatigue", "%"],
};
export const experimentInputs = `<div class="an-controls" id="an-dyno" hidden>
 <label>Torque reference<select id="an-data"><option value="factory">Honda GX200 · factory</option><option value="custom">Current engine · CSV</option></select></label>
 <label id="an-upload" hidden>Full-throttle CSV · rpm, torque_Nm<input type="file" accept=".csv,text/csv" id="an-file"></label></div>
 <div class="an-controls" id="an-end" hidden>
 <label>Test configuration<select id="an-fault"><option value="starvation">Oil loss · 1.8 L / 4 mm²</option><option value="current">As configured</option><option value="pickup">Restricted oil supply</option><option value="cooling">Cooling loss</option><option value="timing">Timing slip · 50°</option></select></label>
 <label>Duration · s<select id="an-duration"><option>15</option><option selected>45</option><option>90</option></select></label></div>`;

function graph(rows, xKey, keys, mark) {
  const xs = rows.map((r) => r[xKey]),
    ys = rows.flatMap((r) => keys.map((k) => r[k]));
  const lo = Math.min(...ys),
    hi = Math.max(...ys),
    pad = (hi - lo) * 0.09 || 0.2;
  const x = (v) => 62 + (610 * (v - xs[0])) / (xs.at(-1) - xs[0] || 1);
  const y = (v) => 245 - (218 * (v - lo + pad)) / (hi - lo + pad * 2);
  const colors = ["#8ad8ca", "#edac74", "#97affe"];
  const ticks = Array.from({ length: 5 }, (_, i) => {
    const xv = xs[0] + ((xs.at(-1) - xs[0]) * i) / 4,
      yv = lo + ((hi - lo) * i) / 4;
    if (i > 0 && lo === hi && xs.at(-1) === xs[0]) return "";
    return (
      (lo === hi && i > 0
        ? ""
        : `<path d="M62 ${y(yv)} H672" stroke="#ffffff18"/><text x="54" y="${y(yv) + 4}" text-anchor="end">${fmt(yv, hi - lo < 0.01 ? 5 : 2)}</text>`) +
      (i > 0 && xs.at(-1) === xs[0]
        ? ""
        : `<text x="${x(xv)}" y="267" text-anchor="middle">${fmt(xv, xKey === "rpm" ? 0 : 1)}</text>`)
    );
  }).join("");
  return `<svg class="test-chart" viewBox="0 0 710 280" role="img" aria-label="Calculated series by ${xKey}">${ticks}
 ${keys.map((key, k) => `<polyline stroke="${colors[k]}" stroke-width="2.6" points="${rows.map((r) => x(r[xKey]) + "," + y(r[key])).join(" ")}" fill="none"/>${rows.length <= 40 ? rows.map((r) => `<circle cx="${x(r[xKey])}" cy="${y(r[key])}" r="3" fill="${colors[k]}"/>`).join("") : ""}`).join("")}
 <path stroke="#e0f4fb96" stroke-dasharray="4 4" d="M${x(rows[mark][xKey])} 10 V245"/>
 ${keys.map((key, k) => `<circle cx="${x(rows[mark][xKey])}" cy="${y(rows[mark][key])}" r="4.5" fill="${colors[k]}" stroke="#fff"/>`).join("")}</svg>`;
}
export function displayExperiment(result, apply) {
  const { rows, events, custom, correction } = result,
    validate = !events;
  const div = $("experiment");
  div.hidden = false;
  div.innerHTML = `<div class="an-card an-main"><div class="an-row"><div><div class="lab-kicker">${validate ? "FULL THROTTLE · N·m / RPM" : "TIME HISTORY · SECONDS"}</div><h2>${result.summary}</h2></div>
 ${
   validate
     ? ""
     : `<select id="an-trace" aria-label="Endurance measurement">${Object.entries(
         channels,
       )
         .map(
           ([key, [title, unit]]) =>
             `<option value="${key}">${title} ${unit}</option>`,
         )
         .join("")}</select>`
 }</div>
 <div id="an-plot"></div>
 <input id="an-cursor" aria-label="Inspect measurement" type="range" min="0" max="${rows.length - 1}" value="${rows.length - 1}">
 <div class="test-legend" id="an-reading"></div>
 <p>${notes[validate ? "validate" : "endurance"]}</p>
 ${validate ? (custom ? `<p>Configured ${rows[0].model} · Intake correction ${result.scale}%. Applying is available when the independent check error decreases.</p>` : '<p><a target="_blank" rel="noreferrer" href="https://www.honda.co.jp/engines/pdf/GX200.pdf#page=6">Honda GX200 power curve ↗</a> · Warm S1 reference, 196 cm³, 8.5:1, engineering fidelity. This test is independent of the current engine.</p>') : "<p>Each test keeps its own oil, temperatures and wear. Oil loss starts with 1.8 L. Restricted supply obstructs the pickup by 95% and drainage by 85%. Cooling loss disables the pump, removes cap pressure and sets coolant loss to 85%.</p>"}
 </div><aside class="an-card"><div class="lab-kicker">${validate ? "TORQUE COMPARISON · N·m" : "EVENT LOG"}</div>
 ${
   validate
     ? `<div class="test-table"><div><b>RPM</b><b>Reference</b><b>Fitted</b><b>Error</b></div>${rows.map((r, i) => `<button data-sample="${i}"><span>${r.rpm} <small>${r.set}</small></span><span>${fmt(r.measured_Nm, 2)}</span><span>${fmt(r.fitted_Nm, 2)}</span><span>${fmt(r.error_Nm, 2)}</span></button>`).join("")}</div>
 ${correction ? `<button id="an-correct" class="accent full-button">Apply intake correction · ${correction.chargeScale}%</button>` : ""}`
     : `<div class="test-events">${events.length ? events.map((e) => `<button data-sample="${rows.findIndex((r) => r.elapsed_s >= e.time)}"><b>${fmt(e.time, 2)} s</b>${e.name}<small>${fmt(e.oilL, 2)} L oil · ${fmt(e.bearingK - 273.15)} °C bearing</small></button>`).join("") : "<p>No fault thresholds crossed.</p>"}</div><div id="an-live"></div>`
 }</aside>`;
  const cursor = $("cursor");
  function draw() {
    const i = Number(cursor.value),
      r = rows[i],
      key = $("trace")?.value;
    $("plot").innerHTML = graph(
      rows,
      validate ? "rpm" : "elapsed_s",
      validate ? ["measured_Nm", "before_Nm", "fitted_Nm"] : [key],
      i,
    );
    $("reading").innerHTML = validate
      ? `${r.rpm} RPM · ${r.set} <b>Reference ${fmt(r.measured_Nm, 2)}</b> <b>Before ${fmt(r.before_Nm, 2)}</b> <b>Fitted ${fmt(r.fitted_Nm, 2)}</b>`
      : `${fmt(r.elapsed_s, 2)} s <b>${channels[key][0]} · ${fmt(r[key], key === "fatigue_pct" ? 7 : 2)} ${channels[key][1]}</b>`;
    div
      .querySelectorAll("[data-sample]")
      .forEach((b) =>
        b.setAttribute("aria-pressed", Number(b.dataset.sample) === i),
      );
    if (!validate)
      $("live").innerHTML =
        `<div class="lab-kicker">SAMPLE · ${fmt(r.elapsed_s, 2)} s</div>` +
        ["oil_bar", "film_ratio", "bearing_C", "friction_kW", "wear_pct"]
          .map(
            (k) =>
              `<div>${channels[k][0]}<b>${fmt(r[k], 2)} ${channels[k][1]}</b></div>`,
          )
          .join("");
  }
  div.querySelectorAll("[data-sample]").forEach(
    (b) =>
      (b.onclick = () => {
        cursor.value = b.dataset.sample;
        draw();
      }),
  );
  if (correction) $("correct").onclick = () => apply(correction);
  if (!validate) $("trace").onchange = draw;
  cursor.oninput = draw;
  draw();
}
