import "./navigation.css";
const id = (k) => document.getElementById(k);
const one = (s) => document.querySelector(s);
const many = (s) => [...document.querySelectorAll(s)];

const icon = (d) =>
  `<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const lens = icon("M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6");
const expand = icon("M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6");
const compact = matchMedia("(max-width: 970px), (max-height: 635px)");
function reveal(target) {
  const group = target.closest("details");
  if (group) group.open = true;
  const el = target.matches("details")
    ? target.querySelector("summary")
    : target;
  const row = el.closest(".range-control,.lab-slider,.an-tabs") || el;
  row.scrollIntoView({ block: "center", inline: "nearest" });
  if (!el.matches("button,select,input,summary")) el.tabIndex = -1;
  el.focus({ preventScroll: true });
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
    row.animate(
      [{ backgroundColor: "#6b3944" }, { backgroundColor: "transparent" }],
      1100,
    );
}
function jumpMenu(panel, items) {
  const menu = document.createElement("select");
  menu.setAttribute(
    "aria-label",
    "Jump to " + panel.querySelector("h2").textContent + " section",
  );
  menu.add(new Option("Jump to section…", ""));
  for (const [i, [name]] of items.entries()) menu.add(new Option(name, i));
  menu.onfocus = () => {
    for (const [i, [, t]] of items.entries())
      menu.options[i + 1].hidden = t.hidden;
  };
  menu.onchange = () => {
    const target = items[menu.selectedIndex - 1]?.[1];
    if (target && !target.hidden) reveal(target);
    menu.selectedIndex = 0;
  };
  panel.querySelector(".drawer-heading").append(menu);
}
export function navigation() {
  const studio = one(".studio");
  const road = () => ["drivetrain", "vehicle"].includes(studio.dataset.lab);
  const current = () => studio.dataset.lab || "engine";
  const tab = (lab) => one('button[data-lab="' + lab + '"]');
  one(".brand").insertAdjacentHTML(
    "afterend",
    `<button id="explore" aria-haspopup="dialog" title="Explore all tools (Ctrl K)">${lens} Explore <kbd>Ctrl K</kbd></button>`,
  );
  one(".header-actions").insertAdjacentHTML(
    "beforeend",
    `<button id="focus-view" aria-label="Focus mode" aria-pressed="false" title="Hide panels (F)">${expand}<span>Focus</span></button>`,
  );
  studio.insertAdjacentHTML(
    "beforeend",
    `
 <nav id="compact-tools" aria-label="Scene panels">
 <button data-drawer="views" class="engine-tool">Views</button>
 <select id="system-list" class="engine-tool" aria-label="Engine system"></select>
 <button data-drawer="live" class="engine-tool">Live data</button>
 <button data-drawer="service" class="engine-tool">Workshop</button>
 <button data-drawer="drive" class="road-tool">Dashboard</button>
 <select id="camera-list" class="vehicle-tool" aria-label="Vehicle view"></select>
 <button data-drawer="wheels" class="road-tool">Telemetry</button></nav>
 <button id="focus-play"></button><div id="small-stats"><span id="small-name"></span><b id="small-speed"></b><span id="small-extra"></span></div>
 <dialog id="finder" aria-label="Explore simulator tools">
 <div class="finder-search">${lens}<input type="search" id="find-text" placeholder="Search tools, systems and settings" aria-label="Search simulator" autocomplete="off"><button id="exit-find" aria-label="Close search">✕</button></div>
 <div id="find-groups"></div>
 <div id="find-list"></div>
 <div class="find-footer"><span id="find-count" role="status"></span><span>↑ ↓ Navigate &nbsp; Enter Open &nbsp; Esc Close</span></div>
 </dialog>`,
  );
  id("focus-play").onclick = () => id(road() ? "road-pause" : "play").click();
  const dialog = id("finder"),
    input = id("find-text"),
    results = id("find-list");
  const panels = {
    views: one(".view-panel"),
    live: one(".instrument-panel"),
    drive: one(".road-left"),
    wheels: one(".road-right"),
  };
  function fold(value = "") {
    if (!compact.matches) value = "";
    studio.dataset.drawer = value;
    for (const b of many("[data-drawer]:is(button)"))
      b.setAttribute("aria-expanded", String(b.dataset.drawer === value));
  }
  for (const panel of Object.values(panels)) {
    const close = document.createElement("button");
    close.className = "fold-close";
    close.setAttribute("aria-label", "Close panel");
    close.textContent = "✕";
    close.onclick = () => fold();
    panel.prepend(close);
  }
  function closeDrawers() {
    for (const [key, close] of [
      ["monitor", "monitor-close"],
      ["data-panel", "data-close"],
      ["settings-panel", "settings-close"],
      ["road-drawer", "close-road"],
    ]) {
      if (!id(key).hidden) id(close).click();
    }
    fold();
  }
  function focus(on) {
    if (on) closeDrawers();
    studio.classList.toggle("focused", on);
    const playback = id(road() ? "road-pause" : "play");
    id("focus-play").textContent = playback.textContent;
    id("focus-play").disabled = playback.disabled;
    id("focus-view").setAttribute(
      "aria-label",
      on ? "Exit focus mode" : "Focus mode",
    );
    id("focus-view").setAttribute("aria-pressed", String(on));
    id("focus-view").title = on ? "Restore panels (F)" : "Hide panels (F)";
    one("#focus-view span").textContent = on ? "Show panels" : "Focus";
  }
  id("focus-view").onclick = () => focus(!studio.classList.contains("focused"));
  function panel(name) {
    closeDrawers();
    focus(false);
    if (name === "service") id("part-open").click();
    if (name === "views" && !id("parts").hidden) id("part-close").click();
    fold(name);
    const el = panels[name] || panels.views;
    el.scrollTop = 0;
  }
  for (const b of many("#compact-tools button"))
    b.onclick = () => {
      if (studio.dataset.drawer === b.dataset.drawer) fold();
      else panel(b.dataset.drawer);
    };
  for (const b of many(
    ".labs button,#settings-toggle,#road-setup,#monitor-open,#data-toggle",
  )) {
    b.addEventListener(
      "click",
      () => {
        fold();
        focus(false);
        if (b.id === "data-toggle" && !id("monitor").hidden)
          id("monitor-close").click();
        if (b.id === "monitor-open" && !id("data-panel").hidden)
          id("data-close").click();
      },
      true,
    );
  }
  for (const b of many("[data-camera],[data-view]"))
    b.addEventListener("click", () => fold());
  id("part-close").addEventListener("click", () => fold("views"));
  id("part-open").addEventListener("click", () => fold("service"));
  compact.addEventListener("change", () => fold());
  id("viewport").addEventListener("pointerdown", () => fold());
  const systems = many(".systems button");
  let groupEl;
  for (const b of systems) {
    const label = {
      all: "Engine",
      rotating: "Mechanical",
      induction: "Gas exchange",
      ignition: "Combustion",
      lubrication: "Fluids",
      temperature: "Diagnostics",
    }[b.dataset.system];
    if (label) {
      groupEl = document.createElement("optgroup");
      groupEl.label = label;
      id("system-list").append(groupEl);
    }
    groupEl.append(
      new Option(
        b.dataset.system === "all" ? "Systems" : b.textContent,
        b.dataset.system,
      ),
    );
  }
  function syncSystems() {
    for (const [i, b] of systems.entries()) {
      id("system-list").options[i].hidden = b.hidden;
      if (b.classList.contains("active"))
        id("system-list").value = b.dataset.system;
    }
  }
  new MutationObserver(syncSystems).observe(one(".systems"), {
    attributes: true,
    subtree: true,
    attributeFilter: ["class", "hidden"],
  });
  syncSystems();
  id("system-list").onchange = (e) => {
    closeDrawers();
    systems[e.target.selectedIndex].click();
  };
  for (const o of id("driving-camera").options)
    id("camera-list").add(new Option(o.text, o.value));
  id("camera-list").value = id("driving-camera").value;
  id("camera-list").onchange = (e) => {
    closeDrawers();
    id("driving-camera").value = e.target.value;
    id("driving-camera").dispatchEvent(new Event("change"));
  };
  const groups = (key) =>
    many("#" + key + " details").map((g) => [
      g.querySelector("summary").textContent,
      g,
    ]);
  jumpMenu(id("settings-panel"), [
    ["Engine family", id("family")],
    ["Starting & load mode", id("mode")],
    ...groups("settings-panel"),
    ["Calculation model", id("fidelity")],
  ]);
  jumpMenu(id("road-drawer"), [
    ["Powertrain & drive", id("option-propulsion")],
    ...groups("road-drawer"),
  ]);
  jumpMenu(id("monitor"), [
    ["Diagnostics", id("codes")],
    ["Component condition", id("health")],
    ["Sensors", id("sensors")],
    ["Session recorder", id("record")],
    ["Oscilloscope", id("scope")],
    ["Saved setups", id("profiles")],
  ]);
  const stored = "kinetic.tools.v1";
  let pins = [],
    recent = [];
  try {
    const data = JSON.parse(localStorage.getItem(stored));
    if (Array.isArray(data?.pins)) pins = data.pins;
    if (Array.isArray(data?.recent)) recent = data.recent.slice(0, 6);
  } catch {}
  const remember = () => {
    try {
      localStorage.setItem(stored, JSON.stringify({ pins, recent }));
    } catch {}
  };
  const actions = () => [...results.querySelectorAll(".find-action")];
  const labels = [
    "All",
    "Pinned",
    "Recent",
    "Engine",
    "Systems",
    "Vehicle",
    "Analysis",
    "Monitor",
  ];
  let group = "All",
    index = 0,
    entries = [];
  function catalog() {
    entries = [];
    const add = (
      category,
      title,
      desc,
      run,
      words = "",
      lab = "engine",
      searchOnly = false,
    ) => {
      entries.push({
        key: [category, title, desc].join("/"),
        category,
        title,
        desc,
        run,
        lab,
        searchOnly,
        text: [category, title, desc, words].join(" ").toLowerCase(),
      });
    };
    add(
      "Engine",
      "Customize panels",
      "Show instruments or change spacing",
      () => id("panel-customize").click(),
      "layout compact dashboard",
    );
    add(
      "Engine",
      "Learn",
      "Interactive lessons and experiments",
      () => id("learn-open").click(),
      "training tutorial guide practice course beginner",
      current(),
    );
    add(
      "Engine",
      "Projects",
      "Build, import or export a vehicle",
      () => id("projects").click(),
      "builder designs saved architectures motorcycle",
      current(),
    );
    for (const [i, label, terms] of [
      [
        3,
        "Optimize",
        "optimizer experiments brake bias tuning pressure torque efficiency",
      ],
      [1, "Diagnostics", "OBD CAN loom wiring faults"],
      [
        2,
        "Validation reports",
        "residuals uncertainty historical measured CSV",
      ],
    ]) {
      add(
        "Engine",
        label,
        "Projects · " + label,
        () => {
          id("projects").click();
          one(`[data-project="${i}"]`).click();
        },
        terms,
        current(),
      );
    }
    const drawer = (button, el) => () => {
      id(button).click();
      reveal(el);
    };
    const setup = (name, desc, target, words = "") =>
      add("Engine", name, desc, drawer("settings-toggle", id(target)), words);
    setup(
      "Engine family",
      "Change layout or induction",
      "family",
      Array.from(id("family").options, (o) => o.text).join(" "),
    );
    add(
      "Engine",
      "Engineering data",
      "Cycle traces, combustion and CSV",
      drawer("data-toggle", id("chart-mode")),
      "temperature pressure angle velocity power piston fuel",
    );
    for (const option of id("chart-mode").options) {
      add(
        "Engine",
        option.text,
        "Cycle trace",
        () => {
          id("chart-mode").value = option.value;
          drawer("data-toggle", id("chart-mode"))();
        },
        "engineering chart graph plot",
        "engine",
        true,
      );
    }
    add(
      "Engine",
      "Engine workshop",
      "Inspect, isolate and replace parts",
      () => panel("service"),
      "piston cylinder crankshaft measure repair cutaway section spacing",
    );
    setup(
      "Start & operating mode",
      "Cold soak, starter and dynamometer",
      "mode",
      "shutdown free speed idle",
    );
    add(
      "Engine",
      "Oil leak",
      "Adjust the external leak area",
      drawer("settings-toggle", id("oilLeak")),
      "lubrication spillage leakage fault",
    );
    add(
      "Vehicle",
      "Gearbox",
      "Manual, automatic, dual clutch and CVT",
      drawer("road-setup", id("option-transmission")),
      "DCT transmission synchronizer",
      "drivetrain",
    );
    add(
      "Vehicle",
      "Powertrain",
      "Combustion, hybrid and electric",
      drawer("road-setup", id("option-propulsion")),
      "EV drive",
      "vehicle",
    );
    add(
      "Vehicle",
      "Drivetrain",
      "Inspect the gearbox and differential",
      () => {},
      "clutch transmission",
      "drivetrain",
    );
    add(
      "Vehicle",
      "Road test",
      "Launch, steer, brake and log data",
      () => panel("drive"),
      "camera chassis body exploded cutaway wheels csv",
      "vehicle",
    );
    add(
      "Analysis",
      "Dyno sweep",
      "Compare torque and power by RPM",
      () => (id("dyno").scrollTop = 0),
      "horsepower curves",
      "dyno",
    );
    for (const b of many("[data-study]"))
      add(
        "Analysis",
        b.textContent,
        "Engineering analysis",
        () => {
          id("analysis").scrollTop = 0;
          if (b.getAttribute("aria-pressed") !== "true") b.click();
        },
        b.dataset.study,
        "analysis",
      );
    for (const [name, key, tags] of [
      ["Oscilloscope", "scope", "waveforms fault tracing failure replay"],
      ["Sensors & faults", "codes", "diagnostic signals"],
      ["Recording & replay", "record", "session comparison"],
      ["Saved setups", "profiles", "save load profiles"],
      ["Sound & rendering", "render-quality", "resolution performance audio"],
    ])
      add(
        "Monitor",
        name,
        "Monitor",
        drawer("monitor-open", id(key)),
        tags,
        key === "profiles" || !road() ? "engine" : current(),
      );
    for (const [key, category, button, lab] of [
      ["settings-panel", "Engine", "settings-toggle", "engine"],
      ["road-drawer", "Vehicle", "road-setup", "vehicle"],
    ]) {
      for (const [title, g] of groups(key)) {
        const description =
          key === "settings-panel" ? "Engine setup" : "Vehicle setup";
        add(
          category,
          title,
          description,
          drawer(button, g),
          g.id === "panel-controls"
            ? "open hood bonnet doors interior body panels"
            : g.id === "maps"
              ? "lambda fuel map ignition feedback sensors boost"
              : g.id === "brake-bay"
                ? "disc pad caliper replace measure service"
                : "",
          lab,
        );
        for (const range of g.querySelectorAll("input[type=range]")) {
          if (range.closest(".range-control,.lab-slider")?.hidden) continue;
          const label =
            range.getAttribute("aria-label") ||
            range.labels[0]?.textContent.trim();
          if (label)
            add(
              category,
              label,
              title,
              drawer(button, range),
              range.id,
              lab,
              true,
            );
        }
      }
    }
    for (const b of systems)
      if (!b.hidden)
        add(
          "Systems",
          b.textContent === "All" ? "All systems" : b.textContent,
          "Engine overlay",
          () => b.click(),
          b.dataset.system,
        );
    for (const b of many("[data-view]"))
      add("Systems", b.querySelector("span").textContent, "Assembly view", () =>
        b.click(),
      );
    add(
      "Engine",
      "Calculation model",
      "Fidelity and heat transfer",
      drawer("settings-toggle", id("fidelity")),
      "engineering educational",
    );
    add(
      "Engine",
      "Model notes",
      "Assumptions and shortcuts",
      () => id("model-info").click(),
      "help physics",
    );
  }
  function mark() {
    const buttons = actions();
    buttons.forEach((b, i) => b.classList.toggle("chosen", i === index));
    buttons[index]?.scrollIntoView({ block: "nearest" });
  }
  function render() {
    const terms = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const selected = entries.filter(
      (e) =>
        (group === "All" ||
          group === e.category ||
          (group === "Pinned" && pins.includes(e.key)) ||
          (group === "Recent" && recent.includes(e.key))) &&
        (!e.searchOnly ||
          terms.length ||
          pins.includes(e.key) ||
          group === "Recent") &&
        terms.every((t) => e.text.includes(t)),
    );
    if (terms.length) {
      const score = (e) =>
        terms.reduce(
          (s, t) =>
            s +
            (e.title.toLowerCase().includes(t) ? 2 : 0) +
            (e.title.toLowerCase().startsWith(t) ? 1 : 0),
          0,
        );
      selected.sort((a, b) => score(b) - score(a));
    }
    if (!terms.length) {
      // Keep pinned controls first, then tools for the current workspace.
      const rank = (e) =>
        group === "Recent"
          ? recent.indexOf(e.key)
          : pins.includes(e.key)
            ? -1
            : Number(e.lab !== current());
      selected.sort((a, b) => rank(a) - rank(b));
    }
    const locked = tab("vehicle").disabled;
    results.replaceChildren();
    for (const entry of selected) {
      const b = document.createElement("button");
      const off = locked && entry.lab !== "engine";
      const row = document.createElement("div");
      const star = document.createElement("button");
      const pinned = pins.includes(entry.key);
      star.className = "find-pin";
      star.textContent = pinned ? "★" : "☆";
      star.title = (pinned ? "Unpin " : "Pin ") + entry.title;
      star.setAttribute("aria-label", star.title);
      star.setAttribute("aria-pressed", String(pinned));
      star.onclick = () => {
        pins = pinned
          ? pins.filter((k) => k !== entry.key)
          : [...pins, entry.key];
        remember();
        const y = results.scrollTop;
        render();
        results.scrollTop = y;
        input.focus();
      };
      b.className = "find-action";
      b.disabled = off;
      b.innerHTML = "<span></span><small></small><i>↗</i>";
      b.firstChild.textContent = entry.title;
      b.querySelector("small").textContent = off
        ? "Reassemble engine first"
        : entry.desc;
      b.onclick = () => {
        recent = [entry.key, ...recent.filter((k) => k !== entry.key)].slice(
          0,
          6,
        );
        remember();
        dialog.close();
        closeDrawers();
        focus(false);
        if (current() !== entry.lab) tab(entry.lab).click();
        if (current() === entry.lab) entry.run();
      };
      row.append(star, b);
      results.append(row);
    }
    if (!selected.length)
      results.textContent =
        !terms.length && group === "Pinned"
          ? "Select a star beside any tool to pin it here."
          : !terms.length && group === "Recent"
            ? "Open a tool in Explore to see it here."
            : "No matches. Try another term or choose All.";
    id("find-count").textContent = selected.length + " results";
    results.scrollTop = 0;
    index = actions().findIndex((e) => !e.disabled);
    mark();
  }
  function filter(name) {
    group = name;
    for (const b of many("#find-groups button"))
      b.setAttribute("aria-pressed", String(b.textContent === name));
    render();
  }
  for (const name of labels) {
    const b = document.createElement("button");
    b.textContent = name;
    b.onclick = () => filter(name);
    id("find-groups").append(b);
  }
  id("explore").onclick = () => {
    catalog();
    input.value = "";
    dialog.showModal();
    filter("All");
    input.focus();
  };
  id("exit-find").onclick = () => dialog.close();
  dialog.onclick = (e) => {
    if (e.target === dialog) dialog.close();
  };
  input.oninput = render;
  input.onkeydown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      actions()[index]?.click();
    }
    if (["ArrowDown", "ArrowUp"].includes(e.key) && index >= 0) {
      e.preventDefault();
      const buttons = actions(),
        n = buttons.length;
      do {
        index = (index + (e.key === "ArrowUp" ? -1 : 1) + n) % n;
      } while (buttons[index].disabled);
      mark();
    }
  };
  document.addEventListener("keydown", (e) => {
    if (e.altKey || one("dialog[open]")) return;
    const editing = e.target.closest("input,textarea,select,[contenteditable]");
    if (
      ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") ||
      (!editing && e.key === "/")
    ) {
      e.preventDefault();
      id("explore").click();
    } else if (e.key === "Escape") {
      if (studio.classList.contains("focused")) focus(false);
      else if (!id("dimension").hidden) id("dimension").click();
      else if (
        !id("parts").hidden &&
        id("settings-panel").hidden &&
        id("data-panel").hidden &&
        id("monitor").hidden
      ) {
        id("part-close").click();
        fold();
      } else closeDrawers();
    } else if (
      !editing &&
      !e.ctrlKey &&
      !e.metaKey &&
      e.key.toLowerCase() === "f" &&
      (road() || current() === "engine")
    )
      id("focus-view").click();
  });
}
