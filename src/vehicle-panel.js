import "./vehicle-panel.css";
import { trend, vehicleSignals } from "./trend.js";

const $ = (id) => document.getElementById(id);
const fmt = (x, d = 1) =>
  Number.isFinite(x) ? (Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toFixed(d) : "—";
const names = ["FL", "FR", "RL", "RR"];
const put = (node, value) => {
  if (node.textContent !== value) node.textContent = value;
};

// Keep the readout elements in place while the worker publishes new values.
function rows(node, values) {
  if (node.childElementCount !== values.length) {
    node.replaceChildren(
      ...values.map(() => {
        const line = document.createElement("div");
        line.append(
          document.createElement("span"),
          document.createElement("b"),
        );
        return line;
      }),
    );
  }
  values.forEach(([label, value], i) => {
    const line = node.children[i];
    put(line.firstChild, label);
    put(line.lastChild, value);
  });
}

export function vehiclePanel() {
  const tabs = $("vehicle-tabs");
  const wheel = $("wheel-data");
  const details = $("road-details");
  const live = $("live-road");
  const header = $("detail-title");
  const summary = $("vehicle-summary");
  const table = document.createElement("table");
  table.innerHTML = `<thead><tr><th>Tyre</th><th>Load · N</th><th>Slip</th><th>Travel</th></tr></thead>
    <tbody>${names.map((name) => `<tr><th>${name}</th><td></td><td></td><td></td></tr>`).join("")}</tbody>`;
  tabs.insertAdjacentHTML(
    "beforeend",
    '<button aria-pressed="false">Trend</button>',
  );
  const trace = trend("vehicle", details.parentElement, vehicleSignals);
  const graph = $("vehicle-trend");
  graph.classList.add("vehicle-only");
  details.before(graph);
  graph.hidden = true;
  const buttons = [...tabs.querySelectorAll("button")];
  let page = "Wheels",
    current;
  for (const b of buttons)
    b.onclick = () => {
      page = b.textContent;
      for (const other of buttons)
        other.setAttribute("aria-pressed", String(other === b));
      if (current) update(current);
    };

  function update(s) {
    current = s;
    const { p, wheels: w, trial: t, courseState: c, pack } = s;
    const deg = 180 / Math.PI;
    const ev = p.propulsion === "Electric";
    if (wheel.firstChild !== table) wheel.replaceChildren(table);
    wheel.hidden = page !== "Wheels";
    const values = [];
    const result = $("trial-summary");
    result.hidden = !t?.complete || s.playing;
    if (!result.hidden) {
      put(
        result,
        t.interrupted
          ? "Trial cancelled"
          : t.timeout
            ? "Trial timed out"
            : `${t.type} · ${fmt(t.distance)} m · ${fmt(t.elapsed, 2)} s · ${fmt(t.peakG, 2)} g`,
      );
    }
    if (t)
      values.push(
        [
          t.type +
            " · " +
            (t.interrupted
              ? "cancelled"
              : t.timeout
                ? "timeout"
                : t.complete
                  ? "done"
                  : "running"),
          `${fmt(t.distance)} m / ${fmt(t.elapsed, 2)} s`,
        ],
        ["Peak", `${fmt(t.peakG, 2)} g / ${fmt(t.peakRoll, 2)}°`],
      );
    if (t?.type === "Skidpad")
      values.push(["Radial error · peak", fmt(t.peakError, 2) + " m"]);
    if (t?.type === "Split" || t?.type === "Slalom")
      values.push(["Yaw · peak", fmt(t.peakYaw) + " °/s"]);
    if (p.course !== "Bench")
      values.push([
        c.offRoad ? "Off road" : "Track offset",
        fmt(c.offset) + " m",
      ]);
    if (p.course === "Proving ground") values.push(["Section", c.sector]);
    values.push(
      ["0–100 km/h", s.zero100 ? fmt(s.zero100, 2) + " s" : "—"],
      ["Brake distance", fmt(s.brakeDistance) + " m"],
    );
    if (p.propulsion !== "Combustion")
      values.push(["Battery", fmt(pack.soc * 100, 1) + " %"]);
    rows(live, values);
    put(summary.querySelector("b"), fmt(s.ax, 2));
    put(summary.querySelector("strong"), fmt(s.ay, 2));
    put(
      summary.querySelector("small"),
      p.weather.toUpperCase() + " · " + fmt(c.grade) + "% grade",
    );
    const front = c.frontLoad / Math.max(1, c.frontLoad + c.rearLoad);
    const bars = $("load-split");
    bars.hidden = page !== "Wheels";
    graph.hidden = page !== "Trend";
    trace(s.time, p.propulsion, s);
    if (page === "Trend") {
      put(header, "LIVE HISTORY");
      details.replaceChildren();
      return;
    }
    if (page === "Wheels") {
      const bike = p.architecture === "Motorcycle";
      put(header, bike ? "SINGLE TRACK · CONTACT" : "TYRE CONTACT");
      for (const [i, a] of w.entries()) {
        const cells = table.rows[i + 1].cells;
        table.rows[i + 1].hidden = bike && i % 2 === 1;
        put(cells[0], bike ? (i < 2 ? "Front" : "Rear") : names[i]);
        put(
          cells[1],
          fmt(a.load + (bike && i % 2 === 0 ? w[i + 1].load : 0), 0),
        );
        put(cells[2], fmt(a.slip * 100, 0) + "%");
        cells[2].classList.toggle("warning", Math.abs(a.slip) > 0.15);
        put(cells[3], fmt(a.compression * 1000, 0) + " mm");
      }
      put(bars.querySelector("span"), "Front " + fmt(100 * front, 0) + "%");
      put(bars.querySelector("b"), "Rear " + fmt(100 * (1 - front), 0) + "%");
      bars.querySelector("i").style.width = front * 100 + "%";
      rows(details, [
        [
          "Peak tyre flex",
          fmt(1000 * Math.max(...w.map((a) => a.deflection))) + " mm",
        ],
        [
          "Peak damper",
          fmt(Math.max(...w.map((a) => Math.abs(a.damperForce))), 0) + " N",
        ],
        [
          "Min. arch gap",
          fmt(1000 * Math.min(...w.map((a) => a.archGap))) + " mm",
        ],
        ["Axles · N", fmt(c.frontLoad, 0) + " / " + fmt(c.rearLoad, 0)],
        ["Body roll", fmt(s.roll * deg, 2) + "°"],
        [
          "Peak tyre temp",
          fmt(Math.max(...w.map((a) => a.temperature))) + " °C",
        ],
        ["Peak disc temp", fmt(Math.max(...w.map((a) => a.brakeTemp))) + " °C"],
      ]);
    } else if (page === "Motion") {
      put(header, "VEHICLE MOTION");
      rows(details, [
        [
          "Front L / R",
          w
            .slice(0, 2)
            .map((a) => fmt(a.steer * deg))
            .join(" / ") + "°",
        ],
        ["Elevation", fmt(c.height, 2) + " m"],
        ["Road bank", fmt(c.bank, 2) + "°"],
        ["Normal acceleration", fmt(c.normalG, 2) + " m/s²"],
        ["Yaw rate", fmt(s.rate * deg) + " °/s"],
        ["Roll / pitch", fmt(s.roll * deg) + "° / " + fmt(s.pitch * deg) + "°"],
        ["Net braking", fmt(s.brakeForce, 0) + " N"],
        ["Drag", fmt(s.drag, 0) + " N"],
        ["Downforce", fmt(s.downforce, 0) + " N"],
        ["Distance", fmt(s.distance) + " m"],
      ]);
    } else {
      put(header, "POWERTRAIN");
      rows(details, [
        ["Gearbox oil", fmt(s.driveHeat.oilC, 2) + " °C"],
        ["Differential", fmt(s.driveHeat.diffC, 2) + " °C"],
        ["Drive losses", fmt(s.driveHeat.lossW / 1000, 2) + " kW"],
        ["Closure error", fmt(s.driveHeat.residualJ, 4) + " J"],
        ["Stored heat", fmt(s.driveHeat.storedJ / 1000, 2) + " kJ"],
        [
          "Heat / rejected",
          fmt(s.driveHeat.inputJ / 1000) +
            " / " +
            fmt(s.driveHeat.cooledJ / 1000) +
            " kJ",
        ],
        ["Gearbox", ev ? "Fixed" : p.transmission],
        ["Total power", fmt(s.combinedKW) + " kW"],
        [p.drive + " torque", fmt(s.wheelTorque, 0) + " N·m"],
        ...(ev
          ? []
          : [
              ["Engine torque", fmt(s.torque, 0) + " N·m"],
              ["Engine power", fmt(s.power) + " kW"],
              [
                "Clutch wear",
                fmt(Math.min(100, p.clutchWear + s.driveHeat.wearPct), 4) +
                  " %",
              ],
              ["Clutch", fmt(s.box.temperature) + " °C"],
              ["Coolant", fmt(s.engine.thermal.coolant - 273.15) + " °C"],
            ]),
        ...(p.propulsion === "Combustion"
          ? []
          : [
              ["Motor", fmt(pack.torque, 0) + " N·m"],
              ["Motor power", fmt(pack.shaftW / 1000) + " kW"],
              [
                "Battery",
                fmt(pack.soc * 100, 2) + "% / " + fmt(pack.temp) + " °C",
              ],
              [
                "DC bus",
                fmt(pack.volts, 0) + " V / " + fmt(pack.current, 0) + " A",
              ],
              [
                pack.watts < 0 ? "Charging" : "Discharge",
                fmt(Math.abs(pack.watts) / 1000) + " kW",
              ],
              ["Recovered", fmt(pack.recoveredWh, 2) + " Wh"],
            ]),
      ]);
    }
  }
  return update;
}
