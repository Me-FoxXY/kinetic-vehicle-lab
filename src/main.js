import { cycleCSV } from "./cycle-csv.js";
import "./style.css";
import "./select.css";
import logo from "./kinetic.svg";
import { setupLabs } from "./labs.js";
import { defaults } from "./physics/engine.js";
import { catalog, partKey, joints } from "./physics/workshop.js";
import { ecuEditor } from "./ecu-panel.js";
import { layout, layouts, preset } from "./physics/layout.js";
import { integrateLoop } from "./physics/validation.js";
import { monitorPanel, drawPV } from "./monitor.js";
import { FIRING_ORDER } from "./physics/assembly.js";
import { createScene } from "./scene.js";
import { modelInfo } from "./model-info.js";

const parts = [
  "Rotor",
  "Rotor housing",
  "Side plate",
  "Injector",
  "Eccentric shaft",
  "Piston",
  "Connecting rod",
  "Valve",
  "Spark plug",
  "Camshaft",
  "Cylinder head",
  "Cam cover",
  "Cylinder block",
  "Oil sump",
  "Crankshaft",
  "Flywheel",
  "Exhaust headers",
  "Intake runners",
  "Carbon intake plenum",
  "Timing drive",
  "Accessory drive",
];
const settings = [
  ["variation", "Cycle variation", 0, 15, 1, "%"],
  ["needleMs", "Needle ramp", 0.05, 1, 0.01, "ms"],
  ["railVolume", "Rail volume", 12, 80, 1, "mL"],
  ["railPump", "Pump displacement", 25, 700, 5, "mm³/rev"],
  ["pilotPct", "Pilot fuel share", 4, 30, 1, "%"],
  ["compressorSize", "Compressor diameter scale", 65, 145, 5, "%"],
  ["blowerRatio", "Blower speed ratio", 1, 4, 0.1, "×"],
  ["beltLoss", "Belt drive loss", 2, 35, 1, "%"],
  ["catAge", "Catalyst activity loss", 0, 100, 5, "%"],
  ["railDrop", "Rail droop per 100 mg", 0, 30, 1, "%"],
  ["baffles", "Sump baffling", 0, 100, 5, "%"],
  ["benchG", "Bench acceleration", -1.5, 1.5, 0.05, "g"],
  ["fanOn", "Fan switch", 75, 115, 1, "°C"],
  ["ramSpeed", "Bench airflow", 0, 200, 5, "km/h"],
  ["rotorInertia", "Turbo inertia", 5, 60, 1, "µkg·m²"],
  ["coreDrop", "Intercooler loss", 0, 15, 0.5, "kPa"],
  ["shellShare", "Burned mass near wall", 0, 35, 1, "%"],
  ["nozzleScale", "Initial droplet size scale", 60, 180, 5, "%"],
  ["springRate", "Valve spring rate", 18, 60, 1, "N/mm"],
  ["valveMass", "Effective follower mass", 45, 125, 5, "g"],
  ["seatForce", "Spring preload", 70, 250, 5, "N"],
  ["springDamping", "Valve damping", 2, 35, 1, "N·s/m"],
  ["fanSpeed", "Radiator fan speed", 0, 150, 5, "%"],
  ["oilAir", "Sump foam target", 0, 50, 1, "%"],
  ["turbulence", "Charge motion scale", 30, 180, 5, "%"],
  ["chargeScale", "Intake pressure correction", 65, 125, 1, "%"],
  ["pickupRestriction", "Oil pickup obstruction", 0, 95, 1, "%"],
  ["drainRestriction", "Oil drain obstruction", 0, 95, 1, "%"],
  ["capPressure", "Coolant cap pressure", 0, 150, 5, "kPa gauge"],
  ["journalDiameter", "Equivalent journal diameter", 32, 65, 1, "mm"],
  ["bearingSpan", "Bearing support span", 70, 160, 1, "mm"],
  ["chainFault", "Timing chain damage", 0, 100, 5, "%"],
  ["timingSlip", "Timing drive slip", -60, 60, 2, "° crank"],
  ["valveLeak", "Test valve seat leakage", 0, 100, 1, "%"],
  ["pulses", "Injection pulses", 1, 3, 1, ""],
  ["directAdvance", "Direct injection start", 50, 160, 1, "° BTDC"],
  ["rail", "Direct rail pressure", 30, 1800, 10, "bar"],
  ["dieselAdvance", "Diesel injection start", 8, 32, 1, "° BTDC"],
  ["cetane", "Cetane number", 35, 65, 1, "CN"],
  ["preIgnition", "Hot spot before spark", 0, 38, 1, "°"],
  ["runner", "Intake length", 150, 1000, 10, "mm"],
  ["header", "Exhaust length", 200, 1500, 10, "mm"],
  ["recipMass", "Reciprocating mass", 100, 950, 10, "g"],
  ["scavenge", "Transfer pressure", 0, 65, 1, "kPa"],

  ["boostTarget", "Boost target", 0, 140, 5, "kPa"],
  ["wastegate", "Wastegate bypass", 0, 100, 5, "%"],
  ["intercooler", "Intercooler effectiveness", 0, 100, 5, "%"],
  ["lift", "Valve lift scale", 45, 130, 1, "%"],
  ["humidity", "Relative humidity", 0, 100, 5, "%"],
  ["slowFuel", "Slow evaporating fraction", 0, 70, 5, "%"],
  ["wireOhms", "Harness resistance", 0, 150, 5, "mΩ"],
  ["fuseRating", "Accessory fuse", 10, 250, 5, "A"],
  ["relayOpen", "Open relay fault", 0, 1, 1, ""],
  ["electrical", "Electrical demand", 0, 2500, 50, "W"],
  ["alternator", "Alternator capacity", 0, 100, 5, "%"],
  ["coolantLeak", "Coolant leak", 0, 4, 0.1, "L/min"],
  ["gasket", "Head gasket leak", 0, 100, 5, "%"],
  ["bearingFault", "Bearing damage", 0, 100, 5, "%"],
  ["pistonFault", "Piston scuff / seize", 0, 100, 5, "%"],
  ["radiatorFault", "Radiator blockage", 0, 100, 5, "%"],
  ...["Low", "Mid", "High"].flatMap((key, i) => [
    ["fuel" + key, "Fuel · " + [1000, 3500, 6000][i] + " RPM", -25, 25, 1, "%"],
    [
      "advance" + key,
      "Spark · " + [1000, 3500, 6000][i] + " RPM",
      -12,
      12,
      1,
      "°",
    ],
  ]),
  ["intakeAdvance", "Intake cam advance", -20, 20, 2, "° crank"],
  ["exhaustAdvance", "Exhaust cam advance", -20, 20, 2, "° crank"],
  ["octane", "Fuel octane", 80, 105, 1, "RON"],
  ["wallWetting", "Base wall wetting", 0, 60, 1, "%"],
  ["trimCylinder", "Test cylinder", 1, 16, 1, ""],
  ["trimFuel", "Fuel correction", -100, 40, 1, "%"],
  ["trimSpark", "Spark correction", -20, 20, 1, "°"],
  ["idleTarget", "Idle target", 700, 1250, 25, "RPM"],
  ["inertia", "Rotating inertia", 0.25, 1.5, 0.01, "kg·m²"],
  ["starterTorque", "Starter stall torque", 50, 320, 5, "N·m"],
  ["ambientTemp", "Cold soak / ambient", -20, 45, 1, "°C"],
  ["filterRestriction", "Filter obstruction", 0, 100, 1, "%"],
  ["contamination", "Oil contamination", 0, 30, 1, "%"],
  ["pumpSpeed", "Water pump drive", 0, 150, 5, "%"],
  ["coolantLoss", "Coolant missing", 0, 100, 5, "%"],
  ["sparkEnergy", "Spark energy", 0, 100, 1, "mJ"],
  ["sparkDuration", "Spark duration", 0.1, 2, 0.1, "ms"],
  ["injectorFlow", "Injector reference flow", 100, 1000, 10, "cc/min"],
  ["fuelPressure", "Fuel pressure differential", 1, 6, 0.1, "bar"],
  ["injectionStart", "Injection start", 0, 100, 1, "° crank"],
  ["burnDuration", "Base burn duration", 20, 90, 1, "° crank"],
  ["fuelLhv", "Fuel heating value", 38, 46, 0.1, "MJ/kg"],
  ["intakeTemp", "Intake temperature", -10, 70, 1, "°C"],
  ["ambientPressure", "Ambient pressure", 70, 110, 0.5, "kPa"],
  ["backpressure", "Exhaust backpressure", 0, 60, 1, "kPa gauge"],
  ["residual", "Residual gas fraction", 0, 20, 1, "%"],
  ["ringWear", "Ring leakage severity", 0, 100, 1, "%"],
  ["oilCharge", "Oil charge / refill target", 1, 12, 0.1, "L"],
  ["oilViscosity", "Oil viscosity at 100°C", 6, 25, 1, "cP"],
  ["oilPump", "Oil pump displacement", 4, 24, 1, "cc/rev"],
  ["oilRelief", "Oil relief set point", 2, 7, 0.1, "bar"],
  ["bearingClearance", "Bearing clearance proxy", 25, 100, 1, "µm"],
  ["oilLeak", "External leak area", 0, 4, 0.1, "mm²"],
  ["afr", "Air–fuel ratio", 10, 20, 0.1, ":1"],
  ["spark", "Spark advance", 0, 45, 1, "° BTDC"],
  ["compression", "Compression ratio", 7, 22, 0.1, ":1"],
  ["load", "Total external load", 0, 720, 1, "N·m"],
  ["coolant", "Thermostat opening", 40, 110, 1, "°C"],
  ["cooling", "Cooling capacity", 0, 150, 5, "%"],
  ["bore", "Bore", 65, 110, 1, "mm"],
  ["stroke", "Stroke", 50, 110, 1, "mm"],
  ["rod", "Connecting rod", 120, 180, 1, "mm"],
];
const range = ([id, label, min, max, step, unit]) =>
  `<div class="range-control"><div><label for="${id}">${label}</label><output id="${id}-out" for="${id}">${defaults[id]} <small>${unit}</small></output></div><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${defaults[id]}"></div>`;
