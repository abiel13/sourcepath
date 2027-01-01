import { editorLocation } from "@/lib/editor-location";
import type { SpanEvent } from "./span-timeline";

type Point = { line: number; column: number };
type Branch = Point & {
  path: string;
  span: string;
  request: string;
  kind: "try" | "if";
  yes: Point;
  no: Point | null;
  taken: ("yes" | "no")[];
};

function point(value: unknown): Point | null {
  if (!value || typeof value !== "object") return null;
  const { line, column } = value as Record<string, unknown>;
  return typeof line === "number" &&
    Number.isSafeInteger(line) &&
    line > 0 &&
    line <= 100000 &&
    typeof column === "number" &&
    Number.isSafeInteger(column) &&
    column > 0 &&
    column <= 10000
    ? { line, column }
    : null;
}

export function parseBranch(value: unknown, interaction: string | null): Branch | null {
  if (!value || typeof value !== "object") return null;
  const data = value as Record<string, unknown>;
  if (
    !interaction ||
    data.sourcepath !== "branch-v1" ||
    data.interaction_id !== interaction ||
    typeof data.request_id !== "string" ||
    !/^[a-f0-9-]{36}$/.test(data.request_id) ||
    !data.branch ||
    typeof data.branch !== "object"
  )
    return null;
  const record = data.branch as Record<string, unknown>;
  const { path, span, taken } = record;
  const origin = point(record);
  const yes = point(record.yes);
  const no = point(record.no);
  if (
    typeof path !== "string" ||
    !/^src\/server\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.[jt]s$/.test(path) ||
    typeof span !== "string" ||
    !/^[a-f0-9-]{36}$/.test(span) ||
    !origin ||
    !yes ||
    (record.no !== null && !no) ||
    !Array.isArray(taken) ||
    !taken.length ||
    taken.length > 2 ||
    !taken.every((item) => item === "yes" || item === "no")
  )
    return null;
  return {
    ...origin,
    path,
    span,
    request: data.request_id,
    kind: record.kind === "try" ? "try" : "if",
    yes,
    no,
    taken,
  };
}

export function BranchEvidence({
  branches,
  spans,
  directory,
}: {
  branches: Branch[];
  spans: SpanEvent[];
  directory: string;
}) {
  const visible = branches.filter(({ span, request }) =>
    spans.some(
      (event) => event.id === span && event.stage === "enter" && event.request_id === request,
    ),
  );
  return (
    <section aria-label="Branch evidence" className="traceComplete">
      <div className="traceKicker">BRANCH EVIDENCE</div>
      <p>
        Supported server if statements and try/catch blocks. Coverage is limited to this
        interaction.
      </p>
      {!visible.length && <p>No branch evidence received.</p>}
      {visible.map((branch) => (
        <details
          className="dataChange"
          key={`${branch.span}:${branch.path}:${branch.line}:${branch.column}`}
        >
          <summary>
            {spans.find((span) => span.id === branch.span)?.name} · {branch.path}:{branch.line}:
            {branch.column}
          </summary>
          {(["yes", "no"] as const).map((side) => {
            const location = branch[side] ?? branch;
            const observed = branch.taken.includes(side);
            const label =
              branch.kind === "try"
                ? side === "yes"
                  ? "Try body"
                  : "Catch body"
                : side === "yes"
                  ? "True branch"
                  : branch.no
                    ? "Else branch"
                    : "False fallthrough";
            return (
              <div key={side} className={observed ? "branchObserved" : "branchUnobserved"}>
                <a href={editorLocation(directory, branch.path, location.line, location.column)}>
                  {label}
                </a>
                {" · "}
                {observed ? "Observed" : "Unobserved in this interaction"}
              </div>
            );
          })}
        </details>
      ))}
    </section>
  );
}
