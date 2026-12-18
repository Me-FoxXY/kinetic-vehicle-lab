# Handling tests and run comparison

[Project](../README.md) / [Driving controls](vehicle.md#driving) / [Release checks](roadmap.md)

## Reproduce the braking comparison

1. Open **Vehicle → Vehicle setup → Restore vehicle defaults**. Select **Electric**, **Bench**, **asphalt**, **dry**, and switch on **ABS**. Leave ESC off and the mass at 1,580 kg.
2. Open **Tests** on the dashboard or **Driving tests** in setup. Set **Entry speed** to 80 km/h and choose **Braking run**. Wait for **done**.
3. Choose **Tests → Save & compare runs → Save current run → Pin baseline**. Close the comparison. In setup, change only the weather to **rain** and start another **Braking run**.
4. Save the second run. Select **Speed** and switch between time and distance. The solid green trace is the selected run. The dashed orange trace is the pinned baseline.

![Comparing two 80 km/h braking runs on dry and wet asphalt](run-comparison.png)

The simulated stops cover 31.63 m dry and 41.83 m in rain. The difference is 10.21 m before rounding the two distances. For a third test, return to dry and choose **Split grip**. The same setup stops in about 39.58 m and rotates substantially. Examine **Yaw rate** as well as distance.

## Handling tests

Each test starts a new vehicle in neutral with matching wheel speeds. The worker applies commands every 2 ms of simulated time. The integrator can subdivide this interval. Camera rendering and playback speed do not prescribe vehicle motion. Entry speed ranges from 30 to 120 km/h.

| Test | Input and end condition | Readings to compare |
| --- | --- | --- |
| Braking | 85% pedal on the selected course until speed falls below 0.1 m/s | Path length and peak deceleration |
| Cornering | 3° left for four seconds on the bench | Lateral acceleration and roll |
| Skidpad | Coast around a target semicircle for a path length of πR. The controller corrects steering from heading and radial error. | Dashed target on the path plot, peak radial error, roll and lateral acceleration |
| Slalom | Six alternating half-waves of sinusoidal road-wheel demand over distance | Sweep count, yaw reversals and lateral acceleration |
| Coast-down | Neutral, zero pedals for ten seconds or until stopped | Exit speed and path length as rolling resistance and drag change |
| Split grip | 85% pedal until stopped. Blue marks the region with 35% of the configured grip to the right of the original centreline. | Peak yaw rate, stop distance and individual wheel speeds |

The last four tests use a flat open bench with zero grade and crossfall. The skidpad radius is `max(15, v² / (0.55 g))` metres for entry speed `v` in m/s. Slalom half-wave length is `max(12, 1.2 v)` metres and peak wheel demand is `atan(4.4 × wheelbase / v²)`. These are repeatable simulator protocols. Speed falls as the vehicle coasts. A finished skidpad run measures performance over a fixed path length, even if the vehicle missed the target arc. Inspect radial error before comparing results.

The worker pauses at the finish. A setup or driving command that changes the physical inputs, a manually triggered bump or an attempted workshop change cancels scoring. Camera-only changes and pauses preserve the test. A premature stop or 30 s timeout also prevents a score. Reset or start a fresh trial to try again. The ordinary road CSV remains available for diagnosis.

## Saved runs

**Tests → Save & compare runs** suspends the live vehicle while open. Save before starting the next test. Up to six traces and a pinned baseline persist in local browser storage when available. Remove a trace with **Remove → Confirm removal**. Storage is local to the browser and site address. Use **Trace CSV** for a portable copy of the selected data.

- A completed test freezes its result at the finish. A free drive saves the samples available when comparison opens. An incomplete, interrupted or timed-out trial cannot be saved. A free drive must still include the beginning of its 6,000-sample rolling log.
- **Entry conditions and test results** lists the starting road parameters and engine model. The export from **CSV** on the dashboard contains additional wheel, heating and control channels.
- The traces share a time or travelled-distance axis. They stop at their own endpoints. **Change** is selected minus baseline. Stopping distance applies to braking and split grip only. The comparison uses sampled peak absolute lateral acceleration. The trial peak is evaluated at integration steps.
- **Net input** in Wh is fuel mass times lower heating value plus battery chemical energy drawn minus energy recovered. The test's prescribed initial kinetic energy is excluded. An EV braking in neutral can show zero input. For consumption comparisons, use matched powered drives and leave the battery capacity and charge settings unchanged during each run.

## Driveline durability

Open **Vehicle setup → Transmission**. Set **Initial clutch wear**, **Wear per MJ**, **Oil cooling** and **Clutch cooling**. In **Vehicle → Power**, read temperature, cumulative heat, cooling, wear and thermal closure. To accumulate wear, alternate **Launch** and **Brake test** without resetting. Starting another scored test creates a fresh assembly.

The [thermal model](../src/physics/driveline-heat.js) integrates three effective heat capacities. The clutch receives slip work, including the outgoing clutch during a dual-clutch shift. Gearbox oil receives synchronizer work and 72% of the existing gear mesh loss. The differential receives the remaining 28% plus work dissipated by limited-slip coupling. These illustrative shares split an existing loss once. The EV bypasses the combustion gearbox. Battery and motor losses are accounted for separately.

| Node | Heat capacity | Base conductance to ambient at speed v in m/s |
| --- | --- | --- |
| Clutch | 4,200 J/K | 18 + 1.8 v W/K |
| Gearbox oil and casing | 12,500 J/K | 23 + 2.1 v W/K |
| Differential | 9,400 J/K | 16 + 1.3 v W/K |

Each cooling multiplier scales the appropriate conductance. At the default wear rate, 1 MJ of slip work costs 0.10 percentage points of clutch capacity. The multiplier rises above 180 °C by one per 40 °C up to 6×. Thermal fade also limits available torque. These values are illustrative, with no vehicle-specific life calibration.

Inspect `drive_heat_J − drive_stored_J − drive_cooled_J` in the road CSV, also reported as `drive_residual_J`. The [three-launch regression](../tests/phases46-50.test.js) checks the absolute residual stays below 0.00001 J at each stop. This is an internal heat balance for these components. It excludes combustion, tyre work, brakes, battery and translational kinetic energy.

## Sensor validation

Select a saved trace and expand **Validate against sensor CSV**. The two example files are synthetic and exercise the import, unit handling and error calculation. They provide no independent physical validation.

1. Reproduce the two braking traces above. Select the **dry** trace and set the delay to **50 ms**. Upload [brake-timing.csv](examples/brake-timing.csv) under **Timing run**. This locks the delay.
2. Change the selected simulation to the **rain** trace without closing the comparison. Upload [brake-check.csv](examples/brake-check.csv) under **Check run**. The check file contains deliberate sensor offsets. Expect 27 matched speed samples, −0.4000 km/h bias and 0.4000 km/h MAE and RMSE.
3. Save **Errors CSV**. Use **Reset timing** before starting a new pair. With real data, establish the delay using an independent event on the timing run, then hold it fixed on a separate recording. Identical normalized files are rejected. The operator is responsible for ensuring genuine independence.

Use a plain comma-separated file up to 1 MiB with one header row and 3–20,000 finite numeric rows. Start with strictly increasing timestamps relative to the simulation start. Include the same subset of channels in both files. Specify units through the exact headers below. Use one unit per channel. Omit unrelated columns.

| Signal | Accepted headers | Report units |
| --- | --- | --- |
| Time | `time_s` or `time_ms` | s |
| Speed magnitude | `speed_kmh` or `speed_m_s` | km/h |
| Wheel rotation | `FL_rpm` or `FL_rad_s`, with FL, FR, RL or RR | rpm |
| Yaw rate | `yaw_rate_deg_s` or `yaw_rate_rad_s` | °/s |
| Chassis acceleration | `ax_m_s2` or `ax_g`, `ay_m_s2` or `ay_g` | m/s² |

Forward, left and leftward yaw are positive. Use gravity-compensated acceleration at the vehicle centre. Match speed, controls, mass, tyre, surface and initial state. Document clocks, sampling, filtering and sensor location with the original recording. The tool accepts one common delay from −5,000 to +5,000 ms. A positive delay means the sensor lags the model.

The [validator](../src/physics/road-data.js) subtracts the delay from sensor time and linearly interpolates the saved simulation. It excludes out-of-range timestamps and simulation gaps longer than 0.25 s. At least three overlapping samples are required. For error `e = simulated − measured`, bias is mean(e), MAE is mean(abs(e)) and RMSE is the square root of mean(e²). Each channel and run is scored separately. The nominal 10 Hz trace cannot resolve fast wheel vibration. Files are read locally.
