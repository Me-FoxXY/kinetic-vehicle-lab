import { chromium } from "playwright-core";
import { preview } from "vite";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

// Emit a CSV on stdout so the developer can archive a run without
// altering committed reference data. Launch a temporary, clean profile.
const server = await preview({
  logLevel: "error",
  preview: { host: "127.0.0.1", open: false, port: 0 },
});
let browser;
try {
  const channel = process.env.BROWSER_CHANNEL || "chrome";
  browser = await chromium.launch({
    channel,
    args: ["--enable-unsafe-swiftshader"],
  });
  console.error(channel, browser.version());
  const page = await browser.newPage({
    viewport: { width: 1366, height: 820 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(server.resolvedUrls.local[0]);
  await page.locator(".labs button:enabled").first().waitFor();
  for (const s of [
    "button[data-lab=vehicle]",
    "#road-setup",
    "#vehicle-profile summary",
    "#profile-start",
  ])
    await page.locator(s).click();
  await page
    .locator("#profile-progress")
    .waitFor({ state: "hidden", timeout: 110000 });
  assert.equal(
    await page.locator("#profile-output tbody tr").count(),
    6,
    await page.locator("#profile-summary").textContent(),
  );
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("#profile-export").click(),
  ]);
  const csv = await readFile(await file.path(), "utf8");
  assert.deepEqual(errors, []);
  assert.equal(csv.trim().split(/\r?\n/).length, 7);
  process.stdout.write(csv);
} finally {
  await browser?.close();
  await server.close();
}
