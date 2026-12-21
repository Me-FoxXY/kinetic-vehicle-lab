# Engine model and limits

[Project](../README.md) / [Documentation](README.md)

See [fuel volatility and humidity](phase100.md#92-mixture-preparation), [accessory faults](phase100.md#93-electrical-and-thermal-faults) and [torque harmonics](phase100.md#98-reports-and-vibration) for settings and assumptions.

See [diesel pressure dynamics](phase90.md#81-diesel-injection), [compressor geometry](phase90.md#85-forced-induction) and [exhaust treatment](phase90.md#86-exhaust-catalyst) for the latest changes.

For the [transient burn and friction equations](phase80.md#76-transient-combustion), [fluid effects](phase80.md#75-fluid-displays) and [timing drive damage](phase80.md#77-timing-drive-failure), see the phase 80 guide.

Each snapshot represents a shared shaft angle. Individual cylinders use the firing order to offset their local angle. The [engine family table](user-guide.md#engine-families) lists the preset displacement and interval.

[Choosing fidelity](#choosing-fidelity) · [Engine cycle and shaft](#engine-cycle-and-shaft) · [Alternative cycles](#alternative-cycles) · [Combustion and gas dynamics](#combustion-and-gas-dynamics) · [Combustion regions](#combustion-regions) · [Burning and exhaust estimates](#burning-and-exhaust-estimates) · [Induction, ECU and electrical system](#induction-ecu-and-electrical-system) · [ECU calibration](#ecu-calibration) · [Fluids, heat and faults](#fluids-heat-and-faults) · [Fluid supply and return](#fluid-supply-and-return) · [Fluids and heat](#fluids-and-heat) · [Loads, shaft flex and fatigue](#loads-shaft-flex-and-fatigue) · [Loaded geometry and valve dynamics](#loaded-geometry-and-valve-dynamics) · [Failure sequences](#failure-sequences)

## Choosing fidelity

**Engine setup → Transient systems → Enable transient physics** selects Engineering fidelity and adds [dynamic combustion, fuel delivery, oil pickup, cooling and turbo models](phase60.md#transient-systems). It starts off to preserve the original reference experiments. Choosing Educational turns the extension off. Record both switches when comparing runs.

Under **Engine setup → Calculation model**, choose the 0.5° engineering setting or the 2° educational setting. The interface label **Two-zone + heat transfer** refers to the fresh and burned gas groups. The engineering solver further splits the burned gas into a core and a wall layer.

| Setting | Gas model | Four-stroke valve motion |
| --- | --- | --- |
| Engineering, 0.5° | Temperature-dependent heat capacity, wall transfer, blow-by and optional pressure reflections | Spring and follower dynamics when contact is lost |
| Educational, 2° | Single temperature and adiabatic closed charge | Prescribed cam lift |

The **Beginner** and **Engineering** choices in the left panel change the interface. **Monitor** controls rendering quality. Neither changes the calculation grid.

## Engine cycle and shaft

- The default V12 shares six throws. `layout.js` specifies the journals, bank angles and firing order for each layout. Slider-crank geometry determines displacement, speed, acceleration and volume. Cams rotate at half speed. Intake and exhaust advance shift the lift curves in crank degrees.
- `exchange.js` integrates reversible compressible flow through paired valve curtains with choking, a seat-area limit, reservoir pressures and a pressure-equalization limit. Positive intake adds mass and positive exhaust removes it. Open strokes split piston compression and port enthalpy changes. Engineering mode takes a warm-up pass across exhaust and intake. Residual fraction is an input.
- `combustion.js` limits port fuel by flow, rail differential and intake closure. Estimated droplet size, wall wetting and two evaporation time scales give vapor and film mass at spark. A normalized Wiebe curve distributes available heat after ignition delay. An empirical pressure, temperature and octane dependent integral triggers faster burning of 35% of the remaining charge at index 1. Burn timings are recomputed. This approximation omits in-cylinder acoustic waves. The optional runner pressure model covers the intake and exhaust passages.
- `engine.js` integrates closed-charge energy, pressure and p–V work. Engineering uses 0.5° steps, temperature-dependent heat capacity, wall heat transfer and ring leakage with enthalpy. Educational uses 2° steps, constant heat capacity and adiabatic closed compression and expansion. Exhaust energy is a remainder. The combustion model omits coupled manifold networks, inter-cycle fuel pooling, fuel evaporation enthalpy, species chemistry and dissociation.
- `assembly.js` sums extensive quantities across the phased cylinder maps. Identical cylinders reuse a solution. The selected cylinder supplies local traces. `runtime.js` integrates inertia, load, starter torque, idle feedback and a zero-mean 2° gas torque ripple. A damped roll degree of freedom represents engine mounts. Governed mode supplies ideal holding torque. Free running can stall, fail to start or trip above 6,000 RPM. Maps refresh on parameter changes, significant speed changes and at [regular intervals](architecture.md#engine-bench). Dynamics steps are bounded by 1 ms and 6° at current speed.

## Alternative cycles

Firing order sets bank and crankpin phasing, shaft torque ripple and audio harmonics. The reported inertia forces and rocking moment use reciprocating mass and slider-crank acceleration. They exclude crank counterweights and flexible mount modes. The two V8s can share mean power while differing in crank geometry and balance.

The two-stroke begins at bottom dead centre. Its transfer and exhaust openings use equivalent port areas. A perfect-mixing delivery approximation estimates trapped fresh mass with a scavenging work penalty. The Wankel uses a 15 mm eccentric, 105 mm generating radius and 80 mm rotor width. Each face cycles over 1,080° of shaft rotation with the rotor turning at one third shaft speed. Displacement is one face’s swept volume, `3√3 e R b`. See [rotary chamber geometry](https://ticel.net.technion.ac.il/files/2012/12/4_Simulation-of-Wankel_2012.pdf). The rotor flanks, seal losses, transfer ports, heat and oil circuits are schematic. The ported engines share simplified thermal and lubrication models with the piston engines.

## Combustion and gas dynamics

Use **Engine setup → Fuel delivery** and **Injection & gas dynamics**. Choose one to three pulses. In **Engineering data** select burned or unburned temperature, signed intake or exhaust pressure perturbations, or pressure–volume. The cycle CSV includes the corresponding samples. The pressure waves switch applies in Engineering mode.

- The 0.5° solver separates fresh gas, a burned core and a cooler burned layer at common pressure. It estimates fresh-gas temperature with a polytropic compression law relative to the ignition state. It solves for the mean temperature using total energy and the temperature variance correction to `u(T) = 700 T + 0.1 T²`. Burned-zone volume follows the ideal gas law. Outside combustion the curves use the bulk temperature when a zone is absent. Educational mode stays single-zone. See the [Ansys zonal model overview](https://ansyshelp.ansys.com/public/Views/Secured/corp/v251/en/chemkin_th/pgfId-1352744.html) for the physical basis. This implementation omits chemical kinetics and species transport.
- Each runner has one damped reflected wave delayed by twice the runner length divided by sound speed. The perturbation uses mass flux and acoustic impedance and is capped at ±12 kPa. There is no shared plenum wave network.
- Port and direct injection use finite windows, pressure-scaled flow and droplet and wall-film evaporation. The reference flow is specified at 3 bar for port, 25 bar for direct petrol and 320 bar for diesel. Direct injection uses representative cylinder backpressures. Diesel ignition delay depends on estimated compression temperature and cetane number. Each pulse has its own delayed heat release. See [SAE on pilot injection](https://saemobilus.sae.org/papers/effects-pilot-injection-parameters-combustion-common-rail-diesel-engines-2003-01-0700).
- Use **Hot spot before spark** to force early ignition (SIM10), independently of the existing end-gas knock integral. CO₂ is a carbon-balance estimate using 85% carbon by mass for petrol and 86% for diesel. The unreleased fuel energy gives an unburned-fuel equivalent. These are engine-out values. A separate oxidation model estimates tailpipe CO, HC and CO₂. NOx, particulate mass and detailed exhaust chemistry remain unresolved.
- Oil viscosity depends on temperature, contamination and age. The working journal gap includes thermal expansion of a shell and journal of nominal 25 mm radius, plus wear. The single-cylinder pickup threshold is scaled to the smaller inventory.
- **Single · 196 cc** uses 68 × 54 mm and 8.5:1 compression. With the default warm state, 100% throttle and Engineering mode, the optional **GX200 two-point fit** applies intake pressure multipliers of 0.75354675 at 2,500 RPM and 0.73950655 at 3,600 RPM. They interpolate linearly and hold at the endpoints. This reproduces [Honda’s published GX200 ratings](https://www.honda-engines-eu.com/en/products/power-units/gx200) of 12.4 N·m and 4.3 kW at the respective speeds. Both values are fitting targets. The [calibration study](analysis.md#torque-calibration) compares six additional speeds from the same published torque curve. The generic injected model lacks independent cylinder measurements.

## Combustion regions

In **Engine setup → Injection & gas dynamics**, adjust **Initial droplet size scale** and **Burned mass near wall**. Inspect the **Burned core** and **Near-wall layer** traces at the burn event. Engineering fidelity divides the burned mass into a hot core and a cooler layer in addition to the fresh mixture. A prescribed temperature deficit decreases as the burn completes. The energy equation includes all three temperature contributions and retains a common pressure. Outside the burn window, traces revert to bulk temperature. The layer split and mixing law are estimates.

The liquid balance separates airborne fuel, wall film and vaporized fuel through ignition. Remaining droplet size is the equivalent diameter for a fixed initial population. The petrol ignition delay responds to charge temperature and vapor fraction. The knock pulse brightens the displayed rim. These approximations do not resolve turbulent chemistry or individual droplets. The single-cylinder reference fit was recomputed at the existing 2,500 and 3,600 RPM full-load anchors.

## Burning and exhaust estimates

**Engine setup → Injection & gas dynamics → Charge motion scale** changes the ratio between estimated and reference turbulent burning speeds. Engineering mode scales the existing burn duration using estimated laminar velocity and an RMS charge velocity based on mean piston speed. For the rotary engine an equivalent stroke supplies a speed scale. Diesel uses the mixing correction on each injection parcel. The [SAE flame acceleration study](https://saemobilus.sae.org/papers/early-flame-acceleration-measurements-a-turbulent-spark-ignited-mixture-940687) motivates this relationship. The coefficients are illustrative. Head temperatures above 490 K can advance the ignition source independently of the manual hot spot. The existing end-gas integral redistributes heat release when knock begins.

**Engineering data** shows CO₂, CO and fuel-equivalent hydrocarbons before aftertreatment. Carbon is conserved between those three estimates. The separate unburned fuel equivalent represents unreleased energy. Thermal NO exposure integrates hot-zone residence with an oxygen factor and temperature weighting relative to 2,200 K. It is a relative indicator, with no calibration to pollutant mass or concentration. See [EPA on thermal NO formation factors](https://www.epa.gov/sites/default/files/2020-09/documents/background_document-_ap-42-_section_1.7-_lignite_combustion.pdf#page=26).

## Induction, ECU and electrical system

- In **Engine setup**, choose natural aspiration, turbo or supercharger. **Boost & valve lift** sets gauge boost, bypass, intercooler effectiveness and lift. The compressor uses a pressure ratio, a constant 72% efficiency and ideal-gas temperature rise. The intercooler removes a fraction of the rise. The supercharger draws crank power. Turbo power is estimated from the exhaust energy remainder with a bypass fraction and an RPM limit. Backpressure rises with boost. First-order spool response uses 0.60 s to build and 0.24 s to decay. Dyno sweeps estimate steady boost iteratively. These are low-order approximations without measured compressor maps.
- Enable **ECU maps & variable valve lift** to interpolate spark offsets and fuel corrections at 1,000, 3,500 and 6,000 RPM. Load and speed modify intake cam advance and lift. Charge temperature and boost affect ignition advance. Boost also changes commanded enrichment. Injector capacity can limit delivered fuel.
- **Electrical system** sets load and alternator capacity. Starter demand, battery charge balance (nominal 12 V, 60 Ah), voltage and alternator shaft load share the engine time step. **Monitor → Sound off** switches on optional synthesized sound driven by RPM, firing count, heat release and boost.

## ECU calibration

Open **Engine setup → ECU calibration**. Edit fuel, timing or boost trims. Highlighted cells contribute by bilinear interpolation across RPM and throttle. Trims add to the base controls. Timing applies to spark or diesel injection advance. Boost trims modify the full-load setting before load and speed scaling. Use **Monitor** to save a setup and **Reset test** to copy updated engine settings to a running road session.

Closed-loop correction uses filtered simulated lambda, knock index and turbo pressure. Try oxygen or boost sensor bias. The petrol lambda integrator is bounded at ±20%, knock retard at 12° and boost correction at ±25 kPa. Diesel uses open-loop fuel. SIM21, SIM22 and SIM23 indicate fuel trim saturation, active retard and boost tracking error. Dyno sweeps inherit the current corrections and hold them fixed during the sweep. Calibration data is local to this simulator.

## Fluids, heat and faults

- `lubrication.js` balances pump delivery against filter pressure drop, relief, bearings, jets and an orifice leak. Sump and circulating volumes track return, consumption, refill and external spill. Splash is internal circulation. Supply, viscosity, clearance, aeration and contamination affect friction and estimated film margin.
- Six lumped temperatures represent wall, head, piston, bearings, coolant and oil. They share average per-cylinder heat loads. Pump speed, coolant inventory, thermostat lift, radiator effectiveness and oil jets affect heat transfer. Differential skirt and liner expansion changes running clearance.
- Accelerated age, wear and damage indices link heat, oil condition, film loss, rubbing and knock exposure to losses and leakage. A terminal fault locks restart until reset, a new cold soak or a successful replacement of the affected part. These indices cannot predict service life.

## Fluid supply and return

The oil pickup has viscous tube loss, a quadratic screen loss and a 6 kPa absolute filling floor. Return time varies with viscosity and drain obstruction. The lubrication view draws returning oil from integrated return volume. Internal return and splash conserve inventory. External leakage and consumption remove fluid. **Oil pickup obstruction** and **Oil drain obstruction** isolate these effects.

**Coolant cap pressure** changes available inlet pressure. Water vapour pressure follows a constant latent heat approximation. Pump delivery is limited by suction margin and quadratic loss. These flow deficits represent cavitation risk. Neither pump resolves bubbles or local flow fields. The pressure-cap calculation accounts for energy lost to vented coolant. The model omits glycol chemistry and local phase distributions.

## Fluids and heat

Raise **Sump foam target** while running, then return it to zero. Oil aeration builds and decays over time. It reduces delivery and the available bearing film. A short journal model uses viscosity, RPM, radial clearance, journal size and representative peak load to estimate a flooded thickness. Supply limits and aeration reduce the working film. The system uses one equivalent bearing and mean foam fraction.

Change **Radiator fan speed** or **Cap pressure** in **Cooling system**. The radiator uses a fan-dependent conductance and reports an outlet temperature when coolant flows. Once the saturation temperature is reached, excess heat vents a water-equivalent mass using 2.257 MJ/kg. Vented and external losses share the eight-litre inventory. Check **Coolant boiling margin**, **Vented coolant** and **Monitor**. Local boiling and the pressure dynamics of the expansion tank are omitted.

## Loads, shaft flex and fatigue

**Engine → Rod stress** displays the absolute instantaneous axial stress and shows the selected rod's loading direction. **Engineering data** gives the signed value in MPa with compression positive. The solver uses [(pressure force − reciprocating inertia) divided by the rod-angle cosine](https://www.tandfonline.com/doi/full/10.1080/20464177.2019.1665257) and a nominal 200 mm² shank section for comparison. Crankcase pressure is ambient. This axial estimate excludes bending, buckling and local stress concentrations. It is unavailable for the rotary engine.

The model treats each crank bay as a [simply supported beam with a central load](https://faculty.eng.fau.edu/suh/files/2015/08/FE_REFERENCE_9_3_WEB.pdf#page=90). Change journal diameter and support span in **Geometry**. A solid circular section, 210 GPa elastic modulus and 22 mm projected bearing width give nominal bending stress, deflection and pressure. The scene uses unamplified displacement. Load peaks are the largest individual pin response. Common-pin load superposition, dynamic bearing orbits and detailed shaft geometry are outside the model.

Each connecting rod accumulates [linear fatigue damage](https://pmc.ncbi.nlm.nih.gov/articles/PMC8658511/) using the half-range of signed axial stress. The assumed stress-life curve consumes one millionth of life per cycle at 230 MPa alternating stress and scales with the sixth power of amplitude. Rotary engines omit rod fatigue. All limits are educational assumptions.

## Loaded geometry and valve dynamics

The worker sums torque toward the flywheel and integrates twist away from it, using a solid circular shaft approximation and an 80 GPa shear modulus. Signed rod shortening uses 210 GPa axial stiffness and the configured rod length. The renderer uses the loaded pin and piston coordinates. Chamber volume and mean torque retain their nominal kinematics. This is a quasi-static deformation estimate without torsional resonances or finite-element stresses.

For a simulated valve float test, use a fresh V12 with **Engineering** solver fidelity. Under **Valve springs** set the spring rate to 24 N/mm, preload to 85 N, follower mass to 105 g and damping to 9 N·s/m. Raise governed speed to 5,700 RPM. Compare intake lift, recontact speed, valve float and minimum clearance with a 55 N/mm spring. The model integrates the follower at 0.25 crank-degree intervals when the contact force would become negative. The computed lift affects gas flow, valve clearance and animation. Recontact energy accelerates the representative valve wear index. Excess travel can trigger the existing impact trip. These are simulation experiments with illustrative parameters.

## Failure sequences

- **Analysis → Endurance** runs for up to 15, 45 or 90 simulated seconds. Choose oil loss, restricted supply, cooling loss, timing slip or the configured engine. The independent copy starts at crank angle zero and retains current temperatures and wear. Oil loss replaces the initial charge with 1.8 L and sets the leak area to 4 mm². Selecting an event shows the next half-second sample or the exact stop sample. Event times come directly from the integration steps.
- **Engine setup → Oil starvation demonstration** explicitly resets to a fresh 3,000 RPM V12 at 70% throttle. The monitor shows component indices and first occurrences of each threshold. **Damage** colours parts from blue to red using accumulated condition and imposed fault severity. Bearing failure highlights the associated shaft. Audio adds a roughness component from film loss, bearing damage and knock.
- **Fault injection** includes timing slip in crank degrees and seat leakage on the test cylinder. On four-strokes, timing changes affect valve flow and both camshafts. The simulation checks the lift curve against piston travel with a 2.2 mm effective pocket clearance at top dead centre. Contact trips the engine at the offending sampled angle. See [MAHLE on piston and valve contact](https://www.mahle-aftermarket.com/media/homepage/facelift/media-center/workshop/damage-brochure/mah-schadensbroschuere-motorenteile-en-241108-screen.pdf#page=18). This is a geometric stop criterion. Collision deformation is unresolved.
- Oil-film loss, load and temperature accelerate bearing damage. Negative hot clearance and imposed scuffing accelerate piston damage. A failure latches until the affected part is replaced in **Workshop**, or the simulation is reset. Fix the original fault as well. Refilling alone leaves accumulated wear intact. Simulated times to failure are deliberately accelerated.
