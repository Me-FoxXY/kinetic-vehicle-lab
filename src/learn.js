import "./learn.css";
import { curriculum, practiceRoutes } from "./lessons.js";
import { createScene } from "./scene.js";
import { download } from "./dyno-panel.js";

const $ = (id) => document.getElementById(id);
const storeKey = "kinetic.lessons.v1";
const fmt = (x) => x.toLocaleString("en-US", { maximumFractionDigits: 2 });
function restore() {
  try {
    const data = JSON.parse(localStorage.getItem(storeKey));
    const records = {};
    for (const l of curriculum) {
      const r = data?.records?.[l.id];
      if (
        r?.version === l.version &&
        Number.isInteger(r.step) &&
        r.step >= 0 &&
        r.step <= l.targets.length
      )
        records[l.id] = {
          version: l.version,
          step: r.step,
          complete: r.complete === true,
        };
    }
    return { last: data?.last, records };
  } catch {
    return { records: {} };
  }
}
function plot(curve, angle) {
  const lo = Math.min(0, ...curve.map((r) => r[1])),
    hi = Math.max(lo + 0.001, ...curve.map((r) => r[1]));
  const span = curve.at(-1)[0] || 1;
  const points = curve
    .map(([t, y]) =>
      [
        +((t / span) * 600).toFixed(2),
        +(64 - (60 * (y - lo)) / (hi - lo)).toFixed(2),
      ].join(","),
    )
    .join(" ");
  $("learn-trace").setAttribute("points", points);
  $("learn-marker").style.display = angle == null ? "none" : "";
  $("learn-marker").setAttribute(
    "transform",
    `translate(${(600 * (angle ?? 0)) / span} 0)`,
  );
  $("learn-scale").textContent =
    fmt(lo) + " – " + fmt(hi) + "   /   0 – " + fmt(span);
}
export function learn(hold) {
  $("projects").insertAdjacentHTML(
    "afterend",
    '<button id="learn-open" aria-haspopup="dialog">Learn</button>',
  );
  document
    .querySelector(".lesson")
    .insertAdjacentHTML(
      "beforeend",
      '<button id="learn-first">Guided practice →</button>',
    );
  $("part-guide").insertAdjacentHTML(
    "afterend",
    '<button id="learn-part" class="full-button">Learn about this part</button>',
  );
  const dialog = document.createElement("dialog");
  dialog.id = "learn";
  dialog.setAttribute("aria-labelledby", "learn-title");
  dialog.innerHTML = `<div class="learn-top"><button id="learn-catalog" aria-expanded="true" aria-controls="learn-aside">Lessons</button><strong>KINETIC <span>/ LEARN</span></strong><span id="learn-count"></span><button id="learn-close" aria-label="Close lessons">✕</button></div>
 <div id="learn-body">
 <aside id="learn-aside"><input type="search" aria-label="Find a lesson" placeholder="Find a lesson…" id="learn-find"><div id="learn-list"></div></aside>
 <article id="learn-content"><div id="learn-index"></div><h2 id="learn-title" tabindex="-1"></h2>
 <div class="learn-grid">
 <div class="learn-visual">
 <div id="learn-stage"><div id="learn-scene"></div><div id="learn-options"><select id="learn-view" aria-label="Practice camera"></select><button id="learn-spin">Play cycle</button></div>
 <span id="learn-angle"></span></div>
 <div class="learn-plot"><div><span id="learn-axis"></span><span id="learn-scale"></span></div><svg viewBox="0 0 600 68" role="img" aria-label="Calculated trace"><path d="M0 64H600 M0 34H600 M0 4H600" stroke="#35414a" stroke-dasharray="3 5"/><polyline id="learn-trace" fill="none" stroke="#69dec5" stroke-width="2.5"/><path id="learn-marker" d="M0 0V68" stroke="#ffad60" stroke-width="3"/></svg></div>
 </div>
 <div class="learn-instructions">
 <div class="learn-switch">${["Try it", "How it works", "How it’s built"].map((t, i) => `<button data-about="${i}">${t}</button>`).join("")}</div>
 <div id="learn-about"></div>
 <div class="learn-exercise"><div id="learn-step"></div><div id="learn-settings"></div><p role="status" id="learn-feedback"></p></div>
 <div id="learn-quiz"></div>
 <details id="learn-route"><summary>Repeat in the simulator</summary><p id="learn-path"></p></details>
 <div class="learn-nav"><button id="learn-back">Back</button><button id="learn-repeat">Restart</button><button id="learn-next">Skip →</button></div>
 </div>
 </div>
 <div class="learn-results"><div><strong>Experiment log</strong><button id="learn-print">Print / PDF</button><button id="learn-export">Export JSON</button></div><div id="learn-table"></div></div>
 <p class="learn-note">Practice uses a separate simulation. Closing restores your workspace. Checkpoints are saved on this device. <span id="learn-storage"></span></p>
 </article></div>`;
  document.body.append(dialog);
  let book = restore(),
    lesson,
    record,
    worker,
    scene,
    result,
    log = [],
    busy = false,
    spinning = false,
    stepAngle = 0,
    frameIndex = 0,
    timer,
    revision = 0;
  const pick = (id) => curriculum.find((l) => l.id === id) ?? curriculum[0];
  function save() {
    book.last = lesson.id;
    try {
      localStorage.setItem(storeKey, JSON.stringify(book));
    } catch {
      $("learn-storage").textContent =
        "Storage unavailable. Progress lasts for this session.";
    }
  }
  function list() {
    const term = $("learn-find").value.trim().toLowerCase();
    let html = "",
      level = "";
    curriculum.forEach((l, i) => {
      if (
        ![l.title, l.control, l.level, l.tags, l.task]
          .join(" ")
          .toLowerCase()
          .includes(term)
      )
        return;
      if (level !== l.level) {
        level = l.level;
        html += `<h3>${level}</h3>`;
      }
      const done = book.records[l.id]?.complete;
      html += `<button data-lesson="${l.id}" aria-current="${l === lesson}"><span>${String(i + 1).padStart(2, "0")}</span>${l.title}${done ? '<em aria-label="Completed">✓</em>' : ""}</button>`;
    });
    $("learn-list").innerHTML = html || "No lessons match.";
    $("learn-count").textContent =
      Object.values(book.records).filter((r) => r.complete).length +
      " / " +
      curriculum.length +
      " complete";
  }
  const narrow = () => matchMedia("(max-width: 920px)").matches;
  function catalog(show) {
    $("learn-aside").hidden = !show;
    $("learn-catalog").setAttribute("aria-expanded", String(show));
    if (narrow()) $("learn-content").inert = show;
    else $("learn-content").inert = false;
  }
  function about(i) {
    for (const b of dialog.querySelectorAll("[data-about]"))
      b.setAttribute("aria-pressed", String(+b.dataset.about === i));
    const path = "src/physics/" + lesson.file + ".js";
    $("learn-about").innerHTML = [
      lesson.task,
      lesson.theory,
      `The practice worker sends <b>${lesson.control}</b> to the solver. Follow <code>${lesson.symbol}</code> in <a href="https://github.com/Me-FoxXY/kinetic-vehicle-lab/blob/main/${path}" target="_blank" rel="noopener">${path}</a>. The worker returns readings and a snapshot to Three.js. Reproduce the checkpoints with <code>node --test tests/lessons.test.js</code>.`,
    ][i];
  }
  function camera() {
    if (!scene || !result) return;
    const view = $("learn-view").value;
    if (result.road) {
      result.road.p.view = view;
      scene.road(result.road, "vehicle", true);
    } else {
      scene.inspect("Valve", false);
      scene.setView(view === "Valve" ? "assembled" : view);
      scene.setSystem(
        {
          oil: "lubrication",
          spark: "combustion",
          fuel: "combustion",
          diesel: "combustion",
          cooling: "temperature",
          boost: "induction",
          exhaust: "exhaust",
          valves: "valvetrain",
        }[lesson.id] ?? "all",
      );
      if (view === "Valve") scene.inspect("Valve", true);
      else if (["spark", "fuel", "diesel"].includes(lesson.id))
        scene.focusCylinder(1);
      else if (["motion", "cycle"].includes(lesson.id)) scene.setCamera("side");
    }
  }
  function replayRoad(s) {
    s.p.view = $("learn-view").value;
    scene?.road(s, "vehicle");
    $("learn-angle").textContent =
      s.p.architecture + " · " + fmt(s.time) + " s · " + fmt(s.speed) + " km/h";
    $("learn-marker").setAttribute(
      "transform",
      `translate(${(600 * s.time) / result.road.time} 0)`,
    );
  }
  function frame(s) {
    stepAngle = s.angle;
    scene?.update(s);
    const c = s.assembly.cylinders[0];
    $("learn-angle").textContent =
      `${s.config.model} · ${c.stroke} · ${fmt(c.angle)}° · ${fmt(c.pressure / 1e5)} bar`;
    $("learn-marker").setAttribute(
      "transform",
      `translate(${(600 * s.angle) / 720} 0)`,
    );
  }
  function stop() {
    spinning = false;
    clearTimeout(timer);
    $("learn-spin").textContent = "Play cycle";
  }
  function draw(res) {
    result = res;
    const road = !!res.road;
    frameIndex = -1;
    $("learn-spin").hidden = lesson.id === "vibration";
    $("learn-spin").textContent = road ? "Replay run" : "Play cycle";
    const views = road
      ? ["Body", "Chassis", "Cutaway"]
      : ["cutaway", "xray", "assembled", "exploded", "Valve"];
    const old = $("learn-view").value;
    $("learn-view").replaceChildren(
      ...views.map(
        (v) =>
          new Option(
            { xray: "X-ray", Valve: "Isolate valve" }[v] ??
              v[0].toUpperCase() + v.slice(1),
            v,
          ),
      ),
    );
    $("learn-view").value = views.includes(old)
      ? old
      : road
        ? "Body"
        : lesson.id === "valves"
          ? "Valve"
          : ["oil", "spark", "fuel", "diesel", "cooling"].includes(lesson.id)
            ? "xray"
            : "cutaway";
    $("learn-axis").textContent = res.axis;
    $("learn-trace").parentElement.setAttribute(
      "aria-label",
      res.axis + " over this sample",
    );
    plot(
      res.curve,
      lesson.id === "vibration" ? null : res.road ? 720 : res.engine.angle,
    );
    if (road)
      $("learn-angle").textContent =
        res.road.p.architecture +
        " · " +
        fmt(res.road.time) +
        " s · " +
        fmt(res.road.speed) +
        " km/h";
    else {
      scene?.road(null, null);
      frame(res.engine);
    }
    camera();
  }
  function table() {
    $("learn-print").disabled = $("learn-export").disabled = !log.length;
    $("learn-table").innerHTML = !log.length
      ? "Choose a setting to take a reading."
      : `<table><thead><tr><th>${lesson.control}</th>${log[0].readings.map(([k, , u]) => `<th>${k} <small>${u}</small></th>`).join("")}</tr></thead><tbody>${log.map((row) => `<tr><td>${row.value} ${lesson.unit}</td>${row.readings.map(([, v]) => `<td>${fmt(v)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  }
  function steps() {
    const { targets, unit } = lesson,
      i = record.step;
    $("learn-step").textContent =
      i === targets.length
        ? "Check your understanding"
        : `${i + 1} / ${targets.length}   ·   Set ${lesson.control.toLowerCase()} to ${targets[i]} ${unit}`;
    $("learn-settings").innerHTML = targets
      .map(
        (v, j) =>
          `<button data-setting="${j}" class="${j === i ? "target" : ""}" ${busy || j > i ? "disabled" : ""}>${v} ${unit}${j < i ? " ✓" : ""}</button>`,
      )
      .join("");
    $("learn-back").disabled = busy || !i;
    $("learn-spin").disabled = busy || !result || !worker;
    $("learn-quiz").replaceChildren();
    if (i === targets.length && !busy) {
      const choices = [lesson.right, lesson.wrong];
      if (curriculum.indexOf(lesson) % 2) choices.reverse();
      $("learn-quiz").innerHTML =
        `<strong>${lesson.question}</strong>${choices.map((t) => `<button data-answer="${t === lesson.right}">${t}</button>`).join("")}`;
    }
    $("learn-next").textContent = record.complete ? "Next lesson →" : "Skip →";
  }
  function terminate() {
    revision++;
    stop();
    worker?.terminate();
    worker = null;
    busy = false;
  }
  function solve(index, restoring = false) {
    stop();
    busy = true;
    steps();
    const value = lesson.targets[index];
    $("learn-feedback").textContent = restoring
      ? "Restoring readings…"
      : "Computing…";
    const ticket = ++revision;
    const channel = (worker ??= new Worker(
      new URL("./physics/practice-worker.js", import.meta.url),
      { type: "module" },
    ));
    const fail = (msg) => {
      if (ticket !== revision) return;
      terminate();
      $("learn-feedback").textContent = msg;
      steps();
    };
    channel.onerror = () =>
      fail("The calculation stopped. Retry the highlighted setting.");
    channel.onmessage = ({ data }) => {
      if (ticket !== revision) return;
      if (data.error) return fail(data.error);
      if (data.road) {
        if (spinning) {
          replayRoad(data.road);
          if (data.road.time >= result.road.time) {
            stop();
            frameIndex = -1;
            $("learn-spin").textContent = "Replay run";
          } else
            timer = setTimeout(
              () => channel.postMessage({ angle: ++frameIndex }),
              45,
            );
        }
        return;
      }
      if (data.frame) {
        if (spinning) {
          frame(data.frame);
          timer = setTimeout(
            () => channel.postMessage({ angle: stepAngle + 6 }),
            60,
          );
        }
        return;
      }
      if (data.id !== lesson.id || data.value !== value) return;
      const r = data.result;
      if (index === record.step && !restoring) {
        record.step++;
        save();
      }
      if (!restoring || record.step)
        log[index] = {
          value,
          readings: r.readings,
          curve: r.curve,
          axis: r.axis,
          report: r.report,
          config: r.engine?.config ?? r.road?.p,
        };
      table();
      if (restoring && index + 1 < record.step) return solve(index + 1, true);
      busy = false;
      draw(r);
      steps();
      $("learn-feedback").textContent = !record.step
        ? "Preview · choose the highlighted setting to record it."
        : record.complete
          ? "Lesson complete · review your readings below."
          : record.step === lesson.targets.length
            ? "Compare the rows below, then choose an answer."
            : `Recorded ${value} ${lesson.unit}. Predict the next result.`;
      if (!restoring)
        dialog
          .querySelector("[data-setting].target,[data-answer]")
          ?.focus({ preventScroll: true });
    };
    channel.postMessage({ id: lesson.id, value });
  }
  function openLesson(l, repeat = false) {
    terminate();
    lesson = l;
    if (repeat) delete book.records[l.id];
    record = book.records[l.id] ??= {
      step: 0,
      complete: false,
      version: l.version,
    };
    save();
    list();
    catalog(!narrow());
    about(0);
    $("learn-content").scrollTop = 0;
    $("learn-index").textContent =
      l.level + "   /   Lesson " + (curriculum.indexOf(l) + 1);
    $("learn-title").textContent = l.title;
    $("learn-path").textContent = practiceRoutes[l.id];
    $("learn-route").open = false;
    $("learn-view").replaceChildren();
    result = null;
    log = [];
    table();
    steps();
    $("learn-title").focus({ preventScroll: true });
    solve(0, true);
  }
  $("learn-settings").onclick = (e) => {
    const index = e.target.dataset.setting;
    if (index != null && !busy) solve(+index);
  };
  $("learn-quiz").onclick = (e) => {
    const answer = e.target.dataset.answer;
    if (!answer) return;
    if (answer === "true") {
      record.complete = true;
      save();
      list();
      $("learn-feedback").textContent =
        "Correct · " + lesson.right + ". Lesson complete.";
      $("learn-next").textContent = "Next lesson →";
      $("learn-next").focus();
    } else {
      $("learn-feedback").textContent =
        "Try again. Review the explanation and your readings.";
      about(1);
    }
  };
  $("learn-print").onclick = () => {
    stop();
    about(1);
    window.print();
  };
  $("learn-export").onclick = () =>
    download(
      "kinetic-" + lesson.id + ".json",
      JSON.stringify(
        {
          lesson: lesson.title,
          version: lesson.version,
          control: lesson.control,
          unit: lesson.unit,
          completed: record.complete,
          log,
        },
        null,
        2,
      ),
      "application/json",
    );
  $("learn-next").onclick = () =>
    openLesson(
      curriculum[(curriculum.indexOf(lesson) + 1) % curriculum.length],
    );
  $("learn-repeat").onclick = () => openLesson(lesson, true);
  $("learn-back").onclick = () => {
    record.step--;
    record.complete = false;
    openLesson(lesson);
  };
  $("learn-view").onchange = camera;
  $("learn-spin").onclick = () => {
    if (spinning) {
      stop();
      $("learn-spin").textContent = "Resume";
      return;
    }
    spinning = true;
    $("learn-spin").textContent = "Pause";
    worker.postMessage({ angle: result.road ? ++frameIndex : stepAngle + 6 });
  };
  matchMedia("(max-width: 920px)").addEventListener("change", () =>
    catalog(!narrow()),
  );
  $("learn-find").oninput = list;
  $("learn-list").onclick = (e) => {
    const el = e.target.closest("[data-lesson]");
    if (el) openLesson(pick(el.dataset.lesson));
  };
  $("learn-catalog").onclick = () => {
    catalog($("learn-aside").hidden);
    if (!$("learn-aside").hidden) $("learn-find").focus();
  };
  for (const b of dialog.querySelectorAll("[data-about]"))
    b.onclick = () => about(+b.dataset.about);
  function start(id) {
    if (dialog.open) return;
    hold(true);
    dialog.showModal();
    $("learn-find").value = "";
    try {
      scene = createScene($("learn-scene"));
    } catch {
      $("learn-storage").textContent =
        "3D unavailable. The calculated traces and readings still work.";
    }
    openLesson(pick(id));
    $("learn-list")
      .querySelector('[aria-current="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }
  $("learn-open").onclick = () => start(book.last);
  $("learn-first").onclick = () => start("motion");
  $("learn-part").onclick = () =>
    start(
      curriculum.find((l) => l.tags.includes($("part").value))?.id ?? "cycle",
    );
  $("learn-close").onclick = () => dialog.close();
  dialog.addEventListener("keydown", (e) => e.stopPropagation());
  dialog.onclose = () => {
    terminate();
    scene?.dispose();
    scene = null;
    $("learn-scene").replaceChildren();
    hold(false);
  };
}
