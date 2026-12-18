# Vehicle dynamics and engineering projects

[Project](../README.md) / [Phase index](README.md#phase-index) / [Earlier release](phase60.md)

**v1.0.0-rc.1 · Phases 61–70**

Start with **Projects → Builder**. On narrow screens open **Explore**, search for **Projects** and select it. Choose **Sports sedan**, save a copy and apply the design. Open **Vehicle → Vehicle setup → Dynamics monitor**. Launch, change steering and brake while watching the wheel loads. The road CSV includes the new diagnostic channels.

Existing setups start with **Standard** road dynamics. Choose **Advanced** in Vehicle setup for the new calculations. The new vehicle presets and environment selections enable Advanced automatically. The [engine transient option](phase60.md#transient-systems) remains independent.

## 61 Gearbox and converter

Select **Automatic** with Advanced dynamics in a combustion or hybrid vehicle. The [transmission](../src/physics/transmission.js) uses six fixed equivalent epicyclic stages. The relation `Ns ωs + Nr ωr = (Ns + Nr) ωc` determines speeds for the sun, ring and carrier. First and second hold the ring, third holds the sun, fourth locks the set and fifth and sixth drive the carrier with the sun held. In **Drivetrain**, inspect the active stage, including relative planet spin. The six editable parallel-shaft ratios apply to the other stepped gearbox models.

The converter model uses speed-dependent pump torque, diminishing stall multiplication, lock-up assistance and a 0.14 kg·m² turbine. Pack fill follows a first-order response. Input-referred shaft twist crosses a deadband before spring and damping torque can reach the wheels. Converter loss and damping heat the driveline. The pack slip term feeds the clutch model. Vary **Converter & clutch packs** and watch pack fill, turbine speed, torque ratio and shaft twist.

This is an equivalent-stage model. It simplifies the clutch schedule, converter flow and reflected shaft compliance. The model does not resolve a production transmission's entire compound mechanism or hydraulic valve body. The [thermal balance](road-tests.md#driveline-durability) checks the accumulated loss terms. It omits some energy stored during individual engagements.

## 62 Tyres and water

**Contact & steering** includes curve stiffness, shape, tread width, groove depth and water depth. Combined longitudinal slip and lateral slip angle drive one nonlinear response with a shared friction limit. Force relaxation uses the current load and adhesion. Existing pressure, temperature, load sensitivity and wear effects still apply.

Estimated patch area is normal force divided by inflation pressure. Dividing by width gives effective patch length. The water lift fraction compares dynamic water pressure with inflation pressure and scales it by water depth and drainage. The model caps this additional loss at 97%. Weather also reduces baseline grip. Try **Wet** with two tread depths and repeat a brake test from the same speed. Treat these as sensitivity experiments. The lift proxy cannot establish safe driving speeds.

## 63 Steering and suspension

Each corner has independent vertical motion. The solver combines suspension arcs with caster-induced fore-aft movement, compression-dependent tie-rod motion, camber and the existing toe correction. The rack has limited slew and compliance. Lateral force acting through estimated caster trail feeds back into hand torque and steering angle. Compare zero and high assistance at the same speed. The display and CSV report rack travel, steering effort and bump steer. This is an approximate linkage model with rigid links and selected geometric constraints.

## 64 Aerodynamics

**Wind tunnel** holds the vehicle's planar coordinates fixed and starts with a 100 km/h headwind. Use **Wind & ground effect** to change that speed, crosswind, wing angle, static ride height and aerodynamic balance. Enable force arrows for a visual comparison.

The model transforms wind into the body frame. Drag varies with squared longitudinal air speed, side force reacts to yawed airflow, and an effective floor gap changes the downforce coefficient within bounds. The rear wing adds load and drag. Forces and moments act on the sprung body. Front and rear drag are a fixed 55/45 allocation for display. No CFD or measured aerodynamic map is included.

## 65 Body motion and test routes

Longitudinal, lateral, vertical, roll, pitch and yaw motion share one time step with four unsprung wheel states. Tyres carry compressive loads only. The body uses finite roll geometry, simplified pitch dynamics and a contact model for the side rails and roof. **Drop 25 cm** and **Roll test** set initial conditions in the worker. Park with zero throttle, resume playback and open **Dynamics monitor** to try them. The rollover flag records passing 90° even if the car subsequently settles upright. Reset to repeat.

| Route | Experiment |
| --- | --- |
| Urban | Follow shallow bends and cross raised sections at 55 m spacing. |
| Highway | Study drag and coast-down on gently rolling concrete. |
| Mountain | Compare climbing and descending through bends with an 11% grade amplitude. |
| Circuit | Steer around a circular centreline of radius 64 m. The map shows the complete lap. |
| Off-road | Compare wheel travel over superimposed roughness on gravel. |
| Wet and Ice | Compare rain on asphalt with the low-grip ice surface. |
| Suspension rig | Vary the obstacle height. The two tracks have staggered cosine inputs. |
| Wind tunnel | Hold position and vary relative air speed and yaw. |

These are instrumented test surfaces. Roadside structures are scenery. Impact forces represent road and hull contact. There is no traffic, structural crash deformation or collision solver for buildings. Road height uses the same surface functions as the wheel model, sampled on a coarser mesh for display.

## 66 Precision assembly

1. In **Engine → Workshop → Assembly checks**, enable **Precision build** before removal. Choose **Strip engine** or remove components individually.
2. Pick a removed part. The access graph enforces the order and prevents starting with an incomplete assembly. For a full strip, start at the end of the removed list.
3. Fit a replacement if required. Inspect hot piston clearance and bearing clearance. A failed fit leaves the part removed.
4. Where a bolt group is specified, select each bolt in the displayed sequence, set the training torque and choose **Tighten bolt**. Reinstall after all steps pass. Precision mode prevents bypass through **Reassemble all**.
5. Reinstall remaining components and restart. Use a fresh engine reset to abandon a training session.

The [workshop graph](../src/physics/workshop.js) covers the simulator's catalog for all 21 engine layouts. Head, side plate, connecting rod, flywheel, cam cover and sump have simplified joint groups. The exercise accepts ±5% of the displayed training torque, a minimum 15 µm piston clearance and 30–75 µm connecting rod bearing clearance. These are fictional simulator criteria. Use manufacturer procedures for actual service.

## 67 Projects and vehicle builder

![Project editor showing an engine and chassis configuration](projects.png)

The Builder opens with the selected bench engine and road settings. Pick a preset, select an engine layout and adjust geometry, induction, mass, wheelbase, track, CG height, propulsion and gearbox. The preview estimates total displacement, front static load and drag area. **Save copy** stores a separate local draft. **Apply to simulator** resets the engine and road setup. After applying, open Vehicle to drive.

The new presets supplement the existing coupe.

| Preset | Starting configuration |
| --- | --- |
| Hatchback | Inline-three, front drive |
| Sports sedan | Inline-six, rear drive |
| Supercar | V10, all-wheel drive |
| SUV | V6, all-wheel drive |
| Electric | 210 kW motor, rear drive |
| Hybrid | Inline-four and an electric motor, front drive |
| Pickup | Turbocharged inline-four diesel, all-wheel drive |
| Motorcycle | 664 cc inline-four, DCT and rear final drive |

Four-wheel vehicles share a configurable body and cockpit. Proportions, wheel positions, pickup bed, wing and physical settings vary. These are generic configurations without manufacturer CAD. The electric model uses one equivalent traction motor. An AWD split distributes its output.

![Rider-assisted motorcycle in the vehicle workspace](single-track.png)

The motorcycle has its own frame, two visible wheels, initial countersteer and a damped rider controller tracking a lean target derived from lateral acceleration. Each wheel uses two co-located half-load contacts so the existing brake, tyre and drive paths can be reused. The Wheels panel sums their loads. The four CSV corner channels retain half-contact resolution. The final drive represents a fixed chain ratio. Chain dynamics, independent rider motion, detailed gyroscopic effects and motorcycle crash dynamics are outside this approximation.

**Export JSON** creates a `kinetic/1` project. Import checks the schema, ranges, engine family, ECU maps and drivetrain selections before opening a draft. Projects preserve setup values. Pedals start released and the vehicle starts in first gear. Live wear, partial disassembly, current motion and telemetry recordings are separate. Local designs are stored per browser origin with a limit of 32. Export before changing host or port or clearing browser storage.

## 68 ECU, wiring and diagnostics

Open **Projects → Diagnostics** in Engine. Compare the four voltage probes across the virtual 5 V pressure transducer. The normal output spans 0.5–4.5 V over 0–160 kPa of boost. To study controller response, use turbo induction, ECU and closed-loop feedback.

| Fault | What to inspect |
| --- | --- |
| Signal open | Sensor output remains live and the ECU input rises to 5 V. |
| Short to ground | Sensor output and ECU pin fall to zero. |
| Supply open | Check for a missing 5 V reference before blaming the signal wire. |
| Ground resistance | A raised return voltage biases the pressure reading. |
| CAN disconnected | Requests remain visible while replies disappear. |

Invalid pin voltage triggers a circuit code and disables closed-loop boost demand. The first sampled diagnostic captures speed, time and system voltage. Select **Healthy** before clearing the freeze frame. Active faults can trigger again. Vehicle diagnostics follow the road snapshot in read-only mode.

The [virtual bus](../src/physics/network.js) illustrates Mode 01 requests and replies using IDs 7DF and 7E8, including coolant temperature, manifold pressure, RPM, speed, throttle and supply voltage. It models selected application payloads. It has no connection to physical vehicle hardware and omits bus timing, arbitration and the full protocol stack.

## 69 Measurement and validation

In **Projects → Validation**, choose a reference, run the check and open the readings table. Amber points are used for fitting and green points for checking. Each residual is the prediction minus the observation. **Export report** writes JSON containing the measurements, model results, units, fit, baseline and check statistics. The worker leaves the live simulation unchanged.

- **Engine** uses the [existing Honda GX200 reference](analysis.md#torque-calibration) with two fit points and six check speeds from the same manufacturer chart. The check RMSE is approximately 0.34 N·m. Import a CSV with `rpm,torque_Nm` and 4–40 full-load readings to fit charge scale on your current engine.
- **Vehicle** uses 50 historical measurements from [R datasets, cars](https://stat.ethz.ch/R-manual/R-devel/library/datasets/html/cars.html), originally reported by M. Ezekiel in 1930. The [numeric records](https://raw.githubusercontent.com/vincentarelbundock/Rdatasets/master/csv/datasets/cars.csv) are converted from mph and feet to km/h and metres. Import `speed_kmh,distance_m` with 6–60 rows, 5–160 km/h and positive distances up to 600 m. Include several distinct speeds among the odd rows.

The vehicle baseline runs the configured chassis in a flat, still-air, neutral brake test with the engine off. The comparison curve separately fits `distance = delay × speed + k × speed²` in SI units with non-negative delay. Odd rows fit and even rows check. The 1920s observations give about 0.856 s effective delay, 3.45 m/s² effective deceleration and 3.76 m check RMSE for that curve. Unknown conditions and the historical vehicles limit the comparison. This fit does not calibrate the simulated tyres or demonstrate modern braking accuracy.

The interval is the 2.5th to 97.5th percentile of 1,000 reproducible bootstrap resamples of the check residuals. It describes uncertainty in check RMSE conditional on these observations. Repeated speeds, reference bias and model error can affect the interpretation.

## 70 Offline operation

Build and serve with `npm run build` and `npm run preview`. Open the printed localhost address once while the server is available. When Projects shows **Offline cache active**, the production app shell, assets and workers can reload on that origin without a connection. Use localhost or HTTPS. The development server and ordinary HTTP over a LAN do not offer this offline guarantee. Close previous app tabs and reopen after deployment to allow the new worker to take control.

For verification, run `npm test`, `npm run test:ui` and `npm run test:release`. See [browser configuration](setup.md#browser-tests) and [contributor workflow](../CONTRIBUTING.md). The workflow uses a fresh project in a browser profile, checks each preset, exercises simulated wiring failures, exports a report, opens the wind tunnel, disables networking, reloads and runs the validation worker again at compact width.

## Verification

The Windows regression run passed all 203 checks in `npm test`, including the new [vehicle dynamics cases](../tests/dynamics70.test.js) and [engineering platform cases](../tests/platform70.test.js). The latter cover disassembly and rebuilding across all 21 engine layouts. The navigation suite passed with `npm run test:ui`. The [production browser checks](../tests/release.mjs) passed in Chrome 159.0.8154.113 and Edge 159.0.4402.70, including a reload with the network disabled.

### Rendering performance

The [six-camera profile](examples/phase70-chrome.csv) records a Chrome run on the proving ground with Standard dynamics, a 1366 × 820 viewport and a 1366 × 758 rendering buffer at 1×. Each camera ran for about four simulated seconds. Frame intervals include browser scheduling. Worker frequency measures simulation updates separately.

| View | Median frame (ms) | P95 frame (ms) | Draws | Worker (Hz) |
| --- | ---: | ---: | ---: | ---: |
| Body | 33.2 | 50.5 | 77 | 62.2 |
| Chassis | 49.9 | 99.9 | 327 | 62.2 |
| Cutaway | 33.3 | 50.1 | 308 | 62.5 |
| Exploded | 33.3 | 50.1 | 320 | 62.5 |
| Chase | 16.9 | 49.9 | 77 | 62.5 |
| Cockpit | 33.3 | 66.6 | 77 | 62.2 |

Compared with the [previous run](phase60.md), median frame time rose from 16.7 to 33.2 ms in Body and from 33.3 to 49.9 ms in Chassis. Exploded remained near 30 fps, below the 45 fps target. Repeat the [profile](vehicle-engineering.md#performance-profile) on the target device and with Advanced dynamics before drawing conclusions about the cause. This single run cannot isolate the effects of system load.

### Release status

This is a release candidate. Compact-width tests ran on desktop browsers. Physical mobile devices, real ECU hardware and independent modern vehicle measurements remain unverified. The built-in references exercise the comparison workflow and cover only a small part of the operating range.
