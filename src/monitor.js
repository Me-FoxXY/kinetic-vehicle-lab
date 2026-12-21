import "./monitor.css";
import { scopeFrame, scopePanel, faultList } from "./scope.js";
import { engineAudio } from "./engine-sound.js";
const $ = (id) => document.getElementById(id);
const f = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : "—");
const line = (k, v) => `<div><span>${k}</span><b>${v}</b></div>`;
export function drawPV(canvas, samples, c, reference = []) {
  canvas.setAttribute(
    "aria-label",
    "Cylinder pressure in bar versus volume in cubic centimetres",
  );
  const { width: w, height: h } = canvas.getBoundingClientRect(),
    scale = Math.min(2, devicePixelRatio);
  if (
    canvas.width !== Math.round(w * scale) ||
    canvas.height !== Math.round(h * scale)
  ) {
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (!samples.length) return;
  const all = reference.length ? samples.concat(reference) : samples;
  const high = Math.ceil(Math.max(...all.map((x) => x.pressure)) / 1e6) * 10;
  const volume = Math.ceil(Math.max(...all.map((x) => x.volume)) * 1e4) * 100;
  const x = (v) => 40 + (v * 1e6 * (w - 54)) / volume,
    y = (p) => h - 27 - ((p / 1e5) * (h - 45)) / high;
  ctx.fillStyle = "#a5b4ba";
  ctx.font = "11px system-ui";
  for (let i = 0; i <= 4; i++) {
    const xx = x((volume * i) / 4e6),
      yy = y((high * i * 1e5) / 4);
    ctx.beginPath();
    ctx.moveTo(40, yy);
    ctx.lineTo(w - 14, yy);
    ctx.moveTo(xx, 18);
    ctx.lineTo(xx, h - 27);
    ctx.strokeStyle = "#384044";
    ctx.stroke();
    ctx.fillText(f((high * i) / 4, 1), 4, yy + 4);
    ctx.fillText(f((volume * i) / 4, 0), xx - 10, h - 10);
  }
  ctx.fillText("Pressure (bar) · Volume (cm³)", 44, 11);
  if (reference.length) {
    ctx.save();
    ctx.beginPath();
    reference.forEach((r, i) =>
      ctx[i ? "lineTo" : "moveTo"](x(r.volume), y(r.pressure)),
    );
    ctx.strokeStyle = "#6be2cd";
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.restore();
  }
  ctx.lineWidth = 2;
  samples.forEach((a, i) => {
    if (!i) return;
    const b = samples[i - 1];
    ctx.beginPath();
    ctx.moveTo(x(b.volume), y(b.pressure));
    ctx.lineTo(x(a.volume), y(a.pressure));
    ctx.strokeStyle = ["#63d7cf", "#b0a5ff", "#ffa366", "#8da6c1"][
      Math.floor((b.angle * 4) / samples.at(-1).angle)
    ];
    ctx.stroke();
  });
  if (c) {
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(x(c.volume), y(c.pressure), 4, 0, Math.PI * 2);
    ctx.fill();
  }
}
export function monitorPanel(labs, send, engineFrame, loadEngine) {
  $("model-info").insertAdjacentHTML(
    "beforebegin",
    '<button id="monitor-open" aria-expanded="false" aria-controls="monitor">Monitor</button>',
  );
  document.querySelector(".studio").insertAdjacentHTML(
    "beforeend",
    `<aside id="monitor" class="glass" hidden>
 <div class="drawer-heading"><h2>Monitor</h2><button id="sound" aria-pressed="false">Sound off</button><button id="monitor-close" aria-label="Close monitor">✕</button></div>
 <div class="lab-row tape"><select id="render-quality" aria-label="Rendering quality"><option value="auto">Adaptive</option><option value="quality">High detail</option><option value="performance">Performance</option></select><small id="render-stats">Sampling frames…</small></div>
 <div class="lab-row tape"><label for="sound-mix">Sound mix</label><select id="sound-mix"><option value="all">All sources</option><option value="engine">Engine & exhaust</option><option value="drive">Drivetrain</option><option value="tyres">Tyre contact</option></select></div>
 <div class="lab-kicker" id="monitor-mode"></div>
 <div id="codes"></div>
 <section id="health"><div class="lab-kicker">COMPONENT CONDITION</div><div id="health-bars"></div><div id="health-history"></div></section>
 <div class="road-rows" id="sensors"></div>
 <div id="tyre-state"></div>
 <div class="lab-kicker">SESSION RECORDER</div>
 <div class="lab-row tape"><button id="record">Record</button><button id="replay">Replay</button><button id="live">Live</button></div>
 <section id="scope"></section>
 <input type="range" id="seek-record" aria-label="Recording frame" min="0" max="0" value="0">
 <div id="tape-state"></div><div class="road-rows" id="comparison"></div>
 <section id="profiles"><div class="lab-kicker">SAVED SETUPS</div>
 <div class="lab-row tape"><input type="text" placeholder="Setup name" maxlength="36" aria-label="Setup name" id="setup-name"><button id="save-profile">Save</button></div>
 <div class="lab-row tape"><select id="profile" aria-label="Saved setup"></select><button id="load-profile">Load</button></div>
 <small id="profile-status" role="status">Saves engine and vehicle settings in this browser. Loading starts a fresh test.</small></section>
 </aside>`,
  );
  const audio = engineAudio($("sound"), $("sound-mix")),
    panel = $("monitor"),
    key = "kinetic.setups.v1";
  let deadline,
    latest,
    previous = [],
    recent = [],
    frames = [],
    recording = false,
    playing = false,
    review = false,
    road = false,
    start = 0,
    last = -Infinity,
    refresh = -Infinity,
    clock = 0;
  const scope = scopePanel($("scope"), (i) => {
    playing = false;
    seek(i);
  });
  function buttons() {
    if (!panel.hidden) {
      if (!frames.length && !recording)
        scope(recent, recent.length - 1, true, road, true);
      else
        scope(
          frames,
          Math.min(frames.length - 1, Number($("seek-record").value)),
          recording,
          road,
        );
    }
    $("record").textContent = recording ? "Stop" : "Record";
    $("record").disabled = review;
    $("replay").disabled = !frames.length || recording;
    $("live").disabled = !review;
    $("replay").textContent = playing ? "Pause" : "Replay";
    $("seek-record").disabled = recording || !frames.length;
    $("seek-record").max = Math.max(0, frames.length - 1);
    $("monitor-open").classList.toggle("capturing", recording);
    $("tape-state").textContent = frames.length
      ? `${recording ? "Recording" : review ? "Replay" : "Captured"} · ${f(frames[+$("seek-record").value]?.at / 1000)} / ${f(frames.at(-1).at / 1000)} s · ${frames.length} frames`
      : "Up to 30 seconds · 10 frames/s";
  }
  function read(a) {
    if (!a || panel.hidden) return;
    const s = road ? a.engine : a,
      t = s.systems;
    $("monitor-mode").textContent =
      `${s.config.model} · ${s.config.induction.toUpperCase()} · ${f(s.rpm, 0)} RPM`;
    const faults = faultList(a);
    $("codes").innerHTML = faults.length
      ? faults.map((c) => `<div>${c.code} · ${c.label}</div>`).join("")
      : "<span>No active fault codes</span>";
    const c = s.condition;
    const stats = [
      ["Bearing", Math.max(c.bearing, s.config.bearingFault / 100, s.wear)],
      ...(s.config.period === 1080
        ? []
        : [
            ["Piston", Math.max(c.scuff, s.config.pistonFault / 100)],
            ["Rod fatigue", Math.max(...c.fatigue)],
          ]),
      ...(s.config.period === 720
        ? [
            ["Valve", Math.max(c.valve, s.config.valveLeak / 100)],
            ["Timing drive", Math.max(c.chain, s.config.chainFault / 100)],
          ]
        : []),
    ];
    $("health-bars").innerHTML = stats
      .map(
        ([k, v]) =>
          `<div><span>${k}</span><meter min="0" max="1" low=".35" high=".75" optimum="0" value="${v}"></meter><span>${f(100 * v, 2)}%</span></div>`,
      )
      .join("");
    $("health-history").innerHTML = c.events
      .slice()
      .reverse()
      .map((e) => `<div><b>${f(e.time, 2)} s</b> ${e.name}</div>`)
      .join("");
    $("sensors").innerHTML =
      (road && a.p.propulsion !== "Combustion"
        ? line(
            "Motor",
            f(a.pack.rpm, 0) + " RPM · " + f(a.pack.shaftW / 1000) + " kW",
          ) +
          line(
            "Traction battery",
            f(a.pack.soc * 100, 2) + "% · " + f(a.pack.temp) + " °C",
          ) +
          line(
            "Used / recovered",
            f(a.pack.usedWh, 2) + " / " + f(a.pack.recoveredWh, 2) + " Wh",
          )
        : "") +
      (s.config.ecu
        ? line(
            "Fuel trim / retard",
            f(t.fuelTrim) + "% / " + f(t.feedback.retard) + "°",
          )
        : "") +
      line(
        "Bearing / oil film",
        f(s.thermal.bearing - 273.15) +
          " °C · " +
          f(s.oil.filmMicrons, 2) +
          " µm",
      ) +
      line(
        "Friction / oil return",
        f(s.assembly.metrics.frictionWatts / 1000, 2) +
          " kW · " +
          f(s.oil.returnLps * 60) +
          " L/min",
      ) +
      line(
        "Boost / manifold",
        f(t.boost) + " / " + f(s.manifold / 1000) + " kPa",
      ) +
      (t.rotorRPM ? line("Compressor speed", f(t.rotorRPM, 0) + " RPM") : "") +
      line(
        "Charge temp / exhaust flow",
        f(t.chargeTemp) + " °C · " + f(t.exhaustFlow * 1000, 0) + " g/s",
      ) +
      line("Exhaust backpressure", f(t.exhaustBackpressure) + " kPa") +
      (s.config.model === "D4"
        ? line(
            "Diesel rail / cetane",
            s.config.rail + " bar · " + s.config.cetane,
          )
        : line(
            "Target AFR / spark",
            f(t.afr) + " · " + f(t.spark, 0) + "° BTDC",
          )) +
      line(
        s.config.period === 720
          ? "Lift / intake advance"
          : "Shaft cycle / firing interval",
        s.config.period === 720
          ? f(t.lift * 9, 2) + " mm · " + t.intakeAdvance + "°"
          : s.config.period + "° / " + s.assembly.interval + "°",
      ) +
      line(
        "System / battery",
        f(t.voltage) + " V · " + f(t.soc * 100, 2) + "%",
      ) +
      line(
        "Alternator / battery",
        f(t.generation, 0) + " / " + f(t.batteryWatts, 0) + " W",
      ) +
      line(
        "Coolant / remaining",
        f(s.thermal.coolant - 273.15) +
          " °C · " +
          f(8 * (1 - t.coolantLoss / 100), 2) +
          " L",
      ) +
      line(
        "Oil / damage",
        f(s.oil.pressure / 1e5) + " bar · " + f(s.damage * 100, 2) + "%",
      );
    $("tyre-state").innerHTML = road
      ? `<table><thead><tr><th></th><th>Tyre °C</th><th>kPa</th><th>Wear %</th><th>Disc °C</th></tr></thead><tbody>${a.wheels.map((w, i) => `<tr><td>${["FL", "FR", "RL", "RR"][i]}</td><td>${f(w.temperature)}</td><td>${f(w.pressure, 0)}</td><td>${f(100 * w.wear, 3)}</td><td>${f(w.brakeTemp)}</td></tr>`).join("")}</tbody></table><div class="road-rows">${line(
          "Front camber L / R",
          a.wheels
            .slice(0, 2)
            .map((w) => f((w.camber * 180) / Math.PI, 2))
            .join(" / ") + "°",
        )}${line("Max deflection", f(Math.max(...a.wheels.map((w) => w.deflection)) * 1000) + " mm")}${line("Worst brake fade", f(100 * (1 - Math.min(...a.wheels.map((w) => w.fade)))) + "%")}</div>`
      : "";
  }
  function compare() {
    const max = (list, fn) => Math.max(...list.map((x) => fn(x.s)));
    const power = (s) =>
      road ? s.combinedKW : s.assembly.metrics.power / 1000;
    const item = (name, fn, u) =>
      line(
        name,
        (previous.length ? f(max(previous, fn)) + " → " : "") +
          f(max(frames, fn)) +
          " " +
          u,
      );
    $("comparison").innerHTML = frames.length
      ? item("Peak power", power, "kW") +
        item(
          road ? "Top speed" : "Peak torque",
          (s) => (road ? s.speed : s.assembly.metrics.torque),
          road ? "km/h" : "N·m",
        ) +
        (previous.length ? "<small>Previous recording → current</small>" : "")
      : "";
  }
  function stop() {
    clearTimeout(deadline);
    recording = false;
    playing = false;
    buttons();
    compare();
  }
  function live() {
    if (!review) return;
    review = playing = false;
    if (road) {
      labs.roadFrame(latest);
      labs.resume();
    } else {
      engineFrame(latest);
      send("running", latest.running);
    }
    read(latest);
    buttons();
  }
  function reset() {
    stop();
    live();
    audio(null, false);
    frames = [];
    previous = [];
    recent = [];
    latest = null;
    buttons();
    compare();
    open(false);
  }
  function open(on) {
    panel.hidden = !on;
    $("monitor-open").setAttribute("aria-expanded", on);
    if (!on) {
      recent = [];
      live();
      return;
    }
    if (!$("settings-panel").hidden) $("settings-close").click();
    $("road-drawer").hidden = true;
    $("profiles").hidden = !labs.engine();
    if (!frames.length && !recording && latest)
      recent = [scopeFrame(latest, performance.now())];
    read(review ? frames[+$("seek-record").value]?.s : latest);
    buttons();
  }
  for (const id of ["settings-toggle", "road-setup"])
    $(id).addEventListener("click", () => open(false));
  $("monitor-open").onclick = () => open(panel.hidden);
  $("monitor-close").onclick = () => open(false);
  $("record").onclick = () => {
    if (recording) {
      stop();
      return;
    }
    if (frames.length) previous = frames;
    frames = [];
    recent = [];
    last = -Infinity;
    start = performance.now();
    recording = true;
    deadline = setTimeout(stop, 30000);
    buttons();
    compare();
  };
  function seek(i) {
    if (!frames[i]) return;
    if (!review) {
      review = true;
      if (road) labs.suspend();
      else send("running", false);
    }
    const frame = frames[i].s;
    if (road) labs.roadFrame(frame);
    else engineFrame(frame);
    $("seek-record").value = i;
    read(frame);
    buttons();
    audio(road ? frame.engine : frame, playing, road ? frame : null);
  }
  let heldAt;
  function tick() {
    if (!playing || heldAt !== undefined) return;
    const elapsed = performance.now() - clock;
    let i = +$("seek-record").value;
    while (frames[i + 1]?.at <= elapsed) i++;
    if (elapsed >= frames.at(-1).at) {
      playing = false;
      seek(frames.length - 1);
      return;
    }
    if (i !== +$("seek-record").value) seek(i);
    requestAnimationFrame(tick);
  }
  $("seek-record").oninput = (e) => {
    playing = false;
    seek(+e.target.value);
  };
  $("replay").onclick = () => {
    if (playing) {
      playing = false;
      audio(null, false);
      buttons();
      return;
    }
    const i =
      review && +$("seek-record").value < frames.length - 1
        ? +$("seek-record").value
        : 0;
    playing = true;
    seek(i);
    clock = performance.now() - frames[i].at;
    tick();
  };
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (review && !panel.contains(e.target) && !e.target.closest("canvas"))
        live();
    },
    true,
  );
  const setups = () => {
    try {
      return JSON.parse(localStorage.getItem(key) || "[]");
    } catch {
      return [];
    }
  };
  function options() {
    $("profile").replaceChildren(
      ...setups().map((p, i) => new Option(p.name, i)),
    );
    $("load-profile").disabled = !$("profile").options.length;
  }
  options();
  $("save-profile").onclick = () => {
    if (!latest || road) return;
    const items = setups(),
      name =
        $("setup-name").value.trim() ||
        latest.config.model + " · " + (items.length + 1);
    items.unshift({ name, engine: latest.config, vehicle: labs.profile() });
    try {
      localStorage.setItem(key, JSON.stringify(items));
      options();
      $("profile-status").textContent = "Saved " + name;
    } catch {
      $("profile-status").textContent = "Storage unavailable";
    }
  };
  $("load-profile").onclick = () => {
    const item = setups()[+$("profile").value];
    if (!item) return;
    labs.setProfile(item.vehicle);
    loadEngine(item.engine);
  };
  buttons();
  return {
    reset,
    lessonHold(on) {
      if (on) {
        heldAt = performance.now();
        audio(null, false);
        return;
      }
      const delay = performance.now() - heldAt;
      heldAt = undefined;
      if (recording) start += delay;
      if (playing) {
        clock += delay;
        requestAnimationFrame(tick);
      }
    },
    feed(s, isRoad) {
      if (heldAt !== undefined) return true;
      if (review) return true;
      latest = s;
      road = isRoad;
      const now = performance.now();
      audio(road ? s.engine : s, road ? s.playing : s.running, road ? s : null);
      if (
        !panel.hidden &&
        !recording &&
        !frames.length &&
        now - (recent.at(-1)?.at ?? -Infinity) >= 98
      ) {
        recent.push(scopeFrame(s, now, recent.at(-1)));
        if (recent.length > 100) recent.shift();
        scope(recent, recent.length - 1, true, road, true);
      }
      const sample = recording && scopeFrame(s, now - start, frames.at(-1));
      if (sample && (now - last >= 98 || sample.events.length)) {
        frames.push(sample);
        last = now;
        $("seek-record").max = frames.length - 1;
        $("seek-record").value = frames.length - 1;
        buttons();
        if (
          now - start >= 30000 ||
          frames.length >= 300 ||
          (sample.events.length &&
            (s.box?.fault ||
              sample.active.includes("SIM15") ||
              sample.active.includes("SIM09")))
        )
          stop();
      }
      if (now - refresh > 125 || !(road ? s.playing : s.running)) {
        read(s);
        refresh = now;
      }
      return false;
    },
  };
}
