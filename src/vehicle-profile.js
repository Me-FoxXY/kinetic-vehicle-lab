import { download } from "./dyno-panel.js";
import { tableCSV } from "./physics/dyno.js";

export function percentile(values, fraction) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)];
}
const $ = (id) => document.getElementById(id);
export function profiler(scene, suspend, restore) {
  const dialog = $("profile-progress");
  const views = ["Body", "Chassis", "Cutaway", "Exploded", "Chase", "Cockpit"];
  let worker,
    rows = [],
    latest,
    previous,
    first,
    intervals,
    calls,
    gpu,
    timer;
  function finish(reason) {
    if (!worker) return;
    clearTimeout(timer);
    worker.terminate();
    worker = null;
    scene.profileFrames(null);
    dialog.close();
    restore();
    $("profile-summary").textContent = reason;
    $("profile-export").disabled = !rows.length;
    $("profile-output").innerHTML = rows.length
      ? `<table><thead><tr><th>Camera</th><th>P50</th><th>P95</th><th>Draws</th><th>Hz</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${r.view}</td><td>${r.p50_ms ?? "—"}</td><td>${r.p95_ms ?? "—"}</td><td>${r.draws ?? "—"}</td><td>${r.worker_Hz}</td></tr>`).join("")}</tbody></table>`
      : "";
    $("vehicle-profile").scrollIntoView({ block: "center" });
  }
  function next() {
    const view = views[rows.length];
    previous = first = latest = null;
    intervals = [];
    calls = [];
    gpu = [];
    $("profile-camera").textContent = `${rows.length + 1} / 6 · ${view}`;
    $("profile-meter").value = 0;
    worker.postMessage({
      type: "resetRoad",
      value: {
        profile: true,
        settings: {
          view,
          course: "Proving ground",
          gear: 0,
          auto: false,
          transmission: "Manual",
        },
      },
    });
    worker.postMessage({ type: "active", value: true });
  }
  function sample(now, info, width, height, gpuMs) {
    if (!latest || latest.time < 0.5) return;
    first ??= latest;
    if (previous !== null) intervals.push(+(now - previous).toFixed(2));
    previous = now;
    calls.push(info.render.calls);
    if (Number.isFinite(gpuMs)) gpu.push(+gpuMs.toFixed(3));
    $("profile-meter").value = latest.time;
    if (latest.time < 4) return;
    const elapsed = latest.workerMs - first.workerMs;
    if (!elapsed || !intervals.length)
      return finish("Too few frames. Close busy tabs and retry.");
    rows.push({
      view: views[rows.length],
      width,
      height,
      frames: calls.length,
      p50_ms: percentile(intervals, 0.5),
      p95_ms: percentile(intervals, 0.95),
      draws: percentile(calls, 0.5),
      gpu_samples: gpu.length,
      gpu_p50_ms: percentile(gpu, 0.5),
      gpu_p95_ms: percentile(gpu, 0.95),
      worker_Hz: +(
        (1000 * (latest.workerTicks - first.workerTicks)) /
        elapsed
      ).toFixed(1),
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      heap_MiB: performance.memory?.usedJSHeapSize
        ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1)
        : null,
    });
    if (rows.length === views.length)
      finish(
        "Frame intervals in ms · median draws · worker Hz. CSV includes memory counters.",
      );
    else next();
  }
  $("profile-start").onclick = () => {
    if (worker || !scene) return;
    suspend();
    rows = [];
    dialog.showModal();
    scene.profileFrames(sample);
    worker = new Worker(new URL("./physics/lab-worker.js", import.meta.url), {
      type: "module",
    });
    worker.onerror = () => finish("Route worker unavailable.");
    worker.onmessage = ({ data }) => {
      if (
        !worker ||
        data.type !== "road" ||
        data.state.p.view !== views[rows.length]
      )
        return;
      latest = data.state;
      scene.road(latest, "vehicle");
      const source = worker;
      requestAnimationFrame(() => {
        if (source === worker) source.postMessage({ type: "drawn" });
      });
    };
    timer = setTimeout(() => finish("Profile timed out."), 90000);
    next();
  };
  $("profile-export").onclick = () =>
    download("kinetic-profile.csv", tableCSV(rows, Object.keys(rows[0])));
  $("profile-cancel").onclick = () => finish("Profile cancelled.");
  dialog.oncancel = (e) => {
    e.preventDefault();
    finish("Profile cancelled.");
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) finish("Interrupted while hidden.");
  });
  window.addEventListener("resize", () =>
    finish("Viewport changed. Repeat at a fixed size."),
  );
  return () => Boolean(worker);
}
