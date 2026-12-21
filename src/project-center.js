import "./project-center.css";
import {
  blueprints,
  blueprint,
  project,
  readProject,
  roadChoices,
} from "./physics/projects.js";
import { layouts } from "./physics/layout.js";
import { normalize, geometry } from "./physics/engine.js";
import { busSnapshot, hex, wiring } from "./physics/network.js";
import { download } from "./dyno-panel.js";

const $ = (id) => document.getElementById(id);
const options = (values) =>
  values.map((v, i) => `<option value="${i}">${v}</option>`).join("");
const field = (id, title, values) =>
  `<label>${title}<select id="${id}">${options(values)}</select></label>`;
const number = (id, title, min, max, step = 1) =>
  `<label>${title}<input type="number" required id="design-${id}" min="${min}" max="${max}" step="${step}"></label>`;
const fields = [
  ["bore", "Bore · mm", 65, 110, 0.1],
  ["stroke", "Stroke · mm", 50, 110, 0.1],
  ["rod", "Rod · mm", 120, 180, 0.1],
  ["compression", "Compression", 7, 22, 0.1],
  ["mass", "Mass · kg", 240, 2600],
  ["wheelbase", "Wheelbase · m", 1.3, 3.2, 0.01],
  ["track", "Track · m", 0, 1.95, 0.01],
  ["cg", "CG · m", 0.3, 0.8, 0.01],
];
const key = "kinetic.designs.v1";
const models = Object.keys(layouts),
  architectures = Object.keys(blueprints);
