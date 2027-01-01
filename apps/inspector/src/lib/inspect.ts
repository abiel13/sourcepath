import { parseTraceMessage, type RuntimeTraceEvent } from "@/lib/interaction";
import type { RequestEvent } from "@/components/request-trace";

export type CodeMatch = {
  score: number;
  path: string;
  start_line: number;
  end_line: number;
  text: string;
};

export type Inspection = {
  interaction_id: string;
  matches: CodeMatch[];
  explanation: string | null;
  generation_status: "skipped" | "complete" | "failed";
  trace_events: RuntimeTraceEvent[];
};
export type InspectRequest = {
  project_path: string;
  interaction_id: string;
  query: string;
  button_label?: string;
  generate_explanation?: boolean;
  trace_events?: RuntimeTraceEvent[];
  request_evidence?: RequestEvent[];
};

export async function inspect(request: InspectRequest, signal?: AbortSignal): Promise<Inspection> {
  let response: Response;
  try {
    response = await fetch("http://127.0.0.1:8100/inspect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error("Cannot reach the local retrieval API on port 8100. Start the API and retry.");
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      body && typeof body === "object" && "message" in body && typeof body.message === "string"
        ? body.message
        : `Inspection failed (HTTP ${response.status}).`;
    throw new Error(message);
  }
  if (
    !body ||
    typeof body !== "object" ||
    !("interaction_id" in body) ||
    body.interaction_id !== request.interaction_id ||
    !("mathces" in body) ||
    !Array.isArray(body.mathces)
  ) {
    throw new Error("Invalid inspection response.");
  }
  const matches: CodeMatch[] = body.mathces.map((item: unknown) => {
    if (
      !item ||
      typeof item !== "object" ||
      !("score" in item) ||
      typeof item.score !== "number" ||
      !Number.isFinite(item.score) ||
      !("path" in item) ||
      typeof item.path !== "string" ||
      !("start_line" in item) ||
      typeof item.start_line !== "number" ||
      !Number.isSafeInteger(item.start_line) ||
      item.start_line < 1 ||
      !("end_line" in item) ||
      typeof item.end_line !== "number" ||
      !Number.isSafeInteger(item.end_line) ||
      item.end_line < item.start_line ||
      !("text" in item) ||
      typeof item.text !== "string"
    ) {
      throw new Error("Invalid code match in inspection response.");
    }
    return item as CodeMatch;
  });
  const explanation = "explanation" in body ? body.explanation : null;
  const generationStatus = "generation_status" in body ? body.generation_status : "skipped";
  if (
    (explanation !== null && typeof explanation !== "string") ||
    (generationStatus !== "skipped" &&
      generationStatus !== "complete" &&
      generationStatus !== "failed")
  ) {
    throw new Error("Invalid generation response.");
  }
  const rawTrace = "trace_events" in body ? body.trace_events : [];
  if (!Array.isArray(rawTrace) || rawTrace.length > 12) {
    throw new Error("Invalid trace response.");
  }
  const traceEvents = rawTrace.map((item: unknown, index: number) => {
    const event = parseTraceMessage(
      item && typeof item === "object" ? { ...item, sourcepath: "trace-v2" } : null,
    );
    if (!event || event.interaction_id !== request.interaction_id || event.sequence !== index + 1) {
      throw new Error("Invalid trace event in inspection response.");
    }
    return event;
  });
  return {
    interaction_id: request.interaction_id,
    matches,
    explanation,
    generation_status: generationStatus,
    trace_events: traceEvents,
  };
}
