import type { CodeMatch } from "@/lib/inspect";
import { editorLocation } from "@/lib/editor-location";
import type { ReactNode } from "react";
import type { ClickMetadata, RuntimeTraceEvent } from "@/lib/interaction";

export function RuntimeTrace({
  events,
  interactionId,
  click,
  query,
  matches,
  directory,
  children,
  openSource,
  onContext,
}: {
  events: RuntimeTraceEvent[];
  interactionId: string;
  click: ClickMetadata;
  query: string;
  matches: CodeMatch[];
  directory: string;
  children?: ReactNode;
  openSource: (rank: number, line: number) => void;
  onContext: () => void;
}) {
  return (
    <section className="traceSection" aria-label="Observed runtime trace">
      <div className="traceHeading">
        <div className="traceKicker">
          <i /> RUNTIME EVIDENCE
        </div>
        <h3>Execution flow</h3>
        <p>Events correlated to one captured interaction.</p>
      </div>
      <div className="traceMeta">
        <span>Interaction</span>
        <code>{interactionId.slice(0, 8)}</code>
      </div>
      <ol className="traceList" aria-live="polite">
        <li className="traceStep captureStep">
          <span className="traceNumber" aria-hidden="true">
            01
          </span>
          <div className="traceBody">
            <span className="traceKind">BRIDGE</span>
            <strong>Click captured</strong>
            <div className="traceLocation">
              {click.label} · {click.tag} · {click.route}
            </div>
          </div>
        </li>
        {events.map((event) => {
          const rank = matches.findIndex(
            (match) =>
              match.path === event.path &&
              match.start_line <= event.line &&
              event.line <= match.end_line,
          );
          return (
            <li key={event.sequence} className="traceStep">
              <span className="traceNumber" aria-hidden="true">
                {String(event.sequence + 1).padStart(2, "0")}
              </span>
              <div className="traceBody">
                <span className="traceKind">
                  HANDLER · {new Date(event.timestamp).toLocaleTimeString()}
                </span>
                <strong>
                  {click.label === "Submit form"
                    ? "Submit handler entered"
                    : "Click handler entered"}
                </strong>
                <div className="traceLocation">
                  {rank >= 0 ? (
                    <button type="button" onClick={() => openSource(rank, event.line)}>
                      {event.path}:{event.line}:{event.column} <span aria-hidden="true">↗</span>
                    </button>
                  ) : (
                    <a href={editorLocation(directory, event.path, event.line, event.column)}>
                      {event.path}:{event.line}:{event.column}
                    </a>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      {children}
      <details className="traceComplete">
        <summary>What this evidence shows</summary>
        <p>
          The bridge captured this click and {events.length} instrumented{" "}
          {events.length === 1 ? "handler was" : "handlers were"} entered. The connection groups
          events by interaction ID. It does not establish a complete call chain or a committed
          render.
        </p>
      </details>
      <div className="traceContext">
        <span className="traceKind">RETRIEVAL QUERY</span>
        <p>{query}</p>
        <button type="button" className="sourceJump" onClick={onContext}>
          View likely relevant code <span aria-hidden="true">→</span>
        </button>
      </div>
    </section>
  );
}
