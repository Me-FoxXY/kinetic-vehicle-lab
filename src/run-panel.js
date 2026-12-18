import "./run-panel.css";
import {
  keys,
  channels,
  sensorCSV,
  scoreSensors,
  checkSensors,
} from "./physics/road-data.js";
import { tableCSV } from "./physics/dyno.js";
import { download } from "./dyno-panel.js";

const $ = (id) => document.getElementById(id);
const storageKey = "kinetic.runs.1";
const fmt = (n) => (Number.isFinite(n) ? n.toFixed(2) : "—");
const label = (r) =>
  `#${r.id} · ${r.type} · ${Math.round(r.entry.entrySpeed)} km/h · ${r.entry.weather}`;
const description = (r) =>
  [
    r.entry.propulsion === "Electric" ? "EV" : r.entry.engine,
    r.entry.drive,
    r.entry.mass + " kg",
    r.entry.surface,
    r.entry.abs ? "ABS on" : "ABS off",
    r.entry.course,
  ].join(" · ");

function plot(current, baseline) {
  const axis = +$("run-axis").value,
    index = keys.indexOf($("run-signal").value);
  const series = [baseline, current].filter(Boolean);
  const end = Math.max(0.01, ...series.map((s) => s.data.at(-1)[axis]));
  let lo = 0,
    hi = 0;
  for (const run of series)
    for (const row of run.data) {
      lo = Math.min(lo, row[index]);
      hi = Math.max(hi, row[index]);
    }
  if (hi === lo) hi = lo + 1;
  const x = (n) => 68 + (n / end) * 618,
    y = (n) => 14 + (185 * (hi - n)) / (hi - lo);
  const path = (run) =>
    run.data
      .map((row) => x(row[axis]).toFixed(2) + "," + y(row[index]).toFixed(2))
      .join(" ");
  const ticks = Array.from({ length: 5 }, (_, i) => i / 4);
  $("trace-chart").innerHTML =
    ticks
      .map(
        (t) =>
          `<path d="M68 ${14 + 185 * t}H686" stroke="#29353a"/><text x="60" y="${19 + 185 * t}" text-anchor="end">${fmt(hi - (hi - lo) * t)}</text><text x="${x(end * t)}" y="221" text-anchor="${t === 1 ? "end" : "middle"}">${fmt(end * t)}${axis ? " m" : " s"}</text>`,
      )
      .join("") +
    `<polyline points="${path(current)}" stroke="#62ddc3"/>` +
    (baseline
      ? `<polyline points="${path(baseline)}" stroke="#ffac66" stroke-dasharray="6 5"/>`
      : "");
}

