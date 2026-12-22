# Contributing to Kinetic Vehicle Lab

Start with the [architecture guide](docs/architecture.md) and [model limits](docs/engine.md). The simulator runs locally. A GitHub account with repository access is needed to push changes.

## Branches and releases

| Branch | Purpose |
| --- | --- |
| `main` | Integrated builds that pass the release checks |
| `release/v1.0.0` | First stable release, version metadata and browser checks |
| `feature/engineering-91-95` | Reference calibration, engine, electrical, inspection and road calculations |
| `feature/learning-96-98` | Practice worker, lessons, workshop, reporting and project recovery |
| `feature/performance-99` | Renderer scheduling and worker frame limits |
| `release/phase-100` | Verification, documentation and packaging |
| `feature/powertrain-81-86` | Diesel hydraulics, electric drive, battery, hybrid, induction and exhaust |
| `feature/dynamics-87-89` | Braking controls, frame diagnostics and rider dynamics |
| `feature/experiments-90` | Parameter studies and worker integration |
| `release/phase-90` | Combined release tests, documentation and packaging |

These topic branches preserve the development history. Start new work from the latest `main`. Use a short descriptive branch name and open a pull request with the [review template](.github/PULL_REQUEST_TEMPLATE.md). For a multi-branch release, merge the topics into an integration branch and run the complete suite on that branch before merging into `main`. Use annotated version tags for published milestones.

```sh
git switch main
git pull --ff-only
git switch -c feature/describe-the-change
npm ci
npm run dev
```

## Before review

For practice changes, run `npm run test:learn` after the build and follow the [lesson authoring guide](docs/learn.md#adding-a-lesson). Use `npm run test:soak` when changing the electrical energy ledger. Record the acceptance evidence and limitations in the [release guide](docs/phase100.md).

- Keep time integration, units, faults and control decisions in the simulation modules. Three.js should consume snapshots. A paused worker must leave physical quantities unchanged when the camera moves.
- For a solver change, describe the operating range and the assumptions. Add tests for a nominal point, an edge case and a meaningful conservation or response check. Compare against the baseline with identical inputs.
- For a UI change, verify keyboard navigation, a compact viewport and a desktop viewport. Include screenshots and steps to reach the changed controls.
- Preserve existing export units, field names and saved setup compatibility where possible. Document schema changes and calibration effects.
- Include source and reproducible examples. Exclude generated bundles, dependencies, local settings and personal telemetry.

## Local checks

Use Node.js 22.12 or later and installed Chrome. Run the browser suites sequentially.

```sh
npm test
npm run test:ui
npm run test:release
git diff --check
```

The release suite builds the production app before testing it. See [browser setup](docs/setup.md#browser-tests) for Edge. The [GitHub workflow](.github/workflows/checks.yml) runs the same three npm checks on pushes to main and topic branches and on pull requests to main. Hardware profiling stays separate because frame intervals depend on the test machine.

## Reporting issues

Include the browser and OS, engine family, fidelity, transient switch, road setup, reproduction steps, expected value with units, observed value and any relevant CSV excerpt. For a rendering problem include the camera, quality setting and viewport. Remove personal information before attaching diagnostics.
