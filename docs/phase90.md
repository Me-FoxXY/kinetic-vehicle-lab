# Powertrain, dynamics and experiments

[Project](../README.md) / [Documentation](README.md) / [Previous release](phase80.md)

**v1.0.0-rc.3 · phases 81–90**

For a quick comparison, start with the [parameter search](#90-parameter-search). To see a live response, try the [diesel rail](#81-diesel-injection) or [motorcycle rider](#89-motorcycle-rider). Press **Ctrl K** to search for a control. On narrow screens use **Explore** to open Projects.

The engine and vehicle workers advance the physical state. Three.js reads snapshots, including the rider's offset, wheel angles and frame orientation. Pausing the solver pauses the time-dependent models. The [architecture guide](architecture.md) links to the calculation modules.

## 81 Diesel injection

1. Choose **Projects → Builder → Pickup → Apply to simulator**. Use the D4 with engineering fidelity and enable **Transient systems** in Engine setup.
2. Under **Injection & gas dynamics**, choose three pulses. Under **Transient systems**, vary pilot share, pump displacement and rail volume. Compare at a fixed 3,000 rpm before changing speed.
3. In **Engineering data**, watch live pressure, delivery, pump power, mass per shot and the burn trace. Compare 25 and 500 mm³/rev at the same demand. A larger rail buffers a short flow deficit. It cannot maintain pressure indefinitely if demand exceeds supply.

The [rail balance](../src/physics/exhaust.js) uses `dp/dt = K (Qpump − Qfuel − Qreturn) / V` with K = 14,000 bar, volume in mL and flow in mL/s. Pump capacity scales with crank speed. The regulator limits pressure at the target. A cold start begins with a depressurized rail. A warm reset starts at target pressure. The high-pressure pump adds a crankshaft load estimated from fuel flow and internal return.

[Injection](../src/physics/injector.js) resolves within-shot pressure sag and finite valve response. The diesel calculation assumes a 32 bar opposing pressure. Pilot, main and post pulses feed the [combustion model](../src/physics/combustion.js) separately. The live rail uses cycle-mean flow with periodic map updates. Steady bench studies use the requested rail pressure. Line waves, detailed spray geometry and pump cam profiles remain unresolved.

## 82 Motor torque and heat

Choose **Electric** in Builder, apply it and open **Vehicle → Vehicle setup → Electric drive monitor**. Start a launch. Compare back EMF, motor current, copper loss, core loss and inverter loss as speed rises. Change **Motor & battery → Motor cooling** to alter heat rejection.

The [drive calculation](../src/physics/traction.js) uses an equivalent DC machine. Torque is `Kt I` and back EMF is `Ke ω`, with equal constants in SI units. Voltage-limited flux, current limits, speed and the power envelope constrain delivered torque. Temperature increases winding resistance. Copper heating follows `I²R`, with empirical core and inverter losses. A lumped motor temperature limits current from 130 to 165 °C. The model omits switching waveforms and spatial magnetic fields. See the [DC motor equations](https://www.mathworks.com/help/simscape-electrical/ref/dcmotor.html) for background.

## 83 Battery and charging

Select **N**, release the throttle and stop the vehicle. Set **Station power** to 50 kW and **Charge target** to 90% with initial charge below target. Resume playback. Look for **Plug charging**, negative pack current and increasing grid and stored Wh. Selecting a drive gear interrupts plug charging. A 50 kW station supplies at most 47 kW to the terminals before pack losses.

- The 96 series groups share a mean open-circuit voltage. **Cell voltage spread** places the weakest and strongest groups around that mean. Voltage limits of 2.85 and 4.20 V, temperature, current and remaining energy constrain the requested power.
- Terminal voltage is `Voc − IR`. The solver tracks chemical energy, terminal work, resistive heat, grid input, energy recovered through braking and capacity lost to ageing separately. Positive pack current indicates discharge. The [equivalent-circuit overview](https://www.mathworks.com/help/simscape-battery/ref/batteryequivalentcircuit.html) explains this class of model.
- One equivalent cycle is throughput equal to twice nominal energy. The illustrative fade curve loses 20 percentage points over 1,500 equivalent cycles at 25 °C. The rate doubles per 20 °C rise, with a model floor of 40% health. Editing charge, capacity or initial health resets the pack counters. Cell balancing, calendar ageing and individual cell chemistry are outside this approximation.

## 84 Hybrid power split

Apply the **Hybrid** preset. Compare **Hybrid load adaptation** at 0% and 75% during launch, then raise **Hybrid reserve** above the current charge. Electric demand should fall to zero at the reserve. The controller blends back over 12 percentage points above reserve. It also responds to shaft speed, throttle and thermal headroom. **Electric share** describes the requested split. Use the measured engine and motor powers for actual delivered work.

## 85 Forced induction

Enable **Transient systems**. With Turbo selected, change compressor size while watching boost, charge temperature and map margin. The [compressor map](../src/physics/transient.js) scales flow capacity with diameter squared and corrected tip speed with diameter. Rotor energy drives the transient response.

With Supercharger selected, vary blower speed ratio and belt losses. The [equipment model](../src/physics/systems.js) estimates displacement from the cube of relative size, computes available pressure and bypasses excess flow. Shaft work includes belt losses and reduces available torque. These normalized maps are illustrative. There is no supplier-specific surge or durability prediction.

## 86 Exhaust catalyst

Compare a cold start and a warm reset at the same load. Under **Exhaust catalyst**, increase activity loss to 100% to isolate the engine-out contribution. **Engineering data** shows catalyst temperature, stored oxygen, oxidation heat, CO conversion, tailpipe CO, HC and CO₂ rates and total CO₂.

A [single thermal mass](../src/physics/exhaust.js) receives exhaust heat after turbine extraction and oxidation heat, and loses heat to ambient. The model starts warm at 600 K or cold at ambient. Conversion varies with temperature, throughput, oxygen availability and activity loss. Oxidized carbon transfers to CO₂. The model tracks a finite oxygen store up to 1.5 g. See [DieselNet on catalyst heat-up](https://dieselnet.com/tech/engine_thermal-management_heat-up-catalyst.php) for background. This oxidation approximation omits NOx chemistry, particulate filtration and certification drive cycles.

## 87 Braking and stability

Enable the relevant driver aids in **Vehicle setup**. Open **Brake & stability tuning** and **Braking & frame loads**. Compare identical stops with a 17% slip target and hold bands of 0 and ±1 percentage point. Use the wet road and split-grip tests to inspect intervention.

- Each ABS valve applies, holds or releases brake pressure based on signed slip. The default zero hold band retains the existing [wet-brake timing example](road-tests.md). The monitor reports modulation as a percentage of unmodulated demand.
- Traction control reduces clutch capacity and motor request when driven wheels spin. Stability control uses a grip-limited yaw target and sideslip feedback for selective braking. Single-track vehicles lack the lateral brake lever arm.
- In gear, regeneration is capped by driven-wheel demand after pressure modulation, wheel momentum, motor speed and battery acceptance. Friction supplies the remaining brake demand. Neutral stops isolate friction braking.

## 88 Frame stress and fatigue

Open **Frame section** and compare a road bump with two different wall thicknesses. **Braking & frame loads** reports von Mises stress, peak stress, yield-to-stress ratio, midspan flex, reversal count and cumulative damage. Reset the test between designs.

The [diagnostic model](../src/physics/structure.js) distributes the sprung share of measured vertical tyre loads over two simply supported, hollow 120 × 60 mm rails. Each carries a central load P over the wheelbase L. It uses the hollow section second moment I, bending moment `PL/4` and deflection `PL³/(48EI)`. Diagonal load imbalance adds thin-wall torsion. The combined stress is `√(σ² + 3τ²)`.

Each stress reversal above the 0.2 MPa noise threshold closes a half cycle. Damage increases by `0.5 × 10⁻⁶ × (amplitude / reference)⁵`. A constant load adds no fatigue. The calculation is one-way and uses a generic section even on a motorcycle. It omits local joints, plasticity, mean-stress correction and full rainflow counting. Use it for sensitivity comparisons only.

## 89 Motorcycle rider

![Motorcycle and rider in the Vehicle workspace](rider.png)

Apply **Motorcycle** in Builder. In **Vehicle setup → Motorcycle rider**, try a +140 mm shift and observe **Braking & frame loads**. Positive shift moves the rider left. At the default 220 ms response time, the shift reaches about 88 mm after one time constant. Turn left at speed to compare target lean and measured lean.

The 275 kg preset includes a 75 kg rider. A first-order response moves the combined centre of gravity. Lateral acceleration sets equilibrium lean, corrected for rider offset. A damped balance controller, wheel angular momentum, fork rate and camber thrust affect the response. Each pair of co-located contacts represents one tyre. The helmet, torso, limbs and bars follow the resulting state. The controller assumes active balance and does not resolve a rider falling or separating from the motorcycle.

## 90 Parameter search

![Three-speed torque search with the sports sedan draft](study.png)

1. Open **Projects → Builder** and select **Sports sedan**. Leave the draft unapplied.
2. Open **Optimize**, choose **Maximize mean torque**, set 140 bar and click **Run search**. A fresh warm example returned 249.96 N·m at baseline and 253.92 N·m at 26° and 14.7 AFR. Live engine condition can change the result.
3. Review every row. **Export JSON** saves the draft, test conditions, point readings, exclusions, baseline and best eligible result. **Use best in Builder** copies the settings for review. Apply or save explicitly. Cancelling terminates the worker without editing the draft.

| Objective | Parameters | Protocol |
| --- | --- | --- |
| Mean torque or efficiency | Spark ±4° and AFR ±1, or diesel advance ±3° and rail pressure ±200 bar | Equal weighting at 1,800, 3,000 and 4,500 rpm at 80% throttle. Reject nonpositive torque, valve contact, knock index ≥1 or excess peak pressure at any point. |
| Shortest stop | Front bias ±6 and ABS target ±5 percentage points | Selected entry speed, level bench, still air, neutral, ABS enabled, 85% brake. Reject timeouts and rollovers. |

The [search](../src/physics/optimize.js) includes the baseline and removes duplicate boundary values, testing up to nine combinations. Each evaluation runs on a separate simulation copy. Efficiency gains are percentage points. An ineligible baseline can still be shown for comparison. No settings are offered when every candidate fails. The winner is local to this grid and protocol.

## Data export

The road CSV includes motor losses and temperatures, group voltage limits, health, grid input, electric share, rail pressure, catalyst temperature and cumulative tailpipe mass. It also records frame stress, flex, fatigue, rider shift, gyro moment, sideslip and traction factor. Per-wheel columns include ABS valve state (−1 release, 0 hold or inactive, +1 apply), pressure fraction and stability demand. Initial samples may be blank before the first solver step.

## Verification

Run `npm ci`, `npm test`, `npm run test:ui` and `npm run test:release`. On Windows, repeat the production test in Edge with `$env:BROWSER_CHANNEL="msedge"` followed by `node tests/release.mjs`.

The integrated local suite passed 225 tests. The [powertrain](../tests/powertrain90.test.js), [dynamics](../tests/dynamics90.test.js) and [search](../tests/optimize90.test.js) tests cover balances, interlocks, response direction, stress scaling, candidate ranking and rejection. Chrome navigation and responsive controls passed. Production browser checks covered Chrome 159 and Edge 159, including project export, search, cancellation, validation, monitor readings, motorcycle setup and offline reload. The screenshots use Chrome at 1366 × 820. A separate 390 × 844 viewport check exercised the compact results table.

The release remains a candidate. The [previous torque discrepancy](phase80.md#79-reference-comparisons) is unresolved. No new hardware measurements, vehicle road trials, physical phone checks or independent component calibrations were performed. Earlier [camera timings](phase80.md#camera-performance) describe the earlier build.
