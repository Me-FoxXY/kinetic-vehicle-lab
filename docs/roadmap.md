# Proposed phases 46–50

[Project](../README.md) / [Documentation](README.md) / [Phase index](README.md#phase-index)

[Phases 41–45](vehicle-engineering.md) added the camera profiler, cockpit instruments, controller calibration, wheel dynamics and shared road geometry. Physical phone profiling and physical controller checks remain open. Keep the device, browser version and viewport with each result.

| Phase | Proposal | Acceptance check |
| --- | --- | --- |
| 46 | Standardized handling tests | Add a skidpad, slalom, coast-down and split-grip braking. Record entry conditions and reject interrupted runs. |
| 47 | Run comparison | Save and overlay road traces aligned by time or distance. Pin a baseline and compare stopping distance, lateral acceleration, speed and energy use. |
| 48 | Powertrain durability | Extend drivetrain losses, gearbox oil temperature, clutch wear and differential heating. Reconcile energy and thermal changes over repeated launches. |
| 49 | Vehicle data validation | Import measured speed, wheel RPM, yaw rate and acceleration with units. Report bias, MAE and RMSE on separate check runs with sensor timing documented. |
| 50 | Release and regression checks | Automate the drive, service, replay and export workflows. Publish a browser compatibility matrix, performance comparison, model limits and reproducible example setup. |