export function runPanel(root, open, close, capture) {
  const panel = document.createElement("dialog");
  panel.id = "runs";
  panel.setAttribute("aria-labelledby", "runs-heading");
  panel.innerHTML = `<header><div><small>VEHICLE / TEST DATA</small><h2 id="runs-heading">Run comparison</h2></div><button id="runs-close">Close</button></header>
 <div class="run-bar"><button id="run-save" class="accent">Save current run</button><span id="run-message" role="status"></span></div>
 <div id="run-content" hidden>
 <div class="run-bar"><select aria-label="Saved run" id="run-select"></select><button id="run-pin">Pin baseline</button><button id="run-download">Trace CSV</button><button id="run-delete">Remove</button></div>
 <div id="run-key"></div>
 <div class="run-bar"><select aria-label="Chart channel" id="run-signal"></select><select aria-label="Align by" id="run-axis"><option value="0">Time · s</option><option value="1">Distance · m</option></select></div>
 <svg id="trace-chart" role="img" aria-label="Selected road trace and optional baseline" viewBox="0 0 700 230"></svg>
 <div class="run-scroll"><table id="run-table"></table></div>
 <details><summary>Entry conditions and test results</summary><div class="run-scroll"><table id="run-entry"></table></div></details>
 <details id="sensor-panel"><summary>Validate against sensor CSV</summary>
 <p>Use the selected trace for each file. Load the timing run first. Choose a matching simulation for the independent check and keep the same delay. Positive delay means the sensor lags the simulation.</p>
 <p>Start with time_s or time_ms. Include one or more of speed_kmh, FL_rpm, FR_rpm, RL_rpm, RR_rpm, yaw_rate_deg_s, ax_m_s2 and ay_m_s2. Plain CSV, up to 1 MiB.</p>
 <div class="run-bar"><label>Delay · ms <input id="sensor-delay" type="number" min="-5000" max="5000" value="0" step="any"></label><button id="sensor-reset">Reset timing</button><button id="sensor-export" disabled>Errors CSV</button></div>
 <div class="run-import"><label>1 / Timing run<input id="sensor-timing" type="file" accept=".csv,text/csv"></label><label>2 / Check run<input id="sensor-check" type="file" accept=".csv,text/csv" disabled></label></div>
 <p id="sensor-message" role="status"></p><div class="run-scroll"><table id="sensor-report"></table></div>
 </details></div>`;
  root.append(panel);
  for (const [key, name] of Object.entries(channels))
    $("run-signal").add(new Option(name, key));
  let runs = [],
    pinned,
    serial = 0,
    confirmDelete = false;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (
      saved &&
      Array.isArray(saved.runs) &&
      saved.runs.every(
        (r) =>
          r.entry &&
          r.summary &&
          Array.isArray(r.data) &&
          r.data.length >= 2 &&
          r.data.every(
            (row) =>
              Array.isArray(row) &&
              row.length === keys.length &&
              row.every(Number.isFinite),
          ),
      )
    ) {
      runs = saved.runs;
      pinned = saved.pinned;
      serial = saved.serial;
    }
  } catch {}
  const selected = () => runs.find((r) => r.id === +$("run-select").value);
  const note = (s) => ($("run-message").textContent = s);
  const persist = () => {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({ runs, pinned, serial }),
      );
      note("Saved in this browser · " + runs.length + " / 6");
    } catch {
      note(
        "Browser storage unavailable or full. Changes are in memory only. Export CSV before leaving.",
      );
    }
  };
  function table(id, headers, rows) {
    const el = $(id);
    el.replaceChildren();
    const head = el.createTHead().insertRow();
    for (const text of headers) head.insertCell().textContent = text;
    const body = el.createTBody();
    for (const row of rows) {
      const tr = body.insertRow();
      for (const text of row) tr.insertCell().textContent = text;
    }
  }
  function render(id) {
    confirmDelete = false;
    $("run-delete").textContent = "Remove";
    $("run-content").hidden = !runs.length;
    if (!runs.length) return;
    const select = $("run-select");
    select.replaceChildren(
      ...runs.map((run) => new Option(label(run), run.id)),
    );
    select.value = id ?? runs.at(-1).id;
    const current = selected(),
      base = runs.find((r) => r.id === pinned);
    $("run-pin").textContent =
      base === current ? "Unpin baseline" : "Pin baseline";
    const overlay = base !== current ? base : null;
    const list = overlay ? [current, base] : [current];
    $("run-key").replaceChildren(
      ...list.map((r, i) => {
        const line = document.createElement("div");
        line.textContent =
          (i ? "Baseline " : "Selected ") + label(r) + " · " + description(r);
        return line;
      }),
    );
    plot(current, overlay);
    const stats = [
      ["Stop · m", "stop"],
      ["Peak |ay| · m/s²", "lateral"],
      ["Exit · km/h", "speed"],
      ["Net input · Wh", "energy"],
      ["Time · s", "time"],
      ["Path · m", "distance"],
    ];
    table(
      "run-table",
      ["Measure", "Selected", ...(overlay ? ["Baseline", "Change"] : [])],
      stats.map(([name, key]) => {
        const v = current.summary[key],
          b = overlay?.summary[key];
        return [
          name,
          fmt(v),
          ...(overlay
            ? [fmt(b), v == null || b == null ? "—" : fmt(v - b)]
            : []),
        ];
      }),
    );
    const fields = list.map((r) => ({
      ...r.entry,
      ...(r.trial
        ? {
            peakG: r.trial.peakG,
            peakRoll_deg: r.trial.peakRoll,
            peakYaw_deg_s: r.trial.peakYaw,
            ...(r.type === "Skidpad"
              ? { radius_m: r.trial.radius, peakError_m: r.trial.peakError }
              : {}),
            ...(r.type === "Slalom" ? { spacing_m: r.trial.spacing } : {}),
          }
        : {}),
    }));
    const names = [...new Set(fields.flatMap(Object.keys))];
    table(
      "run-entry",
      ["Field", ...list.map((r) => "#" + r.id)],
      names.map((k) => [k, ...fields.map((f) => f[k] ?? "—")]),
    );
  }
  function show() {
    open();
    panel.showModal();
    panel.scrollTop = 0;
    note("Save a finished test or a snapshot of the current drive.");
    render(selected()?.id);
  }
  $("road-runs").onclick = show;
  $("runs-close").onclick = () => panel.close();
  panel.onclose = close;
  $("run-select").onchange = () => render(selected().id);
  $("run-signal").onchange = $("run-axis").onchange = () =>
    plot(
      selected(),
      runs.find((r) => r.id === pinned && r !== selected()),
    );
  $("run-pin").onclick = () => {
    const id = selected().id;
    pinned = pinned === id ? null : id;
    persist();
    render(id);
  };
  $("run-delete").onclick = () => {
    if (!confirmDelete) {
      confirmDelete = true;
      $("run-delete").textContent = "Confirm removal";
      return;
    }
    const r = selected();
    if (r.id === pinned) pinned = null;
    runs = runs.filter((o) => o !== r);
    persist();
    render();
  };
  $("run-download").onclick = () => {
    const r = selected();
    download(
      "kinetic-run-" + r.id + ".csv",
      tableCSV(
        r.data.map((row) =>
          Object.fromEntries(keys.map((k, i) => [k, row[i]])),
        ),
        keys,
      ),
    );
  };
  $("run-save").onclick = () => {
    if (runs.length >= 6)
      return note("Six saved runs. Remove a run to free a slot.");
    $("run-save").disabled = true;
    capture();
  };
  sensors(selected, table);
  return {
    receive({ run, error }) {
      $("run-save").disabled = false;
      if (error) return note(error);
      run.id = ++serial;
      runs.push(run);
      persist();
      render(run.id);
    },
  };
}

