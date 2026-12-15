# News and Savant-style tracking data: what exists and what it takes (research, 2026-12-14)

The owner asked what Prospect Terminal needs to show news articles and Baseball Savant-style data.
Nothing here is built. Each option lists the rights question first, because both depend on T-601.

## 1. News

| Option | What users see | Rights | Cost | Effort |
|---|---|---|---|---|
| **A. Transactions feed** (MLB Stats API `/transactions`) | Per player and per team: "promoted to Double-A", "placed on the 7-day IL", "released", with dates | Same source and the same MLBAM permission as the stats (T-601). Facts, not articles | Free | Small: one new record type through the existing ingestion pipeline; a "Moves" list on profiles, org pages and the home page |
| **B. Links out** to MiLB.com / club / MLB Pipeline stories | Headline + link, no article text | Headlines and feeds are MLB content: needs MLBAM's OK (add to the T-601 conversation) | Free | Small, once allowed |
| **C. Licensed player-news feed** (fantasy-style blurbs, e.g. RotoWire, RotoBaller via SportsDataIO) | A short news blurb per player | Commercial licence; confirm minor-league coverage and display rights before paying | Quote only (not published) | Medium: new adapter + display |
| **D. Original notes** written for the site | Your own short write-ups | You own them | Your time | Small (a simple notes file or CMS) |

Not allowed without permission: copying or scraping articles or RSS text from MLB.com, MiLB.com, ESPN, The Athletic,
Baseball America, FanGraphs or others (CLAUDE.md data licensing).

Verified 2026-12-14: `/transactions?sportId=12` returned 83 Double-A entries for 2026-08-01..03 (Assigned 43, Status
Change 29, Released 9, Selected 2), each with a readable one-line description and the player's MLB person id.

**Recommendation:** A now (no new rights beyond T-601), B as an add-on to the MLBAM request, C only after launch
if users want blurbs.

## 2. Savant-style tracking data (exit velocity, launch angle, pitch velocity, spin)

The same MLB Stats API game feed (`/api/v1.1/game/{gamePk}/feed/live`) carries per-pitch tracking where the park has
Hawk-Eye. Sampled 2026 games (2026-08-15, 2026-09-05, AFL 2026-10-10..12):

| Level | Tracking in the feed |
|---|---|
| Triple-A (sportId 11) | **Yes, every game sampled** (16/16): pitch velocity, spin, movement, exit velocity, launch angle |
| Double-A (12) | **No** (0/8) |
| High-A (13) | **No** (0/9) |
| Single-A (14) | **Florida State League mostly yes** (4 of 5 parks); Carolina League no |
| Arizona Fall League (17) | **Some parks** (Surprise, Scottsdale yes; others no) |

So Savant-style pages are possible for **Triple-A, most of the FSL and part of the AFL**, and must say "not tracked"
everywhere else. That is never estimated and never blended across levels.

What it takes:
1. **Rights:** the feed is the same MLBAM content, but pitch-level data is far more "bulk" than box scores. Ask for it
   explicitly in the T-601 conversation. Never scrape baseballsavant.mlb.com.
2. **Ingestion:** a new normalized record (per player per game: batted balls, average and max exit velocity, hard-hit
   count, launch-angle bands; pitchers: pitch counts and average velocity/spin by pitch type) through the existing
   adapter → planner → sink, with all ingestion guarantees. Per-game aggregates keep it to roughly 100k rows a season
   (Neon Free is fine); storing every pitch (~1M rows/season) would likely need paid storage.
   One feed request per game (~3,000 tracked games a season), within the twice-daily refresh.
3. **Site:** a "Tracking" section on profiles (raw measured values and level-relative percentiles, like Savant's bars),
   with the sample size shown, and "not tracked at this level" elsewhere.
4. **Analytics approval:** raw measurements (EV, max EV, hard-hit %, velocity, spin) are facts. Modelled metrics
   (xwOBA, barrels, Stuff+) are new methodology and need the owner's sign-off (CLAUDE.md).

Effort: about 1–2 weeks of agent work after the rights question is answered.

## 3. What the owner needs to do

1. In the MLBAM conversation (T-601), also ask about (a) transactions/moves, (b) linking MiLB.com headlines and
   (c) pitch-level tracking data from the game feed.
2. Choose which to build first. Proposed order: A transactions → tracking (AAA/FSL/AFL raw values) → B links.
3. For player-news blurbs (C): request quotes only if wanted after launch.

## Sources

- MLB Stats API responses fetched 2026-12-14 (schedule, game feed, transactions).
- [MLB Terms of Use](https://mlb.com/tou) and [MiLB terms](https://www.milb.com/about/terms-of-use)
- [Minor league Statcast coverage (MLB.com)](https://www.mlb.com/news/minor-league-statcast-data-compared-to-mlb)
- [SportsDataIO data rights and licensing](https://sportsdata.io/help/data-rights-and-licensing-questions)
