# Project status

Last updated: 2026-12-18. Read this first, then docs/TASKS.md.

## Current state
- 2026-12-18: release #97 (staging 09c2b85 → main 9b3d45f) merged by the owner: player moves on profiles (T-801 #91/#95, moves migrated + 2026 loaded on the Neon staging branch, 23,620 moves, 0 issues), T-712 polish, #88 profile speed-up. Production dpl_FfP768aKfYNkxkBzopoCrLmpSBZJ, verify-production 12/12, snapshot 8620f4568c69 (same as the verified staging build, moves included). Rollback target dpl_C8mSHPWBSFNmX5RUoPRTYCCZr6wL. main back-merged (#98, guarded).
- 2026-12-16 (nightly): status sync only. T-502 recorded `done` (#84 merged 2026-12-14; inert until the owner adds the secrets/deploy hook). T-801 parts 1–2 merged (#91, #92); its remaining parts (moves in `refresh:data`, org/home lists) wait for the owner. No `ready` tasks.
- 2026-12-14: owner asked when team logos and player headshots can be used: not without written permission (trademarks, MLBAM photos, MLBPA likeness) and the T-601 request promises no logos; ask about headshots in the T-601 thread once MLB answers. Rights-free visual polish T-712 merged (#93, guarded, owner-approved); staging `520b5a2` verified 33/33 (`dpl_2aoPxLfXwtTfsyKN1qpZqasW5isj`). Reaches Production with the next staging → main release.
- 2026-12-13: MLB licensing request (T-601): mlbamsponsorship@mlb.com bounced (rejects outside mail); resend to Licensing_PublishingDepartment@mlb.com and/or call 212-485-3444. Corrections contact published on /legal (#86). T-502 merged (#84): owner adds the secrets and deploy hook before the 2027 season.
- 2026-12-13: owner approved past seasons (T-505) and 2027 auto-refresh (T-502). T-505 done: 114,001 season-total rows (MiLB 2012–2019, 2021; MLB 2013–2026) on the Neon test branch, one quarantined 2012 row. T-502 built in #84 (owner merges, then adds the secrets/deploy hook before the 2027 season).
- 2026-12-13: release #81 (staging fe7406b → main a29ca22) merged by the owner; Production dpl_C8mSHPWBSFNmX5RUoPRTYCCZr6wL, verify-production 12/12 (rollback target dpl_8QHdD2BfnrjH3dEYfivHYBiq5vwr). main back-merged (#82, guarded). Quality sweep (375px, basic accessibility, keyboard, bad-value scan of ~90 pages): two findings, both /analytics/models, fixed in #83.
- 2026-12-12: owner merged #72 (D-035 gate exceptions), #70 and #71. Guarded merges (no owner click): #74 org-page wording, #75 leaders Org column (T-710), #76 compare name search (T-711). Owner merged #73 (T-604 licence-readiness notices, /legal) and #79 (home spacing). All on staging; next release (staging → main) carries #69, #73–#79.
- 2026-12-12: owner started MLB data-licensing outreach (T-601): research and plan in docs/LICENSING-OUTREACH.md (MLBAM is the rights holder for MiLB and AFL data too; routes: written MLBAM permission or a Sportradar licence). T-604 licence-readiness site changes in review.
- 2026-12-12: Production `dpl_8QHdD2BfnrjH3dEYfivHYBiq5vwr` (main `b15f9f5`, release #68) checked with scripts/verify-production.ts: 12/12 (protection on before and after, health ready after one cold-start 503, all five levels, profile, noindex, robots). Rollback target: previous Production `dpl_AAdYqbkyNtk7oAwszCqTTQuuKJkB` (`906799a`).
- 2026-12-12: owner merged release #68 (→ main `b15f9f5`) and #69 (T-709). Back-merge #70 refused by the gate (empty diff); owner approved D-035 (gate merges main back-merges and cdn-cache route-list additions) → PR on `claude/gate-routine-exceptions`, owner merges (gate code). #71 (verify-preview short sha) owner merges.
- 2026-12-11: promotion check on staging `a85cb17` ready-for-owner (verify:preview 33/33, `dpl_3ZvibGQCnopdqgyiiQAiSijxrJRp`); release PR #68 (staging → main) opened, owner merges. Lazy per-level loading measured: all five levels decode in ~0.2 s locally, so cold starts are Vercel boot, not data loading (no change). T-709 (AFL organizations from MiLB affiliate rosters, 196 of 215 unresolved AFL players) in review.
- 2026-12-10 (nightly): owner merged #64 (T-702 Production check). T-707 promotion check on staging `bd9e08b`: ready-for-owner, no ⛔ (verify:preview 33/33, `dpl_69pLi8T3msqFByy53rcCc9Eig6Ns`, snapshot `eafb38a0abe8`; 19 commits to promote). Next: the owner opens the staging → main release PR; then the agent runs the T-702 check on the new Production.
- 2026-12-09 (nightly): T-707 prep — promotion check on staging `11f1b73` verified 33/33; blocked only by the #58 merge commit on `main` (no file changes), reconciled by a back-merge PR (`claude/t-707-release-sync`). Then the owner opens the staging → main release PR. T-702 (#64) still awaits the owner.
- 2026-12-08 (nightly): T-706 final QA pass found no defects (axe 0 violations on 19 routes at both widths; 22 routes × 2 widths clean for status, titles, overflow, console, keyboard focus); staging `e048c56` verified 33/33, timings at or under the T-102 baseline (`docs/reports/final-qa-2026-12.md`). T-702 (#64) awaits the owner; next T-707.
- 2026-12-08: owner merged #63 (T-705 season leaders). T-702 read-only Production check in review; first run against Production `dpl_AAdYqbkyNtk7oAwszCqTTQuuKJkB`: 12/12.
- 2026-12-08: #62 (T-703) guarded-merged → staging `430024a`, staging verified 33/33. T-704 dropped after measuring (compressed pages already 30–47 KB; trimming saves ~1 KB). T-705 season leaders in review.
- 2026-12-08: owner merged #61 (T-708 prefetch on intent) → staging `64dcabf`. T-703 offseason clarity in review: pages now say "2026 season final · through …"; the AFL snapshot ends Oct 31 with 20 later games not loaded (refresh needs owner-approved ingestion).
- 2026-12-08: owner reports Production "a little slow" → T-708 (D-034 prefetch on intent) PR, owner merges. Cold starts (~2.6 s first request after idle) remain; reducing them needs either Vercel settings (owner) or lazy per-level snapshot loading (agent follow-up, measure first).
- 2026-12-08: owner merged #58 → `main` `906799a`; private Production deployment `dpl_AAdYqbkyNtk7oAwszCqTTQuuKJkB` built in snapshot mode (build guard passed; snapshot `eafb38a0abe8`, 5 levels, same as staging), Deployment Protection on (anonymous `/`, `/health`, `/players` → 302 to Vercel SSO). Rollback target: previous Production `prospect-terminal-mv54aos78`. Page-level checks behind protection wait for T-702 or the owner's signed-in browser (`verify:preview` refuses Production by design).
- 2026-12-07: staging `182d76e` (PR #57 promotion check) verified 33/33 (`dpl_HYTUzxW6H7XkPf5s1WoFtjLhnsYk`, snapshot `eafb38a0abe8`). Release PR #58 (staging → main, private Production D-033) opened with the promotion report; its only ⛔ item is the local merge-halt file, which the owner must remove. Milestone 7 (launch polish by 2026-12-31) added to TASKS.md.
- `staging` = `04c446b` (PRs #22–#36 and #38 merged: through T-104 docs, T-105 guarded merge, T-202 watchlist, T-204 organization pages, T-205 typeahead, T-206 directory compare picks, T-207 pages without JavaScript, T-305 golden note). `main` = `edc0084`, untouched.
- `staging` Preview `dpl_3awSNJ1y9h8bJEDoj9bpuZSMT5Nb` passes `verify:preview` 33/33: snapshot mode, views on,
  5 levels, snapshot `7efabf4a38dd`, Deployment Protection on. (Earlier staging builds used snapshot `3aa112749316`;
  the snapshot id follows the data the build exports.)
- Local: lint, typecheck, build pass; `npm test` all pass except the Momentum golden on macOS only (Math.tanh; CI/Linux passes; T-305).
- Production: Vercel Production deployment of `main` (`edc0084`, 2026-11-12), behind Deployment Protection, no public domain. Not a public launch (licensing, T-601).
- Data: 2026 regular season, all four MiLB levels + AFL, backfilled to the Neon test branch on 2026-11-07 (owner-approved); each Vercel build exports a read-only snapshot from the database configured for its environment (not changed by agents). Ingestion is otherwise off.
- Tooling: `gh` and `vercel` in `~/.local/bin`, both logged in (see docs/AUTONOMOUS-WORKFLOW.md §2 to recover).
- `npm run gate:staging` and `npm run merge:staging` are on `origin/staging`. Branch rulesets `staging` and `main` are in effect (PR required, 5 required checks, no force push or deletion, no bypass).
- In review: the open PRs against `staging` (`gh pr list`) and the `in-review` entries in docs/TASKS.md. (Not listed here: every PR edited this line and they conflicted.)

## Performance baseline (T-102, staging `dpl_3aC7fLEKfwyF3kgo1Q27hVteADww`, 2026-11-25)
Total ms from this Mac to the Preview, via `verify:preview --timings` (first request / warm median of 3).
The first request ran on an already-warm instance, so "first" mostly measures a CDN miss, not a cold start.

| Path | first | first cache | warm p50 |
|---|---:|---|---:|
| `/` | 96 | HIT | 106 |
| `/players?level=*` (aaa, aa, high-a, single-a, afl) | 93–121 | HIT | 97–111 |
| profile, aaa | 1055 | MISS | 97 |
| profile, aa | 796 | MISS | 112 |
| profile, high-a | 457 | MISS | 105 |
| profile, single-a | 604 | MISS | 103 |
| profile, afl | 206 | MISS | 107 |
| `/trends?level=*` | 219–334 (afl 150) | MISS | 102–110 |

Reading: directory pages are CDN hits; a profile's first render costs 0.2–1.1 s (larger levels cost more) and
then serves from the CDN at ~100 ms. Use these as the "before" numbers for T-103 and later performance work.

## Recent work
- 2026-12-15: Player moves (T-801), which the owner chose first. Ingestion is #91 (owner merge) and profiles are #92. Migration 0005 and the 2026 apply were done on the Neon test branch with approval: 23,902 moves, 0 issues, and a replay changed nothing. Profiles show a "2026 moves" section; the AFL and databases without the table say "not available".
- 2026-12-14: Uncached profiles about 2–3× faster: the level's qualified Momentum ranking is computed once per snapshot (#88; Preview first visit 0.26–0.32 s, was 0.35–1.0 s).
- 2026-12-03: Owner accepted a private Production (D-033). Blockers: Vercel is not building branch pushes (staging 4993e2f unbuilt, merge halt set); then Production env (PT_DATA_SOURCE=snapshot, read-only DATABASE_URL) and the owner-merged staging → main PR. Read-only `scripts/promotion-check.ts` (T-603) reports it.
- 2026-11-30: Grade calibration rule decided (D-032: ±5 points or the decile's 95% sampling interval), implemented; T-409 done. Synthetic verdict still "no Grade" (calibration for new test players). Real run waits for T-505.
- 2026-11-30: Grade validation code (T-409): offline pipeline per GRADE-METHOD.md §6–§7 with the synthetic check (planted signal found, null finds nothing). Owner decision needed before the real run: the decile calibration criterion rejects a perfectly calibrated model ≈ 75–80% of the time at these test sizes (§11).
- 2026-11-29: Snapshot export writes rows in one canonical order (the loaders have no ORDER BY), so re-exports of the same data give the same files and snapshot id. Expect the snapshot id to change once on the next build. Stale `in-review` task statuses (T-301–T-304, T-503) corrected to `done`.
- 2026-11-29: D-031 reconciliation rule accepted; T-504 done (six level-seasons pass). Next: T-505 migration + preview on the Neon test branch (owner-run, approval).
- 2026-11-29: Completeness check on 4 more level-seasons (one per level). Every difference is explained by held box-score games or by 2 game-ending ejection PAs the season totals count as strikeouts; owner decision on a reconciliation rule pending.
- 2026-11-28: Season-totals completeness check (T-504): 2014 High-A fully reconciles; 2023 Double-A leaves 1 unexplained PA → load stopped, owner decision needed (docs/reports/season-totals-completeness-2026.md). Opt-in `includeInactiveTeams` for historical MiLB captures.
- 2026-11-28: Season-totals ingestion code (T-503, D-030): new record kinds, two additive tables (migration 0004), adapter and CLI; offline live check 0 issues. Nothing applied.
- 2026-11-28: Prospect Grade approved (D-029). Historical data sizing estimate written (T-501, docs/HISTORICAL-INGESTION-SIZING.md): season totals recommended; awaiting owner decisions.
- 2026-11-28: Prospect Grade proposal written (T-403, docs/GRADE-METHOD.md): needs historical seasons (T-501) before any Grade can be validated; awaiting owner decisions §9.
- 2026-11-27: Similar players on profiles (T-408, D-028): browsing aid, score floor 70, position groups for hitters; method on `/data#similarity`.
- 2026-11-27: Hitter position-group rule approved (D-026) and re-validated (D-027): hitters and pitchers qualify as a browsing aid at every level. Display awaits owner approval (T-407 b).
- 2026-11-27: Similarity method approved (D-024) and validated offline (T-406, D-025): pitchers pass as a browsing aid (no predictive claim), hitters fail face validity (position-blind). Owner decisions in T-407. PR #46.
- 2026-11-26 (nightly): T-204 merged (#36). T-204b: `/orgs` and `/orgs/:slug` CDN-cached; `/organizations/*` now redirects to `/orgs`.
- 2026-11-26 (nightly): T-303 Preview checks — CDN behaviour verified (checks 3, 8); check 7 (identity/limiter) inconclusive: bursts spread over instances, no 429. Results in VERCEL.md.
- 2026-11-26 (nightly): T-301 measured instead of built — `playerLevels` is ~0.5–1 ms per profile, `playerProfile` ~10 ms (rebuilds every player's season row); re-scope proposed in TASKS.md (needs-approval).
- 2026-11-26 (nightly): PR #38 (T-205 header typeahead: per-level name index with short keys + `/search/player` resolver; keyboard combobox) merged by `npm run merge:staging`, staging `04c446b` verified 33/33 (`dpl_HZUgATtvpzhhnK5yb27ApFfb14Ji`).
- 2026-11-26: PR #34 (T-207) merged by `npm run merge:staging`, staging `5361a4f` verified 33/33 (`dpl_5io3Xh6kvvHVLarSAZebBqCphfGE`).
- 2026-11-26: PR #33 (T-206) merged by `npm run merge:staging` (first guarded merge), staging `65d655e` verified 33/33 (`dpl_Ak79LHop6rWLkEjc44HnGvpabJ7X`). T-207 (owner-approved): pages work without JavaScript — streamed `<Suspense>` boundaries removed from `/`, `/players`, `/trends`, `/data` and the score strip.
- 2026-11-25: owner added the ruleset targets (T-106 done) and merged #32 (T-305); staging `33dfc88` verified 33/33 (`dpl_FfWMh46fHxLfufSPtK1iE2zZ5f1q`, snapshot `7efabf4a38dd`). T-206: "Cmp" pick column on `/players` (one level only) with a GET form to `/compare`; works without JavaScript; picks survive paging, clear on level/role change, max 4.
- 2026-11-25: owner merged #29 (T-104) and #30 (T-105 guarded merge); staging `140e5ea` verified 33/33. Rulesets for `staging`/`main` created (active, 5 checks, no bypass) but with no target branches yet. T-305 platform note.
- 2026-11-25: T-202 watchlist → PR #31: star toggles on directory rows and profiles (localStorage only, guarded; neutral server render), `/watchlist?ids=` server-rendered from the URL alone (latest level line + Momentum, per level), header tab, CDN-cached route. Verified on its Preview (33/33); owner merged #31 (staging `1ebb4d6`).
- 2026-11-25: T-105 guarded merge command built (check → merge with pinned sha → staging verify → halt on failure); bypass routes added to the deny list. Not enabled: needs owner merge, T-106, one allow rule.
- 2026-11-25: owner merged PR #28 (T-103); staging `ff54c4a` verified 33/33 (`dpl_3awSNJ1y9h8bJEDoj9bpuZSMT5Nb`). T-104: stale deployment/demo/validation statements fixed across README, CLAUDE.md, VERCEL, DEPLOYMENT*, STAGING-*, PRODUCTION-READINESS.
- 2026-11-25: owner merged PRs #24, #25, #26 (staging `5a3c82a`, verified 33/33 on `dpl_3aC7fLEKfwyF3kgo1Q27hVteADww`), then PR #27 (T-102 timings in `verify:preview`). T-103: demo fixtures moved from `src/` to `scripts/fixtures/demo/` with a guard test; client JS unchanged (1,071,243 bytes both builds).
- 2026-11-24: T-101 finished on `claude/project-foundation` (PR #24): DECISIONS, RELEASE_CHECKLIST, ARCHITECTURE "Current system", links from CLAUDE.md/AGENTS.md, AUTONOMOUS-WORKFLOW §6 (gate) and §7 (scheduled runs). Staging gate hardened after an independent security review (forged Preview reports, >100-file PRs, renames, missed ingestion/DB/indexing paths, skipped required checks, more secret forms, fail-closed secret lookup, head re-check, trusted-code requirement). 20 gate tests.
- 2026-11-24: nightly scheduled run created (see below).
- 2026-11-24: PR #24 verified (CI 6/6, verify:preview 33/33 at c460ec3 and cff89ed). T-201 → PR #25, T-203 → PR #26, both built by frontend-engineer agents in isolated worktrees, reviewed and verified on their Previews. Next ready tasks: T-102, T-103, T-104, T-202, T-204.

## Persistent execution (verified capabilities)
- Local scheduled tasks (Claude desktop app): available; run only while the app is open and the Mac is awake
  (keep-awake while working is on; a closed lid sleeps). Missed runs fire at next launch. Runs need a
  permission mode that does not stop on prompts.
- Cloud routines: available but cannot use the local Vercel login/bypass secret, so they cannot run Preview verification.
- PR monitoring: Auto-fix in the desktop app (wakes the session on CI failure/comments).
- **Configured:** scheduled task `prospect-terminal-nightly-dev` ("Prospect Terminal nightly dev run"), daily ~01:30–01:45 local, **Auto mode**, lock `scripts/ops/dev-loop-lock.sh`, state + reports in `~/.claude/prospect-terminal-dev-loop/`. Procedure: AUTONOMOUS-WORKFLOW.md §7. It merges only through `npm run merge:staging` (gate `ready` only; sensitive PRs stay owner-merged).
- **Unattended limits (documented, not worked around):** needs the app open and the Mac awake (lid open); app-level actions (settings, scheduled tasks, connectors) are refused while nobody watches; expired GitHub/Vercel logins need the owner; usage limits end a run early (state kept). The gate requires its code to equal `origin/staging` (true since PR #24 merged).

## Approvals needed from the owner (one consolidated list)
1. Merge PRs the gate marks `needs-human` (sensitive paths); routine `ready` PRs merge via `npm run merge:staging`.
2. Breakout detection: validated as approved and failed at every level (D-023); not built (PR #45 with its tooling merged 2026-11-28; nothing to merge).
3. Standing: data licensing (T-601), analytics methodologies (T-403, T-404), prior-season ingestion (T-501), deploy hook for refresh (T-502).
