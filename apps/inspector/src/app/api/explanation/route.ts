import { validateEvidence } from "@/lib/agent-evidence";
import { AgentError, codexProvider, findAgent } from "@/lib/agent-runner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
const hosts = new Set(["127.0.0.1:3100", "localhost:3100", "[::1]:3100"]);
let running = false;

function allowed(request: Request) {
  const host = request.headers.get("host");
  return (
    !!host &&
    hosts.has(host) &&
    request.headers.get("sec-fetch-site") === "same-origin" &&
    request.headers.get("x-sourcepath-agent") === "1" &&
    (request.method === "GET" || request.headers.get("origin") === `http://${host}`)
  );
}

function fail(status: number, message: string) {
  return Response.json({ message }, { status, headers });
}

export async function GET(request: Request) {
  if (!allowed(request)) return fail(403, "Open the loopback inspector to check agents.");
  const [codex, claude] = await Promise.all([findAgent("codex"), findAgent("claude")]);
  return Response.json({ codex: !!codex, claude: !!claude }, { headers });
}

async function readPayload(request: Request): Promise<unknown> {
  if (request.headers.get("content-type") !== "application/json" || !request.body)
    throw new Error("Expected a JSON explanation request.");
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let data = "";
  let size = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.byteLength;
      if (size > 24_000) throw new Error("Explanation request is too large.");
      data += decoder.decode(next.value, { stream: true });
    }
    return JSON.parse(data + decoder.decode()) as unknown;
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

export async function POST(request: Request) {
  if (!allowed(request))
    return fail(403, "Open the loopback inspector to authorize an explanation.");
  if (running)
    return fail(409, "An explanation is already running. Cancel it or wait for it to finish.");
  let evidence;
  try {
    const payload = await readPayload(request);
    if (
      !payload ||
      typeof payload !== "object" ||
      !("authorized" in payload) ||
      payload.authorized !== true ||
      !("provider" in payload) ||
      !("evidence" in payload)
    )
      return fail(400, "Approve the evidence before generating.");
    if (payload.provider === "claude")
      return fail(
        422,
        "Claude Code subscription explanations are unavailable in this integration.",
      );
    if (payload.provider !== "codex") return fail(400, "Select an available agent.");
    evidence = validateEvidence(payload.evidence);
  } catch {
    return fail(
      400,
      "Invalid or oversized explanation evidence. Reopen the evidence preview and retry.",
    );
  }
  if (running) return fail(409, "An explanation is already running.");
  running = true;
  try {
    const executable = await findAgent("codex");
    if (!executable) return fail(503, "Install Codex CLI on PATH and restart Sourcepath.");
    const answer = await codexProvider().explain(executable, evidence, request.signal);
    return Response.json(answer, { headers });
  } catch (error) {
    return fail(
      error instanceof AgentError && error.name === "quota" ? 429 : 502,
      error instanceof AgentError
        ? error.message
        : "The local agent could not finish the explanation.",
    );
  } finally {
    running = false;
  }
}
