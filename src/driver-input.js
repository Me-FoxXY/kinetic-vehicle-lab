// Browser Gamepad API. Each pedal can use a signed axis or an analogue button.
const fields = ["steer", "throttle", "brake"];
const clamp = (x) => Math.max(-1, Math.min(1, x));
const neutral = { steer: 0, brake: 0, throttle: 0 };
export function rawControls(device, bindings) {
  if (
    bindings.length !== 3 ||
    bindings.some((key) => !/^([ab])[0-9]+$/.test(key))
  )
    return null;
  const v = bindings.map((key) =>
    key[0] === "a"
      ? device.axes[Number(key.slice(1))]
      : device.buttons[Number(key.slice(1))]?.value,
  );
  return v.every(Number.isFinite) ? v : null;
}
export function calibration(values) {
  return values.map((rest) => ({ rest, min: rest, max: rest }));
}
export function captureRange(ranges, values) {
  ranges.forEach((r, i) => {
    r.min = Math.min(r.min, values[i]);
    r.max = Math.max(r.max, values[i]);
  });
}
export function calibrated(ranges) {
  return (
    ranges?.length === 3 &&
    ranges.every(({ min, max, rest }, i) =>
      i === 0
        ? rest - min > 0.1 && max - rest > 0.1
        : Math.max(max - rest, rest - min) > 0.1,
    )
  );
}
export function driverDemand(values, setup) {
  if (!values || !calibrated(setup.ranges)) return { ...neutral };
  const [steer, throttle, brake] = setup.ranges.map(({ rest, min, max }, i) => {
    const offset = values[i] - rest;
    const range = i
      ? max - rest >= rest - min
        ? max - rest
        : min - rest
      : offset < 0
        ? rest - min
        : max - rest;
    const fraction = clamp(offset / range);
    const dead = setup.dead / 100;
    return (
      (Math.sign(fraction) * Math.max(0, Math.abs(fraction) - dead)) /
      (1 - dead)
    );
  });
  return {
    steer:
      Math.round(steer * (setup.inverted ? 1 : -1) * setup.lock * 2) / 2 || 0,
    throttle: Math.max(0, Math.round(throttle * 100)),
    brake: Math.max(0, Math.round(brake * 100)),
  };
}

