const SUFFIXES = new Set(["jr", "sr", "ii", "iii", "iv", "v"]);

/**
 * Two-letter initials for a player name: first letter of the first and last name parts, ignoring
 * generational suffixes ("Jr.", "III"). One part gives one letter; no letters gives "?".
 */
export function playerInitials(name: string | null | undefined): string {
  const parts = (name ?? "")
    .split(/\s+/)
    .map((p) => p.replace(/[^\p{L}'-]/gu, ""))
    .filter((p) => /\p{L}/u.test(p) && !SUFFIXES.has(p.toLowerCase().replace(/\./g, "")));
  if (!parts.length) return "?";
  const first = (p: string) => p.match(/\p{L}/u)![0].toLocaleUpperCase();
  return parts.length === 1 ? first(parts[0]) : first(parts[0]) + first(parts[parts.length - 1]);
}

/**
 * Neutral initials marker for a player (T-712). Decorative only: the player's name is always next
 * to it as text. Never a photo, team logo or club colour (no licensed imagery, T-601).
 */
export function PlayerAvatar({ name, size = "md" }: { name: string | null | undefined; size?: "sm" | "md" | "lg" }) {
  return (
    <span className={`player-avatar player-avatar-${size}`} aria-hidden="true">
      {playerInitials(name)}
    </span>
  );
}
