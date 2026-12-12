import { unknownLevelRequested, type LevelFallback } from "@/services/competition/model";
import { levelById, type LevelId } from "@/services/players/levels";

/** Says which level is shown instead of the one the URL asked for, and why. */
export function LevelFallbackNotice({
  fallback,
  shown,
  requested,
}: {
  fallback: LevelFallback | null;
  /** "" = all levels. */
  shown: LevelId | "";
  /** The raw `?level=` value: an unknown one gets a fixed notice (never echoed). */
  requested?: string;
}) {
  if (!fallback) {
    if (!unknownLevelRequested(requested)) return null;
    return (
      <p className="afl-notice compact" role="status">
        The link asked for a level that does not exist — showing {shown ? levelById(shown).label : "all levels"}.
      </p>
    );
  }
  const asked = levelById(fallback.requested).label;
  const instead = shown ? levelById(shown).label : "all levels";
  return (
    <p className="afl-notice compact" role="status">
      {fallback.reason === "unavailable"
        ? `${asked} data is temporarily unavailable — showing ${instead}. Please try again in a moment.`
        : `No 2026 ${asked} data has been ingested — showing ${instead}.`}
    </p>
  );
}
