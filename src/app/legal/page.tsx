import type { Metadata } from "next";
import Link from "@/components/ui/app-link";
import {
  BIRTH_DATE_MIN_AGE,
  CORRECTIONS_CONTACT,
  DATA_ATTRIBUTION,
  NOT_AFFILIATED,
} from "@/lib/site-notices";

export const metadata: Metadata = {
  title: "Terms & privacy",
  alternates: { canonical: "/legal" },
  description:
    "Where Prospect Terminal's data comes from, how it may be used, what the site records about visitors, and how to request a correction or removal.",
};

/** Data source, terms of use, privacy and corrections (docs/LICENSING-OUTREACH.md, section 5). */
export default function LegalPage() {
  return (
    <>
      <div className="page-heading">
        <h1>Terms &amp; privacy</h1>
        <p>
          Where the data comes from, how you may use this site, what it
          records about visits, and how to ask for a correction.
        </p>
      </div>
      <nav className="profile-tabs" aria-label="Sections">
        <a href="#source">Data source</a>
        <a href="#terms">Terms of use</a>
        <a href="#privacy">Privacy</a>
        <a href="#corrections">Corrections &amp; removal</a>
      </nav>
      <div className="method-grid">
        <div className="method-main">
          <section id="source" className="page-section method-section">
            <h2>Data source and attribution</h2>
            <p className="method-text">
              {DATA_ATTRIBUTION} The data belongs to MLB Advanced Media; the
              official record is on{" "}
              <a href="https://www.milb.com" rel="noopener">MiLB.com</a> and{" "}
              <a href="https://www.mlb.com" rel="noopener">MLB.com</a>.
              Momentum, percentiles and the other derived figures are
              Prospect Terminal&apos;s own calculations from those box scores
              (<Link href="/data">Data &amp; methodology</Link>).
            </p>
            <p className="method-text">{NOT_AFFILIATED} No club or league logos are used.</p>
          </section>

          <section id="terms" className="page-section method-section">
            <h2>Terms of use</h2>
            <ul className="method-list">
              <li>The site is free to read for personal, non-commercial use.</li>
              <li>
                Do not scrape, bulk-download or republish its data. Prospect
                Terminal offers no export, feed or API, and the underlying data
                remains subject to MLB Advanced Media&apos;s terms.
              </li>
              <li>
                Do not use the site for betting or wagering. It has no odds,
                betting features or live data feeds.
              </li>
              <li>
                Figures are provided as they are, without warranty. Check
                anything important against the official record.
              </li>
            </ul>
          </section>

          <section id="privacy" className="page-section method-section">
            <h2>Privacy</h2>
            <p className="method-text">
              There are no accounts and no cookies. Visits are counted with
              cookieless page-view analytics that record the page path (never
              the search text or filters in the address), the referring site,
              and coarse browser, device and country information; no visitor
              is identified across sites. Your watchlist is kept only in this
              browser&apos;s local storage and is never sent to the server.
            </p>
            <p className="method-text">
              Player information is limited to what official box scores and
              rosters publish. A full birth date is shown only for players{" "}
              {BIRTH_DATE_MIN_AGE} or older; for younger players the site
              shows their age only.
            </p>
          </section>

          <section id="corrections" className="page-section method-section">
            <h2>Corrections and removal</h2>
            <p className="method-text">
              Statistics follow the official box scores and are corrected
              automatically when the source corrects them. Players, their
              representatives or anyone else can ask for a correction or for
              personal details to be removed
              {CORRECTIONS_CONTACT ? (
                <>
                  {" "}at <a href={`mailto:${CORRECTIONS_CONTACT}`}>{CORRECTIONS_CONTACT}</a>.
                </>
              ) : (
                <>. A contact address will be published here before the site opens to the public.</>
              )}
            </p>
          </section>
        </div>
      </div>
    </>
  );
}
