"use client";

export type AnalyticsConfig = {
  gtm?: string;
  ga4?: string;
  clarity?: string;
  plausible?: { src: string; domain: string };
  cloudflare?: string;
};
type Analytics = AnalyticsConfig;
// First-party counts are handled by SiteEvents. Never load vendor tags.
export function AnalyticsTags(_props: { analyticsTags?: Analytics; production: boolean }) {
  return null;
}
