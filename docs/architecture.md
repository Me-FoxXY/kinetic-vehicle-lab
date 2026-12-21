# Architecture and development

[Project](../README.md) / [Documentation](README.md)

The [practice worker](../src/physics/practice-worker.js) owns isolated [experiments](../src/physics/practice.js). The [lesson view](../src/learn.js) displays snapshots and stored frames from that worker. The normal workers suspend their clocks while practice is open. The engine publishes at most one unacknowledged frame. See [adding a lesson](learn.md#adding-a-lesson).

The [phases 81–90 guide](phase90.md) covers the new state and experiments. The engine worker updates [fuel pressure and catalyst state](../src/physics/exhaust.js). Each vehicle owns a separate engine, [electrical state](../src/physics/traction.js) and [frame history](../src/physics/structure.js). Road snapshots supply both the articulated rider pose and the dashboard. The [optimizer](../src/physics/optimize.js) runs in the same worker entry point as validation. Closing Projects or cancelling a search terminates that worker. Each candidate uses an independent copy.

The [phase 80 guide](phase80.md) traces the new gear batches, physics calculations, validation references and profiling workflow.

The vehicle worker integrates [advanced dynamics](../src/physics/dynamics.js). The [project editor](../src/project-center.js) uses [schema validation](../src/physics/projects.js), [virtual sensor and bus payloads](../src/physics/network.js) and a separate [validation worker](../src/physics/evidence-worker.js). The [production build](../vite.config.js) hashes the bundled files and emits an offline cache worker.

The browser sends control changes to physics workers. Each worker owns its numerical state. Three.js and the instruments read snapshots of that state. For example, dragging the timeline requests a shaft angle. The engine computes each piston's position at that angle before the scene places its meshes.

```mermaid
flowchart LR
  UI[Controls] -->|configuration and commands| Bench[Engine worker]
  Bench -->|state and cycle samples| App[Browser UI]
  App -->|snapshot| Scenes[Three.js scenes]
  App -->|measurements| Data[Charts and CSV]
  App -->|seed and settings| Lab[Road and dyno worker]
  Lab -->|road snapshots and sweep points| App
  App -->|seed and study options| Study[Analysis worker]
  Study -->|progress and results| App
```

## Engine bench

[Transient physics](phase60.md#transient-systems) adds [pulse integration](../src/physics/injector.js), [sump and turbo state](../src/physics/transient.js) and cycle variation. With variation enabled, a cycle wrap also triggers a new map. The base cadence below applies with the switch off.

[main.js](../src/main.js) sends `{ type, value }` messages to [worker.js](../src/physics/worker.js). The worker owns one [EngineRun](../src/physics/runtime.js). Examples include `config` for parameter changes, `select` for the cylinder or face, `seek` for a paused shaft angle, `scale` for playback speed and `service` for workshop operations.

1. The worker targets 60 updates per second. It caps elapsed wall time at 0.1 s per update and multiplies by the requested time scale, bounded to 0.005–1. Under load, simulated time can fall behind wall time.
2. `EngineRun.advance` limits each integration step to 1 ms and at most 6° of shaft rotation at the current RPM. Governed operation holds the requested speed. Free running responds to net torque and inertia.
3. [engine.js](../src/physics/engine.js) computes angular cycle maps. The [calculation model](engine.md#choosing-fidelity) controls their sampling interval. Changes in speed or configuration can trigger a rebuild. Periodic refresh normally occurs after 0.25 simulated seconds, or 0.05 s with active ECU feedback.
4. The worker publishes `state` for ongoing playback or after a command. When `showCurve` is enabled it also sends `curve` on a change of the selected map. A stopped engine supplies an empty curve. The [cycle exporter](../src/cycle-csv.js) uses these samples.

### Run the solver without a browser

From the repository root, run this smoke test with Node.js. It advances an inline-four by 0.1 simulated seconds and prints engine RPM and whole-engine torque in N·m. The argument to `snapshot` selects cylinder 1.

```sh
node --input-type=module -e "import {EngineRun} from './src/physics/runtime.js'; const run = new EngineRun({model:'I4'}); run.advance(0.1); const s=run.snapshot(1); console.log(s.rpm,s.assembly.metrics.torque)"
```

## Road, dynamometer and analysis

[labs.js](../src/labs.js) coordinates workspace changes. A bench snapshot seeds separate calculations when leaving Engine. The [engine copy helper](../src/physics/dyno.js) carries configuration, temperatures, remaining oil, wear and damage into the new calculation.

- **Drivetrain and Vehicle** share a [road worker](../src/physics/lab-worker.js) running a [Vehicle](../src/physics/vehicle.js). The browser acknowledges road frames with `drawn`. While a frame is pending, the periodic loop continues integration and logging but holds back another frame. The trace keeps up to 6,000 samples.
- **Dyno** uses that same worker for a steady [sweep](../src/physics/dyno.js). Each `point` updates the plot. The final `done` message contains the complete series.
- **Analysis** uses an independent [worker](../src/physics/analysis-worker.js). The [panel](../src/analysis-panel.js) supplies `{ seed, options }`. The [study functions](../src/physics/analysis.js) report progress, then the worker returns a result or an error. Switching workspaces cancels a pending study.

## Road rendering

[Panel actuators](../src/physics/panels.js) live on the vehicle and advance with worker time. The body mesh reads radians from the snapshot. [Live graphs](../src/trend.js) keep at most 120 published readings per workspace and use simulation timestamps. [WebGL queries](../src/gpu-timer.js) run during camera profiles only and discard stale results on a clock disjoint or view change.

The Body, Chase and Cockpit views skip posing the concealed engine and drawing the internal gearbox. Chassis, Cutaway, Exploded and Drivetrain still use the detailed assembly. The renderer combines rigid parts of the body and rims by material while retaining separate transforms for each moving wheel and brake. Roadside posts share three instance batches. These optimizations leave road integration and recording active. The [Vehicle telemetry panel](../src/vehicle-panel.js) updates readings in place.

[Course functions](../src/physics/course.js) define the centreline, elevation, banking, surface sections and rib heights used by the tyres and [road drawing](../src/vehicle-body.js). The renderer caches strip vertices and normals until the camera vehicle enters another 12 m tile or changes course, grade or bank. Between boundaries it translates the strips and updates the vehicle pose. This avoids rebuilding the road mesh on every snapshot. Physics continues to evaluate individual tyre contact positions at integration steps.

[Transmission logic](../src/physics/transmission.js) supplies clutch, synchronizer and ratio state. CVT pitch radii are solved on snapshot publication. [The drivetrain scene](../src/road-scene.js) consumes those radii and shaft angles. [The oscilloscope](../src/scope.js) reads the same frames as the session recorder. [Validation](../src/physics/validation.js) runs inside the analysis worker and reuses the loop integration helper for the on-screen pressure–volume reading.

[Ride dynamics](../src/physics/ride.js) solves hub motion, tyre contact and force relaxation inside the road worker. [Driver input](../src/driver-input.js) maps calibrated axes and buttons to ordinary pedal and steering commands. The [cockpit](../src/cockpit.js) reads the resulting vehicle snapshot. It updates its instrument texture when a value changes and renders the mirror only in Cockpit on a visible road.

The [profiler](../src/vehicle-profile.js) suspends the active road worker and creates a temporary worker running a fixed coasting test. The frame observer samples the renderer after the main pass and includes mirror draws. Completion, cancellation and viewport changes remove the observer, terminate the temporary worker and restore the previous road session and quality mode.

## Road tests and recorded data

[Trial commands](../src/physics/course.js) change steering and pedals in the solver. The [road worker](../src/physics/lab-worker.js) accumulates scaled time into 2 ms chunks during scored tests. It records at 100 ms intervals and at completion, independently of rendering. It freezes a compact trace on a valid finish and returns it to the browser on request. A setup change that affects the simulation cancels the trial. Free driving retains the existing rolling log.

[Driveline heat](../src/physics/driveline-heat.js) accumulates work at each mechanical integration step. The [run panel](../src/run-panel.js) overlays the saved measurements and manages local storage. [Road data](../src/physics/road-data.js) defines the compact trace schema, unit conversions and time interpolation. Measured CSV data stays in memory and never drives the simulated vehicle.

## Finding the implementation

| Area | Source modules |
| --- | --- |
| Geometry, timing and shaft loads | [Layout](../src/physics/layout.js), [mechanics](../src/physics/mechanics.js), [stress](../src/physics/stress.js) |
| Air, fuel and heat release | [Gas exchange](../src/physics/exchange.js), [combustion](../src/physics/combustion.js), [flame front](../src/physics/flame-front.js), [ECU](../src/physics/ecu.js) |
| Oil, cooling and service life | [Lubrication](../src/physics/lubrication.js), [systems](../src/physics/systems.js), [durability](../src/physics/durability.js) |
| Road dynamics | [Chassis](../src/physics/chassis.js), [traction](../src/physics/traction.js), [course](../src/physics/course.js) |
| Engine rendering | [Scene](../src/scene.js), [mechanical detail](../src/engine-detail.js), [rotary](../src/rotary-scene.js), [effects](../src/process-effects.js), [circuits](../src/circuits.js) |
| Vehicle rendering | [Road scene](../src/road-scene.js), [body](../src/vehicle-body.js) |
| Interaction and performance | [Workspace](../src/workspace.js), [inspection](../src/inspection.js), [monitor](../src/monitor.js), [quality](../src/render-quality.js) |

## Adding a measurement

1. Define the physical quantity, sign convention, units and applicable engine families. Compute it in the owning physics module and expose it in a snapshot or cycle sample.
2. Add a [test](../tests) for an expected numerical relationship, including a zero or boundary case. Check both fidelity settings if they use different equations.
3. Display the value with its units. Keep unit conversions explicit and let the scene read the same quantity as the instrument. If exported, update the [data guide](analysis.md#choosing-an-export) and CSV tests.
4. Run `npm test`, `npm run test:ui` and `npm run build`. See [browser requirements](setup.md#browser-tests). Check the result in a paused cycle and during playback. Document any approximation and the range over which it was checked.
