import { chromium } from "@playwright/test";
import { resolve } from "node:path";

const appUrl = "http://127.0.0.1:3000";
const inspectorUrl = "http://127.0.0.1:3100";
const apiUrl = "http://127.0.0.1:8100";
const projectPath = process.env.SOURCEPATH_TEST_PROJECT
  ? resolve(process.env.SOURCEPATH_TEST_PROJECT)
  : resolve(import.meta.dirname, "..", "..", "pocketLedger");
const chrome =
  process.env.SOURCEPATH_CHROMIUM_PATH ||
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

for (const url of [inspectorUrl, `${appUrl}/expenses`, `${apiUrl}/health`]) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
}

const browser = await chromium.launch({ headless: true, executablePath: chrome });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
try {
  await page.goto(inspectorUrl, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.getByRole("button", { name: "API online · Retry" }).waitFor();
  await page.getByLabel("Local app URL").fill(appUrl);
  await page.getByLabel("Project directory").fill(projectPath);
  await page.getByRole("button", { name: "Open local preview" }).click();
  const frame = page.frameLocator("iframe");
  await frame.getByRole("link", { name: "Expenses" }).first().click();
  await frame.getByRole("heading", { name: "Expenses", exact: true }).waitFor();
  await frame.locator("body").evaluate(async () => {
    const key = Symbol.for("sourcepath.runtime.v1");
    const start = Date.now();
    while (typeof globalThis[key]?.emitHandler !== "function") {
      if (Date.now() - start > 20_000) throw new Error("Runtime bridge did not load");
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  });
  const button = frame.getByRole("button", { name: "Add expense", exact: true });
  const responses = [];
  for (let i = 0; i < 2; i++) {
    const responsePromise = page.waitForResponse(
      (response) =>
        response.url() === `${apiUrl}/inspect` && response.request().method() === "POST",
      { timeout: 180_000 },
    );
    await button.click();
    await frame.getByRole("dialog").waitFor();
    await page.locator(".traceStep").first().waitFor();
    const response = await responsePromise;
    if (!response.ok()) throw new Error(`Inspection HTTP ${response.status()}`);
    const sent = response.request().postDataJSON();
    const body = await response.json();
    if (sent.interaction_id !== body.interaction_id || sent.trace_events.length < 1) {
      throw new Error("Missing correlated runtime evidence");
    }
    if (sent.trace_events.some((event) => event.event_type !== "handler_entered")) {
      throw new Error("Unexpected event type");
    }
    responses.push({
      interaction_id: sent.interaction_id,
      trace_events: sent.trace_events,
      matches: body.mathces.map(({ path, start_line, end_line, score }) => ({
        path,
        start_line,
        end_line,
        score,
      })),
      query: sent.query,
      dialog_open: true,
    });
    if (i === 0) {
      await frame.getByRole("button", { name: "Close dialog" }).click();
      await frame.getByRole("dialog").waitFor({ state: "hidden" });
    }
  }
  if (responses[0].interaction_id === responses[1].interaction_id) {
    throw new Error("Repeated clicks reused an interaction ID");
  }
  await frame.getByRole("button", { name: "Close dialog" }).click();
  await frame.getByPlaceholder("Search merchant or description").fill("north");
  await frame.getByRole("button", { name: "Clear filters" }).click();
  await page.getByText("No handler trace observed").waitFor();
  await frame.locator("body").evaluate(() => location.reload());
  await frame.getByRole("heading", { name: "Expenses", exact: true }).waitFor();
  await frame.locator("body").evaluate(async () => {
    const key = Symbol.for("sourcepath.runtime.v1");
    const start = Date.now();
    while (typeof globalThis[key]?.emitHandler !== "function") {
      if (Date.now() - start > 20_000) throw new Error("Runtime bridge did not reload");
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  });
  const reloadedResponse = page.waitForResponse(
    (response) => response.url() === `${apiUrl}/inspect` && response.request().method() === "POST",
    { timeout: 180_000 },
  );
  await button.click();
  await frame.getByRole("dialog").waitFor();
  const reloadRequest = (await reloadedResponse).request().postDataJSON();
  if (
    responses.some((item) => item.interaction_id === reloadRequest.interaction_id) ||
    reloadRequest.trace_events.length !== 1
  )
    throw new Error("Reload reused old trace evidence");
  if (errors.length) throw new Error(`Browser errors: ${errors.join(" | ")}`);
  console.log(
    JSON.stringify(
      {
        responses,
        unsupported_clear_filters: true,
        reload_interaction_id: reloadRequest.interaction_id,
        browser_errors: errors,
      },
      null,
      2,
    ),
  );
} catch (error) {
  await page.screenshot({
    path: resolve(import.meta.dirname, "..", "docs", "demo-recording", "automatic-smoke-debug.png"),
  });
  console.log(
    "frames",
    page.frames().map((item) => item.url()),
  );
  throw error;
} finally {
  await browser.close();
}
