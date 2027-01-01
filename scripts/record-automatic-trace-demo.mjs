import { chromium } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const output = join(root, "docs", "demo-recording");
const projectPath = resolve(root, "..", "pocketLedger");
const appUrl = "http://127.0.0.1:3000";
const inspectorUrl = "http://127.0.0.1:3100";
const apiUrl = "http://127.0.0.1:8100";
const chrome =
  process.env.SOURCEPATH_CHROMIUM_PATH ||
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

for (const url of [inspectorUrl, `${appUrl}/expenses`, `${apiUrl}/health`]) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
}
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: chrome });
const context = await browser.newContext({
  viewport: { width: 1600, height: 900 },
  deviceScaleFactor: 1,
  recordVideo: { dir: tmpdir(), size: { width: 1600, height: 900 } },
});
const page = await context.newPage();
const video = page.video();
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
let verification;
try {
  await page.goto(inspectorUrl);
  await page.addStyleTag({ content: "#path { -webkit-text-security: disc; }" });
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
  await page.getByRole("tab", { name: "Trace" }).click();
  await page.waitForTimeout(1400);

  const responsePromise = page.waitForResponse(
    (response) => response.url() === `${apiUrl}/inspect` && response.request().method() === "POST",
    { timeout: 180_000 },
  );
  await frame.getByRole("button", { name: "Add expense", exact: true }).click();
  await frame.getByRole("dialog").waitFor();
  await page.getByRole("region", { name: "Observed runtime trace" }).waitFor();
  await page.locator(".traceStep").first().waitFor();
  await page.screenshot({ path: join(output, "automatic-trace-observed.png") });
  await page.waitForTimeout(1500);

  const response = await responsePromise;
  if (!response.ok()) throw new Error(`Inspection HTTP ${response.status()}`);
  const sent = response.request().postDataJSON();
  const body = await response.json();
  if (
    sent.generate_explanation !== false ||
    sent.trace_events.length !== 1 ||
    sent.trace_events[0].event_type !== "handler_entered" ||
    body.interaction_id !== sent.interaction_id
  )
    throw new Error("Invalid automatic trace inspection response");
  const sourceRank = body.mathces.findIndex(
    (match) =>
      match.path === sent.trace_events[0].path &&
      match.start_line <= sent.trace_events[0].line &&
      sent.trace_events[0].line <= match.end_line,
  );
  if (sourceRank < 0) throw new Error("Observed source location was outside returned matches");
  const sourceLink = page
    .getByRole("region", { name: "Observed runtime trace" })
    .getByRole("button", {
      name: /expense-workspace\.tsx/,
    });
  await sourceLink.click();
  await page.getByRole("region", { name: "Retrieved source viewer" }).waitFor();
  await page.screenshot({ path: join(output, "automatic-trace-source.png") });
  await page.waitForTimeout(2200);
  await page.getByRole("tab", { name: "Related Context" }).click();
  await page.locator(`#source-match-${sourceRank}`).scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(output, "automatic-trace-retrieval.png") });
  await page.waitForTimeout(1800);
  await page.getByRole("tab", { name: "Trace" }).click();
  await page.waitForTimeout(2000);
  if (errors.length) throw new Error(`Browser errors: ${errors.join(" | ")}`);
  verification = {
    recorded_at: new Date().toISOString(),
    interaction_id: sent.interaction_id,
    observed_events: sent.trace_events,
    dialog_open: true,
    query: sent.query,
    retrieved_count: body.mathces.length,
    source_rank: sourceRank + 1,
    source_range: [body.mathces[sourceRank].start_line, body.mathces[sourceRank].end_line],
    score: body.mathces[sourceRank].score,
    generation_status: body.generation_status,
    browser_errors: errors,
  };
} finally {
  await context.close();
  await video?.saveAs(join(output, "automatic-trace-full.webm"));
  await browser.close();
}
await writeFile(
  join(output, "automatic-trace-verification.json"),
  JSON.stringify(verification, null, 2) + "\n",
);
const fullMp4 = join(output, "automatic-trace-full.mp4");
const ffmpeg = spawnSync(
  "ffmpeg",
  [
    "-y",
    "-i",
    join(output, "automatic-trace-full.webm"),
    "-an",
    "-c:v",
    "libx264",
    "-preset",
    "medium",
    "-crf",
    "19",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    fullMp4,
  ],
  { encoding: "utf8" },
);
if (ffmpeg.status !== 0) throw new Error(`FFmpeg failed: ${ffmpeg.stderr.slice(-500)}`);
console.log(fullMp4);
console.log(JSON.stringify(verification, null, 2));
