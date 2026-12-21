# Using the simulator

[Project](../README.md) / [Documentation](README.md)

Open **Learn** or search for it in **Explore**. The [lesson guide](learn.md) includes an end-to-end workshop exercise, replay controls and export instructions.

Try [Projects → Optimize](phase90.md#90-parameter-search), [station charging](phase90.md#83-battery-and-charging) or [rider balance](phase90.md#89-motorcycle-rider).

Visit [Explore and shortcuts](phase80.md#72-explore-and-shortcuts) for pinning and history, [Road sound](phase80.md#78-road-sound) for source selection and [Timing drive failure](phase80.md#77-timing-drive-failure) for a repair exercise.

**Projects** opens the [builder, diagnostics and validation tools](phase70.md#67-projects-and-vehicle-builder). On compact screens, find it in Explore. The [precision workshop](phase70.md#66-precision-assembly) adds joint checks and a full strip command.

Start in **Engine**. The default warm V12 runs under a speed governor at 1,800 RPM. The time scale starts at 0.02×, so one simulated second takes about 50 seconds of wall time.

[Navigation](#navigation) · [Workspace controls](#workspace-controls) · [Engine experiments](#engine-experiments) · [Combustion timeline](#combustion-timeline) · [Inspection and measurement](#inspection-and-measurement) · [Saving and replaying](#saving-and-replaying) · [Oscilloscope](#oscilloscope-and-fault-replay) · [Rendering and sound](#rendering-and-sound) · [Reading the 3D model](#reading-the-3d-model) · [Engine families](#engine-families)

## Navigation

- **Explore**, **Ctrl+K** or **/** opens a searchable list. Try **ECU calibration**, **heat release**, **spring rate** or **brake**. Select a result with the arrow keys and Enter. Choosing a parameter reveals the control without changing its value.
- **Jump to section** at the top of Engine setup, Vehicle setup and Monitor opens a specific section. Use **Esc** to close a panel.
- **Focus** or **F** clears the 3D view while retaining playback and live readings. Choose **Show panels** or press **Esc** to return.
- On smaller screens, **Views** opens assembly, camera and chart controls. **Systems** switches overlays. **Live data** opens the firing order and individual cylinder readings. In Vehicle use **Dashboard** and **Telemetry** to see road and wheel details.

| Action | Shortcut |
| --- | --- |
| Switch assembly view | `1` assembled, `2` exploded, `3` cutaway, `4` X-ray, `5` wireframe |
| Pause or resume | `Space` in Engine or a road workspace |
| Restore the hero camera | `H` in Engine |
| Drive | `W` / `S` for throttle and brake, `A` / `D` for steering, or the arrow keys |

Click the viewport before using shortcuts if a text field or selector has focus. Drag the engine to orbit and scroll to zoom.

## Workspace controls

The sliders beside **Live Engine State** open the panel editor. Change any of the three quick inspection slots, set compact spacing or hide the Engineering trend. Choose a signal above the graph. The numbers below it are the sample range and elapsed simulation time. **Vehicle → Trend** offers a separate signal selection. See [custom dashboards](phase60.md#custom-dashboards).

Use the dropdown on the left, or **Views** on a phone. **Beginner** shows a short walkthrough and fewer controls. **Engineering** restores the full instruments. **Workshop** opens the part inspector. These are interface layouts. Changing them preserves the simulation state and solver fidelity.

Drag either panel by its dotted grip on desktop. Use the minus and plus buttons to collapse or expand it. The browser remembers panel positions and collapsed states separately per layout. Instrument visibility choices apply across layouts. Use **Explore → Customize panels → Restore defaults** to reset positions. Phones use drawers to keep the engine in view. **Burn**, **Oil** and **Loads** jump to the corresponding engine overlays.

In **Engineering data**, choose a category and filter the readings by name. Try **valve**, **film**, **core** or **twist**. The cycle graph and CSV include chamber temperature and spray data.

Use the sliders icon beside **Live engine state** or search for **Customize panels**. Hide individual instruments, camera presets or the timeline, and turn on compact spacing. Preferences are saved in this browser. **Restore defaults** puts every section back. The phone system menu groups mechanical parts, gas exchange, combustion, fluids and diagnostics.

## Engine experiments

For a step-by-step comparison of injector timing, sump pickup and airflow, start with [transient systems](phase60.md#transient-systems).

1. Open **Engine setup**. **Cold soak** resets fluids, wear and temperatures at the selected ambient setting, closes the throttle, removes load and selects free running at 1×. Fault settings are retained. Press **Start** to watch cranking and idle capture. **Stop** halts the engine immediately. Restarting from governed mode selects unloaded idle at 1× and retains temperatures and wear. Free-running restarts preserve your throttle and load. **Reset** restores the warm, governed baseline at 0.02×.
2. Choose **Combustion**, select a cylinder and seek to **Injection**, **Spark**, **Burn** or **Exhaust**. Burn targets 50% progress. **Engineering data** includes pressure, temperature, burn and heat release traces, flows and an energy budget. CSV exports one cylinder cycle with SI values and crank angles in degrees. The grid can miss short pulses. Event buttons use continuous timing.
3. Under **Cylinder balance**, adjust fuel or spark or disable ignition. Changing the test cylinder moves the correction. Compare that cylinder with a neighbour and check total torque and ripple. Compare fuel consumption with the fuel supply cut and with ignition disabled.
4. Select **Lubrication** at 1× and increase **External leak area**. Inspect the spill, lost volume, gallery pressure, bearing film and friction. **Refill** adds oil up to the charge target without clearing losses or repairing damage. Compare filter obstruction with contaminated oil.
5. In **Cooling**, vary pump drive, coolant loss, thermostat opening and cooling capacity. Compare the temperature and pressure maps. Colours saturate at 250 °C and 80 bar. Numerical data retain the calculated values.
6. Choose **Workshop** or click a solid component. Isolate, remove or reinstall it, adjust the section plane or vary exploded spacing. **Reassemble all** restores removed components. Removal checks access order and stops the engine. Isolation only changes the view.

Keys 1–5 select assembled, exploded, cutaway, X-ray and wireframe views. Pause freezes physical time. Stepping and seeking change crank position without advancing temperature, wear or inventories. Slow motion scales elapsed time. Engineering rates retain physical units. Motion may alias at 1×.

## Combustion timeline

![V12 at the midpoint of combustion with calculated heat release](combustion.png)

Choose **Combustion** and select a cylinder or rotor face. On a phone open **Live data**. Drag the timeline to pause at a local cycle angle or jump to an event. Compare injected and vaporized fuel mass, burn fraction, instantaneous heat release and signed exhaust flow. The range follows the 360°, 720° or 1080° cycle. Ignition events depend on the engine family.

The piston-engine flame display uses a spherical equivalent volume clipped by the chamber roof, bore and crown. The worker computes the radius from the estimated burned volume. Colour indicates temperature and heat release. This representation includes compression ignition as an equivalent volume. It does not resolve individual diesel flame plumes. Rotary chambers use their own face fields. Blue and orange tracers represent intake and exhaust, and purple indicates flow reversal. Spray, splash and coolant tracers illustrate transport from the calculated state. Droplet sizes are exaggerated for visibility.

## Inspection and measurement

Click a solid engine component to isolate and frame it, or choose a part in **Workshop**. Its description and current data appear together. Use **Focus part** to reframe. Uncheck **Isolate part** to see the assembly. **Measure** pauses the worker. Click two visible surfaces to measure the straight-line distance in model millimetres. Drag to orbit between picks. A third point starts another measurement. Choose **Esc** to exit, then **Resume** to continue. Exploded spacing affects the ruler. Use the engineering data for actual simulation dimensions.

Choose **Workshop** or click an engine part. Select the cylinder or rotor face using the firing order buttons. **Isolate part** frames the geometry. **Remove part** checks access and lists blockers. A successful removal stops the shaft, locks start, dyno and road tests and adds a selectable entry to the removed-parts list. Install in reverse order or use **Reassemble all**. Restart from **Engine setup**. A reset or family change creates a fresh assembly.

Try removing the Wankel rotor before the side plate. Then remove the plate and rotor and try installing the plate first. On a piston engine, remove an injector, select **Worn**, choose **Fit replacement**, and reinstall. Inspect the resulting fuel correction. A replacement piston is rejected if calculated running clearance would fall below 15 µm. Replacing parts changes the associated fault or configuration values. Injector, ignition and gasket corrections share the single test-cylinder setting. Wear, mechanical clearances and timing parameters generally apply engine-wide. Reassembly keeps fitted settings. The dependency graph abstracts fasteners and access paths and is intended for this virtual model only.

## Saving and replaying

- **Engine setup → Fault injection** adds a head gasket leak at the test cylinder, bearing clearance damage, piston scuffing, radiator blockage and coolant loss. At 100% piston damage the crank seizes. Clear the fault and cold soak, or reset the engine. Ring wear, oil spills and spark faults remain in their respective control groups.
- **Monitor** shows active checks, including simulated cylinder misfire, low oil pressure, high coolant temperature and low voltage. SIM01–SIM09 identify gasket leakage, bearing damage, piston damage, coolant loss, reduced cooling, oil leaks, autoignition risk, battery discharge and a damage stop, respectively. Codes are simulator indicators with simplified thresholds. Vehicle and Drivetrain add individual tyre and disc measurements.
- **Engineering data** includes the selected cylinder’s pressure–volume loop and a whole-engine energy budget. Exhaust energy is the closing remainder. The budget includes the alternator and belt-driven compressor.
- **Monitor → Record** captures up to 30 seconds of wall time at about 10 snapshots per second. **Stop**, **Replay**, scrub or return to **Live**. Record twice in the same workspace to compare peak power and torque or road speed. Leaving a workspace or resetting the engine clears the temporary recording. Replay uses sampled states and does not archive every cycle trace. Use CSV for data analysis.
- In the Engine monitor, **Save** stores a named engine and vehicle configuration in local browser storage. **Load** starts fresh with these settings. Temperatures, fluid inventories, battery state, wear, road position and recordings are excluded. Road throttle, brake and steering are cleared. Use the same browser and local server address to access saved setups.

## Oscilloscope and fault replay

1. Open **Monitor** and use **Jump to section → Oscilloscope**. Choose two signals. Each trace shows its current value and visible minimum and maximum. The vertical scales are independent. Horizontal position represents wall time. The readout also gives simulated time.
2. Try **Oil** and **Film** during a leak, or **Speed** and **Clutch** during a launch. The live display keeps up to 100 samples. Press **Record** to capture a session. The recorder keeps up to 300 snapshots or 30 seconds, whichever comes first.
3. Red marks show a fault at the start of the recording, a code appearing or clearing, or a stop. The recorder also samples on these transitions. A recorded transmission trip or terminal engine fault (SIM09 or SIM15) ends capture automatically.
4. After capture, choose a fault entry or click a trace. The white cursor, sensor readings and 3D view use the same recorded frame. Select **Replay** to continue from that point. **Live** returns the 3D view to the current solver state. The captured trace remains available until a new recording or workspace reset.

The scope samples displayed snapshots at about 10 Hz of wall time. Fast events between snapshots may be missed. For crank-resolved combustion, open **Engineering data → Pressure–volume loop**. The chart reports the selected chamber’s integrated loop work and indicated mean effective pressure (work divided by swept volume). Export the cycle CSV for each angle sample.

## Rendering and sound

**Monitor** offers Adaptive, High detail and Performance. Adaptive changes pixel ratio after sustained slow or fast frames. Performance limits pixel density and reduces moving shadow refreshes. The renderer batches fasteners and ring-gear teeth. Closed assemblies skip concealed parts until the user opens the view, enables labels or removes a component. Rendering quality leaves physics time steps and solver fidelity unchanged.

Clearcoat, cast and brushed finishes, recessed fasteners and rod flanges distinguish parts on inspection. Flame colour and opacity use burned-zone temperature, burn fraction and heat release. Coolant and oil visuals use the existing thermal, flow and inventory models. Surface texture and flame detail are procedural. **Monitor → Sound** synthesises the active firing sequence, including missed pulses and a bank offset. Shaft speed, released power and compressor speed shape the sound at operating RPM even in slow motion. The sound is illustrative and has no calibrated sound pressure level.

Rigid meshes share draw calls within a part and cylinder. Moving assemblies and independently removable components retain their transforms. **Monitor** shows frame rate, resolution scale and draw calls. Performance mode reduces spring tessellation and shadow refresh frequency. Changing render quality leaves the worker timestep and solver fidelity unchanged.

## Reading the 3D model

The flame envelope uses calculated burned volume with a roof-centred kernel limited by crown height and bore. Gas, fuel and oil tracers show direction and activity. Circuit animation advances with calculated delivery. Metal colours represent component averages. Chamber colours represent individual pressures. These overlays use calculated quantities without resolving three-dimensional fluid flow or local stress concentrations.

The piston view exposes cut-back skirts, the hollow pin, rings and bearing bores. The head includes valve seats, drilled passages, a gasket and fasteners. The cam profile samples the nominal lift law at the cam’s half-speed phase. Spring compression follows instantaneous simulated lift. The simplified profiles, oil and cooling routes and clearances are schematic. They do not establish manufacturing tolerances, fatigue life or collision safety.

Inspect the cutaway or separate the assembly to see main bearing seats, liner shoulders, casting webs and core plugs. The piston has staggered split compression rings and two oil-control rails. The cylinder banks include return hoses, clamps, spark coil wiring and toothed cam sprockets where applicable. Dimensions, hose routing, connections and tooth profiles are illustrative.

## Engine families

Use **Engine setup → Engine family**. Each layout has a separate crank arrangement, inertia, oil fill and initial load. Most multi-cylinder layouts share an 86 mm bore and stroke. The rotary layouts use an eccentric shaft with three working faces per rotor. Changing family resets the engine and road test. Save a named setup in **Monitor** first to keep your settings.

| ID | Layout | Swept volume | Firing order or face order | Interval |
| --- | --- | ---: | --- | ---: |
| `S1` | Single cylinder | 196.1 cm³ | 1 | 720° |
| `I3` | Inline-three | 1,498.7 cm³ | 1–3–2 | 240° |
| `I4` | Inline-four | 1,998.2 cm³ | 1–3–4–2 | 180° |
| `I6` | Inline-six | 2,997.3 cm³ | 1–5–3–6–2–4 | 120° |
| `D4` | Inline-four diesel | 1,998.2 cm³ | 1–3–4–2 | 180° |
| `B4` | Boxer-four | 1,998.2 cm³ | 1–4–3–2 | 180° |
| `V6` | 60° V6, split journals | 2,997.3 cm³ | 1–4–2–5–3–6 | 120° |
| `V8` | V8 · cross-plane | 3,996.5 cm³ | 1–5–4–8–6–3–7–2 | 90° |
| `V8F` | V8 · flat-plane | 3,996.5 cm³ | 1–5–3–7–4–8–2–6 | 90° |
| `V10` | V10 | 4,995.6 cm³ | 1–6–5–10–2–7–3–8–4–9 | 72° |
| `V12` | 60° V12 (default) | 5,994.7 cm³ | 1–7–5–11–3–9–6–12–2–8–4–10 | 60° |
| `V16` | V16 | 7,992.9 cm³ | 1–9–5–13–3–11–7–15–2–10–6–14–4–12–8–16 | 45° |
| `W12` | W12 | 5,994.7 cm³ | 1–4–7–10–3–6–9–12–2–5–8–11 | 60° |
| `W16` | W16 | 7,992.9 cm³ | 1–5–9–13–4–8–12–16–2–6–10–14–3–7–11–15 | 45° |
| `A7` | Radial · 7 | 3,496.9 cm³ | 1–3–5–7–2–4–6 | 102.86° |
| `A9` | Radial · 9 | 4,496.0 cm³ | 1–3–5–7–9–2–4–6–8 | 80° |
| `T2` | Two-stroke single | 244.3 cm³ | 1 | 360° |
| `R1` | Wankel · 1 rotor | 654.7 cm³ | 1–2–3 | 360° |
| `R2` | Wankel · 2 rotors | 1,309.4 cm³ | 1–4–2–5–3–6 | 180° |
| `R3` | Wankel · 3 rotors | 1,964.1 cm³ | 1–4–7–2–5–8–3–6–9 | 120° |
| `R4` | Wankel · 4 rotors | 2,618.9 cm³ | 1–4–7–10–2–5–8–11–3–6–9–12 | 90° |

For a quick comparison, choose the inline-four, run a natural aspiration **Dyno** sweep and **Pin reference**. Return to **Engine**, switch **Induction** to **Turbo**, run the same sweep and compare torque. Use 1× time in Engine to watch boost build in Monitor. The 0.02× default slows every transient.

Choose **Engine setup → Engine family**. The shaft solver interpolates cylinder torque at fractional phase offsets. W engines use four evenly spaced banks, with split throws for the W12. Radial engines use equivalent slider-crank rods on a common pin. Articulated link-rod geometry and production-specific cam drives are omitted. Wankel modules phase their eccentric shafts by 360° divided by rotor count. Displacement counts one chamber per rotor while fuel, heat and work include every face. Rotary service actions apply to the whole stack. Presets are illustrative designs.
