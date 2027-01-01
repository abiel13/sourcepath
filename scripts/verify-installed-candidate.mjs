import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { chromium } from "@playwright/test";

const project = resolve(process.argv[2]);
const evidence = process.env.SOURCEPATH_EVIDENCE_DIR || "docs/demo-recording";
const inspector = "http://127.0.0.1:3100";
const target = "http://127.0.0.1:3000";
const api = "http://127.0.0.1:8100";
const browser = await chromium.launch({
  executablePath:
    process.env.SOURCEPATH_CHROMIUM_PATH ||
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const inspectionFailures = [];
page.on("response", (response) => {
  if (response.url() === `${api}/inspect` && !response.ok()) {
    inspectionFailures.push(response.status());
  }
});
try {
  await page.goto(inspector, { timeout: 90000 });
  await page.getByRole("button", { name: /API (online|offline) · Retry/ }).waitFor();
  await page.getByLabel("Local app URL").fill(target);
  await page.getByLabel("Project directory").fill(project);
  await page.getByRole("button", { name: "Open local preview" }).click();
  const frame = page.frameLocator("iframe");
  await frame.getByRole("heading", { name: "Local notebook" }).waitFor({ timeout: 90000 });
  await frame.locator("body").evaluate(async () => {
    const deadline = Date.now() + 20000;
    while (!globalThis[Symbol.for("sourcepath.runtime.v1")]) {
      if (Date.now() > deadline) throw new Error("Packaged bridge did not initialize");
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  });
  const open = frame.getByRole("button", { name: "New note" });
  const save = frame.getByRole("button", { name: "Save note" });
  const clickInspection = page.waitForResponse(
    (response) => response.url() === `${api}/inspect` && response.request().method() === "POST",
    { timeout: 150000 },
  );
  for (let attempt = 0; attempt < 8 && !(await save.isVisible()); attempt++) {
    await open.press("Enter");
    await save.waitFor({ timeout: 1500 }).catch(() => undefined);
  }
  await page.getByText("Click handler entered", { exact: true }).waitFor();
  assert.ok((await clickInspection).ok(), "Click inspection failed");
  const pending = page.waitForResponse(
    (response) =>
      response.url() === `${target}/api/notes` && response.request().method() === "POST",
  );
  await save.click();
  const response = await pending;
  assert.equal(response.status(), 201);
  assert.equal((await response.json()).accepted, true);
  const marker = await response.request().headerValue("x-sourcepath-correlation");
  const route = JSON.parse(await response.headerValue("x-sourcepath-route-entry"));
  const { events } = JSON.parse(await response.headerValue("x-sourcepath-spans"));
  const branch = JSON.parse(await response.headerValue("x-sourcepath-branches")).branches[0];
  assert.equal(route.marker, marker);
  assert.equal(branch.span, events.find((event) => event.name === "validateNote")?.id);
  assert.deepEqual(branch.taken, ["yes"]);
  const pane = page.getByRole("region", { name: "Branch evidence" });
  await pane.getByText(/validateNote ·/).click();
  await pane
    .getByText("False fallthrough · Unobserved in this interaction", { exact: true })
    .waitFor();
  const location = await pane.getByRole("link", { name: "True branch" }).getAttribute("href");
  assert.match(location, /src\/server\/notes.ts:2:\d+$/);
  await pane.screenshot({ path: resolve(evidence, "installed-fixture-branches.png") });
  await page.screenshot({ path: resolve(evidence, "installed-workspace-desktop.png") });
  await page.setViewportSize({ width: 820, height: 900 });
  await pane.getByRole("link", { name: "True branch" }).waitFor();
  await pane.screenshot({ path: resolve(evidence, "installed-fixture-narrow.png") });
  await page.screenshot({ path: resolve(evidence, "installed-workspace-narrow.png") });
  await page.setViewportSize({ width: 1440, height: 900 });
  let retrieval = "disabled";
  if (process.argv.includes("--retrieval")) {
    const outside = await fetch(`${api}/inspect`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        project_path: dirname(project),
        interaction_id: "scope-probe",
        query: "fixture",
      }),
    });
    assert.equal(outside.status, 403);
    await page.getByRole("tab", { name: "Related Context" }).click();
    await page.getByLabel("Search query").fill("validateNote");
    const manualInspection = page.waitForResponse(
      (response) => response.url() === `${api}/inspect` && response.request().method() === "POST",
      { timeout: 150000 },
    );
    await page.getByRole("button", { name: "Search code" }).click();
    const manualResponse = await manualInspection;
    assert.ok(manualResponse.ok(), "Manual inspection failed");
    assert.ok((await manualResponse.json()).mathces.length > 0);
    await page.locator(".resultCard").first().waitFor({ timeout: 150000 });
    retrieval = "ranked source rendered with generation disabled and out-of-scope project rejected";
  }
  assert.deepEqual(inspectionFailures, []);
  const result = { status: 201, marker, route, branch, location, retrieval };
  const sanitizedResult = JSON.stringify(result, null, 2).replaceAll(
    project.replaceAll("\\", "/"),
    "<fixture>",
  );
  await writeFile(
    resolve(evidence, "installed-candidate-verification.json"),
    sanitizedResult + "\n",
  );
  console.log(sanitizedResult);
} finally {
  await browser.close();
}
