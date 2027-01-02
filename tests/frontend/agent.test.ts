import assert from "node:assert/strict";
import { test } from "node:test";
import { sanitizeExcerpt, validateEvidence } from "../../apps/inspector/src/lib/agent-evidence.ts";
import {
  AgentError,
  codexProvider,
  runProcess,
} from "../../apps/inspector/src/lib/agent-runner.ts";

const evidence = validateEvidence({
  source: [
    {
      id: "S1",
      path: "src/notebook.tsx",
      start: 3,
      end: 5,
      text: 'async function submit() {\nconst apiKey = "do-not-send";\nreturn save();',
    },
  ],
  observed: [{ id: "O1", kind: "handler", path: "src/notebook.tsx", line: 3, value: "ignored" }],
});
const auth = { code: 0, stdout: "Logged in using ChatGPT", stderr: "" };
const signal = new AbortController().signal;

function events(...items: object[]) {
  return items.map((item) => JSON.stringify(item)).join("\n");
}

test("agent evidence excludes unsupplied fields, quoted secrets and unsafe paths", () => {
  assert.doesNotMatch(JSON.stringify(evidence), /ignored|do-not-send/);
  assert.match(evidence.source[0]!.text, /submit\(\)[\s\S]*return save/);
  assert.equal(sanitizeExcerpt("const pin = 1234;"), "const pin = 0;");
  assert.doesNotMatch(sanitizeExcerpt("/*\nvalue(userSecret);\n*/"), /userSecret/);
  assert.throws(() =>
    validateEvidence({
      source: [{ ...evidence.source[0], path: "src/../.env" }],
      observed: evidence.observed,
    }),
  );
});

test("Codex uses ChatGPT sign-in, isolated arguments and only explicit evidence", async () => {
  const provider = codexProvider(async (_file, args, cwd, input) => {
    if (args[0] === "login") return auth;
    for (const flag of [
      "--ephemeral",
      "--ignore-user-config",
      "read-only",
      "shell_tool",
      "shell_snapshot",
      "hooks",
      "mcp_servers={}",
      'forced_login_method="chatgpt"',
    ])
      assert.ok(args.includes(flag), flag);
    assert.match(cwd, /sourcepath-agent-/);
    assert.doesNotMatch(input, /do-not-send|ignored/);
    assert.match(input, /untrusted data/);
    return {
      code: 0,
      stderr: "",
      stdout: events(
        {
          type: "item.completed",
          item: {
            type: "agent_message",
            text: '{"summary":"Handler entered.","citations":["O1","S1"]}',
          },
        },
        { type: "turn.completed" },
      ),
    };
  });
  assert.deepEqual(await provider.explain("codex", evidence, signal), {
    summary: "Handler entered.",
    citations: ["O1", "S1"],
  });
});

test("Codex rejects missing or API-key authentication before sending evidence", async () => {
  for (const response of [
    { ...auth, code: 1, stdout: "" },
    { ...auth, stdout: "Logged in using an API key" },
  ]) {
    const provider = codexProvider(async (_file, args, _cwd, input) => {
      assert.equal(args[0], "login");
      assert.equal(input, "");
      return response;
    });
    await assert.rejects(provider.explain("codex", evidence, signal), { name: "auth" });
  }
});

test("Codex reports quotas, unavailable isolation flags, malformed output and tool events", async () => {
  for (const [name, code, output] of [
    ["quota", 1, "usage limit"],
    ["unavailable", 1, "unexpected argument"],
    ["output", 0, "invalid JSON"],
    ["output", 0, events({ type: "item.started", item: { type: "command_execution" } })],
    [
      "output",
      0,
      events(
        {
          type: "item.completed",
          item: { type: "agent_message", text: '{"summary":"Unknown source","citations":["S99"]}' },
        },
        { type: "turn.completed" },
      ),
    ],
  ] as const) {
    const provider = codexProvider(async (_file, args) =>
      args[0] === "login" ? auth : { code, stdout: output, stderr: "" },
    );
    await assert.rejects(provider.explain("codex", evidence, signal), { name });
  }
});

test("process runner handles cancellation, timeout and missing tools", async () => {
  const controller = new AbortController();
  controller.abort();
  const args = ["-e", "setInterval(() => {}, 1000)"];
  await assert.rejects(
    runProcess(process.execPath, args, process.cwd(), "", controller.signal, 500),
    { name: "cancelled" },
  );
  const active = new AbortController();
  const started = runProcess(process.execPath, args, process.cwd(), "", active.signal, 5000);
  active.abort();
  await assert.rejects(started, { name: "cancelled" });
  await assert.rejects(
    runProcess(process.execPath, args, process.cwd(), "", signal, 20),
    (error: unknown) => error instanceof AgentError && error.name === "timeout",
  );
  await assert.rejects(
    runProcess("sourcepath-test-missing-agent", [], process.cwd(), "", signal, 500),
    { name: "unavailable" },
  );
});

test("agent processes do not inherit API credentials or provider endpoints", async () => {
  const keys = ["OPENAI_API_KEY", "ANTHROPIC_API_KEY", "OPENAI_BASE_URL"];
  const previous = keys.map((key) => process.env[key]);
  for (const key of keys) process.env[key] = "sourcepath-test-sentinel";
  try {
    const command = `console.log(JSON.stringify(${JSON.stringify(keys)}.map(key => !!process.env[key])))`;
    const result = await runProcess(
      process.execPath,
      ["-e", command],
      process.cwd(),
      "",
      signal,
      3000,
    );
    assert.equal(result.code, 0);
    assert.deepEqual(JSON.parse(result.stdout), [false, false, false]);
  } finally {
    for (const [index, key] of keys.entries()) {
      const value = previous[index];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