const settingGroups = [
  ["Start, idle & load", "ambientTemp starterTorque idleTarget inertia load"],
  ["Cylinder balance", "trimCylinder trimFuel trimSpark"],
  [
    "Transient systems",
    "variation needleMs railDrop railVolume railPump pilotPct compressorSize blowerRatio beltLoss baffles benchG fanOn ramSpeed rotorInertia coreDrop",
  ],
  [
    "Fuel & ignition",
    "afr octane slowFuel wallWetting spark sparkEnergy sparkDuration injectorFlow fuelPressure injectionStart burnDuration fuelLhv",
  ],
  [
    "Air & cylinder",
    "intakeAdvance exhaustAdvance intakeTemp ambientPressure humidity backpressure residual compression ringWear",
  ],
  [
    "Lubrication & leak fault",
    "oilLeak oilAir pickupRestriction drainRestriction filterRestriction contamination oilCharge oilViscosity oilPump oilRelief bearingClearance",
  ],
  [
    "Cooling system",
    "coolant cooling fanSpeed pumpSpeed coolantLoss capPressure",
  ],
  [
    "Injection & gas dynamics",
    "shellShare nozzleScale turbulence chargeScale pulses directAdvance rail dieselAdvance cetane preIgnition runner header recipMass scavenge",
  ],
  ["Valve springs", "springRate valveMass seatForce springDamping"],
  ["Geometry", "bore stroke rod journalDiameter bearingSpan"],
  ["Boost & valve lift", "boostTarget wastegate intercooler lift"],
  ["Exhaust catalyst", "catAge"],
  ["ECU maps", "fuelLow fuelMid fuelHigh advanceLow advanceMid advanceHigh"],
  ["Electrical system", "electrical alternator wireOhms fuseRating relayOpen"],
  [
    "Fault injection",
    "chainFault timingSlip valveLeak gasket bearingFault pistonFault radiatorFault coolantLeak",
  ],
];
const groupedSettings = settingGroups
  .map(
    ([title, ids], index) =>
      `<details class="settings-group" ><summary>${title}</summary>${index === 2 ? '<label class="fuel-switch"><input id="transient" type="checkbox"> Enable transient physics</label><p class="hint">Uses engineering fidelity. Vehicle motion replaces bench acceleration and airflow. Choose Turbo for the rotor model.</p>' : ""}${index === 1 ? '<label class="fuel-switch"><input type="checkbox" id="misfire"> Disable spark on test cylinder</label><p class="hint">Only this cylinder receives the corrections. Selecting another test cylinder moves the adjustments.</p>' : ""}${ids
        .split(" ")
        .map((id) => range(settings.find((s) => s[0] === id)))
        .join("")}</details>`,
  )
  .join("");
document.querySelector("#app").innerHTML = `
<main class="studio"><div id="viewport"><div id="webgl-error" hidden></div></div>
<header class="topbar"><a href="/" class="brand" aria-label="Kinetic Vehicle Lab home"><img src="${logo}" alt="" width="42" height="42"><span>KINETIC<em>VEHICLE LAB</em></span></a><div class="engine-title"><span class="red-line"></span><strong>V12 / 60°</strong><span id="displacement">6.0 L</span><span class="desktop-only">NATURALLY ASPIRATED</span></div><div class="header-actions"><button id="settings-toggle" aria-expanded="false" aria-controls="settings-panel">Engine setup</button><button id="model-info" aria-label="Model and assumptions">ⓘ</button></div></header>
<aside class="view-panel glass" aria-label="Engine viewing controls"><div id="views"><div class="panel-caption">ASSEMBLY</div><div class="view-options">${[
  ["assembled", "Assembled", "1"],
  ["exploded", "Exploded", "2"],
  ["cutaway", "Cutaway", "3"],
  ["xray", "X-ray", "4"],
  ["wireframe", "Wireframe", "5"],
]
  .map(
    ([id, name, key]) =>
      `<button data-view="${id}" class="${id === "assembled" ? "active" : ""}" aria-pressed="${id === "assembled"}"><span>${name}</span><kbd>${key}</kbd></button>`,
  )
  .join(
    "",
  )}</div><div class="panel-rule"></div><div class="panel-caption">CAMERA</div><div class="camera-grid">${["Hero", "Front", "Side", "Top"].map((x) => `<button data-camera="${x.toLowerCase()}">${x}</button>`).join("")}</div><label class="labels-toggle"><input type="checkbox" id="labels"> Component labels</label><div class="panel-rule"></div><button class="data-open" id="data-toggle" aria-expanded="false" aria-controls="data-panel"><span>Engineering data</span><span>＋</span></button><button id="part-open" class="data-open">Workshop <span>＋</span></button></div>
<div id="parts" hidden>
<button id="part-close" class="data-open">‹ All views</button>
<label class="field-label" for="part">Component</label><select id="part">${parts.map((x) => `<option>${x}</option>`).join("")}</select>
<div id="part-info"></div><p id="part-guide"></p>
<div class="inspect-actions"><button id="frame-part">Focus part</button><button id="measure" aria-pressed="false">Measure</button></div>
 <details id="precision-bay" class="settings-group"><summary>Assembly checks</summary>
 <label><input type="checkbox" id="strict-build"> Precision build</label>
 <p id="joint-state" class="hint"></p>
 <div id="bolt-tools"><label>Bolt <select id="bolt"><option>1</option><option>2</option><option>3</option><option>4</option></select></label>
 <label>Torque in N·m <input type="number" min="1" max="200" id="wrench" value="10"></label>
 <button class="full-button" id="tighten">Tighten bolt</button></div>
 <button id="strip-engine" class="full-button">Strip engine</button>
 <p class="hint">Training values only. Precision builds require individual reassembly.</p></details>
 <div id="service-note" role="status"></div>
 <details class="settings-group" id="history-service"><summary>Service history</summary><ol id="work-log"></ol><button id="log-save" class="full-button">Export service log</button></details><div id="removed-list"></div>
 <div id="replacement" hidden><label class="field-label" for="condition">Replacement</label><select id="condition"><option value="new">Standard · new</option><option value="worn">Worn · fault test</option></select>
 <label class="field-label" id="fit-label">Piston size <select id="offset"><option value="0">Nominal</option><option value="50">+50 µm</option><option value="200">+200 µm</option></select></label>
 <label class="field-label" id="wheel-label">Flywheel inertia<select id="wheel-inertia"><option value=".3">0.30 kg·m²</option><option value=".7">0.70 kg·m²</option></select></label>
 <button id="replace" class="full-button">Fit replacement</button></div>
<label class="labels-toggle"><input type="checkbox" id="isolate"> Isolate part</label>
<button id="remove" class="full-button">Remove part</button><button id="restore" class="full-button">Reassemble all</button>
<div class="panel-rule"></div>
<label class="field-label" for="axis">Cutaway plane</label>
<select id="axis"><option value="x">X · across</option><option value="y">Y · height</option><option value="z">Z · length</option></select>
<input aria-label="Section position" type="range" id="section" min="-7" max="7" value="0" step=".1">
<label class="field-label" for="spread">Exploded spacing</label>
<input id="spread" type="range" min="0" max="140" value="100">
</div></aside>
<button hidden id="dimension" title="Exit measurement" aria-live="polite"></button>
<div id="legend" class="glass" hidden></div>
<aside class="instrument-panel glass" aria-label="Engine instruments"><div class="panel-caption"><span class="live-dot"></span>LIVE ENGINE STATE</div><div class="tachometer"><svg viewBox="0 0 220 160" aria-hidden="true"><path class="gauge-track" d="M 35 135 A 88 88 0 1 1 185 135"/><path class="gauge-redline" d="M 184 24 A 88 88 0 0 1 185 135"/>${Array.from(
  { length: 7 },
  (_, i) => {
    const a = ((-140 + (i * 280) / 6) * Math.PI) / 180,
      x = 110 + Math.sin(a) * 87,
      y = 90 - Math.cos(a) * 87,
      x2 = 110 + Math.sin(a) * 79,
      y2 = 90 - Math.cos(a) * 79;
    return `<line x1="${x}" y1="${y}" x2="${x2}" y2="${y2}"/>`;
  },
).join(
  "",
)}<g id="needle"><path d="M 107 93 L 110 20 L 113 93 Z"/><circle cx="110" cy="90" r="5"/></g><text x="42" y="122">0</text><text x="36" y="64">1</text><text x="64" y="27">2</text><text x="108" y="13">3</text><text x="153" y="27">4</text><text x="180" y="64">5</text><text x="180" y="122">6</text></svg><div class="rpm-reading"><strong id="metric-rpm">—</strong><span>RPM</span></div></div><div class="engine-metrics"><div><span>TORQUE</span><strong id="metric-torque">—</strong><small>N·m</small></div><div><span>POWER</span><strong id="metric-power">—</strong><small>kW</small></div><div><span>FUEL</span><strong id="metric-fuel">—</strong><small>L/h</small></div></div><div class="firing-header"><span>FIRING ORDER</span><span>60° interval</span></div><div class="firing-order">${FIRING_ORDER.map((id) => `<button data-cylinder="${id}" aria-label="Inspect cylinder ${id}" aria-pressed="${id === 1}">${id}</button>`).join("")}</div><div class="cylinder-readout"><span id="cylinder-name">CYLINDER 01</span><strong id="stroke-badge">INTAKE</strong><div><span id="pressure">— bar</span><span id="temperature">— K</span><span id="crank-label">—°</span></div></div><div class="process-summary"><span id="live-process">Intake / mixing</span><span id="live-oil">Oil pressure —</span><span id="engine-warning" role="status"></span></div></aside>
<section class="glass drawer" id="settings-panel" hidden aria-label="Engine setup"><div class="drawer-heading"><h2>Engine setup</h2><button id="settings-close" aria-label="Close engine setup">✕</button></div><div class="model-select"><label>Engine family<select id="family">${Object.entries(
  layouts,
)
  .map(
    ([id, s]) =>
      `<option value="${id}" ${id === "V12" ? "selected" : ""}>${s.name}</option>`,
  )
  .join(
    "",
  )}</select></label><label>Induction<select id="induction"><option value="natural">Natural</option><option value="turbo">Turbo</option><option value="super">Supercharger</option></select></label></div><label class="field-label" for="delivery">Fuel delivery</label><select id="delivery"><option value="port">Port injection</option><option value="direct">Direct injection</option></select>
 <label class="fuel-switch"><input type="checkbox" id="waves" checked> Reflected pressure waves</label>
 <label class="fuel-switch" hidden><input type="checkbox" id="fit" checked> GX200 two-point fit</label><p class="hint" id="layout-info"></p>
 <label class="fuel-switch"><input id="ecu" type="checkbox"> ECU maps & variable valve lift</label><details class="settings-group" id="maps"><summary>ECU calibration</summary></details><p class="hint">Changing family resets the engine and road test. Open Monitor for sensors, faults and recordings.</p><div class="run-controls"><button id="cold">Cold soak</button><button id="starter">Start</button><button id="shutdown">Stop</button></div>
<p class="hint" id="run-state"></p>
<details class="settings-group"><summary>Oil starvation demonstration</summary><p class="hint">Start a fresh V12 at 3,000 RPM with 1.8 L of oil and a 4 mm² leak. Monitor records the sequence up to failure. This resets the current engine and road test.</p><button id="oil-demo" class="full-button">Reset & run oil loss at 1×</button></details><p class="hint">Cold soak resets fluids and wear at ambient temperature. Starting from governed mode releases the load and closes the throttle for idle at 1×. Free running keeps your throttle and load settings.</p>
<label class="field-label" for="mode">Operating mode</label><select id="mode"><option value="governed">Governed RPM · dynamometer</option><option value="free">Free running · load + inertia</option></select><label class="fuel-switch"><input id="fuel-enabled" type="checkbox" checked> Fuel injection enabled</label><p class="hint" id="mode-hint">The dynamometer holds the requested speed.</p>${groupedSettings}<label class="field-label" for="fidelity">Calculation model</label><select id="fidelity"><option value="engineering">Two-zone + heat transfer · 0.5°</option><option value="educational">Adiabatic educational model · 2°</option></select><p class="hint">Geometry changes rebuild the assembly. Load applies to the whole engine.</p><button id="fuse-repair" hidden class="full-button">Replace fuse · stop engine first</button><button id="refill-oil" class="full-button">Refill oil to selected charge</button><p class="hint">Leakage drains the sump in simulation time. Refilling adds oil; it does not erase leaked oil. Geometry and flow paths are schematic.</p><button id="reset" class="full-button">Reset simulation & settings</button></section>
<section class="glass data-panel" id="data-panel" hidden aria-label="Engineering data"><div class="drawer-heading"><div><h2>Inside the cycle</h2><p id="chart-subtitle">Cylinder 1 · 720° crank rotation</p></div><button id="data-close" aria-label="Close engineering data">✕</button></div><label class="field-label" for="chart-mode">Cycle trace</label><select id="chart-mode"><option value="pv">Pressure–volume loop</option><option value="pressure">Cylinder pressure · bar</option><option value="temperature">Gas temperature · K</option><option value="core">Burned core · K</option><option value="shell">Near-wall layer · K</option><option value="dropMicrons">Airborne droplet · µm</option><option value="airborneFuel">Airborne liquid fuel · mg</option><option value="intakeLift">Intake lift · mm</option><option value="exhaustLift">Exhaust lift · mm</option><option value="hot">Burned zone · K</option><option value="cold">Unburned zone · K</option><option value="intakeWave">Intake wave · kPa</option><option value="exhaustWave">Exhaust wave · kPa</option><option value="heatReleasePerDegree">Heat release · J/°</option><option value="burned">Burn progress · %</option></select><div class="chart-wrapper"><canvas id="chart" role="img" aria-label="Calculated cylinder pressure over the cycle"></canvas></div><button class="full-button" id="pin-cycle">Pin cycle for comparison</button><p class="hint" id="cycle-delta"></p><p class="hint" id="pv-work" hidden></p><div class="strokes">${["Intake", "Compression", "Power", "Exhaust"].map((s, i) => `<button data-angle="${i * 180 + 90}">${s}</button>`).join("")}</div><div class="process-inspector"><strong id="process-stage">Waiting for cycle</strong><div id="process-state"></div><div class="event-controls"><button data-event="injection">Injection</button><button data-event="spark">Spark</button><button data-event="burn">Burn</button><button data-event="exhaust">Exhaust</button></div><button id="focus-cylinder" class="full-button">Focus selected cylinder</button></div><div class="metric-filter"><select id="metric-group" aria-label="Engineering data category"><option value="all">All readings</option><option value="burn">Combustion</option><option value="loads">Mechanics</option><option value="fluids">Fluids</option></select><input id="metric-query" aria-label="Filter engineering data" placeholder="Find a reading" type="search"></div><p id="no-metrics" hidden>No matching readings</p><dl id="telemetry"></dl><h3 class="energy-title">Whole-engine energy rate</h3><dl id="energy-budget"></dl><button id="export" class="full-button">Export cylinder cycle CSV</button><p class="hint">Pressure and motion describe the selected cylinder. Torque, power and fuel rate describe the complete engine.</p></section>
<div class="scene-caption"><span class="overline">INTERACTIVE ENGINE STUDY</span><h1>Precision in motion.</h1><p id="view-description">A complete assembly. Every cycle calculated.</p></div>
<section class="control-dock glass" aria-label="Simulation controls"><div class="systems"><span>SYSTEMS</span>${[
  ["all", "All"],
  ["rotating", "Rotating"],
  ["valvetrain", "Valvetrain"],
  ["induction", "Induction"],
  ["exhaust", "Exhaust"],
  ["ignition", "Ignition"],
  ["combustion", "Combustion"],
  ["lubrication", "Lubrication"],
  ["cooling", "Cooling"],
  ["temperature", "Thermal map"],
  ["pressure", "Pressure map"],
  ["stress", "Rod stress"],
  ["damage", "Damage"],
]
  .map(
    ([id, label]) =>
      `<button data-system="${id}" class="${id === "all" ? "active" : ""}" aria-pressed="${id === "all"}">${label}</button>`,
  )
  .join(
    "",
  )}</div><div class="transport"><button id="play" class="play-button">Ⅱ Pause</button><div class="dock-range"><label for="rpm">TARGET RPM</label><input id="rpm" type="range" min="600" max="6000" step="50" value="1800"><output for="rpm" id="rpm-out">1,800</output></div><div class="dock-range throttle-range"><label for="throttle">THROTTLE</label><input id="throttle" type="range" min="0" max="100" value="70"><output for="throttle" id="throttle-out">70%</output></div><div class="time-scale"><label for="speed">TIME</label><select id="speed"><option value="0.005">0.005×</option><option value="0.02" selected>0.02×</option><option value="0.1">0.1×</option><option value="1">1×</option></select></div><button id="step" disabled title="Pause to advance 5 crank degrees">Step 5°</button></div></section>
<footer><span class="navigation-help">Drag to orbit · Scroll to zoom · Click a component to inspect</span><span id="status" role="status">Starting physics worker…</span><span class="model-note">Physics-driven · Approximate model</span></footer></main>${modelInfo}`;

