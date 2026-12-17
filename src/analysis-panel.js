import "./analysis.css";
import { experimentInputs, displayExperiment } from "./experiment-panel.js";
import { layouts } from "./physics/layout.js";
import { download } from "./dyno-panel.js";
import {
  metrics,
  titles,
  notes,
  caution,
  fmt,
  exportStudy,
} from "./analysis-report.js";

const $ = (id) => document.getElementById("an-" + id);
const choices = (values) =>
  Object.entries(values)
    .map(([key, v]) => `<option value="${key}">${v}</option>`)
    .join("");
const palette = [
  "#234368",
  "#246489",
  "#257d96",
  "#28949b",
  "#5fb5a4",
  "#aed2a1",
  "#e6d496",
  "#f7af71",
  "#e17255",
  "#bb4048",
];
const gap = (a, b) => (Number.isFinite(a) && Number.isFinite(b) ? a - b : null);
export function analysisPanel(parent, apply) {
  parent.innerHTML = `<div class="sweep-header"><div><div class="lab-kicker" id="an-model"></div><h1>Engineering analysis</h1></div><div class="lab-row"><button id="an-csv">Export CSV ↓</button><button id="an-report">Save report ↓</button></div></div>
 <div class="an-card an-tools"><div class="an-tabs">${Object.entries(titles)
   .map(([id, name]) => `<button data-study="${id}">${name}</button>`)
   .join("")}</div>
 ${experimentInputs}
 <label id="an-refwrap">Factory reference<select id="an-reference">${choices(Object.fromEntries(Object.entries(layouts).map(([id, d]) => [id, d.name])))}</select></label>
 <div class="an-controls" id="an-point"><label>RPM<input id="an-rpm" type="number" min="600" max="6000" step="50"></label><label>Throttle %<input id="an-throttle" type="number" min="0" max="100"></label></div>
 <div class="an-controls" id="an-goal"><label>Maximise<select id="an-objective"><option value="torque_Nm">Torque</option><option value="efficiency_pct">Efficiency</option></select></label><label>Limit · bar<input id="an-limit" type="number" min="1" max="400" value="120"></label></div><button class="accent" id="an-run">Run study</button></div>
 <div id="an-progress" role="status"></div><div class="an-layout" id="an-experiment" hidden></div>
 <div class="an-layout" id="an-output" hidden>
 <div class="an-card an-main">
 <div class="an-row"><div><div class="lab-kicker" id="an-kind"></div><h2 id="an-heading"></h2></div><div class="lab-row">
 <select id="an-source" aria-label="Map source"><option value="a">Configured</option><option value="b">Reference</option><option value="delta">Difference</option></select>
 <select id="an-metric" aria-label="Map measurement">${choices(Object.fromEntries(Object.entries(metrics).map(([k, [name, unit]]) => [k, name + (unit ? " · " + unit : "")])))}</select></div></div>
 <div id="an-map"></div><div id="an-scale"></div><div id="an-summary"></div><p id="an-note"></p>
 </div>
 <aside class="an-card an-detail"><div class="lab-kicker">SELECTED POINT</div><h2 id="an-selected"></h2><button id="an-apply" class="accent full-button">Apply best timing & AFR</button><div id="an-values"></div></aside></div>
 <p class="an-caution">${caution}</p>`;
  let seed,
    worker,
    result,
    options,
    index,
    study = "compare";
  const tabs = parent.querySelectorAll("[data-study]");
  const close = () => {
    worker?.terminate();
    worker = null;
  };
  const controls = ["reference", "rpm", "throttle", "objective", "limit"];
  let csv = "";
  $("file").onchange = async () => {
    const f = $("file").files[0];
    csv = "";
    if (f && f.size <= 65536) {
      try {
        const data = await f.text();
        if ($("file").files[0] !== f) return;
        csv = data;
      } catch {
        csv = "";
      }
    }
    if (study === "validate") run();
  };
  $("data").onchange = $("fault").onchange = $("duration").onchange = run;
  function run() {
    close();
    $("output").hidden = $("experiment").hidden = true;
    const validate = study === "validate",
      endurance = study === "endurance";
    $("dyno").hidden = !validate;
    $("end").hidden = !endurance;
    $("upload").hidden = $("data").value !== "custom";
    $("fault").querySelector('[value="timing"]').disabled =
      seed.config.period !== 720;
    if (seed.config.period !== 720 && $("fault").value === "timing")
      $("fault").value = "current";
    $("csv").disabled = $("report").disabled = true;
    const compare = study === "compare",
      tune = study === "tune";
    for (const opt of $("metric").options)
      opt.hidden =
        study !== "scenarios" &&
        ["leaked_mL", "head_C", "coolant_C"].includes(opt.value);
    if ($("metric").selectedOptions[0].hidden) $("metric").value = "peak_bar";
    $("point").hidden = compare || validate;
    $("goal").hidden = !tune;
    $("refwrap").hidden = $("source").hidden = !compare;
    for (const tab of tabs)
      tab.setAttribute("aria-pressed", tab.dataset.study === study);
    options = { study };
    if (validate && $("data").value === "custom") {
      if (!csv) {
        $("progress").textContent =
          "Choose a local CSV up to 64 KB with rpm and torque_Nm columns, 4–40 full-throttle readings.";
        return;
      }
      options.csv = csv;
    }
    if (endurance) {
      options.fault = $("fault").value;
      options.seconds = Number($("duration").value);
    }
    for (const id of controls) {
      const el = $(id);
      if (el.closest("[hidden]")) continue;
      if (el.type === "number" && (!el.value || !el.checkValidity())) {
        $("progress").textContent =
          `Enter a valid ${id} from ${el.min} to ${el.max} in steps of ${el.step || 1}.`;
        return;
      }
      options[id] = el.type === "number" ? Number(el.value) : el.value;
    }
    $("progress").textContent = "Preparing independent engine runs…";
    worker = new Worker(
      new URL("./physics/analysis-worker.js", import.meta.url),
      { type: "module" },
    );
    const fail = (message) => {
      close();
      $("progress").textContent = message;
    };
    worker.onerror = (e) => fail(e.message || "Unable to start analysis.");
    worker.onmessage = ({ data }) => {
      if (data.error) return fail(data.error);
      if (!data.result) {
        $("progress").textContent =
          `Calculating · ${data.done} / ${data.total}`;
        return;
      }
      result = data.result;
      close();
      $("progress").textContent = "";
      $("csv").disabled = $("report").disabled = false;
      if (study === "convergence") {
        const div = $("experiment");
        div.hidden = false;
        div.innerHTML = `<div class="an-card convergence">
          <div class="lab-kicker">GRID REFINEMENT · ENGINEERING</div><h2>${result.summary}</h2>
          <table><thead><tr><th>Crank step</th>${result.rows.map((r) => `<th>${r.step_deg}°</th>`).join("")}</tr></thead>
          <tbody>${[
            ["Samples", "samples"],
            ["Peak · bar", "peak_bar"],
            ["Δ peak · bar", "delta_peak_bar"],
            ["Loop work · J", "work_J"],
            ["Δ work · J", "delta_work_J"],
            ["Heat release · J", "release_J"],
            ["Wall heat · J", "wall_J"],
            ["Blow-by · J", "blowby_J"],
            ["Closed work · J", "closed_work_J"],
            ["Δ internal · J", "delta_U_J"],
            ["Residual · mJ", "residual_mJ"],
            ["Loop error · mJ", "work_error_mJ"],
          ]
            .map(
              ([label, key]) =>
                `<tr><th>${label}</th>${result.rows.map((r) => `<td>${key.endsWith("mJ") ? r[key].toExponential(2) : fmt(r[key], key === "samples" ? 0 : 3)}</td>`).join("")}</tr>`,
            )
            .join("")}</tbody></table>
          <p>${notes.convergence}</p></div>`;
        return;
      }
      if (validate || endurance) return displayExperiment(result, apply);
      $("output").hidden = false;
      index = compare
        ? 4
        : tune
          ? Math.max(
              0,
              result.rows.findIndex((r) => r.label === "Best"),
            )
          : 4;
      $("note").textContent = notes[study];
      $("apply").hidden = !result.best;
      if (result.best)
        $("apply").textContent =
          `Apply best · ${result.best.dieselAdvance ?? result.best.spark}° BTDC / ${result.best.afr} AFR`;
      render();
    };
    worker.postMessage({ seed, options });
  }
  function render() {
    const { rows, baseline, best } = result,
      compare = study === "compare",
      tune = study === "tune";
    const key = $("metric").value,
      [title, unit, precision] = metrics[key],
      source = $("source").value;
    const points = compare ? rows.filter((_, i) => i % 2 === 0) : rows;
    const ref = (i) => (compare ? rows[2 * i + 1] : (baseline ?? rows[0]));
    const values = points.map((r, i) =>
      !compare || source === "a"
        ? r[key]
        : source === "b"
          ? ref(i)[key]
          : gap(r[key], ref(i)[key]),
    );
    const valid = values.filter(Number.isFinite);
    const flat =
      valid.length &&
      fmt(Math.min(...valid), precision) === fmt(Math.max(...valid), precision);
    let low = Math.min(...valid),
      high = Math.max(...valid);
    if (compare && source === "delta") {
      high = Math.max(Math.abs(low), Math.abs(high));
      low = -high;
    }
    const label = (r) =>
      compare
        ? `${r.rpm} RPM · ${r.throttle_pct}%`
        : tune
          ? `${r.timing_deg}° BTDC · ${r.afr_target} AFR`
          : r.label;
    const row = points[index],
      b = ref(index),
      diesel = seed.config.model === "D4";
    $("kind").textContent = compare
      ? "THROTTLE × RPM"
      : tune
        ? `AFR × ${diesel ? "INJECTION" : "SPARK"} ADVANCE`
        : "AUTOMATED TESTS · 2 s EACH";
    $("heading").textContent = compare
      ? `${seed.config.model} vs ${options.reference}`
      : `${options.rpm} RPM · ${options.throttle}% throttle`;
    const cols = compare ? 9 : 5,
      d = precision;
    const tiles = points
      .map((r, i) => {
        const v = values[i],
          shade = Number.isFinite(v)
            ? flat
              ? 4
              : Math.round((9 * (v - low)) / (high - low || 1))
            : -1;
        const info = `${label(r)} · ${title} ${fmt(v, precision)} ${unit} · ${r.status}`;
        const style = `--tile:${palette[shade] || "#303739"};--ink:${shade < 3 || shade === 9 ? "#fff" : "#111b22"}`;
        const button = `<button data-point="${i}" title="${info}" aria-label="${info}" aria-pressed="${i === index}" style="${style}" class="${tune && r.status !== "Eligible" ? "an-rejected" : ""}">${fmt(v, d)}</button>`;
        if (!compare && !tune)
          return `<button class="an-case" data-point="${i}" aria-pressed="${i === index}"><span>${r.label}</span><i style="width:${Number.isFinite(v) ? (Math.abs(v) * 98) / Math.max(Math.abs(low), Math.abs(high), 1e-9) : 0}%;background:${palette[shade]}"></i><b>${fmt(v, precision)} ${unit}</b></button>`;
        return (
          (i % cols === 0
            ? `<span>${compare ? r.throttle_pct + "%" : r.afr_target}</span>`
            : "") + button
        );
      })
      .join("");
    $("map").innerHTML =
      compare || tune
        ? `<div class="an-grid" style="--cols:${cols}">${tiles}<span></span>${points
            .slice(0, cols)
            .map((r) => `<span>${compare ? r.rpm : r.timing_deg + "°"}</span>`)
            .join("")}</div>`
        : tiles;
    $("scale").innerHTML = flat
      ? `${fmt(valid[0], precision)} ${unit} · Constant at displayed precision`
      : valid.length
        ? `<span>${fmt(low, precision)} ${unit}</span><i style="background:linear-gradient(90deg,${palette.join(",")})"></i><span>${fmt(high, precision)} ${unit}</span>`
        : "Unavailable for this engine or operating range";
    const winner = points.find((r) => r.label === "Best");
    const maxIndex = values.indexOf(Math.max(...valid));
    $("summary").textContent = compare
      ? `45 matched points${flat || maxIndex < 0 ? "" : ` · Highest ${title.toLowerCase()} at ${label(points[maxIndex])}`}`
      : tune
        ? `${points.filter((r) => r.status === "Eligible").length} of 25 eligible · ${best ? `Best ${metrics[options.objective][0].toLowerCase()} at ${label(winner)}` : "No eligible candidate"} · Stripes mark exclusions`
        : `${row.inputs || "Configured baseline"} · ${fmt(row.elapsed_s, 2)} s · ${row.status}`;
    $("selected").textContent = label(row);
    $("values").innerHTML =
      `<div><span>${tune ? row.status : "Measure"}</span><span>${compare ? row.model : tune ? "Test" : "Case"}</span><span>${compare ? b.model : "Base"}</span><span>Δ</span></div>` +
      Object.entries(metrics)
        .filter(
          ([k]) =>
            study === "scenarios" ||
            !["leaked_mL", "head_C", "coolant_C"].includes(k),
        )
        .map(([k, [name, u, n]]) => {
          const diff = gap(row[k], b[k]);
          return `<div class="${key === k ? "an-active" : ""}"><span>${name} <small>${u}</small></span><b>${fmt(row[k], n)}</b><b>${fmt(b[k], n)}</b><b>${diff >= 0.5 * 10 ** -n ? "+" : ""}${fmt(diff, n)}</b></div>`;
        })
        .join("");
  }
  $("map").onclick = (e) => {
    const button = e.target.closest("button[data-point]");
    if (!button) return;
    index = Number(button.dataset.point);
    const scroll = $("map").scrollLeft;
    render();
    $("map").scrollLeft = scroll;
    $("map")
      .querySelector('[aria-pressed="true"]')
      .focus({ preventScroll: true });
  };
  $("source").onchange = $("metric").onchange = render;
  $("run").onclick = run;
  for (const id of controls) $(id).onchange = run;
  tabs.forEach(
    (tab) =>
      (tab.onclick = () => {
        study = tab.dataset.study;
        if (study === "endurance" && $("fault").value === "starvation")
          $("rpm").value = 3000;
        $("metric").value =
          study === "compare"
            ? "peak_bar"
            : study === "tune"
              ? $("objective").value
              : "leaked_mL";
        run();
      }),
  );
  $("objective").onchange = () => {
    $("metric").value = $("objective").value;
    run();
  };
  $("apply").onclick = () => apply(result.best);
  for (const html of [true, false])
    $(html ? "report" : "csv").onclick = () =>
      download(
        `kinetic-${result.rows[0].model}-${study}.${html ? "html" : "csv"}`,
        exportStudy(seed, options, result, html),
        html ? "text/html;charset=utf-8" : "text/csv",
      );
  return {
    open(s) {
      seed = s;
      $("model").textContent =
        `${layouts[s.config.model].name}   /   ${s.config.fidelity}`.toUpperCase();
      if (!$("reference").dataset.ready) {
        $("reference").value = s.config.model === "I4" ? "V8" : "I4";
        $("reference").dataset.ready = "1";
      }
      $("rpm").value = Math.max(
        600,
        Math.min(6000, Math.round(s.rpm / 50) * 50),
      );
      $("throttle").value = Math.round(s.config.throttle);
      run();
    },
    close,
  };
}
