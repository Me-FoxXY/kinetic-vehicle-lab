# Learn by running experiments

[Start the simulator](setup.md) · [Manual walkthrough](first-experiment.md) · [Model limits](coverage.md)

Open **Learn** in the top bar. On a narrow screen, open **Explore** and search for Learn. In the Beginner layout choose **Guided practice**. Use **Lessons** to search by topic. The inspector also offers a shortcut from the selected part.

## Your first two measurements

1. Choose **One cylinder, two speeds**. Read the question under **Try it**. Predict which quantity doubles if crank speed doubles.
2. Select **1800 rpm**. The practice worker builds a warm V12 and samples cylinder 1 at 90°. Find the orange marker on the pressure plot and the first row in **Experiment log**.
3. Select **3600 rpm**. Travel stays at 49.62 mm. Speed rises from 8.11 to 16.21 m/s. Acceleration changes from −481.71 to −1,926.83 m/s². The negative sign means that the descending piston is slowing down at this angle.
4. Choose an answer. A wrong answer gives feedback and lets you try again. Completing the measurements and answering correctly earns the check mark. **Next lesson** moves to the next topic. Skipping leaves the current lesson unfinished.
5. Open **How it works** for the physical relationship. At fixed angle and constant crank speed, velocity scales with angular speed and acceleration with its square. **How it’s built** connects the calculation to code and tests. Opening source links requires access to the repository.
6. Use **Repeat in the simulator** to find the equivalent controls in the main lab. Close Learn with the close button or Escape. Follow the [manual walkthrough](first-experiment.md) to reproduce the readings yourself.

![Completed first lesson showing a V12, pressure trace and the recorded measurements](learn.png)

## Run a controlled comparison

Try **Stop on wet asphalt**. Both runs use the same 80 km/h entry speed, neutral gear and ABS. Predict the direction of the change, then select **Dry** and **Rain**. Compare distance and peak deceleration. This preset stops in about 27.6 m and 41.0 m respectively. Use **Replay run** to follow speed over time. The displayed stopping distances belong to this simulated vehicle and surface combination. To investigate regeneration, use the next lesson and compare neutral with drive.

**Play cycle** steps through a calculated engine cycle in 6° samples. Road replay uses recorded solver states. Pausing a replay lets you inspect a frame. Replaying either view does not repeat heat accumulation, fuel consumption or wear. A plotted value and a log row remain available alongside the 3D view. Use Tab to reach the buttons and Enter or Space to activate them.

## Progress and evidence

- **Back** removes the latest checkpoint. **Restart** clears this lesson. Switching lessons retains the other checkpoints.
- Opening Learn suspends the main simulation. Practice changes belong to a separate worker. Closing Learn restores the previous running or paused state. Following the manual instructions in the main lab changes that lab, so save your project before experimenting there.
- This browser stores lesson versions, progress and the last lesson under `kinetic.lessons.v1`. Reopening a lesson reruns its recorded settings. Camera position and the exact replay frame are temporary. A changed lesson version starts fresh. Blocked storage or clearing site data can remove progress.
- Use **Export JSON** for the current experiment's inputs, numerical results and trace data. Use **Print / PDF** for a readable copy. Select a PDF destination in the browser print dialog if available. Save a separate copy for each comparison. For offline use, first load the production build while connected and let its service worker finish installing.

## Lesson directory

The setting buttons run controlled experiments. The last column gives a route for hands-on follow-up in the main lab. Match starting conditions before comparing numerical results.

