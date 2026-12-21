# Studio improvements and engineering checks

[Project](../README.md) / [Phase index](README.md#phase-index) / [Previous release](phase70.md)

**v1.0.0-rc.2 · Phases 71–80**

To try the changes, open **Explore**, search for **Timing chain damage** and pin the control with the star. For an experiment that leaves the running engine unchanged, open **Projects → Validation** and compare the simulated torque curve with the EPA dynamometer measurements.

## 71 Rendering performance

[Gear batches](../src/gear-batch.js) use four instanced draws for the six parallel gear pairs. One shared set of buffers stores blanks, hubs, trim and 420 teeth. Tooth placement and colours change with ratio, selection or separation. Each frame uses the simulation's integrated shaft angle. The rounded tooth counts illustrate editable ratios and can differ slightly from exact mesh geometry. The planetary and CVT views retain their own mechanisms.

Rear wheel assemblies reuse the corresponding front geometry with independent transforms, service state and brake thickness. The renderer releases shared geometries once on disposal. More rigid frame and driveline parts are combined by material. Road shadows refresh at a reduced cadence. **Monitor → Adaptive** reduces resolution after two sampling windows below 43 fps and raises it after five above 56 fps. These measures leave physics integration unchanged. See the [performance results](#verification).

## 72 Explore and shortcuts

Press **Ctrl K** or **/** outside a text field. Search includes individual sliders, even when they are inside collapsed sections. Choose the star beside a tool, then use **Pinned** to find it again. **Recent** shows the last six distinct items opened through Explore. The unfiltered list favours pinned items and the current workspace. An unavailable control returns when the selected engine supports it again.

![Explore with pin controls and category filters](explore.png)

Use **↑**, **↓** and **Enter** to open a result. **Esc** closes the dialog. On desktop, drag or fold the panel headers. On smaller screens, open one panel at a time using the compact toolbar. Pins and history are local to the browser origin and are separate from shared project files.

## 73 Engine detail

Try an inline-four, select **Exploded** and orbit under a main bearing. Look for the split cap, paired studs and copper shell edges. Zoom in on the cylinder head for the valve guides, stem seals, through-studs and oilway seals. The parts move with the parent assembly. These details are schematic, with some dimensions enlarged for visibility. Fastener service and torque checks apply to [workshop joints](phase70.md#66-precision-assembly).

## 74 Body and chassis

In **Projects → Builder**, select an SUV, hatchback or supercar, apply the design and open **Vehicle → Body**. The SUV and hatchback get a longer roof and glazed rear section. The SUV carries rails and steps. The supercar has a splitter, side skirts and rear fins. Presets also change the paint finish. Open a door at rest to inspect the trim, handles, head restraints and pedal hardware.

![SUV body with roof rails and an extended cabin](suv.png)

Use **Chassis** or **Exploded** to inspect the twin exhaust paths, heat shields and silencers on combustion and hybrid cars. Electric vehicles omit them. Most four-wheel designs still share a base body. The added trim is illustrative. Drag, downforce and mass come from the configured physics parameters, independently of surface geometry.

![Exploded SUV chassis with the exhaust below the frame](suv-exploded.png)

## 75 Fluid displays

| Inspect | Calculation and limits |
| --- | --- |
| Lubrication | Leak speed is the pressure-driven oil loss rate divided by the configured area. Jet radius falls as gravity accelerates the liquid. Splash marker size follows the cube root of splash flow. The pool uses accumulated oil loss at 3 mm assumed thickness. |
| Cooling | Radiator colour reflects outlet temperature during flow. Set **Coolant leak** to 0.6 L/min and run for ten simulated seconds. With fluid available, the spill should reach 100 mL. A 3 mm nominal opening sets jet velocity and a 2 mm film sets the pool radius. Gasket loss and venting stay out of this pool. |
| Injection | Direct spray width responds to in-cylinder gas density and is limited by bore and piston clearance. The transient injector still supplies penetration and evaporation. |
| Gas exchange | Exhaust marker colour follows cooling along the port using an assumed 410 K wall, 3 W/K conductance and 1,100 J/(kg·K) heat capacity. Reversed flow is purple. |

Open **Engineering data** for jet speeds and coolant volume. The [physics worker](../src/physics/process-visuals.js) supplies representative trajectories. Droplet widths are enlarged for visibility. The gas tracer temperature is a display estimate outside the cylinder energy balance. Spill films assume level ground and neglect evaporation, vehicle motion and pooling around obstacles.

## 76 Transient combustion

Select **Engine setup → Transient systems → Enable transient physics**. Choose a four-stroke petrol engine. Reduce spark energy and compare the selected cylinder's kernel threshold, burn fraction and wall heat flux. A failed kernel leaves injected fuel with zero combustion heat. A sufficiently hot surface can initiate combustion independently of the spark. Diesel engines use their compression ignition model.

- The [ignition model](../src/physics/combustion.js) estimates required spark energy from compression temperature, residual dilution, turbulence, mixture stability and evaporated fraction. Its 2–95 mJ bounds are educational assumptions. Cycle variation can change survival near the threshold.
- The additional four-stroke spark burn duration equals the change in radial travel relative to an 86 mm bore, divided by propagation speed and converted to crank degrees. It is limited to −18° through +24°. End-gas exposure scales with the remaining unburned fraction.
- The [closed-cylinder solver](../src/physics/engine.js) uses a [Hohenberg-type heat transfer correlation, section 3.6](https://hrcak.srce.hr/en/file/152879#page=9). With volume in m³, pressure in bar, bulk temperature in K and piston speed in m/s, `h = 130 V^−0.06 p^0.8 T^−0.4 (U + 1.4)^0.8`. Heat flux is positive toward the wall. The first-law step uses this flux, surface area and elapsed time.
- Transient reciprocating engines use a [Chen–Flynn friction estimate, Table 7](https://oaktrust.library.tamu.edu/server/api/core/bitstreams/7bd25bcc-4712-4277-b714-d67206d6b604/content#page=59). Before oil temperature and wear corrections, `FMEP = 40000 + 0.005 p_peak + 9000 U + 90 U²` in Pa with peak pressure in Pa. These coefficients represent a generic engine.

Switching transient physics off keeps the earlier speed-only friction and heat-transfer laws. None of these correlations establishes manufacturer-specific knock or misfire limits.

## 77 Timing drive failure

1. On a four-stroke piston engine, open **Engine setup → Fault injection** and set **Timing chain damage** to 75%. Resume and watch **Monitor → Component condition**. Try a higher RPM after resetting the engine.
2. For immediate fracture, use 100% and advance the simulation. The worker records a failure, stops the shaft, opens a gap in the drive display and prevents restart. Inspect **SIM24** in Monitor.
3. In **Workshop**, remove the accessory drive and then the timing drive. Fit a new timing drive. Reinstall the timing drive followed by the accessory drive and start the engine. A reset also clears the exercise.

The [accelerated fatigue model](../src/physics/durability.js) uses cam revolutions, valve spring preload and stiffness, lift and follower inertia. Its damage rate scales with the fourth power of the injected weakness and the cube of normalized demand. Actual fracture life requires material and load histories. The exercise stops immediately at fracture. For a separate piston-to-valve contact experiment, use **Timing drive slip**. Oil starvation, bearing seizure, overheating and valve contact retain their existing [failure paths](engine.md#failure-sequences).

## 78 Road sound

Open **Monitor**, turn on **Sound** and choose **All sources**, **Engine & exhaust**, **Drivetrain** or **Tyre contact**. Compare acceleration, coasting and hard braking. Replay uses the same recorded vehicle snapshots as the scene.

The [audio model](../src/engine-sound.js) derives parallel gear tones from wheel speeds, final drive and tooth counts. Automatic planetary mesh frequency uses sun speed relative to the carrier. The electric motor uses four assumed pole pairs. Tyre scrub power sums positive contact work from longitudinal speed mismatch and lateral slip. Unloaded wheels contribute no contact noise. A rolling car can still produce tyre sound with the engine stopped. Frequencies use operating speed independently of slow playback. Gains and spectra are illustrative and have no calibrated sound pressure level.

## 79 Reference comparisons

Open **Projects → Validation**, select a reference, run validation and export the JSON report. The [reference data and transformations](../src/physics/reference80.js) are bundled for offline use. The worker runs separately from the live engine. Residuals are prediction minus reference. The report includes check RMSE, mean absolute error, bias and the largest absolute error.

![EPA high-load results in the validation panel](dyno-reference.png)

### Toyota dynamometer

The source is the [US EPA NVFEL benchmark programme](https://www.epa.gov/vehicle-and-fuel-emissions-testing/benchmarking-advanced-low-emission-light-duty-vehicle-technology), [2018 Toyota 2.5 L A25A-FKS Tier 2 fuel test package, July 2020](https://www.epa.gov/sites/default/files/2020-08/2018-toyota-2.5l-a25a-fks-engine-tier2-fuel-test-data-package-dated-07-28-20.zip), workbook 4a, **High Load Final**. The 37 observations are grouped by nearest 10 rpm. Each group uses mean torque and operating inputs, with mean speed rounded to whole rpm. This gives 14 distinct speed groups from 1,003 to 5,760 rpm.

The reference engine is a fixed inline-four approximation based on the [EPA benchmark study, Table 1](https://www.epa.gov/sites/default/files/2020-08/documents/sae-2019-01-0249.pdf#page=3). It uses a single direct injection system, an assumed rod length and a simplified valve schedule. The measurements include mixed injection and variable valve timing. Mean spark advance is floored at zero, rail MPa are converted to bar, lambda is multiplied by 14.7, and intake and coolant temperatures set operating inputs. The report includes measured and predicted manifold pressure and fuel rate for comparison.

Seven alternating speed groups select charge scale on a 65–125% grid with 5 percentage point increments. Intermediate check speeds use linear interpolation. The final speed uses the nearest anchor. Torque at check speeds is excluded from the grid search. All observations come from one test series and the model was developed with access to this series. These checks are internal comparisons.

| Check metric | Toyota torque | Camry road load with default coupe |
| --- | ---: | ---: |
| Check points | 7 | 5 |
| Baseline RMSE | 64.36 N·m | 51.00 N |
| Fitted RMSE | 36.49 N·m | 37.36 N |
| Mean absolute error | 28.39 N·m | 30.90 N |
| Largest absolute error | 72.55 N·m | 63.67 N |

The fitted torque model reaches its upper charge limit at high speed. It underpredicts torque at 5,760 rpm by 72.55 N·m. The fitted correction can mask errors in breathing, combustion and friction. It is confined to the report. The bootstrap interval resamples the check residuals and omits systematic error.

### Camry road load

The source is the [US EPA test car list](https://www.epa.gov/compliance-and-fuel-economy-data/data-cars-used-testing-fuel-economy), [2024 workbook, May 2025](https://www.epa.gov/system/files/documents/2025-05/24-testcar-2025-05.xlsx), test **JTYX10046635**, target coefficients BC–BE. With speed in mph the target force in lbf is `24.843 + 0.40298 v + 0.015068 v²`. The worker converts to newtons and evaluates 10–60 mph in 5 mph steps. These are eleven values of one published curve. Treat the interval as sensitivity across speeds, with no independent estimate of experimental scatter.

The level-road baseline uses the selected vehicle's mass, rolling coefficient, ambient air temperature, frontal area and drag coefficient. Six alternating speeds fit only effective drag area by least squares. Rolling resistance stays fixed. Actual coast-down data would also include drivetrain, tyre and environmental effects.

## 80 Release checks

Production builds retain the [offline cache](phase70.md#70-offline-operation) and existing project format. The automated workflow tests project round trips, report exports, brake service, vehicle recording, sound controls and offline reload. See [setup](setup.md) for dependencies and [contributing](../CONTRIBUTING.md) for the branch workflow.

## Verification

On Windows the Node suite passed **213 tests**. [Studio tests](../tests/studio80.test.js) cover shared geometry, transmission transforms and fluid behaviour. [Engineering tests](../tests/engineering80.test.js) check energy closure, fracture and repair, road audio inputs and both EPA comparisons. The [navigation suite](../tests/navigation.mjs) covers compact layouts, search and pinning. The [production suite](../tests/release.mjs) passed on Chrome 159.0.8154.113 and Edge 159.0.4402.70, including both new JSON reports, sound selection, replay and offline reload.

From the repository root, run the following after `npm ci`.

```sh
npm test
npm run test:ui
npm run test:release
npm run --silent profile > camera-run.csv
```

The last command uses the existing production build. Set `BROWSER_CHANNEL=msedge` in the environment to repeat browser checks in Edge. The [profile script](../tests/profile.mjs) prints the browser version to standard error and the camera measurements to standard output. Use a fresh output filename.

### Camera performance

[Run A](examples/phase80-chrome.csv) and [Run B](examples/phase80-chrome-repeat.csv) used Chrome, a 1366 × 820 viewport, 1366 × 758 buffer, 1× resolution, Standard dynamics and the proving ground. The first half-second of each four-second camera run is excluded. The reference is the [phase 70 capture](examples/phase70-chrome.csv). Frame times are milliseconds. Lower values indicate faster rendering.

| Camera | Phase 70 median | A median | B median | A / B P95 | Draws before → now |
| --- | ---: | ---: | ---: | ---: | ---: |
| Body | 33.2 | 16.7 | 16.8 | 33.4 / 33.4 | 77 → 79 |
| Chassis | 49.9 | 33.2 | 33.1 | 33.5 / 33.5 | 327 → 285 |
| Cutaway | 33.3 | 16.8 | 16.9 | 33.4 / 33.4 | 308 → 271 |
| Exploded | 33.3 | 16.8 | 33.1 | 33.4 / 33.5 | 320 → 283 |
| Chase | 16.9 | 16.7 | 16.7 | 33.4 / 33.4 | 77 → 79 |
| Cockpit | 33.3 | 16.7 | 16.7 | 33.4 / 33.4 | 77 → 77 |

Both runs recorded a 62.5 Hz worker update rate. The renderer reported 431 geometries in Chassis, down from 484. Body and Chase gained two draws for additional cabin detail. Draw counts are repeatable in these captures. Changes in frame intervals can also reflect host load, GPU scheduling and browser timing.

### Release decision

This remains a release candidate. Chassis stayed near 30 fps and Exploded cleared the 45 fps median target in only one of the two runs. The high-speed torque discrepancy needs investigation before claiming engineering accuracy. A physical phone, external hardware, measured sound levels and independent road testing remain unverified. Existing releases and the [branch workflow](../CONTRIBUTING.md) are preserved.
