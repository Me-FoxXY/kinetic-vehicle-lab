# Coverage review for phases 1–90

[Release decision](phase100.md) · [Phase index](README.md) · [Original plan](plan-91-100.md)

The table links each prior phase to an implementation entry point and a relevant regression suite or inspection workflow. Coverage refers to features in the browser. A passing suite can check logic or exercise a workflow without establishing physical fidelity. Each guide explains assumptions and units. Review the exceptions first.

## Remaining work

| Area | Status and responsibility | Follow-up and acceptance evidence |
| --- | --- | --- |
| Torque at high speed | Partial · engine modelling, phases 91 and 100 | Compare an independent engine series against a frozen setup. Publish signed residuals and separate friction from pressure work. Keep the energy fit separate until then. |
| Combustion, gas exchange and emissions | Reduced-order · engine modelling, phases 92–93 | Compare pressure and burn angles to measured traces. Detailed spray, CFD, emissions certification and spatial chemistry remain outside this release. |
| Thermal, wear and electric life | Approximate · powertrain, phases 93 and 97 | Bench-check fault thresholds, temperatures and battery capacity over measured duty cycles. The service log records simulator actions only. |
| Inspection, geometry and vehicle response | Partial · dynamics, phases 94–95 | Verify physical dimensions against drawings and collect matching road, suspension and tyre data. Generic beam fatigue is a comparative indicator. |
| Physical input, sound and phones | Hardware evidence pending · interface, phases 96 and 99 | Repeat lessons on physical touch devices. Verify controller calibration, reconnection, audio levels and ECU interaction on suitable equipment. Virtual CAN is a simulated bus. |
| Projects, training and reporting | Software checks · platform, phases 96–98 | Exercise the [lesson suite](../tests/learning.mjs) and [release suite](../tests/release.mjs). Browser storage is local. Practice restores milestones from known inputs, without preserving an arbitrary playback frame. |
| Throughput and reliability | Partial · performance, phases 99–100 | Compare camera frame times on target GPUs. Repeat a continuous wall-clock browser session with heap monitoring. The accelerated EV endurance test covers solver time. |

## Traceability

