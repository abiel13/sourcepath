import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { chromium } from "@playwright/test";

const production = process.argv[2] === "production";
const changes = process.argv.includes("--changes");
const branches = process.argv.includes("--branches");
const nested = process.argv.includes("--nested") || ((changes || branches) && !production);
const release = process.argv.includes("--rc") || process.argv.includes("--rc3");
const artifact =
  (process.argv.includes("--rc3") ? "rc3-" : release ? "rc-" : "") +
  (branches ? "branches" : changes ? "data-changes" : nested ? "nested" : "request");
const fixtureDb = process.env.SOURCEPATH_TEST_LEDGER_DB;
const privateSentinel = "fixture-redaction-sentinel";
if (
  changes &&
  !production &&
  (!fixtureDb ||
    !resolve(fixtureDb).startsWith(resolve(tmpdir()) + sep) ||
    !/sourcepath-ms3-[a-zA-Z0-9-]+\.sqlite$/.test(fixtureDb))
) {
  throw new Error(
    "Provide the disposable sourcepath-ms3-*.sqlite target via SOURCEPATH_TEST_LEDGER_DB.",
  );
}
const target = `http://127.0.0.1:${production ? 3001 : 3000}`;
const inspector = "http://127.0.0.1:3100";
const project = process.env.SOURCEPATH_TEST_PROJECT
  ? resolve(process.env.SOURCEPATH_TEST_PROJECT)
  : resolve(import.meta.dirname, "../../pocketLedger");
const browser = await chromium.launch({
  executablePath:
    process.env.SOURCEPATH_CHROMIUM_PATH ||
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
});
const endpoint = `${target}/api/expenses`;
const summary = {};
const suffix = changes ? ` ${crypto.randomUUID().slice(0, 5)}` : "";
let inspectRequests = 0;
let unsafeInspect = false;

