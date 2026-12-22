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
    hasTouch: true,
    viewport: { width: 1366, height: 820 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const g = (s) => page.locator(s),
    click = (s) => g(s).click();
  const ready = () => g(".labs button:enabled").first().waitFor();
  const previewReady = () =>
    g("#learn-settings button:enabled").first().waitFor();
  const waitForText = (s, txt) =>
    page.waitForFunction(
      ([s, t]) => document.querySelector(s)?.textContent.includes(t),
      [s, txt],
    );
  await page.goto(server.resolvedUrls.local[0]);
  await ready();
  await click("#play");
  await waitForText("#play", "Resume");
  await click("#data-toggle");
  await click("#pin-cycle");
  await waitForText("#cycle-delta", "Dashed");
  await click("#data-close");
  await click("#learn-open");
  await previewReady();
  await click("[data-setting='0']");
  await click("[data-setting='1']");
  await click("[data-answer=false]");
  await waitForText("#learn-feedback", "Try again");
  await click("[data-answer=true]");
  await waitForText("#learn-count", "1 /");
  assert.ok((await g("#learn-table").innerText()).includes("16.21"));
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    click("#learn-export"),
  ]);
  assert.equal(
    JSON.parse(await readFile(await file.path(), "utf8")).log.length,
    2,
  );
  await click("#learn-spin");
  await waitForText("#learn-spin", "Pause");
  await click("#learn-spin");
  await click("[data-lesson=valves]");
  await previewReady();
  await click("[data-setting='0']");
  await click("[data-setting='1']");
  await click("[data-setting='2']");
  await g("[data-answer=true]").waitFor();
  await click("[data-lesson=brakes]");
  await previewReady();
  await click("#learn-spin");
  await waitForText("#learn-spin", "Pause");
  await waitForText("#learn-spin", "Replay run");
  await click("[data-setting='0']");
  await click("[data-setting='1']");
  await waitForText("#learn-table", "41.03");
  await click("[data-lesson=repair]");
  await previewReady();
  for (let i = 0; i < 3; i++) await click("[data-setting='" + i + "']");
  await g("[data-answer=true]").waitFor();
  await click("#learn-close");
  await waitForText("#play", "Resume");
  assert.equal(await g("#family").inputValue(), "V12");
  await click("#projects");
  await g("#design-name").fill("Recovered test");
  await click("#pc-close");
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.context().setOffline(true);
  await page.reload();
  await ready();
  await click("#projects");
  await click("#recover-design");
  assert.equal(await g("#design-name").inputValue(), "Recovered test");
  await click("#pc-close");
  await page.setViewportSize({ width: 390, height: 844 });
  await click("#explore");
  await g("#find-text").fill("Learn");
  await g("#find-text").press("Enter");
  await waitForText("#learn-title", "misfiring");
  await g("[data-answer=true]").waitFor();
  await click("#learn-catalog");
  await g("#learn-find").fill("motorcycle");
  await click("[data-lesson=rider]");
  await previewReady();
  assert.ok(
    await g("#learn-content").evaluate(
      (e) => e.scrollWidth <= e.clientWidth + 1,
    ),
  );
  await click("#learn-close");
  // Test the cached application on the smallest supported portrait layout.
  await page.setViewportSize({ width: 320, height: 568 });
  await g("button[data-lab=vehicle]").tap();
  await g(".speedometer").waitFor();
  assert.equal(await g("#camera-list").inputValue(), "Body");
  for (const view of ["Chassis", "Body"]) {
    await g("#camera-list").tap();
    await g(`#camera-list option:text-is("${view}")`).tap();
    await page.waitForFunction(
      (expected) => ["camera-list", "driving-camera"].every(
        (id) => document.getElementById(id).value === expected,
      ), view,
    );
  }
  const dial = await g(".speedometer").boundingBox();
  const pad = await g(".vehicle-pad").boundingBox();
  assert.ok(dial.width > 0 && dial.y + dial.height < pad.y);
  assert.deepEqual(errors, []);
  console.log(
    "Guided experiments, replay, wrong-answer feedback, export, offline resume, recovery and mobile navigation passed.",
  );
} finally {
  await browser?.close();
  await server.close();
}
