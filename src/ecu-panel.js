import { speeds, loads, tables, weights } from "./physics/ecu.js";
import "./engineering.css";
export function ecuEditor(panel, send) {
  const byId = (id) => panel.querySelector("#" + id);
  panel.insertAdjacentHTML(
    "beforeend",
    `<p class="hint">Trim by throttle and RPM. Highlighted cells contribute to the current command. Editing a cell enables ECU maps.</p>
 <select aria-label="Calibration table" id="map-choice">${Object.entries(tables)
   .map(([k, [label]]) => `<option value="${k}">${label}</option>`)
   .join("")}</select>
 <div class="cal-table"><span>%</span>${speeds.map((v) => `<span>${v}</span>`).join("")}
 ${loads.map((y) => `<span>${y}</span>${speeds.map((x) => `<input type="number" step="1" aria-label="${y}% at ${x} RPM">`).join("")}`).join("")}</div>
 <div class="lab-row"><button id="clear-table">Zero table</button><span id="map-range"></span></div>
 <label class="fuel-switch"><input type="checkbox" id="loop"> Closed-loop correction</label>
 <div class="loop-fields">
 <label>Target λ<input id="lambdaTarget" type="number" min=".75" max="1.25" step=".01"></label>
 <label>O₂ bias %<input id="o2Bias" type="number" min="-25" max="25"></label>
 <label>Boost bias kPa<input id="pressureBias" type="number" min="-25" max="25"></label>
 </div>
 <div id="ecu-live" class="road-rows"></div><p class="hint" id="map-note"></p>`,
  );
  const sel = byId("map-choice"),
    cells = [...panel.querySelectorAll(".cal-table input")];
  let current;
  function apply(delta) {
    document.getElementById("ecu").checked = true;
    send("config", { ecu: 1, ...delta });
  }
  function draw() {
    if (!current || !panel.open) return;
    const { config: p, systems: a, rpm } = current,
      f = a.feedback;
    const key = sel.value,
      limit = tables[key][1];
    const active = weights(rpm, p.throttle);
    for (const [i, c] of cells.entries()) {
      c.min = -limit;
      c.max = limit;
      if (document.activeElement !== c) c.value = p[key]?.[i] ?? 0;
      const w = active.find(([index]) => index === i)?.[1] ?? 0;
      c.classList.toggle("live", w > 0);
      c.title = Math.round(w * 100) + "% interpolation weight";
    }
    byId("map-range").textContent = "Range ±" + limit;
    byId("loop").checked = !!(p.ecu && p.feedbackEnabled);
    const diesel = p.model === "D4";
    for (const k of ["lambdaTarget", "o2Bias", "pressureBias"]) {
      const field = byId(k);
      if (document.activeElement !== field) field.value = p[k];
      field.disabled = diesel && k !== "pressureBias";
    }
    const rows = [
      ["RPM / throttle", Math.round(rpm) + " / " + p.throttle + "%"],
      ["Fuel trim", a.fuelTrim.toFixed(1) + "%"],
      [
        diesel ? "Injection BTDC" : "Spark BTDC",
        (diesel ? a.dieselAdvance : a.spark).toFixed(1) + "°",
      ],
      [
        "Sensor λ / correction",
        (f.lambda?.toFixed(3) ?? "—") + " / " + f.trim.toFixed(1) + "%",
      ],
      [
        "Knock / retard",
        f.knock.toFixed(2) + " / " + f.retard.toFixed(1) + "°",
      ],
      [
        "Turbo target / sensor",
        p.induction === "turbo"
          ? a.request.toFixed(0) + " / " + f.pressure.toFixed(0) + " kPa"
          : "—",
      ],
    ];
    byId("ecu-live").innerHTML = rows
      .map(([name, v]) => `<div><span>${name}</span><b>${v}</b></div>`)
      .join("");
    byId("map-note").textContent =
      (!p.ecu
        ? "Maps off. "
        : diesel
          ? "Diesel uses injection timing and open-loop fuel. "
          : "") +
      (current.codes
        .filter((c) => /^SIM2/.test(c.code))
        .map((c) => c.label)
        .join(" · ") || "Boost feedback requires turbo induction.");
  }
  cells.forEach(
    (c) =>
      (c.onchange = () => {
        c.value = Math.min(+c.max, Math.max(+c.min, Math.round(+c.value)));
        apply({ [sel.value]: cells.map((x) => +x.value) });
      }),
  );
  sel.onchange = panel.ontoggle = draw;
  byId("clear-table").onclick = () => apply({ [sel.value]: null });
  byId("loop").onchange = (e) =>
    apply({ feedbackEnabled: Number(e.target.checked) });
  for (const key of ["lambdaTarget", "o2Bias", "pressureBias"])
    byId(key).onchange = (e) => {
      const x = e.target;
      x.value = Math.min(+x.max, Math.max(+x.min, +x.value));
      apply({ [key]: +x.value });
    };
  return (s) => {
    current = s;
    draw();
  };
}
