/** Compact conic health indicator — pure presentational. */

export function HealthRing({
  score,
  grade,
  size = "md",
  showLabel = false
}: {
  score: number;
  grade: string;
  size?: "sm" | "md" | "lg";
  showLabel?: boolean;
}) {
  const dim = size === "sm" ? 36 : size === "lg" ? 56 : 48;
  const font = size === "sm" ? 10 : size === "lg" ? 13 : 12;

  return (
    <div className="health">
      <div
        className="health-ring"
        data-grade={grade}
        style={
          {
            "--pct": Math.max(0, Math.min(100, score)),
            width: dim,
            height: dim
          } as React.CSSProperties
        }
        role="img"
        aria-label={`Health score ${score} out of 100, grade ${grade}`}
      >
        <span style={{ fontSize: font }}>{grade}</span>
      </div>
      {showLabel ? (
        <div className="health-meta">
          <span className="health-score">{score}/100</span>
          <span className="health-label">Health grade {grade}</span>
        </div>
      ) : null}
    </div>
  );
}
