/** Season-totals completeness check (D-030, T-504): comparison logic. Fictional data only, no network. */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { IngestionRecord, NormalizedBatch } from "../src/ingestion/contracts";
import { addBoxBatch, compareSeasonTotals, emptyBoxSums, explainUnfinished, heldGameIds, lastUnfinishedPa, seasonChunks, verdict, withHeldGames } from "../src/ingestion/season-totals-check";
import { parseChecks } from "./season-totals-check";

const bat = (pa: number, k: number, bb: number, hr: number) => ({
  plateAppearances: pa, atBats: pa - bb, hits: hr, doubles: 0, triples: 0, homeRuns: hr, walks: bb, strikeouts: k,
  hitByPitch: 0, sacrificeFlies: 0, stolenBases: 0,
});
const pit = (bf: number, k: number, bb: number, hr: number) => ({
  outsRecorded: bf - bb - hr, battersFaced: bf, hitsAllowed: hr, earnedRuns: hr, walks: bb, strikeouts: k, homeRunsAllowed: hr,
});
const game = (id: string, status = "final") =>
  ({ kind: "game", externalId: id, season: "milb-2014", homeTeam: "1", awayTeam: "2", startsAt: "2014-05-01T18:00:00Z", status }) as IngestionRecord;
const bLine = (g: string, player: string, s: ReturnType<typeof bat>) =>
  ({ kind: "battingGame", key: `${g}:${player}`, player, team: "1", game: g, stats: s }) as IngestionRecord;
const pLine = (g: string, player: string, s: ReturnType<typeof pit>) =>
  ({ kind: "pitchingGame", key: `${g}:${player}`, player, team: "2", game: g, stats: s }) as IngestionRecord;
const season = (kind: "battingSeason" | "pitchingSeason", player: string, levelCode: string, stats: object) =>
  ({ kind, key: `milb-2014:${levelCode}:${player}`, player, season: "milb-2014", levelCode, games: 2, teams: 1, stats }) as IngestionRecord;
const batch = (records: IngestionRecord[], issues: NormalizedBatch["issues"] = []): NormalizedBatch => ({ records, issues });

const boxes = () => {
  const sums = emptyBoxSums();
  addBoxBatch(sums, batch([game("10"), bLine("10", "1", bat(4, 1, 1, 0)), pLine("10", "2", pit(20, 5, 2, 1))]));
  addBoxBatch(sums, batch([game("11"), game("12", "postponed"), bLine("11", "1", bat(5, 2, 0, 1)), pLine("11", "2", pit(10, 3, 1, 0))]));
  return sums;
};
const totals = (over: { pa?: number; extra?: IngestionRecord[] } = {}) =>
  batch([
    season("battingSeason", "1", "high-a", bat(over.pa ?? 9, 3, 1, 1)),
    season("pitchingSeason", "2", "high-a", pit(30, 8, 3, 1)),
    // Other levels are ignored.
    season("battingSeason", "1", "aa", bat(50, 10, 5, 2)),
    ...(over.extra ?? []),
  ]);

test("matching sums report a match; only final games are counted", () => {
  const r = compareSeasonTotals(boxes(), totals(), "high-a", 2014);
  assert.equal(r.status, "match");
  assert.equal(r.games, 2);
  assert.deepEqual(r.players.batting, { boxScores: 1, seasonTotals: 1, compared: 1 });
  assert.deepEqual(r.mismatches, []);
});

test("a differing field is a mismatch with both values", () => {
  const r = compareSeasonTotals(boxes(), totals({ pa: 10 }), "high-a", 2014);
  assert.equal(r.status, "mismatch");
  assert.deepEqual(r.mismatches, [{ group: "batting", player: "1", field: "plateAppearances", boxScores: 9, seasonTotals: 10 }]);
});

test("players on one side only: box-only always counts, totals-only counts unless empty", () => {
  const empty = season("battingSeason", "3", "high-a", bat(0, 0, 0, 0));
  assert.equal(compareSeasonTotals(boxes(), totals({ extra: [empty] }), "high-a", 2014).status, "match");
  const real = season("pitchingSeason", "4", "high-a", pit(3, 1, 0, 0));
  const r = compareSeasonTotals(boxes(), totals({ extra: [real] }), "high-a", 2014);
  assert.equal(r.status, "mismatch");
  assert.deepEqual(r.missingFromBoxScores, [{ group: "pitching", player: "4" }]);
  const s = boxes();
  addBoxBatch(s, batch([game("13"), bLine("13", "5", bat(1, 1, 0, 0))]));
  assert.deepEqual(compareSeasonTotals(s, totals(), "high-a", 2014).missingFromTotals, [{ group: "batting", player: "5" }]);
});

test("a game listed in two chunks is counted once", () => {
  const s = boxes();
  addBoxBatch(s, batch([game("11"), bLine("11", "1", bat(5, 2, 0, 1)), pLine("11", "2", pit(10, 3, 1, 0))]));
  const r = compareSeasonTotals(s, totals(), "high-a", 2014);
  assert.equal(r.games, 2);
  assert.equal(r.status, "match");
});

test("capture issues or no games make the check incomplete, never a match", () => {
  const s = boxes();
  addBoxBatch(s, batch([], [{ recordKey: "boxscore:99", code: "invalid-snapshot", message: "Boxscore request failed" }]));
  assert.equal(compareSeasonTotals(s, totals(), "high-a", 2014).status, "incomplete");
  assert.equal(compareSeasonTotals(emptyBoxSums(), batch([]), "high-a", 2014).status, "incomplete");
  const t = totals();
  t.issues.push({ recordKey: "battingSeason:x", code: "invalid-record", message: "bad" });
  assert.equal(compareSeasonTotals(boxes(), t, "high-a", 2014).status, "incomplete");
});

