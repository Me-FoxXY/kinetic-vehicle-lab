import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import { preview } from "vite";

const server = await preview({
  preview: { host: "127.0.0.1", open: false, port: 0 },
});
let browser;
try {
  const channel = process.env.BROWSER_CHANNEL || "chrome";
  browser = await chromium.launch({
    channel,
    args: ["--enable-unsafe-swiftshader"],
  });
  console.log(channel, browser.version());
  const page = await browser.newPage({
    // Keep CSS layout and pointer coordinates intact on software-rendered runners.
    deviceScaleFactor: process.env.CI ? 0.5 : 1,
    viewport: { width: 1366, height: 900 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const get = (s) => page.locator(s);
  const click = (s) => get(s).click();
  const select = (s, v) => get(s).selectOption(v);
  const waitText = (s, value) =>
    page.waitForFunction(
      ([selector, expected]) =>
        document.querySelector(selector)?.innerText.includes(expected),
      [s, value],
    );
  async function csv(selector) {
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      click(selector),
    ]);
    assert.equal(await file.failure(), null);
    return readFile(await file.path(), "utf8");
  }
  await page.goto(server.resolvedUrls.local[0]);
  await get(".labs button:enabled").first().waitFor();
  await select("#engine-trend select", "Oil pressure");
  await waitText("#engine-trend b", "bar");
  await click("#panel-customize");
  await select("[data-shortcut=stress]", "cooling");
  await click("#panel-layout form div button:last-child");
  await waitText(".shortcuts", "Cooling");
  await click("#settings-toggle");
  await get("#settings-panel summary")
    .filter({ hasText: "Transient systems" })
    .click();
  await get("#transient").check();
  await click("#settings-close");
  await click("#data-toggle");
  await waitText("#telemetry", "Needle lift");
  await waitText("#telemetry", "Catalyst temperature");
  await waitText("#telemetry", "Tailpipe CO");
  await waitText("#telemetry", "Wall heat flux");
  await waitText("#telemetry", "Fan / air speed");
  await click("#data-close");
  await click("#settings-toggle");
  await get("#transient").uncheck();
  await click("#settings-close");
  await click("button[data-lab=vehicle]");
  await waitText("#road-state", "RPM");
  await get(".speedometer").waitFor();
  const dialMatches = () => page.evaluate(() => {
    const speed = document.querySelector("#velocity").textContent;
    const dial = document.querySelector(".speedometer");
    const arc = parseFloat(dial.querySelector(".speed-trace").getAttribute("stroke-dasharray"));
    return dial.querySelector("strong").textContent === speed &&
      dial.querySelector(".speed-gear").textContent === document.querySelector("#gear-badge").textContent &&
      Math.abs(arc - Math.min(Number(speed), 320)) <= 0.051;
  });
  assert.ok(await dialMatches());
  await click("#road-setup");
  await click("#panel-controls summary");
  await click("[data-hinge=bonnet]");
  await page.waitForFunction(() =>
    /6[78]°/.test(document.querySelector("#hinge-angles").textContent),
  );
  await click("[data-hinge=bonnet]");
  await page.waitForFunction(
    () =>
      document
        .querySelector("#hinge-angles")
        .textContent.replaceAll(/\s/g, "") === "0°/0°/0°",
  );
  await click("#panel-controls summary");
  await select("#option-propulsion", "Electric");
  await get("#option-abs").check();
  await click("#power-state summary");
  await waitText("#power-values", "Cell range");
  await waitText("#power-values", "Back EMF");
  await click("#power-state summary");
  await click("#brake-bay summary");
  for (const [part, action, message] of [
    ["Wheel", "Remove", "Wheel removed"],
    ["Caliper", "Remove", "Caliper removed"],
    ["Pads", "Measure", "Pass"],
    ["Pads", "Remove", "Pads removed"],
    ["Pads", "Replace", "Replacement accepted"],
    ["Pads", "Install", "Pads installed"],
    ["Caliper", "Install", "Caliper installed"],
    ["Wheel", "Install", "Assembly complete"],
  ]) {
    await select("#bay-part", part);
    await click(`[data-service-brake="${action}"]`);
    await waitText("#bay-note", message);
    if (action === "Remove") assert.ok(await get("#go").isDisabled());
  }
  assert.ok(await get("#go").isEnabled());
  await click("#close-road");
  await click("#vehicle-tabs button:last-child");
  await select("#vehicle-trend select", "Braking");
  await waitText("#vehicle-trend b", " N");
  await click("#vehicle-tabs button:first-child");
  console.log(
    "Trends, shortcuts, transient engine telemetry and bonnet passed.",
  );
  await select("#driving-camera", "Body");
  await click("#go");
  await page.waitForFunction(
    () => Number(document.querySelector("#velocity").textContent) > 4,
  );
  assert.ok(await dialMatches());
  await click("#monitor-open");
  await click("#sound");
  await select("#sound-mix", "tyres");
  await waitText("#sound", "Sound on");
  await select("#sound-mix", "drive");
  await click("#record");
  await page.waitForFunction(
    () => Number(document.querySelector("#seek-record").max) > 4,
  );
  await click("#record");
  await click("#replay");
  await waitText("#tape-state", "Replay");
  await page.waitForFunction(
    () => document.querySelector("#seek-record").valueAsNumber > 0,
  );
  await click("#live");
  await click("#sound");
  await click("#monitor-close");
  await click("#hard-stop");
  await page.waitForFunction(
    () => Number(document.querySelector("#velocity").textContent) < 1,
  );
  assert.ok(await dialMatches());
  const road = await csv("#log");
  assert.match(road, /drive_residual_J/);
  assert.ok(road.split("\n").length > 5);
  console.log("Brake service, drive, replay and road CSV passed.");
  async function brake(weather, n) {
    await click("#open-trials");
    await select("#option-weather", weather);
    await click("#trial-stop");
    await waitText("#live-road", "Brake · running");
    await waitText("#live-road", "Brake · done");
    await click("#open-trials");
    await click("#road-runs");
    await click("#run-save");
    await waitText("#run-key", "#" + n + " · Brake");
  }
  await brake("dry", 1);
  await click("#run-pin");
  await click("#runs-close");
  await click("#close-road");
  await brake("rain", 2);
  await waitText("#run-table", "10.21");
  assert.equal(await get("#trace-chart polyline").count(), 2);
  await select("#run-axis", "1");
  await select("#run-signal", "ay_m_s2");
  const trace = await csv("#run-download");
  assert.ok(trace.startsWith("time_s,distance_m,speed_kmh"));
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(
    await get("#runs").evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  await click("#sensor-panel summary");
  await select("#run-select", "1");
  await get("#sensor-delay").fill("50");
  await get("#sensor-timing").setInputFiles("docs/examples/brake-timing.csv");
  await waitText("#sensor-report", "Timing #1");
  assert.ok(await get("#sensor-delay").isDisabled());
  await select("#run-select", "2");
  await get("#sensor-check").setInputFiles("docs/examples/brake-timing.csv");
  await waitText("#sensor-message", "identical");
  await get("#sensor-check").setInputFiles("docs/examples/brake-check.csv");
  await waitText("#sensor-report", "Check #2");
  await waitText("#sensor-report", "-0.4000");
  const errorsCSV = await csv("#sensor-export");
  assert.equal(errorsCSV.trim().split("\n").length, 17);
  assert.match(errorsCSV, /"Check",2,"speed_kmh",50,27,0/);
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.reload();
  await click("button[data-lab=vehicle]");
  await click("#open-trials");
  await click("#road-runs");
  await waitText("#run-table", "10.21");
  await click("#runs-close");
  await click('[data-trial="Slalom"]');
  await waitText("#live-road", "Slalom · running");
  await click("#bump");
  await waitText("#live-road", "cancelled");
  await click("#open-trials");
  await click("#road-runs");
  await click("#run-save");
  await waitText("#run-message", "uninterrupted");
  assert.equal(await get("#run-select option").count(), 2);
  await page.reload();
  await get(".labs button:enabled").first().waitFor();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await click("#projects");
  for (const option of await get("#design-type option").allTextContents()) {
    await select("#design-type", { label: option });
    assert.ok(
      (await get("#pc-spec b").count()) === 3,
      option + " failed to load",
    );
  }
  await select("#design-type", { label: "Sports sedan" });
  await get("#design-name").fill("Bench A");
  await click("#save-design");
  await waitText("#project-status", "Saved");
  const config = JSON.parse(await csv("#export-design"));
  assert.equal(config.engine.model, "I6");
  assert.equal(config.vehicle.architecture, "Sports sedan");
  await click("#apply-design");
  await page.waitForFunction(
    () => document.querySelector("#family").value === "I6",
  );
  await click("#projects");
  await click('[data-project="1"]');
  await select("#loom", { label: "Signal open" });
  await waitText("#pc-codes", "P0238");
  await select("#loom", { label: "CAN disconnected" });
  await waitText("#pc-frames", "No reply");
  await select("#loom", { label: "Healthy" });
  await waitText("#pc-frames", "41 0C");
  await click("#clear-dtc");
  await click('[data-project="3"]');
  await click("#run-study");
  await get("#draft-study:enabled").waitFor();
  const study = JSON.parse(await csv("#save-study"));
  assert.equal(study.rows.length, 9);
  assert.ok(study.best.score >= study.baseline.score);
  await click("#draft-study");
  assert.equal(
    JSON.parse(await csv("#export-design")).engine.spark,
    study.best.patch.spark,
  );
  await click('[data-project="3"]');
  await select("#study-goal", "2");
  // Cancel in the same browser task as the start so even a fast worker
  // cannot finish during the next Playwright round trip.
  await get("#run-study:enabled").waitFor();
  const cancelled = await page.evaluate(() => {
    const run = document.querySelector("#run-study");
    const cancel = document.querySelector("#cancel-study");
    run.click();
    if (!cancel.getClientRects().length || cancel.disabled) return false;
    cancel.click();
    return cancel.hidden && !run.disabled &&
      document.querySelector("#save-study").disabled &&
      document.querySelector("#draft-study").disabled;
  });
  assert.ok(cancelled);
  await waitText("#project-status", "Cancelled");
  await click('[data-project="2"]');
  for (const [id, count] of [
    ["4", 14],
    ["5", 11],
  ]) {
    await select("#pc-reference", id);
    await click("#run-fit");
    await get("#save-report:enabled").waitFor();
    const result = JSON.parse(await csv("#save-report"));
    assert.equal(result.rows.length, count);
    assert.ok(result.source.startsWith("US EPA"));
    assert.ok(Number.isFinite(result.mae));
  }
  await select("#pc-reference", "1");
  await click("#run-fit");
  await waitText("#project-status", "Validation complete");
  assert.equal(JSON.parse(await csv("#save-report")).rows.length, 50);
  await click("#pc-close");
  await click("button[data-lab=vehicle]");
  await select("#course-select", "Wind tunnel");
  await click("#road-setup");
  await click("#load-state summary");
  await waitText("#load-values", "Midspan flex");
  await click("#dynamic-state summary");
  await waitText("#model-values", "Downforce");
  assert.equal(await get("#option-dynamics").inputValue(), "Advanced");
  await click("#close-road");
  await click("#projects");
  await select("#design-type", { label: "Motorcycle" });
  await click("#apply-design");
  await page.waitForFunction(
    () => document.querySelector("#family").value === "I4",
  );
  await click("button[data-lab=vehicle]");
  await click("#road-setup");
  if (!(await get("#load-state").evaluate((e) => e.open)))
    await click("#load-state summary");
  await waitText("#load-values", "Rider shift");
  assert.ok(await get("#road-riderShift").isEnabled());
  await page.context().setOffline(true);
  await page.reload();
  await get(".labs button:enabled").first().waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await click("#explore");
  await get("#find-text").fill("Projects");
  await get("#find-text").press("Enter");
  await get("#project-center").waitFor();
  await click("#load-design");
  assert.equal(await get("#design-name").inputValue(), "Bench A");
  await click('[data-project="2"]');
  await click("#run-fit");
  await waitText("#project-status", "Validation complete");
  await page.context().setOffline(false);
  console.log(
    "Projects, circuit diagnostics, validation, wind tunnel and offline reload passed.",
  );
  assert.deepEqual(errors, []);
  console.log(
    "Pinned comparison, persistence, sensor checks, exports and rejection of interrupted tests passed.",
  );
} finally {
  await browser?.close();
  await server.close();
}
