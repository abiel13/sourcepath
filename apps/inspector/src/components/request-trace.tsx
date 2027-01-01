import { useState } from "react";
import { editorLocation } from "@/lib/editor-location";

type Location = { path: string; line: number; column: number };
export type RequestEvent =
  | { request_id: string; stage: "request" | "failure"; method: string }
  | { request_id: string; stage: "response"; method: string; status: number }
  | ({ request_id: string; stage: "route"; method: string } & Location);

export function parseRequestEvent(value: unknown, interaction: string | null): RequestEvent | null {
  if (!value || typeof value !== "object") return null;
  const data = value as Record<string, unknown>;
  const { request_id, method, stage, status, path, line, column } = data;
  if (
    data.sourcepath !== "network-v1" ||
    !interaction ||
    data.interaction_id !== interaction ||
    typeof request_id !== "string" ||
    !/^[0-9a-f-]{36}$/.test(request_id) ||
    typeof method !== "string" ||
    !/^(POST|PUT|PATCH|DELETE)$/.test(method)
  )
    return null;
  if (stage === "request" || stage === "failure") return { request_id, stage, method };
  if (
    stage === "response" &&
    typeof status === "number" &&
    Number.isInteger(status) &&
    status >= 100 &&
    status <= 599
  )
    return { request_id, stage, method, status };
  if (
    stage === "route" &&
    typeof path === "string" &&
    /^src\/app\/(?:(?:[A-Za-z0-9_-]+|\[[A-Za-z0-9_-]+\])\/)*route\.[jt]s$/.test(path) &&
    typeof line === "number" &&
    Number.isInteger(line) &&
    line > 0 &&
    line <= 100000 &&
    typeof column === "number" &&
    Number.isInteger(column) &&
    column > 0 &&
    column <= 10000
  ) {
    return { request_id, stage, method, path, line, column };
  }
  return null;
}

export function RequestTrace({ events, directory }: { events: RequestEvent[]; directory: string }) {
  const [selected, setSelected] = useState<Location | null>(null);
  if (!events.length) return null;
  return (
    <section aria-label="Observed requests">
      <div className="traceKicker">OBSERVED REQUESTS</div>
      <ol className="traceList">
        {events.map((event) => (
          <li key={event.request_id + event.stage} className="traceStep">
            <span className="traceNumber" aria-hidden="true">
              ·
            </span>
            <div className="traceBody">
              <span className="traceKind">
                {event.method} · {event.request_id.slice(0, 8)}
              </span>
              <strong>
                {event.stage === "request"
                  ? "Request dispatched"
                  : event.stage === "route"
                    ? "Server route entered"
                    : event.stage === "response"
                      ? `HTTP ${event.status}`
                      : "Request failed"}
              </strong>
              {event.stage === "route" && (
                <div className="traceLocation">
                  <button onClick={() => setSelected(event)}>
                    {event.path}:{event.line}:{event.column}
                  </button>
                </div>
              )}
              {event.stage === "response" &&
                !events.some(
                  (item) => item.request_id === event.request_id && item.stage === "route",
                ) && <p>Server entry evidence unavailable.</p>}
            </div>
          </li>
        ))}
      </ol>
      {selected && (
        <details open className="traceComplete">
          <summary>Observed server source location</summary>
          <p>
            <code>
              {selected.path}:{selected.line}:{selected.column}
            </code>
          </p>
          <a href={editorLocation(directory, selected.path, selected.line, selected.column)}>
            Open in VS Code
          </a>
        </details>
      )}
    </section>
  );
}
