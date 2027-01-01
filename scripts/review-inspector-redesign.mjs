import { chromium } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { format } from "prettier";

const root = resolve(import.meta.dirname, "..");
const output = join(root, "docs", "demo-recording");
const phase = process.argv[2];
if (phase !== "before" && phase !== "after") throw new Error("Use before or after");
const chrome =
  process.env.SOURCEPATH_CHROMIUM_PATH ||
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const inspector = "http://127.0.0.1:3100";
const target = "http://127.0.0.1:3000";
const api = "http://127.0.0.1:8100";
const project = resolve(root, "..", "pocketLedger");
await mkdir(output, { recursive: true });
for (const url of [inspector, `${target}/expenses`, `${api}/health`]) {
  if (!(await fetch(url)).ok) throw new Error(`Local service unavailable: ${url}`);
}
const browser = await chromium.launch({ headless: true, executablePath: chrome });
try {
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
  ]) {
    const record = phase === "after" && viewport.width === 1920;
    const context = await browser.newContext({
      viewport,
      deviceScaleFactor: 1,
      ...(record ? { recordVideo: { dir: tmpdir(), size: viewport } } : {}),
    });
    const page = await context.newPage();
    const video = page.video();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const name = `inspector-redesign-${phase}-${viewport.width}`;
    try {
      await page.goto(inspector);
      await page.getByRole("button", { name: /API (online|offline) · Retry/ }).waitFor();
      await page.screenshot({ path: join(output, `${name}-connect.png`) });
      if (record) await page.waitForTimeout(1800);
      await page.getByLabel("Local app URL").fill(target);
      await page.getByLabel("Project directory").fill(project);
      await page.getByRole("button", { name: "Open local preview" }).click();
      const frame = page.frameLocator("iframe");
      await frame.getByRole("link", { name: "Expenses" }).first().click();
      await frame.getByRole("heading", { name: "Expenses", exact: true }).waitFor();
      await frame.locator("body").evaluate(async () => {
        const key = Symbol.for("sourcepath.runtime.v1");
        const start = Date.now();
        while (typeof globalThis[key]?.emitHandler !== "function") {
          if (Date.now() - start > 20000) throw new Error("Runtime bridge unavailable");
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
      });
      await page.getByRole("tab", { name: "Trace" }).click();
      await page.waitForTimeout(record ? 2800 : 1400);
      await page.screenshot({ path: join(output, `${name}-workspace.png`) });
      const responsePromise = page.waitForResponse(
        (response) => response.url() === `${api}/inspect` && response.request().method() === "POST",
        { timeout: 180000 },
      );
      await frame.getByRole("button", { name: "Add expense", exact: true }).click();
      await frame.getByRole("dialog").waitFor();
      await page.getByRole("region", { name: "Observed runtime trace" }).waitFor();
      await page.locator(".traceStep").first().waitFor();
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
        throw new Error("Invalid trace response");
      const rank = body.mathces.findIndex(
        (match) =>
          match.path === sent.trace_events[0].path &&
          match.start_line <= sent.trace_events[0].line &&
          sent.trace_events[0].line <= match.end_line,
      );
      if (rank < 0) throw new Error("Observed location missing from retrieved matches");
      await page
        .getByRole("region", { name: "Observed runtime trace" })
        .getByRole("button", { name: /expense-workspace\.tsx/ })
        .waitFor();
      await page.screenshot({ path: join(output, `${name}-trace.png`) });
      if (record) {
        await page.getByText("What this evidence shows").click();
        await page.waitForTimeout(2200);
        await page.getByText("What this evidence shows").click();
      }
      await page
        .getByRole("region", { name: "Observed runtime trace" })
        .getByRole("button", { name: /expense-workspace\.tsx/ })
        .click();
      await page.getByRole("region", { name: "Retrieved source viewer" }).waitFor();
      await page.screenshot({ path: join(output, `${name}-source.png`) });
      await page.waitForTimeout(record ? 4000 : 2200);
      if (record) {
        await page.getByRole("tab", { name: "Related Context" }).click();
        await page
          .locator(`#source-match-${rank}`)
          .evaluate((element) => element.scrollIntoView({ block: "start" }));
        await page.waitForTimeout(3500);
        await page.screenshot({ path: join(output, `${name}-context.png`) });
      }
      await page.getByRole("tab", { name: "Trace" }).click();
      await page.waitForTimeout(record ? 2600 : 1200);
      if (errors.length) throw new Error(`Browser errors: ${errors.join(" | ")}`);
      if (record)
        await writeFile(
          join(output, "inspector-redesign-verification.json"),
          await format(
            JSON.stringify(
              {
                interaction_id: sent.interaction_id,
                query: sent.query,
                observed_events: sent.trace_events,
                source_rank: rank + 1,
                source_path: body.mathces[rank].path,
                source_range: [body.mathces[rank].start_line, body.mathces[rank].end_line],
                score: body.mathces[rank].score,
                generation_status: body.generation_status,
                browser_errors: errors,
              },
              null,
              2,
            ),
            { parser: "json" },
          ),
        );
    } finally {
      await context.close();
      if (record && video) await video.saveAs(join(output, "inspector-redesign-full.webm"));
    }
  }
} finally {
  await browser.close();
}
if (phase === "after") {
  const result = spawnSync(
    "ffmpeg",
    [
      "-y",
      "-i",
      join(output, "inspector-redesign-full.webm"),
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
      join(output, "inspector-redesign-demo.mp4"),
    ],
    { encoding: "utf8" },
  );
  if (result.status !== 0) throw new Error(`FFmpeg failed: ${result.stderr?.slice(-500)}`);
}
