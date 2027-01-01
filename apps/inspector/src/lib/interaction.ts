export type ClickMetadata = { interactionId: string; label: string; tag: string; route: string };
export type RuntimeTraceEvent = {
  interaction_id: string;
  sequence: number;
  timestamp: string;
  event_type: "handler_entered";
  handler_id: string;
  path: string;
  line: number;
  column: number;
};

export function parseTraceMessage(data: unknown): RuntimeTraceEvent | null {
  if (
    !data ||
    typeof data !== "object" ||
    !("sourcepath" in data) ||
    data.sourcepath !== "trace-v2" ||
    !("interaction_id" in data) ||
    typeof data.interaction_id !== "string" ||
    !/^[a-zA-Z0-9-]{1,128}$/.test(data.interaction_id) ||
    !("sequence" in data) ||
    typeof data.sequence !== "number" ||
    !Number.isSafeInteger(data.sequence) ||
    data.sequence < 1 ||
    data.sequence > 12 ||
    !("event_type" in data) ||
    data.event_type !== "handler_entered" ||
    !("handler_id" in data) ||
    typeof data.handler_id !== "string" ||
    !("timestamp" in data) ||
    typeof data.timestamp !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(data.timestamp) ||
    Number.isNaN(Date.parse(data.timestamp)) ||
    !("path" in data) ||
    typeof data.path !== "string" ||
    !/^src\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.[jt]sx$/.test(data.path) ||
    !("line" in data) ||
    typeof data.line !== "number" ||
    !Number.isSafeInteger(data.line) ||
    (data.line as number) < 1 ||
    (data.line as number) > 100000 ||
    !("column" in data) ||
    typeof data.column !== "number" ||
    !Number.isSafeInteger(data.column) ||
    data.column < 1 ||
    data.column > 10000 ||
    data.handler_id !== `${data.path}:${data.line}:${data.column}`
  )
    return null;
  return {
    interaction_id: data.interaction_id,
    sequence: data.sequence,
    timestamp: data.timestamp,
    event_type: data.event_type,
    handler_id: data.handler_id,
    path: data.path,
    line: data.line,
    column: data.column,
  } as RuntimeTraceEvent;
}

export function parseClickMessage(data: unknown): ClickMetadata | null {
  if (
    !data ||
    typeof data !== "object" ||
    !("sourcepath" in data) ||
    data.sourcepath !== "click-v1" ||
    !("interaction_id" in data) ||
    typeof data.interaction_id !== "string" ||
    !/^[a-zA-Z0-9-]{1,128}$/.test(data.interaction_id) ||
    !("label" in data) ||
    typeof data.label !== "string" ||
    !data.label.trim() ||
    data.label.length > 100 ||
    !("tag" in data) ||
    typeof data.tag !== "string" ||
    !/^(BUTTON|A)$/.test(data.tag) ||
    !("route" in data) ||
    typeof data.route !== "string" ||
    !/^\/(?:[a-zA-Z][a-zA-Z-]*\/?)*$/.test(data.route) ||
    data.route.length > 256
  )
    return null;
  return {
    interactionId: data.interaction_id,
    label: data.label.trim(),
    tag: data.tag.toLowerCase(),
    route: data.route,
  };
}

export function clickQuery(click: ClickMetadata): string {
  return `Find code for ${click.label} ${click.tag} on route ${click.route}`;
}