export function driverInput(panel, apply, available) {
  panel.innerHTML = `<summary>Gamepad &amp; steering wheel</summary>
    <p class="hint">Connect a controller and press a button, then scan. Choose the three channels before calibrating.</p>
    <div class="lab-row"><select id="driver-device" aria-label="Controller"></select><button id="driver-scan">Scan</button></div>
    <div class="model-select">${fields.map((id, i) => `<label>${["Steering", "Throttle", "Brake"][i]}<select id="map-${id}"></select><output id="raw-${id}">—</output></label>`).join("")}</div>
    <label class="lab-slider">Dead zone <output id="driver-dead-out"></output><input id="driver-dead" type="range" min="0" max="30" value="6"></label>
    <label class="lab-slider">Road wheel angle <output id="driver-lock-out"></output><input id="driver-lock" type="range" min="3" max="30" value="20"></label>
    <label class="fuel-switch"><input type="checkbox" id="driver-invert">Reverse steering</label>
    <p class="hint">Centre steering and release pedals. Start calibration, turn to both stops and press both pedals fully. Return to neutral before enabling.</p>
    <div class="lab-row"><button id="driver-learn">Calibrate</button><button id="driver-arm">Enable</button></div>
    <p id="driver-status" class="hint" role="status"></p>`;
  const $ = (id) => document.getElementById("driver-" + id);
  const mappings = fields.map((id) => document.getElementById("map-" + id));
  let identity,
    setup,
    learning = false,
    active = false,
    last,
    polling = false;
  const status = (message) => ($("status").textContent = message);
  function devices() {
    try {
      return Array.from(navigator.getGamepads?.() ?? []).filter(
        (p) => p?.connected,
      );
    } catch {
      return [];
    }
  }
  const selected = () =>
    devices().find((d) => String(d.index) === $("device").value);
  function release() {
    if (active) apply({ ...neutral });
    if (active || learning) status("Controls released. Enable to resume.");
    active = learning = false;
    last = null;
    $("arm").textContent = "Enable";
    $("learn").textContent = "Calibrate";
  }
  function readSettings() {
    setup.dead = +$("dead").value;
    setup.lock = +$("lock").value;
    setup.inverted = $("invert").checked;
    $("dead-out").textContent = setup.dead + " %";
    $("lock-out").textContent = setup.lock + "°";
    if (identity && calibrated(setup.ranges) && !learning) {
      try {
        localStorage.setItem(
          "kinetic.driver." + identity,
          JSON.stringify(setup),
        );
      } catch {}
    }
  }
  function poll() {
    if (polling) return;
    polling = true;
    function tick() {
      polling = false;
      if (!active && !learning && (!panel.open || panel.closest("[hidden]")))
        return;
      const d = selected();
      if (!d || d.id !== identity) {
        release();
        status("Controller unavailable. Press a button and scan.");
        return;
      }
      const raw = rawControls(d, setup.bindings);
      if (!raw) {
        release();
        status("Map an available input to each channel.");
        return;
      }
      if (panel.open && !panel.closest("[hidden]"))
        raw.forEach((v, i) => {
          const el = document.getElementById("raw-" + fields[i]);
          const label = v.toFixed(2);
          if (el.textContent !== label) el.textContent = label;
        });
      if (learning) captureRange(setup.ranges, raw);
      if (active) {
        if (!available() || document.hidden) {
          release();
          return;
        }
        const values = driverDemand(raw, setup);
        if (!last || fields.some((k) => last[k] !== values[k])) apply(values);
        last = values;
      }
      polling = true;
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }
  function load() {
    release();
    const d = selected();
    identity = d?.id;
    setup = {
      dead: 6,
      lock: 20,
      inverted: false,
      bindings: ["a0", "b7", "b6"],
    };
    try {
      const saved = JSON.parse(
        localStorage.getItem("kinetic.driver." + identity),
      );
      if (
        Array.isArray(saved?.bindings) &&
        saved.bindings.length === 3 &&
        calibrated(saved.ranges)
      )
        setup = saved;
    } catch {}
    const choices = d
      ? [
          ...Array.from(d.axes, (_, i) => ["Axis " + i, "a" + i]),
          ...Array.from(d.buttons, (_, i) => ["Button " + i, "b" + i]),
        ]
      : [];
    mappings.forEach((el, i) => {
      el.replaceChildren(
        new Option("Select", ""),
        ...choices.map((args) => new Option(...args)),
      );
      el.value = setup.bindings[i];
      el.onchange = () => {
        release();
        setup.bindings = mappings.map((s) => s.value);
        setup.ranges = null;
        status("Calibrate the new mapping.");
        poll();
      };
    });
    $("dead").value = setup.dead;
    $("lock").value = setup.lock;
    $("invert").checked = setup.inverted;
    setup.bindings = mappings.map((el) => el.value);
    readSettings();
    status(
      d
        ? calibrated(setup.ranges)
          ? "Saved calibration loaded."
          : "Ready for calibration."
        : "No controller visible. Use a supported browser on localhost or HTTPS.",
    );
    if (d) poll();
  }
  function scan() {
    $("device").replaceChildren(
      ...devices().map((d) => new Option(d.id, d.index)),
    );
    load();
  }
  $("scan").onclick = scan;
  $("device").onchange = load;
  for (const key of ["dead", "lock", "invert"]) $(key).oninput = readSettings;
  $("learn").onclick = () => {
    if (learning) {
      learning = false;
      $("learn").textContent = "Calibrate";
      readSettings();
      status(
        calibrated(setup.ranges)
          ? "Calibrated. Return controls to neutral."
          : "Insufficient travel. Repeat calibration.",
      );
      return;
    }
    release();
    const d = selected();
    if (!d || d.id !== identity) return status("Scan for a controller first.");
    const values = rawControls(d, setup.bindings);
    if (!values || new Set(setup.bindings).size !== 3)
      return status("Choose three different inputs.");
    setup.ranges = calibration(values);
    learning = true;
    $("learn").textContent = "Finish";
    status("Move all controls through their full ranges, then choose Finish.");
    poll();
  };
  $("arm").onclick = () => {
    if (active) return release();
    const d = selected();
    if (!d || identity !== d.id || learning || !calibrated(setup.ranges))
      return status("Complete calibration first.");
    const raw = rawControls(d, setup.bindings);
    if (!raw || Object.values(driverDemand(raw, setup)).some(Boolean))
      return status("Return all controls to neutral first.");
    if (!available()) return status("Finish the current test first.");
    active = true;
    $("arm").textContent = "Disable";
    status("Enabled. Keyboard or touch driving releases the controller.");
    poll();
  };
  panel.ontoggle = () => {
    if (panel.open) poll();
    else if (learning) release();
  };
  window.addEventListener("gamepaddisconnected", (e) => {
    if (String(e.gamepad.index) === $("device").value) release();
  });
  window.addEventListener("blur", release);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) release();
  });
  scan();
  return { release, refresh: poll };
}
