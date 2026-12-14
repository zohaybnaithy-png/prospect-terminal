import { ageOn } from "./format";

/**
 * Site-wide licensing and privacy notices (docs/LICENSING-OUTREACH.md, section 5). The wording of the
 * attribution is provisional: replace it with whatever MLB Advanced Media's written terms require
 * (docs/DATA-LICENSING.md, item 6).
 */
export const DATA_ATTRIBUTION =
  "Statistics, rosters and schedules © MLB Advanced Media, L.P., from the MLB Stats API.";
export const NOT_AFFILIATED =
  "Prospect Terminal is independent and not affiliated with or endorsed by Major League Baseball, Minor League Baseball or any club.";

/**
 * Contact for corrections and removal requests. Null until the owner publishes an address; the
 * Terms & privacy page then says one will be added before a public launch (never a placeholder).
 */
export const CORRECTIONS_CONTACT: string | null = "zohayb.naithy@gmail.com";

/** Below this age a player's full birth date is not shown; only the age is (privacy, minors). */
export const BIRTH_DATE_MIN_AGE = 18;

/**
 * Whether a profile may show the player's full birth date: only when the age on `asOf` is known
 * and at least 18. With no reference date the age is unknown, so the date stays hidden.
 */
export function showBirthDate(birthDate: string | null, asOf: string | null): boolean {
  if (!birthDate || !asOf) return false;
  return ageOn(birthDate, asOf) >= BIRTH_DATE_MIN_AGE;
}
