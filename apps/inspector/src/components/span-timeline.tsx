import { editorLocation } from "@/lib/editor-location";

type Stage = "enter" | "returned" | "error";
export type SpanEvent = {
  id: string;
  parent: string | null;
  stage: Stage;
  side: "client" | "server";
  request_id: string | null;
  name: string;
  path: string;
  line: number;
  column: number;
};

function isId(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9-]{36}$/.test(value);
}

export function parseSpan(value: unknown, interaction: string | null): SpanEvent | null {
  if (!value || typeof value !== "object") return null;
  const data = value as Record<string, unknown>;
  const { id, parent, stage, side, name, path, line, column } = data;
  if (
    data.sourcepath !== "span-v1" ||
    !interaction ||
    data.interaction_id !== interaction ||
    !isId(id) ||
    (parent !== null && !isId(parent)) ||
    parent === id ||
    (stage !== "enter" && stage !== "returned" && stage !== "error") ||
    (side !== "client" && side !== "server") ||
    (side === "server" && !isId(data.request_id)) ||
    typeof name !== "string" ||
    !/^[\w $]{1,80}$/.test(name) ||
    typeof path !== "string" ||
    !/^src\/(?:(?:[A-Za-z0-9_-]+|\[[A-Za-z0-9_-]+\])\/)*[A-Za-z0-9_-]+\.[jt]sx?$/.test(path) ||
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
    parent,
    stage,
    side,
    name,
    path,
    line,
    column,
    request_id: isId(data.request_id) && side === "server" ? data.request_id : null,
  };
}

export function appendSpan(previous: SpanEvent[], event: SpanEvent): SpanEvent[] {
  if (previous.length >= 64) return previous;
  const prior = previous.filter((item) => item.id === event.id);
  if (event.stage === "enter") {
    if (
      prior.length ||
      (event.parent && !previous.some((item) => item.id === event.parent && item.stage === "enter"))
    )
      return previous;
  } else {
    if (prior.length !== 1 || prior[0]?.stage !== "enter") return previous;
    return [...previous, { ...prior[0], stage: event.stage }];
  }
  return [...previous, event];
}

export function SpanTimeline({ events, directory }: { events: SpanEvent[]; directory: string }) {
  const entries = events.filter((event) => event.stage === "enter");
  if (!entries.length) return null;
  function branch(parent: string | null) {
    const children = entries.filter((entry) => entry.parent === parent);
    if (!children.length) return null;
    return (
      <ol className="spanBranch">
        {children.map((entry) => {
          const end = events.findIndex((event) => event.id === entry.id && event.stage !== "enter");
          const outcome = events[end]?.stage;
          return (
            <li
              key={entry.id}
              style={{ animationDelay: `${Math.min(events.indexOf(entry) * 18, 220)}ms` }}
            >
              <details open>
                <summary>
                  <strong>{entry.name}</strong> ·{" "}
                  {entry.side === "server"
                    ? "Server function"
                    : entry.parent
                      ? "Client await site"
                      : "Client handler"}{" "}
                  ·{" "}
                  {outcome === "error"
                    ? "Threw or rejected"
                    : outcome === "returned"
                      ? "Returned"
                      : "Completion unavailable"}
                </summary>
                <a href={editorLocation(directory, entry.path, entry.line, entry.column)}>
                  {entry.path}:{entry.line}:{entry.column}
                </a>
                <small>
                  Entry {events.indexOf(entry) + 1}
                  {end >= 0 && ` · completion ${end + 1}`}
                </small>
                {branch(entry.id)}
              </details>
            </li>
          );
        })}
      </ol>
    );
  }
  return (
    <section aria-label="Observed nested execution" className="spanTimeline">
      <div className="traceKicker">NESTED EXECUTION</div>
      <p>
        Server spans arrive with the HTTP response. Only supported functions and await sites appear.
      </p>
      {branch(null)}
    </section>
  );
}
