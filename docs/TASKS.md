# Tasks

The working backlog. Agents pick the **first `ready` task whose dependencies are done**, move it to
`in-progress` (with branch name) in the same PR that implements it, and to `done` (with PR number and
verification evidence) when CI is green and `verify:preview` passes. Order within a milestone is priority.

Status: `ready` · `in-progress` · `in-review` (PR open) · `done` · `blocked` (reason) · `needs-approval` (owner decision).
Risk: **low** (UI/docs/tests), **medium** (services, caching, perf), **high** (data paths, security, config).
Every task's acceptance criteria implicitly include: lint, typecheck, `npm test`, `npm run build`, relevant
e2e suites, green CI, `verify:preview` 33+/all pass, docs updated (this file + PROJECT_STATUS.md).

## Milestone 1 — Engineering foundation

### T-101 Project source-of-truth docs — `done` (PR #24, merged 2026-11-25)
PRODUCT, ROADMAP, TASKS, ARCHITECTURE (current system), DECISIONS, RELEASE_CHECKLIST, PROJECT_STATUS; agent
definitions in `.claude/agents/`; staging merge gate. Risk: low (but touches agent rules → owner merges).

### T-102 Preview performance baseline — `done` (PR #27, merged 2026-11-25; baseline in PROJECT_STATUS.md)
Extend `verify:preview` to record cold and warm response times (server timing + total) for `/`, each level's
`/players`, one profile per level, `/trends`, into the JSON report; add a `--timings` summary.
AC: report contains per-path cold/warm ms; unit test for the timing summary; numbers recorded in
docs/PROJECT_STATUS.md for staging. Risk: low. Depends: —.

### T-103 Remove dead demo-era code — `done` (PR #28, merged 2026-11-25)
`src/services/prospects.ts`, `src/services/discovery.ts`, `src/data/demo.ts` users: confirm no route imports
them (build + grep), delete or move to test fixtures, keep the opt-in seed working or retire it explicitly.
AC: no user-facing import of demo data; tests updated (not weakened); bundle unchanged or smaller. Risk: low.

### T-104 Stale doc cleanup — `done` (PR #29, merged 2026-11-25)
README "nothing is deployed", VERCEL.md header, REDESIGN/VISUAL-DESIGN (mark historical or fold into
DECISIONS), Lightsail docs labelled "dormant alternative" consistently (DECISIONS D-003). AC: no doc
contradicts PROJECT_STATUS.md. Risk: low.

### T-105 Guarded staging merges — `done` (PR #30, merged 2026-11-25; enabled: T-106 rulesets in effect + the owner's allow rule)
`npm run merge:staging -- --pr N --sha S`: runs the gate, merges only on `ready` into `staging` with the sha pinned, verifies staging
afterwards and halts automatic merges on failure; 5/day limit; audit log. AC: unit tests for every refusal path;
bypass routes denied in `.claude/settings.json` (tested). Enabling: owner (see AUTONOMOUS-WORKFLOW §6a).

### T-106 Branch protection for `main` and `staging` — `done` (owner, 2026-11-25: rulesets `staging` and `main`, active, no bypass)
Require PRs and the CI checks listed in `scripts/staging-gate-support.ts`; no force pushes. GitHub setting: owner.

## Milestone 2 — Discovery and comparison

### T-201 Player comparison page — `done` (PR #25, merged 2026-11-25)
`/compare?level=<id>&ids=<uuid,uuid[,…]>` (2–4 players, same role, same level). Side-by-side season line,
selected window line, within-level percentile fingerprint, Momentum with confidence, sample sizes; "add to
compare" from profiles and directory rows; invalid/mixed ids give a clear notice, unknown ids 404-free notice.
AC: server-rendered, works without JS, CDN-cacheable like /players, a11y test passes, unit tests for the
query parsing and view model, nav e2e covers add → compare. No cross-level blending. Risk: low/medium.

### T-202 Watchlist (per browser) — `done` (PR #31, merged 2026-11-25)
Star button on profiles/directory rows, `/watchlist` page listing starred players with latest level line and
Momentum. localStorage only (wrapped in try/catch, empty-state works), no server state, no tracking.
AC: works with storage blocked (graceful), a11y passes, e2e covers star → list → unstar. Risk: low. Depends: —.

### T-203 Directory depth — `done` (PR #26, merged 2026-11-25; follow-ups: notice for dropped out-of-range values, blur+sort double navigation)
ISO and BABIP columns (hitters), age filter (min/max), stat-threshold filter (e.g. OPS ≥, K% ≤) for the
sortable columns, preset column groups. AC: URL state round-trips; server-side filtering; tests for parsing,
bounds and formulas (hand-computed fixtures); BABIP = (H−HR)/(AB−SO−HR+SF). Risk: low.

