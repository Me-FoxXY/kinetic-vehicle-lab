import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { createServer } from "vite";

// Use a temporary, loopback-only Vite server and a fresh browser profile.
const server = await createServer({
  logLevel: "error",
  server: { host: "127.0.0.1", port: 0, open: false },
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "chrome",
    args: ["--enable-unsafe-swiftshader"],
  });
  const page = await browser.newPage({
    // Keep CSS layout and pointer coordinates intact on software-rendered runners.
    deviceScaleFactor: process.env.CI ? 0.5 : 1,
    viewport: { width: 1366, height: 768 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const get = (s) => page.locator(s);
  const click = (s) => get(s).click();
  const key = (k) => page.keyboard.press(k);
  const search = async (query, target) => {
    await key("Control+k");
    await get("#find-text").fill(query);
    await key("Enter");
    await get(target).waitFor({ state: "visible" });
    assert.ok(!(await get("#finder").isVisible()), query);
  };
  const layout = async (width, height) => {
    await page.setViewportSize({ width, height });
    const failure = await page.evaluate(() => {
      const targets = [
        ...document.querySelectorAll(
          ".topbar button, .control-dock button, .control-dock select, .transport input,#compact-tools > *, .road-dock button, .pedals input, .road-dock select",
        ),
      ];
      const visible = targets.filter(
        (e) => e.offsetWidth && getComputedStyle(e).visibility !== "hidden",
      );
      for (const e of visible) {
        const r = e.getBoundingClientRect();
        if (
          r.right > innerWidth + 1 ||
          r.left < -1 ||
          r.bottom > innerHeight + 1 ||
          r.top < -1
        )
          return e.outerHTML;
        for (const other of visible) {
          if (e === other) continue;
          const b = other.getBoundingClientRect();
          if (
            Math.min(r.right, b.right) - Math.max(r.left, b.left) > 1 &&
            Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 1
          )
            return e.outerHTML + " overlaps " + other.outerHTML;
        }
      }
      return "";
    });
    assert.equal(failure, "", width + " × " + height + " " + failure);
  };
  await page.goto(server.resolvedUrls.local[0]);
  await get(".labs button:enabled").first().waitFor();
  assert.equal(await page.title(), "Kinetic Vehicle Lab");
  const mode = get("#workspace-mode");
  await key("Control+k");
  await get("#find-text").fill("oil pump");
  await get("#find-list .find-pin").first().click();
  await get("#find-text").fill("");
  await click('#find-groups button:text-is("Pinned")');
  assert.equal(await get("#find-list .find-action").count(), 1);
  await get("#find-list .find-pin").click();
  assert.equal(await get("#find-list .find-action").count(), 0);
  await key("Escape");
  await mode.selectOption("explore");
  assert.ok(await get(".lesson").isVisible());
  await mode.selectOption("workshop");
  assert.ok(await get("#parts").isVisible());
  await mode.selectOption("engineering");
  assert.ok(await get("#views").isVisible());
  await click(".instrument-panel .fold-panel");
  assert.equal(await get(".tachometer").isVisible(), false);
  await click(".instrument-panel .fold-panel");
  const grip = await get(".view-panel .grip").boundingBox();
  await page.mouse.move(grip.x + 4, grip.y + 7);
  await page.mouse.down();
  await page.mouse.move(grip.x + 94, grip.y + 7, { steps: 5 });
  await page.mouse.up();
  assert.ok((await get(".view-panel").boundingBox()).x > 85);
  await click("#panel-customize");
  await click('[data-section="tach"]');
  await click("#panel-density");
  await click("#panel-layout form div button:last-child");
  assert.equal(await get(".tachometer").isVisible(), false);
  await page.reload();
  await get(".labs button:enabled").first().waitFor();
  assert.ok((await get(".view-panel").boundingBox()).x > 85);
  assert.equal(await get(".tachometer").isVisible(), false);
  await click("#panel-customize");
  await click("#layout-reset");
  await key("Escape");
  assert.ok(await get(".tachometer").isVisible());
  assert.ok((await get(".view-panel").boundingBox()).x < 50);
  await click(".shortcuts button:first-child");
  // Enter opens the panel after the combustion shortcut moves it below the fold.
  // The release and lesson suites also exercise the pointer path.
  await get("#data-toggle").focus();
  await key("Enter");
  await get("#data-panel").waitFor();
  await get("#chart-mode").selectOption("core");
  await get("#metric-group").selectOption("loads");
  await get("#metric-query").fill("valve");
  assert.match(
    await get("#telemetry").innerText(),
    /Valve spring force margin/,
  );
  assert.doesNotMatch(await get("#telemetry").innerText(), /coolant/i);
  await get("#metric-query").fill("");
  await get("#metric-group").selectOption("all");
  await click("#data-close");
  await click(".quick-events [data-event=burn]");
  await page.waitForFunction(() =>
    document
      .getElementById("cycle-stage")
      .textContent.includes("Flame propagation"),
  );
  await click("[data-cylinder='7']");
  await get("#cycle-angle").focus();
  await key("Home");
  await page.waitForFunction(
    () => document.getElementById("cycle-deg").textContent === "0° / 720°",
  );
  assert.equal(await get("#cycle-title").textContent(), "Cylinder 7");
  await click("[data-view=assembled]");
  await page.mouse.click(683, 302);
  await get("#parts").waitFor();
  assert.ok(await get("#isolate").isChecked());
  await get("#part").selectOption("Piston");
  assert.match(await get("#part-guide").innerText(), /crown/);
  await click("#play");
  await page.waitForFunction(() =>
    document.getElementById("play").textContent.includes("Pause"),
  );
  await click("#measure");
  await page.waitForFunction(() =>
    document.getElementById("play").textContent.includes("Resume"),
  );
  await page.mouse.click(683, 384);
  await page.mouse.click(723, 384);
  assert.match(await get("#dimension").innerText(), /mm on model/);
  await key("Escape");
  assert.equal(await get("#dimension").isVisible(), false);
  await click("#part-close");
  assert.equal(await get("#isolate").isChecked(), false);
  for (const dimensions of [
    [1366, 768],
    [1024, 700],
    [820, 460],
    [660, 365],
    [320, 568],
    [390, 844],
  ]) {
    await layout(...dimensions);
  }
  assert.equal(await get(".view-panel").isVisible(), false);
  await click('[data-drawer="views"]');
  await click('[data-view="cutaway"]');
  assert.equal(await get(".view-panel").isVisible(), false);
  await get("#system-list").selectOption("combustion");
  assert.equal(
    await get("[data-system=combustion]").getAttribute("aria-pressed"),
    "true",
  );
  await click("#focus-view");
  await get("#focus-play").waitFor();
  assert.equal(await get(".control-dock").isVisible(), false);
  await key("Escape");
  await search("spring rate", "#road-spring");
  await key("Escape");
  for (const dimensions of [
    [320, 640],
    [390, 844],
    [820, 460],
    [1280, 720],
  ])
    await layout(...dimensions);
  await search("ECU calibration", "#map-choice");
  await search("oil leak", "#oilLeak");
  await search("heat release", "#chart-mode");
  assert.equal(await get("#chart-mode").inputValue(), "heatReleasePerDegree");
  await search("saved setups", "#profiles");
  await search("endurance", '[data-study="endurance"][aria-pressed="true"]');
  await click("[data-study=convergence]");
  await get(".convergence table").waitFor();
  assert.match(await get(".convergence").innerText(), /0.25°/);
  for (const button of ["csv", "report"]) {
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      click("#an-" + button),
    ]);
    assert.match(download.suggestedFilename(), /convergence/);
    assert.equal(await download.failure(), null);
  }
  await click("button[data-lab=dyno]");
  await get("#sweep").waitFor();
  await click("button[data-lab=drivetrain]");
  await get("#road-pause").waitFor();
  await click("#road-setup");
  await get("#option-transmission").selectOption("CVT");
  await click("#close-road");
  await get("#road-details").getByText("CVT ratio").waitFor();
  await click("#road-setup");
  await get("#option-transmission").selectOption("DCT");
  await get("#option-course").selectOption("Proving ground");
  await click("#close-road");
  await get("#road-details").getByText("DCT ratio").waitFor();
  await click("#monitor-open");
  await click("#record");
  await page.waitForFunction(
    () => Number(document.querySelector("#seek-record").max) > 2,
  );
  await click("#record");
  await click("#scope canvas");
  assert.equal(await get("#live").isEnabled(), true);
  await click("#live");
  await click("#monitor-close");
  await click("button[data-lab=vehicle]");
  await click("#vehicle-tabs button:nth-child(2)");
  await get("#road-details").getByText("Yaw rate").waitFor();
  await click("#vehicle-tabs button:nth-child(3)");
  await get("#road-details").getByText("Total power").waitFor();
  await click("#vehicle-tabs button:first-child");
  await get("#load-split").waitFor();
  for (const size of [
    [320, 568],
    [390, 844],
    [844, 390],
    [667, 375],
    [1024, 720],
  ])
    await layout(...size);
  await layout(390, 844);
  const gas = get('[data-press="throttle"]');
  const { x, y } = await gas.boundingBox();
  await page.mouse.move(x + 10, y + 10);
  await page.mouse.down();
  await page.keyboard.down("a");
  assert.equal(await get("#road-throttle").inputValue(), "85");
  assert.ok(Number(await get("#road-steer").inputValue()) > 0);
  await page.mouse.move(10, 250);
  await page.mouse.up();
  assert.equal(await get("#road-throttle").inputValue(), "0");
  await page.keyboard.up("a");
  assert.equal(await get("#road-steer").inputValue(), "0");
  await click("#toggle-pedals");
  await get("#manual-pedals").waitFor();
  await click("#toggle-pedals");
  await click("#pad-tests");
  await get("#trial-stop").waitFor();
  await click("#close-road");
  await layout(1280, 720);
  await click("#open-trials");
  await click("#trial-stop");
  await page.waitForFunction(() =>
    document.querySelector("#live-road").innerText.includes("done"),
  );
  assert.equal(await get("#road-pause").innerText(), "Resume");
  await click("#road-setup");
  await click("#trial-turn");
  await page.waitForFunction(() =>
    document.querySelector("#live-road").innerText.includes("Corner · done"),
  );
  await layout(390, 844);
  await get("#trial-summary").waitFor();
  assert.match(await get("#trial-summary").innerText(), /Corner/);
  await click("#pad-reset");
  await get("#trial-summary").waitFor({ state: "hidden" });
  await layout(1280, 720);
  for (const view of [
    "Chassis",
    "Exploded",
    "Cutaway",
    "Chase",
    "Cockpit",
    "Body",
  ]) {
    await get("#driving-camera").selectOption(view);
    await page.waitForFunction(
      (v) => document.getElementById("camera-list").value === v,
      view,
    );
  }
  // Exercise Gamepad API polling without requiring an attached wheel.
  await page.evaluate(() => {
    window.mockPad = {
      id: "Test wheel",
      connected: true,
      index: 0,
      axes: [0, 1, 1],
      buttons: [],
    };
    Object.defineProperty(navigator, "getGamepads", {
      configurable: true,
      value: () => [window.mockPad],
    });
  });
  await click("#road-setup");
  await click("#controller-setup summary");
  await click("#driver-scan");
  await get("#map-throttle").selectOption("a1");
  await get("#map-brake").selectOption("a2");
  await click("#driver-learn");
  for (const position of [-1, 1, 0]) {
    await page.evaluate(
      (v) => (window.mockPad.axes = [v, v || 1, v || 1]),
      position,
    );
    await page.waitForFunction(
      (v) => document.querySelector("#raw-steer").textContent === v.toFixed(2),
      position,
    );
  }
  await click("#driver-learn");
  await click("#driver-arm");
  assert.equal(await get("#driver-arm").innerText(), "Disable");
  await page.evaluate(() => (window.mockPad.axes = [-0.5, 0, 0.5]));
  const driving = () =>
    ["steer", "throttle", "brake"].map(
      (id) => document.getElementById("road-" + id).valueAsNumber,
    );
  await page.waitForFunction(() =>
    ["steer", "throttle", "brake"].every(
      (id) => document.getElementById("road-" + id).valueAsNumber > 0,
    ),
  );
  assert.deepEqual(await page.evaluate(driving), [9.5, 47, 20]);
  await page.evaluate(() => (window.mockPad.connected = false));
  await page.waitForFunction(
    () => document.querySelector("#driver-arm").innerText === "Enable",
  );
  assert.deepEqual(await page.evaluate(driving), [0, 0, 0]);
  await click("#vehicle-profile summary");
  await click("#profile-start");
  await click("#profile-cancel");
  await get("#profile-progress").waitFor({ state: "hidden" });
  assert.equal(await get("#driving-camera").inputValue(), "Body");
  await click("#close-road");
  await click("button[data-lab=engine]");
  await get("#play").waitFor();
  assert.deepEqual(errors, []);
  console.log("Navigation, search, focus mode and responsive controls passed.");
} finally {
  await browser?.close();
  await server.close();
}
