# Release checks for phases 46–50

These measurements describe the phase 50 baseline. See [phases 51–60](phase60.md) for the subsequent release and camera results.

[Project](../README.md) / [Documentation](README.md) / [Phase index](README.md#phase-index)

The Vehicle workspace now includes [four new handling tests](road-tests.md#handling-tests), [saved runs and overlays](road-tests.md#saved-runs), [driveline heat and wear](road-tests.md#driveline-durability) and [sensor checks](road-tests.md#sensor-validation). Follow the [80 km/h dry and rain comparison](road-tests.md#reproduce-the-braking-comparison) for a reproducible example with two sensor files.

## Regression commands

Run these commands from the project root with Node.js 22.12 or newer and Google Chrome installed.

```sh
npm ci
npm test
npm run test:ui
npm run test:release
```

The [production workflow](../tests/release.mjs) builds via the npm script and serves the result locally. It removes a wheel and caliper, measures and replaces pads, checks the drive interlock, reinstalls the components, drives, records and replays telemetry, brakes and checks the downloaded road log. It compares two controlled stops, checks persistence after reload, exercises the narrow layout and verifies saved-trace and sensor CSVs. Reusing a timing recording and saving an interrupted slalom must both fail.

Run the same production checks in installed Edge using PowerShell.

```powershell
$env:BROWSER_CHANNEL = "msedge"
npm.cmd run test:release
```

All 176 Node tests passed. The [numerical suite](../tests/phases46-50.test.js) checks trajectory response, grip asymmetry, coast-down drag sensitivity, test cancellation, repeated-launch heat conservation, wear, trace integrity, sensor units and timing. The [navigation suite](../tests/navigation.mjs) covers workspace switching, camera selection, simulated controller input and responsive controls.

## Browser matrix

Checked on Windows on 18 December 2026 with Playwright Core, headless browser windows and WebGL 2. The launch arguments allow SwiftShader. These observations apply to this development machine.

| Environment | Production workflow | Six-camera profile | Coverage |
| --- | --- | --- | --- |
| Chrome 159.0.8154.58 | Passed | [CSV](examples/phase50-chrome.csv) | Desktop and 390 × 844 comparison panel |
| Edge 159.0.4402.55 | Passed | [CSV](examples/phase50-msedge.csv) | Desktop and 390 × 844 comparison panel |
| Firefox and Safari | Untested | Untested | No compatibility claim |
| Physical phones and steering wheels | Untested | Untested | Touch layout and synthetic gamepad checks do not establish hardware support |

## Performance comparison

Run **Vehicle → Vehicle setup → Performance profile → Run profile**. Keep the window at 1366 × 820. The drawing buffer was 1366 × 758 at 1× scale. Each camera coasts from 90 km/h over the same proving-ground section. See [measurement details](vehicle-engineering.md#performance-profile).

| Camera | Chrome P50 / P95 (ms) | Edge P50 / P95 (ms) | Median draws in both |
| --- | --- | --- | --- |
| Body | 16.7 / 33.4 | 16.8 / 49.8 | 84 |
| Chassis | 33.3 / 50.0 | 33.4 / 50.1 | 439 |
| Cutaway | 33.3 / 50.0 | 33.4 / 50.1 | 420 |
| Exploded | 33.3 / 50.0 | 49.9 / 66.7 | 432 |
| Chase | 16.7 / 33.5 | 16.8 / 33.5 | 84 |
| Cockpit | 33.0 / 50.0 | 33.2 / 49.9 | 89 |

Body and Chase are good starting views on this machine. Worker update rates ranged from 58.8 to 62.1 Hz in Chrome and 61.9 to 62.5 Hz in Edge. These are individual sequential measurements. System load, graphics backend and browser scheduling can change the results. Repeat several times before interpreting a difference as a regression.

## Model and evidence limits

- The [engine](engine.md) and [vehicle](vehicle-engineering.md) models use illustrative parameters. The scripted manoeuvres measure simulated responses under prescribed inputs. They have no regulatory test status.
- The driveline balance checks energy assigned to three thermal nodes. It does not establish gearbox service life or whole-vehicle efficiency.
- Sensor examples have known synthetic offsets. Independent vehicle measurements with matched conditions and documented timing are required to assess real-world accuracy.
- Remaining checks include physical controllers and phones, additional browser engines, repeated performance runs on target devices and comparison with instrumented vehicle data.
