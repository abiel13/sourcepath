import { chromium } from "@playwright/test";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";

const browser = await chromium.launch({
  executablePath:
    process.env.SOURCEPATH_CHROMIUM_PATH ||
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
});
const viewport = { width: 1440, height: 900 };
const context = await browser.newContext({
  viewport,
  recordVideo: { dir: tmpdir(), size: viewport },
});
const started = performance.now();
const page = await context.newPage();
const video = page.video();
let trimStart;
let verified = false;
try {
  await page.goto("http://127.0.0.1:3100", { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.getByRole("button", { name: /API (online|offline) · Retry/ }).waitFor();
  await page.getByLabel("Local app URL").fill("http://127.0.0.1:3000/expenses");
  await page
    .getByLabel("Project directory")
    .fill(resolve(import.meta.dirname, "../../pocketLedger"));
  await page.getByRole("button", { name: "Open local preview" }).click();
  const frame = page.frameLocator("iframe");
  await frame.locator("body").evaluate(
    async () => {
      const deadline = Date.now() + 20000;
      while (!globalThis[Symbol.for("sourcepath.runtime.v1")]) {
        if (Date.now() >= deadline) throw new Error("Opt-in click bridge did not load");
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    },
    undefined,
    { timeout: 90000 },
  );
  await frame.getByRole("button", { name: "Add expense", exact: true }).click({ timeout: 90000 });
  const dialog = frame.getByRole("dialog");
  await dialog.getByLabel("Merchant").fill("Sourcepath request verification");
  await dialog.getByLabel("Amount (USD)").fill("1.00");
  trimStart = (performance.now() - started) / 1000;
  await page.waitForTimeout(2500);
  const responsePromise = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/expenses") && response.request().method() === "POST",
    { timeout: 60000 },
  );
  await dialog.getByRole("button", { name: "Create expense" }).click();
  const response = await responsePromise;
  if (response.status() !== 201) throw new Error(`Mutation returned ${response.status()}`);
  const evidence = await response.headerValue("x-sourcepath-route-entry");
  if (!evidence) throw new Error("Missing route evidence header");
  await page.getByText("Server route entered", { exact: true }).waitFor();
  await page.getByText("HTTP 201", { exact: true }).waitFor();
  await page.getByText("HTTP 201", { exact: true }).scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  await page.screenshot({ path: "docs/demo-recording/request-trace-verified.png" });
  await page.getByRole("button", { name: /src\/app\/api\/expenses\/route\.ts:15:8/ }).click();
  const editor = await page.getByRole("link", { name: "Open in VS Code" }).getAttribute("href");
  if (!editor?.endsWith("/src/app/api/expenses/route.ts:15:8")) {
    throw new Error("Server source location did not resolve");
  }
  console.log("Verified real HTTP 201 and observed server route", JSON.parse(evidence).path);
  await page.waitForTimeout(3500);
  verified = true;
} finally {
  await context.close();
  if (verified) {
    const result = spawnSync(
      "ffmpeg",
      [
        "-y",
        "-ss",
        String(trimStart),
        "-i",
        await video.path(),
        "-an",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        "docs/demo-recording/request-trace-demo.mp4",
      ],
      { encoding: "utf8" },
    );
    if (result.status !== 0) throw new Error(result.stderr || "FFmpeg failed");
  }
  await browser.close();
}