async function prepare(label, record = false) {
  const viewport = { width: 1440, height: 900 };
  const page = await browser.newPage({
    viewport,
    ...(record ? { recordVideo: { dir: tmpdir(), size: viewport } } : {}),
  });
  const started = performance.now();
  page.on("request", (request) => {
    if (request.method() !== "POST" || request.url() !== "http://127.0.0.1:8100/inspect") return;
    inspectRequests++;
    const body = request.postDataJSON();
    unsafeInspect ||=
      body.generate_explanation !== false ||
      JSON.stringify(body).includes(privateSentinel) ||
      Object.hasOwn(body, "data_changes");
  });
  await page.goto(inspector, { timeout: 90000 });
  await page.getByRole("button", { name: /API (online|offline) · Retry/ }).waitFor();
  await page.getByLabel("Local app URL").fill(`${target}/expenses`);
  await page.getByLabel("Project directory").fill(project);
  await page.getByRole("button", { name: "Open local preview" }).click();
  const frame = page.frameLocator("iframe");
  await frame.getByRole("heading", { name: "Expenses", exact: true }).waitFor({ timeout: 90000 });
  await frame.locator("body").evaluate(async (production) => {
    if (production) return;
    const deadline = Date.now() + 20000;
    while (
      !globalThis[Symbol.for("sourcepath.submit.v1")] ||
      !globalThis[Symbol.for("sourcepath.runtime.v1")]
    ) {
      if (Date.now() > deadline) throw new Error("Missing development bridge");
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }, production);
  const dialog = frame.getByRole("dialog");
  const add = frame.getByRole("button", { name: "Add expense", exact: true });
  await openDialog(page, add, dialog);
  try {
    await dialog.getByPlaceholder("e.g. Northline Rail").fill(label);
  } catch (error) {
    await page.screenshot({
      path: `docs/demo-recording/request-${production ? "production" : "overlap"}-diagnostic.png`,
    });
    throw error;
  }
  await dialog.getByLabel("Amount (USD)").fill("1.00");
  return { page, frame, dialog, label, started };
}

async function openDialog(page, button, dialog) {
  await page.bringToFront();
  for (let attempt = 0; attempt < 10 && !(await dialog.isVisible()); attempt++) {
    if (attempt === 0) await button.click();
    else await button.press("Enter");
    await dialog.waitFor({ timeout: 1500 }).catch(() => undefined);
  }
}

async function submit({ page, dialog }) {
  const response = page.waitForResponse(
    (item) => item.url() === endpoint && item.request().method() === "POST",
    { timeout: 60000 },
  );
  await dialog.getByRole("button", { name: "Create expense" }).click();
  return response;
}

async function verify({ page, frame, label }, response) {
  assert.equal(response.status(), 201);
  await frame.getByText(label, { exact: true }).waitFor();
  const sent = await response.request().headerValue("x-sourcepath-correlation");
  const echoed = await response.headerValue("x-sourcepath-route-entry");
  if (production) {
    assert.equal(sent, null);
    assert.equal(echoed, null);
    assert.equal(await response.headerValue("x-sourcepath-spans"), null);
    assert.equal(await response.headerValue("x-sourcepath-changes"), null);
    assert.equal(await response.headerValue("x-sourcepath-branches"), null);
    assert.equal(
      await frame
        .locator("body")
        .evaluate(() =>
          Boolean(
            globalThis[Symbol.for("sourcepath.submit.v1")] ||
            globalThis[Symbol.for("sourcepath.runtime.v1")] ||
            document.querySelector("script[data-sourcepath-origin]"),
          ),
        ),
      false,
    );
    assert.equal(await page.getByRole("region", { name: "Observed runtime trace" }).count(), 0);
    return { status: 201, traceHeaders: false, bridgeLoaded: false };
  }
  assert.ok(sent && echoed);
  const [interaction, request] = sent.split(":");
  const route = JSON.parse(echoed);
  assert.equal(route.marker, sent);
  await page.getByText("HTTP 201", { exact: true }).waitFor();
  assert.ok((await page.locator(".traceMeta").innerText()).includes(interaction.slice(0, 8)));
  assert.ok(
    (await page.getByRole("region", { name: "Observed requests" }).innerText()).includes(
      request.slice(0, 8),
    ),
  );
  let spans;
  if (nested) {
    const raw = await response.headerValue("x-sourcepath-spans");
    assert.ok(raw, "Missing server span batch");
    const batch = JSON.parse(raw);
    assert.equal(batch.marker, sent);
    spans = batch.events;
    const handler = spans.find((event) => event.name === "POST");
    const handle = spans.find((event) => event.name === "handle");
    assert.ok(handler && handle);
    assert.equal(handle.parent, handler.id);
    for (const name of ["readJson", "createExpense"]) {
      const event = spans.find((candidate) => candidate.name === name);
      assert.equal(event?.parent, handle.id);
      assert.equal(event?.outcome, "returned");
    }
    const createExpense = spans.find((event) => event.name === "createExpense");
    const getExpense = spans.find((event) => event.name === "getExpense");
    assert.equal(getExpense?.parent, createExpense?.id);
    assert.equal(getExpense?.outcome, "returned");
    const tree = page.getByRole("region", { name: "Observed nested execution" });
    await tree.getByText("onSave", { exact: true }).waitFor();
    await tree.getByText("createExpense", { exact: true }).waitFor();
    if (!changes && !branches && !release)
      await tree.screenshot({ path: "docs/demo-recording/nested-trace-verified.png" });
  }
  await page.getByRole("button", { name: /src\/app\/api\/expenses\/route\.ts:15:8/ }).click();
  const editor = await page.getByRole("link", { name: "Open in VS Code" }).getAttribute("href");
  const frontend = await page
    .getByRole("link", { name: /expense-form\.tsx:22:3/ })
    .first()
    .getAttribute("href");
  const write = changes
    ? await verifyWrite(page, response, "insert", "confirmed", "createExpense")
    : undefined;
  if (changes) {
    const { expense } = await response.json();
    const db = new DatabaseSync(fixtureDb, { readOnly: true });
    try {
      assert.ok(
        db.prepare("SELECT 1 FROM expenses WHERE id = ? AND merchant = ?").get(expense.id, label),
      );
    } finally {
      db.close();
    }
  }
  const branch = branches ? await verifyBranches(page, response, false) : undefined;
  return { interaction, request, status: 201, route, editor, frontend, spans, write, branch };
}

async function verifyBranches(page, response, failed) {
  const raw = await response.headerValue("x-sourcepath-branches");
  assert.ok(raw, "Missing branch batch");
  const batch = JSON.parse(raw);
  assert.equal(batch.marker, await response.request().headerValue("x-sourcepath-correlation"));
  const spans = JSON.parse(await response.headerValue("x-sourcepath-spans")).events;
  const owner = spans.find((span) => span.name === "handle");
  const branch = batch.branches.find((item) => item.span === owner?.id && item.kind === "try");
  assert.deepEqual(branch?.taken, failed ? ["yes", "no"] : ["yes"]);
  const panel = page.getByRole("region", { name: "Branch evidence" });
  const disclosure = panel.locator("details").filter({ hasText: `handle · ${branch.site}` });
  await disclosure.locator("summary").click();
  await disclosure
    .getByText(failed ? "Catch body · Observed" : "Catch body · Unobserved in this interaction", {
      exact: true,
    })
    .waitFor();
  if (!release)
    await disclosure.screenshot({
      path: `docs/demo-recording/branches-${failed ? "failure" : "success"}.png`,
    });
  return branch;
}

async function verifyWrite(page, response, operation, outcome, name) {
  const marker = await response.request().headerValue("x-sourcepath-correlation");
  const raw = await response.headerValue("x-sourcepath-changes");
  assert.ok(
    marker && raw,
    `Missing ${operation} evidence (request marker: ${Boolean(marker)}, route: ${Boolean(await response.headerValue("x-sourcepath-route-entry"))}, change batch: ${Boolean(raw)})`,
  );
  const batch = JSON.parse(raw);
  assert.equal(batch.marker, marker);
  assert.equal(batch.changes.length, 1);
  const write = batch.changes[0];
  assert.equal(write.operation, operation);
  assert.equal(write.outcome, outcome);
  assert.equal(write.entity, "expenses");
  const spanHeader = await response.headerValue("x-sourcepath-spans");
  const { events } = JSON.parse(spanHeader);
  assert.equal(events.find((item) => item.id === write.span)?.name, name);
  assert.ok(!raw.includes(privateSentinel) && !spanHeader.includes(privateSentinel));
  assert.deepEqual(Object.keys(write).sort(), [
    "column",
    "entity",
    "id",
    "line",
    "operation",
    "outcome",
    "path",
    "span",
  ]);
  const panel = page.getByRole("region", { name: "Observed data changes" });
  await panel
    .getByText(outcome === "failed" ? "Write failed" : "Confirmed change", { exact: true })
    .waitFor();
  const location = await panel.getByRole("link").getAttribute("href");
  assert.ok(location.endsWith(`/${write.path}:${write.line}:${write.column}`));
  return write;
}

try {
  const first = await prepare(`Sourcepath isolation A${suffix}`);
  if (production) {
    summary.production = await verify(first, await submit(first));
    const probe = await first.page.request.post(endpoint, {
      data: {},
      headers: {
        "x-sourcepath-correlation":
          "11111111-1111-1111-1111-111111111111:22222222-2222-2222-2222-222222222222",
      },
    });
    assert.equal(probe.status(), 422);
    assert.equal(probe.headers()["x-sourcepath-route-entry"], undefined);
    assert.equal(probe.headers()["x-sourcepath-spans"], undefined);
    assert.equal(probe.headers()["x-sourcepath-changes"], undefined);
    assert.equal(probe.headers()["x-sourcepath-branches"], undefined);
    summary.production.forcedMarkerResponse = 422;
  } else {
    const second = await prepare(
      `Sourcepath isolation B${suffix}`,
      nested && !branches && !release,
    );
    let releaseFirst;
    const blocked = new Promise((resolve) => {
      releaseFirst = resolve;
    });
    let firstDispatched;
    const dispatched = new Promise((resolve) => {
      firstDispatched = resolve;
    });
    await first.page.route(endpoint, async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      firstDispatched();
      const response = await route.fetch();
      await blocked;
      await route.fulfill({ response });
    });
    const pending = submit(first);
    try {
      await Promise.race([dispatched, pending]);
      const clipStart = (performance.now() - second.started) / 1000;
      if (nested) await second.page.waitForTimeout(1600);
      summary.second = await verify(second, await submit(second));
      assert.equal(await first.page.getByText("HTTP 201", { exact: true }).count(), 0);
      if (nested && !branches && !release) {
        const section = second.page.getByRole("region", {
          name: changes ? "Observed data changes" : "Observed nested execution",
        });
        await section.evaluate((element) => element.scrollIntoView({ block: "start" }));
        if (changes)
          await second.page.screenshot({ path: "docs/demo-recording/data-changes-verified.png" });
        await second.page.waitForTimeout(4500);
        const recording = second.page.video();
        await second.page.close();
        const exportVideo = spawnSync(
          "ffmpeg",
          [
            "-y",
            "-ss",
            String(clipStart),
            "-i",
            await recording.path(),
            "-an",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "+faststart",
            `docs/demo-recording/${changes ? "data-changes" : "nested-trace"}-demo.mp4`,
          ],
          { encoding: "utf8" },
        );
        if (exportVideo.status !== 0) throw new Error(exportVideo.stderr || "FFmpeg failed");
      }
    } finally {
      releaseFirst();
    }
    summary.first = await verify(first, await pending);
    assert.notEqual(summary.first.interaction, summary.second.interaction);
    assert.notEqual(summary.first.request, summary.second.request);
    if (changes) assert.notEqual(summary.first.write.span, summary.second.write.span);
    summary.dispatchOrder = ["A", "B"];
    summary.browserCompletionOrder = ["B", "A"];
    if (nested) {
      const invalid = await prepare("Sourcepath invalid fixture");
      await invalid.page.route(endpoint, async (route) => {
        if (route.request().method() !== "POST") return route.continue();
        await route.continue({ postData: "{" });
      });
      const response = await submit(invalid);
      assert.equal(response.status(), 400);
      if (changes) {
        assert.equal(await response.headerValue("x-sourcepath-changes"), null);
        await invalid.page.getByText("Request failed. No supported write was observed.").waitFor();
      }
      const batch = JSON.parse(await response.headerValue("x-sourcepath-spans"));
      assert.equal(batch.events.find((event) => event.name === "readJson")?.outcome, "error");
      const trace = invalid.page.getByRole("region", { name: "Observed nested execution" });
      await trace
        .getByText(/Threw or rejected/)
        .first()
        .waitFor();
      summary.validationFailure = {
        status: 400,
        clientRejected: true,
        serverRejected: "readJson",
        fixture: "Playwright substituted malformed JSON in the real outgoing request.",
      };
      if (branches)
        summary.validationFailure.branch = await verifyBranches(invalid.page, response, true);
    }
    if (changes) {
      await first.page.unroute(endpoint);
      const edit = first.frame.getByRole("button", { name: `Edit ${first.label}`, exact: true });
      await openDialog(first.page, edit, first.dialog);
      await first.dialog.getByPlaceholder("What was this expense for?").fill(privateSentinel);
      const save = first.dialog.getByRole("button", { name: "Save changes" });
      await save.focus();
      const patched = first.page.waitForResponse(
        (response) =>
          response.url().startsWith(endpoint + "/") && response.request().method() === "PATCH",
      );
      await save.press("Space");
      const response = await patched;
      assert.equal(response.status(), 200);
      summary.update = await verifyWrite(
        first.page,
        response,
        "update",
        "confirmed",
        "updateExpense",
      );
      if (!release)
        await first.page
          .getByRole("region", { name: "Observed data changes" })
          .screenshot({ path: "docs/demo-recording/data-changes-update.png" });
      const { expense } = await response.json();
      const db = new DatabaseSync(fixtureDb);
      try {
        assert.ok(
          db
            .prepare("SELECT 1 FROM expenses WHERE id = ? AND description = ?")
            .get(expense.id, privateSentinel),
        );
        db.exec(
          "CREATE TRIGGER sourcepath_fixture_reject BEFORE INSERT ON expenses BEGIN SELECT RAISE(ABORT, 'fixture rejection'); END",
        );
        const rejected = await prepare(`Sourcepath rejected write${suffix}`);
        const failed = await submit(rejected);
        assert.equal(failed.status(), 500);
        summary.failedWrite = await verifyWrite(
          rejected.page,
          failed,
          "insert",
          "failed",
          "createExpense",
        );
        if (!release)
          await rejected.page
            .getByRole("region", { name: "Observed data changes" })
            .screenshot({ path: "docs/demo-recording/data-changes-failed.png" });
        assert.equal(
          db.prepare("SELECT 1 FROM expenses WHERE merchant = ?").get(rejected.label),
          undefined,
        );
      } finally {
        db.exec("DROP TRIGGER IF EXISTS sourcepath_fixture_reject");
        db.close();
      }
      assert.ok(inspectRequests > 0 && !unsafeInspect);
      summary.privacy = {
        payloadValuesAbsent: true,
        inspectRequests,
        liveGeneration: false,
        sqliteReadbackVerified: true,
      };
    }
  }
  await writeFile(
    `docs/demo-recording/${artifact}-${production ? "production" : "overlap"}-verification.json`,
    JSON.stringify(summary, null, 2) + "\n",
  );
  console.log(JSON.stringify(summary, null, 2));
} finally {
  await browser.close();
}
