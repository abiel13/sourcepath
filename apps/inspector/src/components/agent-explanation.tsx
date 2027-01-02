"use client";

import { useEffect, useRef, useState } from "react";
import {
  safeSourcePath,
  sanitizeExcerpt,
  validateAnswer,
  type AgentAnswer,
  type AgentEvidence,
  type Observation,
} from "@/lib/agent-evidence";
import type { CodeMatch } from "@/lib/inspect";
import type { RuntimeTraceEvent } from "@/lib/interaction";
import type { RequestEvent } from "./request-trace";
import { editorLocation } from "@/lib/editor-location";

const agentHeaders = { "X-Sourcepath-Agent": "1" };
type Detection = { codex: boolean; claude: boolean };
type Snapshot = { evidence: AgentEvidence; ranks: number[] };
let detection: Promise<Detection> | undefined;

export function AgentExplanation({
  matches,
  traces,
  requests,
  openSource,
  directory,
}: {
  matches: CodeMatch[];
  traces: RuntimeTraceEvent[];
  requests: RequestEvent[];
  openSource: (rank: number) => void;
  directory: string;
}) {
  const [detected, setDetected] = useState<Detection | null>(null);
  const [provider, setProvider] = useState("");
  const [includeSource, setIncludeSource] = useState(false);
  const [preview, setPreview] = useState<Snapshot | null>(null);
  const [answer, setAnswer] = useState<AgentAnswer | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [detectionFailed, setDetectionFailed] = useState(false);
  const current = useRef<AbortController | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (sessionStorage.getItem("sourcepath-explanation-provider") === "codex")
        setProvider("codex");
    }, 0);
    return () => {
      window.clearTimeout(timer);
      current.current?.abort();
    };
  }, []);

  async function detect() {
    if (detected) return;
    setDetectionFailed(false);
    detection ??= fetch("/api/explanation", { headers: agentHeaders }).then(async (response) => {
      if (!response.ok) throw new Error();
      return (await response.json()) as Detection;
    });
    try {
      setDetected(await detection);
    } catch {
      detection = undefined;
      setDetectionFailed(true);
    }
  }

  function prepare() {
    const observed: Observation[] = [];
    const add = (item: Omit<Observation, "id">) => {
      if (observed.length < 20) observed.push({ id: `O${observed.length + 1}`, ...item });
    };
    for (const trace of traces.slice(0, 8)) {
      if (safeSourcePath(trace.path)) add({ kind: "handler", path: trace.path, line: trace.line });
    }
    const refs = new Map<string, string>();
    for (const event of requests.slice(0, 20)) {
      const request = refs.get(event.request_id) ?? `R${refs.size + 1}`;
      refs.set(event.request_id, request);
      if (event.stage === "route") {
        if (safeSourcePath(event.path))
          add({ kind: "route", path: event.path, line: event.line, request });
      } else if (/^(POST|PUT|PATCH|DELETE)$/.test(event.method)) {
        add({
          kind: event.stage,
          method: event.method,
          request,
          ...(event.stage === "response" ? { status: event.status } : {}),
        });
      }
    }
    const selected = includeSource
      ? matches
          .map((match, rank) => ({ match, rank }))
          .filter(({ match }) => safeSourcePath(match.path))
          .slice(0, 3)
      : [];
    const source = selected.map(({ match }, index) => {
      const lines = match.text
        .split(/\r?\n/)
        .slice(0, Math.min(20, match.end_line - match.start_line + 1));
      return {
        id: `S${index + 1}`,
        path: match.path,
        start: match.start_line,
        end: match.start_line + lines.length - 1,
        text: sanitizeExcerpt(lines.join("\n")),
      };
    });
    setError("");
    setAnswer(null);
    if (!source.length && !observed.length) {
      setError("Capture an instrumented interaction or opt in to retrieved excerpts first.");
      return;
    }
    setPreview({ evidence: { source, observed }, ranks: selected.map(({ rank }) => rank) });
  }

  async function generate() {
    if (provider !== "codex" || !preview || current.current) return;
    const controller = new AbortController();
    current.current = controller;
    setBusy(true);
    setError("");
    setAnswer(null);
    try {
      const response = await fetch("/api/explanation", {
        method: "POST",
        headers: { ...agentHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ provider, authorized: true, evidence: preview.evidence }),
        signal: controller.signal,
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || "Explanation failed.");
      if (!controller.signal.aborted) setAnswer(validateAnswer(body, preview.evidence));
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(cause instanceof Error ? cause.message : "Explanation failed.");
    } finally {
      current.current = null;
      setBusy(false);
    }
  }

  return (
    <section className="explanationCard" aria-label="Existing agent explanation">
      <h4>Explain with an existing agent</h4>
      <details
        onToggle={(event) => {
          if (event.currentTarget.open) void detect();
        }}
      >
        <summary>Agent settings</summary>
        <label>
          Provider{" "}
          <select
            value={provider}
            disabled={busy}
            onChange={(event) => {
              setProvider(event.target.value);
              sessionStorage.setItem("sourcepath-explanation-provider", event.target.value);
              setPreview(null);
              setAnswer(null);
              setError("");
            }}
          >
            <option value="">Choose an agent</option>
            <option value="codex" disabled={!detected?.codex}>
              Codex {detected?.codex ? "· ChatGPT sign-in" : "· CLI unavailable"}
            </option>
            <option disabled>
              Claude Code · subscription integration unavailable
              {detected?.claude ? " (detected)" : ""}
            </option>
          </select>
        </label>
        {detectionFailed && (
          <p role="status">Agent detection failed. Open Sourcepath on loopback port 3100.</p>
        )}
        {detected && !detected.codex && (
          <p>Install Codex CLI on PATH, sign in with ChatGPT, and restart Sourcepath.</p>
        )}
        {!detected && !detectionFailed && <p role="status">Checking local agents…</p>}
      </details>
      {provider === "codex" && (
        <>
          <label>
            <input
              type="checkbox"
              checked={includeSource}
              disabled={busy}
              onChange={(event) => {
                setIncludeSource(event.target.checked);
                setPreview(null);
                setAnswer(null);
              }}
            />{" "}
            Include filtered retrieved excerpts
          </label>
          <p>
            Review the exact evidence before sending it to OpenAI. Leave excerpts off for sensitive
            projects. Usage follows your existing Codex account settings.
          </p>
          <button className="sourceJump" type="button" disabled={busy} onClick={prepare}>
            Review evidence
          </button>
          {preview && (
            <>
              <details open={!answer}>
                <summary>Evidence to share</summary>
                <pre className="code">{JSON.stringify(preview.evidence, null, 2)}</pre>
              </details>
              {busy ? (
                <button
                  type="button"
                  onClick={() => {
                    current.current?.abort();
                    setError("Explanation cancelled.");
                  }}
                >
                  Cancel explanation
                </button>
              ) : (
                <button type="button" onClick={() => void generate()}>
                  Send evidence and explain with Codex
                </button>
              )}
            </>
          )}
        </>
      )}
      {error && <p role="status">{error}</p>}
      {answer && preview && (
        <div className="explanationText">
          <h4>Model inference · Codex</h4>
          <p style={{ whiteSpace: "pre-wrap" }}>{answer.summary}</p>
          {answer.citations.map((id) => {
            const index = preview.evidence.source.findIndex((item) => item.id === id);
            const excerpt = preview.evidence.source[index];
            const rank = preview.ranks[index];
            if (!excerpt || rank === undefined) {
              const event = preview.evidence.observed.find((item) => item.id === id);
              return event?.path && event.line ? (
                <a
                  className="sourceJump"
                  key={id}
                  href={editorLocation(directory, event.path, event.line, 1)}
                >
                  [{id}] {event.path}:{event.line}
                </a>
              ) : (
                <span key={id}> Observed evidence [{id}] </span>
              );
            }
            const currentMatch = matches[rank];
            if (currentMatch?.path !== excerpt.path || currentMatch.start_line !== excerpt.start) {
              return (
                <a
                  className="sourceJump"
                  key={id}
                  href={editorLocation(directory, excerpt.path, excerpt.start, 1)}
                >
                  [{id}] {excerpt.path}:{excerpt.start}–{excerpt.end}
                </a>
              );
            }
            return (
              <button
                key={id}
                type="button"
                className="sourceJump"
                onClick={() => openSource(rank)}
              >
                [{id}] {excerpt.path}:{excerpt.start}–{excerpt.end}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
