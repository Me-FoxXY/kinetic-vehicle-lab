import "./studio-ui.css";

const byId = (id) => document.getElementById(id);
const outline = (path) =>
  `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${path}"/></svg>`;
const icons = {
  assembled: "M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10",
  exploded: "M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
  cutaway: "M3 7l9-5 9 5v4l-9 5v6l-9-5zM3 7l9 5 9-5M12 12v4m4-1v5l5-3v-6",
  xray: "M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5M6 12q6-10 12 0-6 10-12 0M11 12a1 1 0 1 1 2 0 1 1 0 1 1-2 0",
  wireframe: "M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 2v20M3 17l9-5 9 5",
};
const sections = {
  camera: "Camera presets",
  tach: "RPM dial",
  metrics: "Torque, power and fuel",
  order: "Firing order",
  readout: "Pressure and temperature",
  cycle: "Combustion timeline",
  trend: "Live trend in Engineering mode",
};
const storageKey = "kinetic.panels.v1";
export function setupStudio(seek) {
  const studio = document.querySelector(".studio");
  const live = document.querySelector(".instrument-panel");
  for (const b of document.querySelectorAll(".view-options button"))
    b.insertAdjacentHTML("afterbegin", outline(icons[b.dataset.view]));
  live
    .querySelector(".panel-caption")
    .insertAdjacentHTML(
      "beforeend",
      `<button id="panel-customize" title="Customize panels" aria-label="Customize panels">${outline("M3 7h5m4 0h9M3 17h9m4 0h5M8 4h4v6H8zM12 14h4v6h-4z")}</button>`,
    );
  studio.insertAdjacentHTML(
    "beforeend",
    `<dialog id="panel-layout" aria-labelledby="layout-title">
 <form method="dialog"><header><h2 id="layout-title">Engine panels</h2><button aria-label="Close panel settings">×</button></header>
 ${Object.entries(sections)
   .map(
     ([id, text]) =>
       `<label><input type="checkbox" data-section="${id}">${text}</label>`,
   )
   .join("")}
 <label><input type="checkbox" id="panel-density">Compact spacing</label>
 <fieldset><legend>Quick inspection</legend>${["combustion", "lubrication", "stress"].map((key, i) => `<select data-shortcut="${key}" aria-label="Shortcut ${i + 1}"></select>`).join("")}</fieldset>
 <div><button type="button" id="layout-reset">Restore defaults</button><button>Done</button></div></form></dialog>`,
  );
  const dialog = byId("panel-layout");
  byId("panel-customize").onclick = () => dialog.showModal();
  const picks = [...dialog.querySelectorAll("[data-shortcut]")];
  const names = {
    combustion: "Burn",
    lubrication: "Oil",
    stress: "Loads",
    cooling: "Cooling",
    pressure: "Gas",
    temperature: "Heat",
    rotating: "Crank",
    induction: "Intake",
    exhaust: "Outlet",
    ignition: "Spark",
    valvetrain: "Valve",
    damage: "Wear",
    all: "All",
  };
  for (const el of picks)
    for (const key of Object.keys(names)) {
      const source = document.querySelector(`[data-system="${key}"]`);
      el.add(new Option(source.textContent, key));
    }
  const apply = (settings) => {
    for (const [i, el] of picks.entries()) {
      const choice = settings?.shortcuts?.[i];
      el.value = Object.hasOwn(names, choice) ? choice : el.dataset.shortcut;
      el.dataset.caption = names[el.value];
    }
    dialog.dispatchEvent(new Event("shortcuts"));
    for (const el of dialog.querySelectorAll("[data-section]")) {
      const name = el.dataset.section;
      el.checked = settings?.[name] !== false;
      studio.classList.toggle("hide-" + name, !el.checked);
    }
    byId("panel-density").checked = settings?.dense === true;
    studio.classList.toggle("dense", byId("panel-density").checked);
  };
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(storageKey));
  } catch {}
  apply(saved);
  const persist = (settings) => {
    apply(settings);
    try {
      localStorage.setItem(storageKey, JSON.stringify(settings));
    } catch {}
  };
  dialog.onchange = () => {
    const settings = {
      shortcuts: picks.map((el) => el.value),
      dense: byId("panel-density").checked,
    };
    for (const el of dialog.querySelectorAll("[data-section]"))
      settings[el.dataset.section] = el.checked;
    persist(settings);
  };
  byId("layout-reset").onclick = () => persist({});
  const timeline = document.createElement("section");
  timeline.className = "glass";
  timeline.id = "cycle-card";
  timeline.hidden = true;
  timeline.innerHTML = `<div><strong id="cycle-title"></strong><span id="cycle-stage"></span><output id="cycle-deg" for="cycle-angle"></output></div>
 <input id="cycle-angle" type="range" min="0" step="1" aria-label="Selected chamber cycle angle" title="Drag to pause and inspect this cycle">
 <div class="cycle-numbers">${["Injected", "Vapour", "Burned", "Heat release", "Exhaust"].map((label) => `<span>${label}<b></b></span>`).join("")}</div>`;
  const slider = timeline.querySelector("input");
  let dragging = false;
  slider.onpointerdown = () => (dragging = true);
  slider.onlostpointercapture =
    slider.onpointercancel =
    slider.onchange =
      () => (dragging = false);
  slider.oninput = () => seek(+slider.value);
  const compact = matchMedia("(max-width:970px),(max-height:635px)");
  const place = () =>
    compact.matches
      ? live.querySelector(".quick-events").before(timeline)
      : studio.append(timeline);
  place();
  compact.addEventListener("change", place);
  const values = timeline.querySelectorAll("b");
  return (s, c, id, visible) => {
    timeline.hidden = !visible;
    if (!visible) return;
    const period = s.config.period;
    slider.disabled = s.stopped;
    slider.max = period - 1;
    if (!dragging) slider.value = Math.round(c.angle) % period;
    byId("cycle-title").textContent =
      (period === 1080 ? "Face " : "Cylinder ") + id;
    byId("cycle-stage").textContent = c.process;
    byId("cycle-deg").textContent = Math.round(c.angle) + "° / " + period + "°";
    const number = (n, k, unit) =>
      Number.isFinite(n) ? n.toFixed(k) + " " + unit : "—";
    const data = [
      number(c.injectedFuel * 1e6, 1, "mg"),
      number(c.vaporizedFuel * 1e6, 1, "mg"),
      number(c.burned * 100, 1, "%"),
      number(c.heatReleaseRate / 1000, 1, "kW"),
      number(c.exhaustMassFlow * 1000, 1, "g/s"),
    ];
    data.forEach((v, i) => (values[i].textContent = v));
  };
}
