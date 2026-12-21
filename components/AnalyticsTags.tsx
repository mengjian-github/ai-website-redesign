"use client";

import measurementMode from "../lib/shipsite-measure-mode";
import { useEffect } from "react";
import type { SiteConfig } from "../lib/site-config";

export type AnalyticsConfig = {
  gtm?: string;
  ga4?: string;
  clarity?: string;
  plausible?: { src: string; domain: string };
  cloudflare?: string;
};
type Analytics = AnalyticsConfig;
type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: any[]) => void;
  clarity?: (...args: unknown[]) => void;
};

function load(src: string, attributes: Record<string, string> = {}) {
  const script = document.createElement("script");
  script.async = true;
  script.src = src;
  for (const [name, value] of Object.entries(attributes)) script.setAttribute(name, value);
  document.head.appendChild(script);
}

export function AnalyticsTags({ analyticsTags, production }: { analyticsTags?: Analytics; production: boolean }) {
  useEffect(() => {
    if (measurementMode === "none" || !production || !analyticsTags) return;
    const w = window as AnalyticsWindow;

    if (analyticsTags.gtm) {
      w.dataLayer = w.dataLayer || [];
      w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      load(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(analyticsTags.gtm)}`);
    }
    if (analyticsTags.ga4) {
      w.dataLayer = w.dataLayer || [];
      w.gtag = function () { w.dataLayer!.push(arguments); };
      w.gtag("js", new Date());
      w.gtag("config", analyticsTags.ga4, { client_storage: "none" });
      load(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(analyticsTags.ga4)}`);
    }
    if (analyticsTags.clarity) {
      w.clarity = w.clarity || function (...args: unknown[]) {
        const queue = ((w.clarity as unknown as { q?: unknown[] }).q ||= []);
        queue.push(args);
      };
      load(`https://www.clarity.ms/tag/${encodeURIComponent(analyticsTags.clarity)}`);
    }
    if (analyticsTags.plausible?.src && analyticsTags.plausible.domain) {
      load(analyticsTags.plausible.src, { "data-domain": analyticsTags.plausible.domain });
    }
    if (analyticsTags.cloudflare) {
      load("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: analyticsTags.cloudflare }),
      });
    }
  }, [analyticsTags, production]);

  return null;
}
