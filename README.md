<p align="center">
  <img src="src/kinetic.svg" alt="" width="72" height="72">
</p>

# Kinetic Vehicle Lab

[**v1.0.0 · Stable**](https://github.com/Me-FoxXY/kinetic-vehicle-lab/releases/tag/v1.0.0) · [Simulator checks](https://github.com/Me-FoxXY/kinetic-vehicle-lab/actions/workflows/checks.yml) · [Branches](https://github.com/Me-FoxXY/kinetic-vehicle-lab/branches) · [Contributing](CONTRIBUTING.md)

Inspect a firing engine, measure its output on a dynamometer and drive the resulting powertrain in a browser. Choose from **21 engine configurations** and follow the energy from fuel injection and ignition to wheel torque and vehicle motion.

[Quick start](#quick-start) · [Interactive lessons](docs/learn.md) · [User guide](docs/user-guide.md) · [Engineering models](docs/engine.md) · [All documentation](docs/README.md)

![Kinetic Vehicle Lab showing the V12 in the dark 3D studio with live instruments](docs/studio.png)

## Quick start

[Download the stable web build](https://github.com/Me-FoxXY/kinetic-vehicle-lab/releases/download/v1.0.0/kinetic-vehicle-lab-v1.0.0-web.zip) and [serve it locally](docs/setup.md#prebuilt-web-app), or run from source with Node.js 22.12 or newer, npm and a browser with WebGL 2.

```sh
git clone https://github.com/Me-FoxXY/kinetic-vehicle-lab.git
cd kinetic-vehicle-lab
npm ci
npm run dev
```

Open the local address printed by Vite. Keep the terminal open and press **Ctrl+C** to stop the server.

On Windows, you can double-click **Start Simulator.cmd** after cloning. It installs dependencies if Vite is missing and opens the simulator. See [setup and troubleshooting](docs/setup.md) for mobile access, production builds and browser issues.

## Vehicle dashboard

Open **Vehicle** for the live speedometer, gear indicator and road controls. Use **Launch** to accelerate and **Brake test** to watch the dial follow ground speed through the stop. [Explore the dashboard](docs/vehicle.md#driving).

![Live speedometer, gear and tyre telemetry in Vehicle](docs/vehicle.png)

## Learn by doing

Open **Learn** or search for it in **Explore**. Start with **One cylinder, two speeds**. Set 1,800 and 3,600 rpm at the same crank angle. Compare the velocity and acceleration readings, play the cycle and answer the question. **Repeat in the simulator** shows where to find the same controls in your own project.

![Guided V12 experiment with a calculated pressure trace, comparison and quiz](docs/learn.png)

The [25 guided experiments](docs/learn.md) run on separate setups. Inspect a valve, diagnose a tripped fuse, repair a misfire, replay braking on wet asphalt or compare an engine estimate with measured torque. Each lesson includes a worked explanation, a source-code path, local checkpoints and a downloadable report.

## Phases 91–100

- Compare engine cycles with a pinned pressure–volume loop or crank-angle trace. Inspect shaft orders, accessory circuit current and fuse heating.
- Change fuel volatility and humidity. Vary site elevation in Vehicle setup to see how air density affects drag and intake pressure.
- Recover a valid Builder draft after a reload. Export simulator service records and save practice results as JSON or print them to PDF.
- Review the [new calibration and release checks](docs/phase100.md) and [coverage of the first 90 phases](docs/coverage.md). The high-load correction is confined to a reference report. Physical-device and independent accuracy checks remain open.

## First experiment

1. In **Engine**, leave the warm V12 at 1,800 RPM. Playback starts at 0.02× so you can follow a single cycle.
2. Press **3** for a cutaway. Open the **Burn** overlay and select cylinder 1.
3. Choose **Burn** on the [combustion timeline](docs/user-guide.md#combustion-timeline) to pause at 50% burn progress. Drag across the 720° cycle to compare injection, spark, combustion and exhaust.
4. Open **Engineering data**. Compare the crank angles of peak heat release and peak cylinder pressure. Export the cylinder cycle as CSV to inspect the samples.

## Phases 81–90

Try **Projects → Builder → Sports sedan**, then **Optimize → Run search**. The simulator tests ignition timing and mixture at three speeds, lists rejected candidates and lets you copy a result back to the draft. You can also minimize stopping distance or try the diesel pickup. [Follow the experiment](docs/phase90.md#90-parameter-search).

| Workspace | What to try |
| --- | --- |
| Engine | Compare diesel pilot injection, rail pressure, turbo sizing, blower drive power and catalyst warm-up. |
| Vehicle setup | Charge a parked EV, adjust hybrid reserve or trace regenerative braking alongside ABS. |
| Vehicle | Compare rail deflection over a bump or shift a motorcycle rider's weight during a turn. |

See the [phase guide](docs/phase90.md) for the equations, CSV channels, screenshots and limits. The new models support simulation experiments. They still need independent measurements for hardware validation.

## Phases 71–80

Press **Ctrl K** to find a control. Star the ones you use most, or return to the last six through **Recent**. The [phase guide](docs/phase80.md) explains the new controls, assumptions and measured performance.

| Experiment | Starting point |
| --- | --- |
| Investigate a weak spark | **Engine setup → Transient systems**. Enable transient physics and reduce spark energy. Watch the kernel threshold and heat flux in Engineering data. |
| Trace fluid loss | Set an oil or coolant leak, select **Lubrication** or **Cooling** and check the lost volume. |
| Repair a failed timing drive | Choose a four-stroke piston engine. Set **Timing chain damage** to 100% and run it. Inspect the fault in Monitor and replace the timing drive in Workshop. |
| Listen to tyre slip or gear engagement | Open **Monitor → Sound mix** in Vehicle and enable sound. |
| Compare predictions with published data | Open **Projects → Validation** and select the EPA Toyota dynamometer or Camry road-load reference. |

![Dynamometer comparison with errors at independent check speeds](docs/dyno-reference.png)

The [validation results](docs/phase80.md#79-reference-comparisons) show substantial torque errors at high speed. The model is suitable for exploring mechanisms and sensitivities. Physical service, safety and design decisions require independent measurements.

## Projects and vehicle dynamics

Build a vehicle, investigate its signals and check the model against measurements. [Read the release guide](docs/phase70.md) for the assumptions behind each calculation.

| Try this | Where to start |
| --- | --- |
| Save a sports sedan or a motorcycle | **Projects → Builder** · choose a preset and apply it |
| Examine converter slip, shaft twist or rack force | **Vehicle setup → Dynamics → Advanced**, then **Dynamics monitor** |
| Compare crosswind and ride height | **Vehicle → Wind tunnel** · open **Wind & ground effect** |
| Practice a rebuild | **Engine → Workshop → Assembly checks** |
| Trace the boost sensor | **Projects → Diagnostics** · compare sensor and ECU pin voltages |
| Plot residuals and export an uncertainty report | **Projects → Validation** · choose an engine or road reference |

On smaller screens, search for **Projects** in Explore. Production builds support [offline reloads](docs/phase70.md#70-offline-operation) after the first successful cache installation.

![Vehicle and engine design editor](docs/projects.png)

Version 1.0.0 is the first stable release for education and comparative simulation. It uses reduced-order vehicle dynamics and training values for mechanical joints. Hardware checks and independent road testing remain open.

## Studio and transient engine controls

- **Customize the instruments.** Open the sliders beside Live Engine State to choose three inspection shortcuts. Plot cylinder pressure, oil film or fuel flow as the engine runs.
- **Try transient physics.** Under **Engine setup → Transient systems**, enable the extended solver. Change a needle ramp or sump baffle setting and inspect **Engineering data**. Choose turbocharging to observe rotor speed, pressure losses and compressor limits.
- **Inspect a parked car.** Choose **Vehicle → Vehicle setup → Doors & bonnet** with the throttle released. Open each panel independently, then switch to **Trend** to monitor the next drive.

Read the [phase 60 guide and measured results](docs/phase60.md) for the default settings, model assumptions and performance trade-offs.

![Vehicle with both doors open and the V12 visible under the raised bonnet](docs/vehicle-access.png)

## Vehicle tests and diagnostics

![Kinetic cockpit on a banked bend with a working rear-view mirror and live wheel loads](docs/cockpit.png)

- Open **Vehicle → Vehicle setup** to [calibrate a wheel or gamepad](docs/vehicle-engineering.md#controller-setup) or [profile all six cameras](docs/vehicle-engineering.md#performance-profile).
- Inspect how [wheel mass, damping and tyre response](docs/vehicle-engineering.md#tyres-and-suspension) affect contact load over a bump. Watch for unloading on a [banked crest](docs/vehicle-engineering.md#track-geometry).
- Compare [manual, automatic, dual-clutch and continuously variable transmissions](docs/vehicle.md#gearbox-and-clutch). Inspect a shift under load or follow the changing pulley radii in the CVT.
- Drive the [proving ground](docs/vehicle.md#proving-ground-and-driving-tests) or start a controlled braking or cornering test. Repeat it after changing grip, wheel alignment or anti-roll stiffness.
- Open the [two-channel oscilloscope](docs/user-guide.md#oscilloscope-and-fault-replay) to trace a fault and replay the corresponding 3D state.
- Run [Convergence](docs/analysis.md#convergence-and-energy-balance) to compare three crank-angle resolutions and check energy accounting. Use Calibration for measured torque data.

## Compare two road tests

[Run the dry and rain braking example](docs/road-tests.md#reproduce-the-braking-comparison) to save a baseline and compare distance, speed, lateral acceleration and energy. The same panel accepts [sensor recordings with units](docs/road-tests.md#sensor-validation) and reports bias, MAE and RMSE on an independent check run.

![Two simulated braking traces and their stopping distances](docs/run-comparison.png)

Try the [skidpad, slalom, coast-down and split-grip tests](docs/road-tests.md#handling-tests). For a powered run, inspect [clutch wear and driveline heat](docs/road-tests.md#driveline-durability) over repeated launches.

## Workspaces

| Workspace | What to try |
| --- | --- |
| [Engine](docs/user-guide.md#engine-experiments) | Switch between assembled, exploded and cutaway views. Trace oil circulation and introduce an adjustable external leak. |
| [Dyno](docs/analysis.md#dynamometer) | Pin a baseline torque curve, change induction and repeat the same RPM sweep. |
| [Drivetrain](docs/vehicle.md#drivetrain) | Follow clutch slip, gear reduction and torque transfer to the axle. |
| [Vehicle](docs/vehicle.md#driving) | Compare braking, steering, tyre grip and suspension travel under load. |
| [Analysis](docs/analysis.md#engineering-analysis) | Run operating maps, compare faults or [fit a torque curve with the sample CSV](docs/analysis.md#try-a-calibration-file). |

Use **Ctrl+K** or **/** to find a control. Press **F** to focus on the model. The [user guide](docs/user-guide.md) covers shortcuts, panel layouts, recordings and the full engine list.

## How the simulation works

JavaScript physics modules run in Web Workers. They calculate shaft motion, gas exchange, heat release, fluid circulation, mechanical loads and road dynamics. Three.js renders the resulting snapshots. [Architecture and data flow](docs/architecture.md) explains how the workers, controls and scenes connect.

The simulator is intended for learning and comparative experiments. Combustion uses a reduced-order thermodynamic model. The visible flame, spray and oil droplets illustrate calculated quantities. Engine presets and vehicle coefficients are illustrative. Independent measurements are needed before using predictions for design or safety decisions.

See [engine fidelity and limits](docs/engine.md), [vehicle dynamics](docs/vehicle.md#vehicle-dynamics) and [calibration evidence](docs/analysis.md#torque-calibration).

## Development

| Command | Purpose |
| --- | --- |
| `npm test` | Run the Node.js test suite. |
| `npm run test:ui` | Exercise the interface in installed Chrome or [configure Edge](docs/setup.md#browser-tests). |
| `npm run test:release` | Build the app and exercise dashboards, transient physics, panels, driving, brake service, replay, saved runs, project files, diagnostics, validation and offline reloads. |
| `npm run test:learn` | Exercise the built lessons, playback, recovery and offline workflow. Run after a build. |
| `npm run test:soak` | Integrate one simulated hour of repeated electric driving and braking. |
| `npm run build` | Generate the static app in `dist/`. |
| `npm run preview` | Serve the current build locally. |

[Release checks and browser results](docs/phase100.md#verification) · [Developer guide](docs/architecture.md) · [Documentation and phase index](docs/README.md) · [Engineering references](docs/references.md)
