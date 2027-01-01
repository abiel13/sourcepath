import { editorLocation } from "@/lib/editor-location";
import type { RequestEvent } from "./request-trace";
import type { SpanEvent } from "./span-timeline";

const outcomes = {
  confirmed: "Confirmed change",
  failed: "Write failed",
  attempted: "Attempt observed",
  unknown: "Commit unknown",
  "no-change": "No rows affected",
} as const;

export type DataChange = {
  id: string;
  request_id: string;
  span: string;
  operation: "insert" | "update" | "delete";
  entity: string;
  outcome: keyof typeof outcomes;
  path: string;
  line: number;
  column: number;
};

function isId(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9-]{36}$/.test(value);
}

export function parseDataChange(value: unknown, interaction: string | null): DataChange | null {
  if (!value || typeof value !== "object") return null;
  const data = value as Record<string, unknown>;
  const { id, request_id, span, operation, entity, outcome, path, line, column } = data;
  if (
    data.sourcepath !== "change-v1" ||
    !interaction ||
    data.interaction_id !== interaction ||
    !isId(id) ||
    !isId(request_id) ||
    !isId(span) ||
    (operation !== "insert" && operation !== "update" && operation !== "delete") ||
    typeof entity !== "string" ||
    !/^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(entity) ||
    typeof outcome !== "string" ||
    !Object.hasOwn(outcomes, outcome) ||
    typeof path !== "string" ||
    !/^src\/server\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.[jt]s$/.test(path) ||
    typeof line !== "number" ||
    !Number.isSafeInteger(line) ||
    line < 1 ||
    line > 100000 ||
    typeof column !== "number" ||
    !Number.isSafeInteger(column) ||
    column < 1 ||
    column > 10000
  )
    return null;
  return {
    id,
    request_id,
    span,
    operation,
    entity,
    outcome: outcome as keyof typeof outcomes,
    path,
    line,
    column,
  };
}

export function DataChanges({
  changes,
  requests,
  spans,
  directory,
}: {
  changes: DataChange[];
  requests: RequestEvent[];
  spans: SpanEvent[];
  directory: string;
}) {
  if (!requests.length) return null;
  const visible = changes.filter((change) =>
    spans.some(
      (span) =>
        span.id === change.span &&
        span.request_id === change.request_id &&
        span.side === "server" &&
        span.stage === "enter",
    ),
  );
  const pending = requests.some(
    (request) =>
      request.stage === "request" &&
      !requests.some(
        (event) =>
          event.request_id === request.request_id &&
          (event.stage === "response" || event.stage === "failure"),
      ),
  );
  const failed = requests.some(
    (request) =>
      request.stage === "failure" || (request.stage === "response" && request.status >= 400),
  );
  return (
    <section aria-label="Observed data changes" className="traceComplete">
      <div className="traceKicker">DATA CHANGES</div>
      {visible.length === 0 && (
        <p>
          {pending
            ? "Waiting for write evidence…"
            : failed
              ? "Request failed. No supported write was observed."
              : "No supported write evidence received."}
        </p>
      )}
      {visible.map((change) => {
        const owner = spans.find((span) => span.id === change.span);
        return (
          <div className="dataChange" key={change.id}>
            <strong>
              {change.operation.toUpperCase()} · {change.entity}
            </strong>
            <span className={`dataOutcome dataOutcome-${change.outcome}`}>
              {outcomes[change.outcome]}
            </span>
            <small>
              {owner?.name} · span {change.span.slice(0, 8)} · request{" "}
              {change.request_id.slice(0, 8)}
            </small>
            <a href={editorLocation(directory, change.path, change.line, change.column)}>
              {change.path}:{change.line}:{change.column}
            </a>
          </div>
        );
      })}
    </section>
  );
}
