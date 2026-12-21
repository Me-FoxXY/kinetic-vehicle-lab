# Phases 91–100 · Kinetic Vehicle Lab v1.0.0

[Documentation](README.md) · [Interactive tutorials](learn.md) · [Original plan](plan-91-100.md) · [Coverage of phases 1–90](coverage.md)

## 91 High-load calibration

Open **Projects → Validation → EPA · Fuel and efficiency fit**. Run the comparison and export the report. The [original reference](phase80.md#79-reference-comparisons) and its bounded charge fit remain available. Both comparisons use the same 14 high-load Toyota points. Seven alternating speeds train the fit. Seven check its predictions.

The [calculation](../src/physics/calibration.js) records raw charge, fuel delivery, heat release, indicated torque, friction and accessory load. At each training speed it calculates two factors.

- Fuel multiplier = measured fuel rate / model fuel rate.
- Inferred indicated efficiency = (measured brake torque + model losses) × shaft speed in rad/s / measured fuel power in W. Losses include accessory power divided by shaft speed.

The report linearly interpolates both factors in RPM and holds the last training value at the upper end. Multiplying predicted fuel rate in g/s by lower heating value in J/g and efficiency gives indicated power in W. Dividing by shaft speed and subtracting losses yields the predicted brake torque. Residuals below use prediction minus measurement.

| Method | Check RMSE, N·m | At 5,760 rpm, N·m | Residual there, N·m |
| --- | ---: | ---: | ---: |
| Unadjusted solver | 64.36 | 114.66 | −113.59 |
| Bounded charge fit | 36.49 | 155.70 | −72.55 |
| Fuel and efficiency fit | 14.71 | 225.41 | −2.84 |

At 5,760 rpm the measured torque is 228.25 N·m. Raw fuel delivery is already close at 10.11 g/s versus 10.18 measured. Raw indicated torque is 169.34 N·m with 54.68 N·m modelled losses. More fuel alone is a poor explanation of the error. Separating pressure work from losses will require measured cylinder pressure and friction data.

The [exported comparison](examples/phase100-fit.json) includes each point and the split. Check-point torque and fuel flow are excluded from fitting. Measured operating conditions still inform the model. This is an internal check within one dataset. The correction applies only to this report. The live solver retains the original high-speed error.

## 92 Mixture preparation

In **Engine setup → Fuel & ignition**, compare **Slow evaporating fraction** at 0% and 60% under the engineering model. The [fuel model](../src/physics/combustion.js) sends the same injection history through fast and slow evaporation calculations. The slow portion uses three times the airborne evaporation time and twice the wall-film time. The mass-weighted result feeds mixture preparation, ignition and heat release. The allowed range is 0–70%. These factors approximate a volatility distribution. Flame colour, droplets and oil splash illustrate calculated states. They cannot resolve local chemistry or individual fluid trajectories.

Relative humidity ranges from 0 to 100%. Saturation pressure in kPa follows `0.6108 exp(17.27 T / (T + 237.3))` with T in °C. Water vapour pressure is that result times fractional humidity. For vapour pressure fraction x of absolute ambient pressure, the dry mass fraction is `(1 − x) / (1 − 0.378 x)`. The charge calculation uses this fraction to estimate available dry air. Legacy inputs default to dry air and zero slow fraction.

## 93 Electrical and thermal faults

In **Engine setup → Electrical system**, try 1,200 W with a 20 A fuse. Watch current and heating, then check the diagnostic messages. Stop the engine, reduce demand to 120 W, replace the fuse and restart. Use lesson 11 to run the sequence on a temporary setup.

The [accessory branch](../src/physics/systems.js) models a resistive nominal 12 V load with resistance `144 / rated watts` in series with 0–150 mΩ of wiring. Wire heating is `I²R`. A thermal state approaches `(I / fuse rating)²` with a two-second time constant. It trips at unity and latches until replacement. The 10–250 A fuse protects this branch. The starter has a separate path. The time curve is illustrative.

For an oil fault use **Find the missing oil**. Compare internal circulation with the external leak, then inspect the sump, film condition and heat. In the main lab remove the cause before refilling. Check for persistent damage using the [engine guide](engine.md). Resetting the engine can erase the conditions needed to diagnose the fault.

## 94 Inspection and comparison

Use **Engineering data** to pin a cycle, change a setting and inspect the difference at the same crank angle. The overlay interpolates compatible traces. Clear the reference when switching cycle lengths. The pressure–volume loop reports a work difference in joules. Pressure integrated against volume measures indicated work. Brake work also depends on losses.

For a valve check, isolate a valve in Workshop, pin its lift and compare the readings at 90° and 270°. For a heat check, combine **Thermal map** with **Component labels**. The sump, block, covers, head and bearing readouts use lumped temperatures or representative estimates. They cannot establish local surface hot spots.

## 95 Environment and handling

Open **Vehicle setup → Tyre & differential setup**. Change **Site elevation** from sea level to 2,400 m and repeat the same speed with wind, temperature and humidity fixed. Check drag and engine response. Road CSV includes `altitude_m`, `ambient_kPa` and `density_kg_m3`.

For elevation h from 0 to 2,800 m the pressure multiplier is `(1 − 2.25577 × 10⁻⁵ h)^5.25588` with a 70 kPa pressure floor. The density scale uses `(p − 0.378 pv) / 101.325 × 293.15 / (T + 273.15)`. Pressures are in kPa, T in °C. The reference density stays at the simulator's existing 1.225 kg/m³ at 20 °C. The road engine receives the local conditions. See the [vehicle guide](vehicle.md) for tyre and drivetrain limits. Lessons 12–20 separate changes in gearing, surface, energy recovery, suspension and rider position.

## 96 Interactive lessons

**Learn** provides 25 experiments with predictions, checkpoints, a 3D scene, explanation, implementation notes and a question. The [lesson directory](learn.md#lesson-directory) also lists the main simulator controls for independent repetition. A separate worker uses the physics modules directly. Main simulation clocks pause during practice. Local checkpoints restore the settings and recalculate the results. For a first exercise try [One cylinder, two speeds](first-experiment.md).

## 97 Workshop and recovery

Run **Restore a misfiring engine**. Compare the healthy, faulted and repaired states. The engine workshop keeps the most recent 50 service actions on the current engine, including unsuccessful attempts. Export the history as JSON before replacing the instance.

Use **Recover draft** after a same-tab reload. Recovery validates the saved session data and releases active driving inputs. Closing the tab or clearing storage can remove a draft. Keep named projects and exported files for long-term use. The [independent project](learn.md#independent-project) combines diagnosis, service and a baseline import.

## 98 Reports and vibration

Search **Engineering data** for **Torque order**. The [order calculation](../src/physics/orders.js) uses crank torque sampled every 2° across one cycle. It evaluates the first 18 non-zero Fourier harmonics with single-sided peak amplitude `2 |X| / N`. Order is the number of oscillations per crank revolution. Frequency in Hz is order × RPM / 60. The three strongest entries indicate torque excitation. Mount response is a simplified single-degree-of-freedom estimate. These readings cannot predict cabin sound levels.

In **Identify a firing order**, observe a second-order component change from 50 Hz at 1,500 rpm to 100 Hz at 3,000 rpm. Use **Print / PDF** for a lesson summary or **Export JSON** for the recorded values and trace. Use the [analysis tools](analysis.md) for sweep comparisons, reference curves and constrained searches.

## 99 Performance and endurance

The engine worker limits pending snapshots to one while integration continues. The display acknowledges the frame on its render schedule. Hidden assemblies skip transform work and distant views update shadows less often. Solver time, data publication and rendered frame rate are separate measurements.

Two Chrome profiles used a 1,366 × 820 viewport and 1,366 × 758 drawing buffer on a Core i5-13420H host with Intel UHD Graphics. The headless browser allows a software fallback. Each cell gives median / 95th-percentile frame time in milliseconds. Lower is faster.

| Camera | [First run](examples/phase100-chrome.csv) | [Repeat](examples/phase100-repeat.csv) |
| --- | ---: | ---: |
| Body | 16.9 / 50.1 | 16.7 / 33.4 |
| Chassis | 33.3 / 66.8 | 16.8 / 33.4 |
| Cutaway | 33.3 / 49.9 | 16.8 / 50.0 |
| Exploded | 33.3 / 50.0 | 16.8 / 50.0 |
| Chase | 33.2 / 50.0 | 16.7 / 50.0 |
| Cockpit | 33.2 / 49.9 | 33.3 / 66.6 |

Worker throughput varied from 48.4 to 62.5 Hz. Sampled JavaScript heap ranged from 54.1 to 82.5 MiB. These short profiles show variability, especially in Chassis and Cockpit. They provide insufficient evidence for a consistent speedup over the [earlier profiles](phase80.md#camera-performance) or a long-term memory bound.

The [accelerated endurance run](examples/phase100-soak.json) simulated 60 minutes in 49.93 seconds under Node. Each minute combined 10 seconds at 35% throttle, 30 at 8%, 10 at 35% braking and 10 coasting. The electric preset at 400 m and 55% humidity travelled 47.156 km. Charge fell from 80% to 64.38%, with 15,117.74 Wh used and 2,308.72 Wh recovered. Energy accounting closed within 0.01 Wh at every interval. A continuous hour-long browser and GPU test remains outstanding.

## 100 Release decision

**[v1.0.0](https://github.com/Me-FoxXY/kinetic-vehicle-lab/releases/tag/v1.0.0) is the first stable release for instruction and comparative simulation.** It retains the physics, lessons and saved design format of v1.0.0-rc.4. The stable build adds a [live speedometer](vehicle.md#driving), custom dropdowns and a camera update before 3D part selection. Project and optimization exports now identify the stable version. Existing users can keep their projects. Export any unsaved work before updating and reload the application to pick up the new build.

The [coverage review](coverage.md) maps earlier phases to code, controls and checks. The live model still underpredicts high-speed torque. Independent high-load data, measured thermal and handling comparisons, sustained browser profiling and physical phone, controller and audio checks remain open. Real-world design and safety decisions require independent validation.

## Verification

On Node 24.13.0 the production build and all 315 Node tests passed. The suites include every lesson, 21 engine families, nine project presets, compatibility checks and deterministic numerical checks. Responsive navigation passed in Chrome. Release and lesson workflows passed in Chrome 159.0.8154.113 and Edge 159.0.4402.70, including offline reload, compact navigation, incorrect answers, replay, exports, interrupted runs and recovery. Compact tests use browser viewports.

From the repository root, with Chrome installed, run the following commands. Use `BROWSER_CHANNEL=msedge` in the environment for the Edge browser checks.

```sh
npm ci
npm test
npm run build
npm run test:ui
npm run test:learn
npm run test:release
npm run test:soak
npm run profile
```

See [setup](setup.md) for local development and [the engineering tests](../tests/engineering100.test.js) for numerical acceptance criteria.