const $ = (id) => document.getElementById(id),
  fmt = (n, d = 1) =>
    Number.isFinite(n)
      ? n.toLocaleString("en-US", {
          minimumFractionDigits: d,
          maximumFractionDigits: d,
        })
      : "—";
let selectedCylinder = 1,
  state,
  samples = [],
  lastUI = 0,
  scene;
function selectCylinder(id, component) {
  send("select", id);
  selectedCylinder = id;
  scene?.selectCylinder(id);
  if (
    component &&
    Array.from($("part").options).some((o) => o.value === component)
  ) {
    if (document.querySelector(".studio.focused")) $("focus-view").click();
    $("part").value = component;
    $("isolate").checked = true;
    $("part-open").click();
    document.querySelector(".view-panel").scrollTop = 0;
  }
  $("cylinder-name").textContent =
    `${state?.config.period === 1080 ? "FACE" : "CYLINDER"} ${String(id).padStart(2, "0")}`;
  $("chart-subtitle").textContent =
    `${state?.config.period === 1080 ? "Face" : "Cylinder"} ${id} · ${state?.config.period ?? 720}° shaft rotation`;
  document
    .querySelectorAll("[data-cylinder]")
    .forEach((b) =>
      b.setAttribute("aria-pressed", Number(b.dataset.cylinder) === id),
    );
  if (state) updateUI();
  drawChart();
}
try {
  scene = createScene($("viewport"), selectCylinder);
} catch (error) {
  $("webgl-error").hidden = false;
  $("webgl-error").textContent =
    "WebGL could not initialize. Engineering data is still available.";
  console.error(error);
}
const worker = new Worker(new URL("./physics/worker.js", import.meta.url), {
  type: "module",
});
const send = (type, value) => worker.postMessage({ type, value });
const updateECU = ecuEditor($("maps"), send);
const labs = setupLabs(
  scene,
  () => state,
  send,
  () => monitor,
  () => {
    togglePanel("settings-panel", "settings-toggle", false);
    togglePanel("data-panel", "data-toggle", false);
    showParts(false);
    $("labels").checked = false;
    scene?.setLabels(false);
    scene?.restore();
    setView("assembled");
  },
  (tune) => {
    labs.invalidate();
    for (const [id, value] of Object.entries(tune)) {
      $(id).value = value;
      $(id + "-out").textContent =
        value + " " + settings.find((s) => s[0] === id)[5];
    }
    send("config", tune);
  },
);
const monitor = monitorPanel(
  labs,
  send,
  (s) => {
    state = s;
    scene?.update(s);
    updateUI();
    drawChart();
  },
  (cfg) => loadEngine(cfg),
);
scene?.bindQuality($("render-quality"), $("render-stats"));
const quickEvents = document.querySelector(".event-controls").cloneNode(true);
quickEvents.hidden = true;
quickEvents.classList.add("quick-events");
document.querySelector(".instrument-panel").append(quickEvents);
function togglePanel(panel, button, force) {
  const open = force ?? $(panel).hidden;
  $(panel).hidden = !open;
  $(button).setAttribute("aria-expanded", open);
  if (open) {
    $(panel).scrollTop = 0;
    const other = panel === "data-panel" ? "settings-panel" : "data-panel";
    $(other).hidden = true;
    $(other === "data-panel" ? "data-toggle" : "settings-toggle").setAttribute(
      "aria-expanded",
      "false",
    );
  }
  send("showCurve", !$("data-panel").hidden);
  if (panel === "data-panel" && open) {
    if (state) updateUI();
    drawChart();
  }
}
$("settings-toggle").onclick = () =>
  togglePanel("settings-panel", "settings-toggle");
$("settings-close").onclick = () =>
  togglePanel("settings-panel", "settings-toggle", false);
$("data-toggle").onclick = () => togglePanel("data-panel", "data-toggle");
$("data-close").onclick = () => togglePanel("data-panel", "data-toggle", false);
const descriptions = {
  assembled: "A complete assembly. Every cycle calculated.",
  exploded: "Explore the layers. The physics stays connected.",
  cutaway: "Reveal the cylinders, pistons and rotating assembly.",
  xray: "See through the housings into the working engine.",
  wireframe: "Inspect the geometry behind the assembly.",
};
let automaticLabels = false;
function setView(value) {
  if (value === "exploded" && !$("labels").checked) {
    automaticLabels = $("labels").checked = true;
    scene?.setLabels(true);
  } else if (value !== "exploded" && automaticLabels) {
    automaticLabels = $("labels").checked = false;
    scene?.setLabels(false);
  }
  if (value === "assembled" || $("isolate").checked) setSystem("all");
  scene?.setView(value);
  document.querySelectorAll("[data-view]").forEach((b) => {
    const active = b.dataset.view === value;
    b.classList.toggle("active", active);
    b.setAttribute("aria-pressed", active);
  });
  $("view-description").textContent = descriptions[value];
}
document
  .querySelectorAll("[data-view]")
  .forEach((b) => (b.onclick = () => setView(b.dataset.view)));
document
  .querySelectorAll("[data-camera]")
  .forEach((b) => (b.onclick = () => scene?.setCamera(b.dataset.camera)));
function setSystem(value) {
  quickEvents.hidden = value !== "combustion";
  $("legend").hidden = ![
    "temperature",
    "pressure",
    "stress",
    "damage",
    "cooling",
    "lubrication",
  ].includes(value);
  $("legend").dataset.map = value;
  $("isolate").checked = false;
  scene?.inspect($("part").value, false);
  scene?.setSystem(value);
  document.querySelectorAll("[data-system]").forEach((b) => {
    const active = b.dataset.system === value;
    b.classList.toggle("active", active);
    b.setAttribute("aria-pressed", active);
  });
  if (state) updateUI();
}
document.querySelectorAll("[data-system]").forEach(
  (b) =>
    (b.onclick = () => {
      if (
        [
          "combustion",
          "lubrication",
          "ignition",
          "cooling",
          "pressure",
          "stress",
          "damage",
          "temperature",
        ].includes(b.dataset.system)
      )
        setView("xray");
      setSystem(b.dataset.system);
      if (b.dataset.system === "combustion")
        scene?.focusCylinder(selectedCylinder);
      if (
        [
          "cooling",
          "lubrication",
          "pressure",
          "stress",
          "damage",
          "temperature",
          "all",
        ].includes(b.dataset.system)
      )
        scene?.setCamera("hero");
    }),
);

document
  .querySelectorAll("[data-cylinder]")
  .forEach(
    (b) => (b.onclick = () => selectCylinder(Number(b.dataset.cylinder))),
  );
$("labels").onchange = () => {
  automaticLabels = false;
  scene?.setLabels($("labels").checked);
};
for (const [id, , , , , unit] of settings)
  $(id).oninput = () => {
    $(`${id}-out`).innerHTML = `${$(id).value} <small>${unit}</small>`;
    send("config", { [id]: Number($(id).value) });
    if (id === "trimCylinder") selectCylinder(Number($(id).value));
  };
