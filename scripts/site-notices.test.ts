import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { BIRTH_DATE_MIN_AGE, CORRECTIONS_CONTACT, DATA_ATTRIBUTION, NOT_AFFILIATED, showBirthDate } from "../src/lib/site-notices";
import { STATIC_PAGES } from "../src/lib/crawl-policy";
import { CDN_CACHED_ROUTES } from "../src/lib/cdn-cache";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("licensing and privacy notices (docs/LICENSING-OUTREACH.md)", () => {
  it("shows a full birth date only for players 18 or older on the reference date", () => {
    assert.equal(BIRTH_DATE_MIN_AGE, 18);
    assert.equal(showBirthDate("2008-09-01", "2026-09-01"), true, "18th birthday");
    assert.equal(showBirthDate("2008-09-02", "2026-09-01"), false, "one day short of 18");
    assert.equal(showBirthDate("2010-01-15", "2026-09-01"), false, "16");
    assert.equal(showBirthDate("2001-04-05", "2026-09-01T23:00:00Z"), true, "timestamp reference");
  });

  it("hides the birth date when the age cannot be computed", () => {
    assert.equal(showBirthDate(null, "2026-09-01"), false);
    assert.equal(showBirthDate("2001-04-05", null), false);
  });

  it("the profile gates its Born field on showBirthDate", () => {
    const src = read("src/components/player/afl-profile.tsx");
    assert.match(src, /player\.birthDate && showBirthDate\(player\.birthDate, asOf\) &&/);
    assert.equal((src.match(/<dt>Born<\/dt>/g) ?? []).length, 1, "one Born field, the gated one");
  });

  it("every page carries the attribution, the non-affiliation notice and the Terms & privacy link", () => {
    assert.match(DATA_ATTRIBUTION, /MLB Advanced Media, L\.P\./);
    assert.match(NOT_AFFILIATED, /not affiliated with or endorsed by Major League Baseball/);
    const layout = read("src/app/layout.tsx");
    assert.match(layout, /\{DATA_ATTRIBUTION\} \{NOT_AFFILIATED\}/);
    assert.match(layout, /href="\/legal"/);
  });

  it("the Terms & privacy page is public, sitemapped and CDN-cached like /data", () => {
    assert.ok((STATIC_PAGES as readonly string[]).includes("/legal"));
    assert.ok((CDN_CACHED_ROUTES as readonly string[]).includes("/legal"));
    const page = read("src/app/legal/page.tsx");
    for (const id of ["source", "terms", "privacy", "corrections"]) assert.match(page, new RegExp(`id="${id}"`));
  });

  it("never publishes a placeholder contact address", () => {
    assert.ok(CORRECTIONS_CONTACT === null || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(CORRECTIONS_CONTACT));
  });
});
