/**
 * MLB organization of an AFL player from the same season's MiLB affiliate rosters.
 *
 * AFL clubs mix players from several organizations, and the AFL roster source usually leaves the
 * player's organization empty. The same year's MiLB roster observations carry it (the affiliate's
 * verified parent organization). A player gets an organization here only when ALL of their
 * MiLB roster observations that season name the same one; a player seen in two organizations
 * (a trade) or with no MiLB observation stays unresolved. Nothing is inferred beyond that.
 */
export function soleAffiliateOrganizations(
  observations: readonly { playerId: string; organizationId: string }[],
): Map<string, string> {
  const seen = new Map<string, string | null>();
  for (const { playerId, organizationId } of observations) {
    const prior = seen.get(playerId);
    if (prior === undefined) seen.set(playerId, organizationId);
    else if (prior !== organizationId) seen.set(playerId, null);
  }
  const out = new Map<string, string>();
  for (const [playerId, org] of seen) if (org) out.set(playerId, org);
  return out;
}
