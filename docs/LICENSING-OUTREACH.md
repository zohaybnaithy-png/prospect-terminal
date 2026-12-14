# MLB data licensing: outreach plan (research, 2026-12-12)

Companion to [DATA-LICENSING.md](./DATA-LICENSING.md) (the open questions) and T-601. This file is
the *how*: who owns the rights, who to contact, how to pitch, what to change on the site first, and
the steps to a public launch. Not legal advice; have a lawyer read any agreement before signing.

## 1. What the rules actually say (verified)

Checked live on 2026-12-12: every `statsapi.mlb.com` response carries
`"copyright": "Copyright 2026 MLB Advanced Media, L.P. ... terms posted here http://gdx.mlb.com/components/copyright.txt"`.
That file says the data is MLBAM's proprietary content, that only **individual, non-commercial,
non-bulk** use is allowed, and that any other use needs **prior written authorization from MLBAM**.

What that means for Prospect Terminal:

- A public site that stores full seasons and republishes them is **bulk** and **redistribution**,
  even with no ads. Being non-commercial alone does not make the site compliant. You need written
  permission, or a licensed feed, before a public launch.
- The counterparty is **MLB Advanced Media, L.P. (MLBAM)**, MLB's digital arm. MLB has run Minor
  League Baseball's central operations since 2021, and the Arizona Fall League is an MLB league, so
  MiLB and AFL data also go back to MLB/MLBAM. There is no separate MiLB rights holder to chase.

## 2. Two legitimate routes

