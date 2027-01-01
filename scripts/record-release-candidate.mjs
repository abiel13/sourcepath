import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";

const output = resolve("docs/demo-recording");
const app = "http://127.0.0.1:3000";
const inspector = "http://127.0.0.1:3100";
const api = "http://127.0.0.1:8100";
const project = resolve(import.meta.dirname, "../../pocketLedger");
const browser = await chromium.launch({
  executablePath:
    process.env.SOURCEPATH_CHROMIUM_PATH ||
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
});
const viewport = { width: 1920, height: 1080 };
const context = await browser.newContext({
  viewport,
  recordVideo: { dir: tmpdir(), size: viewport },
});
const started = performance.now();
const page = await context.newPage();
const recording = page.video();
const captions = [];
const now = () => (performance.now() - started) / 1000;
const pause = (milliseconds) => page.waitForTimeout(milliseconds);
const speak = (text) => captions.push({ at: now(), text });
const frame = page.frameLocator("iframe");
const branch = () =>
  page
    .getByRole("region", { name: "Branch evidence" })
    .locator("details")
    .filter({ hasText: "handle · src/server/http.ts:11:3" });
const notes = { modelCalled: false };
let start;
let teaser;
try {
  await page.goto(inspector, { timeout: 90000 });
  await page.getByRole("button", { name: "API online · Retry" }).waitFor({ timeout: 120000 });
  await page.addStyleTag({ content: "#path { -webkit-text-security: disc; }" });
  await page.getByLabel("Local app URL").fill(`${app}/expenses`);
  await page.getByLabel("Project directory").fill(project);
  await page.getByRole("button", { name: "Open local preview" }).click();
  await frame.getByRole("heading", { name: "Expenses", exact: true }).waitFor({ timeout: 90000 });
  await frame.locator("body").evaluate(async () => {
    const deadline = Date.now() + 20000;
    while (!globalThis[Symbol.for("sourcepath.runtime.v1")]) {
      if (Date.now() > deadline) throw new Error("Missing trace runtime");
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  });
  start = now();
  speak("SOURCEPATH  /  A local execution inspector");
  await pause(4500);
  speak("Local archive verified with npm install --save-dev ./sourcepath-local-0.1.0-rc.2.tgz");
  await pause(5200);
  speak("npx --no-install sourcepath setup   ·   npx --no-install sourcepath run");
  await pause(5200);
  const clickResult = page.waitForResponse(
    (response) => response.url() === `${api}/inspect` && response.request().method() === "POST",
    { timeout: 120000 },
  );
  await frame.getByRole("button", { name: "Add expense", exact: true }).click();
  const dialog = frame.getByRole("dialog");
  await dialog.waitFor();
  await page.getByText("Click handler entered", { exact: true }).waitFor();
  speak("Add expense opens the form. The trace records the handler that entered.");
  const retrieval = await clickResult;
  assert.ok(retrieval.ok());
  assert.equal(retrieval.request().postDataJSON().generate_explanation, false);
  const { mathces: hits } = await retrieval.json();
  const rank = hits.findIndex(
    (hit) =>
      hit.path.endsWith("expense-workspace.tsx") && hit.start_line <= 75 && hit.end_line >= 75,
  );
  assert.ok(rank >= 0);
  notes.addExpense = {
    retrieval: retrieval.status(),
    generation: false,
    handlerMatchRank: rank + 1,
  };
  await pause(4200);
  await page
    .getByRole("region", { name: "Observed runtime trace" })
    .getByRole("button", { name: /expense-workspace\.tsx/ })
    .click();
  await page.getByRole("region", { name: "Retrieved source viewer" }).waitFor();
  speak("Open the matched source at the observed handler line.");
  await pause(6600);
  await dialog.getByLabel("Merchant").fill("Sourcepath demo fixture");
  await dialog.getByLabel("Amount (USD)").fill("1.00");
  teaser = now();
  speak("Create expense sends a real POST request.");
  await pause(2500);
  const endpoint = `${app}/api/expenses`;
  const successPromise = page.waitForResponse(
    (response) => response.url() === endpoint && response.request().method() === "POST",
    { timeout: 90000 },
  );
  await dialog.getByRole("button", { name: "Create expense" }).click();
  const success = await successPromise;
  assert.equal(success.status(), 201);
  assert.equal(
    JSON.parse(await success.headerValue("x-sourcepath-changes")).changes[0].outcome,
    "confirmed",
  );
  const data = page.getByRole("region", { name: "Observed data changes" });
  await data.getByText("Confirmed change").waitFor();
  await data.evaluate((element) => element.scrollIntoView({ block: "start" }));
  speak("SQLite confirmed the insert. The write links to its owning span and source.");
  await pause(6900);
  const timeline = page.getByRole("region", { name: "Observed nested execution" });
  await timeline.evaluate((element) => element.scrollIntoView({ block: "start" }));
  speak("Follow the submit await into the API route, body reader, and service calls.");
  await pause(6700);
  await branch().locator("summary").click();
  await branch()
    .getByText("Catch body · Unobserved in this interaction", { exact: true })
    .waitFor();
  await branch().evaluate((element) => element.scrollIntoView({ block: "center" }));
  notes.success = { status: 201, write: "confirmed", catch: "unobserved" };
  speak("The catch body is a known alternative. This interaction did not enter it.");
  await pause(7300);
  await page.route(endpoint, async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    await route.continue({ postData: "{" });
  });
  await frame.getByRole("button", { name: "Add expense", exact: true }).click();
  await dialog.getByLabel("Merchant").fill("Sourcepath rejected fixture");
  await dialog.getByLabel("Amount (USD)").fill("1.00");
  speak("A test fixture substitutes malformed JSON to exercise a real failure.");
  await pause(3500);
  const failurePromise = page.waitForResponse(
    (response) => response.url() === endpoint && response.request().method() === "POST",
  );
  await dialog.getByRole("button", { name: "Create expense" }).click();
  const failure = await failurePromise;
  assert.equal(failure.status(), 400);
  assert.equal(await failure.headerValue("x-sourcepath-changes"), null);
  await branch().locator("summary").click();
  await branch().getByText("Catch body · Observed", { exact: true }).waitFor();
  await branch().evaluate((element) => element.scrollIntoView({ block: "center" }));
  notes.failure = { status: 400, write: "no supported write observed", catch: "observed" };
  speak("This time the catch body ran. Validation failed before a write.");
  await pause(7500);
  await data.evaluate((element) => element.scrollIntoView({ block: "start" }));
  await data.getByText("Request failed. No supported write was observed.").waitFor();
  speak("SOURCEPATH  /  Local evidence mode  /  Next.js Webpack development");
  await pause(6500);
  await page.screenshot({ path: join(output, "release-candidate-final.png") });
} finally {
  await context.close();
  await recording.saveAs(join(output, "release-candidate-raw.webm"));
  await browser.close();
}

