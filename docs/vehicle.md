# Drivetrain and vehicle

[Project](../README.md) / [Documentation](README.md)

See [site elevation and handling](phase100.md#95-environment-and-handling) for air density, CSV channels and controlled road comparisons.

See [body changes](phase80.md#74-body-and-chassis) and [road sound](phase80.md#78-road-sound) for the latest vehicle controls.

These sections cover the baseline model. See [Advanced dynamics](phase70.md#61-gearbox-and-converter) for converter behaviour, wheel loads, steering response, wind and test routes.

The two road workspaces share a vehicle. Switching between them keeps the current run. **Engine** and **Dyno** use a separate bench. Start with a [dyno sweep](analysis.md#dynamometer) if you want to compare engine output before launching.

[Drivetrain](#drivetrain) · [Gearbox](#gearbox-and-clutch) · [Tyre load](#tyre-load-and-roll-control) · [Test runs](#proving-ground-and-driving-tests) · [Driving](#driving) · [Vehicle dynamics](#vehicle-dynamics) · [Chassis, tyres and brake controls](#chassis-tyres-and-brake-controls) · [Hybrid and electric drive](#hybrid-and-electric-drive) · [Vehicle assembly](#vehicle-assembly) · [Virtual workshop](#virtual-workshop)

## Drivetrain

**Drivetrain** and **Vehicle** use the same simulation. Opening either starts an independent copy of the configured engine at its idle target with the car stationary. Returning to Engine or Dyno suspends the road test. After changing the engine setup, select **Reset test** to load the changes and clear the road history. **Restore vehicle defaults** also resets chassis and transmission settings.

- **Launch** commands 70% throttle with the brakes released. The default six-speed automatic manages shifts and clutch take-up. Select R, N or a forward gear for manual shifting. Disable **Auto clutch** to control engagement from 0% open to 100% closed. A high gear at low speed can stall the engine. Select neutral or disengage the clutch before restarting.
- **Vehicle setup** exposes individual ratios, final drive, transmission efficiency and clutch capacity. The selected forward gear pair is highlighted in amber. The steering and brake controls remain live in both views.
- Each engine integration step predicts engine and driven wheel speeds. A bounded clutch impulse closes the speed difference when possible and slips above the torque limit. The reaction loads the crank. Transmission efficiency applies in the direction of power flow. At zero limited-slip setting each axle shares torque equally between its wheels. A fuel cut at 5,800 RPM resumes below 5,500 RPM. Gear changes, the starter and assisted clutch use simplified controls.

## Gearbox and clutch

![Drivetrain view with the CVT belt and calculated pulley radii at 52.6 km/h](cvt.png)

Open **Drivetrain → Vehicle setup → Gearbox**. Use **Transmission** for clutch, synchronizer and CVT settings. The dock’s **Gear** selector lets you request a specific gear or return to automatic shifting. The electric powertrain bypasses the combustion gearbox.

| Gearbox | Behaviour to observe |
| --- | --- |
| Manual | Choose a gear. Turn off **Auto clutch** to control engagement directly. |
| Automatic | A six-speed controller checks driven and road speeds before upshifting or downshifting. It uses a friction clutch for launch. |
| DCT | During odd/even changes the outgoing clutch carries load while the next input shaft synchronizes. The two torque limits cross over during the final 0.16 s. Watch **Outgoing clutch** at 0.05×. |
| CVT | The ratio moves towards the target engine speed at up to 2.5 ratio units per second. First and sixth gear settings bound the ratio. The two pitch radii follow the ratio and a constant 0.8 m belt length at 174 mm shaft spacing. |

The synchronizer matches a 0.015 kg·m² equivalent inertia against vehicle speed. Engagement requires less than 20 RPM mismatch and an input speed within the engagement window. For a fault demonstration, start a fresh manual test, set **Synchronizer torque** to zero, launch in first and request second while moving. A mismatch lasting 1.2 s trips **TR01** and interrupts engine torque. Restore synchronizer torque and **Reset test** before repeating.

Clutch slip power heats a shared 4,200 J/K thermal mass. Cooling depends on speed and the **Clutch cooling** multiplier. **Initial clutch wear** reduces available torque. [Slip work, wear and cooling](road-tests.md#driveline-durability) evolve during the drive. Fade begins above 220 °C (**TR02**). Reaching 380 °C trips a latched overheat fault (**TR01**). A test reset replaces the assembly. These illustrative thresholds describe the simulation only.

The model approximates synchronizer work against a prescribed output speed. It omits torque-converter fluid dynamics, CVT belt slip and separate clutch-pack temperatures. The DCT shares the schematic gear layout. Amber marks active gear pairs. The CVT view shows effective belt radii and tangent spans.

## Driving

![Vehicle dashboard with axle load distribution and tyre telemetry](vehicle.png)

[View the mobile driving pad](vehicle-mobile.png) · [Cockpit, controllers and vehicle engineering](vehicle-engineering.md)

Open **Vehicle** to see the speedometer immediately. Press **Launch** or hold **Drive** on the compact controller. The needle, filled arc and digital reading use the same simulation snapshot. Speed is the magnitude of longitudinal and lateral velocity in m/s multiplied by 3.6. It stays positive in reverse and can differ from driven wheel speed under slip. The dial ends at 320 km/h. The digital value continues above that range. The amber badge shows the current gear. The separate line below the desktop dial tracks RPM.

Select a camera or course with a pointer, or open the menu with the keyboard, move with the arrow keys and press Enter. Move focus out of a dropdown before using keyboard driving controls. Browsers with customizable select support show a dark option list with a check mark. Other browsers use the system list with a styled closed control.

The desktop dashboard also shows longitudinal and lateral acceleration, grade and test results. Select **Tests** to open controlled runs. Use the right panel to change the readings without leaving the road.

| View | Measurements |
| --- | --- |
| Wheels | Contact loads, slip, suspension travel, damper force, tyre flex, minimum vertical arch clearance, front/rear load distribution, roll and peak tyre and brake temperatures |
| Motion | Elevation, bank, normal acceleration, front steering angles, yaw, pitch, roll, braking, aerodynamic forces and distance |
| Power | Gearbox, total power, axle torque and propulsion-specific engine, motor or battery readings |

On a phone or small window, hold **Drive** or **Brake** and use the arrows to steer. Brake takes priority over throttle. Releasing the control, losing pointer capture or switching away releases the input. **Sliders** opens precise pedal, gear and test controls. **Drive pad** returns to the large buttons. **Dashboard** and **Telemetry** open the two instrument panels. Completed tests display a short result while paused. The keyboard controls and pad reduce steering demand as speed rises.

Open **Vehicle**. Choose **Body** or **Chassis** to orbit. **Chase** and **Cockpit** follow the car and automatically choose a straight road when entering from the bench. **Bends** adds a sinusoidal road centreline, varying grade and reduced grip on the verge. Use **Reset test** to return to the origin. W/S accelerate and brake. A/D steer left and right. Releasing the keys centres the corresponding controls. Sliders remain available. **Vehicle setup** also toggles arrows for wheel loads (blue), drag (amber) and downforce (green). Their lengths are scaled for visibility.

The environment is an open test strip. The tyre contacts and rendered road share an [elevation and banking model](vehicle-engineering.md#track-geometry). Visual roadside markers have no collision response. The generic body follows pitch, roll and suspension height. All engines use the same adjustable vehicle mass, clutch and ratios, so small engines accelerate slowly.

## Vehicle dynamics

Use **Vehicle** to monitor wheel loads in newtons, signed slip and suspension travel in millimetres relative to static ride height. **Road bump** places a 55 mm raised cosine profile 1 m ahead along the test path. It reaches the rear axle one wheelbase later. Use slow motion to inspect the response. Positive steering turns left. **Straighten** centres the steering command.

**Brake test** closes the throttle and applies 75% braking. Distance accumulates during each brake application. The 0–100 km/h time starts with first movement after reset. The path panel shows recent world positions. **CSV** exports up to 6,000 road samples at roughly 10 Hz of simulation time with timestamps, controls, wheel data, forces and trajectory.

`src/physics/vehicle.js` integrates forward, lateral and yaw motion plus heave, roll and pitch. Ackermann angles set the front wheel directions. A combined-slip law caps tyre force at grip coefficient times normal load, with low-speed regularization and static brake holding. Independent wheel inertias respond to tyre forces, rolling resistance and brake bias. Four preloaded spring-dampers and progressive travel stops feed load transfer back into grip. Drag and downforce use air density adjusted from 1.225 kg/m³ at 20 °C and speed squared. The local road gradient and vehicle heading determine the forward and lateral components of gravity. The road worker advances independently of drawing and skips redundant snapshots when the browser is busy.

The defaults describe a generic 1,580 kg rear-wheel-drive chassis. Ratios are continuous engineering inputs. Tooth counts, reverse gearing and frame attachments are schematic. The model excludes gearbox and driveshaft compliance, distributed contact-patch deformation, impacts and rollover. High-speed rotation may alias. The illustrated chassis and computed performance have no manufacturer calibration.

## Chassis, tyres and brake controls

Under **Vehicle setup**, choose front, rear or all-wheel drive. Adjust front torque share in AWD and limited-slip strength per axle. The latter resists wheel-speed differences with a bounded torque. Compare dry asphalt with rain or ice using the same starting speed and brake demand.

- Front-view suspension geometry approximates upper and lower wishbone arcs or a MacPherson front strut. Toe, caster, camber, roll and compression change wheel angles. Load and inflation affect deflection and rolling radius.
- Per-wheel slip work and rolling losses heat tyres. An ideal-gas approximation updates gauge pressure. Wear accumulates with sliding work. Brake torque and wheel speed heat each disc, with progressive fade above 350 °C. Airflow cools the tyres and discs, including after stopping.
- Optional ABS modulates wheel braking using slip. Traction control reduces clutch torque capacity. Stability control uses yaw-rate error and sideslip to brake one wheel on two-track vehicles. See [braking and stability](phase90.md#87-braking-and-stability). These simplified feedback controllers and empirical grip multipliers model tendencies only. Weather changes available grip without simulating water flow.

## Tyre load and roll control

- Under **Alignment & suspension**, change front and rear anti-roll rates independently. Each bar applies equal and opposite forces proportional to the difference in left and right travel before contact loads are limited to zero. Increasing front stiffness shifts more lateral load transfer to the front axle. **Bump toe per 50 mm** adds a signed toe change with spring travel.
- Under **Tyre & differential setup**, load sensitivity applies a bounded multiplier `(wheel load / 4000 N)^(-sensitivity / 100)` to the grip coefficient. Zero gives load-independent friction. The existing temperature, pressure, slip, camber, surface and weather terms still apply.
- **Torque-sensitive locking** adds a percentage of the previous step’s absolute nominal wheel drive torque to **LSD transfer limit**. Opposite torques resist relative wheel rotation without adding net axle torque. Set both to zero for an open differential.

## Proving ground and driving tests

In **Vehicle**, choose **Chase** and **Test track** (called **Proving ground** in Vehicle setup), then **Launch**. The path preview colours the wet section blue and the ripples brown. The horizontal station is measured along the initial world axis.

| Station | Surface and geometry |
| --- | --- |
| 0–42 m | Straight launch area |
| 42–90 m | Wet strip. Each contact uses at least rain-level grip reduction. |
| 99–129 m | Raised cosine ribs, 18 mm high at 3 m spacing |
| From 95 m | A varying grade of up to ±5 percentage points adds to the configured grade. Bends and a gradual banking transition begin at 135 m. |

For a repeatable comparison, open **Tests** or **Vehicle setup → Driving tests**. All six tests start a fresh vehicle in neutral with matching wheel speed and clear the previous road log. Export **CSV** before repeating. Choose the **Bench** course and zero grade to isolate changes in grip.

1. Set **Entry speed** to 80 km/h, choose dry asphalt and enable ABS. Select **Braking run**. It applies 85% brake until speed falls below 0.1 m/s or 30 s elapse. Repeat in rain. The default electric chassis in the regression test stops in about 31.6 m dry and 41.8 m in rain. These are simulated examples.
2. Select **Cornering run**. The course switches to the open bench. The driver requests 3° left for four seconds with no throttle. Compare peak lateral acceleration and roll with soft and stiff anti-roll bars. The car coasts, so speed decreases.
3. The worker pauses at completion. Read distance, elapsed time, peak acceleration magnitude in g and peak absolute roll. Changing the drive controls during a test cancels the scored run. **Launch** from a completed neutral trial selects first gear. **Reset test** returns to rest.

See [handling tests and run comparison](road-tests.md) for skidpad, slalom, coast-down and split-grip runs, saving a baseline and checking measured data.

The road CSV adds gearbox type, shift error, clutch and synchronizer heat, outgoing torque, transmission fault, course section, test results, roll, yaw rate and per-wheel grip, wet contact, bar force and differential bias. Brake and cornering peaks are computed at integration steps. The CSV samples are less frequent.

## Hybrid and electric drive

See [charging and health](phase90.md#83-battery-and-charging) for interlocks and energy accounting, and [hybrid power split](phase90.md#84-hybrid-power-split) for reserve controls.

Open **Vehicle → Vehicle setup → Powertrain**. Select **Hybrid** or **Electric** and adjust **Motor & battery**. Hybrid electric demand splits the pedal command, so the actual power split depends on speed, engine load, clutch slip and torque limits. Electric mode uses a fixed reduction with drive, neutral and reverse. Vehicle mass includes the chosen hardware. Editing charge, initial health or pack capacity initializes a fresh battery and energy counters.

Use **Launch** and **Brake test**. Motor and battery power are positive during propulsion. Negative battery power indicates charging. A 320–400 V open-circuit source and 75 mΩ base resistance adjusted for health and cold give terminal power I(V − IR). The model caps torque, power and current, tapers regeneration at low speed or high charge, and limits current when hot. Stored energy changes by the integral of open-circuit voltage times current. The motor, inverter and pack use illustrative losses. Friction brakes supply the remaining wheel demand. The road CSV includes signed electrical signals, recovered Wh and service dimensions.

## Vehicle assembly

In **Vehicle**, switch the camera to **Chassis**, **Cutaway** or **Exploded**. Inspect the rack and tie rods, spring travel, brakes, steering angles, differential and shafts while driving. **Drivetrain** focuses on gearbox internals. The differential carrier follows the mean wheel speed on its axle. Gear rotation follows the selected ratios. Exploded spacing, tooth profiles, shaft routing and component envelopes are schematic. The traction pack indicates charge in 24 segments and glows green during recovery.

## Virtual workshop

Stop the vehicle. Open **Vehicle setup → Workshop · brakes** and select a corner. Remove the wheel and caliper, then measure the pads. Remove the pads to access the disc. Replace a removed component by entering its thickness and selecting **Replace**, then install in reverse order. All four corners must be complete before resuming. Reset test creates a new assembly. Friction work wears pads and discs. Disc thickness changes heat capacity. The gauge limits are illustrative simulation values. The separate engine workshop still handles engine disassembly, faults and repair.
