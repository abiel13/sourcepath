import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { chromium, expect } from "@playwright/test";

const [directory, adapter, videoDir] = process.argv.slice(2);
assert.ok(directory && ["webpack", "turbopack", "vite"].includes(adapter));
const project = resolve(directory);
const cli = join(project, "node_modules/sourcepath-local/scripts/sourcepath-cli.mjs");
const app = "http://127.0.0.1:3000";
const inspector = "http://127.0.0.1:3100";
const target = spawn(process.execPath, [cli, "run", "--traces-only"], {
  cwd: project,
  stdio: "inherit",
  detached: process.platform !== "win32",
});
let browser;
let context;
let page;
const fixturePath = adapter === "vite" ? "src/notebook.tsx" : "src/app/page.tsx";
const absoluteFixture = join(project, fixturePath);
let original;

try {
  for (const url of [app, inspector]) {
    const deadline = Date.now() + 180_000;
    while (true) {
      assert.equal(target.exitCode, null, "Sourcepath exited before becoming ready");
      assert.ok(Date.now() < deadline, `Timed out waiting for ${url}`);
      const response = await fetch(url, { signal: AbortSignal.timeout(10_000) }).catch(() => null);
      if (response?.ok) break;
      if (response && response.status >= 500)
        throw new Error(
          `${url} returned HTTP ${response.status} during startup. Check the server log.`,
        );
      await delay(400);
    }
  }
  browser = await chromium.launch({ executablePath: process.env.SOURCEPATH_CHROMIUM_PATH });
  const viewport = { width: 1440, height: 900 };
  context = await browser.newContext({
    viewport,
    ...(videoDir && { recordVideo: { dir: videoDir, size: viewport } }),
  });
  await context.addInitScript(() => {
    window.sourcepathEvents = [];
    addEventListener("message", (event) => {
      if (event.origin === "http://127.0.0.1:3000" && event.data?.sourcepath)
        window.sourcepathEvents.push(event.data);
    });
  });
  page = await context.newPage();
  const browserErrors = [];
  let agentRequests = 0;
  page.on("pageerror", (error) => browserErrors.push(error.message));
  page.on("request", (request) => {
    if (request.url() === `${inspector}/api/explanation`) agentRequests++;
  });
  await page.goto(inspector);
  await page.getByLabel("Local app URL").fill(app);
  await page.getByLabel("Project directory").fill(project);
  await page.getByRole("button", { name: "Open local preview" }).click();
  const frame = page.frameLocator("iframe");
  const button = frame.getByRole("button", { name: "New note" });
  const ready = () =>
    expect
      .poll(
        () =>
          frame
            .locator("body")
            .evaluate(() => typeof globalThis[Symbol.for("sourcepath.submit.v1")]),
        { timeout: 30_000 },
      )
      .toBe("function");
  await ready();
  await button.click();
  await button.click();
  const events = () => page.evaluate(() => window.sourcepathEvents);
  const clickTraces = async () =>
    (await events()).filter((event) => event.sourcepath === "trace-v2");
  await expect.poll(async () => (await clickTraces()).length).toBe(2);
  const clicks = await clickTraces();
  assert.notEqual(clicks[0].interaction_id, clicks[1].interaction_id);
  original = await readFile(absoluteFixture, "utf8");
  const clickLine =
    original.split("\n").findIndex((line) => line.includes("onClick={() => show(true)}")) + 1;
  assert.ok(
    clicks.every(
      (event) => event.path === fixturePath && event.line === clickLine && event.column > 0,
    ),
  );
  const sourceLink = page.getByRole("link", {
    name: `${fixturePath}:${clickLine}:${clicks[1].column}`,
  });
  await expect(sourceLink).toHaveAttribute("href", /^vscode:\/\/file\//);
  const save = frame.getByRole("button", { name: "Save note" });
  const network = async (stage) =>
    (await events()).filter((event) => event.sourcepath === "network-v1" && event.stage === stage);
  await save.click();
  await expect.poll(async () => (await network("request")).length).toBe(1);
  await save.click();
  await expect.poll(async () => (await network("response")).length, { timeout: 30_000 }).toBe(2);
  const requests = await network("request");
  const responses = await network("response");
  assert.deepEqual(
    responses.map((event) => event.request_id),
    requests.map((event) => event.request_id).reverse(),
  );
  assert.deepEqual(
    responses.map((event) => event.status),
    [422, 201],
  );
  const payloads = await events();
  for (const request of requests) {
    assert.equal(
      responses.find((response) => response.request_id === request.request_id)?.interaction_id,
      request.interaction_id,
    );
    const trace = payloads.find(
      (event) => event.sourcepath === "trace-v2" && event.interaction_id === request.interaction_id,
    );
    assert.equal(trace?.path, fixturePath);
    assert.equal(
      trace.line,
      original.split("\n").findIndex((line) => line.includes("async function submit(")) + 1,
    );
    const spans = payloads.filter(
      (event) =>
        event.sourcepath === "span-v1" &&
        event.interaction_id === request.interaction_id &&
        event.stage === "enter",
    );
    const handler = spans.find((event) => event.side === "client" && event.parent === null);
    assert.ok(
      handler && spans.some((event) => event.side === "client" && event.parent === handler.id),
    );
    const route = (await network("route")).find((event) => event.request_id === request.request_id);
    const server = spans.filter((event) => event.side === "server");
    if (adapter === "vite") {
      assert.equal(route, undefined);
      assert.deepEqual(server, []);
    } else {
      assert.equal(route?.path, "src/app/api/notes/route.ts");
      assert.ok(
        server.some(
          (event) =>
            event.path === "src/server/notes.ts" &&
            server.some((parent) => event.parent === parent.id),
        ),
      );
    }
  }
  assert.doesNotMatch(JSON.stringify(payloads), /synthetic-private-note|attempt=/);
  const requestRegion = page.getByRole("region", { name: "Observed requests" });
  await expect(requestRegion.getByText("HTTP 422", { exact: true })).toBeVisible();
  if (adapter === "vite") {
    await expect(requestRegion.getByText("Server entry evidence unavailable.")).toBeVisible();
  } else {
    await requestRegion.getByRole("button", { name: /^src\/app\/api\/notes\/route\.ts:/ }).click();
    await expect(requestRegion.getByRole("link", { name: "Open in VS Code" })).toHaveAttribute(
      "href",
      /^vscode:\/\/file\//,
    );
  }
  await frame.getByRole("button", { name: "Reset status" }).click();
  await expect(page.getByText("No handler trace observed")).toBeVisible();
  if (adapter === "vite") {
    await writeFile(absoluteFixture, original.replace("Vite notebook", "Vite notebook updated"));
    await expect(frame.getByRole("heading", { name: "Vite notebook updated" })).toBeVisible();
    await writeFile(absoluteFixture, original);
    await expect(frame.getByRole("heading", { name: "Vite notebook", exact: true })).toBeVisible();
  }
  const previewFrame = page.frames().find((candidate) => candidate.url() === `${app}/`);
  assert.ok(previewFrame, "Expected the notebook preview frame");
  await Promise.all([
    page.waitForEvent("framenavigated", {
      predicate: (candidate) => candidate === previewFrame,
      timeout: 30_000,
    }),
    frame.locator("body").evaluate(() => location.reload()),
  ]);
  await ready();
  await button.click();
  await expect.poll(async () => (await clickTraces()).length).toBe(5);
  await expect(save).toBeVisible();
  assert.deepEqual(browserErrors, []);
  assert.equal(agentRequests, 0, "Tracing should not contact the agent endpoint");
  console.log(
    JSON.stringify({
      adapter,
      requests,
      responses,
      clicks,
      route: await network("route"),
      previewRefresh: true,
    }),
  );
} catch (error) {
  if (page)
    console.error(
      "Observed events",
      await page.evaluate(() => window.sourcepathEvents).catch(() => []),
    );
  throw error;
} finally {
  if (original && adapter === "vite") await writeFile(absoluteFixture, original);
  await context?.close();
  await browser?.close();
  if (target.pid && target.exitCode === null) {
    if (process.platform === "win32")
      spawnSync("taskkill", ["/PID", String(target.pid), "/T", "/F"], { stdio: "ignore" });
    else process.kill(-target.pid, "SIGTERM");
  }
}
