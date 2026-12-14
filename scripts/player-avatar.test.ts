import { test } from "node:test";
import assert from "node:assert/strict";
import { playerInitials } from "../src/components/ui/player-avatar";

test("playerInitials: first and last name parts", () => {
  assert.equal(playerInitials("Jackson Holliday"), "JH");
  assert.equal(playerInitials("Luis De Los Santos"), "LS");
});
test("playerInitials: ignores generational suffixes", () => {
  assert.equal(playerInitials("Vladimir Guerrero Jr."), "VG");
  assert.equal(playerInitials("Ken Griffey III"), "KG");
});
test("playerInitials: accents, hyphens and apostrophes", () => {
  assert.equal(playerInitials("Ángel Martínez"), "ÁM");
  assert.equal(playerInitials("Jo-Jo O'Neill"), "JO");
});
test("playerInitials: single part and empty", () => {
  assert.equal(playerInitials("Ichiro"), "I");
  assert.equal(playerInitials(""), "?");
  assert.equal(playerInitials(null), "?");
  assert.equal(playerInitials("  "), "?");
});
