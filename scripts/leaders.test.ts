/** Season leaders (T-705): qualification, ordering, shared ranks, and per-level input only. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bl, pl, syntheticSnapshot, u, T1, T2 } from "./analytics-test-support";
import { PA_PER_TEAM_GAME, IP_PER_TEAM_GAME, qualifies, seasonLeaders, teamGamesPlayed } from "../src/services/leaders";
import { buildPlayerRows } from "../src/services/afl/read-model";

const DAYS = 10; // T1 plays 10 complete games: hitters need 27 PA, pitchers 24 outs (8 IP).
const snap = () =>
  syntheticSnapshot(
    [
      { id: u(301), name: "Alpha Slugger", batting: () => bl(4, 4, 2, { hr: 1, k: 1 }) }, // 40 PA, .500, 10 HR
      { id: u(302), name: "Bravo Contact", batting: () => bl(4, 4, 1) }, // 40 PA, .250
      { id: u(303), name: "Charlie Part", batting: () => bl(2, 2, 2) }, // 20 PA, 1.000: not qualified
      { id: u(304), name: "Delta Contact", batting: () => bl(4, 4, 1) }, // ties Bravo
      { id: u(311), name: "Echo Starter", pitching: () => pl(3, 4, { k: 2 }) }, // 30 outs, 0.00 ERA
      { id: u(312), name: "Foxtrot Spot", pitching: () => pl(1, 1, { k: 1 }) }, // 10 outs: not qualified
    ],
    DAYS,
  );

test("the rule is the minor leagues' published 2.7 PA / 0.8 IP per team game", () => {
  assert.equal(PA_PER_TEAM_GAME, 2.7);
  assert.equal(IP_PER_TEAM_GAME, 0.8);
});

test("team games count only complete final games (the incomplete and scheduled extras are ignored)", () => {
  const g = teamGamesPlayed(snap());
  assert.equal(g.get(T1), DAYS);
  assert.equal(g.get(T2), DAYS);
});

test("rate leaders list qualified players only; equal values share a rank", () => {
  const s = snap();
  const avg = seasonLeaders(s).hitters.find((b) => b.id === "avg")!;
  assert.deepEqual(
    avg.entries.map((e) => [e.rank, e.name, e.value, e.sample]),
    [
      [1, "Alpha Slugger", ".500", "40 PA"],
      [2, "Bravo Contact", ".250", "40 PA"],
      [2, "Delta Contact", ".250", "40 PA"],
    ],
  );
  const rows = buildPlayerRows(s);
  const games = teamGamesPlayed(s);
  assert.equal(qualifies("hitter", rows.find((r) => r.name === "Charlie Part")!, games), false);
});

test("counting leaders need no minimum but skip zeros; lower-is-better stats sort ascending", () => {
  const l = seasonLeaders(snap());
  assert.deepEqual(l.hitters.find((b) => b.id === "hr")!.entries.map((e) => [e.name, e.value]), [["Alpha Slugger", "10"]]);
  assert.deepEqual(
    l.hitters.find((b) => b.id === "k-pct")!.entries.map((e) => e.name),
    ["Bravo Contact", "Delta Contact", "Alpha Slugger"],
  );
  assert.deepEqual(l.pitchers.find((b) => b.id === "era")!.entries.map((e) => [e.name, e.value]), [["Echo Starter", "0.00"]]);
  assert.deepEqual(
    l.pitchers.find((b) => b.id === "ip")!.entries.map((e) => [e.name, e.value, e.sample]),
    [
      ["Echo Starter", "10.0", "10.0 IP"],
      ["Foxtrot Spot", "3.1", "3.1 IP"],
    ],
  );
});

test("at most 10 per board, and the page reads one level's snapshot (no cross-level blending)", () => {
  const many = syntheticSnapshot(
    Array.from({ length: 14 }, (_, i) => ({ id: u(400 + i), name: `Hitter ${String(i).padStart(2, "0")}`, batting: () => bl(4, 4, 1, { hr: 1 }) })),
    DAYS,
  );
  for (const b of seasonLeaders(many).hitters) assert.ok(b.entries.length <= 10, b.id);
  const page = readFileSync(new URL("../src/app/leaders/page.tsx", import.meta.url), "utf8");
  assert.match(page, /seasonLeaders\(ls\.snapshot\)/);
  assert.doesNotMatch(page, /data\.levels\.(flatMap|reduce)/);
});