### T-204 Organization and team pages — `done` (PR #36, guarded merge 2026-11-26; CDN caching: T-204b)
`/orgs/[slug]` (players by affiliate and level) and team context; replace the filtered-directory links.
AC: data from the snapshot only; 404 for unknown; cacheable; tests. Risk: medium. Depends: —.
Built: `/orgs` (index with players per level) and `/orgs/[slug]` (abbreviation slug or UUID; same-slug clash lists
both instead of guessing; unknown → 404): per level (ladder order) and affiliate, hitters and pitchers with season
line and 14D Momentum, the directory's own rows (no new statistics). Organization links (profiles, home, trends,
directory Org column) open it; team links still open the team-filtered directory, linked from each affiliate.
"Orgs" in the header. **Not yet CDN-cached:** that needs `/orgs` and `/orgs/:slug` in `CDN_CACHED_ROUTES`
(src/lib/cdn-cache.ts, owner-merged) — follow-up T-204b.

### T-204b CDN-cache the organization pages — `done` (PR #37, owner-merged 2026-11-26; staging 8d4bcd5 verified 33/33)
Add `/orgs` and `/orgs/:slug` to `CDN_CACHED_ROUTES` (+ the vercel.test.ts list and the cdn-cache e2e), and point the
retired `/organizations/:path*` redirect (next.config.ts) at `/orgs`. Risk: low. Depends: T-204.
Built: both routes in `CDN_CACHED_ROUTES` (unit list + matcher cases incl. `/orgs/x/y` not cached); cdn-cache e2e covers `/orgs`,
an org page (+ query), an unknown org's cached 404, and `/organizations/x` → 307 to `/orgs`, uncached. VERCEL.md route list updated.

