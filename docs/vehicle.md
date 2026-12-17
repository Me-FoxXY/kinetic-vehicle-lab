# Drivetrain and vehicle

[Project](../README.md) / [Documentation](README.md)

The two road workspaces share a vehicle. Switching between them keeps the current run. **Engine** and **Dyno** use a separate bench. Start with a [dyno sweep](analysis.md#dynamometer) if you want to compare engine output before launching.

[Drivetrain](#drivetrain) · [Driving](#driving) · [Vehicle dynamics](#vehicle-dynamics) · [Chassis, tyres and brake controls](#chassis-tyres-and-brake-controls) · [Hybrid and electric drive](#hybrid-and-electric-drive) · [Vehicle assembly](#vehicle-assembly) · [Virtual workshop](#virtual-workshop)

## Drivetrain

**Drivetrain** and **Vehicle** use the same simulation. Opening either starts an independent copy of the configured engine at its idle target with the car stationary. Returning to Engine or Dyno suspends the road test. After changing the engine setup, select **Reset test** to load the changes and clear the road history. **Restore vehicle defaults** also resets chassis and transmission settings.

- **Launch** commands 70% throttle with the brakes released. The default six-speed automatic manages shifts and clutch take-up. Select R, N or a forward gear for manual shifting. Disable **Auto clutch** to control engagement from 0% open to 100% closed. A high gear at low speed can stall the engine. Select neutral or disengage the clutch before restarting.
- **Vehicle setup** exposes individual ratios, final drive, transmission efficiency and clutch capacity. The selected forward gear pair is highlighted in amber. The steering and brake controls remain live in both views.
- Each engine integration step predicts engine and driven wheel speeds. A bounded clutch impulse closes the speed difference when possible and slips above the torque limit. The reaction loads the crank. Transmission efficiency applies in the direction of power flow. At zero limited-slip setting each axle shares torque equally between its wheels. A fuel cut at 5,800 RPM resumes below 5,500 RPM. Gear changes, the starter and assisted clutch use simplified controls.

## Driving

Open **Vehicle**. Choose **Body** or **Chassis** to orbit. **Chase** and **Cockpit** follow the car and automatically choose a straight road when entering from the bench. **Bends** adds a sinusoidal road centreline, varying grade and reduced grip on the verge. Use **Reset test** to return to the origin. W/S accelerate and brake. A/D steer left and right. Releasing the keys centres the corresponding controls. Sliders remain available. **Vehicle setup** also toggles arrows for wheel loads (blue), drag (amber) and downforce (green). Their lengths are scaled for visibility.

The environment is an open test strip. Road grade affects the longitudinal force balance. The drawing uses a local tangent plane. Visual roadside markers have no collision response. The generic body follows pitch, roll and suspension height. All engines use the same adjustable vehicle mass, clutch and ratios, so small engines accelerate slowly.

## Vehicle dynamics

Use **Vehicle** to monitor wheel loads in newtons, signed slip and suspension travel in millimetres relative to static ride height. **Road bump** places a 55 mm raised cosine profile 1 m ahead along the test path. It reaches the rear axle one wheelbase later. Use slow motion to inspect the response. Positive steering turns left. **Straighten** centres the steering command.

**Brake test** closes the throttle and applies 75% braking. Distance accumulates during each brake application. The 0–100 km/h time starts with first movement after reset. The path panel shows recent world positions. **CSV** exports up to 6,000 road samples at roughly 10 Hz of simulation time with timestamps, controls, wheel data, forces and trajectory.

`src/physics/vehicle.js` integrates forward, lateral and yaw motion plus heave, roll and pitch. Ackermann angles set the front wheel directions. A combined-slip law caps tyre force at grip coefficient times normal load, with low-speed regularization and static brake holding. Independent wheel inertias respond to tyre forces, rolling resistance and brake bias. Four preloaded spring-dampers and progressive travel stops feed load transfer back into grip. Drag and downforce use air density adjusted from 1.225 kg/m³ at 20 °C and speed squared. Grade acts along the direction of the chassis. The road worker advances independently of drawing and skips redundant snapshots when the browser is busy.

The defaults describe a generic 1,580 kg rear-wheel-drive chassis. Ratios are continuous engineering inputs. Tooth counts, reverse gearing and frame attachments are schematic. The model excludes synchronizers, gearbox and driveshaft compliance, unsprung mass, contact-patch detail, impacts and rollover. High-speed rotation may alias. The illustrated chassis and computed performance have no manufacturer calibration.

## Chassis, tyres and brake controls

Under **Vehicle setup**, choose front, rear or all-wheel drive. Adjust front torque share in AWD and limited-slip strength per axle. The latter resists wheel-speed differences with a bounded torque. Compare dry asphalt with rain or ice using the same starting speed and brake demand.

- Front-view suspension geometry approximates upper and lower wishbone arcs or a MacPherson front strut. Toe, caster, camber, roll and compression change wheel angles. Load and inflation affect deflection and rolling radius.
- Per-wheel slip work and rolling losses heat tyres. An ideal-gas approximation updates gauge pressure. Wear accumulates with sliding work. Brake torque and wheel speed heat each disc, with progressive fade above 350 °C. Airflow cools the tyres and discs, including after stopping.
- Optional ABS modulates wheel braking using slip. Traction control reduces clutch torque capacity. Stability control brakes one wheel based on yaw-rate error. These simplified feedback controllers and empirical grip multipliers model tendencies only. Weather changes available grip without simulating water flow.

## Hybrid and electric drive

Open **Vehicle → Vehicle setup → Powertrain**. Select **Hybrid** or **Electric** and adjust **Motor & battery**. Hybrid electric demand splits the pedal command, so the actual power split depends on speed, engine load, clutch slip and torque limits. Electric mode uses a fixed reduction with drive, neutral and reverse. Vehicle mass includes the chosen hardware. Editing charge or pack capacity initializes a fresh battery and energy counters.

Use **Launch** and **Brake test**. Motor and battery power are positive during propulsion. Negative battery power indicates charging. A 320–400 V open-circuit source and 75 mΩ resistance give terminal power I(V − IR). The model caps torque, power and current, tapers regeneration at low speed or high charge, and limits current when hot. Stored energy changes by the integral of open-circuit voltage times current. The motor, inverter and pack use illustrative losses. Friction brakes supply the remaining wheel demand. The road CSV includes signed electrical signals, recovered Wh and service dimensions.

## Vehicle assembly

In **Vehicle**, switch the camera to **Chassis**, **Cutaway** or **Exploded**. Inspect the rack and tie rods, spring travel, brakes, steering angles, differential and shafts while driving. **Drivetrain** focuses on gearbox internals. The differential carrier follows the mean wheel speed on its axle. Gear rotation follows the selected ratios. Exploded spacing, tooth profiles, shaft routing and component envelopes are schematic. The traction pack indicates charge in 24 segments and glows green during recovery.

## Virtual workshop

Stop the vehicle. Open **Vehicle setup → Workshop · brakes** and select a corner. Remove the wheel and caliper, then measure the pads. Remove the pads to access the disc. Replace a removed component by entering its thickness and selecting **Replace**, then install in reverse order. All four corners must be complete before resuming. Reset test creates a new assembly. Friction work wears pads and discs. Disc thickness changes heat capacity. The gauge limits are illustrative simulation values. The separate engine workshop still handles engine disassembly, faults and repair.
