# Engineering references

[Project](../README.md) / [Documentation](README.md)

See the [energy calibration](phase100.md#91-high-load-calibration) for a second analysis of the existing EPA series and the [evidence review](coverage.md) for unresolved measurement needs.

See [powertrain and chassis assumptions](phase90.md) for the motor, pack, catalyst, rider and frame models.

See [transient coefficients](phase80.md#76-transient-combustion) and [EPA data sources and transformations](phase80.md#79-reference-comparisons) for the new reference workflows.

The [phase 69 guide](phase70.md#69-measurement-and-validation) records the engine curve and historical stopping-distance provenance and describes the limitations of each check.

These links provide background for the approximations. The [engine model](engine.md) and [vehicle guide](vehicle.md) describe the equations and limits implemented here. The [calibration guide](analysis.md#torque-calibration) distinguishes fitting points from check points.

## Vehicle dynamics and transmission

- [MathWorks on dual-track vehicle dynamics](https://www.mathworks.com/help/vdynblks/ref/vehiclebody3dof.html)
- [MathWorks on stick and slip in a friction clutch](https://www.mathworks.com/help/sdl/ref/fundamentalfrictionclutch.html)
- [MathWorks on tyre slip and road interaction](https://www.mathworks.com/help/sdl/ref/tireroadinteractionmagicformula.html)

## Thermodynamics, fuel and lubrication

- [NASA Glenn on compressor thermodynamics](https://www.grc.nasa.gov/www/k-12/airplane/compth.html)
- [NASA Glenn on choked mass flow](https://www.grc.nasa.gov/www/k-12/airplane/mflchk.html)
- [NASA Glenn on the Otto cycle](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/internal-combustion-engine-otto-cycle/)
- [Bosch on port fuel injection](https://www.bosch-mobility.com/en/solutions/powertrain/gasoline/gasoline-port-fuel-injection/)
- [Single-zone Wiebe parameter modeling](https://www.sciencedirect.com/science/article/pii/S0360544220315504)
- [MAHLE on oil pressure regulation](https://workshop-heroes.mahle.com/en/article/running-smoothly)

## Calibration and scope

The [single-cylinder fit](analysis.md#torque-calibration) uses the two full-load ratings from [Honda’s GX200 curve, page 6](https://www.honda.co.jp/engines/pdf/GX200.pdf#page=6). Six additional readings from that chart provide a check on the curve shape. They share the same source.

For sources tied to individual equations, see [gas dynamics](engine.md#combustion-and-gas-dynamics), [burning and exhaust](engine.md#burning-and-exhaust-estimates) and [shaft loads and fatigue](engine.md#loads-shaft-flex-and-fatigue).

The model still needs independent pressure traces, dynamometer measurements, flow data and road tests for predictive use.