function stamp(seconds) {
  const cs = Math.max(0, Math.round(seconds * 100));
  return `${Math.floor(cs / 360000)}:${String(Math.floor(cs / 6000) % 60).padStart(2, "0")}:${String(Math.floor(cs / 100) % 60).padStart(2, "0")}.${String(cs % 100).padStart(2, "0")}`;
}
const ass = [
  "[Script Info]",
  "ScriptType: v4.00+",
  "PlayResX: 1920",
  "PlayResY: 1080",
  "[V4+ Styles]",
  "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
  "Style: Caption,Segoe UI,28,&H00FFFFFF,&H00FFFFFF,&H00171A1D,&H00171A1D,0,0,0,0,100,100,0,0,3,8,0,2,110,110,37,1",
  "[Events]",
  "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  ...captions.map(
    (item, index) =>
      `Dialogue: 0,${stamp(item.at - start)},${stamp((captions[index + 1]?.at || item.at + 6) - start - 0.12)},Caption,,0,0,0,,${item.text}`,
  ),
].join("\n");
await writeFile(join(output, "release-candidate-captions.ass"), ass + "\n");
function ffmpeg(args) {
  const result = spawnSync("ffmpeg", ["-y", "-loglevel", "error", ...args], {
    cwd: output,
    encoding: "utf8",
  });
  if (result.status !== 0) throw new Error(result.stderr || "FFmpeg failed");
}
ffmpeg([
  "-ss",
  String(start),
  "-i",
  "release-candidate-raw.webm",
  "-an",
  "-vf",
  "ass=release-candidate-captions.ass",
  "-c:v",
  "libx264",
  "-pix_fmt",
  "yuv420p",
  "-movflags",
  "+faststart",
  "release-candidate-demo.mp4",
]);
ffmpeg([
  "-ss",
  String(teaser - start),
  "-i",
  "release-candidate-demo.mp4",
  "-t",
  "24",
  "-an",
  "-c:v",
  "libx264",
  "-pix_fmt",
  "yuv420p",
  "-movflags",
  "+faststart",
  "release-candidate-teaser.mp4",
]);
await writeFile(
  join(output, "release-candidate-demo-verification.json"),
  JSON.stringify(
    {
      ...notes,
      setupTrimmed: true,
      waitsShortened: false,
    },
    null,
    2,
  ) + "\n",
);
