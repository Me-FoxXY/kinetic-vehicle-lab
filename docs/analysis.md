# Dyno, analysis and data export

[Project](../README.md) / [Documentation](README.md)

The [energy fit](phase100.md#91-high-load-calibration) separates fuel delivery, estimated losses and apparent efficiency. The [comparison tool](phase100.md#94-inspection-and-comparison) overlays a reference cycle.

Run a [multi-speed engine or brake study](phase90.md#90-parameter-search) from **Projects → Optimize**. The existing single-point tune remains in Analysis.

The [EPA comparisons](phase80.md#79-reference-comparisons) add dynamometer and road-load examples with downloadable errors.

Use [Projects → Validation](phase70.md#69-measurement-and-validation) to inspect model residuals and bootstrap intervals or export a JSON report.

Use **Dyno** to compare steady points, **Analysis** to run controlled studies and **Monitor** to record an interactive session. A road CSV follows simulated time. A monitor recording follows wall time.

[Dynamometer](#dynamometer) · [Engineering analysis](#engineering-analysis) · [Convergence](#convergence-and-energy-balance) · [Torque calibration](#torque-calibration) · [Try a calibration file](#try-a-calibration-file) · [Choosing an export](#choosing-an-export) · [Interpreting readings](#interpreting-readings)

## Dynamometer

Open **Dyno** to run a steady-state sweep. Choose throttle, RPM limits and step size, then press **Run sweep**. Move the chart cursor or sample slider to compare torque, power, fuel rate, brake-specific fuel consumption, peak cylinder pressure and knock exposure. **Pin reference** keeps a dashed series for comparison. Adjust the engine or throttle and run another sweep. The CSV contains the current run. References live in the current page session.

`src/physics/dyno.js` copies the engine configuration, six temperatures, oil inventory, wear and damage. It evaluates each governed point without advancing physical time. The selected throttle overrides the engine throttle. Peak readings are maxima over sampled points. The CSV leaves specific consumption blank at non-positive brake power.

## Engineering analysis

Open **Analysis** to pause the bench and run a study in a separate worker. The configured engine retains its thermal state, wear, oil and existing faults. Complete the assembly before starting a study. Switching workspaces cancels pending calculations.

- **Operating maps** pairs the configured engine with any of the 21 warm factory presets at 45 points covering 1,000–6,000 RPM and 20–100% throttle. Select configured, reference or difference. Choose a metric and select a cell for the full comparison. Pressure is peak absolute cylinder pressure. Gas temperature and rod stress are cycle peaks across cylinders. The reference uses the same solver fidelity but its own initial conditions. These are governed cycle calculations with fixed thermal conditions.
- **Parameter search** varies base spark timing or diesel injection advance and AFR on a 5 × 5 grid near the configured values. Set the test RPM, throttle, pressure ceiling and objective. Candidates require positive power and knock index below one. Stripes identify excluded points. **Apply best** transfers only timing and target AFR to the bench. This is a local search at a single operating point. ECU corrections, injector capacity and combustion conditions still affect delivery. The pressure ceiling filters study results. It provides no component rating.
- **Fault scenarios** runs eight independent governed tests lasting up to two simulated seconds each. Compare baseline, hot intake, altitude, fuel cut, external oil leakage, bearing damage, cooling failure and ring leakage. Oil loss integrates over each run. Other measurements describe the final cycle. A short test captures initial response only. Select engineering fidelity for ring leakage.
- **Endurance** follows a longer [failure sequence](engine.md#failure-sequences) with time-stamped events and a selectable trace.
- **Export CSV** saves the results with units in the field names. **Save report** creates a printable offline HTML file containing study inputs, results, assumptions and starting conditions.

## Convergence and energy balance

Select **Analysis → Convergence**. Set RPM and throttle, then **Run study**. The worker copies the bench into governed engineering mode and settles boost. It solves the first chamber at 1°, 0.5° and 0.25° using the same operating point, thermal state and physics. The live bench keeps its original settings.

| Quantity | How to read it |
| --- | --- |
| Peak and loop work | Peak absolute pressure and signed integral of pressure against volume over a complete cycle. The trapezoidal integral includes pumping work. |
| Δ peak and Δ work | Each result minus the 0.25° result. The finest grid is a reference with its own discretization error. |
| Residual | Heat released minus wall heat, closed-interval work, escaping gas enthalpy and change in internal energy. Units are mJ. |
| Loop error | Difference between the integral reconstructed from samples and the work accumulated during the solve, in mJ. |

For the initial warm V12 at 1,800 RPM and 70% throttle, the 0.5° grid gives approximately 577.33 J per chamber versus 576.09 J at 0.25°. Peak pressure changes by about 0.078 bar. Differences can vary with temperature, local timing and angular sampling of valve events. They need not decrease monotonically.

Use **Export CSV** for full numerical precision and **Save report** for a printable summary. A small residual checks the implementation of the closed-charge energy equation. It cannot demonstrate agreement with measured pressure. The whole-engine exhaust-energy estimate uses a remainder, so it is excluded from this check.

## Torque calibration

**Analysis → Calibration** runs a separate warm 196 cc single even when a different engine is on the bench. The reference comes from [Honda’s GX200 power curve, page 6](https://www.honda.co.jp/engines/pdf/GX200.pdf#page=6). The model fits the two rated points. Six approximate chart readings between 2,000 and 3,500 RPM remain outside that fit. With the current coefficients, the root-mean-square torque error at those speeds is about 5.78 N·m before correction and 0.34 N·m after correction. Chart resolution limits precision. These data describe one manufacturer curve and do not validate the other engines or transient conditions.

The summary uses held-out speeds only. RMSE weights large errors more heavily. Mean absolute error (MAE) reports the typical absolute difference. Bias averages fitted minus measured torque. A positive bias means overprediction, in N·m. The printable report includes the summary and the individual fit and check rows.

For your own dynamometer run, select **Current engine · CSV**. Supply a plain comma-separated file up to 64 KB with `rpm,torque_Nm` headers, 4–40 distinct speeds between 600 and 6,000 RPM and positive full-throttle torque readings. Files stay in the browser. Match the engine, temperatures and ambient conditions first. The solver sorts by speed, fits one intake pressure correction between 65% and 125% on alternating rows, then checks the other rows. Apply the result only if check error falls. The comparison shows the effect of that single correction. It cannot identify the origin of the error. Both CSV and printable HTML results are available.

## Try a calibration file

The [example CSV](examples/v12-synthetic.csv) contains eight **synthetic** full-throttle points. The simulator generated them with the default warm V12 and an intake pressure correction of 90%. Use this file to check the import and fitting workflow.

1. Open a fresh session. Keep the default V12, pause promptly and leave the intake correction at 100%.
2. Open **Analysis → Calibration**. Choose **Current engine · CSV** and load `docs/examples/v12-synthetic.csv` from your checkout.
3. Compare the **Fit** and **Check** rows. The search should recover a correction near 90%. With the initial warm state and current coefficients, the four check points round to 0.00 N·m root-mean-square error. Running the engine before the study can shift the result.
4. Export the study before changing workspaces. Applying the correction changes the bench configuration.

The file demonstrates recovery of a known input. Independent measurements are needed to validate a real engine. For your own file, use plain numeric RPM and N·m with a decimal point, one speed per row, no unit suffixes and no thousands separators. Keep torque above zero and below 10,000 N·m.

## Choosing an export

| Source | Scope | Notes |
| --- | --- | --- |
| Engine → Engineering data → Export cylinder cycle CSV | One selected cylinder or rotor face | A full sampled cycle, even when playback is paused. A stopped engine has no live trace. |
| Dyno → CSV | One row per sweep speed | Current sweep only. Brake-specific fuel consumption is blank at non-positive brake power. |
| Vehicle or Drivetrain → CSV | Last 6,000 road samples, nominally every 0.1 simulated seconds | Includes controls, powertrain, wheels and trajectory. Export before resetting the road test. |
| Vehicle setup → Performance profile → CSV | One row per completed camera | [Frame intervals, renderer counters and worker frequency](vehicle-engineering.md#performance-profile). |
| Tests → Save & compare runs → Trace CSV | One saved drive or finished trial | Compact time, distance, motion, wheel speed, energy and temperature channels. |
| Validate against sensor CSV → Errors CSV | One row per channel per recording | [Timing offset, sample counts, bias, MAE and RMSE](road-tests.md#sensor-validation). |
| Analysis → Export CSV or Save report | Active study | Numeric results or a printable HTML report with inputs and assumptions. |

**Monitor → Save** stores configuration locally. **Record** stores a short playback buffer. See [Saving and replaying](user-guide.md#saving-and-replaying) for the limits of each.

## Interpreting readings

- The [cycle CSV](../src/cycle-csv.js) stores shaft degrees, absolute pressure in Pa, temperatures in K, volume in m³, masses in kg and flow in kg/s. Divide Pa by 100,000 for bar. Subtract 273.15 from K for °C.
- `burn_fraction` measures progress through heat release. `burned_volume_fraction` estimates the hot region’s share of the chamber. Expansion of the hotter gas can make those values different. `heat_release_J_per_deg` multiplied by `6 × RPM` gives W.
- Positive intake flow enters the chamber. Positive exhaust flow leaves it. A negative sign indicates reversal. The injection and spark flags are sampled on the angular grid.
- The [dyno CSV](../src/physics/dyno.js) uses whole-engine brake torque and power. `peak_bar` is the maximum sampled pressure across cylinders. A cylinder trace may show a different peak.
- The [road CSV](../src/physics/lab-worker.js) uses `FL`, `FR`, `RL` and `RR` for wheel corners. `speed_kmh` is vehicle speed, `slip_rpm` is clutch slip and the per-wheel `_slip` is dimensionless. Positive pack power is discharge. Negative pack power is charging. Road channels include `elevation_m`, `bank_deg` and `normal_accel_m_s2`. The [driveline balance](road-tests.md#driveline-durability) reports energy in J, fuel and net input in Wh, cumulative wear in percentage points and oil temperatures in °C. Each corner adds vertical hub velocity (`_hub_m_s`), signed damper force (`_damper_N`) and estimated arch clearance (`_arch_gap_mm`).
