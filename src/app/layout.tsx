import type { Metadata } from "next";
import Link from "@/components/ui/app-link";
import { ScoreStrip } from "@/components/home/score-strip";
import { Header } from "@/components/layout/header";
import { metadataBase } from "@/lib/site-url";
import { indexingEnabled } from "@/lib/indexing";
import { webAnalyticsEnabled } from "@/lib/web-analytics";
import { WebAnalytics } from "@/components/layout/web-analytics";
import { DATA_ATTRIBUTION, NOT_AFFILIATED } from "@/lib/site-notices";
import "./globals.css";
/**
 * Request-time metadata so `metadataBase` (the origin of canonical URLs) comes from the server's
 * `PT_SITE_URL`, never from the request's Host header (src/lib/site-url.ts).
 */
export const generateMetadata = (): Metadata => ({
  metadataBase: metadataBase(),
  // Staging and other non-public deployments (PT_INDEXING=off) are never indexed.
  ...(indexingEnabled() ? {} : { robots: { index: false, follow: false } }),
  title: {
    default: "Prospect Terminal — prospect performance and Momentum",
    template: "%s | Prospect Terminal",
  },
  description:
    "Player-first prospect analytics: trending prospects, Momentum, game logs and scouting-style player profiles built on real 2026 Minor League Baseball (Triple-A to Single-A) and Arizona Fall League data.",
});
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <Header />
        {/* Rendered in place, not behind <Suspense>: on dynamic pages a streamed strip would stay on
            "Loading scores…" without JavaScript (see src/app/players/page.tsx). */}
        <ScoreStrip />
        <main id="main" className="main-shell">
          {children}
        </main>
        <footer className="site-footer">
          <Link href="/">Prospect Terminal</Link>
          <span>
            2026 MiLB (Triple-A to Single-A) and Arizona Fall League data. {DATA_ATTRIBUTION} {NOT_AFFILIATED}{" "}
            Momentum measures recent change, not overall quality.
          </span>
          <Link href="/players">Players</Link>
          <Link href="/trends">Trends</Link>
          <Link href="/data">Data &amp; methodology</Link>
          <Link href="/legal">Terms &amp; privacy</Link>
          <a href="https://www.milb.com" rel="noopener">MiLB.com</a>
        </footer>
        {/* Vercel Web Analytics: only on Vercel, path-only page views (src/lib/web-analytics.ts). */}
        {webAnalyticsEnabled() && <WebAnalytics />}
      </body>
    </html>
  );
}
