"use client";

import NextLink from "next/link";
import { useEffect, useRef, useState, type ComponentProps } from "react";

/** Pending state of the enclosing Link (see src/components/ui/link-pending-hint.tsx). */
export { useLinkStatus } from "next/link";

/** How long the pointer must rest on a link before its page is prefetched (intent, D-034). */
export const INTENT_DWELL_MS = 150;

/**
 * The `prefetch` value the wrapper gives Next.js's Link: the caller's when set, otherwise OFF until
 * the visitor shows intent (D-006 + D-034).
 */
export const linkPrefetch = (
  callerPrefetch: ComponentProps<typeof NextLink>["prefetch"],
  intent: boolean,
): ComponentProps<typeof NextLink>["prefetch"] => (callerPrefetch !== undefined ? callerPrefetch : intent);

/**
 * The site's only `Link` (ESLint forbids importing `next/link` elsewhere). Identical to Next.js's
 * `Link`, except for when it prefetches:
 *
 * - Never because a link is visible (D-006, docs/VERCEL.md *Prefetching*): every page is rendered
 *   per request, so each prefetch is a server request, and viewport prefetching used to issue
 *   50–65 of them per page view (docs/TRAFFIC.md) against Vercel Hobby's monthly caps.
 * - On intent (D-034): when the pointer rests on the link for INTENT_DWELL_MS, or a finger touches
 *   it, the page is prefetched once, so the click that usually follows finds it ready instead of
 *   waiting for the server. A pointer passing over links, a page view, keyboard focus and a click
 *   made before the dwell ends issue no prefetch. At most one request per link the visitor points
 *   at, and the prefetched page is the one the click would have fetched anyway.
 * - A caller's explicit `prefetch` wins (no intent handling).
 */
export default function Link({
  prefetch,
  onMouseEnter,
  onMouseLeave,
  onTouchStart,
  onClick,
  ...props
}: ComponentProps<typeof NextLink>) {
  const [intent, setIntent] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cancel = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
  };
  useEffect(() => cancel, []);
  const own = prefetch === undefined;
  return (
    <NextLink
      prefetch={linkPrefetch(prefetch, intent)}
      onMouseEnter={(e) => {
        if (own && !intent && !timer.current) timer.current = setTimeout(() => setIntent(true), INTENT_DWELL_MS);
        onMouseEnter?.(e);
      }}
      onMouseLeave={(e) => {
        cancel();
        onMouseLeave?.(e);
      }}
      onTouchStart={(e) => {
        cancel();
        if (own) setIntent(true);
        onTouchStart?.(e);
      }}
      onClick={(e) => {
        cancel();
        onClick?.(e);
      }}
      {...props}
    />
  );
}
