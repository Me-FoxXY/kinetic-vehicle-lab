# Studio and transient systems

[Project](../README.md) / [Phase index](README.md#phase-index) / [Contributing](../CONTRIBUTING.md)

**v0.2.0 · Phases 51–60** adds configurable live graphs, service access to a parked car and an optional transient powertrain model. Start in [Engine](#transient-systems) to compare two setups, or jump to the [camera measurements](#verification).

## Custom dashboards

In **Engine**, select **Engineering** in the left panel. Open the sliders beside **Live Engine State** to assign three inspection shortcuts, toggle instruments or switch to compact spacing. **Restore defaults** restores the shortcut assignments and instrument visibility. **Beginner** keeps the guided view and hides the trend. Use the grip to reposition panels on a desktop, or collapse a panel with its minus button. **Ctrl+K** searches tools and settings.

Choose the signal above a graph. The top right value is the latest sample. The lower corners show the observed range and the duration in simulated seconds. The trace auto-scales to the most recent 120 UI samples. Changing signals, switching engine cylinders or moving back in simulation time starts a new trace. Signal preferences are local to this browser.

| Workspace | Available signals |
| --- | --- |
| Engine | Cylinder pressure and temperature, oil pressure, film thickness, oil loss, torque, power, fuel flow and RPM |
| Vehicle → Trend | Speed, longitudinal and lateral acceleration, braking, drag, roll, front-left suspension travel, slip and disc temperature |

At real-time playback a pressure peak can fall between two published readings. Use slow motion or the [cycle CSV](analysis.md#choosing-an-export) to measure crank-angle events. FL means front left.

## Materials and lighting

The studio uses physically based materials with different roughness and reflectivity for machined surfaces, coated journals, copper, rubber and glass. A shaded floor and cast shadows help locate parts. The reflective coating is a visual material. Read the lubrication model for oil-film thickness and pressure.

## Engine detail

Use **Cutaway**, **Exploded** and the Valvetrain overlay to inspect the head galleries, seals, washers, crossover lines and wiring where fitted. The layout, firing sequence and moving parts follow worker snapshots. These are procedural assemblies. Routing, fastener positions and passage dimensions are illustrative and vary by family. The geometric paths do not solve fluid flow.

## Vehicle access

![Both doors and the bonnet open on the stationary example car](vehicle-access.png)

1. Reset the vehicle, keep the throttle at zero and allow playback to run.
2. Open **Vehicle setup → Doors & bonnet**. Each button toggles one panel and selects Body view. The readout follows the button order.
3. Inspect the seat bolsters, wheel housings, steering, shifter and radiator. Change propulsion to Electric to see its enclosure. Use **Chassis** for the driveline and suspension.
4. Launch to command the panels shut. Reopening is unavailable while driving, running an active trial or under the brake-service lock.

The [hinge solver](../src/physics/panels.js) integrates torque, damping and inertia with travel stops at 1.06 radians for each door and 1.18 radians for the bonnet. Bonnet load includes weight and a strut. Pausing freezes movement. This model omits contact with obstacles, latch deformation and hinge wear.

## Rendering and profiling

Static components sharing a material are merged within a rigid parent. The frame and gearbox retain separate rotating assemblies. Instances share geometry for washers, springs, dampers, control arms and shafts. Each suspension link still has its own pose. Economy settings reduce spring detail and shadow refresh frequency and can hide small fittings at a distance.

The [camera profiler](vehicle-engineering.md#performance-profile) records frame intervals and worker frequency. The optional WebGL 2 timer keeps up to five queries outstanding. It discards results from other views and invalid clock intervals. The CSV reports `gpu_samples`, `gpu_p50_ms` and `gpu_p95_ms`. Absent timing support gives empty percentiles. GPU time covers issued render work, including any mirror refresh. It excludes other work such as worker calculations, DOM updates and waiting for presentation.

## Transient systems

**Engine setup → Transient systems → Enable transient physics** switches the solver to Engineering. The default is off so earlier calibration examples remain reproducible. Switching to Educational disables it. The workspace selector changes panel layout independently of the solver.

For a controlled comparison leave the warm V12 at 1,800 RPM, enable the extension, set cycle variation to zero and save a baseline cycle CSV. Keep RPM, throttle, fuel, initial temperatures and cylinder selection fixed for the second run. Change one input at a time and compare the same events. Reinitialize the engine before comparing warm-up or rotor spin-up runs.

### Combustion phasing

The spark-ignition model combines two Wiebe burn histories. The wall contribution follows the core by the smaller of 18% of burn duration and 0.55 ms and burns over 1.18 times the core duration. Both contribute to one heat-release history in the existing shared-pressure energy calculation. The fresh gas, burned core and wall layer retain separate temperatures. Diesel retains pilot, main and post-injection combustion with compression ignition.

Cycle variation perturbs charge motion and combustion phasing reproducibly using two bounded sine components indexed by cycle count. Its default amplitude is 4%. The variation is shared by the cycle map. Independent stochastic cylinder turbulence, flame chemistry and three-dimensional gas flow are outside this model.

### Fuel delivery

Compare the default **Needle ramp** of 0.24 ms with a longer ramp at high RPM. Observe needle lift, effective pressure and spray reach in **Engineering data**. The injector integrates triangular or trapezoidal pulses within the available time. Delivery can fall short at saturation. Pressure droop scales with requested shot mass and recovers between shots with a 3 ms time constant. The rail deficit resets for the next train.

The [injector model](../src/physics/injector.js) integrates evaporation along each ramp for airborne fuel and wall film. Estimated free spray penetration uses pressure-derived exit velocity and a decaying jet speed. It does not resolve individual droplet collisions. The cycle CSV appends `needle_fraction`, `injector_delta_bar` and `spray_reach_m`. Use transient mode for these diagnostics.

### Oil supply under acceleration

Select **Oil pressure** on the engine trend. Compare a positive **Bench acceleration** step with low and high **Sump baffling** at the same reduced oil inventory. A damped two-axis free-surface model shifts local oil depth at the pickup. Baffling reduces excursion and increases damping. Low head can admit air, reduce pressure and degrade the bearing film.

Vehicle acceleration replaces bench acceleration when coupled to a car. Splash and return redistribute oil internally. **Oil leak** sets the external fault area and removes inventory. Track escaped oil separately from consumption and inventory error. This approximation uses one pickup and a simplified pan.

### Cooling and hot spots

Set **Bench airflow** to zero, observe coolant temperature near the **Fan switch** threshold, then repeat with airflow. Vehicle speed supplies the air input on the road. The radiator combines fan and ram airflow with coolant capacity rate and thermostat flow. The fan switches on at 96 °C by default and off 4 °C below that setting, with a 0.4 s response time.

A local bridge node receives 8% of wall heat diverted from the head allocation. Its heat capacity is 430 J/K and its conductance to the head is 14 W/K. This lumped temperature estimates local heating and its effect on ignition. It cannot identify a physical crack location.

### Turbo dynamics

Select turbo induction and step the throttle. Compare two **Turbo inertia** values using the same initial state and boost target. Watch rotor RPM, compressor efficiency, pressure loss and map margin. The [turbo model](../src/physics/transient.js) interpolates normalized speed lines against corrected flow. A margin below zero indicates surge risk. Values above one indicate choke.

The rotor stores kinetic energy `E = Iω²/2`. Pulsed turbine input adds energy while compressor load, bypass and drag remove it. The default inertia is 18 × 10⁻⁶ kg·m² and the model clips shaft speed at 170,000 RPM. Wastegate feedback reduces turbine input as boost approaches demand. Intercooler pressure loss scales with corrected flow squared and is bounded by available boost. Steady calculations solve for shaft power balance.

The map and equal-spacing exhaust pulse approximation are illustrative. A limit flag does not simulate reverse-flow oscillations. No manufacturer compressor map, calibrated turbine bench or independent vehicle test was used for this release.

## Verification

The integrated build passed 188 Node tests, the Chrome navigation suite and the production Chrome workflow locally. [Transient tests](../tests/transient.test.js) check mass and energy closure across 21 engine presets, burn rate, injector saturation, reproducibility, oil inventory, road coupling, cooling and shaft balance. [Studio tests](../tests/studio60.test.js) check panel stops, actuator interlocks, mesh poses and GPU query handling. [Production checks](../tests/release.mjs) cover both trends, shortcut selection, transient telemetry and bonnet operation alongside the [existing driving and comparison workflow](roadmap.md#regression-commands).

### Camera profile

The following local run used headless Chrome 159.0.8154.58 on Windows, a 1366 × 820 viewport, a 1366 × 758 drawing buffer and the built-in six-camera profile. Each camera runs for four simulated seconds with a half-second warm-up. The [raw phase 60 export](examples/phase60-chrome.csv) contains frame counts and valid GPU samples. The earlier [phase 50 export](examples/phase50-chrome.csv) supplies the baseline draw counts.

| Camera | Draws at 50 | Draws at 60 | Frame P50 / P95 (ms) | GPU P50 (ms) | Worker Hz |
| --- | ---: | ---: | ---: | ---: | ---: |
| Body | 84 | 76 | 16.7 / 33.5 | 7.14 | 62.2 |
| Chassis | 439 | 327 | 33.3 / 50.1 | 11.25 | 59.3 |
| Cutaway | 420 | 308 | 33.3 / 49.9 | 7.91 | 60.6 |
| Exploded | 432 | 320 | 33.3 / 66.6 | 12.61 | 56.0 |
| Chase | 84 | 76 | 16.7 / 33.4 | 8.22 | 61.3 |
| Cockpit | 89 | 77 | 17.5 / 33.9 | 15.32 | 61.8 |

Rendering required fewer draws in every camera. A median interval of 16.7 ms corresponds to roughly 60 fps. The three detailed views remained near 30 fps. Exploded missed the 45 fps goal and its P95 rose from 50.0 to 66.6 ms. Worker frequency varied around the 60 Hz target. These figures describe one run under the profile workload. They do not establish performance with all transient settings, mobile frame rates, cold-load time or hardware-independent guarantees.

Repeat using [Performance profile](vehicle-engineering.md#performance-profile) on the intended device. The compact browser layout was exercised on desktop. A physical phone, vehicle hardware and laboratory measurements remain unverified.
