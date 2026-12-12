import type { Metadata } from "next";
import { PageHeading, SectionTitle } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data-table";
import { PlayerLink } from "@/components/ui/entity-links";
import { AflOrganizationLink, AflTeamLink } from "@/components/afl/links";
import { AflDataNotice } from "@/components/afl/data-notice";
import { LevelNav } from "@/components/levels/level-nav";
import { LevelFallbackNotice } from "@/components/levels/level-fallback";
import { getCompetitionData } from "@/services/competition";
import { levelFallback, selectLevel, unavailableLevels } from "@/services/competition/model";
import { aflAsOf } from "@/services/afl/read-model";
import { levelById, type LevelId } from "@/services/players/levels";
import {
  IP_PER_TEAM_GAME,
  LEADERS_LIMIT,
  PA_PER_TEAM_GAME,
  seasonLeaders,
  type LeaderBoard,
  type LeaderEntry,
} from "@/services/leaders";
import { shortDate } from "@/lib/format";

export const metadata: Metadata = {
  title: "Season leaders",
  alternates: { canonical: "/leaders" },
  description:
    "2026 season leaders at Triple-A, Double-A, High-A, Single-A and the Arizona Fall League, one level at a time, with the qualification rule stated.",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function LeadersPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <PageHeading
        title="Season leaders"
        description={`The top ${LEADERS_LIMIT} at each level for common statistics, from the same season lines as the player directory. Levels are never combined. A sort of the season's numbers, not a prospect rating.`}
      />
      {/* No <Suspense>: streamed content stays hidden without JavaScript (see src/app/players/page.tsx). */}
      <Leaders searchParams={searchParams} />
    </>
  );
}

async function Leaders({ searchParams }: { searchParams: SearchParams }) {
  const [data, params] = await Promise.all([getCompetitionData(), searchParams]);
  if (data.status !== "ok") return <AflDataNotice status={data.status} />;
  const requested = typeof params.level === "string" ? params.level : undefined;
  const ls = selectLevel(data.levels, requested)!;
  const level = levelById(ls.level);
  const asOf = aflAsOf(ls.snapshot);
  const leaders = seasonLeaders(ls.snapshot);
  const g = leaders.maxTeamGames;
  return (
    <>
      <LevelNav
        basePath="/leaders"
        current={ls.level}
        available={data.levels.map((l) => l.level)}
        unavailable={unavailableLevels(data.levelStatus)}
      />
      <LevelFallbackNotice
        fallback={levelFallback(requested, ls.level, data.levelStatus)}
        shown={ls.level}
        requested={requested}
      />
      {!asOf ? (
        <p className="empty-state">No completed {level.label} games have been ingested.</p>
      ) : (
        <>
          <p className="table-note">
            {level.label}, {ls.snapshot.season.year} season through {shortDate(asOf)}. Rate statistics list qualified
            players only: at least {PA_PER_TEAM_GAME} plate appearances (hitters) or {IP_PER_TEAM_GAME} innings
            (pitchers) per game played by the player&apos;s team at this level
            {g > 0 && (
              <>
                {" "}
                (for a team with {g} games: {Math.ceil(PA_PER_TEAM_GAME * g)} PA or{" "}
                {Math.ceil(IP_PER_TEAM_GAME * g)} IP)
              </>
            )}
            . The team is the player&apos;s latest roster team at the level. Counting statistics (HR, SB, IP) need no
            minimum. Equal values share a rank.
          </p>
          <section className="leaders-section" aria-label="Hitters">
            <SectionTitle title="Hitters" />
            <div className="leaders-grid">
              {leaders.hitters.map((b) => (
                <Board key={b.id} board={b} level={ls.level} levelLabel={level.label} role="hitters" />
              ))}
            </div>
          </section>
          <section className="leaders-section" aria-label="Pitchers">
            <SectionTitle title="Pitchers" />
            <div className="leaders-grid">
              {leaders.pitchers.map((b) => (
                <Board key={b.id} board={b} level={ls.level} levelLabel={level.label} role="pitchers" />
              ))}
            </div>
          </section>
        </>
      )}
    </>
  );
}

function Board({
  board,
  level,
  levelLabel,
  role,
}: {
  board: LeaderBoard;
  level: LevelId;
  levelLabel: string;
  role: "hitters" | "pitchers";
}) {
  return (
    <div className="leaders-board">
      <h3 title={board.title}>
        {board.label}
        <span className="small-muted"> · {board.title}</span>
      </h3>
      <DataTable<LeaderEntry>
        rows={board.entries}
        rowKey={(e) => e.playerId}
        caption={`${levelLabel} ${role} leaders: ${board.title}${board.rate ? ", qualified players" : ""}`}
        emptyMessage={board.rate ? "No qualified players yet." : "No players yet."}
        columns={[
          { key: "rank", label: "#", numeric: true, render: (e) => e.rank },
          { key: "player", label: "Player", render: (e) => <PlayerLink player={{ id: e.playerId, name: e.name }} level={level} /> },
          { key: "team", label: "Team", render: (e) => (e.team ? <AflTeamLink team={e.team} level={level} /> : "—") },
          {
            key: "org",
            label: "Org",
            render: (e) =>
              e.organization ? (
                <AflOrganizationLink organization={e.organization} fromAffiliates={e.organizationSource === "milb-affiliate"} />
              ) : (
                "—"
              ),
          },
          { key: "value", label: board.label, numeric: true, render: (e) => <strong>{e.value}</strong> },
          { key: "sample", label: "Sample", numeric: true, render: (e) => e.sample },
        ]}
      />
    </div>
  );
}
