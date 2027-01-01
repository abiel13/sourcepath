import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const root = resolve(import.meta.dirname, "..");
const output = join(root, "docs", "demo-recording");
const projectPath = resolve(
  process.env.SOURCEPATH_TEST_PROJECT || resolve(root, "../pocketLedger"),
);
const apiUrl = "http://127.0.0.1:8100";
const inspectorUrl = "http://127.0.0.1:3100";
const appUrl = "http://127.0.0.1:3001";
const chrome =
  process.env.SOURCEPATH_CHROMIUM_PATH ||
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const rawVideo = join(output, "runtime-trace-full.webm");
const fullVideo = join(output, "runtime-trace-full.mp4");

for (const url of [inspectorUrl, `${appUrl}/expenses`, `${apiUrl}/health`]) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
}
const schema = await (await fetch(`${apiUrl}/openapi.json`)).json();
if (!schema.components.schemas.InspectionRequest.properties.trace_events) {
  throw new Error("Port 8100 has the old inspection contract.");
}
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: chrome });
const context = await browser.newContext({
  viewport: { width: 1600, height: 900 },
  deviceScaleFactor: 1,
  recordVideo: { dir: tmpdir(), size: { width: 1600, height: 900 } },
});
const page = await context.newPage();
page.on("pageerror", (error) => console.log("browser error", error.message.slice(0, 160)));
const video = page.video();
const start = Date.now();
const interactions = [];
try {
  await page.goto(inspectorUrl, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "API online · Retry" }).waitFor();
  await page.getByLabel("Local app URL").fill(appUrl);
  await page.getByLabel("Project directory").fill(projectPath);
  await page.getByRole("button", { name: "Open local preview" }).click();
  const frame = page.frameLocator("iframe");
  await frame.getByRole("link", { name: "Expenses" }).first().click();
  await frame.getByRole("heading", { name: "Expenses", exact: true }).waitFor();
  await frame.locator("body").evaluate(async () => {
    await new Promise((resolve, reject) => {
      const started = Date.now();
      const timer = setInterval(() => {
        if (typeof window.sourcepathTrace?.emit === "function") {
          clearInterval(timer);
          resolve();
        } else if (Date.now() - started > 20_000) {
          clearInterval(timer);
          reject(new Error("Pocket Ledger bridge did not install"));
        }
      }, 100);
    });
  });
  const bridgeState = await frame.locator("body").evaluate(() => ({
    installed: typeof window.sourcepathTrace?.emit === "function",
    origin: document.querySelector("script[src*='sourcepath-click-bridge']")?.dataset
      .sourcepathOrigin,
    route: location.pathname,
  }));
  console.log("bridgeState", bridgeState);
  await page.getByRole("tab", { name: "Trace" }).click();
  await page.waitForTimeout(1800);

  for (let clickNumber = 1; clickNumber <= 2; clickNumber++) {
    const requestPromise = page.waitForRequest(
      (request) => request.url() === `${apiUrl}/inspect` && request.method() === "POST",
      { timeout: 20_000 },
    );
    void requestPromise.catch(() => {});
    const responsePromise = page.waitForResponse(
      (response) =>
        response.url() === `${apiUrl}/inspect` && response.request().method() === "POST",
      { timeout: 180_000 },
    );
    void responsePromise.catch(() => {});
    await frame.getByRole("button", { name: "Add expense", exact: true }).click();
    await frame.getByRole("dialog").waitFor();
    await page.getByRole("region", { name: "Observed runtime trace" }).waitFor();
    await page.locator(".traceStep").nth(2).waitFor();
    const labels = await page.locator(".traceStep strong").allTextContents();
    console.log(`Click ${clickNumber}: observed ${labels.length} trace steps`);
    const expected = [
      "Add expense handler entered",
      "Dialog state update requested",
      "Add expense dialog opened after render",
    ];
    if (labels.join("|") !== expected.join("|")) {
      throw new Error(`Unexpected observed trace order on click ${clickNumber}`);
    }
    const request = await requestPromise;
    const sent = request.postDataJSON();
    if (
      sent.project_path !== projectPath ||
      sent.query !== "Find code for Add expense button on route /expenses" ||
      sent.button_label !== "Add expense" ||
      sent.generate_explanation !== false ||
      !Array.isArray(sent.trace_events) ||
      sent.trace_events.length !== 3 ||
      sent.trace_events.some(
        (event, index) =>
          event.interaction_id !== sent.interaction_id || event.sequence !== index + 1,
      )
    ) {
      throw new Error(`Invalid correlated inspection request on click ${clickNumber}`);
    }
    const response = await responsePromise;
    if (!response.ok()) throw new Error(`Inspection returned HTTP ${response.status()}`);
    const body = await response.json();
    if (
      body.interaction_id !== sent.interaction_id ||
      body.generation_status !== "skipped" ||
      !Array.isArray(body.trace_events) ||
      body.trace_events.length !== 3
    ) {
      throw new Error(`Trace or generation status was wrong on click ${clickNumber}`);
    }
    const targetIndex = body.mathces.findIndex(
      (match) =>
        match.path === "src/components/expense-workspace.tsx" &&
        match.text.includes('data-sourcepath-label="Add expense"') &&
        match.text.includes('setDialog({ kind: "form", traceInteractionId: interactionId })'),
    );
    const firstMatch = body.mathces[0];
    if (!firstMatch) throw new Error("Retrieval returned no matches.");
    interactions.push({
      interaction_id: sent.interaction_id,
      trace_types: sent.trace_events.map((event) => event.event_type),
      trace_sequences: sent.trace_events.map((event) => event.sequence),
      exact_handler_rank: targetIndex < 0 ? null : targetIndex + 1,
      top_path: firstMatch.path,
      top_lines: [firstMatch.start_line, firstMatch.end_line],
      result_count: body.mathces.length,
      dialog_open: true,
    });
    if (clickNumber === 1) {
      await page.waitForTimeout(2500);
      await page.getByRole("tab", { name: "Related Context" }).click();
      const card = page.locator(".resultCard").first();
      await card.scrollIntoViewIfNeeded();
      await page.waitForTimeout(2600);
      await page.getByRole("tab", { name: "Trace" }).click();
      await page.waitForTimeout(2700);
      await frame.getByRole("button", { name: "Close dialog" }).click();
      await frame.getByRole("dialog").waitFor({ state: "hidden" });
      await page.waitForTimeout(1000);
    }
  }
  if (interactions[0].interaction_id === interactions[1].interaction_id) {
    throw new Error("Repeated clicks reused a correlation ID.");
  }
  await page.waitForTimeout(1800);
} finally {
  await context.close();
  await video?.saveAs(rawVideo);
  await browser.close();
}
const verification = {
  recorded_at: new Date(start).toISOString(),
  viewport: "1600x900",
  interactions,
  repeated_click_ids_distinct: true,
  generation_skipped_to_avoid_paid_usage: true,
  elapsed_seconds: (Date.now() - start) / 1000,
};
await writeFile(
  join(output, "runtime-trace-verification.json"),
  JSON.stringify(verification, null, 2) + "\n",
);
const ffmpeg = spawnSync(
  "ffmpeg",
  [
    "-y",
    "-i",
    rawVideo,
    "-an",
    "-c:v",
    "libx264",
    "-crf",
    "19",
    "-preset",
    "medium",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    fullVideo,
  ],
  { encoding: "utf8" },
);
if (ffmpeg.status !== 0) throw new Error(`FFmpeg conversion failed: ${ffmpeg.stderr.slice(-500)}`);
console.log(fullVideo);
console.log(JSON.stringify(verification, null, 2));