for (const id of ["rpm", "throttle"])
  $(id).oninput = () => {
    $(`${id}-out`).textContent =
      id === "rpm" ? fmt(Number($(id).value), 0) : `${$(id).value}%`;
    send("config", { [id]: Number($(id).value) });
  };
function updateMode() {
  const free = $("mode").value === "free";
  $("rpm").disabled = free;
  $("mode-hint").textContent = free
    ? "Speed follows torque, inertia and load. Close the throttle for idle control."
    : "The dynamometer holds the requested speed.";
}
$("transient").onchange = () => {
  const enable = $("transient").checked;
  if (enable) $("fidelity").value = "engineering";
  send(
    "config",
    enable ? { transient: 1, fidelity: "engineering" } : { transient: 0 },
  );
};
for (const id of ["mode", "fidelity"])
  $(id).onchange = () => {
    if (id === "fidelity" && $(id).value === "educational") {
      $("transient").checked = false;
      send("config", { fidelity: "educational", transient: 0 });
    } else send("config", { [id]: $(id).value });
    updateMode();
  };
$("fuel-enabled").onchange = () =>
  send("config", { fuelEnabled: $("fuel-enabled").checked ? 1 : 0 });
$("refill-oil").onclick = () => send("refill");
function inspectChamber() {
  if (
    !$("data-panel").hidden &&
    $("data-panel").getBoundingClientRect().right > innerWidth / 2 - 100
  )
    togglePanel("data-panel", "data-toggle", false);
  setView("xray");
  setSystem("combustion");
  scene?.focusCylinder(selectedCylinder);
}
$("focus-cylinder").onclick = inspectChamber;
$("chart-mode").onchange = () => drawChart();
document.querySelectorAll("[data-event]").forEach(
  (b) =>
    (b.onclick = () => {
      const local = state?.events[b.dataset.event];
      if (!Number.isFinite(local)) return;
      send(
        "seek",
        (local +
          state.assembly.firingOrder.indexOf(selectedCylinder) *
            state.assembly.interval) %
          state.config.period,
      );
      inspectChamber();
    }),
);
$("speed").onchange = () => send("scale", Number($("speed").value));
$("play").onclick = () => send("running", !state?.running);
$("step").onclick = () => send("step");
$("model-info").onclick = () => $("assumptions").showModal();
$("close-info").onclick = () => $("assumptions").close();
function controlsFor(p) {
  const diesel = p.model === "D4",
    two = p.model === "T2",
    rotor = layout(p).period === 1080;
  $("delivery").value = p.delivery;
  $("delivery").disabled = diesel || two;
  $("waves").checked = Boolean(p.waves);
  $("fit").checked = Boolean(p.fit);
  $("fit").parentElement.hidden = p.model !== "S1";
  $("layout-info").textContent = diesel
    ? "Compression ignition · common rail"
    : two
      ? "360° cycle · transfer and exhaust ports"
      : rotor
        ? layout(p).order.length + " faces · 1080° shaft cycle · 3:1 drive"
        : p.model === "S1"
          ? "GX200 reference · 12.4 N·m at 2500 RPM · 4.3 kW at 3600 RPM"
          : "Four-stroke · spark ignition";
  for (const id of [
    "dieselAdvance",
    "cetane",
    "railVolume",
    "railPump",
    "pilotPct",
  ])
    $(id).closest(".range-control").hidden = !diesel;
  for (const id of [
    "sparkEnergy",
    "spark",
    "sparkDuration",
    "trimSpark",
    "octane",
    "preIgnition",
    "advanceLow",
    "advanceMid",
    "advanceHigh",
  ])
    $(id).closest(".range-control").hidden = diesel;
  for (const id of ["bore", "stroke", "rod", "recipMass"])
    $(id).closest(".range-control").hidden = rotor;
  for (const id of [
    "intakeAdvance",
    "exhaustAdvance",
    "valveLeak",
    "timingSlip",
    "chainFault",
    "springRate",
    "seatForce",
    "springDamping",
    "valveMass",
  ])
    $(id).closest(".range-control").hidden = rotor || two;
  $("scavenge").closest(".range-control").hidden = !two;
  $("rail").min = diesel ? 400 : 30;
  $("rail").value = p.rail;
  $("pistonFault").closest(".range-control").hidden = rotor;
  $("gasket").closest(".range-control").hidden = rotor;
  document.querySelector('[data-system="valvetrain"]').hidden = two || rotor;
  document
    .querySelectorAll("[data-event=spark]")
    .forEach((b) => (b.hidden = diesel));
  $("misfire").parentElement.hidden = rotor;

  $("rail").closest(".range-control").hidden = p.delivery !== "direct";
  $("directAdvance").closest(".range-control").hidden =
    diesel || p.delivery !== "direct";
  for (const id of ["fuelPressure", "injectionStart"])
    $(id).closest(".range-control").hidden = p.delivery === "direct";
  $("misfire").parentElement.lastChild.textContent = diesel
    ? " Disable ignition on test cylinder"
    : " Disable spark on test cylinder";
  document
    .querySelectorAll("[data-angle]")
    .forEach(
      (b, i) =>
        (b.textContent = (
          two
            ? ["Scavenge", "Compress", "Power", "Exhaust"]
            : ["Intake", "Compression", "Power", "Exhaust"]
        )[i]),
    );
}
$("delivery").onchange = () => {
  const delivery = $("delivery").value;
  controlsFor({ ...state.config, delivery });
  send("config", { delivery });
};
for (const k of ["fit", "waves"])
  $(k).onchange = () => send("config", { [k]: Number($(k).checked) });
function loadEngine(cfg) {
  const p = { ...defaults, ...preset(cfg.model), ...cfg };
  monitor.reset();
  labs.invalidate();
  scene?.restore();
  showParts(false);
  setView("assembled");
  $("trimCylinder").max = layout(p).order.length;
  controlsFor(p);
  for (const [id, , , , , unit] of settings) {
    $(id).value = p[id];
    $(id + "-out").textContent = p[id] + " " + unit;
  }
  $("rpm").value = p.rpm;
  $("rpm-out").textContent = fmt(p.rpm, 0);
  $("throttle").value = p.throttle;
  $("throttle-out").textContent = p.throttle + "%";
  $("misfire").checked = !!p.missCylinder;
  $("fuel-enabled").checked = !!p.fuelEnabled;
  $("family").value = p.model;
  $("induction").value = p.induction;
  $("ecu").checked = !!p.ecu;
  $("mode").value = p.mode;
  $("fidelity").value = p.fidelity;
  $("transient").checked = Boolean(p.transient);
  $("speed").value = "0.02";
  selectedCylinder = 1;
  document.querySelector(".firing-order").dataset.family = "";
  updateMode();
  send("reset", p);
}
$("oil-demo").onclick = () => {
  loadEngine({
    model: "V12",
    oilCharge: 1.8,
    oilLeak: 4,
    rpm: 3000,
    throttle: 70,
  });
  $("speed").value = "1";
  send("scale", 1);
  $("settings-close").click();
  document.querySelector('[data-system="lubrication"]').click();
  $("monitor-open").click();
};
$("family").onchange = () => loadEngine({ model: $("family").value });
$("reset").onclick = () => loadEngine({ model: $("family").value });
$("induction").onchange = () =>
  send("config", { induction: $("induction").value });
