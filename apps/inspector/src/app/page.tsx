"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { localUrl, projectPath } from "@/lib/local";
import { synthetic } from "@/lib/fixture";
import { inspect, type Inspection } from "@/lib/inspect";
import { safeSourcePath } from "@/lib/agent-evidence";
import { editorLocation } from "@/lib/editor-location";
import {
  clickQuery,
  parseClickMessage,
  parseTraceMessage,
  type ClickMetadata,
  type RuntimeTraceEvent,
} from "@/lib/interaction";
import { CodeSnippet } from "@/components/code-snippet";
import { Explanation } from "@/components/explanation";
import { AgentExplanation } from "@/components/agent-explanation";
import { RuntimeTrace } from "@/components/runtime-trace";
import { parseRequestEvent, RequestTrace, type RequestEvent } from "@/components/request-trace";
import { appendSpan, parseSpan, SpanTimeline, type SpanEvent } from "@/components/span-timeline";
import { DataChanges, parseDataChange, type DataChange } from "@/components/data-changes";
import { BranchEvidence, parseBranch } from "@/components/branch-evidence";

const tabs = ["Overview", "Trace", "Source", "Related Context"] as const;
type Tab = (typeof tabs)[number];
type Mode = "disconnected" | "loading" | "preview" | "error" | "synthetic";
export default function Home() {
  const [url, setUrl] = useState("http://localhost:3000");
  const [path, setPath] = useState("");
  const [target, setTarget] = useState("");
  const [mode, setMode] = useState<Mode>("disconnected");
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("Overview");
  const [collapsed, setCollapsed] = useState(false);
  const [api, setApi] = useState<"checking" | "online" | "offline">("checking");
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [generateExplanation, setGenerateExplanation] = useState(false);
  const [inspection, setInspection] = useState<Inspection | null>(null);
  const [inspectState, setInspectState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [inspectError, setInspectError] = useState("");
  const [captured, setCaptured] = useState<ClickMetadata | null>(null);
  const [traceEvents, setTraceEvents] = useState<RuntimeTraceEvent[]>([]);
  const [requestEvents, setRequestEvents] = useState<RequestEvent[]>([]);
  const [spans, setSpans] = useState<SpanEvent[]>([]);
  const [changes, setChanges] = useState<DataChange[]>([]);
  const [branches, setBranches] = useState<NonNullable<ReturnType<typeof parseBranch>>[]>([]);
  const requestEvidence = useRef<RequestEvent[]>([]);
  const [selectedSource, setSelectedSource] = useState(0);
  const [highlightedLine, setHighlightedLine] = useState<number | undefined>();
  const frameRef = useRef<HTMLIFrameElement>(null);
  const inspectController = useRef<AbortController | null>(null);
  const activeInteraction = useRef<string | null>(null);
  const traceRef = useRef<RuntimeTraceEvent[]>([]);
  const pendingClick = useRef<ClickMetadata | null>(null);
  const traceTimer = useRef<number | null>(null);
  const runInspect = useCallback(
    async (
      search: string,
      interactionId: string,
      buttonLabel?: string,
      events: RuntimeTraceEvent[] = [],
      showContext = true,
    ) => {
      inspectController.current?.abort();
      const controller = new AbortController();
      inspectController.current = controller;
      setInspection(null);
      setInspectError("");
      setInspectState("loading");
      if (showContext) setTab("Related Context");
      try {
        const result = await inspect(
          {
            project_path: projectPath(path),
            interaction_id: interactionId,
            query: search,
            button_label: buttonLabel,
            generate_explanation: generateExplanation,
            trace_events: events,
            ...(generateExplanation && events.length && requestEvidence.current.length
              ? { request_evidence: requestEvidence.current }
              : {}),
          },
          controller.signal,
        );
        if (!controller.signal.aborted && activeInteraction.current === interactionId) {
          setInspection(result);
          setSelectedSource(0);
          setHighlightedLine(undefined);
          setInspectState("ready");
        }
      } catch (err) {
        if (!controller.signal.aborted && activeInteraction.current === interactionId) {
          setInspectError(err instanceof Error ? err.message : "Inspection failed.");
          setInspectState("error");
        }
      }
    },
    [path, generateExplanation],
  );
  useEffect(() => {
    if (!target || mode === "synthetic" || mode === "disconnected") return;
    const expectedOrigin = new URL(target).origin;
    function receive(event: MessageEvent) {
      if (event.origin !== expectedOrigin || event.source !== frameRef.current?.contentWindow)
        return;
      if (event.data?.sourcepath === "hello-v1") {
        frameRef.current?.contentWindow?.postMessage({ sourcepath: "init-v1" }, expectedOrigin);
        return;
      }
      const click = parseClickMessage(event.data);
      if (click) {
        if (traceTimer.current !== null) window.clearTimeout(traceTimer.current);
        inspectController.current?.abort();
        activeInteraction.current = click.interactionId;
        pendingClick.current = click;
        traceRef.current = [];
        setTraceEvents([]);
        setRequestEvents([]);
        setSpans([]);
        setChanges([]);
        setBranches([]);
        requestEvidence.current = [];
        setCaptured(click);
        setInspection(null);
        setInspectState("loading");
        setTab("Trace");
        const search = clickQuery(click);
        setQuery(search);
        traceTimer.current = window.setTimeout(() => {
          if (pendingClick.current?.interactionId !== click.interactionId) return;
          pendingClick.current = null;
          void runInspect(search, click.interactionId, click.label, traceRef.current, false);
        }, 1200);
        return;
      }
      const branch = parseBranch(event.data, activeInteraction.current);
      if (branch) {
        setBranches((previous) =>
          previous.length >= 32 ||
          previous.some(
            (item) =>
              item.span === branch.span &&
              item.path === branch.path &&
              item.line === branch.line &&
              item.column === branch.column,
          )
            ? previous
            : [...previous, branch],
        );
        return;
      }
      const change = parseDataChange(event.data, activeInteraction.current);
      if (change) {
        const request = requestEvidence.current.find(
          (item) => item.request_id === change.request_id && item.stage === "route",
        );
        if (request)
          setChanges((previous) =>
            previous.length >= 24 || previous.some((item) => item.id === change.id)
              ? previous
              : [...previous, change],
          );
        return;
      }
      const span = parseSpan(event.data, activeInteraction.current);
      if (span) {
        setSpans((previous) => appendSpan(previous, span));
        return;
      }
      const request = parseRequestEvent(event.data, activeInteraction.current);
      if (request) {
        const previous = requestEvidence.current;
        const stages = previous.filter((item) => item.request_id === request.request_id);
        if (
          previous.length >= 24 ||
          stages.some((item) => item.stage === request.stage) ||
          (request.stage === "request"
            ? stages.length !== 0
            : stages[0]?.stage !== "request" ||
              stages[0].method !== request.method ||
              stages.some((item) => item.stage === "response" || item.stage === "failure"))
        )
          return;
        requestEvidence.current = [...previous, request];
        setRequestEvents(requestEvidence.current);
        return;
      }
      const trace = parseTraceMessage(event.data);
      if (
        !trace ||
        trace.interaction_id !== activeInteraction.current ||
        trace.sequence !== traceRef.current.length + 1
      )
        return;
      const next = [...traceRef.current, trace];
      traceRef.current = next;
      setTraceEvents(next);
      if (pendingClick.current) {
        const pending = pendingClick.current;
        if (traceTimer.current !== null) window.clearTimeout(traceTimer.current);
        traceTimer.current = window.setTimeout(() => {
          if (pendingClick.current?.interactionId !== pending.interactionId) return;
          pendingClick.current = null;
          void runInspect(
            clickQuery(pending),
            pending.interactionId,
            pending.label,
            traceRef.current,
            false,
          );
        }, 300);
      }
    }
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [target, mode, runInspect]);
  useEffect(() => {
    const controller = new AbortController();
    let live = true;
    const timeout = window.setTimeout(() => controller.abort(), 3000);
    fetch("http://127.0.0.1:8100/health", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        const body: unknown = await response.json();
        if (
          !response.ok ||
          !body ||
          typeof body !== "object" ||
          !("status" in body) ||
          body.status !== "ok" ||
          !("service" in body) ||
          body.service !== "retrieval"
        ) {
          throw new Error("Invalid health response");
        }
        if (live) setApi("online");
      })
      .catch(() => {
        if (live) setApi("offline");
      })
      .finally(() => window.clearTimeout(timeout));
    return () => {
      live = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [attempt]);
  function connect(e: React.FormEvent) {
    e.preventDefault();
    try {
      const next = localUrl(url);
      if ((new URL(next).port || "80") === (window.location.port || "80"))
        throw new Error("Choose an application on a different port.");
      projectPath(path);
      setError("");
      setTarget(next);
      setMode("loading");
      setTab("Overview");
      setInspection(null);
      setCaptured(null);
      setTraceEvents([]);
      traceRef.current = [];
      activeInteraction.current = null;
      setInspectState("idle");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid input.");
    }
  }
  function reset() {
    inspectController.current?.abort();
    if (traceTimer.current !== null) window.clearTimeout(traceTimer.current);
    traceTimer.current = null;
    pendingClick.current = null;
    activeInteraction.current = null;
    traceRef.current = [];
    setMode("disconnected");
    setTarget("");
    setError("");
    setInspection(null);
    setCaptured(null);
    setTraceEvents([]);
    setInspectState("idle");
  }
  const fixture = mode === "synthetic";
  function openRetrievedSource(index: number) {
    setSelectedSource(index);
    setHighlightedLine(undefined);
    setTab("Source");
  }
  return (
    <main className="shell">
      <header className="top">
        <div className="brand">
          <svg className="mark" viewBox="0 0 32 32" aria-hidden="true">
            <path d="M5 10 12 5h12v5H14l-4 3v9h9l5-4v-5h-8v5h3l-2 2h-4" />
          </svg>
          <strong>Sourcepath</strong>
          <span className="divider" />
          <span className="muted">Runtime inspector</span>
        </div>
        <div className="brand">
          <button
            className="small"
            onClick={() => {
              setApi("checking");
              setAttempt(attempt + 1);
            }}
          >
            API {api} · Retry
          </button>
          <span className="status">
            <i className={fixture || mode === "preview" ? "dot active" : "dot"} />
            {fixture ? "Synthetic fixture" : mode === "preview" ? "Frame opened" : "Disconnected"}
          </span>
        </div>
      </header>
      <div className={collapsed ? "workspace isCollapsed" : "workspace"}>
        <section className="preview" aria-label="Running application preview">
          <div className="bar">
            <svg className="barIcon" viewBox="0 0 20 20" aria-hidden="true">
              <rect x="2.5" y="3.5" width="15" height="13" rx="1" />
              <path d="M2.5 7.5h15M5 5.5h1m1.5 0h1" />
            </svg>
            <span className="barLabel">Preview</span>
            <span className="barDivider" />
            <span className="address">{target || "No application connected"}</span>
            <button className="small" onClick={reset} disabled={mode === "disconnected"}>
              Disconnect
            </button>
          </div>
          {mode === "loading" || mode === "preview" || mode === "error" ? (
            <div className="frameWrap">
              {mode !== "error" && (
                <iframe
                  ref={frameRef}
                  title="Local application preview"
                  src={target}
                  sandbox="allow-scripts allow-forms allow-same-origin"
                  onLoad={() => {
                    setMode("preview");
                    frameRef.current?.contentWindow?.postMessage(
                      { sourcepath: "init-v1" },
                      new URL(target).origin,
                    );
                  }}
                  onError={() => setMode("error")}
                />
              )}
              <div className="frameNote">
                {mode === "loading"
                  ? "Loading preview…"
                  : mode === "error"
                    ? "Preview could not load."
                    : "If embedding is blocked or blank, open the app in a new tab."}{" "}
                <a href={target} target="_blank" rel="noreferrer">
                  Open app ↗
                </a>
              </div>
            </div>
          ) : (
            <div className="center">
              <div className="eyebrow">
                <span className="tinyDot" /> LOCAL WORKSPACE
              </div>
              <h1>{fixture ? "Synthetic review fixture" : "Connect an application"}</h1>
              <p>
                {fixture
                  ? "Visual example only. This fixture contains no observed runtime evidence."
                  : "Open a local application alongside the inspector. Connection details stay in this session."}
              </p>
              {fixture ? (
                <div className="card">
                  <span className="tag">SYNTHETIC · VISUAL REVIEW</span>
                  <h2>{synthetic.title}</h2>
                  <p>Use the inspector tabs to review the example interface.</p>
                  <button className="primary" onClick={reset}>
                    Exit fixture
                  </button>
                </div>
              ) : (
                <form className="card" onSubmit={connect}>
                  <label htmlFor="url">Local app URL</label>
                  <input
                    id="url"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="http://localhost:3000"
                    required
                  />
                  <label htmlFor="path">Project directory</label>
                  <input
                    id="path"
                    value={path}
                    onChange={(e) => setPath(e.target.value)}
                    placeholder="C:\Users\you\project or /home/you/project"
                    required
                  />
                  <p className="hint">
                    Directory is validated here, then sent to your local retrieval service when you
                    search.
                  </p>
                  {error && (
                    <p role="alert" className="error">
                      {error}
                    </p>
                  )}
                  <button className="primary" type="submit">
                    Open local preview <span aria-hidden>→</span>
                  </button>
                </form>
              )}
              {!fixture && (
                <button
                  className="link"
                  onClick={() => {
                    setMode("synthetic");
                    setTab("Overview");
                    setError("");
                  }}
                >
                  Review synthetic UI fixture →
                </button>
              )}
            </div>
          )}
        </section>
        <aside className="inspector" aria-label="Inspector">
          <div className="insHead">
            <div>
              <h2>Inspector</h2>
            </div>
            <button
              className="small"
              aria-expanded={!collapsed}
              onClick={() => setCollapsed(!collapsed)}
            >
              {collapsed ? "Expand" : "Collapse"}
            </button>
          </div>
          {!collapsed && (
            <>
              <div
                className="tabs"
                role="tablist"
                aria-label="Inspector views"
                onKeyDown={(e) => {
                  if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
                  e.preventDefault();
                  const next =
                    (tabs.indexOf(tab) + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) %
                    tabs.length;
                  const item = tabs[next];
                  if (item) {
                    setTab(item);
                    document.getElementById("tab-" + next)?.focus();
                  }
                }}
              >
                {tabs.map((item, i) => (
                  <button
                    key={item}
                    id={"tab-" + i}
                    role="tab"
                    aria-selected={tab === item}
                    aria-controls="panel"
                    tabIndex={tab === item ? 0 : -1}
                    onClick={() => setTab(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
              <div
                id="panel"
                role="tabpanel"
                aria-labelledby={"tab-" + tabs.indexOf(tab)}
                className={
                  tab === "Related Context" && target && !fixture ? "panel contextPanel" : "panel"
                }
              >
                {!(tab === "Trace" && traceEvents.length > 0) && (
                  <div className="eyebrow">
                    {fixture
                      ? "SYNTHETIC EXAMPLE"
                      : tab === "Related Context"
                        ? "RETRIEVED CONTEXT · NOT OBSERVED EXECUTION"
                        : tab === "Source"
                          ? "RETRIEVED SOURCE · STATIC CODE"
                          : "RUNTIME EVIDENCE"}
                  </div>
                )}
                {fixture ? (
                  <>
                    <span className="tag">SYNTHETIC · NOT OBSERVED</span>
                    {tab === "Overview" && (
                      <>
                        <h3>{synthetic.title}</h3>
                        <p>
                          Example selection for visual review. No runtime interaction has been
                          observed.
                        </p>
                        <div className="detail">
                          <span>Evidence source</span>
                          <strong>Fixture</strong>
                        </div>
                      </>
                    )}
                    {tab === "Trace" && (
                      <>
                        <h3>Example trace view</h3>
                        <p>This visual fixture has no observed execution.</p>
                      </>
                    )}
                    {tab === "Source" && (
                      <>
                        <h3>{synthetic.source}</h3>
                        <p>Example source · line {synthetic.line}</p>
                        <pre className="code">
                          {synthetic.code.map((line, i) => (
                            <div key={i}>
                              <span>{i + 1}</span>
                              <code>
                                {line.split(/(export|function|const|return)/g).map((part, j) => (
                                  <b
                                    className={
                                      /^(export|function|const|return)$/.test(part) ? "kw" : ""
                                    }
                                    key={j}
                                  >
                                    {part}
                                  </b>
                                ))}
                              </code>
                            </div>
                          ))}
                        </pre>
                        <div className="actions">
                          <button disabled>Edit inline</button>
                          <button disabled>Review diff</button>
                          <button disabled>Save</button>
                          <button disabled>Undo</button>
                        </div>
                      </>
                    )}
                    {tab === "Related Context" && (
                      <>
                        <h3>No related context</h3>
                        <p>This fixture contains no retrieved context.</p>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    {tab === "Related Context" && target && (
                      <>
                        <h3>Likely relevant code</h3>
                        <p>
                          Hybrid-ranked source matches from the local retrieval service. Observed
                          events appear separately in Trace when the supported development adapter
                          is enabled.
                        </p>
                        {captured && (
                          <p className="captureNote">
                            Captured click: {captured.label} · {captured.tag} · {captured.route}
                          </p>
                        )}
                        <form
                          className="searchForm"
                          onSubmit={(event) => {
                            event.preventDefault();
                            const search = query.trim();
                            if (search) {
                              const id = crypto.randomUUID();
                              activeInteraction.current = id;
                              traceRef.current = [];
                              setTraceEvents([]);
                              setCaptured(null);
                              void runInspect(search, id);
                            }
                          }}
                        >
                          <label htmlFor="inspect-query">Search query</label>
                          <input
                            id="inspect-query"
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            maxLength={1024}
                            required
                            placeholder="e.g. add expense button"
                          />
                          <label className="generationOption" htmlFor="generate-explanation">
                            <input
                              id="generate-explanation"
                              type="checkbox"
                              checked={generateExplanation}
                              onChange={(event) => setGenerateExplanation(event.target.checked)}
                            />
                            Generate explanation with Gemini (optional)
                          </label>
                          <p className="hint">
                            When enabled, ranked source and observed trace events are sent to
                            Gemini. Use only projects you can share; API usage may incur cost.
                          </p>
                          <button
                            className="primary"
                            type="submit"
                            disabled={inspectState === "loading"}
                          >
                            Search code
                          </button>
                        </form>
                        {inspectState === "loading" && (
                          <p role="status">
                            {generateExplanation
                              ? "Searching local project and generating explanation…"
                              : "Searching local project…"}
                          </p>
                        )}
                        {inspectState === "error" && (
                          <p role="alert" className="error">
                            {inspectError}
                          </p>
                        )}
                        {inspectState === "ready" && inspection?.matches.length === 0 && (
                          <p role="status">No code matches returned.</p>
                        )}
                        {inspectState === "ready" && inspection?.generation_status === "failed" && (
                          <p role="alert" className="error">
                            Explanation could not be generated. Retrieved code is still available
                            below.
                          </p>
                        )}
                        {inspectState === "ready" && inspection?.explanation && (
                          <Explanation
                            text={inspection.explanation}
                            matches={inspection.matches}
                            openSource={openRetrievedSource}
                          />
                        )}
                        {inspectState === "ready" &&
                          inspection &&
                          inspection.matches.map((match, index) => (
                            <article
                              className="resultCard"
                              id={`source-match-${index}`}
                              key={`${inspection.interaction_id}-${index}`}
                            >
                              <div className="resultHead">
                                <strong>
                                  #{index + 1} · {match.score.toFixed(3)}
                                </strong>
                                <span>
                                  lines {match.start_line}–{match.end_line}
                                </span>
                              </div>
                              <div className="resultPath" title={match.path}>
                                {match.path}
                              </div>
                              <button
                                type="button"
                                className="sourceJump"
                                onClick={() => {
                                  setSelectedSource(index);
                                  setHighlightedLine(undefined);
                                  setTab("Source");
                                }}
                              >
                                Open in Source →
                              </button>
                              <CodeSnippet match={match} />
                            </article>
                          ))}
                        {inspectState === "idle" && (
                          <p>
                            Enter a query to search. For click search, add the opt-in bridge to the
                            target app.
                          </p>
                        )}
                      </>
                    )}
                    {tab === "Trace" && traceEvents.length > 0 && captured && (
                      <RuntimeTrace
                        events={traceEvents}
                        interactionId={captured.interactionId}
                        click={captured}
                        query={query}
                        matches={inspection?.matches ?? []}
                        directory={path}
                        onContext={() => setTab("Related Context")}
                        openSource={(rank, line) => {
                          setSelectedSource(rank);
                          setHighlightedLine(line);
                          setTab("Source");
                        }}
                      >
                        <DataChanges
                          changes={changes}
                          requests={requestEvents}
                          spans={spans}
                          directory={path}
                        />
                        <SpanTimeline events={spans} directory={path} />
                        <BranchEvidence branches={branches} spans={spans} directory={path} />
                        <RequestTrace
                          key={captured.interactionId}
                          events={requestEvents}
                          directory={path}
                        />
                      </RuntimeTrace>
                    )}
                    <div hidden={tab === "Source"}>
                      <AgentExplanation
                        key={captured?.interactionId ?? inspection?.interaction_id ?? "agent"}
                        matches={inspection?.matches ?? []}
                        traces={traceEvents}
                        requests={requestEvents}
                        directory={path}
                        openSource={openRetrievedSource}
                      />
                    </div>
                    {tab === "Trace" && traceEvents.length > 0 && inspection?.explanation && (
                      <details className="traceExplanation">
                        <summary>Generated explanation</summary>
                        <Explanation
                          text={inspection.explanation}
                          matches={inspection.matches}
                          openSource={openRetrievedSource}
                        />
                      </details>
                    )}
                    {tab === "Source" && inspection?.matches[selectedSource] && (
                      <section className="sourceView" aria-label="Retrieved source viewer">
                        <h3>Retrieved source</h3>
                        <p>Rank #{selectedSource + 1} · static code, not observed execution</p>
                        <div className="sourceFileMeta">
                          <span className="traceKind">SOURCE FILE</span>
                          <div className="resultPath">
                            {inspection.matches[selectedSource].path}
                          </div>
                          <span className="sourceRange">
                            Lines {inspection.matches[selectedSource].start_line}–
                            {inspection.matches[selectedSource].end_line}
                            {highlightedLine && ` · focused line ${highlightedLine}`}
                          </span>
                        </div>
                        <CodeSnippet
                          match={inspection.matches[selectedSource]}
                          highlightedLine={highlightedLine}
                          focusLine={highlightedLine}
                        />
                        <div className="actions">
                          {safeSourcePath(inspection.matches[selectedSource].path) && (
                            <a
                              className="sourceJump"
                              href={editorLocation(
                                path,
                                inspection.matches[selectedSource].path,
                                highlightedLine ?? inspection.matches[selectedSource].start_line,
                                1,
                              )}
                            >
                              Open in VS Code
                            </a>
                          )}
                          <button disabled>Edit inline</button>
                          <button disabled>Review diff</button>
                          <button disabled>Save</button>
                          <button disabled>Undo</button>
                        </div>
                      </section>
                    )}
                    {tab !== "Related Context" &&
                      (tab !== "Trace" || traceEvents.length === 0) &&
                      (tab !== "Source" || !inspection?.matches[selectedSource]) && (
                        <>
                          <div className="emptyIcon" aria-hidden>
                            ⌁
                          </div>
                          <h3>
                            {tab === "Trace" && captured
                              ? inspectState === "loading"
                                ? "Waiting for instrumented handlers"
                                : "No handler trace observed"
                              : "No runtime evidence"}
                          </h3>
                          <p>
                            {tab === "Trace" && captured
                              ? "The click was captured, but no supported instrumented handler entry arrived."
                              : "No trace events for this interaction. Retrieved matches appear under Related Context."}
                          </p>
                          {tab === "Source" && (
                            <div className="actions">
                              <button disabled>Edit inline</button>
                              <button disabled>Review diff</button>
                              <button disabled>Save</button>
                              <button disabled>Undo</button>
                            </div>
                          )}
                        </>
                      )}
                    {tab === "Related Context" && !target && (
                      <p>Connect a local app to search its project.</p>
                    )}
                  </>
                )}
              </div>
            </>
          )}
        </aside>
      </div>
      <footer>
        <span>● &nbsp; Local only</span>
        <span>Sourcepath / Local development inspector</span>
      </footer>
    </main>
  );
}
