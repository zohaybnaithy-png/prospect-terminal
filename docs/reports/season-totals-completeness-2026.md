# Season-totals completeness check — 2014 High-A, 2023 Double-A (T-504, D-030)

Run 2026-11-28 with `node --import tsx scripts/season-totals-check.ts --check=2014:high-a,2023:aa`. It only read the
public MLB Stats API: no database, nothing stored. It compares each player's summed regular-season box-score lines
(PA, K, BB, HR for hitters; BF, K, BB, HR allowed for pitchers) with the season-totals rows for the same level.
Under D-030 any disagreement stops the historical load. **The tool's status is `stop-the-load`, so the load stays
stopped until the owner decides.**

## Result

| Level-season | Final games | Players (bat / pitch) | Same players on both sides | Box games held | Mismatching players | Unexplained after reconciliation |
|---|---|---|---|---|---|---|
| 2014 High-A | 2,067 | 757 / 860 | yes | 8 | 129 | **0** |
| 2023 Double-A | 2,054 | 801 / 1,033 | yes | 1 | 27 | **1 PA** (one batter–pitcher pair) |

"Held" games are the ones the existing MiLB box-score adapter sets aside, so they are missing from the box sums.
- **2014:** schedule rows that contradict each other, or a malformed player entry.
- **2023:** a box score that contradicts itself (4 AB + 1 BB but 4 PA).

Reconciliation adds those games' raw box-score lines back by hand (scratch script, read-only).

- **2014 High-A:** all 289 field differences close once the 8 held games are added. The season totals are complete;
  the gaps were on the box-score side.
- **2023 Double-A:** 64 of 68 differences close once game 728985 is added. Four remain, all for one pair:
  - batter 683145: +1 PA, +1 K in the season totals;
  - pitcher 674444: +1 BF and K that also don't reconcile.

  That game's play-by-play gives the batter 4 PA against this pitcher (3 outs, 1 walk) and no strikeout. The season
  totals carry one more strikeout plate appearance between them than the box score or play-by-play record. Its source
  is unknown, perhaps a scoring change applied to season stats only.

## Found and fixed during the check

The teams endpoint reports **today's** active status even for a past season, so clubs since renamed or relocated
(e.g. the 2014 Charlotte Stone Crabs) come back `active: false`. The MiLB adapter drops inactive teams, and on the
first run 637 games of 2014 High-A were set aside as "unrecognized participants".
- **Fix:** a new opt-in option `includeInactiveTeams`, used only by this check. The default current-season behavior
  is unchanged.
- **Implication for game-level history:** any future game-level historical backfill would need this option. The
  season-totals adapter has no team discovery, so it is unaffected.

## Decision for the owner

The check worked as intended. It stopped on one unexplained plate appearance out of about 300,000 checked
(2023 Double-A). Options:

1. **Accept** a documented reconciliation rule. Differences fully explained by held box-score games pass. Residuals
   are allowed only when the box score or play-by-play is itself inconsistent, each one listed in the load report. The
   season totals are then the reference.
2. **Keep the zero-tolerance gate as written.** The historical load stays stopped.
3. **Check more level-seasons first** (e.g. one per level, ~12 min each) before deciding.
