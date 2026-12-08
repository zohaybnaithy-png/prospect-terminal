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

## Follow-up: one level-season per level, plus the source of the residual

Owner chose "check more first". The check now reports, as a diagnostic only, whether adding the raw lines of held
games back explains every difference. Its status, and the zero-tolerance gate, are unchanged. Run 2026-11-28/29, read-only:

| Level-season | Final games | Players (bat / pitch) | Same players | Held games | Differences | Unexplained after held games |
|---|---|---|---|---|---|---|
| 2012 Double-A | 2,101 | 1,112 / 803 | yes | 3 | 143 | 0 |
| 2018 Triple-A | 2,087 | 1,297 / 1,047 | yes | 3 | 130 | 1 PA (one pair) |
| 2019 Single-A | 2,073 | 756 / 884 | yes | 3 | 93 | 0 |
| 2022 High-A | 1,954 | 795 / 994 | yes | 0 | **0 (exact match)** | 0 |

**2018 Triple-A also listed 912 Mexican League games under sportId 11.** The Mexican League was classed as Triple-A
then, with split seasons "2018.1"/"2018.2". The adapter refuses them as outside the season. The season totals leave
them out too: both sides list the same 1,297 hitters. The diagnostic never adds out-of-season games back.

**The residual plate appearance is identified.** In both cases, 2018 game 540326 and 2023 game 728985, the game's
last play is an unfinished plate appearance ended by an ejection, between exactly the residual batter and pitcher.
- The box score and the play-by-play leave that plate appearance out.
- The provider's season totals count it as a strikeout (PA/BF +1, K +1 for both players).

This is a provider scoring difference, not missing data.

**Summary over six level-seasons (about 12,300 games, about 10,300 player rows):**
- The same players appear on both sides every time.
- Every difference is explained, either by box-score games the adapter holds back or by those two game-ending
  ejection plate appearances.
- No season-totals row was found to be missing or short. The season totals are the more complete source.

## Decision (D-031, owner, 2026-11-29): reconciliation rule accepted

The check now returns a verdict per level-season:
- **match:** exact.
- **reconciled:** every difference explained by held box-score games (never out-of-season games), or by a held
  game's unfinished final plate appearance. That case allows exactly +1 PA/BF, and at most +1 across K/BB/HR, for
  exactly that batter and pitcher.
- **stop:** anything else, and always when the season totals had issues, no final game was captured, or a player
  appears on one side only.

Every explained item is listed in the JSON report. Re-run under the rule (2026-11-29): 2018 Triple-A and 2023 Double-A
are both `reconciled`, each with one unfinished plate appearance (an ejection, games 540326 and 728985) and nothing
unexplained. 2022 High-A is `match`. 2012 Double-A, 2014 High-A and 2019 Single-A reconcile through held games alone.
