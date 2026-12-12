"use client";
import { useRouter } from "next/navigation";
import { PlayerTypeahead } from "@/components/layout/player-typeahead";
import type { LevelId } from "@/services/players/levels";
import type { Suggestion } from "@/services/search/name-index";

/**
 * The compare page's "Add a player" input: the header's player search, limited to the
 * comparison's level. Picking a suggestion reloads the comparison with `addKey` (resolved and
 * redirected to the canonical URL by the page). Without JavaScript it is the plain `add` field,
 * which takes a pasted profile link as before.
 */
export function CompareAddSearch({ level, hidden }: { level: LevelId; hidden: Record<string, string> }) {
  const router = useRouter();
  const pick = (s: Suggestion) => {
    const q = new URLSearchParams({ ...hidden, addKey: s.key });
    router.push(`/compare?${q.toString().replace(/%2C/gi, ",")}`);
  };
  return (
    <PlayerTypeahead
      name="add"
      id="compare-add"
      levels={[level]}
      placeholder="Search a player at this level, or paste a profile link"
      ariaLabel="Add a player: search by name at this level, or paste a profile link"
      maxLength={300}
      onPick={pick}
    />
  );
}
