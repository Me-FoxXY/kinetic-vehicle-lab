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
  await click("#panel-customize");
  await click('[data-section="tach"]');
  await click("#panel-density");
  await click("#panel-layout form div button:last-child");
  assert.equal(await get(".tachometer").isVisible(), false);
  await page.reload();
  await get(".labs button:enabled").first().waitFor();
  assert.equal(await get(".tachometer").isVisible(), false);
  await click("#panel-customize");
  await click("#layout-reset");
  await key("Escape");
  assert.ok(await get(".tachometer").isVisible());
  await click("[data-system=combustion]");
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
  await click("button[data-lab=dyno]");
  await get("#sweep").waitFor();
  await click("button[data-lab=drivetrain]");
  await get("#road-pause").waitFor();
  assert.deepEqual(errors, []);
  console.log("Navigation, search, focus mode and responsive controls passed.");
} finally {
  await browser?.close();
  await server.close();
}
