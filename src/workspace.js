import "./workspace.css";

const key = "kinetic.workspace.v1",
  compact = matchMedia("(max-width:970px),(max-height:635px)");
const id = (name) => document.getElementById(name);
const clamp = (n) => Math.min(1, Math.max(0, n || 0));
const grip = `<span class="grip" title="Drag to reposition" aria-hidden="true">⠿</span>`;
const fold = (name) =>
  `<button type="button" class="fold-panel" aria-label="Toggle ${name}" aria-expanded="true" title="Collapse panel">−</button>`;
export function workspace() {
  const studio = document.querySelector(".studio"),
    left = document.querySelector(".view-panel"),
    right = document.querySelector(".instrument-panel");
  const panels = { views: left, live: right };
  left.insertAdjacentHTML(
    "afterbegin",
    `<div class="workspace-head">${grip}<select id="workspace-mode" aria-label="Engine workspace"><option value="explore">Beginner</option><option value="engineering">Engineering</option><option value="workshop">Workshop</option></select>${fold("views")}</div>`,
  );
  const head = right.querySelector(".panel-caption");
  head.classList.add("workspace-head");
  head.prepend(document.createRange().createContextualFragment(grip));
  head.insertAdjacentHTML("beforeend", fold("instruments"));
  const select = id("workspace-mode");
  const shortcuts = [
    [
      "Burn",
      "Inspect combustion",
      () => document.querySelector("[data-system=combustion]").click(),
    ],
    [
      "Oil",
      "Inspect lubrication",
      () => document.querySelector("[data-system=lubrication]").click(),
    ],
    [
      "Loads",
      "Inspect connecting rod stress",
      () => document.querySelector("[data-system=stress]").click(),
    ],
  ];
  id("views").insertAdjacentHTML(
    "afterbegin",
    `<nav class="shortcuts" aria-label="Quick inspection">${shortcuts.map(([name, title]) => `<button title="${title}">${name}</button>`).join("")}</nav><p class="lesson">Drag the engine to orbit. Choose Cutaway to see inside, then Burn to follow one cycle.</p>`,
  );
  const buttons = [...left.querySelectorAll(".shortcuts button")];
  buttons.forEach(
    (b, i) =>
      (b.onclick = () => {
        shortcuts[i][2]();
        if (compact.matches) left.querySelector(".fold-close").click();
      }),
  );
  const syncShortcuts = () => {
    const active = document.querySelector(".systems .active")?.dataset.system;
    buttons.forEach((b, i) =>
      b.setAttribute(
        "aria-pressed",
        String(["combustion", "lubrication", "stress"][i] === active),
      ),
    );
    buttons[2].hidden = document.querySelector("[data-system=stress]").hidden;
  };
  new MutationObserver(syncShortcuts).observe(
    document.querySelector(".systems"),
    { subtree: true, attributes: true, attributeFilter: ["class", "hidden"] },
  );
  syncShortcuts();
  let settings = {};
  try {
    settings = JSON.parse(localStorage.getItem(key)) || {};
  } catch {}
  let mode = settings.mode === "explore" ? "explore" : "engineering";
  const save = () => {
    try {
      localStorage.setItem(key, JSON.stringify(settings));
    } catch {}
  };
  const bounds = (el) => {
    const style = getComputedStyle(studio);
    const edge = parseFloat(style.getPropertyValue("--bar")) + 7;
    const bottom = parseFloat(style.getPropertyValue("--bottom"));
    return {
      x: Math.max(1, studio.clientWidth - el.offsetWidth - 24),
      top: edge,
      y: Math.max(1, studio.clientHeight - edge - bottom - el.offsetHeight),
    };
  };
  const position = (el, pos, box) => {
    el.style.left = 12 + clamp(pos.x) * box.x + "px";
    el.style.right = "auto";
    el.style.top = box.top + clamp(pos.y) * box.y + "px";
  };
  const apply = () => {
    studio.dataset.workspace = mode;
    select.value = mode;
    for (const [name, el] of Object.entries(panels)) {
      const pos = settings[mode]?.[name];
      const collapsed = Boolean(pos?.collapsed && !compact.matches);
      el.classList.toggle("folded", collapsed);
      const toggle = el.querySelector(".fold-panel");
      toggle.setAttribute("aria-expanded", String(!collapsed));
      toggle.textContent = collapsed ? "+" : "−";
      toggle.title = collapsed ? "Expand panel" : "Collapse panel";
      if (pos?.x != null && !compact.matches && el.offsetWidth)
        position(el, pos, bounds(el));
      else
        for (const prop of ["left", "right", "top"])
          el.style.removeProperty(prop);
    }
  };
  function change(next) {
    mode = next;
    if (mode !== "workshop") settings.mode = mode;
    save();
    apply();
  }
  select.onchange = () => {
    const next = select.value;
    if (next === "workshop") id("part-open").click();
    else {
      if (!id("parts").hidden) id("part-close").click();
      change(next);
    }
  };
  id("part-open").addEventListener("click", () => change("workshop"));
  id("part-close").addEventListener("click", () =>
    change(settings.mode === "explore" ? "explore" : "engineering"),
  );
  new MutationObserver(() => {
    if (id("parts").hidden && mode === "workshop")
      change(settings.mode === "explore" ? "explore" : "engineering");
  }).observe(id("parts"), { attributes: true, attributeFilter: ["hidden"] });
  const observer = new ResizeObserver(apply);
  for (const [name, el] of Object.entries(panels)) {
    const bar = el.querySelector(".workspace-head");
    const preference = () => ((settings[mode] ??= {})[name] ??= {});
    observer.observe(el);
    el.querySelector(".fold-panel").onclick = () => {
      const pos = preference();
      pos.collapsed = !pos.collapsed;
      save();
      apply();
    };
    let drag;
    bar.onpointerdown = (e) => {
      if (
        compact.matches ||
        e.button !== 0 ||
        e.target.closest("button,select")
      )
        return;
      bar.setPointerCapture(e.pointerId);
      el.classList.add("moving");
      const rect = el.getBoundingClientRect();
      drag = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        box: bounds(el),
      };
    };
    bar.onpointermove = (e) => {
      if (!drag) return;
      const pos = preference();
      pos.x = clamp((e.clientX - drag.x - 12) / drag.box.x);
      pos.y = clamp((e.clientY - drag.y - drag.box.top) / drag.box.y);
      position(el, pos, drag.box);
    };
    bar.onlostpointercapture = () => {
      if (!drag) return;
      drag = null;
      el.classList.remove("moving");
      save();
    };
  }
  id("layout-reset").addEventListener("click", () => {
    settings = {};
    save();
    apply();
  });
  window.addEventListener("resize", apply);
  compact.addEventListener("change", apply);
  apply();
}
