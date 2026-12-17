export const metrics = {
  peak_bar: ["Peak pressure", "bar", 1],
  peak_K: ["Peak gas temp.", "K", 0],
  rod_MPa: ["Peak rod stress", "MPa", 1],
  torque_Nm: ["Torque", "N·m", 1],
  power_kW: ["Power", "kW", 1],
  efficiency_pct: ["Efficiency", "%", 2],
  bsfc_g_kWh: ["BSFC", "g/kWh", 1],
  fuel_L_h: ["Fuel rate", "L/h", 2],
  knock: ["Knock index", "", 3],
  co_g_s: ["CO estimate", "g/s", 3],
  hc_g_s: ["HC equivalent", "g/s", 3],
  flex_um: ["Peak shaft flex", "µm", 2],
  bearing_C: ["Bearing", "°C", 1],
  oil_cav_pct: ["Oil inlet loss", "%", 1],
  oil_bar: ["Oil pressure", "bar", 2],
  leaked_mL: ["Oil lost", "mL", 2],
  head_C: ["Head temp.", "°C", 2],
  coolant_C: ["Coolant", "°C", 2],
};
export const titles = {
  compare: "Operating maps",
  tune: "Parameter search",
  scenarios: "Fault scenarios",
  validate: "Calibration",
  convergence: "Convergence",
  endurance: "Endurance",
};
export const notes = {
  convergence:
    "Engineering model · Chamber 1 · fixed operating point. Signed differences use the 0.25° solution as a numerical reference. Closed-charge residual = released heat − wall heat − work − blow-by enthalpy − change in internal energy. Grid agreement and energy closure cannot establish experimental accuracy.",
  validate:
    "Full-throttle torque. Factory GX200 readings are estimates from Honda’s June 2022 curve, page 6. The two rated points are fitting targets. CSV studies use alternate speeds for fitting and checking. RMSE uses check speeds only.",
  endurance:
    "Independent governed test. The solver advances at up to six crank degrees per step. Samples every 0.5 seconds and at the stop. Fault thresholds and fatigue life are illustrative.",
  compare:
    "The configured engine retains its current temperatures, fluid inventory and wear. The reference uses warm factory settings at the same RPM, throttle and solver fidelity. Differences are configured minus reference.",
  tune: "The grid varies base timing and target AFR at fixed RPM and throttle. ECU corrections still apply. Only points with positive output, knock index below 1 and peak pressure within the chosen limit qualify.",
  scenarios:
    "Each case runs for two simulated seconds from the same initial state at governed speed. Values describe the final cycle. Oil lost is cumulative during the test. Ring leakage requires engineering fidelity.",
};
export const caution =
  "Rod stress is absolute peak axial stress on a nominal 200 mm² section. Rotary engines have no rods. Results are educational estimates and omit local stress concentrations and buckling. Fatigue uses an illustrative stress-life curve.";
export const fmt = (v, d = 1) =>
  Number.isFinite(v) ? (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d) : "—";
