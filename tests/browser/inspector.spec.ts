import { expect, test } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";

async function screenshot(page: import("@playwright/test").Page, name: string, fullPage = true) {
  if (process.env.SOURCEPATH_SCREENSHOTS !== "1") return;
  const directory = resolve(process.cwd(), "../../docs/screenshots");
  await mkdir(directory, { recursive: true });
  await page.screenshot({ path: resolve(directory, name + ".png"), fullPage });
}
test("connection validation and synthetic review", async ({ page }) => {
  if (process.env.SOURCEPATH_SCREENSHOTS === "1") test.setTimeout(120_000);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Connect an application" })).toBeVisible();
  await expect(page.getByRole("button", { name: /API (online|offline) · Retry/ })).toBeVisible();
  await screenshot(page, "connection");
  await page.getByLabel("Local app URL").fill("http://example.com");
  await page.getByLabel("Project directory").fill("/tmp/project");
  await page.getByRole("button", { name: "Open local preview" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Use an HTTP loopback URL" }),
  ).toBeVisible();
  await screenshot(page, "validation-error");
  await page.getByRole("button", { name: "Review synthetic UI fixture" }).click();
  await expect(page.getByText("SYNTHETIC · NOT OBSERVED")).toBeVisible();
  await page.getByRole("tab", { name: "Source" }).click();
  await expect(page.getByText("src/components/AccountMenu.tsx")).toBeVisible();
  await screenshot(page, "synthetic-source");
  await expect(page.getByRole("button", { name: "Save" })).toBeDisabled();
  await page.getByRole("tab", { name: "Source" }).press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Related Context" })).toBeFocused();
  await page.getByRole("button", { name: "Collapse" }).click();
  await expect(page.getByRole("tablist")).toHaveCount(0);
});

test("health, local preview and disconnect", async ({ page }) => {
  await page.route("http://127.0.0.1:8100/health", (route) =>
    route.fulfill({
      json: { status: "ok", service: "retrieval" },
      headers: { "access-control-allow-origin": "*" },
    }),
  );
  await page.route("http://localhost:3000/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<h1>Local preview fixture</h1>" }),
  );
  await page.goto("/");
  await expect(page.getByRole("button", { name: "API online · Retry" })).toBeVisible();
  await page.getByLabel("Project directory").fill("/tmp/project");
  await page.getByRole("button", { name: "Open local preview" }).click();
  await expect(
    page.frameLocator("iframe").getByRole("heading", { name: "Local preview fixture" }),
  ).toBeVisible();
  await expect(page.getByText("No runtime evidence")).toBeVisible();
  await page.getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByRole("heading", { name: "Connect an application" })).toBeVisible();
});

