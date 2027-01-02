export type SourceExcerpt = { id: string; path: string; start: number; end: number; text: string };
export type Observation = {
  id: string;
  kind: "handler" | "request" | "route" | "response" | "failure";
  path?: string;
  line?: number;
  method?: string;
  status?: number;
  request?: string;
};
export type AgentEvidence = { source: SourceExcerpt[]; observed: Observation[] };
export type AgentAnswer = { summary: string; citations: string[] };

const pathPattern = /^src\/(?:[\w-]+\/)*[\w-]+\.[jt]sx?$/;
const sensitive =
  /secret|password|credential|token|api_?key|authorization|cookie|private_?key|bearer|dotenv|[A-Za-z0-9_+/=-]{32,}/i;
const omitted = "[omitted]";

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid evidence.");
  return value as Record<string, unknown>;
}

function sourcePath(input: unknown): input is string {
  return (
    typeof input === "string" &&
    input.length <= 160 &&
    pathPattern.test(input) &&
    !sensitive.test(input)
  );
}

function lineNumber(input: unknown): input is number {
  return typeof input === "number" && Number.isInteger(input) && input > 0 && input <= 100_000;
}

export function sanitizeExcerpt(text: string): string {
  const ambiguous = /[`]|\/\*|\*\//.test(text);
  // Retrieved chunks may begin inside a comment or multiline literal.
  // Share only code-shaped lines and discard quoted values, prose and likely credentials.
  return text
    .replaceAll("\r", "")
    .split("\n")
    .slice(0, 20)
    .map((line) => {
      if (!line.trim()) return "";
      const code = /[(){};=<>]/.test(line);
      return !ambiguous &&
        code &&
        line.length <= 180 &&
        !/["'`#\\]|\/\/|\/\*|\*\//.test(line) &&
        !sensitive.test(line) &&
        !/[^\x20-\x7e\t]/.test(line)
        ? line.replace(/\b\d+(?:\.\d+)?\b/g, "0")
        : omitted;
    })
    .join("\n");
}

export function validateEvidence(value: unknown): AgentEvidence {
  const { source, observed } = record(value);
  if (
    !Array.isArray(source) ||
    source.length > 3 ||
    !Array.isArray(observed) ||
    observed.length > 20
  )
    throw new Error("Evidence exceeds the sharing limit.");
  const excerpts = source.map((input, index) => {
    const { id, path, start, end, text } = record(input);
    if (
      id !== `S${index + 1}` ||
      !sourcePath(path) ||
      !lineNumber(start) ||
      !lineNumber(end) ||
      end < start ||
      end - start >= 20 ||
      typeof text !== "string" ||
      text.length > 3700 ||
      text.split("\n").length > end - start + 1
    )
      throw new Error("Invalid source excerpt.");
    return { id, path, start, end, text: sanitizeExcerpt(text) };
  });
  const events: Observation[] = observed.map((input, index) => {
    const { id, kind, path, line, method, status, request } = record(input);
    if (id !== `O${index + 1}`) throw new Error("Invalid observation.");
    if (kind === "handler" && sourcePath(path) && lineNumber(line)) return { id, kind, path, line };
    if (typeof request !== "string" || !/^R(?:[1-9]|1\d|20)$/.test(request))
      throw new Error("Invalid request reference.");
    if (kind === "route" && sourcePath(path) && lineNumber(line))
      return { id, kind, path, line, request };
    if (
      (kind === "request" || kind === "response" || kind === "failure") &&
      typeof method === "string" &&
      /^(POST|PUT|PATCH|DELETE)$/.test(method)
    ) {
      if (kind !== "response") return { id, kind, method, request };
      if (typeof status === "number" && Number.isInteger(status) && status >= 100 && status <= 599)
        return { id, kind, method, status, request };
    }
    throw new Error("Invalid observation.");
  });
  if (!excerpts.length && !events.length)
    throw new Error("Capture an interaction or retrieve code first.");
  return { source: excerpts, observed: events };
}

export function safeSourcePath(path: string): boolean {
  return sourcePath(path);
}

export function validateAnswer(value: unknown, evidence: AgentEvidence): AgentAnswer {
  const { summary, citations } = record(value);
  const allowed = new Set([...evidence.source, ...evidence.observed].map(({ id }) => id));
  if (
    typeof summary !== "string" ||
    !summary.trim() ||
    summary.length > 3000 ||
    !Array.isArray(citations) ||
    !citations.length ||
    citations.length > 12 ||
    !citations.every((id) => typeof id === "string" && allowed.has(id))
  )
    throw new Error("The agent returned an invalid explanation or evidence reference.");
  return { summary, citations: [...new Set(citations as string[])] };
}
