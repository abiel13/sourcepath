import type { CodeMatch } from "@/lib/inspect";

export function Explanation({
  text,
  matches,
  openSource,
}: {
  text: string;
  matches: CodeMatch[];
  openSource: (index: number) => void;
}) {
  const cited = matches
    .map((match, index) => ({ match, rank: index + 1 }))
    .filter(({ match }) => text.includes(match.path));
  return (
    <section className="explanationCard" aria-label="Generated explanation">
      <span className="eyebrow">GENERATED · RETRIEVED SOURCE + SUPPLIED RUNTIME EVIDENCE</span>
      <h4>Explanation</h4>
      <div className="explanationText">
        {text
          .replace(/```[a-z]*\n?/gi, "")
          .replace(/\*\*/g, "")
          .replace(/`/g, "")
          .split(/\r?\n/)
          .filter((line) => line.trim())
          .map((line, index) => (
            <p key={index} className={line.trimStart().startsWith("* ") ? "explanationBullet" : ""}>
              {line.trim().replace(/^\*\s*/, "")}
            </p>
          ))}
      </div>
      {cited.length > 0 && (
        <div className="citationList" aria-label="Cited source ranges">
          {cited.map(({ match, rank }) => (
            <button
              type="button"
              className="sourceJump"
              key={rank}
              onClick={() => openSource(rank - 1)}
            >
              [{rank}] {match.path}:{match.start_line}–{match.end_line}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
