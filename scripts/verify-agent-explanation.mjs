import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { chromium, expect } from "@playwright/test";

const [directory, ...options] = process.argv.slice(2);
const controlled = options.includes("--controlled");
const excerpts = options.includes("--excerpts");
const recording = options.find((option) => !option.startsWith("--"));
assert.ok(!excerpts || !controlled);
assert.ok(directory, "Pass the disposable fixture with the candidate installed.");
const project = resolve(directory);
const target = spawn(
  process.execPath,
  [
    join(project, "node_modules/sourcepath-local/scripts/sourcepath-cli.mjs"),
    "run",
    ...(excerpts ? [] : ["--traces-only"]),
  ],
  { cwd: project, stdio: "inherit", detached: process.platform !== "win32" },
);
let browser;
let context;
try {
  for (const url of [
    ...(excerpts ? ["http://127.0.0.1:8100/health"] : []),
    "http://127.0.0.1:3000",
    "http://127.0.0.1:3100",
  ]) {
    const deadline = Date.now() + (excerpts ? 240_000 : 120_000);
    while (!(await fetch(url, { signal: AbortSignal.timeout(9000) }).catch(() => null))?.ok) {
      assert.equal(target.exitCode, null);
      assert.ok(Date.now() < deadline, `Timed out waiting for ${url}`);
      await delay(400);
    }
  }
  browser = await chromium.launch({ executablePath: process.env.SOURCEPATH_CHROMIUM_PATH });
  context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    ...(recording && { recordVideo: { dir: recording } }),
  });
  const page = await context.newPage();
  let agentReads = 0;
  let agentPosts = 0;
  page.on("request", (request) => {
    if (!request.url().endsWith("/api/explanation")) return;
    if (request.method() === "GET") agentReads++;
    if (request.method() === "POST") agentPosts++;
  });
  await page.goto("http://127.0.0.1:3100");
  const denial = await page.evaluate(async () => {
    const headers = { "Content-Type": "application/json", "X-Sourcepath-Agent": "1" };
    const post = async (body) =>
      (
        await fetch("/api/explanation", {
          method: "POST",
          headers,
          body: JSON.stringify(body),
        })
      ).status;
    return [
      (await fetch("/api/explanation")).status,
      await post({ provider: "codex", authorized: false }),
      await post({ provider: "claude", authorized: true, evidence: {} }),
    ];
  });
  assert.deepEqual(denial, [403, 400, 422]);
  agentReads = 0;
  agentPosts = 0;
  if (controlled) {
    await page.route("http://127.0.0.1:3100/api/explanation", async (route) => {
      if (route.request().method() === "GET") {
        await route.fulfill({ json: { codex: true, claude: false } });
        return;
      }
      const payload = route.request().postDataJSON();
      const handler = payload.evidence.observed.find((event) => event.kind === "handler");
      assert.ok(payload.authorized && handler);
      await route.fulfill({
        json: {
          summary: "Controlled result. The handler entry was observed.",
          citations: [handler.id],
        },
      });
    });
  }
  await page.getByLabel("Local app URL").fill("http://127.0.0.1:3000");
  await page.getByLabel("Project directory").fill(project);
  await page.getByRole("button", { name: "Open local preview" }).click();
  const frame = page.frameLocator("iframe");
  await expect
    .poll(
      () =>
        frame
          .locator("body")
          .evaluate(() => typeof globalThis[Symbol.for("sourcepath.runtime.v1")]?.emitHandler),
      { timeout: 25_000 },
    )
    .toBe("function");
  await frame.getByRole("button", { name: "New note" }).click();
  await expect(page.getByText("Click handler entered", { exact: true })).toBeVisible();
  assert.equal(agentReads, 0, "Ordinary tracing must not discover agents");
  assert.equal(agentPosts, 0, "Ordinary tracing must not invoke an agent");
  if (excerpts) {
    await page.getByText("View likely relevant code", { exact: false }).click();
    await expect(page.getByText("src/app/page.tsx", { exact: false }).first()).toBeVisible({
      timeout: 90_000,
    });
  }
  await page.getByText("Agent settings", { exact: true }).click();
  const agent = page.getByRole("region", { name: "Existing agent explanation" });
  await agent.getByRole("combobox").selectOption("codex", { timeout: 45_000 });
  if (excerpts)
    await agent.getByRole("checkbox", { name: "Include filtered retrieved excerpts" }).check();
  assert.equal(agentPosts, 0, "Selecting a provider must not invoke an agent");
  await page.getByRole("button", { name: "Review evidence" }).click();
  await expect(agent.getByText("Evidence to share", { exact: true })).toBeVisible();
  const preview = JSON.parse(await agent.locator("pre").innerText());
  if (excerpts) {
    assert.ok(
      preview.source.some(
        (item) =>
          item.path === "src/app/page.tsx" &&
          item.text.split("\n").some((line) => line.trim() && line !== "[omitted]"),
      ),
    );
    await agent.getByRole("combobox").selectOption("");
    await expect(agent.getByText("Evidence to share", { exact: true })).toHaveCount(0);
    assert.equal(agentPosts, 0, "Discarding the preview must send nothing");
    await agent.getByRole("combobox").selectOption("codex");
    await agent.getByRole("button", { name: "Review evidence" }).click();
    assert.deepEqual(JSON.parse(await agent.locator("pre").innerText()), preview);
  } else assert.deepEqual(preview.source, []);
  assert.ok(preview.observed.some((event) => event.kind === "handler"));
  assert.equal(agentPosts, 0, "Evidence preview must not invoke an agent");
  if (recording) await delay(1200);
  const result = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/explanation") && response.request().method() === "POST",
    { timeout: 100_000 },
  );
  console.log(
    controlled ? "Submitting controlled preview." : "Submitting one authorized live preview.",
  );
  await page.getByRole("button", { name: "Send evidence and explain with Codex" }).click();
  const response = await result;
  const payload = response.request().postDataJSON();
  assert.deepEqual(payload.evidence, preview);
  assert.equal(agentPosts, 1);
  assert.ok(payload.evidence.observed.some((event) => event.kind === "handler"));
  if (!response.ok()) throw new Error(`Explanation failed: ${(await response.json()).message}`);
  await expect(page.getByText("Model inference · Codex", { exact: true })).toBeVisible();
  if (excerpts)
    await expect(
      agent.getByRole("button", { name: /\[S\d+\] src\/app\/page\.tsx/ }).first(),
    ).toBeVisible();
  const citation = agent.getByRole("link", { name: /src\/app\/page\.tsx/ });
  await expect(citation).toHaveAttribute("href", /^vscode:\/\/file\//);
  const destination = await citation.evaluate((link) => {
    let href;
    link.addEventListener(
      "click",
      (event) => {
        event.preventDefault();
        href = link.getAttribute("href");
      },
      { once: true },
    );
    link.click();
    return href;
  });
  assert.match(destination, /^vscode:\/\/file\/.*src\/app\/page\.tsx:/i);
  console.log(`Explanation: ${await agent.locator(".explanationText p").innerText()}`);
  if (recording) await delay(2800);
  if (excerpts) {
    const body = await response.json();
    const citedExcerpt = preview.source.find(
      (item) => body.citations.includes(item.id) && item.path === "src/app/page.tsx",
    );
    assert.ok(citedExcerpt);
    await agent.getByRole("button", { name: new RegExp(`^\\[${citedExcerpt.id}\\]`) }).click();
    const viewer = page.getByRole("region", { name: "Retrieved source viewer" });
    await expect(viewer.getByText(citedExcerpt.path, { exact: true })).toBeVisible();
    if (options.includes("--verify-editor-link")) {
      const expected = `vscode://file/${join(project, citedExcerpt.path).replaceAll("\\", "/")}:${citedExcerpt.start}:1`;
      await expect(viewer.getByRole("link", { name: "Open in VS Code" })).toHaveAttribute(
        "href",
        expected,
      );
    }
    if (recording) await delay(1600);
  }
  console.log(
    `${controlled ? "Controlled reviewed-archive" : "Live Codex"} explanation and observed source link passed. Claude Code substitution was blocked.`,
  );
} finally {
  await context?.close();
  await browser?.close();
  if (target.pid && target.exitCode === null) {
    if (process.platform === "win32")
      spawnSync("taskkill", ["/PID", String(target.pid), "/T", "/F"], { stdio: "ignore" });
    else process.kill(-target.pid, "SIGTERM");
  }
}
