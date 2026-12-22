import "./labs.css";
import { driverInput } from "./driver-input.js";
import { profiler } from "./vehicle-profile.js";
import { speedometer } from "./speedometer.js";
import { vehiclePanel } from "./vehicle-panel.js";
import { runPanel } from "./run-panel.js";
import {
  environments,
  circuitRadius,
  centerline,
  sector,
  trialSetup,
} from "./physics/course.js";
import { sequence, corners, gauges } from "./physics/brake-service.js";
import { analysisPanel } from "./analysis-panel.js";
import { dynoPanel, download } from "./dyno-panel.js";
import { defaultsRoad } from "./physics/vehicle.js";
const $ = (id) => document.getElementById(id);
const f = (x, d = 1) =>
  Number.isFinite(x) ? (Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toFixed(d) : "—";
const row = (label, v, unit = "") =>
  `<div><span>${label}</span><b>${v} <small>${unit}</small></b></div>`;
const choices = {
  view: ["Chassis", "Body", "Exploded", "Cutaway", "Chase", "Cockpit"],
  propulsion: ["Combustion", "Hybrid", "Electric"],
  course: [
    "Bench",
    "Straight",
    "Bends",
    "Proving ground",
    ...Object.keys(environments),
  ],
  dynamics: ["Standard", "Advanced"],
  transmission: ["Automatic", "Manual", "DCT", "CVT"],
  drive: ["RWD", "FWD", "AWD"],
  suspension: ["wishbone", "strut"],
  surface: ["asphalt", "concrete", "gravel", "snow", "ice"],
  weather: ["dry", "rain", "storm"],
};
const groups = [
  [
    "Converter & clutch packs",
    [
      ["stallRatio", "Stall multiplication", 1.4, 2.4, 0.05, "×"],
      ["packTime", "Pack fill time", 20, 250, 5, "ms"],
      ["shaftRate", "Input torsion rate", 350, 2000, 25, "N·m/rad"],
      ["lash", "Total free play", 0, 4, 0.1, "°"],
    ],
  ],
  [
    "Contact & steering",
    [
      ["curveB", "Slip stiffness factor", 6, 18, 0.5, ""],
      ["curveC", "Slip shape factor", 1.1, 1.9, 0.05, ""],
      ["tyreWidth", "Tread width", 120, 345, 5, "mm"],
      ["tread", "Groove depth", 0, 10, 0.5, "mm"],
      ["water", "Water depth", 0, 12, 0.5, "mm"],
      ["powerAssist", "Rack assistance", 0, 100, 5, "%"],
      ["rackRate", "Road wheel slew", 35, 180, 5, "°/s"],
      ["tieHeight", "Tie rod height offset", -35, 35, 1, "mm"],
    ],
  ],
  [
    "Wind & ground effect",
    [
      ["headwind", "Headwind", -50, 250, 5, "km/h"],
      ["crosswind", "Wind from right", -100, 100, 5, "km/h"],
      ["wingAngle", "Rear wing incidence", 0, 25, 1, "°"],
      ["aeroFront", "Floor front balance", 20, 75, 1, "%"],
      ["floorGap", "Static floor gap", 70, 240, 5, "mm"],
      ["obstacle", "Suspension rig height", 0, 180, 5, "mm"],
    ],
  ],
  [
    "Motor & battery",
    [
      ["motorNm", "Peak motor torque", 80, 550, 5, "N·m"],
      ["motorKW", "Peak motor power", 40, 300, 5, "kW"],
      ["reduction", "Motor reduction", 1, 4, 0.1, ":1"],
      ["packKWh", "Usable capacity", 5, 120, 1, "kWh"],
      ["charge", "Set charge", 0, 100, 1, "%"],
      ["regen", "Regen share", 0, 100, 1, "%"],
      ["blend", "Hybrid electric demand", 0, 100, 1, "%"],
      ["adaptiveBlend", "Hybrid load adaptation", 0, 100, 5, "%"],
      ["reserve", "Hybrid reserve", 0, 80, 1, "%"],
      ["motorCooling", "Motor cooling", 0, 160, 5, "%"],
      ["cellSpread", "Cell voltage spread", 0, 250, 5, "mV"],
      ["initialHealth", "Set pack health", 55, 100, 1, "%"],
      ["chargerKW", "Station power", 0, 150, 1, "kW"],
      ["chargeTarget", "Charge target", 50, 100, 1, "%"],
      ["regenMargin", "Regen ceiling", 0, 100, 5, "%"],
    ],
  ],
  [
    "Brake & stability tuning",
    [
      ["absBand", "ABS hold band ±", 0, 4, 0.5, "%"],
      ["absSlip", "ABS slip target", 5, 30, 1, "%"],
      ["tcSlip", "Traction slip limit", 5, 35, 1, "%"],
      ["escGain", "Yaw correction", 0, 180, 5, "%"],
    ],
  ],
  [
    "Frame section",
    [
      ["railWall", "Rail wall", 1, 8, 0.25, "mm"],
      ["railE", "Elastic modulus", 50, 220, 5, "GPa"],
      ["yieldMPa", "Yield strength", 100, 1000, 10, "MPa"],
      ["fatigueMPa", "Amplitude at 1M cycles", 40, 500, 5, "MPa"],
    ],
  ],
  [
    "Motorcycle rider",
    [
      ["riderShift", "Body shift (+ left)", -200, 200, 10, "mm"],
      ["riderTime", "Response time", 80, 800, 20, "ms"],
      ["balance", "Balance gain", 40, 160, 5, "%"],
    ],
  ],
  [
    "Alignment & suspension",
    [
      ["unsprung", "Unsprung mass per wheel", 25, 75, 1, "kg"],
      ["tyreDamping", "Tyre damping", 0, 2, 0.05, "kN·s/m"],
      ["progression", "Damper gain per m/s", 0, 100, 5, "%"],
      ["relaxation", "Tyre relaxation length", 0, 0.6, 0.01, "m"],
      ["camber", "Static camber", -5, 4, 0.1, "°"],
      ["caster", "Caster", 0, 12, 0.5, "°"],
      ["frontBar", "Front anti-roll rate", 0, 55, 1, "kN/m"],
      ["rearBar", "Rear anti-roll rate", 0, 55, 1, "kN/m"],
      ["bumpToe", "Bump toe per 50 mm", -1, 1, 0.05, "°"],
      ["toe", "Toe per wheel", -1, 1, 0.05, "°"],
    ],
  ],
  [
    "Tyre & differential setup",
    [
      ["pressure", "Cold gauge pressure", 150, 320, 5, "kPa"],
      ["altitude", "Site elevation", 0, 2800, 50, "m"],
      ["roadHumidity", "Relative humidity", 0, 100, 5, "%"],
      ["air", "Ambient temperature", -15, 45, 1, "°C"],
      ["diffRamp", "Torque-sensitive locking", 0, 70, 1, "%"],
      ["loadSensitivity", "Tyre load sensitivity", 0, 25, 1, "%"],
      ["lsd", "LSD transfer limit", 0, 400, 5, "N·m"],
      ["frontSplit", "AWD front share", 15, 85, 5, "%"],
    ],
  ],
  [
    "Transmission",
    [
      ["final", "Final drive", 2, 5, 0.01, ""],
      ["efficiency", "Gear efficiency", 75, 100, 1, "%"],
      ["cvtTarget", "CVT full-load target", 2500, 5500, 100, "RPM"],
      ["syncTorque", "Synchronizer torque", 0, 100, 1, "N·m"],
      ["oilCooling", "Oil cooling", 0, 200, 5, "%"],
      ["wearRate", "Wear per MJ", 0, 1, 0.01, "%"],
      ["clutchWear", "Initial clutch wear", 0, 100, 1, "%"],
      ["clutchCooling", "Clutch cooling", 0, 200, 5, "%"],
      ["capacity", "Clutch capacity", 100, 1000, 10, "N·m"],
    ],
  ],
  [
    "Gear ratios",
    [
      [2.9, 4.2],
      [1.9, 2.85],
      [1.41, 1.89],
      [1.09, 1.4],
      [0.88, 1.08],
      [0.55, 0.87],
    ].map(([lo, hi], i) => [
      "ratio" + (i + 1),
      "Gear " + (i + 1),
      lo,
      hi,
      0.01,
      ":1",
    ]),
  ],
  [
    "Chassis",
    [
      ["mass", "Vehicle mass", 1000, 2600, 10, "kg"],
      ["front", "Front weight", 35, 65, 1, "%"],
      ["cg", "CG height", 0.3, 0.8, 0.01, "m"],
      ["wheelbase", "Wheelbase", 2.3, 3.2, 0.01, "m"],
      ["track", "Track width", 1.45, 1.95, 0.01, "m"],
      ["spring", "Spring rate", 18, 85, 1, "kN/m"],
      ["damping", "Damping", 1, 8, 0.1, "kN·s/m"],
    ],
  ],
  [
    "Tyres & brakes",
    [
      ["grip", "Grip coefficient", 0.15, 1.5, 0.05, ""],
      ["radius", "Rolling radius", 0.28, 0.39, 0.005, "m"],
      ["rolling", "Rolling resistance", 0.005, 0.035, 0.001, ""],
      ["brakeMax", "Mean brake limit", 600, 2800, 50, "N·m"],
      ["bias", "Front bias", 40, 80, 1, "%"],
    ],
  ],
  [
    "Air & road",
    [
      ["bank", "Base crossfall", -8, 8, 0.5, "°"],
      ["bankGain", "Corner banking", 0, 150, 5, "%"],
      ["grade", "Road grade", -12, 12, 0.5, "%"],
      ["drag", "Drag coefficient", 0.18, 0.7, 0.01, ""],
      ["area", "Frontal area", 1.5, 3, 0.05, "m²"],
      ["downforce", "Downforce coefficient", 0, 1, 0.01, ""],
    ],
  ],
];
const pedals = [
  ["throttle", "Throttle", 0, 100, 1, "%"],
  ["brake", "Brake", 0, 100, 1, "%"],
  ["steer", "Steering", -30, 30, 0.5, "°"],
  ["clutch", "Clutch engagement", 0, 100, 1, "%"],
];
function slider([k, name, min, max, step, unit]) {
  return `<label class="lab-slider" for="road-${k}">${name}<output id="val-${k}">${defaultsRoad[k]} ${unit}</output><input id="road-${k}" type="range" min="${min}" max="${max}" step="${step}" value="${defaultsRoad[k]}" aria-label="${name}"></label>`;
}
export function setupLabs(
  scene,
  getEngine,
  send,
  monitor,
  closePanels,
  applyTune,
) {
  const studio = document.querySelector(".studio"),
    top = document.querySelector(".topbar");
  top
    .querySelector(".engine-title")
    .insertAdjacentHTML(
      "afterend",
      `<nav class="labs" aria-label="Simulation workspace">${["Engine", "Dyno", "Drivetrain", "Vehicle", "Analysis"].map((n) => `<button data-lab="${n.toLowerCase()}" aria-pressed="${n === "Engine"}" disabled>${n}</button>`).join("")}</nav>`,
    );
  $("settings-toggle").insertAdjacentHTML(
    "afterend",
    '<button id="road-setup" hidden>Vehicle setup</button>',
  );
  studio.insertAdjacentHTML(
    "beforeend",
    `<section id="analysis" hidden></section><section id="dyno" hidden></section>
 <section id="road" hidden>
 <aside class="road-left glass">
 <div class="lab-kicker" id="road-title"></div>
 <div class="drive-view"><select id="driving-camera" aria-label="Driving camera"><option>Chassis</option><option>Body</option><option>Exploded</option><option>Cutaway</option><option>Chase</option><option>Cockpit</option></select><select id="course-select" aria-label="Test course"><option>Bench</option><option>Straight</option><option>Bends</option><option value="Proving ground">Test track</option>${Object.keys(
   environments,
 )
   .map((c) => `<option>${c}</option>`)
   .join("")}</select></div>
 <div class="road-speed"><strong id="velocity">0.0</strong> km/h <b id="gear-badge">1</b></div>
 <div class="rpm-track"><i id="road-needle"></i></div>
 <div id="road-state" role="status"></div>
 <div class="vehicle-only" id="vehicle-summary"><div><span>Longitudinal</span><b></b> m/s²</div><div><span>Lateral</span><strong></strong> m/s²</div><small></small></div>
 <div class="road-rows" id="live-road"></div>
 <div class="lab-row"><button class="vehicle-only" id="open-trials">Tests</button><button id="recenter">Recenter</button><button id="log">CSV ↓</button></div>
 </aside>
 <aside class="road-right glass">
 <div class="vehicle-only" id="vehicle-tabs" role="group" aria-label="Vehicle telemetry"><button aria-pressed="true">Wheels</button><button aria-pressed="false">Motion</button><button aria-pressed="false">Power</button></div>
 <div class="lab-kicker" id="detail-title"></div>
 <div id="wheel-data"></div>
 <div class="vehicle-only" id="load-split"><span></span><b></b><div><i></i></div></div>
 <div class="road-rows" id="road-details"></div>
 <canvas width="420" height="172" id="path" aria-label="Vehicle path in world coordinates"></canvas>
 <div id="path-caption"></div>
 </aside>

 <div class="road-dock glass">
 <div class="vehicle-pad">
   <output id="trial-summary" hidden></output>
   <div class="pad-tools"><button id="toggle-pedals" aria-expanded="false" aria-controls="manual-pedals">Sliders</button><button id="pad-tests">Tests</button><button id="pad-reset">Reset</button><button id="pad-pause">Pause</button></div>
   <div class="pad-buttons"><button data-press="left" aria-label="Steer left">←</button><button data-press="right" aria-label="Steer right">→</button><button data-press="brake">Brake</button><button data-press="throttle">Drive</button></div>
 </div>
 <div class="lab-row road-actions">
 <button class="accent" id="go">Launch</button><button id="hard-stop">Brake test</button><button id="bump">Road bump</button>
 <button id="center-wheel">Straighten</button><button id="road-pause">Pause</button>
 <button id="road-reset" title="Restart the road test using the current engine and vehicle settings">Reset test</button>
 <select id="road-speed" aria-label="Road simulation speed"><option value="1">1×</option><option value=".25">0.25×</option><option value=".05">0.05×</option></select>
 <span id="road-time"></span>
 </div>
 <div class="pedals" id="manual-pedals">${pedals.map(slider).join("")}<label>Gear<select id="gear"><option value="auto">Auto</option>${[-1, 0, 1, 2, 3, 4, 5, 6].map((x) => `<option value="${x}">${x === -1 ? "R" : x || "N"}</option>`).join("")}</select></label>
 <label class="assist"><input type="checkbox" id="assist" checked>Auto clutch</label></div>
 </div>
 <aside class="glass drawer" id="road-drawer" hidden>
 <div class="drawer-heading"><h2>Vehicle setup</h2><button id="close-road" aria-label="Close vehicle setup">✕</button></div>
 <div class="model-select">${Object.entries(choices)
   .map(
     ([k, opts], i) =>
       `<label>${["View", "Powertrain", "Test road", "Dynamics", "Gearbox", "Drive", "Front suspension", "Surface", "Weather"][i]}<select id="option-${k}">${opts.map((v) => `<option value="${v}">${v === "strut" ? "MacPherson" : v === "wishbone" ? "Double wishbone" : v}</option>`).join("")}</select></label>`,
   )
   .join("")}</div>
 <details class="settings-group" id="load-state"><summary>Braking &amp; frame loads</summary>
 <div id="load-values" class="road-rows"></div>
 <p class="hint">Equivalent twin rails. Fatigue sums stress reversals since reset. For comparisons only.</p></details>
 <details class="settings-group" id="power-state"><summary>Electric drive monitor</summary>
 <p class="hint">Choose Electric or Hybrid. To charge, park in neutral with throttle released, set station power under Motor &amp; battery and resume playback.</p>
 <div id="power-values" class="road-rows"></div></details>
 <details class="settings-group" id="dynamic-state"><summary>Dynamics monitor</summary><div class="road-rows" id="model-values"></div><div class="lab-row"><button id="drop-wheel">Drop 25 cm</button><button id="roll-test">Roll test</button></div><p class="hint">Advanced · Park with zero throttle and resume playback. Reset after rollover. Advanced Automatic uses fixed planetary ratios.</p></details>
 <details class="settings-group" id="panel-controls"><summary>Doors &amp; bonnet</summary>
 <p class="hint">Stop with throttle released in Body view. Resume playback to move the hinges. Launch closes the panels.</p>
 <div class="lab-row"><button data-hinge="left">Left door</button><button data-hinge="bonnet">Bonnet</button><button data-hinge="right">Right door</button></div>
 <output id="hinge-angles" class="hint"></output></details>
 <details class="settings-group" id="controller-setup"></details>
 <details class="settings-group" id="vehicle-profile"><summary>Performance profile</summary>
 <p class="hint">Six cameras · 4 seconds each · 1× resolution. Your road test pauses during the run.</p>
 <div class="lab-row"><button id="profile-start">Run profile</button><button id="profile-export" disabled>CSV ↓</button></div>
 <p id="profile-summary" class="hint" role="status"></p><div id="profile-output"></div></details>
 <details class="settings-group" id="road-trials"><summary>Driving tests</summary>
 ${slider(["testSpeed", "Entry speed", 30, 120, 5, "km/h"])}
 <p class="hint">Start in neutral. Results pause automatically. Save before the next test. Changing the setup or driving inputs cancels scoring.</p>
 <button id="road-runs" class="full-button">Save &amp; compare runs</button>
 <p class="hint">85% braking or 3° steering for 4 s</p>
 <div class="lab-row"><button id="trial-stop">Braking run</button><button id="trial-turn">Cornering run</button></div>
 <p class="hint">Flat bench · half circle, six steering sweeps, 10 s coast or 35% right-side grip under braking.</p>
 <div class="trial-grid"><button data-trial="Skidpad">Skidpad</button><button data-trial="Slalom">Slalom</button><button data-trial="Coast">Coast-down</button><button data-trial="Split">Split grip</button></div></details>
 <details class="settings-group" id="brake-bay"><summary>Workshop · brakes</summary>
 <p class="hint">Stop on the bench. Opening this bay shows the chassis. Remove the wheel, caliper, pads and disc in order. Install in reverse.</p>
 <div class="model-select"><label>Corner<select id="bay-wheel">${corners.map((c, i) => `<option value="${i}">${c}</option>`).join("")}</select></label>
 <label>Component<select id="bay-part">${sequence.map((c) => `<option>${c}</option>`).join("")}</select></label></div>
 <div id="bay-stack"></div>
 <label class="bay-size">Replacement · mm <input id="bay-size" type="number" step=".01" min="0" max="40" value="12"></label>
 <p class="hint" id="bay-spec"></p>
 <div class="lab-row">${["Remove", "Measure", "Replace", "Install"].map((action) => `<button data-service-brake="${action}">${action}</button>`).join("")}</div>
 <p class="hint" id="bay-note" role="status"></p></details>
 <label class="fuel-switch"><input id="option-vectors" type="checkbox"> Wheel load, drag and downforce arrows</label>
 <div class="lab-row aids">${["abs", "tc", "esc"].map((k) => `<label><input id="option-${k}" type="checkbox">${k.toUpperCase()}</label>`).join("")}</div>
 <p class="hint">Changes apply live. Reset test reloads the engine and keeps this setup.</p>
 ${groups.map(([title, items]) => `<details class="settings-group"><summary>${title}</summary>${items.map(slider).join("")}</details>`).join("")}
 <button class="full-button" id="default-road">Restore vehicle defaults</button>
 </aside>
 <dialog id="profile-progress"><strong id="profile-camera"></strong><progress id="profile-meter" max="4" aria-label="Camera run"></progress><button id="profile-cancel">Cancel</button></dialog>
 </section>`,
  );
  const updateSpeed = speedometer();
  const updateVehicle = vehiclePanel();
  const worker = new Worker(
    new URL("./physics/lab-worker.js", import.meta.url),
    { type: "module" },
  );
  const post = (type, value) => worker.postMessage({ type, value });
  const runs = runPanel(
    $("road"),
    () => {
      releaseInputs();
      post("active", false);
    },
    () => post("active", road()),
    () => post("capture"),
  );
  const analysis = analysisPanel($("analysis"), (tune) => {
    show("engine");
    applyTune(tune);
  });
  const dyno = dynoPanel($("dyno"), getEngine);
  let mode = "engine",
    resume = false,
    car,
    initialized = false,
    settings = { ...defaultsRoad },
    lastUI = 0,
    trail = [];
  const road = () => mode === "vehicle" || mode === "drivetrain";
  const inputs = pedals.concat(groups.flatMap((g) => g[1]));
  for (const k of Object.keys(choices))
    $("option-" + k).onchange = (e) => apply({ [k]: e.target.value });
  for (const k of ["abs", "tc", "esc", "vectors"])
    $("option-" + k).onchange = (e) => apply({ [k]: e.target.checked });
  $("driving-camera").onchange = (e) => apply({ view: e.target.value });
  $("course-select").onchange = (e) => apply({ course: e.target.value });
  $("brake-bay").ontoggle = () => {
    if (!$("brake-bay").open) return;
    if (mode === "drivetrain") {
      show("vehicle");
      $("road-drawer").hidden = false;
    }
    apply({ view: "Chassis", course: "Bench" });
  };
  function spec() {
    const g = gauges[$("bay-part").value];
    $("bay-size").disabled = !g;
    $("bay-size").value = g?.nominal ?? "";
    $("bay-spec").textContent = g
      ? "Nominal " + g.nominal + " mm · range " + g.min + "–" + g.max + " mm"
      : "Select Pads or Disc for thickness checks.";
    for (const b of document.querySelectorAll("[data-service-brake]"))
      b.disabled =
        !g && ["Measure", "Replace"].includes(b.dataset.serviceBrake);
  }
  spec();
  const hinges = [...document.querySelectorAll("[data-hinge]")];
  for (const b of hinges)
    b.onclick = () => {
      if (mode !== "vehicle") show("vehicle");
      apply({ view: "Body" });
      post("panel", b.dataset.hinge);
      $("road-drawer").hidden = false;
    };
  $("bay-part").onchange = spec;
  $("bay-wheel").onchange = () => {
    if (car) render(car);
  };
  for (const b of document.querySelectorAll("[data-service-brake]"))
    b.onclick = () =>
      post("serviceBrake", {
        action: b.dataset.serviceBrake,
        corner: +$("bay-wheel").value,
        part: $("bay-part").value,
        mm: $("bay-size").valueAsNumber,
      });
  const profiling = profiler(
    scene,
    () => {
      releaseInputs();
      post("active", false);
      $("road-drawer").hidden = true;
      $("road").classList.add("profiling");
    },
    () => {
      $("road").classList.remove("profiling");
      $("road-drawer").hidden = false;
      if (car) {
        scene.road(car, mode, true);
        render(car);
      }
      post("active", true);
    },
  );
  const controller = driverInput(
    $("controller-setup"),
    apply,
    () =>
      road() &&
      !profiling() &&
      !held.size &&
      !car?.locked &&
      (!car?.trial || car.trial.complete),
  );
  const held = new Map();
  for (const id of [
    "go",
    "hard-stop",
    "center-wheel",
    "monitor-open",
    "road-pause",
    "gear",
  ]) {
    $(id)?.addEventListener("click", controller.release, true);
  }
  $("manual-pedals").addEventListener("input", controller.release, true);
  const padButtons = [...document.querySelectorAll("[data-press]")];
  const drivePedal = document.querySelector('[data-press="throttle"]');
  function releaseInputs() {
    controller.release();
    if (!held.size) return;
    held.clear();
    pedalsFromKeys();
  }
  function openTrials() {
    releaseInputs();
    if ($("road-drawer").hidden) $("road-setup").click();
    $("road-trials").open = true;
    $("road-trials").scrollIntoView({ block: "center" });
  }
  $("open-trials").onclick = $("pad-tests").onclick = openTrials;
  $("pad-reset").onclick = () => $("road-reset").click();
  $("pad-pause").onclick = () => $("road-pause").click();
  $("toggle-pedals").onclick = () => {
    releaseInputs();
    const open = $("road").classList.toggle("fine-control");
    $("toggle-pedals").setAttribute("aria-expanded", open);
    $("toggle-pedals").textContent = open ? "Drive pad" : "Sliders";
  };
  for (const button of padButtons) {
    button.onpointerdown = (e) => {
      if (e.button !== 0 || mode !== "vehicle" || car?.locked) return;
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      if (button.dataset.press === "throttle" && car?.stopped) {
        $("go").click();
        return;
      }
      if (button.dataset.press === "throttle" && car && !car.playing)
        post("pause");
      if (car?.trial && !settings.gear && button.dataset.press === "throttle")
        apply({ gear: 1, auto: settings.transmission !== "Manual" });
      held.set(e.pointerId, button.dataset.press);
      pedalsFromKeys();
    };
    button.onpointerup =
      button.onpointercancel =
      button.onlostpointercapture =
        (event) => {
          if (held.delete(event.pointerId)) pedalsFromKeys();
        };
    button.oncontextmenu = () => false;
  }
  window.addEventListener("blur", releaseInputs);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) releaseInputs();
  });
  window
    .matchMedia("(max-width:970px), (max-height:635px)")
    .addEventListener("change", releaseInputs);
  const activeInput = (key) => [...held.values()].includes(key);
  const mapping = {
    KeyW: "throttle",
    ArrowUp: "throttle",
    KeyS: "brake",
    ArrowDown: "brake",
    KeyA: "left",
    ArrowLeft: "left",
    KeyD: "right",
    ArrowRight: "right",
  };
  function steeringRequest() {
    const direction =
      Number(activeInput("left")) - Number(activeInput("right"));
    return (
      direction * Math.max(3, Math.round(40 - (car?.speed ?? 0) * 0.56) / 2)
    );
  }
  function pedalsFromKeys() {
    controller.release();
    for (const b of padButtons)
      b.classList.toggle("pressed", activeInput(b.dataset.press));
    apply({
      throttle: activeInput("throttle") && !activeInput("brake") ? 85 : 0,
      brake: activeInput("brake") ? 85 : 0,
      steer: steeringRequest(),
    });
  }
  document.addEventListener("keydown", (e) => {
    if (
      !road() ||
      e.ctrlKey ||
      e.altKey ||
      !mapping[e.code] ||
      e.target.closest("input:not([type=range]),textarea,select") ||
      (e.target.closest("input") && e.code.startsWith("Arrow")) ||
      document.querySelector("dialog[open]")
    )
      return;
    e.preventDefault();
    if (e.repeat) return;
    held.set(e.code, mapping[e.code]);
    pedalsFromKeys();
  });
  document.addEventListener("keyup", (e) => {
    if (held.delete(e.code)) pedalsFromKeys();
  });

  function sync() {
    $("driving-camera").value = settings.view;
    // Navigation mounts after the initial sync. Mirror subsequent resets immediately.
    const compactCamera = $("camera-list");
    if (compactCamera) compactCamera.value = settings.view;
    $("course-select").value = settings.course;
    $("road-testSpeed").value = settings.testSpeed;
    $("val-testSpeed").textContent = settings.testSpeed + " km/h";
    const adv = settings.dynamics === "Advanced";
    for (const [, items] of groups.slice(0, 3))
      for (const [k] of items) $("road-" + k).disabled = !adv;
    for (let i = 1; i <= 6; i++)
      $("road-ratio" + i).disabled =
        adv && settings.transmission === "Automatic";
    const bike = settings.architecture === "Motorcycle";
    $("option-dynamics").disabled = bike || settings.course === "Wind tunnel";
    for (const key of ["riderShift", "riderTime", "balance"])
      $("road-" + key).disabled = !bike;
    $("option-drive").disabled = bike;
    $("panel-controls").hidden = bike;
    $("roll-test").hidden = bike;
    for (const [k, min] of Object.entries({
      mass: 240,
      track: 0,
      wheelbase: 1.3,
      area: 0.45,
      unsprung: 8,
      brakeMax: 180,
    })) {
      const field = $("road-" + k);
      field.min = bike ? min : inputs.find((row) => row[0] === k)[2];
      field.disabled = bike;
    }
    $("option-transmission").disabled = settings.propulsion === "Electric";
    $("road-cvtTarget").disabled = settings.transmission !== "CVT";
    $("road-syncTorque").disabled = settings.transmission === "CVT";

    for (const k of Object.keys(choices)) $("option-" + k).value = settings[k];
    for (const k of ["abs", "tc", "esc", "vectors"])
      $("option-" + k).checked = settings[k];
    $("road-frontSplit").disabled = settings.drive !== "AWD";
    for (const [k, , , , , unit] of inputs) {
      $("road-" + k).value = settings[k];
      $("val-" + k).textContent = settings[k] + " " + unit;
    }
    const ev = settings.propulsion === "Electric";
    for (const o of $("gear").options) {
      if (+o.value > 1)
        o.hidden = o.disabled = ev || settings.transmission === "CVT";
      if (o.value === "1") o.textContent = ev ? "D" : "1";
    }
    $("gear").value = settings.auto ? "auto" : settings.gear;
    $("assist").checked = settings.auto || settings.assist;
    $("assist").disabled = settings.auto;
    $("road-clutch").disabled =
      settings.propulsion === "Electric" || settings.auto || settings.assist;
    $("road-adaptiveBlend").disabled = settings.propulsion !== "Hybrid";
    $("road-reserve").disabled = settings.propulsion !== "Hybrid";
    $("road-blend").disabled = settings.propulsion !== "Hybrid";
    $("assist").disabled ||= settings.propulsion === "Electric";
  }
  function apply(values) {
    if (values.course && values.course !== settings.course) {
      const leaving = {
        ...(settings.course === "Wind tunnel" ? { headwind: 0 } : {}),
        ...(environments[settings.course]
          ? { weather: "dry", surface: "asphalt" }
          : {}),
      };
      const preset = environments[values.course];
      values = {
        ...leaving,
        ...(preset ? { ...preset, dynamics: "Advanced" } : {}),
        ...values,
      };
    }
    if (
      (values.course ?? settings.course) === "Wind tunnel" &&
      values.dynamics === "Standard"
    )
      values.dynamics = "Advanced";
    if (
      ["Chase", "Cockpit"].includes(values.view) &&
      settings.course === "Bench" &&
      (!car?.trial || car.trial.complete)
    )
      values.course = "Straight";
    if (values.propulsion === "Electric" && settings.gear > 0) values.gear = 1;
    if (values.transmission) {
      values.auto = values.transmission !== "Manual";
      values.gear = values.auto ? 1 : Math.max(1, car?.p.gear || 1);
      values.assist = true;
    }
    Object.assign(settings, values);
    if (
      Object.keys(values).every((key) =>
        ["throttle", "brake", "steer", "clutch"].includes(key),
      )
    ) {
      for (const [key, , , , , unit] of pedals)
        if (key in values) {
          $("road-" + key).value = values[key];
          $("val-" + key).textContent = values[key] + " " + unit;
        }
    } else sync();
    if (values.course === "Wind tunnel" && !car?.locked) {
      reset();
      return;
    }
    post("drive", values);
  }
  function reset(trial = null) {
    releaseInputs();
    Object.assign(settings, { throttle: 0, brake: 0, steer: 0 });
    sync();
    trail = [];
    car = null;
    initialized = true;
    post("resetRoad", { seed: getEngine(), settings, trial });
  }
  $("road-testSpeed").oninput = (e) =>
    apply({ testSpeed: Number(e.target.value) });
  function startTrial(type) {
    if (car?.locked) return;
    const setup = trialSetup(type);
    settings = { ...settings, ...setup };
    reset(type);
    Object.assign(settings, setup);
    sync();
    $("road-drawer").hidden = true;
  }
  const trialButtons = [...document.querySelectorAll("[data-trial]")];
  for (const button of trialButtons)
    button.onclick = () => startTrial(button.dataset.trial);
  $("trial-stop").onclick = () => startTrial("Brake");
  $("trial-turn").onclick = () => startTrial("Corner");
  function show(next) {
    if (mode === next) return;
    releaseInputs();
    monitor().reset();
    const wasRoad = road();
    if (mode === "engine") {
      resume = getEngine()?.running;
      send("running", false);
      closePanels();
    }
    if (mode === "analysis") analysis.close();
    mode = next;
    studio.dataset.lab = mode;
    const driving = road();
    $("monitor-open").hidden = mode === "dyno" || mode === "analysis";
    $("analysis").hidden = mode !== "analysis";
    if (mode === "analysis") analysis.open(getEngine());
    $("dyno").hidden = mode !== "dyno";
    $("road").hidden = !driving;
    $("settings-toggle").hidden = mode !== "engine";
    $("road-setup").hidden = !driving;
    $("road-drawer").hidden = true;
    document
      .querySelectorAll("[data-lab]:is(button)")
      .forEach((b) => b.setAttribute("aria-pressed", b.dataset.lab === mode));
    if (wasRoad && !driving) {
      post("active", false);
      scene?.road(null, null);
    }
    if (mode === "engine") {
      scene?.update(getEngine());
      send("running", Boolean(resume));
    }
    if (mode === "dyno") dyno();
    if (driving) {
      $("road-title").textContent =
        mode === "vehicle" ? "VEHICLE DYNAMICS" : "POWERTRAIN";
      $("detail-title").textContent =
        mode === "vehicle" ? "WHEEL LOAD & SLIP" : "TORQUE TRANSFER";
      if (!initialized) reset();
      if (car) {
        scene?.road(car, mode);
        render(car);
      }
      post("active", true);
    }
  }
  const tabs = top.querySelectorAll("button[data-lab]");
  tabs.forEach((b) => (b.onclick = () => show(b.dataset.lab)));
  for (const [key] of inputs)
    $("road-" + key).oninput = (e) => apply({ [key]: Number(e.target.value) });
  $("gear").onchange = (e) =>
    apply(
      e.target.value === "auto"
        ? {
            auto: true,
            assist: true,
            ...(settings.transmission === "Manual"
              ? { transmission: "Automatic" }
              : {}),
            gear: Math.max(1, car?.p.gear || 1),
          }
        : { gear: Number(e.target.value), auto: false },
    );
  $("assist").onchange = (e) => apply({ assist: e.target.checked });
  $("road-setup").onclick = () => {
    $("road-drawer").hidden = !$("road-drawer").hidden;
    $("road-drawer").scrollTop = 0;
    controller.refresh();
  };
  $("close-road").onclick = () => ($("road-drawer").hidden = true);
  $("default-road").onclick = () => {
    settings = { ...defaultsRoad };
    reset();
  };
  $("road-reset").onclick = () => reset();
  $("road-pause").onclick = () => post("pause");
  $("road-speed").onchange = (e) => post("scale", Number(e.target.value));
  $("go").onclick = () => {
    if (car?.stopped) {
      apply({ brake: 0, throttle: 0 });
      post("restart");
      return;
    }
    if (car?.trial && !settings.gear) {
      apply({ gear: 1, auto: settings.transmission !== "Manual", steer: 0 });
    }
    apply({ brake: 0, throttle: 70 });
    if (car && !car.playing) post("pause");
  };
  $("hard-stop").onclick = () => {
    apply({ brake: 75, throttle: 0 });
    if (car && !car.playing) post("pause");
  };
  $("drop-wheel").onclick = () => post("drop", false);
  $("roll-test").onclick = () => post("drop", true);
  $("bump").onclick = () => post("bump");
  $("center-wheel").onclick = () => apply({ steer: 0 });
  $("recenter").onclick = () => {
    if (car) scene?.road(car, mode, true);
  };
  $("log").onclick = () => post("download");
  function path(s) {
    const last = trail.at(-1);
    if (last && s.time < last.time) trail = [];
    const c = $("path"),
      ctx = c.getContext("2d");
    if (
      !trail.length ||
      Math.hypot(s.x - trail.at(-1).x, s.y - trail.at(-1).y) > 0.1
    )
      trail.push({ x: s.x, y: s.y, time: s.time });
    if (trail.length > 500) trail.shift();
    const route = s.p.course !== "Bench";
    const ahead = route
      ? Array.from({ length: 61 }, (_, i) => {
          if (s.p.course === "Circuit") {
            const a = (i * Math.PI) / 30;
            return {
              x: circuitRadius * Math.sin(a),
              y: circuitRadius * (1 - Math.cos(a)),
            };
          }
          const x = s.x - 15 + i;
          return { x, y: centerline(s.p.course, x) };
        })
      : [];
    const trial = s.trial?.interrupted ? null : s.trial;
    const arc =
      trial?.type === "Skidpad"
        ? Array.from({ length: 81 }, (_, i) => {
            const a = (i * Math.PI) / 80;
            return {
              x: trial.radius * Math.sin(a),
              y: trial.radius * (1 - Math.cos(a)),
            };
          })
        : [];
    const plot = [...trail, ...ahead, ...arc];
    const xx = plot.map((v) => v.x),
      yy = plot.map((v) => v.y),
      l = Math.min(...xx),
      r = Math.max(...xx),
      b = Math.min(...yy),
      t = Math.max(...yy);
    const scale = Math.min(
      390 / Math.max(10, r - l),
      145 / Math.max(route ? 12 : 4, t - b + (route ? 10 : 0)),
    );
    const point = (a) => [
      210 + (a.x - (l + r) / 2) * scale,
      86 - (a.y - (b + t) / 2) * scale,
    ];
    ctx.clearRect(0, 0, c.width, c.height);
    if (arc.length) {
      ctx.beginPath();
      for (const a of arc) ctx.lineTo(...point(a));
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = "#ffac66";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (trial?.type === "Split") {
      const boundary = point({ x: 0, y: 0 })[1];
      ctx.fillStyle = "#24577d77";
      ctx.fillRect(0, boundary, c.width, c.height - boundary);
    }
    for (let i = 1; i < ahead.length; i++) {
      const a = ahead[i],
        zone = sector(s.p.course, a.x);
      ctx.beginPath();
      ctx.moveTo(...point(ahead[i - 1]));
      ctx.lineTo(...point(a));
      ctx.lineWidth = 10 * scale;
      ctx.strokeStyle =
        zone === "Wet strip"
          ? "#225475"
          : zone === "Ripples"
            ? "#634f31"
            : "#35404a";
      ctx.stroke();
    }
    ctx.beginPath();
    for (const a of trail) ctx.lineTo(...point(a));
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#83c9d6";
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(...point(s), 6, 0, 2 * Math.PI);
    ctx.fillStyle = "#ffc17d";
    ctx.fill();
    $("path-caption").textContent = arc.length
      ? "Target radius · " + f(trial.radius, 1) + " m"
      : trial?.type === "Split"
        ? "Blue · 35% grip"
        : trial?.type === "Slalom"
          ? "Sweep · " +
            Math.min(6, 1 + Math.floor(trial.distance / trial.spacing)) +
            " / 6"
          : "Path · " + f(s.distance, 0) + " m travelled";
  }
  function render(s) {
    const drive = mode === "drivetrain",
      p = s.p,
      w = s.wheels;
    const pack = s.pack,
      ev = p.propulsion === "Electric",
      rpm = ev ? Math.abs(pack.rpm) : s.rpm;
    $("bay-note").textContent = s.serviceNote;
    if (s.panels) {
      for (const b of hinges) {
        b.disabled =
          s.speed > 0.18 ||
          p.throttle > 0 ||
          s.locked ||
          !!(s.trial && !s.trial.complete);
        b.setAttribute("aria-pressed", String(s.panels[b.dataset.hinge].open));
      }
      $("hinge-angles").textContent = hinges
        .map(
          (b) => f((s.panels[b.dataset.hinge].angle * 180) / Math.PI, 0) + "°",
        )
        .join("    /    ");
    }
    const depth = w[+$("bay-wheel").value].parts.depth;
    if ($("bay-stack").dataset.depth !== String(depth)) {
      $("bay-stack").dataset.depth = depth;
      $("bay-stack").innerHTML = sequence
        .map(
          (name, i) => `<span class="${i < depth ? "out" : ""}">${name}</span>`,
        )
        .join("");
    }
    for (const id of ["road-pause", "hard-stop", "bump"])
      $(id).disabled = s.locked;
    if ($("load-state").open) {
      const a = s.frame;
      $("load-values").innerHTML =
        row(
          "ABS modulation",
          w.map((t) => f(100 * t.modulation, 0)).join(" / "),
          "%",
        ) +
        row("Traction cut", f(100 * (1 - (s.traction ?? 1)), 1), "%") +
        row(
          "ESC demand",
          f(100 * Math.max(...w.map((t) => t.stabilityBrake ?? 0)), 1),
          "%",
        ) +
        row("Sideslip", f(((s.sideslip ?? 0) * 180) / Math.PI, 2), "°") +
        row("Stress / peak", f(a.stress, 1) + " / " + f(a.peak, 1), "MPa") +
        row(
          "Yield / stress",
          a.stress > 0 ? f(p.yieldMPa / a.stress, 2) : "—",
          "×",
        ) +
        row("Midspan flex", f(a.flexMM, 2), "mm") +
        row("Damage fraction", a.damage.toExponential(2)) +
        row("Half cycles", a.halfCycles) +
        (p.architecture === "Motorcycle"
          ? row("Rider shift", f(s.riderOffset * 1000, 1), "mm") +
            row(
              "Lean / target",
              f((-s.roll * 180) / Math.PI, 1) +
                " / " +
                f((-s.leanTarget * 180) / Math.PI, 1),
              "°",
            ) +
            row("Gyro moment", f(s.gyroNm, 1), "N·m")
          : "");
    }
    if ($("power-state").open) {
      $("power-values").innerHTML =
        p.propulsion === "Combustion"
          ? ""
          : row("Battery control", pack.bms) +
            row(
              "Charge / health",
              f(pack.soc * 100, 3) + " / " + f(pack.health * 100, 3),
              "%",
            ) +
            row(
              "Cell range",
              f(pack.cellLow, 3) + " – " + f(pack.cellHigh, 3),
              "V",
            ) +
            row(
              "Pack delivery",
              f(pack.volts, 1) + " V / " + f(pack.current, 1),
              "A",
            ) +
            row(
              "Grid / stored",
              f(pack.gridWh, 2) + " / " + f(pack.pluggedWh, 2),
              "Wh",
            ) +
            row("Throughput", f(pack.throughputAh, 3), "Ah") +
            row("Equivalent cycles", f(pack.cycles, 5)) +
            row("Ageing loss", f(pack.ageWh, 5), "Wh") +
            row("Electric share", f(pack.electricShare * 100), "%") +
            row("Motor current", f(pack.motorCurrent), "A") +
            row("Back EMF", f(pack.emf), "V") +
            row(
              "Copper / core",
              f(pack.copperW, 0) + " / " + f(pack.ironW, 0),
              "W",
            ) +
            row("Inverter loss", f(pack.inverterW, 0), "W") +
            row("Motor / pack", f(pack.motorTemp) + " / " + f(pack.temp), "°C");
    }
    const gear =
      p.gear === -1 ? "R" : !p.gear ? "N" : ev || s.pulleys ? "D" : p.gear;
    if ($("dynamic-state").open) {
      $("drop-wheel").disabled = $("roll-test").disabled =
        p.dynamics !== "Advanced" ||
        p.throttle > 0 ||
        s.speed > 0.36 ||
        s.locked ||
        s.rollover ||
        s.flight > 0 ||
        !!(s.trial && !s.trial.complete);
      const a = s.airflow,
        d = s.hydraulic,
        r = s.rack,
        w = s.wheels[0];
      $("model-values").innerHTML =
        p.dynamics !== "Advanced"
          ? "Choose Advanced dynamics above."
          : (p.transmission === "Automatic" && p.propulsion !== "Electric"
              ? row("Active pack", d.stage?.pack ?? "Neutral") +
                row("Pack fill", f(100 * d.pressure), "%") +
                row("Turbine", f((d.turbine * 30) / Math.PI, 0), "rpm") +
                row("Torque ratio", f(d.torqueRatio, 2), "×") +
                row(
                  "Sun / ring rpm",
                  f((d.stage?.ws * 30) / Math.PI, 0) +
                    " / " +
                    f((d.stage?.wr * 30) / Math.PI, 0),
                ) +
                row(
                  "Carrier speed",
                  f((d.stage?.wc * 30) / Math.PI, 0),
                  "rpm",
                ) +
                row("Converter heat", f(d.converterW / 1000), "kW") +
                row("Twist", f((d.twist * 180) / Math.PI, 2), "°")
              : "") +
            row("FL patch", f(w.patch?.area * 1e4), "cm²") +
            row("Water lift", f(w.patch?.lift * 100), "%") +
            row("FL bump steer", f((w.bump * 180) / Math.PI, 2), "°") +
            row("Caster trail", f(r?.trail * 1e3), "mm") +
            row("Rack travel", f(r?.travel * 1e3), "mm") +
            row("Hand torque", f(r?.hand), "N·m") +
            row(
              "Drag F / R",
              f(a?.frontDrag, 0) + " / " + f(a?.rearDrag, 0),
              "N",
            ) +
            row(
              "Downforce F / R",
              f(a?.front, 0) + " / " + f(a?.rear, 0),
              "N",
            ) +
            row("Cross force", f(a?.side), "N") +
            row("Lifted wheels", s.lifted) +
            row("Flight", f(s.flight, 2), "s") +
            row("Hull load", f(s.hullLoad, 0), "N") +
            row("Rollover", s.rollover ? "Detected" : "Clear");
    }
    if (!drive) updateSpeed(s.speed, gear);
    $("velocity").textContent = f(s.speed);
    // A frame in flight can still carry the previous camera during a selection.
    const menu = $("camera-list");
    const camera = s === car ? settings.view : p.view;
    if (menu.value !== camera) menu.value = camera;
    $("small-name").textContent =
      (ev ? "EV" : s.engine.config.model) + " · " + p.drive;
    $("small-speed").textContent = f(s.speed) + " km/h";
    $("small-extra").textContent =
      gear + "  /  " + (ev ? f(pack.soc * 100, 1) + "%" : f(rpm, 0) + " RPM");
    $("gear-badge").textContent = gear;
    $("road-needle").style.width = Math.min(100, rpm / (ev ? 160 : 60)) + "%";
    $("road-state").textContent = f(rpm, 0) + " RPM · " + s.status;
    $("road-time").textContent = f(s.time) + " s";
    $("go").textContent = s.stopped ? "Restart" : "Launch";
    $("go").disabled = s.locked || (!ev && s.damage >= 1);
    $("road-pause").textContent = s.playing ? "Pause" : "Resume";
    const padLabel = s.stopped ? "Restart" : "Drive";
    if (drivePedal.textContent !== padLabel) drivePedal.textContent = padLabel;
    drivePedal.disabled = $("go").disabled;
    $("pad-pause").textContent = $("road-pause").textContent;
    $("pad-pause").disabled =
      $("open-trials").disabled =
      $("pad-tests").disabled =
        s.locked;
    if (studio.classList.contains("focused")) {
      $("focus-play").textContent = $("road-pause").textContent;
      $("focus-play").disabled = s.locked;
    }
    if (
      s.trial &&
      !s.trial.interrupted &&
      (s.trial.type === "Skidpad" || s.trial.type === "Slalom")
    ) {
      $("road-steer").value = p.steer;
      $("val-steer").textContent = f(p.steer, 1) + " °";
    }
    $("val-clutch").textContent = f(s.engagement * 100, 0) + " %";
    if (p.auto || p.assist) $("road-clutch").value = s.engagement * 100;
    for (const button of trialButtons) button.disabled = s.locked;
    $("trial-stop").disabled = $("trial-turn").disabled = s.locked;
    if (!drive) updateVehicle(s);
    else {
      const t = s.trial;
      $("live-road").innerHTML =
        (t
          ? row(
              t.type +
                (t.interrupted
                  ? " · cancelled"
                  : t.timeout
                    ? " · timeout"
                    : t.complete
                      ? " · done"
                      : " · running"),
              f(t.distance) + " m / " + f(t.elapsed, 2),
              "s",
            ) +
            row("Peak", f(t.peakG, 2) + " g / " + f(t.peakRoll, 2), "° roll")
          : "") +
        (p.course === "Proving ground"
          ? row("Section", s.courseState.sector)
          : "") +
        row("Body roll", f((s.roll * 180) / Math.PI, 2), "°") +
        (ev
          ? ""
          : row("Engine torque", f(s.torque, 0), "N·m") +
            row("Engine power", f(s.power), "kW")) +
        (p.propulsion === "Combustion"
          ? ""
          : row(
              "Motor",
              f(pack.torque, 0) + " N·m / " + f(pack.shaftW / 1000),
              "kW",
            ) +
            row("Battery", f(pack.soc * 100, 2) + "% / " + f(pack.temp), "°C") +
            row(
              pack.watts < 0 ? "Charging" : "Discharge",
              f(Math.abs(pack.watts) / 1000),
              "kW",
            ) +
            row(
              "DC bus",
              f(pack.volts, 0) + " V / " + f(pack.current, 0),
              "A",
            ) +
            row("Recovered", f(pack.recoveredWh, 2), "Wh")) +
        row(p.drive + " torque", f(s.wheelTorque, 0), "N·m") +
        row("Longitudinal", f(s.ax, 2), "m/s²") +
        row("Lateral", f(s.ay, 2), "m/s²") +
        row("0–100 km/h", s.zero100 ? f(s.zero100, 2) : "—", "s") +
        row("Brake distance", f(s.brakeDistance), "m") +
        row("Air density", f(s.atmosphere.density, 3), "kg/m³") +
        row("Site pressure", f(s.atmosphere.pressure, 1), "kPa") +
        row("Grade", f(s.courseState.grade), "%") +
        row(
          "Front / rear",
          f(s.courseState.frontLoad, 0) + " / " + f(s.courseState.rearLoad, 0),
          "N",
        ) +
        (p.course !== "Bench"
          ? row(
              s.courseState.offRoad ? "Off road" : "Track offset",
              f(s.courseState.offset),
              "m",
            )
          : "");
      $("wheel-data").hidden = true;
      $("road-details").innerHTML = ev
        ? row("Reduction", f(p.reduction, 2)) +
          row("Final drive", f(p.final, 2)) +
          row("Motor", f(pack.rpm, 0), "RPM") +
          row("Regen at axle", f(pack.regenNm, 0), "N·m") +
          row("Discharged", f(pack.usedWh, 2), "Wh") +
          row("Drive losses", f(pack.heatWh, 2), "Wh")
        : row(p.transmission + " ratio", f(s.ratio, 2)) +
          row("Clutch temp", f(s.box.temperature), "°C") +
          (s.pulleys
            ? row(
                "Pulley radii",
                s.pulleys.map((r) => f(r * 1000, 1)).join(" / "),
                "mm",
              )
            : row("Synchronizer", f(s.box.syncError, 0), "RPM")) +
          (p.transmission === "DCT"
            ? row("Outgoing clutch", f(s.box.secondary, 0), "N·m")
            : "") +
          row("Final drive", f(p.final, 2)) +
          row("Clutch", f(s.transfer, 0), "N·m") +
          row("Slip", f(s.slipRPM, 0), "RPM") +
          row("Friction heat", f(s.heat / 1000), "kJ") +
          row("Gearbox oil", f(s.driveHeat.oilC, 2), "°C") +
          row("Differential", f(s.driveHeat.diffC, 2), "°C") +
          row(
            "Clutch wear",
            f(Math.min(100, p.clutchWear + s.driveHeat.wearPct), 4),
            "%",
          ) +
          row("Gear loss", f(s.loss / 1000, 2), "kW") +
          row("Prop shaft", f(s.outputRPM, 0), "RPM") +
          row(
            "Rear L / R",
            w
              .slice(2)
              .map((a) => f((a.omega * 30) / Math.PI, 0))
              .join(" / "),
            "RPM",
          );
    }
    $("road-title").textContent =
      (p.architecture !== "Coupe" ? p.architecture + " · " : "") +
      (ev
        ? "EV"
        : s.engine.config.model + (p.propulsion === "Hybrid" ? " HEV" : "")) +
      " · " +
      p.drive +
      " · " +
      (drive ? "POWERTRAIN" : p.surface.toUpperCase());
    $("road-state").textContent += [
      p.propulsion !== "Combustion" && pack.limited ? "Pack limit" : "",
      w.some((a) => a.modulation < 0.99) ? "ABS" : "",
      s.traction < 0.99 ? "TC" : "",
      w.some((a) => a.stabilityBrake > 0) ? "ESC" : "",
    ]
      .filter(Boolean)
      .map((x) => " · " + x)
      .join("");
    const mapVisible = drive || p.course !== "Bench" || s.distance > 0;
    $("path").hidden = $("path-caption").hidden = !mapVisible;
    if (mapVisible) path(s);
  }
  worker.onmessage = ({ data }) => {
    if (data.type === "captured") return runs.receive(data);
    if (data.type === "download")
      return download("kinetic-road-test.csv", data.csv);
    requestAnimationFrame(() => post("drawn"));
    car = data.state;
    if (!road() || profiling()) return;
    if (monitor().feed(car, true)) return;
    scene?.road(car, mode);
    if (!car.playing || performance.now() - lastUI >= 85) {
      lastUI = performance.now();
      if (
        (activeInput("left") || activeInput("right")) &&
        steeringRequest() !== settings.steer
      )
        apply({ steer: steeringRequest() });
      render(car);
    }
  };
  worker.onerror = () => {
    $("road-state").textContent = "Vehicle worker failed";
  };
  sync();
  return {
    liveRoad: () => (road() ? car : null),
    ranges: {
      testSpeed: [30, 120],
      ...Object.fromEntries(inputs.map(([k, , min, max]) => [k, [min, max]])),
    },
    profile: () => ({ ...settings }),
    setProfile(value) {
      settings = { ...defaultsRoad, ...value };
      sync();
    },
    invalidate() {
      initialized = false;
      car = null;
      trail = [];
    },
    lessonHold: (on) => {
      if (on) releaseInputs();
      post("lessonHold", on);
    },
    isRoad: road,
    roadFrame(s) {
      scene?.road(s, mode);
      render(s);
    },
    suspend: () => {
      releaseInputs();
      post("active", false);
    },
    resume: () => post("active", true),
    ready() {
      if (tabs[0].disabled) tabs.forEach((b) => (b.disabled = false));
    },
    engine: () => mode === "engine",
    key(e) {
      if (road() && !profiling() && e.code === "Space") {
        e.preventDefault();
        post("pause");
      }
    },
  };
}