test("season chunks cover every day of the year once; arguments are validated", () => {
  const c = seasonChunks(2024);
  assert.equal(c.length, 12);
  assert.deepEqual(c[1], { from: "2024-02-01", to: "2024-02-29" });
  assert.equal(c[11].to, "2024-12-31");
  assert.deepEqual(parseChecks(["--check=2014:high-a,2023:aa"]), [{ season: 2014, level: "high-a" }, { season: 2023, level: "aa" }]);
  assert.throws(() => parseChecks(["--check=2014:rookie"]));
  assert.throws(() => parseChecks(["--check=2020:aa"]), /no 2020/);
  assert.throws(() => parseChecks(["--check=2014:aa", "--apply"]), /Unknown argument/);
});

test("held games: ids from issue keys; their raw lines explain a difference without changing the primary result", () => {
  const s = boxes();
  addBoxBatch(s, batch([], [{ recordKey: "battingGame:14:1", code: "inconsistent-game", message: "held" }]));
  addBoxBatch(s, batch([], [{ recordKey: "game:15", code: "invalid-snapshot", message: "Game season/date outside selected MiLB season" }]));
  assert.deepEqual(heldGameIds(s), ["14"], "out-of-season games are not added back");
  const t = totals({ pa: 12 });
  assert.equal(compareSeasonTotals(s, t, "high-a", 2014).status, "incomplete");
  const raw = { teams: { home: { players: { ID1: { person: { id: 1 }, stats: { batting: { plateAppearances: 3, strikeOuts: 0, baseOnBalls: 0, homeRuns: 0 }, pitching: {} } } } } } };
  const r = compareSeasonTotals(withHeldGames(s, [raw]), t, "high-a", 2014);
  assert.equal(r.status, "match");
  assert.equal(s.batting.get("1")!.plateAppearances, 9, "the original sums are not modified");
  assert.equal(compareSeasonTotals(withHeldGames(s, []), t, "high-a", 2014).mismatches.length, 1);
});

test("D-031: an unfinished final plate appearance explains exactly +1 PA/BF and at most +1 result for that pair", () => {
  const play = (complete: boolean) => ({ about: { isComplete: complete }, matchup: { batter: { id: 7 }, pitcher: { id: 8 } }, result: { event: "Ejection" } });
  assert.deepEqual(lastUnfinishedPa("99", { allPlays: [play(true), play(false)] }), { game: "99", batter: "7", pitcher: "8", event: "Ejection" });
  assert.equal(lastUnfinishedPa("99", { allPlays: [play(false), play(true)] }), undefined, "only the final play counts");
  const u = [{ game: "99", batter: "7", pitcher: "8" }];
  const m = (group: "batting" | "pitching", player: string, field: string, box: number, tot: number) => ({ group, player, field, boxScores: box, seasonTotals: tot });
  const ok = [m("batting", "7", "plateAppearances", 10, 11), m("batting", "7", "strikeouts", 2, 3), m("pitching", "8", "battersFaced", 20, 21), m("pitching", "8", "strikeouts", 5, 6)];
  assert.equal(explainUnfinished(ok, u).unexplained.length, 0);
  // Too much, the wrong player, a negative difference or a result without a PA are not explained.
  assert.equal(explainUnfinished([m("batting", "7", "plateAppearances", 10, 12)], u).unexplained.length, 1);
  assert.equal(explainUnfinished([m("batting", "6", "plateAppearances", 10, 11)], u).unexplained.length, 1);
  assert.equal(explainUnfinished([m("batting", "7", "plateAppearances", 10, 11), m("batting", "7", "walks", 3, 2)], u).unexplained.length, 2);
  assert.equal(explainUnfinished([m("batting", "7", "strikeouts", 2, 3)], u).unexplained.length, 1);
  assert.equal(explainUnfinished([m("batting", "7", "plateAppearances", 10, 11), m("batting", "7", "strikeouts", 2, 3), m("batting", "7", "walks", 1, 2)], u).unexplained.length, 3);
});

test("D-031 verdict: match, reconciled or stop; totals issues and one-sided players always stop", () => {
  const exact = compareSeasonTotals(boxes(), totals(), "high-a", 2014);
  assert.equal(verdict(exact, exact, []), "match");
  const s = boxes();
  addBoxBatch(s, batch([], [{ recordKey: "game:14", code: "inconsistent-game", message: "held" }]));
  const primary = compareSeasonTotals(s, totals({ pa: 12 }), "high-a", 2014);
  const raw = { teams: { home: { players: { ID1: { person: { id: 1 }, stats: { batting: { plateAppearances: 3 } } } } } } };
  const after = compareSeasonTotals(withHeldGames(s, [raw]), totals({ pa: 12 }), "high-a", 2014);
  assert.equal(verdict(primary, after, []), "reconciled");
  assert.equal(verdict(primary, after, after.mismatches.concat([{ group: "batting", player: "1", field: "walks", boxScores: 0, seasonTotals: 1 }])), "stop");
  const real = season("pitchingSeason", "4", "high-a", pit(3, 1, 0, 0));
  const oneSided = compareSeasonTotals(withHeldGames(s, [raw]), totals({ pa: 12, extra: [real] }), "high-a", 2014);
  assert.equal(verdict(primary, oneSided, []), "stop");
  const t = totals({ pa: 12 });
  t.issues.push({ recordKey: "battingSeason:x", code: "invalid-record", message: "bad" });
  assert.equal(verdict(compareSeasonTotals(s, t, "high-a", 2014), after, []), "stop");
});
