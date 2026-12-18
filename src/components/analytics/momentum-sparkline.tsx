import type { TimelinePoint } from "@/analytics/engine";
import { shortDate } from "@/lib/format";

const W = 160;
const H = 34;
const PAD = 2;
/** Momentum is bounded to ±100 by the model's tanh scaling; the scale is fixed so players compare. */
const LIMIT = 100;

const y = (score: number) => PAD + ((LIMIT - Math.max(-LIMIT, Math.min(LIMIT, score))) / (2 * LIMIT)) * (H - 2 * PAD);

/**
 * Small server-rendered trend of the 14-day Momentum already computed for each game date (T-712).
 * Draws only the timeline points the analytics model produced; nothing is aggregated here. Dates
 * without a score (not enough sample) break the line. The full interactive chart is in "Trend".
 */
export function MomentumSparkline({ points }: { points: Pick<TimelinePoint, "date" | "score">[] }) {
  const scored = points.filter((p): p is { date: string; score: number } => p.score !== null);
  if (scored.length < 2) return null;
  const step = points.length > 1 ? (W - 2 * PAD) / (points.length - 1) : 0;
  const segments: string[] = [];
  let current = "";
  points.forEach((p, i) => {
    if (p.score === null) {
      if (current) segments.push(current);
      current = "";
      return;
    }
    const cmd = `${current ? "L" : "M"}${(PAD + i * step).toFixed(1)} ${y(p.score).toFixed(1)}`;
    current += cmd;
  });
  if (current) segments.push(current);
  const firstScored = scored[0];
  const last = scored[scored.length - 1];
  let lastIndex = points.length - 1;
  while (points[lastIndex].score === null) lastIndex--;
  const low = Math.min(...scored.map((p) => p.score));
  const high = Math.max(...scored.map((p) => p.score));
  const fmt = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(Math.round(n))}`;
  const summary = `14-day Momentum from ${shortDate(firstScored.date)} to ${shortDate(last.date)}: started ${fmt(firstScored.score)}, now ${fmt(last.score)}, range ${fmt(low)} to ${fmt(high)}.`;
  return (
    <figure className="momentum-sparkline">
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={summary}>
        <line className="spark-zero" x1={0} x2={W} y1={y(0)} y2={y(0)} />
        {segments.map((d, i) => (
          <path key={i} className="spark-line" d={d} />
        ))}
        <circle className="spark-last" cx={PAD + lastIndex * step} cy={y(last.score)} r={2.5} />
      </svg>
      <figcaption className="small-muted">
        {shortDate(firstScored.date)} – {shortDate(last.date)} · <a href="#trend">Trend</a>
      </figcaption>
    </figure>
  );
}
