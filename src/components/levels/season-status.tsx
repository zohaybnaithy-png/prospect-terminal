import type { AflSnapshot } from "@/services/afl/types";
import { seasonProgress, seasonStatusText } from "@/services/afl/read-model";
import { dataSource } from "@/services/competition/data-source";

/**
 * The level's season status under the level picker (T-703), so an offseason visitor reads "last
 * N days" windows and recent results as the end of the season, not as this week.
 */
export function SeasonStatusNote({ snapshot, levelLabel }: { snapshot: AflSnapshot; levelLabel: string }) {
  const progress = seasonProgress(snapshot);
  const text = seasonStatusText(progress, snapshot.season.year, dataSource().kind === "snapshot");
  return (
    <p className="table-note season-status">
      {levelLabel} · {text}
      {progress.through && " · “last N days” windows end on that date"}
    </p>
  );
}