$("ecu").onchange = () => send("config", { ecu: Number($("ecu").checked) });
document.querySelectorAll("[data-angle]").forEach(
  (b) =>
    (b.onclick = () => {
      const offset =
        state.assembly.firingOrder.indexOf(selectedCylinder) *
        state.assembly.interval;
      send(
        "seek",
        ((Number(b.dataset.angle) * state.config.period) / 720 + offset) %
          state.config.period,
      );
    }),
);
document.addEventListener("keydown", (event) => {
  if (
    event.target.closest("input,select,textarea,button") ||
    $("assumptions").open ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey
  )
    return;
  if (!labs.engine()) return labs.key(event);
  const views = ["assembled", "exploded", "cutaway", "xray", "wireframe"];
  if (event.key >= "1" && event.key <= "5")
    setView(views[Number(event.key) - 1]);
  if (event.code === "Space") {
    event.preventDefault();
    send("running", !state?.running);
  }
  if (event.key.toLowerCase() === "h") scene?.setCamera("hero");
});
worker.onmessage = ({ data }) => {
  if (data.type === "curve") {
    samples = data.samples;
    if (samples.length) {
      const volumes = samples.map((s) => s.volume);
      const swept = Math.max(...volumes) - Math.min(...volumes);
      const work = integrateLoop(samples);
      $("pv-work").textContent =
        `Loop work ${fmt(work, 2)} J · IMEP ${fmt(work / swept / 1e5, 2)} bar`;
    }
  } else {
    requestAnimationFrame(() => send("presented"));
    if (labs.engine() && monitor.feed(data.state, false)) return;
    const oldConfig = state?.config;
    state = data.state;
    if (
      oldConfig &&
      state.workshop.note !== "Select a part to inspect or remove." &&
      state.stopped
    ) {
      for (const [id, , , , , unit] of settings)
        if (oldConfig[id] !== state.config[id]) {
          $(id).value = state.config[id];
          $(id + "-out").textContent = state.config[id] + " " + unit;
        }
      $("misfire").checked = !!state.config.missCylinder;
    }
    if (
      state.config.model !==
      document.querySelector(".firing-order").dataset.family
    ) {
      const group = document.querySelector(".firing-order");
      group.dataset.family = state.config.model;
      const spec = layout(state.config);
      group.innerHTML = spec.order
        .map(
          (id) =>
            `<button data-cylinder="${id}" aria-label="Inspect cylinder ${id}" aria-pressed="${id === 1}">${id}</button>`,
        )
        .join("");
      group
        .querySelectorAll("button")
        .forEach(
          (b) => (b.onclick = () => selectCylinder(Number(b.dataset.cylinder))),
        );
      group.style.display = spec.order.length > 9 ? "grid" : "";
      group.style.gridTemplateColumns =
        "repeat(" +
        (spec.order.length > 8
          ? Math.ceil(spec.order.length / 2)
          : spec.order.length) +
        ", minmax(0,1fr))";
      document.querySelector(".firing-header span:last-child").textContent =
        Number(spec.interval.toFixed(2)) + "° interval";
      document.querySelector(".engine-title strong").textContent =
        spec.name + (spec.angle ? " / " + spec.angle * 2 + "°" : "");
      $("trimCylinder").max = spec.order.length;
      $("part").replaceChildren(
        ...catalog(state.config).map((n) => new Option(n, n)),
      );
      $("part").value = state.config.period === 1080 ? "Rotor" : "Piston";
      controlsFor(state.config);
      selectCylinder(state.config.trimCylinder);
    }
    labs.ready();
    if (!labs.engine()) return;
    scene?.update(state);
    if (!state.running || performance.now() - lastUI > 85) {
      updateUI();
      lastUI = performance.now();
    }
  }
  if (!$("data-panel").hidden) drawChart();
};
worker.onerror = (event) => {
  $("status").textContent = `Physics worker error: ${event.message}`;
};
function updateUI() {
  if (state) {
    $("fuse-repair").hidden = !state.systems.fuseOpen;
    $("fuse-repair").disabled = !state.stopped;
    $("fuse-repair").textContent = state.stopped
      ? "Replace accessory fuse"
      : "Fuse open · stop to replace";
  }
  const s = state,
    c = s.assembly.cylinders[selectedCylinder - 1],
    m = s.assembly.metrics;
  updateTrend(s.simTime, s.config.model + "." + selectedCylinder, s, c);
  updateCycle(
    s,
    c,
    selectedCylinder,
    !quickEvents.hidden && !$("isolate").checked,
  );
  updateECU(s);
  $("metric-rpm").textContent = fmt(s.rpm, 0);
  $("small-name").textContent =
    s.config.model + " · " + fmt(s.assembly.displacement * 1000, 1) + " L";
  $("small-speed").textContent = fmt(s.rpm, 0) + " RPM";
  $("small-extra").textContent =
    fmt(m.torque, 0) + " N·m  /  " + fmt(m.power / 1000, 1) + " kW";
  $("metric-torque").textContent = fmt(m.torque, 0);
  $("metric-power").textContent = fmt(m.power / 1000, 1);
  $("metric-fuel").textContent = fmt(m.fuelLitresPerHour, 1);
  $("needle").setAttribute(
    "transform",
    `rotate(${-140 + (Math.min(6000, s.rpm) / 6000) * 280} 110 90)`,
  );
  document.querySelector(".engine-title .desktop-only").textContent = {
    natural: "NATURALLY ASPIRATED",
    turbo: "TURBOCHARGED",
    super: "SUPERCHARGED",
  }[s.config.induction];
  $("displacement").textContent = `${fmt(s.assembly.displacement * 1000, 1)} L`;
  $("pressure").textContent = `${fmt(c.pressure / 1e5, 1)} bar`;
  $("temperature").textContent = `${fmt(c.temperature, 0)} K`;
  $("crank-label").textContent = `${fmt(c.angle, 0)}°`;
  $("stroke-badge").textContent = c.stroke.toUpperCase();
  $("stroke-badge").dataset.stroke = c.stroke;
  $("play").textContent = s.running ? "Ⅱ Pause" : "▷ Resume";
  $("play").disabled = s.stopped;
  if (document.querySelector(".studio.focused") && labs.engine()) {
    $("focus-play").textContent = $("play").textContent;
    $("focus-play").disabled = s.stopped;
  }
  $("run-state").textContent = s.phase + " · " + fmt(s.rpm, 0) + " RPM";
  const locked = s.workshop.removed.length > 0;
  $("starter").disabled = !s.stopped || s.damage >= 1 || locked;
  $("cold").disabled = locked;
  document
    .querySelectorAll("button[data-lab]:not([data-lab=engine])")
    .forEach((b) => (b.disabled = locked));
  $("shutdown").disabled = s.stopped;
  $("export").disabled = s.stopped;
  if (!$("parts").hidden) updatePart(s, c);
  const legend = $("legend");
  if (!legend.hidden) {
    const name = legend.dataset.map;
    legend.innerHTML =
      name === "damage"
        ? `${s.condition.failure?.reason ?? "Component damage"} · 0–100%<i></i>`
        : name === "stress"
          ? c.rodMPa == null
            ? "Rotary · No connecting rods"
            : `Rod ${c.id} · ${fmt(Math.abs(c.rodMPa), 1)} MPa ${c.rodMPa >= 0 ? "compression" : "tension"} · 0–250 MPa<i></i>`
          : name === "pressure" || name === "temperature"
            ? (name === "pressure"
                ? "Chamber · 0–80 bar"
                : "Metal · 0–250 °C") + "<i></i>"
            : name === "cooling"
              ? `Coolant ${fmt(s.thermal.coolant - 273.15)} °C · ${fmt(s.cooling.pumpFlow)} L/min · Thermostat ${fmt(s.cooling.thermostat * 100, 0)}%`
              : `Oil ${fmt(s.oil.pressure / 1e5)} bar · Jets ${fmt(s.oil.jetFlow * 60000)} L/min · Film ${fmt(s.oil.filmMicrons, 2)} µm`;
  }
  $("step").disabled = s.running || s.stopped;
  document.querySelectorAll("[data-cylinder]").forEach((b) => {
    const cylinder = s.assembly.cylinders[Number(b.dataset.cylinder) - 1];
    b.classList.toggle("firing", cylinder.burning);
    b.classList.toggle("misfiring", cylinder.misfire);
  });
  $("status").textContent =
    s.fault ||
    `${s.running || s.stopped ? s.phase : "Paused"} · ${s.scale}× time · ${fmt(s.simTime, 2)} s${s.scale === 1 ? " · Motion may alias" : ""}`;
  $("process-stage").textContent = c.process;
  $("process-state").textContent =
    `${fmt(c.burned * 100)}% burned · ${fmt(c.heatReleaseRate / 1000, 1)} kW heat release · ${c.diesel ? "compression ignition" : c.spark ? "spark active" : "spark off"}`;
  $("live-process").textContent = c.process;
  for (const button of document.querySelectorAll("[data-event]")) {
    button.disabled = s.events[button.dataset.event] === null;
    button.title = button.disabled
      ? "Unavailable at this operating point"
      : "Pause at this event";
  }
  $("live-oil").textContent =
    `Oil ${fmt(s.oil.pressure / 1e5, 1)} bar · ${fmt(s.oil.sumpLitres + s.oil.circuitLitres, 2)} L`;
  const warnings = [];
  if (s.config.timingSlip && s.config.period === 720)
    warnings.push("Timing slip " + s.config.timingSlip + "°");
  if (s.config.valveLeak && s.config.period === 720)
    warnings.push("Valve leakage");
  if (s.oil.cavitation > 0.05) warnings.push("Oil suction loss");
  if (s.cooling.cavitation > 0.05) warnings.push("Coolant cavitation");
  if (c.kernelFailed) warnings.push("Spark kernel extinguished");
  if (s.knock >= 1) warnings.push("End-gas autoignition risk");
  const misses = s.assembly.cylinders.filter((x) => x.misfire);
  if (misses.length && misses.length < s.config.count)
    warnings.push("Misfire · cyl " + misses.map((x) => x.id).join(", "));
  if (s.damage > 0.01) warnings.push("Damage " + fmt(100 * s.damage, 0) + "%");
  if (s.clearance <= 0) warnings.push("Piston interference");
  if (!s.stopped && s.metrics.floatPeak > 1e-6) warnings.push("Valve float");
  if (s.thermal.ventLitres > 0) warnings.push("Coolant venting");
  if (s.oil.filmRatio < 1) warnings.push("Film breakdown");
  if (!s.config.fuelEnabled) warnings.push("Fuel cut");
  if (s.metrics.preIgnition) warnings.push("Hot-spot ignition");
  else if (s.config.model !== "D4" && s.config.sparkEnergy === 0)
    warnings.push("No spark / no combustion");
  else if (
    !s.stopped &&
    !s.starter &&
    s.config.fuelEnabled &&
    misses.length === s.config.count
  )
    warnings.push("Mixture outside ignition range");
  if (s.oil.filmIndex < 0.5) warnings.push("Low lubrication film margin");
  if (s.oil.leakFlow > 0)
    warnings.push(`Oil leak ${fmt(s.oil.leakFlow * 60000, 2)} L/min`);
  if (s.metrics.injectorSaturation > 0.01)
    warnings.push("Injector capacity limited");
  if (s.thermal.coolant > 388.15) warnings.push("High coolant temperature");
  $("engine-warning").textContent = s.stopped ? s.phase : warnings.join(" · ");
  if ($("data-panel").hidden) return;
  const energy = [
    ["Fuel chemical input", m.fuelPower],
    ["Brake shaft output", m.power],
    ["Friction + oil pump", m.frictionWatts],
    ["Compressor + alternator", m.accessoryWatts],
    ["Cylinder wall heat", m.wallWatts],
    ["Gas leakage enthalpy", m.blowbyPower],
    ["Exhaust / cycle remainder", m.exhaustRemainderPower],
    ["Unreleased fuel energy", m.unreleasedPower],
  ];
  $("energy-budget").innerHTML = energy
    .map(
      ([k, v]) =>
        `<div style="--energy:${100 * Math.min(1, Math.abs(v) / Math.max(1, m.fuelPower))}%"><dt>${k}</dt><dd>${fmt(v / 1000, 2)} kW</dd></div>`,
    )
    .join("");
  const stage = s.systems.stage;
  const rows = [
    ...(s.config.transient
      ? [
          [
            "Cycle / charge motion",
            s.systems.cycleNumber + " · " + fmt(s.systems.cycleFactor, 3) + "×",
          ],
          [
            "Needle lift / Δp",
            fmt(c.needle * 100, 1) + "% / " + fmt(c.pressureDrop, 1) + " bar",
          ],
          ["Spray reach · free", fmt(c.penetration * 1000, 2) + " mm"],
          [
            "Pickup head / supply",
            fmt(s.oil.localDepth * 1000, 1) +
              " mm / " +
              fmt(s.oil.pickup * 100, 1) +
              "%",
          ],
          [
            "Fan / air speed",
            fmt(100 * s.cooling.fan, 0) +
              "% / " +
              fmt(s.cooling.ram, 1) +
              " m/s",
          ],
          ["Head bridge", fmt(s.cooling.bridge - 273.15, 1) + " °C"],
          ...(stage
            ? [
                [
                  "Shaft / stored energy",
                  fmt(stage.rotorRPM, 0) +
                    " RPM / " +
                    fmt(stage.shaftJ ?? 0, 1) +
                    " J",
                ],
                [
                  "Compressor ratio / η",
                  fmt(stage.ratio, 2) +
                    " / " +
                    fmt(100 * stage.efficiency, 1) +
                    "%",
                ],
                [
                  "Map region",
                  stage.margin < 0
                    ? "Surge risk"
                    : stage.choke
                      ? "Choke"
                      : "Within map",
                ],
                [
                  "Cooler loss / bypass",
                  fmt(stage.drop, 2) +
                    " kPa / " +
                    fmt(100 * stage.gate, 1) +
                    "%",
                ],
                [
                  "Turbine / compressor",
                  fmt(stage.turbineW / 1000, 2) +
                    " / " +
                    fmt(stage.compressorW / 1000, 2) +
                    " kW",
                ],
              ]
            : []),
        ]
      : []),
    ...(s.config.fidelity === "engineering"
      ? [
          [
            "Burned core / near-wall",
            c.burned > 0 && c.burned < 1
              ? fmt(c.core, 0) + " / " + fmt(c.shell, 0) + " K"
              : "—",
          ],
          ["Peak core temperature", fmt(s.metrics.peakCore, 0) + " K"],
        ]
      : []),
    ["Airborne liquid fuel", fmt(c.airborneFuel * 1e6, 3) + " mg"],
    ["Remaining droplet diameter", fmt(c.dropMicrons, 1) + " µm"],
    ["Oil aeration", fmt(s.oil.aeration * 100, 1) + " %"],
    ["Journal eccentricity ratio", fmt(s.oil.eccentricity, 4)],
    ["Fully flooded oil film", fmt(s.oil.floodedMicrons, 2) + " µm"],
    ["Coolant boiling margin", fmt(s.cooling.boilingMargin, 1) + " K"],
    [
      "Radiator outlet",
      s.cooling.outletK == null
        ? "No flow"
        : fmt(s.cooling.outletK - 273.15, 1) + " °C",
    ],
    ["Vented coolant", fmt(s.systems.ventedCoolant * 1000, 2) + " mL"],
    ...(s.assembly.torsion
      ? [
          [
            "Crank end twist",
            fmt((s.assembly.torsion.endTwist * 180) / Math.PI, 3) + "°",
          ],
          ["Peak shaft shear", fmt(s.assembly.torsion.shearMPa, 2) + " MPa"],
          ["Rod shortening · signed", fmt(c.rodShortening * 1e6, 2) + " µm"],
        ]
      : []),
    ...(s.config.period === 720 && s.config.fidelity === "engineering"
      ? [
          ["Valve spring force margin", fmt(s.metrics.springMargin, 1) + " N"],
          [
            "Valve float · now / peak",
            fmt(c.valveSeparation * 1000, 3) +
              " / " +
              fmt(s.metrics.floatPeak * 1000, 3) +
              " mm",
          ],
          ["Valve recontact speed", fmt(s.metrics.seatImpact, 2) + " m/s"],
        ]
      : []),
    [
      "Burned / fresh zone",
      s.config.fidelity === "engineering" && c.burned > 0 && c.burned < 1
        ? fmt(c.hot, 0) + " / " + fmt(c.cold, 0) + " K"
        : "—",
    ],
    ["Peak burned gas", fmt(s.metrics.peakZone, 0) + " K"],
    [
      "Intake / exhaust wave",
      fmt(c.intakeWave / 1000, 2) +
        " / " +
        fmt(c.exhaustWave / 1000, 2) +
        " kPa",
    ],
    [
      "Injection windows",
      s.metrics.pulseCount
        ? s.shots
            .map((a) => fmt(a.start, 0) + "–" + fmt(a.end, 0) + "°")
            .join(" · ")
        : "Off",
    ],
    ["RMS charge motion", fmt(s.metrics.chargeRms, 2) + " m/s"],
    [
      "Turbulent burning velocity",
      c.diesel ? "Mixing controlled" : fmt(s.metrics.flameSpeed, 2) + " m/s",
    ],
    [
      "Thermal NO exposure · relative",
      fmt(s.metrics.noExposure, 3) + " ms eq.",
    ],
    ["CO / HC equivalent", fmt(m.coGps, 3) + " / " + fmt(m.hcGps, 3) + " g/s"],
    ["Peak bearing load", fmt(s.loads.peakForce / 1000, 2) + " kN"],
    ["Projected bearing pressure", fmt(s.loads.journalMPa, 2) + " MPa"],
    [
      "Peak shaft bending / flex",
      fmt(s.loads.bendingMPa, 2) +
        " MPa / " +
        fmt(s.loads.flexMicrons, 2) +
        " µm",
    ],
    [
      "Rod fatigue · selected",
      s.config.period === 1080
        ? "N/A"
        : fmt(s.condition.fatigue[c.id - 1] * 100, 7) + " %",
    ],
    [
      "Min. valve clearance",
      s.loads.minGap == null ? "N/A" : fmt(s.loads.minGap, 2) + " mm",
    ],
    [
      "Oil inlet absolute / deficit",
      fmt(s.oil.inletPressure / 1000) +
        " kPa / " +
        fmt(s.oil.cavitation * 100) +
        " %",
    ],
    ["Drain return", fmt(s.oil.returnLps * 60, 2) + " L/min"],
    ["Coolant suction margin", fmt(s.cooling.suctionMargin, 1) + " kPa"],
    ["Coolant flow deficit", fmt(s.cooling.cavitation * 100) + " %"],
    ["CO₂ estimate", fmt(m.co2Gps, 2) + " g/s"],
    ["Unburned fuel equivalent", fmt(m.unburnedGps, 3) + " g/s"],
    ["Journal oil clearance", fmt(s.journalGap, 1) + " µm"],
    [
      "Inertia force X / Y",
      fmt(s.assembly.balance.lateral, 0) +
        " / " +
        fmt(s.assembly.balance.vertical, 0) +
        " N",
    ],
    ["Inertia moment", fmt(s.assembly.balance.rocking, 1) + " N·m"],
    ...(s.config.model === "T2"
      ? [["Fresh charge share", fmt(s.metrics.fresh * 100) + " %"]]
      : []),
    ...(s.config.period === 1080
      ? [["Rotor speed", fmt(s.rpm / 3, 0) + " RPM"]]
      : []),
    [
      "Boost / intake",
      fmt(s.systems.boost) + " kPa · " + fmt(s.systems.chargeTemp) + " °C",
    ],
    ["Dry charge share", fmt(s.metrics.dryMass * 100, 2) + " %"],
    [
      "Accessory branch",
      fmt(s.systems.branchA, 2) + " A · " + fmt(s.systems.loadV, 2) + " V",
    ],
    ["Harness heating", fmt(s.systems.wireW, 2) + " W"],
    [
      "Fuse thermal load",
      s.systems.fuseOpen ? "Tripped" : fmt(s.systems.fuseHeat * 100, 1) + " %",
    ],
    ["Supply", fmt(s.systems.voltage) + " V"],
    ["Volumetric efficiency", fmt(s.metrics.volumetricEfficiency * 100) + " %"],
    ["Droplet diameter estimate", fmt(s.metrics.dropletMicrons) + " µm"],
    ["Fuel film at ignition", fmt(s.metrics.wallFilmKg * 1e6, 3) + " mg"],
    ["Base friction mean pressure", fmt(s.metrics.fmep / 1e5, 2) + " bar"],
    ...(s.config.model === "D4" && s.config.transient
      ? [
          ["Live fuel rail", fmt(s.rail.bar, 1) + " bar"],
          ["Fuel pump delivery", fmt(s.rail.flow, 2) + " mL/s"],
          ["High pressure pump", fmt(s.assembly.metrics.railPumpW, 1) + " W"],
          [
            "Fuel per shot",
            s.shots.map((q) => fmt(q.mass * 1e6, 2)).join(" / ") + " mg",
          ],
        ]
      : []),
    ...(s.config.induction === "super" && s.config.transient
      ? [
          ["Blower bypass", fmt(s.systems.bypass * 100) + "%"],
          [
            "Blower drive",
            fmt(
              (s.systems.compressorWork * s.assembly.metrics.airKgPerSecond) /
                1000,
              2,
            ) + " kW",
          ],
        ]
      : []),
    ["Catalyst temperature", fmt(s.catalyst.temperature - 273.15) + " °C"],
    ["Stored oxygen", fmt(s.catalyst.oxygen, 3) + " g"],
    ["Oxidation heat", fmt(s.catalyst.reactionW ?? 0, 1) + " W"],
    ["CO conversion", fmt((s.catalyst.conversion ?? 0) * 100, 1) + "%"],
    [
      "Tailpipe CO / HC",
      [s.catalyst.coGps, s.catalyst.hcGps]
        .map((v) => fmt(v ?? 0, 4))
        .join(" / ") + " g/s",
    ],
    ["Tailpipe CO₂", fmt(s.catalyst.co2Gps ?? 0, 2) + " g/s"],
    ["Cumulative tailpipe CO₂", fmt(s.catalyst.co2G, 2) + " g"],
    ["Wall heat flux", fmt(c.heatFlux / 1000, 1) + " kW/m²"],
    [
      "Spark kernel threshold",
      c.kernelThresholdmJ > 0 ? fmt(c.kernelThresholdmJ, 2) + " mJ" : "—",
    ],
    ["Flame travel correction", fmt(c.travelCorrection, 2) + "° crank"],
    [
      "Timing drive fatigue",
      s.config.period === 720 ? fmt(100 * s.condition.chain) + "%" : "—",
    ],
    ["Knock index · threshold 1", fmt(c.knockIntegral, 3)],
    [
      "End-gas ignition estimate",
      s.metrics.knockAngle == null
        ? "None"
        : fmt(s.metrics.knockAngle) + "° crank",
    ],
    ...(s.harmonics ?? [])
      .slice(0, 3)
      .map(({ order, hz, amplitude }) => [
        "Torque order " + fmt(order, 2),
        fmt(hz) + " Hz · " + fmt(amplitude) + " N·m",
      ]),
    ["Torque ripple RMS", fmt(s.ripple) + " N·m"],
    ["Engine roll", fmt((s.mountAngle * 180) / Math.PI, 4) + "°"],
    [
      "Intake / exhaust advance",
      s.systems.intakeAdvance +
        s.config.timingSlip +
        "° / " +
        (s.systems.exhaustAdvance + s.config.timingSlip) +
        "°",
    ],
    [
      "Head / piston / bearing",
      [s.thermal.head, s.thermal.piston, s.thermal.bearing]
        .map((x) => fmt(x - 273.15))
        .join(" / ") + " °C",
    ],
    [
      "Piston growth / clearance",
      fmt(s.expansion * 1000) + " / " + fmt(s.clearance * 1000) + " µm",
    ],
    [
      "Pump / radiator flow",
      fmt(s.cooling.pumpFlow) + " / " + fmt(s.cooling.radiatorFlow) + " L/min",
    ],
    [
      "Thermostat / heat rejected",
      fmt(s.cooling.thermostat * 100, 0) +
        "% / " +
        fmt((s.cooling.radiator * s.config.count) / 1000) +
        " kW",
    ],
    ["Filter pressure drop", fmt(s.oil.filterDrop / 1e5, 2) + " bar"],
    [
      "Bearing film / roughness ratio",
      fmt(s.oil.filmMicrons, 2) + " µm / " + fmt(s.oil.filmRatio, 2),
    ],
    ["Piston oil jets", fmt(s.oil.jetFlow * 60000, 2) + " L/min"],
    ["Oil aging index", fmt(s.age * 100, 4) + " %"],
    [
      "Wear / damage indices",
      fmt(s.wear * 100, 3) + " / " + fmt(s.damage * 100, 3) + " %",
    ],
    [
      "Actual AFR / lambda",
      s.metrics.actualAfr === null
        ? "Fuel cut"
        : `${fmt(s.metrics.actualAfr)} / ${fmt(s.metrics.lambda, 2)}`,
    ],
    [
      "Injected / evaporated by spark",
      `${fmt(c.injectedFuel * 1e6, 2)} / ${fmt(c.vaporizedFuel * 1e6, 2)} mg`,
    ],
    [
      "Vapor fraction at ignition",
      s.config.fuelEnabled
        ? `${fmt(s.metrics.vaporFraction * 100)} %`
        : "Fuel cut",
    ],
    ["Combustion efficiency", `${fmt(s.metrics.combustionEfficiency * 100)} %`],
    [
      "CA50",
      s.metrics.ca50 === null
        ? "No burn"
        : `${fmt(Math.abs(s.metrics.ca50 - c.tdc))}° ${s.metrics.ca50 < c.tdc ? "BTDC" : "ATDC"}`,
    ],
    [
      "10–90% burn duration",
      s.metrics.ca50 === null
        ? "No burn"
        : `${fmt(s.metrics.ca90 - s.metrics.ca10)}° crank`,
    ],
    [
      "Ignition delay",
      s.metrics.ca50 === null
        ? "No burn"
        : `${fmt(s.metrics.ignitionDelayMs, 3)} ms`,
    ],
    [
      "Injection start / end",
      s.metrics.injectionDuration > 0
        ? `${fmt(s.shots[0].start)}° / ${fmt(s.metrics.injectionEnd)}°`
        : "Fuel cut",
    ],
    [
      "Spark timing",
      s.sparkEnergy
        ? `${fmt(s.sparkAdvance)}° BTDC · ${fmt(s.sparkEnergy, 0)} mJ`
        : "Off",
    ],
    [
      "Peak pressure / temperature",
      `${fmt(s.metrics.peakPressure / 1e5)} bar / ${fmt(s.metrics.peakTemperature, 0)} K`,
    ],
    ["Injector shortfall", `${fmt(s.metrics.injectorSaturation * 100)} %`],
    [
      "Intake / exhaust flow",
      `${fmt(c.intakeMassFlow * 1000)} / ${fmt(c.exhaustMassFlow * 1000)} g/s`,
    ],
    [
      "Gas leakage, complete engine",
      `${fmt(m.blowbyKgPerSecond * 1000, 3)} g/s`,
    ],
    ["BSFC", m.bsfc === null ? "No brake output" : `${fmt(m.bsfc, 0)} g/kWh`],
    ["IMEP / BMEP", `${fmt(m.imep / 1e5)} / ${fmt(m.bmep / 1e5)} bar`],
    ["Oil gallery pressure", `${fmt(s.oil.pressure / 1e5, 2)} bar`],
    [
      "Oil pump / bearing flow",
      `${fmt(s.oil.pumpFlow * 60000)} / ${fmt(s.oil.bearingFlow * 60000)} L/min`,
    ],
    ["Oil relief bypass", `${fmt(s.oil.reliefFlow * 60000)} L/min`],
    [
      "Oil splash / external leak",
      `${fmt(s.oil.splashFlow * 60000, 2)} / ${fmt(s.oil.leakFlow * 60000, 2)} L/min`,
    ],
    ["Oil leak exit speed", fmt(s.oilVisuals.jetSpeed, 2) + " m/s"],
    ["External coolant spill", fmt(s.cooling.externalLitres * 1000, 2) + " mL"],
    ["Coolant leak exit speed", fmt(s.cooling.leak.speed, 2) + " m/s"],
    ["Oil pump power", `${fmt(s.oil.pumpPower, 0)} W`],
    ["Oil viscosity", `${fmt(s.oil.viscosity * 1000)} cP`],
    ["Film margin proxy", `${fmt(s.oil.filmIndex * 100, 0)} %`],
    [
      "Sump / circulating oil",
      `${fmt(s.oil.sumpLitres, 3)} / ${fmt(s.oil.circuitLitres, 3)} L`,
    ],
    ["External leaked oil", `${fmt(s.oil.leakedLitres * 1000, 1)} mL`],
    ["Consumed oil", `${fmt(s.oil.burnedLitres * 1000, 2)} mL`],
    ["Oil inventory error", `${fmt(Math.abs(s.oil.balance) * 1000, 6)} mL`],
    ["Coolant temperature", `${fmt(s.thermal.coolant - 273.15)} °C`],
    [
      "Nominal rod stress · compression +",
      c.rodMPa == null ? "N/A" : fmt(c.rodMPa, 2) + " MPa",
    ],
    ["Cylinder pressure", `${fmt(c.pressure / 1e5, 2)} bar abs`],
    ["Gas temperature", `${fmt(c.temperature, 0)} K`],
    ["Piston velocity", `${fmt(c.velocity, 2)} m/s`],
    ["Piston acceleration", `${fmt(c.acceleration, 0)} m/s²`],
    ["Crank / cam angle", `${fmt(c.angle, 0)}° / ${fmt(c.camAngle, 0)}°`],
    [
      s.config.period === 720
        ? "Intake / exhaust lift"
        : "Equivalent port opening",
      `${fmt(c.intakeLift * 1000)} / ${fmt(c.exhaustLift * 1000)} mm`,
    ],
    [
      "Injection",
      `${c.injection ? "Active" : "Closed"} · ${fmt(s.metrics.injectionDuration * 1000, 2)} ms`,
    ],
    ["Cylinder fuel / cycle", `${fmt(s.metrics.fuelPerCycle * 1e6, 2)} mg`],
    ["Total brake power", `${fmt(m.horsepower, 1)} hp`],
    ["Total gas torque", `${fmt(s.assembly.gasTorque)} N·m`],
    ["Total friction loss", `${fmt(m.frictionWatts / 1000, 2)} kW`],
    ["Thermal efficiency", `${fmt(m.efficiency * 100)} %`],
    [
      "Wall / oil",
      `${fmt(s.thermal.wall - 273.15)} / ${fmt(s.thermal.oil - 273.15)} °C`,
    ],
    [
      "Dynamometer torque",
      s.config.mode === "governed"
        ? `${fmt(s.holdingTorque)} N·m`
        : "Free running",
    ],
  ];
  const query = $("metric-query").value.toLowerCase().trim();
  const filter = {
    burn: /stored oxygen|oxidation heat|catalyst|tailpipe|rail|shot|blower|burn|core|airborne|droplet|knock|heat|ignition|fuel|vapor|inject|CA50|spark|flame|AFR|charge|gas|CO₂|CO \/|Thermal NO|cylinder pressure/i,
    loads:
      /crank|piston|valve|rod|bearing|journal|shaft|torque|inertia|fatigue|damage|roll|friction/i,
    fluids:
      /oil|coolant|thermostat|pump|sump|radiator|filter|film|drain|eccentricity/i,
  }[$("metric-group").value];
  const visibleRows = rows
    .filter(
      ([k]) => (!filter || filter.test(k)) && k.toLowerCase().includes(query),
    )
    .filter(
      ([k]) =>
        !(s.config.period === 1080 && /Piston|Inertia/.test(k)) &&
        !(s.config.period !== 720 && k === "Crank / cam angle"),
    )
    .map(([k, v]) => [
      s.config.period === 1080
        ? k
            .replace("Head / piston", "Cover / rotor")
            .replace("Cylinder", "Chamber")
        : k,
      v,
    ]);
  $("no-metrics").hidden = visibleRows.length !== 0;
  const list = $("telemetry");
  const signature = visibleRows.map((row) => row[0]).join("|");
  if (list.dataset.fields !== signature) {
    list.dataset.fields = signature;
    list.innerHTML = visibleRows
      .map(([k]) => `<div><dt>${k}</dt><dd></dd></div>`)
      .join("");
  }
  visibleRows.forEach(([, value], i) => {
    const reading = list.children[i].lastElementChild;
    if (reading.textContent !== value) reading.textContent = value;
  });
  document
    .querySelectorAll("[data-angle]")
    .forEach((b) =>
      b.classList.toggle(
        "active",
        Math.floor(Number(b.dataset.angle) / 180) ===
          Math.floor((c.angle * 4) / s.config.period),
      ),
    );
}