| Route | What you get | Cost / effort | Fit for Prospect Terminal |
|---|---|---|---|
| **A. Written permission from MLBAM** for the Stats API data you use now | A letter or short agreement covering public display, storage and derived metrics | Free to ask; slow, may go unanswered. MLB has no published process for indie developers | Best fit: no code changes (the current adapter stays). Most realistic as a **non-commercial** permission |
| **B. Licensed feed from Sportradar** (MLB's exclusive official data distributor, deal extended through 2032; MLB also owns equity in Sportradar) | A commercial licence plus a supported API | Not public. A competitor claims contracts start near **$10k/month** (unverified). Trial access exists ("Base" package) | Expensive. Its MLB API reportedly covers only about 100 minor leaguers per org, not every MiLB player. Its 2021 media addendum **bars creating derived data points without written approval**, which covers Momentum. Ask about both before paying |

Other vendors (SportsDataIO, Stats Perform/Opta, Gracenote) license MLB data, but none of them
confirmed full MiLB box-score coverage in this research. Ask each one directly if route A fails. The
`SourceAdapter` boundary means a vendor swap is a new adapter, not a rewrite.

**Recommendation:** pursue A first, as a narrowly scoped non-commercial request, and ask Sportradar
for a quote and its MiLB coverage at the same time, so you have a fallback and a price anchor.

## 3. Who to contact

MLB publishes **no data-licensing or API desk**. These are the published entry points (from
mlb.com's *About MLB* page, 2026-12-12), best first:

1. **Sponsorships and Affiliate Relations / licensing intake**: `mlbamsponsorship@mlb.com` (**bounced 2026-12-14**: 550 5.4.1, rejects outside mail; use the phone or `Licensing_PublishingDepartment@mlb.com`, the consumer-product licensing inbox on the same page, asking to be routed),
   212-485-3444, Major League Baseball, 1271 Avenue of the Americas, New York, NY 10020. It is the
   general business-inquiry door; ask them to **route you to whoever handles MLBAM data / Stats API
   licensing**.
2. **MLB.com Copy and Photo License Requests**: same phone (212-485-3444) and address, no email. A
   fallback for "licensing MLBAM content" if route 1 does not answer.
3. **Sportradar sales**: the contact form on sportradar.com, plus a trial account at
   developer.sportradar.com. Ask for MLB **and MiLB** coverage, price for a small non-commercial or
   early-stage site, and whether derived metrics are allowed.
4. **Warm introductions (often the fastest):** on LinkedIn, look for people at MLB / MLBAM with
   titles such as *Baseball Data*, *Data Partnerships*, *Business Development*, *Developer
   Relations* or *Minor League Baseball operations*. A short, polite note asking who owns Stats API
   licensing usually gets further than a generic inbox. Also use alumni networks, baseball-analytics
   conferences (SABR Analytics, Saberseminar) and MLB/club hackathons.
5. **Your own counsel:** a sports/IP lawyer to read whatever comes back. If you are a student, a
   university entrepreneurship or IP legal clinic often does this free.

Do not use the press line, the Department of Investigations or player-agent contacts for this.

## 4. How to make the pitch convincing

MLB's interests: growing MiLB fandom and attendance, protecting its paid data deals (betting,
Sportradar), protecting its brand, and protecting players' privacy. Pitch to those.

**Ask for something small and specific.** Not "license your data", but:

> A limited, revocable, non-commercial permission to display MiLB and AFL box-score statistics and
> roster facts from the Stats API on a free, attributed prospect-tracking site, including our own
> derived metrics, with no bulk export and no betting use.

**Lead with what's in it for MLB:**

- **More MiLB fans:** a player-first site that helps people follow prospects across affiliates, and
  sends traffic back to MiLB.com / MLB.com player pages, tickets and MLB Pipeline.
- **No conflict with their paid business:** no betting odds or integration, no live
  play-by-play feed, no resale or bulk download, no API for others.
- **Responsible engineering:** twice-daily cached reads (not live polling), rate-limited,
  provenance on every record, a snapshot architecture with no runtime calls to their API, and a
  deletion plan if permission ends.
- **Respect for players:** age instead of full birth dates for minors (see section 5), and a
  corrections/removal contact.
- **Proof, not promises:** a 2-minute screen recording or screenshots of the private Production
  site, plus a one-page PDF. A built, polished product is far more convincing than an idea.

**Offer concessions up front:** attribution on every page, a "not affiliated with MLB" notice, no
logos or marks, termination on notice with deletion, willingness to sign their standard terms, and
revisiting terms before any monetization.

**Be patient and persistent:** one follow-up after about 10 business days, then try the next
contact. Keep every reply in writing (the copyright notice requires *written* authorization).

## 5. Site changes that make "yes" easier (do these before reaching out)

Items 1, 3 (birth dates; the corrections contact is still the owner's to publish) and 4 are built (T-604); item 2 is a site-wide MiLB.com link only, because per-player links need provider IDs in the read model (owner decision).

1. **Attribution** in the footer and on the Data page: "Data © MLB Advanced Media, L.P. Used with
   permission." (wording to be confirmed by MLB), plus "Not affiliated with or endorsed by MLB or
   MiLB."
2. **Link out** from every player to their official MiLB.com / MLB.com profile.
3. **Privacy:** show age, not full birth date, and consider hiding height/weight for players under 18;
   add a privacy notice and a corrections/removal contact (T-602).
4. **Terms of use page:** no scraping, no bulk reuse, no betting use.
5. **Keep what's already right:** no CSV/bulk export, no logos, no scraped sources, no ads.
6. **Search indexing and sitemap** stay off until the agreement says they are fine (item 8 in
   DATA-LICENSING.md).
7. **A shareable demo:** keep Production private (D-033) but prepare screenshots or a short video
   for the pitch rather than sharing the protected URL.

## 6. Steps to a public deployment

1. **Decide the model:** free and non-commercial now (simplest ask), monetization later only with a
   new agreement. Vercel Hobby is non-commercial only too; any revenue also means Vercel Pro.
2. **Prepare the pitch kit:** one-pager, demo video/screenshots, the section 5 changes.
3. **Send outreach** (section 3, contacts 1 and 4) and, in parallel, request a Sportradar quote and
   MiLB coverage.
4. **Get the answer in writing;** have a lawyer review it.
5. **Implement the terms** (attribution wording, data limits, retention), record the decision in
   DATA-LICENSING.md, DECISIONS.md and T-601.
6. **Launch:** privacy notice (T-602), domain, `PT_INDEXING=on` on Production, the refresh timer.
   All are owner-approved steps in this repo.
7. **If MLB says no or never answers:** stay private (D-033), or buy a licensed feed (route B) and
   add a new adapter.

## 7. Draft first email

> **Subject:** Permission request: non-commercial use of MLB Stats API data for a free MiLB prospect site
>
> Hello,
>
> I'm [name], an independent developer. I've built Prospect Terminal, a free, player-first site
> that helps fans follow Minor League and Arizona Fall League prospects across levels and
> affiliates. It currently runs privately while I seek permission.
>
> The site uses MiLB and AFL box-score statistics and roster facts from the MLB Stats API. Its
> copyright notice permits only individual, non-commercial, non-bulk use without MLBAM's written
> authorization, so before making the site public I'd like to request that authorization, or be
> pointed to the right person or licensing program.
>
> What I'm asking for: a limited, revocable, non-commercial permission to display these statistics
> with attribution, including a few metrics I compute from them.
>
> What I commit to: attribution to MLB Advanced Media on every page and links back to official
> MiLB.com player pages; no ads, betting use, bulk downloads, resale or logos; cached twice-daily
> reads; age rather than birth dates for minors; and deleting the data on request.
>
> A one-page overview and a short demo video are attached. Could you route this to whoever handles
> Stats API or data licensing? I'm happy to adjust anything to fit your terms.
>
> Thank you,
> [name] · [email] · [site name]

## Sources (2026-12-12)

- Live `statsapi.mlb.com/api/v1/sports/11` response and `gdx.mlb.com/components/copyright.txt`
  (fetched directly).
- [About MLB: contacts](https://www.mlb.com/official-information/about-mlb)
- [MLB Terms of Use](https://mlb.com/tou), [MiLB terms](https://www.milb.com/about/terms-of-use)
- [MLB and Sportradar expanded exclusive partnership through 2032](https://sportradar.com/content-hub/news/major-league-baseball-and-sportradar-announce-expanded-exclusive-partnership-through-2032/)
- [Sportradar Official Media Data Addendum](https://developer.sportradar.com/Official_Media_Data_Addendum)
- [Sportradar MLB API overview](https://developer.sportradar.com/baseball/reference/mlb-overview)
- [Sportradar pricing claim (competitor page, unverified)](https://sharpapi.io/compare/sportradar-alternative)
- [SportsDataIO pricing](https://sportsdata.io/pricing)
- [Copyright notice quoted in awesome-public-datasets#220](https://www.github.com/awesomedata/awesome-public-datasets/issues/220)
