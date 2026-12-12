# Final QA pass (T-706) — 2026-12-08

Scope: every route at desktop (1366 px) and phone (390 px) widths, keyboard navigation, accessibility scan,
console and network errors, and timings against the T-102 baseline. Read-only; nothing deployed or changed.

**Verdict: no defects found.** No fix PRs needed.

## Setup

- Local: `origin/staging` `e048c56`, snapshot mode (`PT_DATA_SOURCE=snapshot`, precomputed views on, all five
  levels ready), `next start` on localhost. Snapshot `8b418063…` (local copy; same code paths as the Preview).
- Preview: staging `e048c56`, deployment `dpl_7Z1oBy6FPVE2KPWishR2j4cZGeuc`, snapshot `eafb38a0abe8`.

## Accessibility (axe-core, WCAG 2.0/2.1/2.2 A + AA)

`npm run -s a11y:scan` with the extra paths `/leaders`, `/leaders?level=afl`, `/orgs`, `/orgs/az`, `/compare`,
`/compare?ids=<two AA players>`, `/watchlist?ids=junk`, `/players?level=bogus`:
19 routes × 2 widths × 2 states (as loaded, and with every disclosure and the phone filter panel open) =
76 scans, **0 violation nodes**. The scan's defaults now include `/leaders`, `/orgs`, `/compare` and one
organization page discovered from `/orgs`, so later runs cover the Milestone 7 pages without extra flags.

## Routes, console, network, layout

Playwright crawl of 22 routes at both widths (`/`, `/?level=afl`, `/players` hitters/pitchers/single-a, a profile
and the same profile at a level without games, `/trends` ×2, `/leaders` ×2, `/orgs`, `/orgs/az`, `/compare` empty
and with two ids, `/watchlist` empty and with junk ids, `/data`, and the bad inputs below):

| Check | Result |
|---|---|
| Status | 200 everywhere; 404 for `/players/not-a-uuid`, `/orgs/nope`, `/nope` |
| Titles | every page has its own title (404s: "Player not found", "Organization not found", "Page not found") |
| Headings | exactly one `h1` per page |
| Horizontal overflow at 390 px | none (page `scrollWidth` = viewport on every route) |
| Console | no errors or warnings, apart from the browser's own "Failed to load resource: 404" for the 404 pages themselves |
| Failed requests | none |
| `?level=bogus` | 200 with the fixed "unknown level" notice (T-701), value not echoed |

## Keyboard

On every route the first tab stops are: skip link → logo → header search → Search button → Home → Players, each
visible with a focus indicator. The search input draws its ring on the surrounding search frame
(`.global-search:focus-within`, globals.css), by design. Typeahead and client navigation keyboard behaviour
are covered by the navigation e2e suite (green in CI on every PR).

## Timings vs the T-102 baseline (staging Preview, `verify:preview --timings`)

| Path | T-102 first / warm p50 (ms) | Now first / warm p50 (ms) |
|---|---|---|
| `/` | 96 (HIT) / 106 | 2153 (MISS, cold start) / 80 |
| `/players?level=*` | 93–121 (HIT) / 97–111 | 229–332 (MISS) / 78–100 |
| profiles | 206–1055 (MISS) / 97–112 | 193–1020 (MISS) / 72–96 |
| `/trends?level=*` | 150–334 (MISS) / 102–110 | 150–259 (MISS) / 81–95 |

Warm (CDN) answers are 10–25 ms faster than the baseline; first profile renders are unchanged. The `/` first
request landed on a fresh instance (cold start, ~2.1 s; known, see T-708 notes) and the directory's first
requests were CDN misses on a new deployment, which the T-102 run happened not to hit. No regression.

## Open (not defects)

- Cold starts on an idle private site (~2–2.6 s first request) remain; options are owner-gated (PROJECT_STATUS).
- The AFL snapshot stops at Oct 31 with 20 later games unloaded (T-703); refreshing it is owner-gated ingestion.
