"use client";

import { useState } from "react";
import type { PageCta } from "../../lib/content";
import type { UiStrings } from "../../lib/ui-strings";
import { CopyText } from "./CopyText";

type Plan = { title: string; body: string; price?: string; period?: string; cta?: PageCta };

export default function PricingPlans({ items, t }: { items: Plan[]; t: UiStrings }) {
  const [billing, setBilling] = useState<"monthly" | "yearly">("monthly");
  const free = items[0];
  const paid = items.slice(1);
  const card = (item: Plan, index: number) => {
    const product = item.cta ? new URL(item.cta.href, "https://local.invalid").searchParams.get("plan") : null;
    return <article className={`price-card${index === 0 && billing === "monthly" ? " price-card--recommended" : ""}`} key={`${billing}-${item.title}`} data-shipsite-paywall={product ? "true" : undefined} data-shipsite-moment={product ? "page" : undefined} data-shipsite-offer={product || undefined}>
    <div>
      <h3>{item.title.replace(" (yearly)", "")}</h3>
      <p className="ss-plan-terms"><CopyText text={item.body} /></p>
    </div>
    <div className="price-card__offer"><strong>{item.price}</strong><span><CopyText text={item.period ?? ""} /></span></div>
    {item.cta && (() => { const product = new URL(item.cta.href, "https://local.invalid").searchParams.get("plan"); return product ? <a className="ss-primary price-card__action" href={item.cta.href} data-shipsite-checkout="true" data-shipsite-cta="true" data-shipsite-moment="page" data-shipsite-offer={product} data-product={product}>{item.cta.label}</a> : <a className="ss-secondary price-card__action" href={item.cta.href}>{item.cta.label}</a>; })()}
  </article>;
  };
  return <div className="pricing-plans" data-billing={billing}>
    <div className="billing-switch" role="group" aria-label={t.billingPeriod}>
      <button type="button" className="ss-secondary" aria-pressed={billing === "monthly"} onClick={() => setBilling("monthly")}>{t.monthly}</button>
      <button type="button" className="ss-secondary" aria-pressed={billing === "yearly"} onClick={() => setBilling("yearly")}>{t.yearly}</button>
    </div>
    <div className="pricing-grid">
      <article className="price-card price-card--free">
        <div><h3>{free.title}</h3><p className="ss-plan-terms"><CopyText text={free.body} /></p></div>
        <div className="price-card__offer"><strong>{free.price}</strong><span>{free.period}</span></div>
        {free.cta && <a className="ss-primary price-card__action" href={free.cta.href}>{free.cta.label}</a>}
      </article>
      <div className="pricing-grid__set" hidden={billing !== "monthly"}>{paid.filter((_, index) => index % 2 === 0).map((item, index) => card(item, index))}</div>
      <div className="pricing-grid__set" hidden={billing !== "yearly"}>{paid.filter((_, index) => index % 2 === 1).map((item, index) => card(item, index))}</div>
    </div>
  </div>;
}
