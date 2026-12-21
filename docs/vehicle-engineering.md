# Vehicle engineering

[Project](../README.md) / [Documentation](README.md) / [Driving and tests](vehicle.md#driving)

New [frame load diagnostics](phase90.md#88-frame-stress-and-fatigue) and [rider controls](phase90.md#89-motorcycle-rider) are in Vehicle setup.

The [phase 80 capture](phase80.md#verification) includes a repeatable six-camera command and raw CSV.

See [advanced steering and contact](phase70.md#63-steering-and-suspension), [new routes](phase70.md#65-body-motion-and-test-routes) and [current measurements](phase70.md#verification).

Open **Vehicle**. Select a camera and a course from the dashboard. **Vehicle setup** contains the profiler, controller setup, suspension and road parameters. On small screens, **Dashboard** and **Telemetry** open the instruments separately.

## Performance profile

1. Select **Vehicle setup → Performance profile → Run profile**. Keep the window size fixed and the tab visible. Closing the tab, resizing or switching away interrupts the measurement.
2. Each camera starts a fresh default car on the proving ground at 25 m, coasting at 90 km/h in neutral. The route crosses the wet strip and reaches the ribs. The profiler uses a separate worker and a rendering scale of one pixel per CSS pixel.
3. Each run lasts four simulated seconds. The first half-second allows the camera and renderer to settle. **Cancel** stops the run. The original car, road log, camera and quality mode are restored when profiling ends. Held driving inputs are released.
4. Choose **CSV** inside the profile panel. The ordinary road CSV records the driving session separately.

**P50** and **P95** are nearest-rank percentiles of intervals between rendered frames in milliseconds. Lower values indicate shorter waits between frames. A high P95 relative to P50 suggests uneven pacing. **Draws** is the median WebGL draw count, including mirror work on refresh frames. **Hz** counts worker updates per wall-clock second. One update can contain many physics steps.

The export includes drawing-buffer dimensions, sampled frames, counts of resident geometries and textures, and the approximate JavaScript heap in MiB when the browser exposes it. Heap values can include other activity in the same browser process. These counters do not measure GPU memory. Compare repeated runs with matching viewport, browser, power mode and hardware, and keep the sample counts with the percentiles.

The profile CSV also reports valid GPU timer samples and their median and 95th percentile in milliseconds. Unsupported timers yield zero samples and empty percentiles. See the [latest camera measurements](phase60.md#verification).

### Example measurements

These [desktop](examples/profile-desktop.csv) and [phone-sized viewport](examples/profile-mobile-emulation.csv) exports come from sequential runs of the production build in headless Chrome 159.0.8154.58 on the same Windows computer. The browser windows were 1366 × 820 and 390 × 844. The drawing buffers were smaller because the app reserves space for controls. The second run emulates window size only. A physical phone comparison is still pending.

| Camera | Desktop P50 / P95 (ms) | Phone-sized P50 / P95 (ms) | Desktop median draws |
| --- | --- | --- | --- |
| Body | 18.1 / 36.3 | 18.1 / 36.3 | 84 |
| Chassis | 35.5 / 36.6 | 35.6 / 36.6 | 439 |
| Cutaway | 35.6 / 36.4 | 35.6 / 36.5 | 420 |
| Exploded | 35.5 / 36.4 | 35.5 / 36.5 | 432 |
| Chase | 18.1 / 36.4 | 18.0 / 36.1 | 84 |
| Cockpit | 35.7 / 36.3 | 18.0 / 36.1 | 89 |

All twelve samples recorded 62.5 worker updates per second. Body and Chase were the lightest exterior views in the desktop run. Chassis, Cutaway and Exploded draw internal parts. For hardware comparisons, repeat the same route on each device and retain at least three exports per device to check variability.

## Body and cockpit

Use [Doors & bonnet](phase60.md#vehicle-access) in Vehicle setup to inspect a stationary car. The solver tracks three independent hinge angles. The Body camera reveals the engine or electric enclosure when the bonnet opens.

![Instrument cluster, steering and rear view on a banked bend](cockpit.png)

Orbit in **Body** to see door seams, vents, lamps, mirrors, exhaust and underbody. Apply the brake to illuminate the rear lamps. **Cockpit** follows the vehicle. Steering, speed, selected gear, shaft speed and brake indication follow the road snapshot. Electric drive displays motor RPM. The rear-view mirror renders a 384 × 96 rear camera at up to 10 Hz on the road. The side mirrors use shaded glass.

**Wheels → Min. arch gap** reports the smallest estimated vertical distance from tyre crown to the generic 750 mm arch height. This is a vertical packaging check. It omits tyre width, steer sweep against liners, camber envelope and body contact forces. A negative reading flags possible overlap. The wheel positions still follow the solver.

## Controller setup

Use a browser that exposes the Gamepad API on localhost or HTTPS. Device support varies by driver and browser. Wheel force feedback and separate shifters are outside this input model.

1. Connect a gamepad or wheel, press a button and open **Vehicle setup → Gamepad & steering wheel → Scan**. Select the device.
2. Choose distinct steering, throttle and brake channels. Move each control and check the raw readings. A pedal can use an analogue button or a signed axis. Combined pedals on a single channel cannot provide simultaneous inputs.
3. Centre the wheel and release both pedals. Choose **Calibrate**, turn to both stops, fully press each pedal, release them, centre the wheel and choose **Finish**.
4. Adjust **Dead zone** and **Road wheel angle**. With the controls neutral, choose **Enable**. Turn left and check the steering angles in **Motion**. Use **Reverse steering** if required.

Steering is normalized separately on each side of centre. A pedal uses the direction with the greatest travel away from rest. The dead zone is removed and the remaining range rescaled. Successful calibration is stored locally by device ID when storage is available. Remapping requires calibration again. Keyboard driving, touch driving, loss of focus and disconnection release the controller. Enable it again at neutral.

The [browser test](../tests/navigation.mjs) supplies a synthetic wheel with three independent axes, exercises calibration and simultaneous inputs, then disconnects it. On physical hardware, also check the detected resting values, full travel, direction and return to zero after unplugging.

## Tyres and suspension

In **Vehicle setup → Alignment & suspension**, vary one parameter at a time. Drive over **Road bump** at the same entry speed each time. Inspect wheel loads, signed travel and the largest current absolute damper force in **Wheels**. Export the road CSV before resetting. Its nominal 10 Hz sampling can miss short peaks.

| Parameter | Default | Effect in the vehicle solver |
| --- | --- | --- |
| Unsprung mass per wheel | 42 kg | Each hub has independent vertical motion. Four wheel masses are deducted from total mass for the sprung body. |
| Tyre damping | 0.70 kN·s/m | Resists the rate of tyre deflection while in contact. Vertical load stays nonnegative. |
| Damper gain per m/s | 30% | Multiplies the base damping coefficient by `1 + 0.30 × min(3, abs(relative speed))` with speed in m/s. |
| Tyre relaxation length | 0.16 m | Delays force buildup after a slip change. Set to zero for the instantaneous law. |

The [ride solver](../src/physics/ride.js) preloads each suspension spring for its share of sprung weight. Tyre stiffness scales from 240 kN/m at 230 kPa. The wheel accelerates under contact load, suspension force and effective gravity. Anti-roll response and travel stops act through the suspension. Above 4 m/s, the fraction of previous force retained is `exp(−abs(v) × dt / length)`. The delay fades towards rest, and the combined force is bounded by the current friction circle even when contact is lost.

In the [bump regression](../tests/phases41-45.test.js), a neutral electric car enters at 12 m/s. Peak heave was approximately 18.654, 18.661 and 18.665 mm at 1, 0.5 and 0.25 ms steps. This checks numerical convergence for one case. Actual spring, tyre and damper curves still require measured data.

## Track geometry

Under **Vehicle setup → Air & road**, **Road grade** sets a longitudinal percentage, **Base crossfall** sets a transverse angle and **Corner banking** scales the course contribution. Positive crossfall raises the left edge when facing the initial direction. **Bends** adds a sinusoidal grade and up to 5° of bank at the default gain. The proving ground blends in the bank over 20 m from station 135 m.

The [course model](../src/physics/course.js) integrates grade into elevation and adds the bank slope times transverse offset. The slope tapers across the verge. Each wheel samples the surface at its world position. The rendered road samples the same function every 0.5 m. The solver treats short ribs as local contact inputs and uses the smooth surface for gravity and curvature. The button-triggered bump is an additional test input independent of the course mesh.

In **Motion**, elevation refers to the smooth surface under the vehicle reference point. Normal acceleration includes gravity projected onto the road normal and a curvature term. Crests unload the tyres and dips increase load. Turn the car around and the gravity component along its heading reverses. The dashboard grade reports the longitudinal course profile, which can differ from the slope along the vehicle heading.

The regression suite checks an 8% hill hold and release in both orientations, bank direction and crest unloading at 25 m/s. The model uses a local tangent frame, small body angles and one point of contact per wheel. It omits detailed tyre deformation, collisions, rollover and full airborne rigid-body dynamics.