let pinnedCycle;
$("pin-cycle").onclick = () => {
  if (pinnedCycle) pinnedCycle = null;
  else if (samples.length && state)
    pinnedCycle = {
      samples,
      period: state.config.period,
      id: selectedCylinder,
      model: state.config.model,
      rpm: state.rpm,
      angle: state.assembly.cylinders[selectedCylinder - 1].angle,
    };
  drawChart();
};
function drawChart() {
  if ($("data-panel").hidden) return;
  const period = state?.config.period ?? 720;
  const trace = $("chart-mode").value;
  const reference = pinnedCycle?.period === period ? pinnedCycle : null;
  $("pin-cycle").disabled = !pinnedCycle && !samples.length;
  $("pin-cycle").textContent = pinnedCycle
    ? "Clear pinned cycle"
    : "Pin cycle for comparison";
  $("cycle-delta").textContent =
    pinnedCycle && !reference ? "Choose a matching cycle length." : "";
  $("pv-work").hidden = trace !== "pv" || !samples.length;
  if (trace === "pv") {
    if (reference)
      $("cycle-delta").textContent =
        `Dashed · ${reference.model} #${reference.id} · ${fmt(reference.rpm, 0)} rpm · Δ loop work ${fmt(integrateLoop(samples) - integrateLoop(reference.samples), 2)} J`;
    return drawPV(
      $("chart"),
      samples,
      state?.assembly.cylinders[selectedCylinder - 1],
      reference?.samples,
    );
  }
  const conversion = {
    intakeLift: [1000, "mm"],
    exhaustLift: [1000, "mm"],
    airborneFuel: [1e6, "mg"],
    dropMicrons: [1, "µm"],
    core: [1, "K"],
    shell: [1, "K"],
  }[trace];
  const wave = trace.endsWith("Wave");
  const factor = conversion
    ? conversion[0]
    : wave
      ? 0.001
      : trace === "pressure"
        ? 1e-5
        : trace === "burned"
          ? 100
          : 1;
  const unit = conversion
    ? conversion[1]
    : wave
      ? "kPa"
      : trace === "pressure"
        ? "bar"
        : ["hot", "cold", "temperature"].includes(trace)
          ? "K"
          : trace === "burned"
            ? "%"
            : "J/°";
  const peak = Math.max(
    1,
    ...(reference?.samples ?? []).map((s) => Math.abs(s[trace] * factor)),
    ...samples.map((s) => Math.abs(s[trace] * factor)),
  );
  const interval = 10 ** Math.floor(Math.log10(peak));
  $("chart").setAttribute(
    "aria-label",
    `Calculated ${trace} over ${period} shaft degrees`,
  );
  const canvas = $("chart"),
    rect = canvas.getBoundingClientRect(),
    dpr = Math.min(devicePixelRatio, 2);
  if (
    canvas.width !== Math.round(rect.width * dpr) ||
    canvas.height !== Math.round(rect.height * dpr)
  ) {
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const w = rect.width,
    h = rect.height;
  ctx.clearRect(0, 0, w, h);
  const l = 48,
    r = 17,
    t = 19,
    b = 29,
    cw = w - l - r,
    ch = h - t - b,
    max = Math.ceil(peak / interval) * interval;
  const min = wave ? -max : 0;
  const ordinate = (v) => t + (ch * (max - v * factor)) / (max - min);
  const colors = ["#63d7cf", "#b0a5ff", "#ffa366", "#8da6c1"];
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = colors[i] + "0c";
    ctx.fillRect(l + (cw * i) / 4, t, cw / 4, ch);
  }
  ctx.font = "12px system-ui";
  ctx.textBaseline = "middle";
  for (let i = 0; i <= 4; i++) {
    const y = t + (ch * i) / 4;
    ctx.strokeStyle = "#2b3540";
    ctx.beginPath();
    ctx.moveTo(l, y);
    ctx.lineTo(w - r, y);
    ctx.stroke();
    ctx.fillStyle = "#91a2b2";
    ctx.textAlign = "right";
    ctx.fillText(`${fmt(max - ((max - min) * i) / 4, 0)}`, l - 9, y);
  }
  ctx.fillStyle = "#91a2b2";
  ctx.textAlign = "left";
  ctx.fillText(unit, 5, 7);
  for (let a = 0; a <= period; a += period / 4) {
    ctx.textAlign = a === period ? "right" : a === 0 ? "left" : "center";
    ctx.fillText(`${a}°`, l + (cw * a) / period, h - 9);
  }
  if (!samples.length) return;
  if (reference) {
    const { samples: curve, model, id, rpm, angle } = reference;
    ctx.beginPath();
    curve.forEach((s, i) =>
      ctx[i ? "lineTo" : "moveTo"](
        l + (cw * s.angle) / period,
        ordinate(s[trace]),
      ),
    );
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = "#6be2cd";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.setLineDash([]);
    const now = state.assembly.cylinders[selectedCylinder - 1];
    const position = ((curve.length - 1) * now.angle) / period;
    const i = Math.floor(position),
      lo = curve[i][trace],
      hi = curve[Math.min(i + 1, curve.length - 1)][trace];
    const delta = (now[trace] - lo - (hi - lo) * (position - i)) * factor;
    $("cycle-delta").textContent =
      `Dashed · ${model} #${id} · ${fmt(rpm, 0)} rpm · pinned at ${fmt(angle, 0)}° | Δ at ${fmt(now.angle, 0)}°  ${fmt(delta, 2)} ${unit}`;
  }
  ctx.beginPath();
  samples.forEach((s, i) => {
    const x = l + (cw * s.angle) / period,
      y = ordinate(s[trace]);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = "#dc6775";
  ctx.lineWidth = 2;
  ctx.stroke();
  if (state) {
    const selectedState = state.assembly.cylinders[selectedCylinder - 1];
    const x = l + (cw * selectedState.angle) / period,
      y = ordinate(selectedState[trace]);
    ctx.beginPath();
    ctx.moveTo(x, t);
    ctx.lineTo(x, t + ch);
    ctx.strokeStyle = "#e6eaf080";
    ctx.setLineDash([3, 4]);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fillStyle = "#f0fffc";
    ctx.fill();
  }
}
new ResizeObserver(drawChart).observe($("chart"));
$("export").onclick = () => {
  if (!samples.length) return;
  const url = URL.createObjectURL(
    new Blob([cycleCSV(samples)], { type: "text/csv" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = `kinetic-cylinder-${selectedCylinder}-cycle.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

function showParts(open) {
  if (!open) scene?.measure(null);
  if (!open && $("isolate").checked) {
    $("isolate").checked = false;
    refreshPart();
  }
  $("parts").hidden = !open;
  if (open && state) $("part-guide").textContent = guide[$("part").value] ?? "";
  $("views").hidden = open;
  if (open) {
    togglePanel("data-panel", "data-toggle", false);
    refreshPart();
  }
}
function refreshPart() {
  $("part-guide").textContent = guide[$("part").value] ?? "";
  scene?.inspect($("part").value, $("isolate").checked);
  if (state)
    updateCycle(
      state,
      state.assembly.cylinders[selectedCylinder - 1],
      selectedCylinder,
      !quickEvents.hidden && !$("isolate").checked,
    );
  if (state) updatePart(state, state.assembly.cylinders[selectedCylinder - 1]);
}
function updatePart(s, c) {
  const name = $("part").value;
  const values = {
    Injector: fmt(c.injectedFuel * 1e6, 2) + " mg delivered",
    Rotor: fmt(s.rpm / 3, 0) + " RPM · " + fmt(c.volume * 1e6, 1) + " cm³",
    "Side plate": fmt(s.thermal.wall - 273.15) + " °C",
    "Eccentric shaft": fmt(s.rpm, 0) + " RPM",
    "Rotor housing": fmt(s.thermal.wall - 273.15) + " °C",
    Piston:
      fmt(c.velocity, 2) + " m/s · " + fmt(s.thermal.piston - 273.15) + " °C",
    "Connecting rod":
      fmt(s.config.rod, 0) + " mm · " + fmt(c.acceleration, 0) + " m/s²",
    Valve:
      fmt(c.intakeLift * 1000, 2) +
      " / " +
      fmt(c.exhaustLift * 1000, 2) +
      " mm lift",
    "Spark plug": c.spark ? "Discharging" : c.misfire ? "Misfire" : "Inactive",
    Camshaft: fmt(s.rpm / 2, 0) + " RPM",
    "Cylinder head": fmt(s.thermal.head - 273.15) + " °C",
    "Cam cover": fmt(s.thermal.head - 273.15) + " °C head",
    "Cylinder block": fmt(s.thermal.wall - 273.15) + " °C",
    "Oil sump":
      fmt(s.oil.sumpLitres, 2) + " L · " + fmt(s.thermal.oil - 273.15) + " °C",
    Crankshaft: fmt(s.assembly.gasTorque) + " N·m gas torque",
    Flywheel:
      fmt(0.5 * s.config.inertia * ((s.rpm * Math.PI) / 30) ** 2, 0) +
      " J shaft energy",
    "Exhaust headers": fmt(c.exhaustMassFlow * 1000, 2) + " g/s",
    "Intake runners": fmt(c.intakeMassFlow * 1000, 2) + " g/s",
    "Carbon intake plenum": fmt(s.manifold / 1000) + " kPa",
    "Timing drive": fmt(s.camAngle) + "° cam",
    "Accessory drive": fmt(s.rpm, 0) + " RPM crank",
  };
  $("part-info").textContent =
    (s.config.period === 1080 ? "Face " : "Cylinder ") +
    selectedCylinder +
    " · " +
    values[name];
  const removed = s.workshop.removed.includes(
    partKey(s.config, name, selectedCylinder),
  );
  const strict = Boolean(s.workshop.precision),
    spec = joints[name];
  const log =
    s.workshop.fastening?.[partKey(s.config, name, selectedCylinder)] ?? [];
  $("strict-build").checked = strict;
  $("strict-build").disabled = !!s.workshop.removed.length;
  $("restore").disabled = strict && !!s.workshop.removed.length;
  $("strip-engine").disabled = !!s.workshop.removed.length;
  $("bolt-tools").hidden =
    !strict || !removed || !spec || log.length === spec[1].length;
  $("joint-state").textContent = spec
    ? spec[0] +
      " N·m ±5% · order " +
      spec[1].join(" → ") +
      (log.length ? " · applied " + log.join(", ") : "")
    : "No bolt group on this part";
  $("replacement").hidden = !removed;
  $("fit-label").hidden = name !== "Piston";
  $("wheel-label").hidden = name !== "Flywheel";
  $("service-note").textContent =
    s.workshop.note +
    (name === "Piston"
      ? " · Current clearance " + fmt(s.clearance * 1000, 0) + " µm"
      : "");
  if ($("history-service").open) {
    const logs = s.workshop.repairs ?? [];
    const signature = JSON.stringify(logs);
    if ($("work-log").dataset.value !== signature) {
      $("work-log").dataset.value = signature;
      $("work-log").replaceChildren(
        ...logs
          .slice()
          .reverse()
          .map((r) => {
            const li = document.createElement("li");
            li.textContent = fmt(r.time, 2) + " s · " + r.note;
            return li;
          }),
      );
    }
  }
  const keys = s.workshop.removed.join();
  if ($("removed-list").dataset.keys !== keys) {
    $("removed-list").dataset.keys = keys;
    $("removed-list").replaceChildren(
      ...s.workshop.removed.map((k) => {
        const b = document.createElement("button");
        b.textContent = k.replace(/:0$/, "").replace(":", " #");
        b.onclick = () => {
          const [n, id] = k.split(":");
          $("part").value = n;
          if (+id) selectCylinder(+id);
          refreshPart();
        };
        return b;
      }),
    );
  }
  $("frame-part").disabled = $("isolate").disabled = removed;
  if (removed && $("isolate").checked) {
    $("isolate").checked = false;
    scene.inspect(name, false);
  }
  $("remove").textContent = removed ? "Reinstall part" : "Remove part";
}
$("part-open").onclick = () => showParts(true);
$("part-close").onclick = () => showParts(false);
$("isolate").onchange = refreshPart;
$("part").onchange = $("frame-part").onclick = () => {
  $("isolate").checked = !state?.workshop.removed.includes(
    partKey(state.config, $("part").value, selectedCylinder),
  );
  refreshPart();
};
function reportDistance(text) {
  $("measure").setAttribute("aria-pressed", String(Boolean(text)));
  $("dimension").hidden = !text;
  $("dimension").textContent = text + "   ×";
}
$("measure").onclick = () => {
  if (!$("dimension").hidden) return scene?.measure(null);
  send("running", false);
  scene?.measure(reportDistance);
};
$("dimension").onclick = () => scene?.measure(null);

$("remove").onclick = () => {
  $("isolate").checked = false;
  scene?.inspect($("part").value, false);
  repair($("replacement").hidden ? "remove" : "install");
  refreshPart();
};
$("fuse-repair").onclick = () => repair("fuse");
$("log-save").onclick = () => {
  const url = URL.createObjectURL(
    new Blob(
      [
        JSON.stringify(
          { model: state.config.model, log: state.workshop.repairs },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    ),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "service-log.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
function repair(op) {
  labs.invalidate();
  send("service", {
    op,
    name: $("part").value,
    id: selectedCylinder,
    enabled: $("strict-build").checked,
    bolt: Number($("bolt").value),
    torque: Number($("wrench").value),
    condition: $("condition").value,
    offset: +$("offset").value,
    inertia: +$("wheel-inertia").value,
  });
}
$("strict-build").onchange = () => repair("precision");
$("tighten").onclick = () => repair("tighten");
$("strip-engine").onclick = () => {
  $("isolate").checked = false;
  scene?.inspect($("part").value, false);
  repair("strip");
};
$("replace").onclick = () => repair("replace");
$("restore").onclick = () => {
  repair("restore");
  $("isolate").checked = false;
  scene?.restore();
  $("spread").value = 100;
  scene?.spread(1);
  setSystem("all");
  setView("assembled");
  refreshPart();
};
$("axis").onchange = $("section").oninput = () => {
  if (!document.querySelector('[data-view="cutaway"].active')) {
    setSystem("all");
    setView("cutaway");
  }
  scene?.section($("axis").value, Number($("section").value));
};
$("spread").oninput = () => {
  scene?.spread(Number($("spread").value) / 100);
  if (!document.querySelector('[data-view="exploded"].active')) {
    setSystem("all");
    setView("exploded");
  }
};
$("misfire").onchange = () => {
  selectCylinder(Number($("trimCylinder").value));
  send("config", { missCylinder: Number($("misfire").checked) });
};
function showUnloadedStart() {
  $("mode").value = "free";
  $("load").value = 0;
  $("load-out").textContent = "0 N·m";
  $("throttle").value = 0;
  $("throttle-out").textContent = "0%";
  $("speed").value = "1";
  updateMode();
}
$("cold").onclick = () => {
  showUnloadedStart();
  send("cold");
};
$("starter").onclick = () => {
  if ($("mode").value === "governed") showUnloadedStart();
  send("start");
};
$("shutdown").onclick = () => send("stop");
import "./extended.css";
import { guide } from "./inspection.js";
import { navigation } from "./navigation.js";
navigation();
import { workspace } from "./workspace.js";
$("metric-query").oninput = $("metric-group").onchange = () => {
  if (state) updateUI();
  const panel = $("data-panel");
  const filter = panel.querySelector(".metric-filter");
  panel.scrollTop +=
    filter.getBoundingClientRect().top -
    panel.querySelector(".drawer-heading").getBoundingClientRect().bottom -
    5;
};
import { setupStudio } from "./studio-ui.js";
const updateCycle = setupStudio((local) => {
  if (state)
    send(
      "seek",
      (local +
        state.assembly.firingOrder.indexOf(selectedCylinder) *
          state.assembly.interval) %
        state.config.period,
    );
});

workspace();
import { projectCenter } from "./project-center.js";
projectCenter(labs, () => state, loadEngine, send);
import { learn } from "./learn.js";
learn((on) => {
  send("lessonHold", on);
  labs.lessonHold(on);
  monitor.lessonHold(on);
});
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker
    .register("./sw.js")
    .catch((e) => console.warn("Offline cache unavailable", e));
import { trend, engineSignals } from "./trend.js";
const updateTrend = trend(
  "engine",
  document.querySelector(".instrument-panel"),
  engineSignals,
);