function sensors(selected, table) {
  const timing = $("sensor-timing"),
    check = $("sensor-check"),
    delay = $("sensor-delay"),
    message = $("sensor-message");
  let reference,
    results = [],
    generation = 0;
  function report() {
    table(
      "sensor-report",
      ["Run", "Channel", "n", "Skipped", "Bias", "MAE", "RMSE"],
      results.map((s) => [
        s.stage + " #" + s.run,
        channels[s.channel],
        s.n,
        s.excluded,
        ...[s.bias, s.mae, s.rmse].map((v) => v.toFixed(4)),
      ]),
    );
    $("sensor-export").disabled = !results.length;
  }
  $("sensor-reset").onclick = () => {
    generation++;
    results = [];
    reference = null;
    check.disabled = true;
    timing.disabled = delay.disabled = false;
    message.textContent = "";
    report();
  };
  for (const input of [timing, check])
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      const run = selected(),
        token = ++generation;
      input.value = "";
      results = results.filter((s) => s.stage !== "Check");
      report();
      try {
        if (file.size > 1048576) throw Error("Maximum file size is 1 MiB.");
        const sensor = sensorCSV(await file.text());
        if (token !== generation) return;
        if (input === check) checkSensors(reference, sensor);
        const scores = scoreSensors(run, sensor, delay.valueAsNumber);
        if (input === timing) {
          reference = sensor;
          timing.disabled = delay.disabled = true;
          check.disabled = false;
        }
        results.push(
          ...scores.map((s) => ({
            stage: input === timing ? "Timing" : "Check",
            run: run.id,
            ...s,
          })),
        );
        report();
        message.textContent =
          "Simulation minus measurement · delay locked at " +
          delay.value +
          " ms";
      } catch (e) {
        if (token === generation) message.textContent = e.message;
      }
    };
  $("sensor-export").onclick = () =>
    download(
      "kinetic-sensor-errors.csv",
      tableCSV(results, Object.keys(results[0])),
    );
}
