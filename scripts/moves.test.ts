/** Player moves ingestion (T-801): adapter, normalization, planner. Fictional data only, no network. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildPlan } from "../src/ingestion/plan";
import { recordSchema } from "../src/ingestion/contracts";
import { MovesStatsApiSource, validateMovesOptions } from "../src/ingestion/sources/moves-stats-api";

const clock = () => new Date("2026-12-14T12:00:00Z");
const NAMES: Record<number, string> = { 11: "Triple-A", 12: "Double-A", 13: "High-A", 14: "Single-A" };
type Row = Record<string, unknown>;
const move = (id: number, person: number | null, over: Row = {}): Row => ({
  id,
  ...(person === null ? {} : { person: { id: person, fullName: `Player ${person}`, link: "/x" } }),
  fromTeam: { id: 900, name: "Fictional Lower Club" },
  toTeam: { id: 901, name: "Fictional Upper Club" },
  date: "2026-06-01",
  effectiveDate: "2026-06-01",
  typeCode: "ASG",
  typeDesc: "Assigned",
  description: `Player ${person} assigned to Fictional Upper Club.`,
  ...over,
});

function fakeFetch(bySport: Record<number, Row[]>, names: Record<number, string> = NAMES, seen: string[] = []) {
  const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  return (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    seen.push(url.pathname + url.search);
    const sport = url.pathname.match(/\/sports\/(\d+)$/);
    if (sport) return json({ sports: [{ id: Number(sport[1]), name: names[Number(sport[1])] }] });
    if (url.pathname.endsWith("/transactions")) return json({ transactions: bySport[Number(url.searchParams.get("sportId"))] ?? [] });
    return new Response("not found", { status: 404 });
  }) as typeof fetch;
}

const known = {
  knownPlayers: new Set(["101", "102", "103"]),
  knownTeams: new Set(["900", "901"]),
  knownOrganizations: new Set(["150"]),
};
const source = (bySport: Record<number, Row[]>, o: { names?: Record<number, string>; seen?: string[]; startDate?: string; endDate?: string } = {}) =>
  new MovesStatsApiSource(
    { season: 2026, startDate: o.startDate, endDate: o.endDate },
    { fetcher: fakeFetch(bySport, o.names, o.seen), sleep: async () => {}, clock, ...known },
  );
const knownIds = new Set(["season:milb-2026", "player:101", "player:102", "player:103", "team:900", "team:901", "organization:150"]);

test("one move per player per transaction, keyed by transaction and player, references resolved", async () => {
  const a = source({
    12: [move(1, 101), move(2, 102, { toTeam: { id: 150, name: "Fictional Parent Club" }, typeCode: "CU", typeDesc: "Recalled" })],
    // The same two-player transaction is listed under both levels it touches.
    11: [move(3, 101, { description: "A and B assigned." }), move(3, 103, { description: "A and B assigned." }), move(1, 101)],
  });
  const batch = a.normalize(await a.load());
  assert.deepEqual(batch.issues, []);
  const moves = batch.records.filter((r) => r.kind === "move");
  assert.deepEqual(moves.map((m) => "externalId" in m && m.externalId).sort(), ["1:101", "2:102", "3:101", "3:103"]);
  assert.deepEqual(a.summary, { transactions: 3, moves: 4, skippedUnknownPlayer: 0, skippedNoPlayer: 0 });
  const recalled = moves.find((m) => "externalId" in m && m.externalId === "2:102");
  assert.ok(recalled && recalled.kind === "move");
  assert.deepEqual(
    { fromTeam: recalled.fromTeam, toTeam: recalled.toTeam, toOrganization: recalled.toOrganization, season: recalled.season },
    { fromTeam: "900", toTeam: null, toOrganization: "150", season: "milb-2026" },
  );
  const plan = buildPlan(batch, knownIds);
  assert.deepEqual(plan.issues, []);
  assert.equal(plan.records.length, 4);
});

test("unknown players are skipped and counted, never created; entries without a player are counted", async () => {
  const a = source({ 13: [move(10, 555), move(11, null), move(12, 101)] });
  const batch = a.normalize(await a.load());
  assert.deepEqual(batch.issues, []);
  assert.equal(batch.records.length, 1);
  assert.ok(!batch.records.some((r) => r.kind === "player"));
  assert.deepEqual(a.summary, { transactions: 3, moves: 1, skippedUnknownPlayer: 1, skippedNoPlayer: 1 });
});

test("an unknown club keeps only its display name; no team or organization is invented", async () => {
  const a = source({ 14: [move(20, 101, { fromTeam: { id: 7777, name: "Fictional Complex Club" } })] });
  const [m] = a.normalize(await a.load()).records;
  assert.ok(m.kind === "move");
  assert.deepEqual([m.fromTeam, m.fromOrganization, m.fromName], [null, null, "Fictional Complex Club"]);
  assert.equal(buildPlan({ records: [m], issues: [] }, knownIds).records.length, 1);
});

test("a repeated transaction with different content is quarantined, not merged", async () => {
  const a = source({ 11: [move(30, 101)], 12: [move(30, 101, { description: "Different text." })] });
  const batch = a.normalize(await a.load());
  assert.equal(batch.records.length, 0);
  assert.equal(batch.issues.length, 1);
  assert.match(batch.issues[0].message, /Conflicting/);
});

test("malformed or incomplete transactions are issues", async () => {
  const a = source({ 11: [move(40, 101, { date: "June 1" }), move(41, 102, { description: undefined }), { id: "x" }] });
  const batch = a.normalize(await a.load());
  assert.equal(batch.records.length, 0);
  assert.equal(batch.issues.length, 3);
});

test("a level whose sport name changed fails the capture", async () => {
  await assert.rejects(source({}, { names: { ...NAMES, 12: "Some Other League" } }).load(), /not the expected aa level/);
});

test("rows dated outside the requested window fail the capture", async () => {
  await assert.rejects(
    source({ 11: [move(50, 101, { date: "2026-08-02" })] }, { startDate: "2026-08-01", endDate: "2026-08-01" }).load(),
    /outside 2026-08-01\.\.2026-08-01/,
  );
});

test("requests each full-season level once for the window, never more", async () => {
  const seen: string[] = [];
  await source({}, { seen, startDate: "2026-03-01", endDate: "2026-09-30" }).load();
  const tx = seen.filter((s) => s.includes("/transactions"));
  assert.equal(tx.length, 4);
  assert.ok(tx.every((s) => s.includes("startDate=2026-03-01") && s.includes("endDate=2026-09-30")));
});

test("options: default window is the year to date; bad windows are refused", () => {
  assert.deepEqual(
    (({ startDate, endDate }) => ({ startDate, endDate }))(validateMovesOptions({ season: 2026 }, clock())),
    { startDate: "2026-01-01", endDate: "2026-12-14" },
  );
  assert.equal(validateMovesOptions({ season: 2025 }, clock()).endDate, "2025-12-31");
  assert.throws(() => validateMovesOptions({ season: 2027 }, clock()), /season/);
  assert.throws(() => validateMovesOptions({ season: 2026, startDate: "2025-12-01" }, clock()), /fall in 2026/);
  assert.throws(() => validateMovesOptions({ season: 2026, startDate: "2026-05-02", endDate: "2026-05-01" }, clock()), /precedes/);
});

test("contract: a move cannot resolve before it took effect or name a team and an organization on one side", () => {
  const base = {
    kind: "move", externalId: "1:1", player: "1", season: "milb-2026", date: "2026-06-01", effectiveDate: null,
    resolutionDate: null, typeCode: "SC", typeLabel: "Status Change", description: "x", fromTeam: null, toTeam: "9",
    fromOrganization: null, toOrganization: null, fromName: null, toName: "Club",
  };
  assert.ok(recordSchema.safeParse(base).success);
  assert.ok(!recordSchema.safeParse({ ...base, resolutionDate: "2026-05-01" }).success);
  // Retroactive: announced 06-01, effective and resolved 05-30 (as the provider reports injured-list moves).
  assert.ok(recordSchema.safeParse({ ...base, effectiveDate: "2026-05-30", resolutionDate: "2026-05-30" }).success);
  assert.ok(!recordSchema.safeParse({ ...base, effectiveDate: "2026-05-30", resolutionDate: "2026-05-29" }).success);
  assert.ok(!recordSchema.safeParse({ ...base, toOrganization: "150" }).success);
  assert.ok(!recordSchema.safeParse({ ...base, typeCode: "lowercase" }).success);
});
