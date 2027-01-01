import type { CodeMatch } from "@/lib/inspect";

const tokens =
  /(\b(?:export|default|function|const|let|return|async|await|if|else|import|from|type|interface)\b|\/\/[^\n]*|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g;
function highlight(line: string) {
  return line.split(tokens).map((part, index) => {
    const kind =
      /^(?:export|default|function|const|let|return|async|await|if|else|import|from|type|interface)$/.test(
        part,
      )
        ? "kw"
        : part.startsWith("//")
          ? "comment"
          : /^["']/.test(part)
            ? "string"
            : "";
    return (
      <span className={kind} key={index}>
        {part}
      </span>
    );
  });
}

export function CodeSnippet({
  match,
  highlightedLine,
  focusLine,
}: {
  match: CodeMatch;
  highlightedLine?: number;
  focusLine?: number;
}) {
  // The current backend joins source lines with the literal "/n" sequence.
  const lines = match.text.split(/\/n|\r?\n/);
  if (lines.at(-1) === "") lines.pop();
  const first = focusLine ? Math.max(0, focusLine - match.start_line - 3) : 0;
  const excerpt = focusLine ? lines.slice(first, first + 7) : lines;
  return (
    <pre
      className="code"
      aria-label={`Code from ${match.path}, lines ${match.start_line} to ${match.end_line}`}
    >
      {excerpt.map((line, index) => (
        <div
          className={
            match.start_line + first + index === highlightedLine
              ? "codeLine observedLine"
              : "codeLine"
          }
          key={first + index}
        >
          <span className="lineNumber">{match.start_line + first + index}</span>
          <code>{highlight(line)}</code>
        </div>
      ))}
    </pre>
  );
}