| # | Lesson | Checkpoints | Follow-up |
| ---: | --- | --- | --- |
| 1 | One cylinder, two speeds | 1800 → 3600 rpm | Engine → Cutaway → Combustion. Pause at 90°, change Target RPM, then filter Engineering data for piston. |
| 2 | Follow the four strokes | 90 → 270 → 450 → 630 ° | Engine → Combustion. Drag the timeline and read the stroke badge. Use Step 5° for a closer look. |
| 3 | Read the cam drive | 90 → 270 → 630 ° | Workshop → Valve → Isolate. In Engineering data, pin an intake lift trace and move the crank to compare lift. |
| 4 | Spark to expansion | 338 → 370 → 410 ° | Engine → Combustion. Compare Spark and Burn in the timeline. Open Engineering data for the pressure trace. |
| 5 | Fuel evaporation | 0 → 60 % | Engine setup → Fuel & ignition → Slow evaporating fraction. Choose the engineering model and inspect the fuel film. |
| 6 | Split a diesel injection | 5 → 25 % | Projects → Pickup → Apply. Enable Transient systems and select three pulses under Injection & gas dynamics. Find Fuel per shot in Engineering data. |
| 7 | Find the missing oil | 0 → 4 mm² | Engine setup → Lubrication & leak fault → External leak area. Compare sump inventory and cumulative leakage before refilling. |
| 8 | Heat rejection | 100 → 0 % | Engine setup → Cooling system. Change pump speed. Select Thermal map and enable Component labels. |
| 9 | Pay for boost | 1 → 3 × | Choose Supercharger. Under Engine setup → Transient systems, enable transient physics and vary blower speed ratio. |
| 10 | Catalyst conversion | 0 → 100 % | Engine setup → Exhaust catalyst. Filter Engineering data for tailpipe. Compare a warm reset against a cold start. |
| 11 | Diagnose a tripped fuse | Healthy → Overload → Repair | Engine setup → Electrical system. Use a 20 A fuse. After overload, stop the engine, reduce demand to 120 W, replace the fuse and restart. |
| 12 | Torque through reduction | 2.5 → 4 × | Vehicle setup → Powertrain → Electric. Set Final drive before each launch. Export the road CSV to compare axle torque. |
| 13 | Stop on wet asphalt | Dry → Rain | Vehicle → Tests. Set entry speed to 80 km/h. Enable ABS. Change the weather and repeat the same brake test. |
| 14 | Recover braking energy | Neutral → Drive | Vehicle setup → Electric. Brake manually in drive, then in neutral. Compare recovered Wh. Scripted neutral brake tests isolate friction. |
| 15 | Charge a parked EV | 0 → 50 kW | Vehicle → Gear → N. Release the accelerator. Set Station power under Motor & battery. Resume and open Electric drive monitor. |
| 16 | Protect the reserve | 20 → 60 % | Projects → Hybrid → Apply. Set charge to 40% under Motor & battery, then raise Hybrid reserve and compare Electric share. |
| 17 | Drive at elevation | 0 → 2400 m | Vehicle setup → Tyre & differential setup → Site elevation. Compare drag at the same speed. Keep wind and air temperature fixed. |
| 18 | Read suspension loads | Flat → Bump | On the flat bench, drive forward and choose Road bump. Read Braking & frame loads and export wheel travel. |
| 19 | Balance a motorcycle | 0 → 140 mm | Projects → Motorcycle → Apply. In Vehicle setup change Motorcycle rider → Body shift. Compare lean and target during a left turn. |
| 20 | Find the clutch bite | 0 → 80 % | Vehicle setup → Manual transmission. Disable clutch assist, choose first gear and compare shaft slip at equal throttle. |
| 21 | Restore a misfiring engine | Baseline → Fault → Service | Engine setup → Cylinder balance. Disable spark on 1. Stop the engine. Use Workshop to remove, replace and reinstall Spark plug 1. Retest at the same speed. |
| 22 | Identify a firing order | 1500 → 3000 rpm | Engineering data → search Torque order. Change Target RPM while keeping the same engine layout. |
| 23 | Power versus torque | 2000 → 4000 rpm | Dyno → Run sweep. Pin the reference, repeat after a change and export CSV. Compare torque and power at the same speed. |
| 24 | Check the high-speed model | Raw → Energy fit | Projects → Validation → EPA · Fuel and efficiency fit. Run validation, review the high-speed breakdown and export the report. |
| 25 | Choose an eligible tune | 1 → 140 bar | Projects → Sports sedan → Optimize. Run the torque study twice. Review pressure exclusions before copying any settings to Builder. |

## Independent project

1. Open **Projects**, choose a four-cylinder petrol design, apply it and save a named baseline. Export the project. Keep the fuel, temperature, load and governed speed fixed.
2. Record healthy torque and cylinder balance. In **Engine setup → Cylinder balance**, disable spark on cylinder 1. Record the same measurements and identify the affected cylinder before opening Workshop.
3. Stop the engine. In **Workshop** remove, replace and reinstall spark plug 1. Check the service record and export it before resetting or changing engines.
4. Return to the original speed and load. Record the post-service result. Compare all three rows, including any difference in temperature. Explain which result supports the repair.
5. Import your baseline and repeat the healthy test. Keep the project, measurements and service record together. A saved design captures configuration. It cannot reconstruct every transient condition of a running engine.

## Adding a lesson

Define a unique ID, version, settings, units, question, explanation, implementation references and follow-up route in [lessons.js](../src/lessons.js). Increment the version when checkpoint meaning changes. Implement the experiment in [practice.js](../src/physics/practice.js) using the same solver as the lab. Send serializable readings and samples through [practice-worker.js](../src/physics/practice-worker.js). Keep presentation and progress handling in [learn.js](../src/learn.js).

Add a numerical assertion for the expected trend and check both invalid and valid answers where applicable. Run `npm test`, `npm run build` and `npm run test:learn`. Review [the browser checks](../tests/learning.mjs) for offline resume, small screens, keyboard navigation and export.
