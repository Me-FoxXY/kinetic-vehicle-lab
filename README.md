# Kinetic Vehicle Lab

A full-screen Three.js engine studio with 21 engine configurations, a separate SI-unit physics engine and Web Worker. The visual direction follows the recording in `raw-sample/`: dark studio, red cam covers, metallic castings, tubular headers and compact overlays. The model uses procedural, schematic geometry.

[Studio preview](docs/studio.png) · [Combustion timeline](docs/combustion.png)

## Run

On Windows, double-click **Start Simulator.cmd**. Leave the terminal open while using the simulator. Press Ctrl+C there to stop the server. The launcher installs dependencies only if Vite is missing. The project requires Node.js 22.12+ (or 20.19+).

To run manually, use the following commands in the project folder.

```sh
npm install
npm run dev
```

Open Vite's printed local URL. `npm test` verifies physics invariants. `npm run build` generates `dist/`. `npm run preview` serves it. No account, API key or backend is required. Google Fonts is optional, with system fallbacks.

## Find a tool

- **Explore**, **Ctrl K** or **/** opens a searchable list. Try **ECU calibration**, **heat release**, **spring rate** or **brake**. Select a result with the arrow keys and Enter. Choosing a parameter reveals the control without changing its value.
- **Jump to section** at the top of Engine setup, Vehicle setup and Monitor opens a specific section. Use **Esc** to close a panel.
- **Focus** or **F** clears the 3D view while retaining playback and live readings. Choose **Show panels** or press **Esc** to return.
- On smaller screens, **Views** opens assembly, camera and chart controls. **Systems** switches overlays. **Live data** opens the firing order and individual cylinder readings. In Vehicle use **Dashboard** and **Telemetry** to see road and wheel details.

## Choose a layout

Use **Engine setup → Engine family**. Each layout has a separate crank arrangement, inertia, oil fill and initial load. Most multi-cylinder layouts share an 86 mm bore and stroke. The rotary layouts use an eccentric shaft with three working faces per rotor. Changing family resets the engine and road test. Save a named setup in **Monitor** first to keep your settings.

| Layout | Displacement | Firing order | Crank interval |
| --- | --- | --- | --- |
| Single-cylinder | 196 cc | 1 | 720° |
| Inline-three | 1.5 L | 1–3–2 | 240° |
| Inline-six | 3.0 L | 1–5–3–6–2–4 | 120° |
| 90° V8 cross-plane | 4.0 L | 1–5–4–8–6–3–7–2 | 90° |
| 90° V8 flat-plane | 4.0 L | 1–5–3–7–4–8–2–6 | 90° |
| Boxer-four | 2.0 L | 1–4–3–2 | 180° |
| Inline-four diesel | 2.0 L | 1–3–4–2 | 180° |
| Two-stroke single | 244 cc | 1 | 360° |
| Wankel single rotor | 655 cc | faces 1–2–3 | 360° |
| V10 | 5.0 L | 1–6–5–10–2–7–3–8–4–9 | 72° |
| V16 | 8.0 L | 1–9–5–13–3–11–7–15–2–10–6–14–4–12–8–16 | 45° |
| W12 | 6.0 L | 1–4–7–10–3–6–9–12–2–5–8–11 | 60° |
| W16 | 8.0 L | 1–5–9–13–4–8–12–16–2–6–10–14–3–7–11–15 | 45° |
| Radial 7 | 3.5 L | 1–3–5–7–2–4–6 | 102.86° |
| Radial 9 | 4.5 L | 1–3–5–7–9–2–4–6–8 | 80° |
| Wankel 2, 3 or 4 rotors | 1.31, 1.96 or 2.62 L | first face of each rotor, then second, then third | 180°, 120° or 90° |
| Inline-four | 2.0 L | 1–3–4–2 | 180° |
| 60° V6 with split journals | 3.0 L | 1–4–2–5–3–6 | 120° |
| 60° V12 (default) | 6.0 L | 1–7–5–11–3–9–6–12–2–8–4–10 | 60° |

For a quick comparison, choose the inline-four, run a natural aspiration **Dyno** sweep and **Pin reference**. Return to **Engine**, switch **Induction** to **Turbo**, run the same sweep and compare torque. Use 1× time in Engine to watch boost build in Monitor. The 0.02× default slows every transient.

## Explore the engine

1. Open **Engine setup**. **Cold soak** resets fluids, wear and temperatures at the selected ambient setting, closes the throttle, removes load and selects free running at 1×. Fault settings are retained. Press **Start** to watch cranking and idle capture. **Stop** halts the engine immediately. Restarting from governed mode selects unloaded idle at 1× and retains temperatures and wear. Free-running restarts preserve your throttle and load. **Reset** restores the warm, governed baseline at 0.02×.
2. Choose **Combustion**, select a cylinder and seek to **Injection**, **Spark**, **Burn** or **Exhaust**. Burn targets 50% progress. **Engineering data** includes pressure, temperature, burn and heat release traces, flows and an energy budget. CSV exports one cylinder cycle with SI values and crank angles in degrees. The grid can miss short pulses. Event buttons use continuous timing.
3. Under **Cylinder balance**, adjust fuel or spark or disable ignition. Changing the test cylinder moves the correction. Compare that cylinder with a neighbour and check total torque and ripple. Global fuel cut and zero spark have distinct fuel consumption outcomes.
4. Select **Lubrication** at 1× and increase **External leak area**. Inspect the spill, lost volume, gallery pressure, bearing film and friction. **Refill** adds oil up to the charge target without clearing losses or repairing damage. Compare filter obstruction with contaminated oil.
5. In **Cooling**, vary pump drive, coolant loss, thermostat opening and cooling capacity. Compare the temperature and pressure maps. Colours saturate at 250 °C and 80 bar. Numerical data retain the calculated values.
6. Choose **Workshop** or click a solid component. Isolate, remove or reinstall it, adjust the section plane or vary exploded spacing. **Reassemble all** restores removed components. Removal checks access order and stops the engine. Isolation only changes the view.

Keys 1–5 select assembled, exploded, cutaway, X-ray and wireframe views. Pause freezes physical time. Stepping and seeking change crank position without advancing temperature, wear or inventories. Slow motion scales elapsed time. Engineering rates retain physical units. Motion may alias at 1×.

## Calculation and rendering

The Web Worker in `src/physics/worker.js` owns an `EngineRun`. Cycle, shaft, heat and inventory calculations run independently of Three.js. Snapshots drive the scene, circuits, process effects and live data.

### Phase 1 · Engine cycle and shaft

- The default V12 shares six throws. `layout.js` specifies the journals, bank angles and firing order for each layout. Slider-crank geometry determines displacement, speed, acceleration and volume. Cams rotate at half speed. Intake and exhaust advance shift the lift curves in crank degrees.
- `exchange.js` integrates reversible compressible flow through paired valve curtains with choking, a seat-area limit, reservoir pressures and a pressure-equalization limit. Positive intake adds mass and positive exhaust removes it. Open strokes split piston compression and port enthalpy changes. Engineering mode takes a warm-up pass across exhaust and intake. Residual fraction is an input.
- `combustion.js` limits port fuel by flow, rail differential and intake closure. Estimated droplet size, wall wetting and two evaporation time scales give vapor and film mass at spark. A normalized Wiebe curve distributes available heat after ignition delay. An empirical pressure, temperature and octane dependent integral triggers faster burning of 35% of the remaining charge at index 1. Burn timings are recomputed. This approximation omits acoustic pressure waves.
- `engine.js` integrates closed-charge energy, pressure and p–V work. Engineering uses 0.5° steps, temperature-dependent heat capacity, wall heat transfer and ring leakage with enthalpy. Educational uses 2° steps, constant heat capacity and adiabatic closed compression and expansion. Exhaust energy is a remainder. The model omits coupled manifold networks, inter-cycle fuel pooling, latent heat, species chemistry and dissociation.
- `assembly.js` sums extensive quantities across the phased cylinder maps. Identical cylinders reuse a solution. The selected cylinder supplies local traces. `runtime.js` integrates inertia, load, starter torque, idle feedback and a zero-mean 2° gas torque ripple. A damped roll degree of freedom represents engine mounts. Governed mode supplies ideal holding torque. Free running can stall, fail to start or trip above 6,000 RPM. Maps refresh on parameter changes, after 0.25 simulated seconds or sooner for significant speed changes. Dynamics steps are bounded by 1 ms and 6° at current speed.

### Phase 2 · Fluids, heat and faults

- `lubrication.js` balances pump delivery against filter pressure drop, relief, bearings, jets and an orifice leak. Sump and circulating volumes track return, consumption, refill and external spill. Splash is internal circulation. Supply, viscosity, clearance, aeration and contamination affect friction and estimated film margin.
- Six lumped temperatures represent wall, head, piston, bearings, coolant and oil. They share average per-cylinder heat loads. Pump speed, coolant inventory, thermostat lift, radiator effectiveness and oil jets affect heat transfer. Differential skirt and liner expansion changes running clearance.
- Accelerated age, wear and damage indices link heat, oil condition, film loss, rubbing and knock exposure to losses and leakage. A terminal fault locks restart until reset, a new cold soak or a successful replacement of the affected part. These indices cannot predict service life.

### Phase 3 · Visual inspection

The flame envelope uses calculated burned volume with a plug-centred kernel limited by crown height and bore. Gas, fuel and oil tracers show direction and activity. Circuit animation advances with calculated delivery. Metal colours represent component averages. Chamber colours represent individual pressures. The model omits resolved CFD and structural stress calculations.

### Phase 4 · Dynamometer

Open **Dyno** to run a steady-state sweep. Choose throttle, RPM limits and step size, then press **Run sweep**. Move the chart cursor or sample slider to compare torque, power, fuel rate, brake-specific fuel consumption, peak cylinder pressure and knock exposure. **Pin reference** keeps a dashed series for comparison. Adjust the engine or throttle and run another sweep. The CSV contains the current run. References live in the current page session.

`src/physics/dyno.js` copies the engine configuration, six temperatures, oil inventory, wear and damage. It evaluates each governed point without advancing physical time. The selected throttle overrides the engine throttle. Peak readings are maxima over sampled points. The CSV leaves specific consumption blank at non-positive brake power.

### Phase 5 · Drivetrain

**Drivetrain** and **Vehicle** use the same simulation. Opening either starts an independent copy of the configured engine at its idle target with the car stationary. Returning to Engine or Dyno suspends the road test. After changing the engine setup, select **Reset test** to load the changes and clear the road history. **Restore vehicle defaults** also resets chassis and transmission settings.

- **Launch** commands 70% throttle with the brakes released. The default six-speed automatic manages shifts and clutch take-up. Select R, N or a forward gear for manual shifting. Disable **Auto clutch** to control engagement from 0% open to 100% closed. A high gear at low speed can stall the engine. Select neutral or disengage the clutch before restarting.
- **Vehicle setup** exposes individual ratios, final drive, transmission efficiency and clutch capacity. The selected forward gear pair is highlighted in amber. The steering and brake controls remain live in both views.
- Each engine integration step predicts engine and driven wheel speeds. A bounded clutch impulse closes the speed difference when possible and slips above the torque limit. The reaction loads the crank. Transmission efficiency applies in the direction of power flow. At zero limited-slip setting each axle shares torque equally between its wheels. A fuel cut at 5,800 RPM resumes below 5,500 RPM. Gear changes, the starter and assisted clutch use simplified controls.

### Phase 6 · Vehicle dynamics

Use **Vehicle** to monitor wheel loads in newtons, signed slip and suspension travel in millimetres relative to static ride height. **Road bump** places a 55 mm raised cosine profile 1 m ahead along the test path. It reaches the rear axle one wheelbase later. Use slow motion to inspect the response. Positive steering turns left. **Straighten** centres the steering command.

**Brake test** closes the throttle and applies 75% braking. Distance accumulates during each brake application. The 0–100 km/h time starts with first movement after reset. The path panel shows recent world positions. **CSV** exports up to 6,000 road samples at roughly 10 Hz with timestamps, controls, wheel data, forces and trajectory.

`src/physics/vehicle.js` integrates forward, lateral and yaw motion plus heave, roll and pitch. Ackermann angles set the front wheel directions. A combined-slip law caps tyre force at grip coefficient times normal load, with low-speed regularization and static brake holding. Independent wheel inertias respond to tyre forces, rolling resistance and brake bias. Four preloaded spring-dampers and progressive travel stops feed load transfer back into grip. Drag and downforce use air density adjusted from 1.225 kg/m³ at 20 °C and speed squared. Grade acts along the direction of the chassis. The road worker advances independently of drawing and skips redundant snapshots when the browser is busy.

The defaults describe a generic 1,580 kg rear-wheel-drive chassis. Ratios are continuous engineering inputs. Tooth counts, reverse gearing and frame attachments are schematic. The model excludes synchronizers, torsional flexibility, unsprung mass, contact-patch detail, impacts and rollover. High-speed rotation may alias. The illustrated chassis and computed performance have no manufacturer calibration.

### Phase 7 · Induction, ECU and electrical system

- In **Engine setup**, choose natural aspiration, turbo or supercharger. **Boost & valve lift** sets gauge boost, bypass, intercooler effectiveness and lift. The compressor uses a pressure ratio, a constant 72% efficiency and ideal-gas temperature rise. The intercooler removes a fraction of the rise. The supercharger draws crank power. Turbo power is estimated from the exhaust energy remainder with a bypass fraction and an RPM limit. Backpressure rises with boost. First-order spool response uses 0.60 s to build and 0.24 s to decay. Dyno sweeps estimate steady boost iteratively. These are low-order approximations without measured compressor maps.
- Enable **ECU maps & variable valve lift** to interpolate spark offsets and fuel corrections at 1,000, 3,500 and 6,000 RPM. Load and speed modify intake cam advance and lift. Charge temperature and boost affect ignition advance. Boost also changes commanded enrichment. Injector capacity can limit delivered fuel.
- **Electrical system** sets load and alternator capacity. Starter demand, battery charge balance (nominal 12 V, 60 Ah), voltage and alternator shaft load share the engine time step. **Monitor → Sound off** switches on optional synthesized sound driven by RPM, firing count, heat release and boost.

### Phase 8 · Chassis, tyres and brake controls

Under **Vehicle setup**, choose front, rear or all-wheel drive. Adjust front torque share in AWD and limited-slip strength per axle. The latter resists wheel-speed differences with a bounded torque. Compare dry asphalt with rain or ice using the same starting speed and brake demand.

- Front-view suspension geometry approximates upper and lower wishbone arcs or a MacPherson front strut. Toe, caster, camber, roll and compression change wheel angles. Load and inflation affect deflection and rolling radius.
- Per-wheel slip work and rolling losses heat tyres. An ideal-gas approximation updates gauge pressure. Wear accumulates with sliding work. Brake torque and wheel speed heat each disc, with progressive fade above 350 °C. Airflow cools the tyres and discs, including after stopping.
- Optional ABS modulates wheel braking using slip. Traction control reduces clutch torque capacity. Stability control brakes one wheel based on yaw-rate error. These simplified feedback controllers and empirical grip multipliers model tendencies only. Weather changes available grip without simulating water flow.

### Phase 9 · Diagnostics, recording and comparison

- **Engine setup → Fault injection** adds a head gasket leak at the test cylinder, bearing clearance damage, piston scuffing, radiator blockage and coolant loss. At 100% piston damage the crank seizes. Clear the fault and cold soak, or reset the engine. Ring wear, oil spills and spark faults remain in their respective control groups.
- **Monitor** shows active checks, including simulated cylinder misfire, low oil pressure, high coolant temperature and low voltage. SIM01–SIM09 identify gasket leakage, bearing damage, piston damage, coolant loss, reduced cooling, oil leaks, autoignition risk, battery discharge and a damage stop, respectively. Codes are simulator indicators with simplified thresholds. Vehicle and Drivetrain add individual tyre and disc measurements.
- **Engineering data** includes the selected cylinder’s pressure–volume loop and a whole-engine energy budget. Exhaust energy is the closing remainder. The budget includes the alternator and belt-driven compressor.
- **Monitor → Record** captures up to 30 seconds of wall time at about 10 snapshots per second. **Stop**, **Replay**, scrub or return to **Live**. Record twice in the same workspace to compare peak power and torque or road speed. Leaving a workspace or resetting the engine clears the temporary recording. Replay uses sampled states and does not archive every cycle trace. Use CSV for data analysis.
- In the Engine monitor, **Save** stores a named engine and vehicle configuration in local browser storage. **Load** starts fresh with these settings. Temperatures, fluid inventories, battery state, wear, road position and recordings are excluded. Road throttle, brake and steering are cleared. Use the same browser and local server address to access saved setups.

### Phase 10 · Combustion and gas dynamics

Use **Engine setup → Fuel delivery** and **Injection & gas dynamics**. Choose one to three pulses. In **Engineering data** select burned or unburned temperature, signed intake or exhaust pressure perturbations, or pressure–volume. The cycle CSV includes the corresponding samples. The pressure waves switch applies in Engineering mode.

- The 0.5° solver separates burned and fresh mass at common pressure. It estimates fresh-gas temperature with a polytropic compression law relative to the ignition state. It solves for the mean temperature using total energy and the temperature variance correction to `u(T) = 700 T + 0.1 T²`. Burned-zone volume follows the ideal gas law. Outside combustion the curves use the bulk temperature when a zone is absent. Educational mode stays single-zone. See the [Ansys zonal model overview](https://ansyshelp.ansys.com/public/Views/Secured/corp/v251/en/chemkin_th/pgfId-1352744.html) for the physical basis. This implementation omits chemical kinetics and species transport.
- Each runner has one damped reflected wave delayed by twice the runner length divided by sound speed. The perturbation uses mass flux and acoustic impedance and is capped at ±12 kPa. There is no shared plenum wave network.
- Port and direct injection use finite windows, pressure-scaled flow and droplet and wall-film evaporation. The reference flow is specified at 3 bar for port, 25 bar for direct petrol and 320 bar for diesel. Direct injection uses representative cylinder backpressures. Diesel ignition delay depends on estimated compression temperature and cetane number. Each pulse has its own delayed heat release. See [SAE on pilot injection](https://saemobilus.sae.org/papers/effects-pilot-injection-parameters-combustion-common-rail-diesel-engines-2003-01-0700).
- Use **Hot spot before spark** to force early ignition (SIM10), independently of the existing end-gas knock integral. CO₂ is a carbon-balance estimate using 85% carbon by mass for petrol and 86% for diesel. The unreleased fuel energy gives an unburned-fuel equivalent. Neither accounts for catalyst conversion, NOx, particulate mass or detailed exhaust chemistry.
- Oil viscosity depends on temperature, contamination and age. The working journal gap includes thermal expansion of a shell and journal of nominal 25 mm radius, plus wear. The single-cylinder pickup threshold is scaled to the smaller inventory.
- **Single · 196 cc** uses 68 × 54 mm and 8.5:1 compression. With the default warm state, 100% throttle and Engineering mode, the optional **GX200 two-point fit** applies intake pressure multipliers of 0.751017 at 2,500 RPM and 0.733653 at 3,600 RPM. They interpolate linearly and hold at the endpoints. This reproduces [Honda’s published GX200 ratings](https://www.honda-engines-eu.com/en/products/power-units/gx200) of 12.4 N·m and 4.3 kW at the respective speeds. Both values are fitting targets. Phase 16 compares six additional speeds from the same published torque curve. The generic injected model lacks independent cylinder measurements.

### Phase 11 · Alternative cycles

Firing order sets bank and crankpin phasing, shaft torque ripple and audio harmonics. The reported inertia forces and rocking moment use reciprocating mass and slider-crank acceleration. They exclude crank counterweights and flexible mount modes. The two V8s can share mean power while differing in crank geometry and balance.

The two-stroke begins at bottom dead centre. Its transfer and exhaust openings use equivalent port areas. A perfect-mixing delivery approximation estimates trapped fresh mass with a scavenging work penalty. The Wankel uses a 15 mm eccentric, 105 mm generating radius and 80 mm rotor width. Each face cycles over 1,080° of shaft rotation with the rotor turning at one third shaft speed. Displacement is one face’s swept volume, `3√3 e R b`. See [rotary chamber geometry](https://ticel.net.technion.ac.il/files/2012/12/4_Simulation-of-Wankel_2012.pdf). The rotor flanks, seal losses, transfer ports, heat and oil circuits are schematic. The ported engines share simplified thermal and lubrication models with the piston engines.

### Phase 12 · Driving

Open **Vehicle**. Choose **Body** or **Chassis** to orbit. **Chase** and **Cockpit** follow the car and automatically choose a straight road when entering from the bench. **Bends** adds a sinusoidal road centreline, varying grade and reduced grip on the verge. Use **Reset test** to return to the origin. W/S accelerate and brake. A/D steer left and right. Releasing the keys centres the corresponding controls. Sliders remain available. **Vehicle setup** also toggles arrows for wheel loads (blue), drag (amber) and downforce (green). Their lengths are scaled for visibility.

The environment is an open test strip. Road grade affects the longitudinal force balance. The drawing uses a local tangent plane. Visual roadside markers have no collision response. The generic body follows pitch, roll and suspension height. All engines use the same adjustable vehicle mass, clutch and ratios, so small engines accelerate slowly.

### Phase 13 · Workshop

Choose **Workshop** or click an engine part. Select the cylinder or rotor face using the firing order buttons. **Isolate part** frames the geometry. **Remove part** checks access and lists blockers. A successful removal stops the shaft, locks start, dyno and road tests and adds a selectable entry to the removed-parts list. Install in reverse order or use **Reassemble all**. Restart from **Engine setup**. A reset or family change creates a fresh assembly.

Try removing the Wankel rotor before the side plate. Then remove the plate and rotor and try installing the plate first. On a piston engine, remove an injector, select **Worn**, choose **Fit replacement**, and reinstall. Inspect the resulting fuel correction. A replacement piston is rejected if calculated running clearance would fall below 15 µm. Replacing parts changes the associated fault or configuration values. Injector, ignition and gasket corrections share the single test-cylinder setting. Wear, mechanical clearances and timing parameters generally apply engine-wide. Reassembly keeps fitted settings. The dependency graph abstracts fasteners and access paths and is intended for this virtual model only.

### Phase 14 · Engineering analysis

Open **Analysis** to pause the bench and run a study in a separate worker. The configured engine retains its thermal state, wear, oil and existing faults. Complete the assembly before starting a study. Switching workspaces cancels pending calculations.

- **Operating maps** pairs the configured engine with any of the 12 warm factory presets at 45 points covering 1,000–6,000 RPM and 20–100% throttle. Select configured, reference or difference. Choose a metric and select a cell for the full comparison. Pressure is peak absolute cylinder pressure. Gas temperature and rod stress are cycle peaks across cylinders. The reference uses the same solver fidelity but its own initial conditions. These are governed cycle calculations with fixed thermal conditions.
- **Parameter search** varies base spark timing or diesel injection advance and AFR on a 5 × 5 grid near the configured values. Set the test RPM, throttle, pressure ceiling and objective. Candidates require positive power and knock index below one. Stripes identify excluded points. **Apply best** transfers only timing and target AFR to the bench. This is a local search at a single operating point. ECU corrections, injector capacity and combustion conditions still affect delivery. The pressure ceiling is a study filter, not a component rating.
- **Fault scenarios** runs eight independent governed tests lasting up to two simulated seconds each. Compare baseline, hot intake, altitude, fuel cut, external oil leakage, bearing damage, cooling failure and ring leakage. Oil loss integrates over each run. Other measurements describe the final cycle. A short test captures initial response only. Select engineering fidelity for ring leakage.
- **Export CSV** saves the results with units in the field names. **Save report** creates a printable offline HTML file containing study inputs, results, assumptions and starting conditions.

**Engine → Rod stress** displays the absolute instantaneous axial stress and shows the selected rod's loading direction. **Engineering data** gives the signed value in MPa with compression positive. The solver uses [(pressure force − reciprocating inertia) divided by the rod-angle cosine](https://www.tandfonline.com/doi/full/10.1080/20464177.2019.1665257) and a nominal 200 mm² shank section for comparison. Crankcase pressure is ambient. This axial estimate excludes bending, buckling and local stress concentrations. Phase 19 uses its stress range for a separate fatigue calculation. It is unavailable for the rotary engine.

### Phase 15 · Rendering and sound

**Monitor** offers Adaptive, High detail and Performance. Adaptive changes pixel ratio after sustained slow or fast frames. Performance limits pixel density and reduces moving shadow refreshes. The renderer batches fasteners and ring-gear teeth. Closed assemblies skip concealed parts until the user opens the view, enables labels or removes a component. Rendering quality leaves physics time steps and solver fidelity unchanged.

Clearcoat, cast and brushed finishes, recessed fasteners and rod flanges distinguish parts on inspection. Flame colour and opacity use burned-zone temperature, burn fraction and heat release. Coolant and oil visuals use the existing thermal, flow and inventory models. Surface texture and flame detail are procedural. **Monitor → Sound** synthesises the active firing sequence, including missed pulses and a bank offset. Shaft speed, released power and compressor speed shape the sound at operating RPM even in slow motion. The sound is illustrative and has no calibrated sound pressure level.

### Phase 16 · Torque calibration

**Analysis → Calibration** runs a separate warm 196 cc single even when a different engine is on the bench. The reference comes from [Honda’s GX200 power curve, page 6](https://www.honda.co.jp/engines/pdf/GX200.pdf#page=6). The original model fits the two rated points. Six approximate chart readings between 2,000 and 3,500 RPM remain outside that fit. The displayed root-mean-square torque error at those speeds is about 5.89 N·m before correction and 0.34 N·m after correction. Chart resolution limits precision. These data describe one manufacturer curve and do not validate the other engines or transient conditions.

For your own dynamometer run, select **Current engine · CSV**. Supply a plain comma-separated file with `rpm,torque_Nm` headers, 4–40 distinct speeds between 600 and 6,000 RPM and positive full-throttle torque readings. Files stay in the browser. Match the engine, temperatures and ambient conditions first. The solver sorts by speed, fits one intake pressure correction between 65% and 125% on alternating rows, then checks the other rows. Apply the result only if check error falls. The comparison shows the effect of that single correction. It cannot identify the origin of the error. Both CSV and printable HTML results are available.

### Phase 17 · Burning and exhaust estimates

**Engine setup → Injection & gas dynamics → Charge motion scale** changes the ratio between estimated and reference turbulent burning speeds. Engineering mode scales the existing burn duration using estimated laminar velocity and an RMS charge velocity based on mean piston speed. For the rotary engine an equivalent stroke supplies a speed scale. Diesel uses the mixing correction on each injection parcel. The [SAE flame acceleration study](https://saemobilus.sae.org/papers/early-flame-acceleration-measurements-a-turbulent-spark-ignited-mixture-940687) motivates this relationship. The coefficients are illustrative. Head temperatures above 490 K can advance the ignition source independently of the manual hot spot. The existing end-gas integral redistributes heat release when knock begins.

**Engineering data** shows CO₂, CO and fuel-equivalent hydrocarbons before aftertreatment. Carbon is conserved between those three estimates. The separate unburned fuel equivalent represents unreleased energy. Thermal NO exposure integrates hot-zone residence with an oxygen factor and temperature weighting relative to 2,200 K. It is a relative indicator, with no calibration to pollutant mass or concentration. See [EPA on thermal NO formation factors](https://www.epa.gov/sites/default/files/2020-09/documents/background_document-_ap-42-_section_1.7-_lignite_combustion.pdf#page=26).

### Phase 18 · Fluid supply and return

The oil pickup has viscous tube loss, a quadratic screen loss and a 6 kPa absolute filling floor. Return time varies with viscosity and drain obstruction. The lubrication view draws returning oil from integrated return volume. Internal return and splash conserve inventory. External leakage and consumption remove fluid. **Oil pickup obstruction** and **Oil drain obstruction** isolate these effects.

**Coolant cap pressure** changes available inlet pressure. Water vapour pressure follows a constant latent heat approximation. Pump delivery is limited by suction margin and quadratic loss. These flow deficits represent cavitation risk. Neither pump resolves bubbles or local flow fields. The coolant model omits glycol chemistry and phase-change energy.

### Phase 19 · Loads, shaft flex and fatigue

The model treats each crank bay as a [simply supported beam with a central load](https://faculty.eng.fau.edu/suh/files/2015/08/FE_REFERENCE_9_3_WEB.pdf#page=90). Change journal diameter and support span in **Geometry**. A solid circular section, 210 GPa elastic modulus and 22 mm projected bearing width give nominal bending stress, deflection and pressure. The scene uses unamplified displacement. Load peaks are the largest individual pin response. Common-pin load superposition, dynamic bearing orbits and detailed shaft geometry are outside the model.

Each connecting rod accumulates [linear fatigue damage](https://pmc.ncbi.nlm.nih.gov/articles/PMC8658511/) using the half-range of signed axial stress. The assumed stress-life curve consumes one millionth of life per cycle at 230 MPa alternating stress and scales with the sixth power of amplitude. Rotary engines omit rod fatigue. All limits are educational assumptions.

### Phase 20 · Failure sequences

- **Analysis → Endurance** runs for up to 15, 45 or 90 simulated seconds. Choose oil loss, restricted supply, cooling loss, timing slip or the configured engine. The independent copy starts at crank angle zero and retains current temperatures and wear. Oil loss replaces the initial charge with 1.8 L and sets the leak area to 4 mm². Selecting an event shows the next half-second sample or the exact stop sample. Event times come directly from the integration steps.
- **Engine setup → Oil starvation demonstration** explicitly resets to a fresh 3,000 RPM V12 at 70% throttle. The monitor shows component indices and first occurrences of each threshold. **Damage** colours parts from blue to red using accumulated condition and imposed fault severity. Bearing failure highlights the associated shaft. Audio adds a roughness component from film loss, bearing damage and knock.
- **Fault injection** includes timing slip in crank degrees and seat leakage on the test cylinder. On four-strokes, timing changes affect valve flow and both camshafts. The simulation checks the lift curve against piston travel with a 2.2 mm effective pocket clearance at top dead centre. Contact trips the engine at the offending sampled angle. See [MAHLE on piston and valve contact](https://www.mahle-aftermarket.com/media/homepage/facelift/media-center/workshop/damage-brochure/mah-schadensbroschuere-motorenteile-en-241108-screen.pdf#page=18). This is a geometric stop criterion. Collision deformation is unresolved.
- Oil-film loss, load and temperature accelerate bearing damage. Negative hot clearance and imposed scuffing accelerate piston damage. A failure latches until the affected part is replaced in **Workshop**, or the simulation is reset. Fix the original fault as well. Refilling alone leaves accumulated wear intact. Simulated times to failure are deliberately accelerated.

### Phase 21 · Engine layouts

Choose **Engine setup → Engine family**. The shaft solver interpolates cylinder torque at fractional phase offsets. W engines use four evenly spaced banks, with split throws for the W12. Radial engines use equivalent slider-crank rods on a common pin. Articulated link-rod geometry and production-specific cam drives are omitted. Wankel modules phase their eccentric shafts by 360° divided by rotor count. Displacement counts one chamber per rotor while fuel, heat and work include every face. Rotary service actions apply to the whole stack. Presets are illustrative designs.

### Phase 22 · Hybrid and electric drive

Open **Vehicle → Vehicle setup → Powertrain**. Select **Hybrid** or **Electric** and adjust **Motor & battery**. Hybrid electric demand splits the pedal command, so the actual power split depends on speed, engine load, clutch slip and torque limits. Electric mode uses a fixed reduction with drive, neutral and reverse. Vehicle mass includes the chosen hardware. Editing charge or pack capacity initializes a fresh battery and energy counters.

Use **Launch** and **Brake test**. Motor and battery power are positive during propulsion. Negative battery power indicates charging. A 320–400 V open-circuit source and 75 mΩ resistance give terminal power I(V − IR). The model caps torque, power and current, tapers regeneration at low speed or high charge, and limits current when hot. Stored energy changes by the integral of open-circuit voltage times current. The motor, inverter and pack use illustrative losses. Friction brakes supply the remaining wheel demand. The road CSV includes signed electrical signals, recovered Wh and service dimensions.

### Phase 23 · Vehicle assembly

In **Vehicle**, switch the camera to **Chassis**, **Cutaway** or **Exploded**. Inspect the rack and tie rods, spring travel, brakes, steering angles, differential and shafts while driving. **Drivetrain** focuses on gearbox internals. The differential carrier follows the mean wheel speed on its axle. Gear rotation follows the selected ratios. Exploded spacing, tooth profiles, shaft routing and component envelopes are schematic. The traction pack indicates charge in 24 segments and glows green during recovery.

### Phase 24 · Virtual workshop

Stop the vehicle. Open **Vehicle setup → Workshop · brakes** and select a corner. Remove the wheel and caliper, then measure the pads. Remove the pads to access the disc. Replace a removed component by entering its thickness and selecting **Replace**, then install in reverse order. All four corners must be complete before resuming. Reset test creates a new assembly. Friction work wears pads and discs. Disc thickness changes heat capacity. The gauge limits are illustrative simulation values. The separate engine workshop still handles engine disassembly, faults and repair.

### Phase 25 · ECU calibration

Open **Engine setup → ECU calibration**. Edit fuel, timing or boost trims. Highlighted cells contribute by bilinear interpolation across RPM and throttle. Trims add to the base controls. Timing applies to spark or diesel injection advance. Boost trims modify the full-load setting before load and speed scaling. Use **Monitor** to save a setup and **Reset test** to copy updated engine settings to a running road session.

Closed-loop correction uses filtered simulated lambda, knock index and turbo pressure. Try oxygen or boost sensor bias. The petrol lambda integrator is bounded at ±20%, knock retard at 12° and boost correction at ±25 kPa. Diesel uses open-loop fuel. SIM21, SIM22 and SIM23 indicate fuel trim saturation, active retard and boost tracking error. Dyno sweeps inherit the current corrections and hold them fixed during the sweep. Calibration data is local to this simulator.

### Phase 26 · Studio and panels

Use the sliders icon beside **Live engine state** or search for **Customize panels**. Hide individual instruments, camera presets or the timeline, and turn on compact spacing. Preferences are saved in this browser. **Restore defaults** puts every section back. The phone system menu groups mechanical parts, gas exchange, combustion, fluids and diagnostics.

### Phase 27 · Mechanical detail

The piston view exposes cut-back skirts, the hollow pin, rings and bearing bores. The head includes valve seats, drilled passages, a gasket and fasteners. The cam profile samples the nominal lift law at the cam’s half-speed phase. Spring compression follows instantaneous simulated lift. The simplified profiles, oil and cooling routes and clearances are schematic. They do not establish manufacturing tolerances, fatigue life or collision safety.

### Phase 28 · Inspection and measurement

Click a solid engine component to isolate and frame it, or choose a part in **Workshop**. Its description and current data appear together. Use **Focus part** to reframe. Uncheck **Isolate part** to see the assembly. **Measure** pauses the worker. Click two visible surfaces to measure the straight-line distance in model millimetres. Drag to orbit between picks. A third point starts another measurement. Choose **Esc** to exit, then **Resume** to continue. Exploded spacing affects the ruler. Use the engineering data for actual simulation dimensions.

### Phase 29 · Combustion timeline

Choose **Combustion** and select a cylinder or rotor face. On a phone open **Live data**. Drag the timeline to pause at a local cycle angle or jump to an event. Compare injected and vaporized fuel mass, burn fraction, instantaneous heat release and signed exhaust flow. The range follows the 360°, 720° or 1080° cycle. Ignition events depend on the engine family.

The piston-engine flame display uses a spherical equivalent volume clipped by the chamber roof, bore and crown. The worker computes the radius from the estimated burned volume. Colour indicates temperature and heat release. This representation includes compression ignition as an equivalent volume. It does not resolve individual diesel flame plumes. Rotary chambers use their own face fields. Blue and orange tracers represent intake and exhaust, and purple indicates flow reversal. Spray, splash and coolant tracers illustrate transport from the calculated state. Droplet sizes are exaggerated for visibility.

### Phase 30 · Rendering

Rigid meshes share draw calls within a part and cylinder. Moving assemblies and independently removable components retain their transforms. **Monitor** shows frame rate, resolution scale and draw calls. Performance mode reduces spring tessellation and shadow refresh frequency. Changing render quality leaves the worker timestep and solver fidelity unchanged.

### Phase 31 · Workspace controls

Use the dropdown on the left, or **Views** on a phone. **Beginner** shows a short walkthrough and fewer controls. **Engineering** restores the full instruments. **Workshop** opens the part inspector. These are interface layouts. Changing them preserves the simulation state and solver fidelity.

Drag either panel by its dotted grip on desktop. Use the minus and plus buttons to collapse or expand it. The browser remembers panel positions and collapsed states separately per layout. The selectors for component visibility are shared. Use **Explore → Customize panels → Restore defaults** to reset positions. Phones use drawers to keep the engine in view. **Burn**, **Oil** and **Loads** jump to the corresponding engine overlays.

In **Engineering data**, choose a category and filter the readings by name. Try **valve**, **film**, **core** or **twist**. The cycle graph and CSV include the new chamber temperature and spray data. The view skips pose updates on concealed cylinder groups and reuses telemetry row elements.

### Phase 32 · Engine detail

Inspect the cutaway or separate the assembly to see main bearing seats, liner shoulders, casting webs and core plugs. The piston has staggered split compression rings and two oil-control rails. The cylinder banks include return hoses, clamps, spark coil wiring and toothed cam sprockets where applicable. Dimensions, hose routing, connections and tooth profiles are illustrative.

### Phase 33 · Combustion regions

In **Engine setup → Injection & gas dynamics**, adjust **Initial droplet size scale** and **Burned mass near wall**. Inspect the **Burned core** and **Near-wall layer** traces at the burn event. Engineering fidelity divides the burned mass into a hot core and a cooler layer in addition to the fresh mixture. A prescribed temperature deficit decreases as the burn completes. The energy equation includes all three temperature contributions and retains a common pressure. Outside the burn window, traces revert to bulk temperature. The layer split and mixing law are estimates.

The liquid balance separates airborne fuel, wall film and vaporized fuel through ignition. Remaining droplet size is the equivalent diameter for a fixed initial population. The petrol ignition delay responds to charge temperature and vapor fraction. The knock pulse brightens the displayed rim. These approximations do not resolve turbulent chemistry or individual droplets. The single-cylinder reference fit was recomputed at the existing 2,500 and 3,600 RPM full-load anchors.

### Phase 34 · Fluids and heat

Raise **Sump foam target** while running, then return it to zero. Oil aeration builds and decays over time. It reduces delivery and the available bearing film. A short journal model uses viscosity, RPM, radial clearance, journal size and representative peak load to estimate a flooded thickness. Supply limits and aeration reduce the working film. The system uses one equivalent bearing and mean foam fraction.

Change **Radiator fan speed** or **Cap pressure** in **Cooling system**. The radiator uses a fan-dependent conductance and reports an outlet temperature when coolant flows. Once the saturation temperature is reached, excess heat vents a water-equivalent mass using 2.257 MJ/kg. Vented and external losses share the eight-litre inventory. Check **Coolant boiling margin**, **Vented coolant** and **Monitor**. Local boiling and the pressure dynamics of the expansion tank are omitted.

### Phase 35 · Loaded geometry and valve dynamics

The worker integrates simultaneous crank bay torque from the output end, using a solid circular shaft approximation and an 80 GPa shear modulus. Signed rod shortening uses 210 GPa axial stiffness and the configured rod length. The renderer uses the loaded pin and piston coordinates. Chamber volume and mean torque retain their nominal kinematics. This is a quasi-static deformation estimate without torsional resonances or finite-element stresses.

For a simulated valve float test, use a fresh V12 with **Engineering** solver fidelity. Under **Valve springs** set the spring rate to 24 N/mm, preload to 85 N, follower mass to 105 g and damping to 9 N·s/m. Raise governed speed to 5,700 RPM. Compare intake lift, recontact speed, valve float and minimum clearance with a 55 N/mm spring. The model integrates the follower at 0.25 crank-degree intervals when the contact force would become negative. The computed lift affects gas flow, valve clearance and animation. Recontact energy accelerates the representative valve wear index. Excess travel can trigger the existing impact trip. These are simulation experiments with illustrative parameters.

## Verification

Run `npm run test:ui` with Chrome installed for a browser check of all five workspaces, Explore, Focus and responsive controls. Set `BROWSER_CHANNEL` to `msedge` to use Edge. The test starts and closes a local Vite server.

Run `npm test` for engine geometry, gas exchange, energy balances, heat release, starting, oil inventory, thermal response, faults, dyno consistency, clutch lock and slip, shifting, braking, hill holding, cornering, aerodynamic scaling, bump response, boost, ECU interpolation, electrical loads, engine and drive combinations, tyre heating, wear, brake fade, driver aids, nominal rod stress, study isolation, candidate selection, audio spectra, rendering adaptation and downloadable reports. Run `npm run build` for the production bundle. Calibration against measured pressure traces, dyno results, flow data and road tests is still required for predictive use.

## References

- [MathWorks on dual-track vehicle dynamics](https://www.mathworks.com/help/vdynblks/ref/vehiclebody3dof.html)
- [MathWorks on stick and slip in a friction clutch](https://www.mathworks.com/help/sdl/ref/fundamentalfrictionclutch.html)
- [MathWorks on tyre slip and road interaction](https://www.mathworks.com/help/sdl/ref/tireroadinteractionmagicformula.html)

- [NASA Glenn on compressor thermodynamics](https://www.grc.nasa.gov/www/k-12/airplane/compth.html)
- [NASA Glenn on choked mass flow](https://www.grc.nasa.gov/www/k-12/airplane/mflchk.html)
- [NASA Glenn: Otto-cycle principles](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/internal-combustion-engine-otto-cycle/)
- [Bosch: port fuel injection](https://www.bosch-mobility.com/en/solutions/powertrain/gasoline/gasoline-port-fuel-injection/)
- [Single-zone Wiebe parameter modeling](https://www.sciencedirect.com/science/article/pii/S0360544220315504)
- [MAHLE: oil pressure regulation](https://workshop-heroes.mahle.com/en/article/running-smoothly)

The single-cylinder intake fit uses the two specified full-load points. Other coefficients are illustrative and require experimental validation.
