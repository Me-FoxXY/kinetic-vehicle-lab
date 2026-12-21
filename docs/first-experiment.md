# One cylinder, two speeds

[Documentation](README.md) · [Start the simulator](setup.md) · [Engine controls](user-guide.md)

**Question** — If you double engine speed, what happens to piston position, velocity and acceleration at the same crank angle?

Use a fresh browser tab with the default warm V12, 86 mm stroke, 143 mm connecting rods and **Governed RPM**. Keep any experiment you already have open in its original tab. Leave **Time** at 0.02×. It controls playback speed.

## Follow the four strokes

1. In **Engine**, choose **Cutaway** or press **3** with the viewport focused. Drag to orbit until you can see the piston and valves.
2. Choose **Combustion** and select cylinder 1. On a small screen, look under **Systems** and **Live data**.
3. Drag the cycle slider to pause. Move through one cycle and watch the stroke label, pressure and valve motion. A full four-stroke cycle takes two crankshaft revolutions.

| Crank angle | Stroke | What to look for |
| --- | --- | --- |
| 0–180° | Intake | Piston descends and the cylinder fills. |
| 180–360° | Compression | Piston rises and pressure increases. Look for ignition before the end of compression. |
| 360–540° | Power (expansion) | Hot gas pushes the piston down. Compare the start of burning with the pressure peak. |
| 540–720° | Exhaust | Piston rises and expels gas through the exhaust valve. |

These are geometric stroke boundaries. Valve events and combustion can cross them. Use **Spark** and **Burn** to inspect the actual event angles. **Burn** jumps to 50% burn progress.

![Cylinder combustion timeline and heat release](combustion.png)

## Take two readings

1. Set **Target RPM** to **1,800**. Move the timeline to **90° / 720°**. With the slider focused, use the arrow keys for one-degree adjustments.
2. Open **Engineering data**. Choose **Mechanics** and filter for **piston**. Write down **Piston velocity** and **Piston acceleration**.
3. Close the panel. Set **Target RPM** to **3,600**. Select **90°** again and take the same readings. Keep the cylinder and geometry unchanged.
4. Predict which reading doubles and which changes fourfold before checking below.

<details>
<summary>Check your results</summary>

| Target RPM | Velocity | Acceleration | Time for one four-stroke cycle |
| ---: | ---: | ---: | ---: |
| 1,800 | 8.11 m/s | −482 m/s² | 66.67 ms |
| 3,600 | 16.21 m/s | −1,927 m/s² | 33.33 ms |

The velocity and acceleration readings were reproduced in Chrome on v1.0.0-rc.3. The cycle times are calculated in simulation time. Display rounding explains the small differences from exact ratios.

The piston is about 49.62 mm below top dead centre in both cases. It is moving down and slowing at 90°. That is why velocity is positive and acceleration is negative with downward travel defined as positive.

</details>

## How the calculation works

The crank radius is half the stroke, or 0.043 m. At 90° the connecting rod contributes zero to the instantaneous velocity term. Multiply the radius by angular speed to get the velocity.

~~~text
Angular speed = 2π × RPM / 60
At 1,800 RPM, velocity = 0.043 × 188.50 ≈ 8.11 m/s
At 3,600 RPM, velocity = 0.043 × 376.99 ≈ 16.21 m/s
Cycle duration in seconds = 120 / RPM
~~~

At a fixed crank angle, the crank and rod geometry set piston position. At constant RPM, velocity scales with angular speed and acceleration scales with its square. Doubling RPM therefore doubles velocity and quadruples acceleration magnitude. Torque depends on cylinder pressure and losses too, so this rule does not predict torque.

## How the simulator produces the result

The [controls](../src/main.js) send the speed and selected angle to the [physics worker](../src/physics/worker.js). The [engine model](../src/physics/engine.js) calculates position from the slider-crank geometry in `kinematics()` and evaluates its derivatives. The instruments and [Three.js scene](../src/scene.js) read the calculated state. The [engine tests](../tests/engine.test.js) compare derivatives with nearby positions and check RPM scaling. From the project folder, run `node --test tests/engine.test.js` to repeat those checks.

**Try another angle.** Compare 0° and 180°. At both ends of the stroke the instantaneous velocity is zero, even at high RPM. Compare the acceleration magnitudes and consider how the finite rod length changes the motion.

If the values differ, check **Target RPM**, cylinder 1, the local angle and geometry. Changing **Time** only changes playback. Seeking changes position without advancing wear or thermal history. To finish, return to 1,800 RPM and resume, or close the practice tab.