| Phase | User guide | Source | Check |
| ---: | --- | --- | --- |
| 1 | [Engine cycle and shaft](engine.md#engine-cycle-and-shaft) | [engine.js](../src/physics/engine.js) | [engine](../tests/engine.test.js) |
| 2 | [Fluids, heat and faults](engine.md#fluids-heat-and-faults) | [runtime.js](../src/physics/runtime.js) | [processes](../tests/processes.test.js) |
| 3 | [Visual inspection](user-guide.md#reading-the-3d-model) | [scene.js](../src/scene.js) | [studio](../tests/studio.test.js) |
| 4 | [Dynamometer](analysis.md#dynamometer) | [dyno.js](../src/physics/dyno.js) | [vehicle](../tests/vehicle.test.js) |
| 5 | [Drivetrain](vehicle.md#drivetrain) | [vehicle.js](../src/physics/vehicle.js) | [vehicle](../tests/vehicle.test.js) |
| 6 | [Vehicle dynamics](vehicle.md#vehicle-dynamics) | [vehicle.js](../src/physics/vehicle.js) | [vehicle](../tests/vehicle.test.js) |
| 7 | [Induction, ECU and electrical system](engine.md#induction-ecu-and-electrical-system) | [systems.js](../src/physics/systems.js) | [systems](../tests/systems.test.js) |
| 8 | [Chassis, tyres and brake controls](vehicle.md#chassis-tyres-and-brake-controls) | [chassis.js](../src/physics/chassis.js) | [systems](../tests/systems.test.js) |
| 9 | [Diagnostics, recording and comparison](user-guide.md#saving-and-replaying) | [monitor.js](../src/monitor.js) | [release](../tests/release.mjs) |
| 10 | [Combustion and gas dynamics](engine.md#combustion-and-gas-dynamics) | [combustion.js](../src/physics/combustion.js) | [advanced](../tests/advanced.test.js) |
| 11 | [Alternative cycles](engine.md#alternative-cycles) | [layout.js](../src/physics/layout.js) | [extended](../tests/extended.test.js) |
| 12 | [Driving](vehicle.md#driving) | [course.js](../src/physics/course.js) | [vehicle](../tests/vehicle.test.js) |
| 13 | [Workshop](user-guide.md#inspection-and-measurement) | [workshop.js](../src/physics/workshop.js) | [platform70](../tests/platform70.test.js) |
| 14 | [Engineering analysis](analysis.md#engineering-analysis) | [analysis.js](../src/physics/analysis.js) | [analysis](../tests/analysis.test.js) |
| 15 | [Rendering and sound](user-guide.md#rendering-and-sound) | [engine-sound.js](../src/engine-sound.js) | [analysis](../tests/analysis.test.js) |
| 16 | [Torque calibration](analysis.md#torque-calibration) | [experiments.js](../src/physics/experiments.js) | [durability](../tests/durability.test.js) |
| 17 | [Burning and exhaust estimates](engine.md#burning-and-exhaust-estimates) | [combustion.js](../src/physics/combustion.js) | [durability](../tests/durability.test.js) |
| 18 | [Fluid supply and return](engine.md#fluid-supply-and-return) | [lubrication.js](../src/physics/lubrication.js) | [durability](../tests/durability.test.js) |
| 19 | [Loads, shaft flex and fatigue](engine.md#loads-shaft-flex-and-fatigue) | [stress.js](../src/physics/stress.js) | [durability](../tests/durability.test.js) |
| 20 | [Failure sequences](engine.md#failure-sequences) | [durability.js](../src/physics/durability.js) | [durability](../tests/durability.test.js) |
| 21 | [Engine layouts](user-guide.md#engine-families) | [layout.js](../src/physics/layout.js) | [phases21-25](../tests/phases21-25.test.js) |
| 22 | [Hybrid and electric drive](vehicle.md#hybrid-and-electric-drive) | [traction.js](../src/physics/traction.js) | [phases21-25](../tests/phases21-25.test.js) |
| 23 | [Vehicle assembly](vehicle.md#vehicle-assembly) | [road-scene.js](../src/road-scene.js) | [phases21-25](../tests/phases21-25.test.js) |
| 24 | [Virtual workshop](vehicle.md#virtual-workshop) | [brake-service.js](../src/physics/brake-service.js) | [phases21-25](../tests/phases21-25.test.js) |
| 25 | [ECU calibration](engine.md#ecu-calibration) | [ecu.js](../src/physics/ecu.js) | [phases21-25](../tests/phases21-25.test.js) |
| 26 | [Studio and panels](user-guide.md#workspace-controls) | [workspace.js](../src/workspace.js) | [navigation](../tests/navigation.mjs) |
| 27 | [Mechanical detail](user-guide.md#reading-the-3d-model) | [scene.js](../src/scene.js) | [studio](../tests/studio.test.js) |
| 28 | [Inspection and measurement](user-guide.md#inspection-and-measurement) | [inspection.js](../src/inspection.js) | [navigation](../tests/navigation.mjs) |
| 29 | [Combustion timeline](user-guide.md#combustion-timeline) | [studio-ui.js](../src/studio-ui.js) | [navigation](../tests/navigation.mjs) |
| 30 | [Rendering](user-guide.md#rendering-and-sound) | [render-quality.js](../src/render-quality.js) | [studio](../tests/studio.test.js) |
| 31 | [Workspace controls](user-guide.md#workspace-controls) | [navigation.js](../src/navigation.js) | [navigation](../tests/navigation.mjs) |
| 32 | [Engine detail](user-guide.md#reading-the-3d-model) | [engine-detail.js](../src/engine-detail.js) | [phases31-35](../tests/phases31-35.test.js) |
| 33 | [Combustion regions](engine.md#combustion-regions) | [combustion.js](../src/physics/combustion.js) | [phases31-35](../tests/phases31-35.test.js) |
| 34 | [Fluids and heat](engine.md#fluids-and-heat) | [lubrication.js](../src/physics/lubrication.js) | [phases31-35](../tests/phases31-35.test.js) |
| 35 | [Loaded geometry and valve dynamics](engine.md#loaded-geometry-and-valve-dynamics) | [mechanics.js](../src/physics/mechanics.js) | [phases31-35](../tests/phases31-35.test.js) |
| 36 | [Gearbox and clutch](vehicle.md#gearbox-and-clutch) | [transmission.js](../src/physics/transmission.js) | [phases36-40](../tests/phases36-40.test.js) |
| 37 | [Tyre load and roll control](vehicle.md#tyre-load-and-roll-control) | [ride.js](../src/physics/ride.js) | [phases36-40](../tests/phases36-40.test.js) |
| 38 | [Proving ground and driving tests](vehicle.md#proving-ground-and-driving-tests) | [course.js](../src/physics/course.js) | [phases36-40](../tests/phases36-40.test.js) |
| 39 | [Oscilloscope and fault replay](user-guide.md#oscilloscope-and-fault-replay) | [scope.js](../src/scope.js) | [phases36-40](../tests/phases36-40.test.js) |
| 40 | [Convergence and energy balance](analysis.md#convergence-and-energy-balance) and [rendering optimization](architecture.md#road-rendering) | [validation.js](../src/physics/validation.js) | [phases36-40](../tests/phases36-40.test.js) |
| 41 | [Vehicle performance profiling](vehicle-engineering.md#performance-profile) | [vehicle-profile.js](../src/vehicle-profile.js) | [profile](../tests/profile.mjs) |
| 42 | [Body and cockpit](vehicle-engineering.md#body-and-cockpit) | [vehicle-body.js](../src/vehicle-body.js) | [phases41-45](../tests/phases41-45.test.js) |
| 43 | [Gamepad and steering wheel](vehicle-engineering.md#controller-setup) | [driver-input.js](../src/driver-input.js) | [phases41-45](../tests/phases41-45.test.js) |
| 44 | [Tyres and suspension](vehicle-engineering.md#tyres-and-suspension) | [dynamics.js](../src/physics/dynamics.js) | [phases41-45](../tests/phases41-45.test.js) |
| 45 | [Elevation, bank and contact geometry](vehicle-engineering.md#track-geometry) | [course.js](../src/physics/course.js) | [phases41-45](../tests/phases41-45.test.js) |
| 46 | [Handling tests](road-tests.md#handling-tests) | [course.js](../src/physics/course.js) | [phases46-50](../tests/phases46-50.test.js) |
| 47 | [Saved runs and comparison](road-tests.md#saved-runs) | [run-panel.js](../src/run-panel.js) | [release](../tests/release.mjs) |
| 48 | [Driveline durability](road-tests.md#driveline-durability) | [driveline-heat.js](../src/physics/driveline-heat.js) | [phases46-50](../tests/phases46-50.test.js) |
| 49 | [Sensor validation](road-tests.md#sensor-validation) | [road-data.js](../src/physics/road-data.js) | [phases46-50](../tests/phases46-50.test.js) |
| 50 | [Release checks and browser results](roadmap.md) | [labs.js](../src/labs.js) | [release](../tests/release.mjs) |
| 51 | [Custom dashboards](phase60.md#custom-dashboards) | [workspace.js](../src/workspace.js) | [navigation](../tests/navigation.mjs) |
| 52 | [Materials and lighting](phase60.md#materials-and-lighting) | [finishes.js](../src/finishes.js) | [studio60](../tests/studio60.test.js) |
| 53 | [Engine detail](phase60.md#engine-detail) | [engine-detail.js](../src/engine-detail.js) | [studio60](../tests/studio60.test.js) |
| 54 | [Vehicle access](phase60.md#vehicle-access) | [panels.js](../src/physics/panels.js) | [release](../tests/release.mjs) |
| 55 | [Rendering and profiling](phase60.md#rendering-and-profiling) | [gpu-timer.js](../src/gpu-timer.js) | [profile](../tests/profile.mjs) |
| 56 | [Combustion phasing](phase60.md#combustion-phasing) | [combustion.js](../src/physics/combustion.js) | [transient](../tests/transient.test.js) |
| 57 | [Fuel delivery](phase60.md#fuel-delivery) | [injector.js](../src/physics/injector.js) | [transient](../tests/transient.test.js) |
| 58 | [Oil supply under acceleration](phase60.md#oil-supply-under-acceleration) | [lubrication.js](../src/physics/lubrication.js) | [transient](../tests/transient.test.js) |
| 59 | [Cooling and hot spots](phase60.md#cooling-and-hot-spots) | [engine.js](../src/physics/engine.js) | [transient](../tests/transient.test.js) |
| 60 | [Turbo dynamics](phase60.md#turbo-dynamics) | [transient.js](../src/physics/transient.js) | [transient](../tests/transient.test.js) |
| 61 | [Gearbox and converter](phase70.md#61-gearbox-and-converter) | [transmission.js](../src/physics/transmission.js) | [dynamics70](../tests/dynamics70.test.js) |
| 62 | [Tyres and water](phase70.md#62-tyres-and-water) | [dynamics.js](../src/physics/dynamics.js) | [dynamics70](../tests/dynamics70.test.js) |
| 63 | [Steering and suspension](phase70.md#63-steering-and-suspension) | [dynamics.js](../src/physics/dynamics.js) | [dynamics70](../tests/dynamics70.test.js) |
| 64 | [Aerodynamics](phase70.md#64-aerodynamics) | [dynamics.js](../src/physics/dynamics.js) | [dynamics70](../tests/dynamics70.test.js) |
| 65 | [Body motion and test routes](phase70.md#65-body-motion-and-test-routes) | [dynamics.js](../src/physics/dynamics.js) | [dynamics70](../tests/dynamics70.test.js) |
| 66 | [Precision assembly](phase70.md#66-precision-assembly) | [workshop.js](../src/physics/workshop.js) | [platform70](../tests/platform70.test.js) |
| 67 | [Vehicle builder](phase70.md#67-projects-and-vehicle-builder) | [projects.js](../src/physics/projects.js) | [platform70](../tests/platform70.test.js) |
| 68 | [ECU and simulated CAN](phase70.md#68-ecu-wiring-and-diagnostics) | [network.js](../src/physics/network.js) | [platform70](../tests/platform70.test.js) |
| 69 | [Measurement and validation](phase70.md#69-measurement-and-validation) | [evidence.js](../src/physics/evidence.js) | [platform70](../tests/platform70.test.js) |
| 70 | [Offline operation and release checks](phase70.md#70-offline-operation) | [project-center.js](../src/project-center.js) | [release](../tests/release.mjs) |
| 71 | [Rendering performance](phase80.md#71-rendering-performance) | [gear-batch.js](../src/gear-batch.js) | [studio80](../tests/studio80.test.js) |
| 72 | [Explore and shortcuts](phase80.md#72-explore-and-shortcuts) | [navigation.js](../src/navigation.js) | [navigation](../tests/navigation.mjs) |
| 73 | [Engine detail](phase80.md#73-engine-detail) | [engine-detail.js](../src/engine-detail.js) | [studio80](../tests/studio80.test.js) |
| 74 | [Body and chassis](phase80.md#74-body-and-chassis) | [vehicle-body.js](../src/vehicle-body.js) | [release](../tests/release.mjs) |
| 75 | [Fluid displays](phase80.md#75-fluid-displays) | [process-visuals.js](../src/physics/process-visuals.js) | [studio80](../tests/studio80.test.js) |
| 76 | [Transient combustion](phase80.md#76-transient-combustion) | [combustion.js](../src/physics/combustion.js) | [engineering80](../tests/engineering80.test.js) |
| 77 | [Timing drive failure](phase80.md#77-timing-drive-failure) | [durability.js](../src/physics/durability.js) | [engineering80](../tests/engineering80.test.js) |
| 78 | [Road sound](phase80.md#78-road-sound) | [engine-sound.js](../src/engine-sound.js) | [release](../tests/release.mjs) |
| 79 | [Reference comparisons](phase80.md#79-reference-comparisons) | [reference80.js](../src/physics/reference80.js) | [engineering80](../tests/engineering80.test.js) |
| 80 | [Release checks](phase80.md#80-release-checks) | [vehicle-profile.js](../src/vehicle-profile.js) | [profile](../tests/profile.mjs) |
| 81 | [Diesel injection](phase90.md#81-diesel-injection) | [exhaust.js](../src/physics/exhaust.js) | [powertrain90](../tests/powertrain90.test.js) |
| 82 | [Motor torque and heat](phase90.md#82-motor-torque-and-heat) | [traction.js](../src/physics/traction.js) | [powertrain90](../tests/powertrain90.test.js) |
| 83 | [Battery and charging](phase90.md#83-battery-and-charging) | [traction.js](../src/physics/traction.js) | [powertrain90](../tests/powertrain90.test.js) |
| 84 | [Hybrid power split](phase90.md#84-hybrid-power-split) | [traction.js](../src/physics/traction.js) | [powertrain90](../tests/powertrain90.test.js) |
| 85 | [Forced induction](phase90.md#85-forced-induction) | [systems.js](../src/physics/systems.js) | [powertrain90](../tests/powertrain90.test.js) |
| 86 | [Exhaust catalyst](phase90.md#86-exhaust-catalyst) | [exhaust.js](../src/physics/exhaust.js) | [powertrain90](../tests/powertrain90.test.js) |
| 87 | [Braking and stability](phase90.md#87-braking-and-stability) | [chassis.js](../src/physics/chassis.js) | [dynamics90](../tests/dynamics90.test.js) |
| 88 | [Frame stress and fatigue](phase90.md#88-frame-stress-and-fatigue) | [structure.js](../src/physics/structure.js) | [dynamics90](../tests/dynamics90.test.js) |
| 89 | [Motorcycle rider](phase90.md#89-motorcycle-rider) | [vehicle.js](../src/physics/vehicle.js) | [dynamics90](../tests/dynamics90.test.js) |
| 90 | [Parameter search](phase90.md#90-parameter-search) | [optimize.js](../src/physics/optimize.js) | [optimize90](../tests/optimize90.test.js) |