const escapeText = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
export function exportStudy(seed, options, result, html) {
  const { rows, baseline } = result,
    { study } = options;
  const all = baseline ? [baseline, ...rows] : rows;
  const cols = Object.keys(rows[0]);
  if (!html) {
    const field = (x) =>
      typeof x === "string" ? '"' + x.replaceAll('"', '""') + '"' : x;
    return [
      ["study", "fidelity", ...cols],
      ...all.map((r) => [
        study,
        result.initialConfig?.fidelity ?? seed.config.fidelity,
        ...cols.map((k) => r[k]),
      ]),
    ]
      .map((row) => row.map(field).join(","))
      .join("\r\n");
  }
  const best = rows.find((r) => r.label === "Best");
  const summary =
    result.summary ??
    (study === "compare"
      ? `${rows[0].model} vs factory ${options.reference} · 45 matched operating points`
      : study === "tune"
        ? `${rows.filter((r) => r.status === "Eligible").length} / 25 eligible · ${best ? `Best ${metrics[options.objective][0]} ${fmt(best[options.objective], 2)} ${metrics[options.objective][1]} at ${best.timing_deg}° BTDC and ${best.afr_target} AFR` : "No eligible setting"}`
        : `${rows.length} scenarios · ${fmt(rows.find((r) => r.label === "Oil leak").leaked_mL)} mL lost in the oil leak test`);
  const setup = {
    ...options,
    config: result.initialConfig ?? seed.config,
    condition: seed.condition,
    thermal_K: seed.thermal,
    oil: result.initialOil ?? seed.oil,
    wear: seed.wear,
    age: seed.age,
    damage: seed.damage,
    soc: seed.systems.soc,
    lostCoolant: seed.systems.lostCoolant,
  };
  if (study === "validate" && !result.custom) {
    for (const k of Object.keys(setup))
      if (k !== "config" && k !== "study") delete setup[k];
    setup.reference = "https://www.honda.co.jp/engines/pdf/GX200.pdf#page=6";
  }
  const experiment = Boolean(result.summary);
  const sections =
    study === "convergence"
      ? [
          ["Grid sensitivity", [...cols.slice(0, 7), ...cols.slice(-2)]],
          ["Energy balance", ["step_deg", ...cols.slice(7, -2)]],
        ]
      : study === "validate"
        ? [["Full-throttle torque", cols]]
        : study === "endurance"
          ? [
              ["Fluids and heat", cols.slice(0, 10)],
              ["Durability", [...cols.slice(0, 3), ...cols.slice(10)]],
            ]
          : null;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>Kinetic Vehicle Lab · ${titles[study]}</title><style>body{font:14px system-ui;color:#182229;margin:3%}h1{border-bottom:3px solid #ad2f44}table{border-collapse:collapse;width:100%;font-size:12px;font-variant-numeric:tabular-nums}th,td{padding:6px;text-align:right;border-bottom:1px solid #ddd}th{background:#192932;color:white}tr:nth-child(even){background:#eef4f5}tr.best{background:#b7eedb}pre{white-space:pre-wrap}@page{size:landscape;margin:10mm}@media print{table{font-size:8pt}th,td{padding:3px}h2{break-after:avoid}th{color:black}}</style><body>
  KINETIC VEHICLE LAB · ${new Date().toISOString()}<h1>${titles[study]} / ${rows[0].model}</h1><h2>${escapeText(summary)}</h2><p>${notes[study]}</p><p>${caution} Timing is diesel injection or spark advance in degrees BTDC. Pressures are absolute for gas and gauge for oil.</p>
  ${(
    sections ?? [
      [
        "Emissions and mechanics",
        ["co_g_s", "hc_g_s", "flex_um", "bearing_C", "oil_cav_pct"],
      ],
      [
        "Output",
        [
          "timing_deg",
          "afr_target",
          "torque_Nm",
          "power_kW",
          "efficiency_pct",
          "bsfc_g_kWh",
          "fuel_L_h",
          "status",
        ],
      ],
      [
        "Loads and fluids",
        [
          "peak_bar",
          "peak_K",
          "rod_MPa",
          "knock",
          "oil_bar",
          "leaked_mL",
          "head_C",
          "coolant_C",
          "elapsed_s",
          ...(study === "scenarios" ? ["inputs"] : []),
        ],
      ],
    ]
  )
    .map(([name, fields]) => {
      const keys = experiment
        ? fields
        : ["#", "label", "model", "rpm", "throttle_pct", ...fields];
      return `<h2>${name}</h2><table><thead><tr>${keys.map((k) => `<th>${k.replaceAll("_", " ")}</th>`).join("")}</tr></thead><tbody>${all.map((r, i) => `<tr class="${r === best ? "best" : ""}">${keys.map((k) => `<td>${k === "#" ? i + 1 : escapeText(typeof r[k] === "string" ? r[k] : fmt(r[k], metrics[k]?.[2] ?? (Number.isInteger(r[k]) ? 0 : 2)))}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    })
    .join("")}
  ${result.events?.length ? `<h2>Failure sequence</h2>${result.events.map((e) => `<p>${fmt(e.time, 3)} s · ${escapeText(e.name)} · ${fmt(e.oilL, 2)} L · ${fmt(e.bearingK - 273.15)} °C</p>`).join("")}` : ""}
  <h2>Initial conditions & settings</h2><pre>${escapeText(JSON.stringify(setup, null, 2))}</pre></body></html>`;
}
