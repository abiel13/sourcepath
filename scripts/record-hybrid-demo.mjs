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
const appUrl = "http://localhost:3000";
const inspectorUrl = "http://127.0.0.1:3100";
const apiUrl = "http://127.0.0.1:8100";
const chrome =
  process.env.SOURCEPATH_CHROMIUM_PATH ||
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const rawVideo = join(output, "hybrid-demo-full.webm");
const mp4Video = join(output, "hybrid-demo-full.mp4");
const reportPath = join(output, "hybrid-demo-verification.json");

async function checkService(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} returned HTTP ${response.status}`);
  return response;
}

await checkService(inspectorUrl);
await checkService(appUrl);
const health = await (await checkService(`${apiUrl}/health`)).json();
if (health.status !== "ok" || health.service !== "retrieval") {
  throw new Error("The local retrieval API is not healthy.");
}
const schema = await (await checkService(`${apiUrl}/openapi.json`)).json();
if (!schema.components.schemas.InspectionRequest.required.includes("query")) {
  throw new Error("Port 8100 is serving the old inspection contract.");
}

await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: chrome });
const context = await browser.newContext({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 1,
  recordVideo: { dir: tmpdir(), size: { width: 1920, height: 1080 } },
});
const page = await context.newPage();
const video = page.video();
const started = Date.now();
let verification;
try {
  await page.goto(inspectorUrl, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "API online · Retry" }).waitFor({ timeout: 15_000 });
  await page.getByLabel("Local app URL").fill(appUrl);
  await page.getByLabel("Project directory").fill(projectPath);
  await page.getByRole("button", { name: "Open local preview" }).click();
  const frame = page.frameLocator("iframe");
  await frame.getByRole("heading", { name: "Overview", exact: true }).waitFor();
  await frame.getByRole("button", { name: "Add expense", exact: true }).waitFor();
  await frame.locator("body").evaluate(async () => {
    await new Promise((resolve, reject) => {
      const started = Date.now();
      const timer = setInterval(() => {
        const loaded = performance
          .getEntriesByType("resource")
          .some((entry) => entry.name.endsWith("/sourcepath-click-bridge.js"));
        if (loaded) {
          clearInterval(timer);
          resolve();
        } else if (Date.now() - started > 10_000) {
          clearInterval(timer);
          reject(new Error("Click bridge did not load"));
        }
      }, 100);
    });
  });

  const before = await page.locator(".preview, .inspector").evaluateAll((items) =>
    items.map((item) => ({
      top: item.getBoundingClientRect().top,
      height: item.getBoundingClientRect().height,
    })),
  );
  await page.waitForTimeout(2400);

  const requestPromise = page.waitForRequest(
    (request) => request.url() === `${apiUrl}/inspect` && request.method() === "POST",
    { timeout: 15_000 },
  );
  const responsePromise = page.waitForResponse(
    (response) => response.url() === `${apiUrl}/inspect` && response.request().method() === "POST",
    { timeout: 180_000 },
  );
  await frame.getByRole("button", { name: "Add expense", exact: true }).click();
  const request = await requestPromise;
  const requestBody = request.postDataJSON();
  if (
    requestBody.query !== "Find code for Add expense button on route /" ||
    requestBody.button_label !== "Add expense" ||
    requestBody.project_path !== projectPath ||
    !requestBody.interaction_id
  ) {
    throw new Error("The click did not generate the expected real inspection request.");
  }
  await page.getByText("Captured click: Add expense · button · /").waitFor();
  await page.getByLabel("Search query").waitFor();
  await page.getByText("Searching local project…").waitFor();
  const loadingStarted = Date.now();
  await page.waitForTimeout(2200);

  const response = await responsePromise;
  if (!response.ok()) throw new Error(`Real inspect request returned HTTP ${response.status()}`);
  const body = await response.json();
  if (body.interaction_id !== requestBody.interaction_id || !Array.isArray(body.mathces)) {
    throw new Error("The real response did not match the click interaction.");
  }
  const rankIndex = body.mathces.findIndex(
    (match) =>
      match.path.endsWith("src\\components\\expense-workspace.tsx") &&
      match.text.includes('data-sourcepath-label="Add expense"') &&
      match.text.includes('onClick={() => setDialog({ kind: "form" })}'),
  );
  if (rankIndex < 0)
    throw new Error("The clicked button and handler were absent from returned matches.");
  const match = body.mathces[rankIndex];
  const card = page.locator(".resultCard").nth(rankIndex);
  await card.waitFor({ timeout: 20_000 });
  await page.waitForTimeout(1200);
  await card.scrollIntoViewIfNeeded();
  const code = card.locator(".code");
  await code.evaluate((element) => {
    const line = Array.from(element.querySelectorAll(".codeLine")).find(
      (item) =>
        item.textContent?.includes('data-sourcepath-label="Add expense"') &&
        item.textContent?.includes("onClick"),
    );
    if (!line) throw new Error("Clicked button line is missing from rendered code.");
    element.scrollTop +=
      line.getBoundingClientRect().top - element.getBoundingClientRect().top - 80;
  });
  await page.waitForTimeout(500);
  if (
    !(await card.isVisible()) ||
    !(await card.innerText()).includes('data-sourcepath-label="Add expense"')
  ) {
    throw new Error("The target result card was not visible in the inspector.");
  }
  const after = await page.locator(".preview, .inspector").evaluateAll((items) =>
    items.map((item) => ({
      top: item.getBoundingClientRect().top,
      height: item.getBoundingClientRect().height,
    })),
  );
  if (
    before.some(
      (rect, index) =>
        Math.abs(rect.top - after[index].top) > 1 ||
        Math.abs(rect.height - after[index].height) > 1,
    )
  ) {
    throw new Error("Preview or inspector shifted after results loaded.");
  }
  const panelScroll = await page.locator(".panel").evaluate((panel) => ({
    top: panel.scrollTop,
    height: panel.clientHeight,
    contentHeight: panel.scrollHeight,
  }));
  const handlerLineVisible = await code.evaluate((element) => {
    const line = Array.from(element.querySelectorAll(".codeLine")).find(
      (item) =>
        item.textContent?.includes('data-sourcepath-label="Add expense"') &&
        item.textContent?.includes("onClick"),
    );
    if (!line) return false;
    const lineBox = line.getBoundingClientRect();
    const codeBox = element.getBoundingClientRect();
    return lineBox.top >= codeBox.top && lineBox.bottom <= codeBox.bottom;
  });
  if (!handlerLineVisible) throw new Error("The button handler line is clipped in the final view.");
  await page.waitForTimeout(4200);
  verification = {
    recorded_at: new Date(started).toISOString(),
    viewport: "1920x1080",
    actual_query: requestBody.query,
    captured_button_label: requestBody.button_label,
    response_interaction_matches_request: true,
    result_count: body.mathces.length,
    target_rank: rankIndex + 1,
    target_path: match.path,
    target_start_line: match.start_line,
    target_end_line: match.end_line,
    target_score: match.score,
    button_and_handler_in_same_returned_chunk: true,
    handler_line_visible_in_final_view: true,
    loading_visible_seconds_at_least: 2.2,
    stable_panels: true,
    panel_scroll: panelScroll,
    elapsed_seconds: (Date.now() - started) / 1000,
  };
} finally {
  await context.close();
  await video?.saveAs(rawVideo);
  await browser.close();
}

await writeFile(reportPath, JSON.stringify(verification, null, 2) + "\n");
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
    mp4Video,
  ],
  { encoding: "utf8" },
);
if (ffmpeg.error) {
  console.log(`Recorded WebM: ${rawVideo}`);
} else if (ffmpeg.status !== 0) {
  throw new Error(`FFmpeg conversion failed: ${ffmpeg.stderr.slice(-1000)}`);
} else {
  console.log(`Recorded MP4: ${mp4Video}`);
}
console.log(JSON.stringify(verification, null, 2));