const fixed = (n) => (Number.isFinite(n) ? n.toFixed(2) : "—");
const read = (id) => $(id).selectedIndex;
const status = (text) => ($("project-status").textContent = text);
const stored = () => {
  try {
    const data = JSON.parse(localStorage.getItem(key));
    return Array.isArray(data)
      ? data.filter((d) => typeof d?.name === "string")
      : [];
  } catch {
    return [];
  }
};
function renderPlot(result) {
  const { rows, xunit, unit } = result;
  const lo = Math.min(...rows.map((r) => r.input)),
    hi = Math.max(...rows.map((r) => r.input));
  const max = Math.max(0.01, ...rows.map((r) => Math.abs(r.residual)));
  const dots = rows
    .map((r) => {
      const x = 70 + (555 * (r.input - lo)) / (hi - lo || 1),
        y = 102 - (76 * r.residual) / max;
      return `<circle cx="${x}" cy="${y}" r="4.2" fill="${r.set === "Check" ? "#6df1ce" : "#f8a466"}" opacity=".85"><title>${r.input.toFixed(1)} ${xunit} · ${fixed(r.residual)} ${unit} · ${r.set}</title></circle>`;
    })
    .join("");
  $("evidence-output").innerHTML =
    `<h3>${result.source}</h3><p>${result.fit}</p>
 <div class="pc-cards">${[
   ["Baseline RMSE", fixed(result.baseline.rmse)],
   ["Check RMSE", fixed(result.rmse)],
   ["Check bias", fixed(result.bias)],
 ]
   .map(([k, v]) => `<div>${k}<b>${v} ${unit}</b></div>`)
   .join("")}</div>
 <p>${result.checkCount} check points · mean absolute error ${fixed(result.mae)} ${unit} · largest error ${fixed(result.maxError)} ${unit}</p>
 <p>95% bootstrap interval for check RMSE · ${fixed(result.lower)} – ${fixed(result.upper)} ${unit}</p>
 <svg viewBox="0 0 654 222" role="img" aria-label="Predicted minus measured residuals">
 <path d="M65 26H635M65 178H635" stroke="#31414a"/><path d="M65 102H635" stroke="#758591" stroke-dasharray="4 3"/>
 <g fill="#bfced4" font-size="13"><text x="5" y="31">+${fixed(max)}</text><text x="34" y="106">0</text><text x="5" y="183">−${fixed(max)}</text><text x="66" y="207">${lo.toFixed(1)}</text><text x="630" text-anchor="end" y="207">${hi.toFixed(1)}</text><text x="340" text-anchor="middle" y="207">Input · ${xunit}</text></g>${dots}</svg>
 <p>Residual in ${unit} · prediction minus observation · <span style="color:#f8a466">● Fit</span> &nbsp; <span style="color:#6df1ce">● Check</span></p>
 <details><summary>View ${rows.length} readings</summary><table><thead><tr><th>${xunit}</th><th>${result.reference === "load" ? "Target" : "Measured"}</th><th>Baseline</th><th>Fit</th><th>Error</th><th>Set</th></tr></thead><tbody>${rows.map((r) => `<tr>${[r.input, r.measured, r.baseline, r.predicted, r.residual].map((v) => `<td>${fixed(v)}</td>`).join("")}<td>${r.set}</td></tr>`).join("")}</tbody></table></details>`;
}
export function projectCenter(labs, state, load, send) {
  $("explore").insertAdjacentHTML(
    "afterend",
    '<button id="projects" title="Projects, diagnostics and validation">Projects</button>',
  );
  document.body.insertAdjacentHTML(
    "beforeend",
    `<dialog id="project-center" aria-labelledby="pc-title">
 <header><strong id="pc-title">Kinetic <span>/ Projects</span></strong><button id="pc-close" aria-label="Close projects">✕</button></header>
 <nav>${["Builder", "Diagnostics", "Validation", "Optimize"].map((v, i) => `<button data-project="${i}">${v}</button>`).join("")}</nav>
 <main>
 <section id="pc-build">
 <div class="pc-row"><label>Project name<input id="design-name" maxlength="64"></label>${field("design-type", "Vehicle preset", architectures)}</div>
 <div class="pc-cards" id="pc-spec"></div>
 <h3>Engine geometry</h3>
 <div class="pc-row">${field(
   "design-model",
   "Layout",
   models.map((k) => layouts[k].name),
 )}${field("design-induction", "Induction", ["Natural", "Turbo", "Supercharger"])}</div>
 <div class="pc-grid">${fields
   .slice(0, 4)
   .map((f) => number(...f))
   .join("")}</div>
 <h3>Vehicle geometry</h3>
 <div class="pc-grid">${fields
   .slice(4)
   .map((f) => number(...f))
   .join("")}</div>
 <div class="pc-row">${["propulsion", "drive", "transmission"].map((k, i) => field("design-" + k, ["Powertrain", "Drive", "Gearbox"][i], roadChoices[k])).join("")}</div>
 <p id="design-note"></p>
 <div class="pc-actions"><button id="apply-design" class="pc-primary">Apply to simulator</button><button id="save-design">Save copy</button><button id="export-design">Export JSON</button><label class="pc-file">Import JSON<input type="file" id="import-design" accept=".json"></label></div>
 <h3>Local designs</h3>
 <div class="pc-actions"><button id="recover-design" disabled>Recover draft</button><small id="draft-state">Valid edits are kept in this tab.</small></div>
 <div class="pc-row"><select aria-label="Local designs" id="design-list"></select><button id="load-design">Open copy</button><button id="delete-design">Delete</button></div>
 </section>
 <section id="pc-bus" hidden>
 <div class="pc-row">${field("loom", "Boost sensor circuit", wiring)}<button id="clear-dtc">Clear freeze frame</button></div>
 <p id="pc-help"></p>
 <div id="pc-signals"></div><p id="pc-codes"></p>
 <h3>OBD-II · live CAN frames</h3>
 <p>Virtual 11-bit bus · mode 01 · request 7DF → response 7E8</p>
 <div class="pc-scroll"><table><thead><tr><th>Signal</th><th>Reading</th><th>Request</th><th>Reply</th></tr></thead><tbody id="pc-frames"></tbody></table></div>
 </section>
 <section id="pc-check" hidden>
 <div class="pc-row">${field("pc-reference", "Reference", ["Engine · GX200", "Vehicle · historical stops", "Engine · import CSV", "Vehicle · import CSV", "EPA · Toyota dynamometer", "EPA · Camry road load", "EPA · Fuel and efficiency fit"])}<input aria-label="Measured CSV" id="measured-file" type="file" hidden accept=".csv"></div>
 <p id="pc-format"></p>
 <div class="pc-actions"><button id="run-fit" class="pc-primary">Run validation</button><button id="save-report" disabled>Export report</button></div><div id="evidence-output"></div>
 </section>
 <section id="pc-opt" hidden>
 <div class="pc-row">${field("study-goal", "Objective", ["Maximize mean torque", "Maximize mean efficiency", "Minimize stopping distance"])}
 <label id="pressure-label">Peak cylinder pressure · bar<input id="study-limit" type="number" min="1" max="300" value="140" required></label></div>
 <p id="study-info"></p>
 <div class="pc-actions"><button class="pc-primary" id="run-study">Run search</button><button id="cancel-study" hidden>Cancel</button><button id="draft-study" disabled>Use best in Builder</button><button id="save-study" disabled>Export JSON</button></div>
 <div id="study-results"></div>
 </section>
 </main>
 <footer><span role="status" id="project-status"></span><span id="offline-state"></span></footer>
 </dialog>`,
  );
  const dialog = $("project-center");
  let design, worker, report;
  const recovery = "kinetic.recovery.v1";
  function remember() {
    if (!dialog.open) return;
    let data;
    try {
      data = collect();
    } catch {
      return;
    }
    try {
      sessionStorage.setItem(recovery, JSON.stringify(data));
      $("recover-design").disabled = false;
      $("draft-state").textContent = "Saved in this tab · " + data.name;
    } catch {
      $("draft-state").textContent =
        "Storage unavailable. Export JSON instead.";
    }
  }
  $("pc-build").addEventListener("change", (e) => {
    if (e.target.id.startsWith("design-") && e.target.id !== "design-list")
      remember();
  });
  $("recover-design").onclick = () => {
    try {
      const d = readProject(
        sessionStorage.getItem(recovery) ?? "",
        labs.ranges,
      );
      fill(d);
      status("Recovered · review the draft before applying");
    } catch {
      status("No valid draft in this tab");
    }
  };
  function renderLibrary() {
    try {
      $("recover-design").disabled = !sessionStorage.getItem(recovery);
    } catch {
      $("recover-design").disabled = true;
    }
    const data = stored();
    $("design-list").replaceChildren(
      ...data.map((x, i) => new Option(x.name, i)),
    );
    for (const k of ["load-design", "delete-design", "design-list"])
      $(k).disabled = !data.length;
  }
  function fill(d) {
    resetStudy();
    design = d;
    $("design-name").value = d.name;
    $("design-type").selectedIndex = architectures.indexOf(
      d.vehicle.architecture,
    );
    $("design-model").selectedIndex = models.indexOf(d.engine.model);
    $("design-induction").selectedIndex = ["natural", "turbo", "super"].indexOf(
      d.engine.induction,
    );
    for (const [k] of fields)
      $("design-" + k).value = d.engine[k] ?? d.vehicle[k];
    for (const k of ["drive", "transmission", "propulsion"])
      $("design-" + k).selectedIndex = roadChoices[k].indexOf(d.vehicle[k]);
    preview();
  }
  function collect() {
    const engine = {
        ...design.engine,
        induction: ["natural", "turbo", "super"][read("design-induction")],
      },
      vehicle = { ...design.vehicle };
    for (const [k] of fields) {
      const el = $("design-" + k);
      if (el.disabled) continue;
      if (!el.checkValidity()) throw Error("Check " + k + " range");
      (k in engine ? engine : vehicle)[k] = el.valueAsNumber;
    }
    for (const k of ["drive", "transmission", "propulsion"])
      vehicle[k] = roadChoices[k][read("design-" + k)];
    return project($("design-name").value, engine, vehicle, labs.ranges);
  }
  function preview() {
    const bike = design.vehicle.architecture === "Motorcycle",
      ev = read("design-propulsion") === 2,
      rotary = design.engine.period === 1080;
    for (const k of ["bore", "stroke", "rod", "compression"])
      $("design-" + k).disabled = ev || (rotary && k !== "compression");
    for (const k of ["mass", "wheelbase", "track", "drive"])
      $("design-" + k).disabled = bike;
    $("design-model").disabled = $("design-induction").disabled = ev;
    $("design-transmission").disabled = ev;
    $("design-note").textContent =
      (bike
        ? "Rider-assisted single track · paired readings represent half a tyre each. "
        : ev
          ? "Engine selection is retained for the separate bench. "
          : "") +
      "Applying resets the engine and vehicle. Save a copy to keep this configuration.";
    try {
      const { engine: e, vehicle: v } = collect();
      const displacement = geometry(e).swept * e.count * 1000;
      $("pc-spec").innerHTML = [
        [
          "Power unit",
          ev ? v.motorKW + " kW" : e.model + " · " + fixed(displacement) + " L",
        ],
        ["Front load", Math.round((v.mass * v.front * 9.80665) / 100) + " N"],
        ["Drag area", fixed(v.area * v.drag) + " m²"],
      ]
        .map(([name, v]) => `<div>${name}<b>${v}</b></div>`)
        .join("");
      status("Draft · changes apply only when requested");
    } catch (e) {
      status(e.message);
      $("pc-spec").replaceChildren();
    }
  }
  function safe(action) {
    return async () => {
      try {
        await action();
      } catch (e) {
        status(e.message);
      }
    };
  }
  $("design-type").onchange = () => {
    const name = architectures[read("design-type")];
    fill({ name, ...blueprint(name) });
  };
  $("design-model").onchange = () => {
    design.engine = normalize({ model: models[read("design-model")] });
    for (const [k] of fields.slice(0, 4))
      $("design-" + k).value = design.engine[k];
    $("design-induction").selectedIndex = ["natural", "turbo", "super"].indexOf(
      design.engine.induction,
    );
    preview();
  };
  $("pc-build").oninput = (e) => {
    resetStudy();
    if (e.target.id === "design-name" || e.target.type === "number") remember();
    if (e.target.id.startsWith("design-") && e.target.id !== "design-list")
      preview();
  };
  $("save-design").onclick = safe(() => {
    const data = stored();
    if (data.length >= 32)
      throw Error("Library full · delete or export a design first");
    data.unshift(collect());
    localStorage.setItem(key, JSON.stringify(data));
    renderLibrary();
    status("Saved on this browser");
  });
  $("load-design").onclick = safe(() =>
    fill(
      readProject(JSON.stringify(stored()[read("design-list")]), labs.ranges),
    ),
  );
  $("delete-design").onclick = safe(() => {
    const i = read("design-list"),
      data = stored();
    if (!confirm("Delete local design “" + data[i].name + "”?")) return;
    data.splice(i, 1);
    localStorage.setItem(key, JSON.stringify(data));
    renderLibrary();
    status("Local copy removed");
  });
  $("apply-design").onclick = safe(() => {
    if (state().workshop.removed.length || labs.liveRoad()?.locked)
      throw Error("Finish service before changing designs");
    const d = collect();
    document.querySelector("button[data-lab=engine]").click();
    labs.setProfile(d.vehicle);
    load(d.engine);
    dialog.close();
  });
  $("export-design").onclick = safe(() =>
    download(
      "kinetic-project.json",
      JSON.stringify(collect(), null, 2),
      "application/json",
    ),
  );
  $("import-design").onchange = safe(async () => {
    const file = $("import-design").files[0];
    $("import-design").value = "";
    if (!file) return;
    if (file.size > 100000) throw Error("File too large");
    fill(readProject(await file.text(), labs.ranges));
    status("Imported draft · review before applying");
  });
  function bus() {
    const car = labs.liveRoad(),
      s = car?.engine ?? state();
    if (!s) return;
    const { pin, frames, offline } = busSnapshot(s, car?.speed ?? 0);
    $("loom").disabled = $("clear-dtc").disabled = !labs.engine();
    $("pc-help").textContent = labs.engine()
      ? "Probe the 5 V sensor circuit. An invalid signal cancels boost demand with ECU feedback enabled."
      : "Read-only snapshot · switch to Engine to inject a wiring fault.";
    $("pc-signals").innerHTML = `<div class="pc-cards">${[
      ["5 V feed", pin.supply],
      ["Ground", pin.ground],
      ["Sensor out", pin.sensor],
      ["ECU pin", pin.pin],
    ]
      .map(([name, v]) => `<div>${name}<b>${fixed(v)} V</b></div>`)
      .join("")}</div>`;
    const f = s.freezeFrame;
    $("pc-codes").textContent =
      (s.codes.map((c) => c.code + " · " + c.label).join(" / ") ||
        "No active codes") +
      (f
        ? " | First fault " +
          f.code +
          " at " +
          fixed(f.time) +
          " s · " +
          Math.round(f.rpm) +
          " rpm"
        : "");
    $("pc-frames").innerHTML = frames
      .map(
        (r) =>
          `<tr><td>${r.label}</td><td>${fixed(r.value)} ${r.unit}</td><td><code>${hex(r.request.slice(0, 3))}</code></td><td><code>${hex(r.response)}</code></td></tr>`,
      )
      .join("");
    status(
      offline
        ? "CAN disconnected · ECU replies unavailable"
        : "Simulation bus · " +
            (car ? "vehicle" : "engine") +
            " · " +
            fixed(s.simTime) +
            " s",
    );
  }
  $("loom").onchange = () => {
    labs.invalidate();
    send("config", { loom: read("loom") });
  };
  $("clear-dtc").onclick = () => send("clearCodes");
  const tick = () => {
    if (dialog.open && !$("pc-bus").hidden) bus();
  };
  const reference = () => {
    const i = read("pc-reference");
    $("measured-file").hidden = i !== 2 && i !== 3;
    $("pc-format").textContent = [
      "Honda GX200 chart readings · two factory fit points and six check speeds.",
      "R cars · 1920s stops. Compare a simulated neutral brake test with a fitted delay and deceleration model. Historical distances include unknown conditions.",
      "CSV · rpm,torque_Nm · 4–40 positive full-load readings. Fits charge scale on the current engine.",
      "CSV · speed_kmh,distance_m · 6–60 stops. Odd rows fit a delay and constant deceleration, even rows check the fit. Baseline uses the configured vehicle on a flat bench.",
      "EPA Tier 2 · 37 high-load dynamometer observations in 14 speed bins. Fixed 2.5 L inline-four approximation. Alternate speed groups fit and check charge scale.",
      "EPA 2024 Camry · target forces from published coefficients. Compare current rolling resistance and drag, then fit drag area only. These are calculated targets.",
      "Compare the Toyota high-load engine against a fuel and efficiency calibration. Inspect the loss breakdown in the report. This fit applies only to this reference.",
    ][i];
    $("evidence-output").replaceChildren();
    $("save-report").disabled = true;
    report = null;
  };
  $("pc-reference").onchange = $("measured-file").onchange = reference;
  reference();
  const busy = (flag) => {
    for (const id of [
      "run-fit",
      "pc-reference",
      "measured-file",
      "run-study",
      "study-goal",
      "study-limit",
    ])
      $(id).disabled = flag;
  };
  $("run-fit").onclick = safe(async () => {
    reference();
    const i = read("pc-reference"),
      file = $("measured-file").files[0];
    const imported = i === 2 || i === 3;
    if (imported && (!file || file.size > 100000))
      throw Error("Select a CSV under 100 kB");
    const data = {
      type: ["engine", "road", "engine", "road", "toyota", "load", "energy"][i],
      seed: state(),
      road: labs.profile(),
      csv: imported ? await file.text() : "",
    };
    if (imported && !data.csv.trim()) throw Error("Empty CSV");
    startWorker(data, (result) => {
      report = {
        ...result,
        engine: data.seed.config,
        vehicle: data.road,
        version: "1.0.0-rc.3",
      };
      renderPlot(report);
      if (report.reference === "energy") {
        const r = report.rows.at(-1);
        $("evidence-output").insertAdjacentHTML(
          "beforeend",
          `<h3>High-speed check · ${r.input} rpm</h3><p>Raw indicated torque ${fixed(r.indicated_Nm)} N·m · friction ${fixed(r.friction_Nm)} N·m · accessories ${fixed(r.accessories_Nm)} N·m</p><p>Measured fuel ${fixed(r.measuredFuel_g_s)} g/s · raw ${fixed(r.rawFuel_g_s)} g/s · fitted ${fixed(r.predictedFuel_g_s)} g/s</p><p>Measured torque ${fixed(r.measured)} N·m · estimate ${fixed(r.predicted)} N·m · residual ${fixed(r.residual)} N·m</p>`,
        );
      }
      $("save-report").disabled = false;
      status("Validation complete · setup unchanged");
    });
  });
  function stopWorker() {
    busy(false);
    worker?.terminate();
    worker = null;
    $("cancel-study").hidden = true;
    for (const b of dialog.querySelectorAll("[data-project]"))
      b.disabled = false;
  }
  function startWorker(data, done) {
    if (worker) return;
    worker = new Worker(
      new URL("./physics/evidence-worker.js", import.meta.url),
      { type: "module" },
    );
    busy(true);
    for (const b of dialog.querySelectorAll("[data-project]"))
      b.disabled = true;
    $("cancel-study").hidden = data.type !== "optimize";
    status("Running independent simulations…");
    worker.onerror = () => {
      stopWorker();
      status("Simulation worker failed");
    };
    worker.onmessage = ({ data: m }) => {
      if (m.completed) {
        status("Evaluating " + m.completed + " / " + m.count);
        return;
      }
      stopWorker();
      if (m.error) status(m.error);
      else done(m.result);
    };
    worker.postMessage(data);
  }
  let study;
  function resetStudy() {
    study = null;
    $("study-results").replaceChildren();
    $("draft-study").disabled = $("save-study").disabled = true;
    const stop = read("study-goal") === 2;
    $("pressure-label").hidden = stop;
    $("study-info").textContent = stop
      ? "Compare front bias and ABS thresholds on a level bench at the selected entry speed. Each stop uses neutral, ABS and 85% braking."
      : "Test timing with air–fuel ratio or diesel rail pressure at 1,800, 3,000 and 4,500 rpm. Each point uses 80% throttle. Reject knock, valve contact and excess pressure.";
  }
  $("study-goal").onchange = $("study-limit").oninput = resetStudy;
  resetStudy();
  $("cancel-study").onclick = () => {
    stopWorker();
    status("Cancelled · draft unchanged");
  };
  $("run-study").onclick = safe(() => {
    resetStudy();
    const draft = collect();
    const goal = ["torque", "efficiency", "distance"][read("study-goal")];
    const stop = goal === "distance";
    if (!stop && !$("study-limit").reportValidity()) return;
    const seed = { ...state(), config: draft.engine };
    startWorker(
      {
        type: "optimize",
        seed,
        road: draft.vehicle,
        goal,
        limit: $("study-limit").valueAsNumber,
      },
      (result) => {
        study = { ...result, draft, version: "1.0.0-rc.3" };
        const { best, baseline, rows } = study;
        const unit = stop ? "m" : goal === "torque" ? "N·m" : "%";
        const gain = best
          ? (best.score - baseline.score) * (stop ? -1 : 1)
          : null;
        const labels = stop
          ? ["Bias %", "Slip %", "Time s", "Yaw °/s"]
          : [
              draft.engine.model === "D4" ? "SOI °" : "Spark °",
              draft.engine.model === "D4" ? "Rail bar" : "AFR",
              "Peak bar",
              "Knock",
            ];
        const [a, b, c, d] = labels;
        $("study-results").innerHTML =
          `<div class="pc-cards"><div>Baseline<b>${fixed(baseline.score)} ${unit}</b></div><div>Best eligible<b>${fixed(best?.score)} ${unit}</b></div><div>Gain<b>${fixed(gain)} ${goal === "efficiency" ? "pp" : unit}</b></div></div>
      <div class="pc-scroll"><table><thead><tr>${[a, b, unit, c, d, "Result"].map((l) => "<th>" + l + "</th>").join("")}</tr></thead><tbody>${rows.map((r, i) => `<tr>${[...Object.values(r.patch), r.score, stop ? r.elapsed : r.pressure, stop ? r.peakYaw : r.knock].map((v) => "<td>" + fixed(v) + "</td>").join("")}<td>${r.baseline ? "Base · " : ""}${r.reason || (best && i === 0 ? "Best" : "Eligible")}</td></tr>`).join("")}</tbody></table></div>`;
        $("save-study").disabled = false;
        $("draft-study").disabled = !best;
        status(
          best
            ? "Grid complete · review before applying"
            : "No eligible candidates · review limits",
        );
      },
    );
  });
  $("save-study").onclick = () =>
    download(
      "kinetic-study.json",
      JSON.stringify(study, null, 2),
      "application/json",
    );
  $("draft-study").onclick = () => {
    const { draft, best, goal } = study;
    const stop = goal === "distance";
    fill({
      ...draft,
      vehicle: stop
        ? { ...draft.vehicle, ...best.patch, abs: true }
        : draft.vehicle,
      engine: stop ? draft.engine : { ...draft.engine, ...best.patch },
    });
    page(0);
    remember();
    status("Best settings copied · apply or save the draft");
  };
  $("save-report").onclick = () =>
    download(
      "kinetic-validation.json",
      JSON.stringify(report, null, 2),
      "application/json",
    );
  function page(i) {
    for (const [j, id] of [
      "pc-build",
      "pc-bus",
      "pc-check",
      "pc-opt",
    ].entries()) {
      $(id).hidden = i !== j;
      dialog
        .querySelector(`[data-project="${j}"]`)
        .setAttribute("aria-pressed", String(i === j));
    }
    dialog.querySelector("main").scrollTop = 0;
    status(
      [
        "Draft · settings only",
        "Live signals",
        "Checks run on independent copies",
        "Search the Builder draft · live setup unchanged",
      ][i],
    );
    if (i === 1) {
      $("loom").selectedIndex = (
        labs.liveRoad()?.engine ?? state()
      ).config.loom;
      bus();
    }
  }
  for (const b of dialog.querySelectorAll("[data-project]"))
    b.onclick = () => page(+b.dataset.project);
  let timer;
  $("projects").onclick = () => {
    if (!state()) return;
    fill({
      name: labs.profile().architecture + " · " + state().config.model,
      vehicle: labs.profile(),
      engine: state().config,
    });
    renderLibrary();
    page(0);
    dialog.showModal();
    timer = setInterval(tick, 200);
    $("offline-state").textContent = navigator.serviceWorker?.controller
      ? "Offline cache active"
      : "Local session";
  };
  $("pc-close").onclick = () => dialog.close();
  dialog.onclose = () => {
    clearInterval(timer);
    stopWorker();
    resetStudy();
  };
}