test("manual search and opt-in click use the inspect response", async ({ page }) => {
  const requests: Array<{ query: string; interaction_id: string; project_path: string }> = [];
  await page.route("http://127.0.0.1:8100/inspect", async (route) => {
    const request = route.request().postDataJSON();
    requests.push(request);
    if (request.query === "service error") {
      await route.fulfill({
        status: 500,
        json: { code: "failure", message: "Local inspection failed." },
        headers: { "access-control-allow-origin": "*" },
      });
      return;
    }
    if (request.query === "no matches") {
      await route.fulfill({
        json: { interaction_id: request.interaction_id, mathces: [] },
        headers: { "access-control-allow-origin": "*" },
      });
      return;
    }
    if (request.query === "generation error") {
      await route.fulfill({
        json: {
          interaction_id: request.interaction_id,
          mathces: [
            {
              score: 0.72,
              path: "src/expense.tsx",
              start_line: 7,
              end_line: 8,
              text: "export function AddExpense() {\n  return null;",
            },
          ],
          explanation: null,
          generation_status: "failed",
        },
        headers: { "access-control-allow-origin": "*" },
      });
      return;
    }
    await route.fulfill({
      json: {
        interaction_id: request.interaction_id,
        mathces: [
          {
            score: 0.72,
            path: "/tmp/project/src/expense.tsx",
            start_line: 7,
            end_line: 8,
            text: "export function AddExpense() {\n  return null;",
          },
        ],
        explanation:
          request.query === "generated explanation"
            ? "The handler opens a form (src/expense.tsx, lines 7–8)."
            : null,
        generation_status: request.query === "generated explanation" ? "complete" : "skipped",
      },
      headers: { "access-control-allow-origin": "*" },
    });
  });
  await page.route("http://localhost:3000/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<button data-sourcepath-label="Add expense">Add expense</button>
      <script defer src="/sourcepath-click-bridge.js" data-sourcepath-origin="http://127.0.0.1:3100"></script>`,
    }),
  );
  await page.route("http://localhost:3000/sourcepath-click-bridge.js", (route) =>
    route.fulfill({
      path: resolve(process.cwd(), "public/sourcepath-click-bridge.js"),
      contentType: "application/javascript",
    }),
  );
  await page.goto("/");
  await page.getByLabel("Project directory").fill("/tmp/project");
  await page.getByRole("button", { name: "Open local preview" }).click();
  await page.getByRole("tab", { name: "Related Context" }).click();
  await page.getByLabel("Search query").fill("add expense button");
  await page.getByRole("button", { name: "Search code" }).click();
  await expect(page.getByText("/tmp/project/src/expense.tsx")).toBeVisible();
  await expect(page.getByText("lines 7–8")).toBeVisible();
  await expect(page.getByText("#1 · 0.720")).toBeVisible();
  await expect(page.getByText("Likely relevant code")).toBeVisible();
  await page.evaluate(() =>
    window.postMessage(
      {
        sourcepath: "click-v1",
        interaction_id: "fake",
        label: "Forged",
        tag: "BUTTON",
        route: "/",
      },
      "*",
    ),
  );
  expect(requests).toHaveLength(1);
  await page.frameLocator("iframe").getByRole("button", { name: "Add expense" }).click();
  await expect(page.getByRole("tab", { name: "Trace" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("tab", { name: "Related Context" }).click();
  await expect(page.getByText("Captured click: Add expense · button · /")).toBeVisible();
  await expect.poll(() => requests.length).toBe(2);
  expect(requests[0]).toMatchObject({ project_path: "/tmp/project", query: "add expense button" });
  expect(requests[0]).toMatchObject({ generate_explanation: false });
  expect(requests[1]).toMatchObject({
    project_path: "/tmp/project",
    query: "Find code for Add expense button on route /",
    button_label: "Add expense",
  });
  await page.getByLabel("Search query").fill("no matches");
  await page.getByRole("button", { name: "Search code" }).click();
  await expect(page.getByText("No code matches returned.")).toBeVisible();
  await page.getByLabel("Search query").fill("service error");
  await page.getByRole("button", { name: "Search code" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Local inspection failed." }),
  ).toBeVisible();
  await page.getByLabel("Generate explanation with Gemini (optional)").check();
  await page.getByLabel("Search query").fill("generated explanation");
  await page.getByRole("button", { name: "Search code" }).click();
  await expect(page.getByRole("region", { name: "Generated explanation" })).toContainText(
    "src/expense.tsx, lines 7–8",
  );
  expect(requests.at(-1)).toMatchObject({ generate_explanation: true });
  await page.getByLabel("Search query").fill("generation error");
  await page.getByRole("button", { name: "Search code" }).click();
  await expect(
    page.getByText("Explanation could not be generated.", { exact: false }),
  ).toBeVisible();
  await expect(page.locator(".resultCard")).toHaveCount(1);
});

test("real Pocket Ledger manual inspect", async ({ page }) => {
  test.skip(
    !process.env.SOURCEPATH_REAL_PROJECT,
    "Requires a local Pocket Ledger and retrieval service",
  );
  test.setTimeout(180_000);
  await page.goto("/");
  await page
    .getByLabel("Local app URL")
    .fill(process.env.SOURCEPATH_REAL_URL || "http://localhost:3000");
  await page.getByLabel("Project directory").fill(process.env.SOURCEPATH_REAL_PROJECT!);
  await page.getByRole("button", { name: "Open local preview" }).click();
  const frame = page.frameLocator("iframe");
  await expect
    .poll(
      async () => {
        if (await frame.getByRole("dialog").isVisible()) return true;
        await frame.getByRole("button", { name: "Add expense" }).click();
        return frame.getByRole("dialog").isVisible();
      },
      { timeout: 20_000 },
    )
    .toBe(true);
  await page.getByRole("tab", { name: "Related Context" }).click();
  await page.getByLabel("Search query").fill("Add expense button opens expense form");
  await page.getByRole("button", { name: "Search code" }).click();
  await expect(page.locator(".resultCard").first()).toBeVisible({ timeout: 150_000 });
  await expect(page.getByText("Likely relevant code")).toBeVisible();
  await expect(page.locator(".resultCard").first()).toContainText("expense-form.tsx");
  await screenshot(page, "real-inspect", false);
});

test("correlated evidence renders as a flow and opens the focused source", async ({ page }) => {
  const path = "src/components/expense-workspace.tsx";
  const event = {
    sourcepath: "trace-v2",
    interaction_id: "test-interaction",
    sequence: 1,
    timestamp: "2026-01-01T12:00:00Z",
    event_type: "handler_entered",
    handler_id: `${path}:75:109`,
    path,
    line: 75,
    column: 109,
  };
  await page.route("http://127.0.0.1:8100/inspect", async (route) => {
    expect(route.request().postDataJSON().trace_events).toMatchObject([
      {
        interaction_id: event.interaction_id,
        event_type: event.event_type,
        handler_id: event.handler_id,
        path,
        line: 75,
      },
    ]);
    await route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: {
        interaction_id: "test-interaction",
        mathces: [
          {
            path,
            start_line: 75,
            end_line: 76,
            score: 0.72,
            text: "const open = () => setDialog(true);\nreturn open;",
          },
        ],
        explanation: null,
        generation_status: "skipped",
      },
    });
  });
  await page.route("http://localhost:3000/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<button>Add expense</button><script>
        document.querySelector("button").onclick = () => {
          parent.postMessage(${JSON.stringify({
            sourcepath: "click-v1",
            interaction_id: "test-interaction",
            label: "Add expense",
            tag: "BUTTON",
            route: "/expenses",
          })}, "http://127.0.0.1:3100");
          parent.postMessage(${JSON.stringify(event)}, "http://127.0.0.1:3100");
        };
      </script>`,
    }),
  );
  await page.goto("/");
  await page.getByLabel("Project directory").fill("/tmp/project");
  await page.getByRole("button", { name: "Open local preview" }).click();
  await page.frameLocator("iframe").getByRole("button", { name: "Add expense" }).click();
  const trace = page.getByRole("region", { name: "Observed runtime trace" });
  await expect(trace.locator(".traceStep")).toHaveCount(2);
  await expect(trace.getByText("Click captured")).toBeVisible();
  await expect(trace.getByText("Click handler entered")).toBeVisible();
  await trace.getByText("What this evidence shows").click();
  await expect(trace.getByText("The connection groups events", { exact: false })).toBeVisible();
  await trace.getByRole("button", { name: /expense-workspace\.tsx/ }).click();
  await expect(page.getByRole("region", { name: "Retrieved source viewer" })).toContainText(
    "focused line 75",
  );
  await expect(page.locator(".observedLine")).toContainText("setDialog");
});
