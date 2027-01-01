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
const appUrl = "http://localhost:3000";
const chrome =
  process.env.SOURCEPATH_CHROMIUM_PATH ||
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const rawVideo = join(output, "rag-demo-full.webm");
const fullVideo = join(output, "rag-demo-full.mp4");

for (const url of [inspectorUrl, `${appUrl}/expenses`, `${apiUrl}/health`]) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
}
const schema = await (await fetch(`${apiUrl}/openapi.json`)).json();
if (!schema.components.schemas.InspectionRequest.properties.generate_explanation) {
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
const video = page.video();
const start = Date.now();
let verification;
try {
  await page.goto(inspectorUrl, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "API online · Retry" }).waitFor();
  await page.getByLabel("Local app URL").fill(appUrl);
  await page.getByLabel("Project directory").fill(projectPath);
  await page.getByRole("button", { name: "Open local preview" }).click();
  const frame = page.frameLocator("iframe");
  await frame.getByRole("link", { name: "Expenses" }).first().click();
  await frame.getByRole("heading", { name: "Expenses", exact: true }).waitFor();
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
          reject(new Error("Click bridge did not load on /expenses"));
        }
      }, 100);
    });
  });
  await page.getByRole("tab", { name: "Related Context" }).click();
  await page.getByLabel("Generate explanation with Gemini (optional)").check();
  await page.waitForTimeout(2500);

  const requestPromise = page.waitForRequest(
    (request) => request.url() === `${apiUrl}/inspect` && request.method() === "POST",
    { timeout: 30_000 },
  );
  const responsePromise = page.waitForResponse(
    (response) => response.url() === `${apiUrl}/inspect` && response.request().method() === "POST",
    { timeout: 180_000 },
  );
  void responsePromise.catch(() => {});
  await frame.getByRole("button", { name: "Add expense", exact: true }).click();
  await frame.getByRole("dialog").waitFor({ timeout: 10_000 });
  const request = await requestPromise;
  const sent = request.postDataJSON();
  if (
    sent.project_path !== projectPath ||
    sent.query !== "Find code for Add expense button on route /expenses" ||
    sent.button_label !== "Add expense" ||
    sent.generate_explanation !== true ||
    !sent.interaction_id
  ) {
    throw new Error("The real click did not send the expected inspection request.");
  }
  await page.getByText("Captured click: Add expense · button · /expenses").waitFor();
  const loadingObserved = await page
    .getByRole("status")
    .filter({ hasText: "Searching local project and generating" })
    .isVisible();
  await page.waitForTimeout(1200);
  const response = await responsePromise;
  if (!response.ok()) throw new Error(`Inspection returned HTTP ${response.status()}`);
  const body = await response.json();
  if (body.interaction_id !== sent.interaction_id || !Array.isArray(body.mathces)) {
    throw new Error("Inspection response did not match the click.");
  }
  const targetIndex = body.mathces.findIndex(
    (match) =>
      match.path === "src/components/expense-workspace.tsx" &&
      match.text.includes('data-sourcepath-label="Add expense"') &&
      match.text.includes('onClick={() => setDialog({ kind: "form" })}'),
  );
  if (targetIndex < 0) throw new Error("Clicked button and handler absent from ranked matches.");
  if (
    body.generation_status !== "complete" ||
    typeof body.explanation !== "string" ||
    !body.explanation.includes("src/components/expense-workspace.tsx") ||
    !body.explanation.includes("setDialog")
  ) {
    throw new Error("Grounded explanation for the handler was not returned.");
  }
  const card = page.locator(".resultCard").nth(targetIndex);
  await card.waitFor();
  const explanation = page.getByRole("region", { name: "Generated explanation" });
  await explanation.waitFor();
  await card.scrollIntoViewIfNeeded();
  await card.locator(".code").evaluate((element) => {
    const line = Array.from(element.querySelectorAll(".codeLine")).find((item) =>
      item.textContent?.includes('data-sourcepath-label="Add expense"'),
    );
    if (!line) throw new Error("Clicked button line missing from rendered code.");
    element.scrollTop +=
      line.getBoundingClientRect().top - element.getBoundingClientRect().top - 70;
  });
  await page.waitForTimeout(2100);
  await explanation.scrollIntoViewIfNeeded();
  await page.waitForTimeout(3300);
  const visible = await explanation.isVisible();
  if (!visible || !(await card.isVisible())) {
    throw new Error("The explanation or target code card was not rendered.");
  }
  verification = {
    recorded_at: new Date(start).toISOString(),
    query: sent.query,
    captured_label: sent.button_label,
    generation_enabled: sent.generate_explanation,
    generation_status: body.generation_status,
    target_rank: targetIndex + 1,
    target_path: body.mathces[targetIndex].path,
    target_start_line: body.mathces[targetIndex].start_line,
    target_end_line: body.mathces[targetIndex].end_line,
    target_score: body.mathces[targetIndex].score,
    explanation_cites_target: true,
    explanation_mentions_handler: true,
    retrieved_count: body.mathces.length,
    loading_observed: loadingObserved,
    elapsed_seconds: (Date.now() - start) / 1000,
  };
} finally {
  await context.close();
  await video?.saveAs(rawVideo);
  await browser.close();
}
await writeFile(
  join(output, "rag-demo-verification.json"),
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
