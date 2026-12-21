import { EngineRun } from "./runtime.js";
let held = false,
  awaitingFrame = false;
let run = new EngineRun(),
  selected = 1,
  running = true,
  scale = 0.02,
  last = performance.now(),
  dirty = true,
  showCurve = false,
  published;
onmessage = ({ data: { type, value } }) => {
  switch (type) {
    case "presented":
      awaitingFrame = false;
      return;
    case "lessonHold":
      held = value;
      last = performance.now();
      return;
    case "clearCodes":
      run.freezeFrame = null;
      break;
    case "service":
      run.service(value);
      if (run.stopped) running = false;
      break;
    case "config":
      run.configure(value);
      break;
    case "select":
      selected = Math.min(run.config.count, value);
      break;
    case "showCurve":
      showCurve = value;
      published = null;
      break;
    case "scale":
      scale = Math.max(0.005, Math.min(1, Number(value) || 0.02));
      break;
    case "reset":
      selected = 1;
      run = new EngineRun(value ?? {});
      scale = 0.02;
      running = true;
      break;
    case "refill":
      run.refill();
      break;
    case "running":
      running = Boolean(value) && !run.stopped;
      break;
    case "seek":
      if (!run.stopped) {
        running = false;
        run.angle = (value + run.config.period) % run.config.period;
      }
      break;
    case "step":
      if (!running && !run.stopped)
        run.angle = (run.angle + 5) % run.config.period;
      break;
    case "cold":
      if (run.removed.size) break;
      run = new EngineRun(
        { ...run.config, mode: "free", load: 0, throttle: 0 },
        true,
      );
      scale = 1;
      running = false;
      break;
    case "start":
      if (run.config.mode === "governed") scale = 1;
      run.start();
      running = !run.stopped;
      break;
    case "stop":
      run.stop();
      running = false;
      break;
  }
  dirty = true;
};
setInterval(() => {
  const now = performance.now(),
    elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (held || (!running && !dirty)) return;
  if (running) run.advance(elapsed * scale);
  if (run.stopped) running = false;
  // A busy renderer can skip a snapshot, never an integration step. Keep
  // the final paused frame dirty until the canvas accepts the last update.
  if (awaitingFrame) {
    dirty = true;
    return;
  }
  dirty = false;
  awaitingFrame = true;
  const map = run.maps[selected - 1];
  if (showCurve && published !== map) {
    postMessage({ type: "curve", samples: run.stopped ? [] : map.samples });
    published = map;
  }
  postMessage({
    type: "state",
    state: { ...run.snapshot(selected), running, scale },
  });
}, 1000 / 60);