### T-205 Typeahead search — `done` (PR #38, guarded merge 2026-11-26, staging 04c446b verified 33/33)
Client island on the header search using a compact per-level name index. AC: <50 kB index, keyboard
accessible combobox, no request per keystroke beyond the index. Risk: medium.
Built: `/search/names?level=` (route handler, CDN header on 200 only) serves `{v, level, teams, players: [key, name, pos, team]}`
for every player with a line at the level; `key` is the shortest unique UUID hex prefix (≥ 10) because full UUIDs alone
would put the largest level (~2,000 players) over 50 kB gzipped. Test budget: 2,400 players → 44.6 kB gzipped (92.5 kB raw).
Picking opens `/search/player?level=&id=&q=`, which resolves the key against the same level and redirects to the profile; a key
that does not resolve (older deployment's index) falls back to `/players?level=&q=`. Header input is an ARIA 1.2 combobox
(listbox, aria-activedescendant, ArrowUp/Down, Enter, Escape, live count); index fetched on first focus (URL `?level=` or every
level), cached per page session; matching is local (accent/case-insensitive: name prefix > word prefix > substring, max 8).
Without JavaScript the form is unchanged (GET /players?q=). Tests: scripts/typeahead.test.ts, navigation e2e (one index request,
none per keystroke, keyboard pick → profile, Escape, plain submit; index JSON + redirect fallbacks).
Follow-up: the fallback directory search opens the hitters list, so a pitcher's stale key lands on an empty hitter search.

### T-206 Compare entry point from the directory — `done` (PR #33, guarded merge 2026-11-26, staging 65d655e verified 33/33)
A "compare" checkbox/link per row on /players building a /compare URL for the current level. AC: works without JS (form GET), max 4, e2e. Risk: low.
Built: "Cmp" checkbox column (single level only; "All levels" shows a pointer instead) and a GET form to `/compare`
(`/compare` now reads repeated `ids` fields as one list, still capped). With JS: client navigation, picks survive
paging and filters, clear on level/role change, 5th box disabled. Without JS: plain GET form, fully usable since T-207.

### T-207 Pages work without JavaScript — `done` (PR #34, guarded merge 2026-11-26, staging 5361a4f verified 33/33; owner-approved)
`/`, `/players`, `/trends`, `/data` and the header score strip rendered behind streamed `<Suspense>` boundaries, so with
JavaScript off their content stayed in `<div hidden id="S:…">` and only "Loading…" showed. Found in T-206. Fix: render in
place (no boundary; client navigations keep the old page and show the navigation hint). AC: e2e with JavaScript disabled
(content visible, no hidden streamed blocks; directory Apply search and compare picks by real clicks). Risk: low–medium
(first-byte now waits for data; pages are CDN-cached). `/analytics/models` (development only) keeps its boundary.

## Milestone 3 — Performance and reliability

### T-301 Profile season row without building every row — `done` (PR #43, merged 2026-11-27; re-scope approved by the owner 2026-11-26, D-018)
Replace `playerLevels` full scans with an index built once per snapshot. AC: profile render time measured
before/after (T-102 method), identical output (tests), memory not worse. Risk: medium.
Measured (nightly 2026-11-26, local, `profilePages` from src/services/competition/profile.ts over five fictional full-size
levels from `scaleSnapshot`, 46,530 lines per MiLB level, cold/warm ms per profile): `playerLevels` 0.8–1.2 / 0.6–0.7,
`playerProfile` 9.3–12.2 / 9.2–11.3, `playerAnalyticsView` 13.4–18.4 / 7.1–9.5. Across 468 profiles `playerLevels` averaged
0.52 ms. A per-snapshot index would save under 1 ms of a 0.2–1.1 s first render (T-102) and add per-player arrays to every
cached level, which breaks "memory not worse", so it was not built.
**Approved re-scope (D-018):** T-301 to `playerProfile` (src/services/afl/read-model.ts), which calls
`buildPlayerRows(s, "season")` for every player on each profile render just to `find` one row: about 9–11 ms per profile.
Reusing the memoized/precomputed season rows (`levelDirectoryRows`) or building only that player's row should remove most
of it; AC as before (T-102 timings, identical output, memory not worse).
Built: `playerProfile` builds only that player's row (context index over the player's own stints and lines; season
aggregates reused from the profile's window pass). Same full-size fixture level (46,530 lines, 112 profiles): **10.24 →
1.20 ms per profile**. Identical output: new test compares the row with `buildPlayerRows(s, "season")` for every player in six
snapshots (roster, game-lines-only and no-team players; tied roster rows). No new caches, so memory is not worse.

### T-302 DB integration suites in CI — `done` (PR #42, merged 2026-11-27; making it a required check is the owner's)
Built: CI job "Database integration suites": `postgres:17` service container (trust auth, no secrets), one fresh migrated
database per suite under the names the suites require, then all eight `test:*:db` suites. Not yet a required check:
after it is green, the owner can add it to the `staging`/`main` rulesets and `scripts/staging-gate-support.ts`.
Postgres service container in CI running the `*.integration.ts` suites against a disposable database.
AC: suites run green in CI; no secrets needed. Risk: medium.

### T-303 Verify Vercel CDN and identity behavior — `done` (PR #40, merged 2026-11-26; check 7 inconclusive, owner decision below open)
VERCEL.md Preview checks 3, 7, 8 via `vercel curl`/bypass: CDN cache headers honored, forged
`x-vercel-forwarded-for` overwritten, limiter on cache hits. AC: results recorded in VERCEL.md. Risk: low.
Done 2026-11-26 (VERCEL.md "Results of checks 3, 7 and 8"): CDN HIT on second request for pages, profiles and 404s; never
for RSC/`_rsc`; per-deployment scope; Deployment Protection before the cache. Check 7: 400 honest, 400 forged and 800 faster
(64 concurrent) requests all 200 with no 429 — spread over many instances, so identity overwrite and limiter-on-cache-hits
stay unanswered. **Owner decision:** accept the per-instance limiter on Vercel as documented, or add a diagnostic (limiter key /
instance id header on a debug route) to answer it.

### T-304 Mobile + accessibility pass on the Preview — `done` (PR #41, merged 2026-11-27)
Run `scripts/ops/a11y-scan.ts` against the Preview at 390 px and 1366 px; fix findings. Risk: low.
Done against a local production build of a fictional snapshot (the scan script cannot send the Preview bypass header;
structure and CSS are identical): 32 pages/states × 390 and 1366 px, incl. /orgs, /orgs/[slug], /compare, /watchlist,
/search/player. Found one rule, axe `link-in-text-block` (serious): team links in home trending rows and the "Players"
link in the empty /compare steps were told apart by colour only → now underlined like other in-text links (regression
test in accessibility.test.ts). Rescan: 0 violations. No horizontal page scroll at 390 or 768 px on 12 main pages.
Follow-up (optional): let the scan send the bypass header to the Preview's own host so it can run on real data.

### T-305 Momentum golden test platform note — `done` (PR #32, merged 2026-11-25; no assertion changed)
The golden test fails on macOS arm64 (1 of 2638: `Math.tanh` last-bit difference) and passes on Linux/CI.
Document Linux as the canonical platform in the test and ANALYTICS.md; optionally add `npm run test:golden`
guidance. Never regenerate or loosen. Risk: low.

## Milestone 4 — Analytics depth

### T-401 Age relative to level — `done` (PR #44, merged 2026-11-26; owner-approved, D-020)
Proposal in DECISIONS.md: level median age from the snapshot, shown as "+/- years vs level median".
Built: `src/services/players/level-age.ts` (definition in D-020). Directory column "±Lvl" (sortable, key `agerel`) and a
"vs <level> median" item on the profile; /data glossary entry. Tests: hand-computed decimal ages, median odd/even, the
population rule (lines + birth date), the 20-player minimum, sign/rounding/formatting, directory rows and sort.
The value is added in `directoryRows`, not `levelDirectoryRows`, so the memoized/precomputed rows and the Momentum
golden file (which records them) are unchanged — the golden file was not regenerated (D-015).
### T-402 Breakout detection methodology — `done` (approved as proposed 2026-11-26, D-021); validation → T-405
Proposal: docs/BREAKOUT-METHOD.md. Per-level, skill-rate (K%, BB%, ISO / K%, BB%) step-change flag with shrinkage,
permutation-calibrated false-discovery control, a level-standing bar and persistence. Includes an offline validation plan
on the 2026 snapshot (reliability, null calibration, holdout retention vs matched controls and naive baselines, churn)
and success criteria. No code until the owner approves §9 of the document; the first deliverable after approval is the
validation script and report only.
### T-405 Breakout validation (offline) — `done` (run as approved; failed at every level, D-023; report docs/reports/breakout-validation-2026.md)
Implement the pure detector (`src/analytics/breakout/`) and `npm run analytics:breakout-validate` per
docs/BREAKOUT-METHOD.md §6 on the 2026 snapshot; report against §7. No user-facing feature, no new data.
Built: detector, validation, report, `--synthetic`, 13 tests. Synthetic data shows the approved detector is precise
(null ≤ 0.02 flags/date, every flag a planted change) but underpowered and unstable (§10). Needs from the owner:
(1) the local snapshot (`npm run -s snapshot:export` with the read-only `DATABASE_URL`; the agent has no database
credential), then `npm run -s analytics:breakout-validate > report.md`; (2) decided 2026-11-27: run as approved (D-022).
### T-403 Prospect Grade methodology — `done` (approved as proposed 2026-11-28, D-029)
Proposal: docs/GRADE-METHOD.md. A statistical Grade (expected MLB value over six seasons, 20–80 scale) can only be
validated against past cohorts' outcomes, so it depends on ingesting past MiLB seasons and MLB careers (T-501) and on
licensing for public display (T-601). Two-stage regularized regression (P(MLB) × value given MLB), forward-in-time
validation against level/age/OPS baselines. No code or ingestion until the owner approves §9. Next: T-501 sizing estimate.
### T-409 Grade validation (offline) — `done` (PR #55, merged 2026-11-30; calibration rule D-032)
Validation code per GRADE-METHOD.md §6–§7 before any real data: `src/analytics/grade/` (rows from season-totals
records, outcome value, shrunk rates, two-stage ridge model, baselines (a)–(c), measures, §7 verdict, report), CLI
`scripts/grade-validate.ts` (`--synthetic [--null]`; `--records <file>` for the real run), tests `scripts/grade.test.ts`.
Implementation choices fixed in §10; synthetic report docs/reports/grade-validation-synthetic.md. Nothing on the site.
Calibration criterion decided (D-032: ±5 points or the decile's 95% sampling interval). Synthetic verdict "no Grade"
(calibration misses for test players new in the test seasons; §11). Still open: draft round. Real run after T-505:
a read-only export of the season-totals and player records to the `--records` file (owner-run).

### T-404 Similarity methodology — `done` (owner-approved as proposed 2026-11-27, D-024)
Method: docs/SIMILARITY-METHOD.md. Same-level, same-role, same-season profile similarity (shrunk, reliability-weighted
z-scores incl. age vs level; weighted Euclidean; top 5). Descriptive, not a projection.

### T-406 Similarity validation — `done` (D-025; branch `claude/t-404-similarity-method`)
Offline validation per SIMILARITY-METHOD.md §6–§7, nothing shown on the site. Acceptance: pure module
`src/analytics/similarity/`, CLI `scripts/similarity-validate.ts` reading `.data-snapshot/` only, unit tests, the
synthetic check (archetypes pass, noise fails) before the real-data run, implementation choices committed (§10) before
the real-data run, report `docs/reports/similarity-validation-2026.md`, random-sample face-validity review by the
baseball-analyst agent, verdict per level × role in §11. Building the profile UI is a separate task, only for level/roles
that pass and only after the owner approves showing it.

### T-407 Similarity next step — `done` ((a) D-026 rule, re-validated D-027; (b) display approved 2026-11-27, D-028 → T-408)
(a) Hitter position-group rule approved 2026-11-27 (D-026); re-validated, hitters pass at every level (D-027, SIMILARITY-METHOD.md §12).
(b) Approve showing hitter and pitcher lists on the profile as "similar so far this season" (browsing aid, no predictive
claim), with the display rules 2–4 of §11 and a score floor fixed in advance (§12). No UI work before (b).

### T-408 Similar players on the profile — `done` (PR #48, merged 2026-11-27; D-028)
Profile section "Similar at <level> so far this season" per role (both for two-way players): up to 5 players with
score ≥ 70, position, Bats/Throws, sample (flag † at ≥ 3× difference), score, observed rates, closest/furthest
dimensions (furthest by weighted contribution), a Compare link; honest states for AFL, < 100 PA/BF, small position
group, no close match. `/data#similarity` explains the method and that it is a browsing aid, not a projection.
Acceptance: unit tests, lint/typecheck/test/build, CI, verify:preview.

## Milestone 7 — Launch polish (target: private Production working well by 2026-12-31)

Regimen (owner, 2026-12-07: "finish the website working nicely by the end of 2026", no check-ins):
- The nightly run and any interactive session take the first `ready` task below; one task per PR, risk low/medium,
  merged only through `npm run merge:staging` (5/24h cap). Owner-gated items are listed once in PROJECT_STATUS.md and
  never block the next ready task.
- Every PR: lint, typecheck, `npm test`, build, relevant e2e, CI green, `verify:preview` all pass. Before merge, an
  independent review (qa-engineer for UI, security-reviewer for anything touching headers, scripts or data paths).
- Weekly targets: **Dec 8–14** T-701, T-702, T-703 · **Dec 15–21** T-704, T-705 · **Dec 22–28** T-706, T-707 ·
  **Dec 29–31** freeze: only fixes; refresh release PR #58 (staging → main) with a fresh promotion check.
- No new methodology, ingestion, environment, Production or paid-service changes inside this milestone.

### T-708 Faster clicks: prefetch on intent — `done` (PR #61, merged by the owner 2026-12-08)
Owner, 2026-12-08: Production feels "a little slow". Measured: compressed pages are small (17–56 KB) and the region is
`pdx1`; cached pages answer in ~90 ms, but every click is an uncached function request (profiles 0.6–0.9 s on staging,
~0.1–0.25 s locally; cold starts ~2.6 s). D-034: links prefetch on intent (150 ms rest or touch), so the click usually
finds the page ready. Evidence: navigation e2e 21/21 (passing over = none; rest = one prefetch of that page; click after
it = no request; cached revisits, history and the pending hint unchanged), unit 66/66 for the guard tests, lint,
typecheck, build. Remaining slowness = cold starts (an idle private site scales to zero); options in PROJECT_STATUS.

### T-701 Error and edge-state sweep — `done` (PR #60, merged 2026-12-08)
Every route answers bad input honestly instead of a 500 or a blank page: unknown `?level=`, unknown player id,
unknown org slug, `/compare` with 0/1/5 ids or ids from different levels, `/watchlist?ids=` with junk, empty search.
The 404 page gets its own `<title>` ("Not found"). A test (or e2e) per case.
Sweep result (local snapshot build): no 500s; unknown player/org → 404 page; `/compare` and `/watchlist` already
explain ignored ids. Fixed: an unknown `?level=` on `/`, `/players`, `/trends` and profiles now says so with a fixed
text (the value is never echoed, as before); a profile asked for a level the player has no games at says which level
it shows instead; the root 404 has the title "Page not found".

### T-702 Production post-deploy check (read-only) — `done` (PR #64, merged by the owner 2026-12-09)
`scripts/verify-production.ts` (run with `node --import tsx`, no package.json change): given the Production URL,
checks `/health` ready, one directory page per level, one profile, Deployment Protection on (anonymous request
refused), `x-robots-tag`/robots indexing off; sends the bypass header only to the given `*.vercel.app` host, never
prints it. Turns RELEASE_CHECKLIST "after" items into one command. Never deploys or changes anything.
Done: `node --import tsx scripts/verify-production.ts [--deployment dpl_…]` (12 checks, GET only, refuses anything
but a READY Production deployment on its own `*.vercel.app` host; header guard shared with `verify:preview`).
First run 2026-12-08 against `dpl_AAdYqbkyNtk7oAwszCqTTQuuKJkB` (main `906799a`): 12/12, including a cold start
(two 503s, then ready). Tests: `scripts/verify-production.test.ts`.

### T-703 Offseason clarity — `done` (PR #62, guarded merge 2026-12-08, staging verified 33/33)
The 2026 season is over; pages must not read as if games are current. Where a page shows "last 7/14/30 days",
recent results or the score strip, state the as-of date ("2026 season final · through Sep 13" / AFL "through
Nov 15") so a December visitor reads windows as end-of-season. No change to Momentum values or windows.
Done: `seasonProgress` (read-model) calls a level's season final when it has completed games and nothing after
the latest one is left to play (cancelled games ignored; schedule only, never the wall clock). The score strip
says "2026 season final · through Sep 20" or "Through Oct 31 · 20 later games not loaded" (snapshot data cannot
pick up later games) and, in snapshot mode, no longer lists stale "next scheduled" games. Home shows the same line
under the level picker; profiles say "season final, stats through …" and "Last 14 days to Sep 20"; trends say
"2026 season final"; the "Live data" tag is now "Real data". Found: the AFL snapshot stops at Oct 31 with 20 later
games unloaded (data refresh is owner-gated ingestion), so the AFL honestly reads as not final.

### T-704 Directory payload trim — `dropped` (measured 2026-12-08: not worth it; reopen only with new evidence)
`/players` HTML is ~390 KB per level page. Measure HTML + RSC bytes per page; cut duplication (e.g. row data sent
twice, unused columns in the payload) without changing what is shown. Report before/after bytes and warm timings
from `verify:preview`; no regressions on other pages.
Measured (local snapshot build, `/players?level=aaa`): 375 KB raw HTML but only 47 KB gzip / 30 KB brotli on the
wire. The largest duplication (one inline star SVG per row) is 43 KB raw yet saves ~1 KB gzip / 0.25 KB brotli,
because repetition compresses away. Byte trimming cannot make pages feel faster; the time is server work and cold
starts. Also measured: loading all five level snapshots takes ~0.2 s locally (AAA 60–80 ms, AFL 2–4 ms), a small
part of the ~2.6 s cold start, so lazy per-level loading is not worth its complexity either.

### T-705 Season leaders by level — `done` (PR #63, merged by the owner 2026-12-08)
A `/leaders?level=` page: top 10 per stat (hitters AVG/OBP/SLG/OPS/HR/SB/BB%/K%; pitchers ERA/WHIP/K%/BB%/K-BB%/IP)
with the level's qualification threshold stated, built from the same per-level season lines as the directory
(no cross-level blending). Linked from the header and the home Recent Leaders card. Snapshot mode, CDN-cached like
the directory, works without JavaScript.
Done: `src/services/leaders.ts` + `/leaders?level=`. Qualification = the minor leagues' published 2.7 PA / 0.8 IP
per game played by the player's latest roster team at the level (stated on the page with the example threshold);
counting stats (HR, SB, IP) need no minimum and skip zeros; ties share a rank. Header "Leaders" link, "Season
leaders →" on the home Recent Leaders card, CDN-cached like the directory (`CDN_CACHED_ROUTES`). Tests:
`scripts/leaders.test.ts`.

### T-706 Final QA pass — `done` (PR #65, guarded merge 2026-12-08, staging `11f1b73` verified 33/33; report `docs/reports/final-qa-2026-12.md`)
qa-engineer run on the staging Preview: every route at desktop and mobile widths, keyboard navigation, a11y scan,
console/network errors, timings vs the T-102 baseline. Fix what it finds in small PRs.
Result: no defects. axe (WCAG 2.0–2.2 A/AA) 0 violations on 19 routes × desktop/mobile × as-loaded/expanded;
22 routes × 2 widths: correct status (404 for unknown player/org/path), one `h1`, a page title, no horizontal
overflow, no console or failed requests; keyboard order skip link → logo → search → nav with visible focus.
Staging `e048c56` verify:preview 33/33 with timings at or under the T-102 baseline. `a11y:scan` now also covers
`/leaders`, `/orgs`, `/compare` and one organization page. (Started while T-702 #64 waits on the owner: it adds
an ops script only, no page change.)

### T-707 Release refresh — `done` (release #68 merged by the owner 2026-12-12; Production `dpl_8QHdD2BfnrjH3dEYfivHYBiq5vwr` checked 12/12)
Re-run `scripts/promotion-check.ts` on the final staging commit; update release PR #58's body with the report and
the list of user-visible changes since `main`. The owner sets Production env vars and merges; the agent then runs
T-702's check against Production and records the result in PROJECT_STATUS.md.
Progress 2026-12-09 (nightly): #58 is merged, so the refresh needs a new staging → main release PR, which only the
owner opens (agents open PRs against `staging` only). Promotion check on staging `11f1b73`: verify:preview 33/33
(`dpl_EmwP6v3QBYARpL5fcD1f6gjPe51d`, snapshot `eafb38a0abe8`); its one ⛔ was "main has commits that staging
lacks" — only the #58 merge commit `906799a` (no file changes). Branch `claude/t-707-release-sync` merges `main`
back into `staging` (tree unchanged) so the check can pass; after each release merge, repeat this back-merge.
Progress 2026-12-10 (nightly): #66 (back-merge) and #64 (T-702) are merged. Promotion check on staging `bd9e08b`:
verdict **ready-for-owner**, no ⛔ items — verify:preview 33/33 (`dpl_69pLi8T3msqFByy53rcCc9Eig6Ns`, snapshot
`eafb38a0abe8`), no merge halt, `main` `906799a` is an ancestor (19 commits to promote). Left: 👤 items only — the
owner opens and merges the staging → main release PR (Production env vars, protection, plan as listed by the check);
afterwards the agent runs `node --import tsx scripts/verify-production.ts` and records the result here.

### T-709 AFL organizations from MiLB affiliate rosters — `done` (PR #69, merged by the owner 2026-12-12; org-page wording #74)
Measured 2026-12-11 on snapshot `eafb38a0abe8`: 215 of 256 AFL players show "Organization unresolved" because the
AFL roster source leaves the organization empty. 196 of them have same-season MiLB roster observations that all name
one MLB organization (7 name two — trades — and 12 have none). The AFL loader now adds `affiliateOrganizationId` for
exactly those players (`src/services/afl/affiliate-org.ts`); the read model uses it only when the AFL roster names no
organization (`organizationSource: "milb-affiliate"`), and the profile link says where it came from. Statistics are
untouched (no cross-level blending). Acceptance: unit tests; Preview profile of an affected player names the org.
Verified 2026-12-11 on PR #69's Preview `dpl_C9YkyYKjiP1rEp8LvEHVe7jRyiHF` (33/33, snapshot `f3c0f491…`): an affected AFL
profile names its MLB organization with the affiliate-roster note. Merge after release PR #68 so the release contents stay fixed.

### T-710 Leaders Org column — `done` (PR #75, guarded merge 2026-12-12)
Every leaders board shows the player's MLB organization (affiliate-roster note for AFL players, T-709); board tracks
are at least 360px so no board scrolls sideways at 1366px (0 of 14 measured) and the page fits a 375px phone.

### T-711 Compare: add players by name search — `done` (PR #76, guarded merge 2026-12-12)
The compare page's "Add a player" box is the header typeahead limited to the comparison's level; a pick is resolved
server-side (`addKey` → `resolveNameKey`) and redirected to the canonical `ids` URL. Pasting a profile link still
works without JavaScript. Tests: compare 25/25, navigation e2e step (keyboard pick).

### T-712 Visual polish without licensed imagery — `done` (PR #93, guarded merge 2026-12-14, owner-approved; staging `520b5a2` verified 33/33)
Owner wants more visual "pop". Team logos and player headshots need written permission (club/MLB trademarks; MLBAM
photo copyright; MLBPA group licensing for likeness) and the T-601 request promises "no logos", so this task uses
**no logos, club colors, wordmarks or photos** of any kind (headshots are a question for the T-601 thread once MLB
answers). Presentation only: no new statistics, no methodology change, every value from the existing snapshot/views.
Start with a short audit of what already exists (profile percentiles, fingerprint, performance map, compare table)
and extend that rather than duplicating it.
- **Player marker:** an initials avatar (neutral gray/restrained teal, not derived from team colors) on profiles,
  compare columns and the header typeahead; decorative (`aria-hidden`), name stays the accessible text.
- **Badges/chips:** level, position (or role) and bats/throws as compact chips on profile headers and directory rows;
  organization/team as a neutral text abbreviation chip.
- **Percentile bars:** inline horizontal bars beside the percentile numbers that already exist (profile percentiles,
  compare), same-level only; colour scale must pass contrast and not be the only signal (number stays visible).
- **Sparklines:** a small rolling-window trend on profiles (and leaders/directory only if payload stays within ~5% of
  the T-102 baseline), drawn from windows already in the snapshot; no new aggregation.
- Keep the light, dense Savant/FanGraphs style (no gradients, glow, large cards); works at 375px and without
  JavaScript (server-rendered SVG/CSS, not client-only charts).
Acceptance: screenshots before/after at 1366px and 375px; axe 0 violations on changed routes; e2e for changed pages;
client JS and directory page size measured against the baseline; qa-engineer review.
Built (audit: profiles already had percentile bars and the full Trend chart, so those were not duplicated):
initials avatar on the profile header, compare columns and typeahead suggestions; position and bats/throws chips in
the profile context line (B/T moved out of the bio line); a server-rendered SVG sparkline of the 14-day Momentum
timeline in the profile's Momentum panel (the model's own points, fixed ±100 scale, `role="img"` with a text summary);
percentile bars beside the compare table's percentile numbers. Directory and leaders rows unchanged (no payload added).

## Milestone 5–6 — Data breadth and launch (owner-gated)

### T-501 Prior seasons ingestion — `needs-approval` (live ingestion + Neon capacity)
Sizing estimate for the Prospect Grade (D-029): docs/HISTORICAL-INGESTION-SIZING.md. Recommended: season totals
(MiLB 2012–2019, 2021; MLB 2013–2026) as one new record type, ≈ 100k rows, stays on Neon Free; per-game history
(≈ 2M lines) likely needs paid storage. Owner chose season totals (D-030), four full-season levels. Nothing ingested.

### T-503 Season-totals ingestion (code) — `done` (D-030; PR #51, merged 2026-11-28)
New normalized record "player season totals" (MiLB levels and MLB), adapter for the provider's season-stats endpoint,
planner and sink support, one table and migration, with every ingestion guarantee (stable source ids, provenance,
strict validation, one transaction per apply, idempotent replay, quarantine, freshness). Fixture tests only; no live
apply. Then: completeness check vs box scores (read-only), read-only preview, apply only with explicit approval.

### T-504 Season-totals completeness check — `done`
`scripts/season-totals-check.ts` and `src/ingestion/season-totals-check.ts`, with unit tests. Six level-seasons (every
level, 2012–2023) pass under the D-031 reconciliation rule; see `docs/reports/season-totals-completeness-2026.md`.
### T-505 Season-totals load on the Neon test branch — `done` (owner approved 2026-12-13)
Migration 0004 applied; read-only preview of every season (156k records; one issue); apply: MiLB 2012–2019, 2021 and
MLB 2013–2026, 23 seasons, one transaction each, 114,001 rows written. 2012 MiLB applied with `--accept-quarantine`:
one AAA pitching line (MLB person 529900) has no person record in the provider's 2012 data, so it is quarantined, not
guessed. Re-preview of 2016 after the apply: 0 inserts, 0 updates (replay-safe). Reports in ~/pt-runs/totals-*.json.
The site does not read these tables yet; the real Grade validation run (T-409) can now use them.
Run in order, reporting after each step:
1. Migration 0004 on the test branch (additive, two new tables).
2. A read-only preview of every season: MiLB 2012–2019 and 2021, MLB 2013–2026.
3. The apply, with explicit approval.
### T-502 In-season automatic refresh — `done` (approved by the owner 2026-12-13; PR #84, merged 2026-12-14; inert until the owner adds the secrets)
GitHub Actions schedule (10:20/16:20 UTC) → `refresh:data --apply` → Vercel deploy hook only when rows changed
(`src/ingestion/refresh/redeploy.ts`, `scripts/refresh-redeploy.ts`, tests). Inert until the owner adds the secrets
and variable in docs/DATA-REFRESH.md "Scheduled refresh on GitHub Actions". Owner merges (`.github/`).
### T-603 Promotion check staging → main — `done` (PR #57, merged 2026-12-07; staging `182d76e` verified 33/33; release PR #58 opened with its report)
Read-only `scripts/promotion-check.ts` (+ support, tests) for RELEASE_CHECKLIST.md C: verifies the staging commit,
fast-forward, merge halt, range notes (migration 0004 is not read by the site; the build guard needs
`PT_DATA_SOURCE=snapshot` on Production), and lists owner-only items (env, protection, plan, approval, licensing).
Never merges, deploys or reads environment variables. Recognizes D-033 (private Production accepted).
### T-601 Data licensing — `blocked` (legal decision; hard launch blocker)
2026-12-13/14: the owner emailed the permission request (docs/LICENSING-OUTREACH.md §7, with the one-page overview and
screenshots) to mlbamsponsorship@mlb.com, the address MLB.com's About page lists, but it bounced (550 5.4.1 recipient
rejected: the inbox does not accept outside mail). Next: the same request to Licensing_PublishingDepartment@mlb.com,
asking for routing, and/or a call to 212-485-3444. Follow up ~10 business days after a delivered email. Keep every
reply in writing.
### T-604 Licence-readiness site changes — `done` (PR #73, merged by the owner 2026-12-12)
Prepares the site for the MLBAM permission request (docs/LICENSING-OUTREACH.md §5): footer attribution to MLB Advanced
Media and a non-affiliation notice on every page; `/legal` (data source, terms of use: no scraping/bulk reuse/betting,
privacy, corrections and removal), in the sitemap and CDN-cached like `/data`; full birth dates shown only for players
18 or older on the level's as-of date (age only for minors); a MiLB.com link. Corrections contact published 2026-12-13 (owner's address, at the owner's request). Owner item left: replace the attribution wording with MLBAM's once agreed.
Not done: per-player links to official MiLB.com profiles need the MLB person ID in the read model, which today keeps
provider IDs inside `source_identities` (owner decision).
### T-602 Privacy notice + retention, error monitoring, production verification — `blocked` on T-601

### T-801 Player moves (transactions) — `in-review` (owner chose it first 2026-12-14; rights: T-601; docs/NEWS-AND-TRACKING.md §1 A)
Status: ingestion #91 (merged 2026-12-14); profile display #92 (merged 2026-12-15). Remaining parts below wait for the owner to mark them `ready`. Migration 0005 and the 2026 apply done on the Neon test branch
2026-12-15 with owner approval (23,902 moves, 0 issues; replay unchanged). Next: add moves to `refresh:data`; org page and home lists.
Ingest MLB Stats API transactions (promotions, assignments, injured list, releases) as a normalized record; show a
"Moves" list on profiles, org pages and the home page. No article text.

### T-802 Tracking data for tracked parks — `needs-approval` (rights + analytics sign-off; NEWS-AND-TRACKING.md §2)
Per player-game tracking aggregates (exit velocity, launch angle, pitch velocity/spin) where the feed has them
(Triple-A, most FSL, part of the AFL); raw values and level-relative percentiles only; "not tracked" elsewhere.

## Known bugs / debt (tracked here, fix through tasks above)

- Momentum golden test macOS-only failure (CI/Linux canonical, documented: T-305).
- ~~`verify:preview --sha <short sha>` waited until `--wait-minutes` ran out~~ — fixed on `claude/verify-short-sha`: short
  hex shas are expanded with local git, anything else is refused (`fullCommitSha`, tested). Owner merges (trusted file).
- `scripts/site-data.test.ts` "watchdog: a connection that keeps trickling…" is timing-sensitive: failed once in a loaded local full `npm test` run (2026-11-25), passed 3/3 alone. Watch in CI; harden its timing margins if it recurs (never loosen what it asserts).
- Snapshot loaders have no ORDER BY. Resolved at export (branch `claude/snapshot-row-order`): rows are written in one
  canonical order, so the same data always gives the same files and snapshot id; a test shows that no view model,
  profile, analytics view or similar-players list depends on row order (scripts/vercel.test.ts, 1c). The live
  (database) mode keeps the read order, which the same test shows does not change any output.
- `scripts/deploy-rehearsal.test.ts` "no build while a data refresh is running…" failed once in a loaded local full `npm test` (2026-11-30: "not healthy after 1s"), passed 3/3 alone. Same treatment as the watchdog test: watch in CI; harden only its timing margins if it recurs.
- `staleTimes` experimental, prefetch classification depends on Next internals (VERCEL.md M1) — watch on Next upgrades.
- Unused demo-era tables (`news_items`, `highlights`, `prospect_scores`, `conferences`) — keep until a migration is approved.
- Deprecated transitive dev deps (`@esbuild-kit/*` via drizzle-kit) — update when upstream fixes.
