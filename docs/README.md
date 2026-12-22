# Documentation

[Back to Kinetic Vehicle Lab](../README.md)

## Start here

| I want to… | Guide |
| --- | --- |
| Use the interactive lessons and quizzes | [Learn workspace](learn.md) |
| Check the stable v1.0.0 release and remaining gaps | [Phase 100](phase100.md) and [coverage review](coverage.md) |
| Follow a first experiment and understand the calculation | [One cylinder, two speeds](first-experiment.md) |
| Review proposed lessons, unfinished work and release checks | [Plan for phases 91–100](plan-91-100.md) |
| Compare fuel systems, charge an EV or optimize a setup | [Powertrain, dynamics and experiments](phase90.md) |
| Pin tools, test a timing failure or compare EPA readings | [Refinements and reference checks](phase80.md) |
| Build a vehicle, trace ECU signals or run a measurement check | [Vehicle dynamics and engineering projects](phase70.md) |
| Explore the studio and engine transient models | [Studio and transient systems](phase60.md) |
| Run the app on a computer or phone | [Setup and troubleshooting](setup.md) |
| Find a control, use a cutaway or save a setup | [Using the simulator](user-guide.md) |
| Compare layouts, firing orders and displacements | [Engine family table](user-guide.md#engine-families) |
| Understand calculated pressure, combustion, lubrication and component loads | [Engine model and limits](engine.md) |
| Drive a vehicle, change propulsion or inspect brakes | [Drivetrain and vehicle](vehicle.md) |
| Set up a wheel, profile cameras or study suspension response | [Vehicle engineering](vehicle-engineering.md) |
| Run handling tests, compare traces or check sensor data | [Road tests and measurements](road-tests.md) |
| Compare torque curves, run a study or read CSV units | [Dyno, analysis and data export](analysis.md) |
| Trace a reading from the physics worker to the screen | [Architecture and development](architecture.md) |
| Find background material for the models | [Engineering references](references.md) |

## Guided experiments

- **Combustion** — [pause at a firing event](user-guide.md#combustion-timeline), then compare [burn fraction and burned volume](analysis.md#interpreting-readings).
- **Oil loss** — [trace supply and return](engine.md#fluid-supply-and-return), then run an [endurance fault](engine.md#failure-sequences) on a copy of the engine.
- **Dynamometer calibration** — [import eight synthetic V12 readings](analysis.md#try-a-calibration-file) and compare fit and check errors.
- **Road testing** — [drive a course](vehicle.md#driving), then export the [wheel and road measurements](analysis.md#choosing-an-export).

[Current checks](phase100.md#verification), [phase 90 checks](phase90.md#verification), [phase 80 checks](phase80.md#verification), [phase 70 checks](phase70.md#verification), [phase 60 checks](phase60.md#verification) and [phase 50 results](roadmap.md) include the tested browsers, performance results, reproduction steps and outstanding physical checks.

## Phase index

The guides group the first 100 development phases by topic. Use this table to find a phase by number.

| Phase | Topic |
| --- | --- |
| 1 | [Engine cycle and shaft](engine.md#engine-cycle-and-shaft) |
| 2 | [Fluids, heat and faults](engine.md#fluids-heat-and-faults) |
| 3 | [Visual inspection](user-guide.md#reading-the-3d-model) |
| 4 | [Dynamometer](analysis.md#dynamometer) |
| 5 | [Drivetrain](vehicle.md#drivetrain) |
| 6 | [Vehicle dynamics](vehicle.md#vehicle-dynamics) |
| 7 | [Induction, ECU and electrical system](engine.md#induction-ecu-and-electrical-system) |
| 8 | [Chassis, tyres and brake controls](vehicle.md#chassis-tyres-and-brake-controls) |
| 9 | [Diagnostics, recording and comparison](user-guide.md#saving-and-replaying) |
| 10 | [Combustion and gas dynamics](engine.md#combustion-and-gas-dynamics) |
| 11 | [Alternative cycles](engine.md#alternative-cycles) |
| 12 | [Driving](vehicle.md#driving) |
| 13 | [Workshop](user-guide.md#inspection-and-measurement) |
| 14 | [Engineering analysis](analysis.md#engineering-analysis) |
| 15 | [Rendering and sound](user-guide.md#rendering-and-sound) |
| 16 | [Torque calibration](analysis.md#torque-calibration) |
| 17 | [Burning and exhaust estimates](engine.md#burning-and-exhaust-estimates) |
| 18 | [Fluid supply and return](engine.md#fluid-supply-and-return) |
| 19 | [Loads, shaft flex and fatigue](engine.md#loads-shaft-flex-and-fatigue) |
| 20 | [Failure sequences](engine.md#failure-sequences) |
| 21 | [Engine layouts](user-guide.md#engine-families) |
| 22 | [Hybrid and electric drive](vehicle.md#hybrid-and-electric-drive) |
| 23 | [Vehicle assembly](vehicle.md#vehicle-assembly) |
| 24 | [Virtual workshop](vehicle.md#virtual-workshop) |
| 25 | [ECU calibration](engine.md#ecu-calibration) |
| 26 | [Studio and panels](user-guide.md#workspace-controls) |
| 27 | [Mechanical detail](user-guide.md#reading-the-3d-model) |
| 28 | [Inspection and measurement](user-guide.md#inspection-and-measurement) |
| 29 | [Combustion timeline](user-guide.md#combustion-timeline) |
| 30 | [Rendering](user-guide.md#rendering-and-sound) |
| 31 | [Workspace controls](user-guide.md#workspace-controls) |
| 32 | [Engine detail](user-guide.md#reading-the-3d-model) |
| 33 | [Combustion regions](engine.md#combustion-regions) |
| 34 | [Fluids and heat](engine.md#fluids-and-heat) |
| 35 | [Loaded geometry and valve dynamics](engine.md#loaded-geometry-and-valve-dynamics) |
| 36 | [Gearbox and clutch](vehicle.md#gearbox-and-clutch) |
| 37 | [Tyre load and roll control](vehicle.md#tyre-load-and-roll-control) |
| 38 | [Proving ground and driving tests](vehicle.md#proving-ground-and-driving-tests) |
| 39 | [Oscilloscope and fault replay](user-guide.md#oscilloscope-and-fault-replay) |
| 40 | [Convergence and energy balance](analysis.md#convergence-and-energy-balance) and [rendering optimization](architecture.md#road-rendering) |
| 41 | [Vehicle performance profiling](vehicle-engineering.md#performance-profile) |
| 42 | [Body and cockpit](vehicle-engineering.md#body-and-cockpit) |
| 43 | [Gamepad and steering wheel](vehicle-engineering.md#controller-setup) |
| 44 | [Tyres and suspension](vehicle-engineering.md#tyres-and-suspension) |
| 45 | [Elevation, bank and contact geometry](vehicle-engineering.md#track-geometry) |
| 46 | [Handling tests](road-tests.md#handling-tests) |
| 47 | [Saved runs and comparison](road-tests.md#saved-runs) |
| 48 | [Driveline durability](road-tests.md#driveline-durability) |
| 49 | [Sensor validation](road-tests.md#sensor-validation) |
| 50 | [Release checks and browser results](roadmap.md) |
| 51 | [Custom dashboards](phase60.md#custom-dashboards) |
| 52 | [Materials and lighting](phase60.md#materials-and-lighting) |
| 53 | [Engine detail](phase60.md#engine-detail) |
| 54 | [Vehicle access](phase60.md#vehicle-access) |
| 55 | [Rendering and profiling](phase60.md#rendering-and-profiling) |
| 56 | [Combustion phasing](phase60.md#combustion-phasing) |
| 57 | [Fuel delivery](phase60.md#fuel-delivery) |
| 58 | [Oil supply under acceleration](phase60.md#oil-supply-under-acceleration) |
| 59 | [Cooling and hot spots](phase60.md#cooling-and-hot-spots) |
| 60 | [Turbo dynamics](phase60.md#turbo-dynamics) |
| 61 | [Gearbox and converter](phase70.md#61-gearbox-and-converter) |
| 62 | [Tyres and water](phase70.md#62-tyres-and-water) |
| 63 | [Steering and suspension](phase70.md#63-steering-and-suspension) |
| 64 | [Aerodynamics](phase70.md#64-aerodynamics) |
| 65 | [Body motion and test routes](phase70.md#65-body-motion-and-test-routes) |
| 66 | [Precision assembly](phase70.md#66-precision-assembly) |
| 67 | [Vehicle builder](phase70.md#67-projects-and-vehicle-builder) |
| 68 | [ECU and simulated CAN](phase70.md#68-ecu-wiring-and-diagnostics) |
| 69 | [Measurement and validation](phase70.md#69-measurement-and-validation) |
| 70 | [Offline operation and release checks](phase70.md#70-offline-operation) |
| 71 | [Rendering performance](phase80.md#71-rendering-performance) |
| 72 | [Explore and shortcuts](phase80.md#72-explore-and-shortcuts) |
| 73 | [Engine detail](phase80.md#73-engine-detail) |
| 74 | [Body and chassis](phase80.md#74-body-and-chassis) |
| 75 | [Fluid displays](phase80.md#75-fluid-displays) |
| 76 | [Transient combustion](phase80.md#76-transient-combustion) |
| 77 | [Timing drive failure](phase80.md#77-timing-drive-failure) |
| 78 | [Road sound](phase80.md#78-road-sound) |
| 79 | [Reference comparisons](phase80.md#79-reference-comparisons) |
| 80 | [Release checks](phase80.md#80-release-checks) |
| 81 | [Diesel injection](phase90.md#81-diesel-injection) |
| 82 | [Motor torque and heat](phase90.md#82-motor-torque-and-heat) |
| 83 | [Battery and charging](phase90.md#83-battery-and-charging) |
| 84 | [Hybrid power split](phase90.md#84-hybrid-power-split) |
| 85 | [Forced induction](phase90.md#85-forced-induction) |
| 86 | [Exhaust catalyst](phase90.md#86-exhaust-catalyst) |
| 87 | [Braking and stability](phase90.md#87-braking-and-stability) |
| 88 | [Frame stress and fatigue](phase90.md#88-frame-stress-and-fatigue) |
| 89 | [Motorcycle rider](phase90.md#89-motorcycle-rider) |
| 90 | [Parameter search](phase90.md#90-parameter-search) |
| 91 | [High-load calibration](phase100.md#91-high-load-calibration) |
| 92 | [Mixture preparation](phase100.md#92-mixture-preparation) |
| 93 | [Electrical and thermal faults](phase100.md#93-electrical-and-thermal-faults) |
| 94 | [Inspection and comparison](phase100.md#94-inspection-and-comparison) |
| 95 | [Environment and handling](phase100.md#95-environment-and-handling) |
| 96 | [Interactive lessons](phase100.md#96-interactive-lessons) |
| 97 | [Workshop and recovery](phase100.md#97-workshop-and-recovery) |
| 98 | [Reports and vibration](phase100.md#98-reports-and-vibration) |
| 99 | [Performance and endurance](phase100.md#99-performance-and-endurance) |
| 100 | [Release decision](phase100.md#100-release-decision) |
