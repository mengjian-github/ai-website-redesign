"use client";

import { useState } from "react";
import type { PageCta } from "../../lib/content";
import type { UiStrings } from "../../lib/ui-strings";
import { CopyText } from "./CopyText";

type Plan = { title: string; body: string };

/** The plan's tier id, as the pricing contract names it: "Pro (yearly)" → "pro-yearly". */
function productOf(title: string): string {
  const yearly = /\(yearly\)\s*$/.test(title);
  const base = title.replace(/\s*\(yearly\)\s*$/, "");
  const slug = base.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return yearly ? `${slug}-yearly` : slug;
}

/** Split the approved terms into the big price figure and the rest of the line. */
function priceOf(body: string): { price: string; rest: string } {
  const match = body.match(/\$[\d.]+(?:\/mo)?/);
  if (!match) return { price: "", rest: body };
  const rest = body.slice(body.indexOf(match[0]) + match[0].length).replace(/^[\s,]+/, "");
  return { price: match[0].replace("/mo", ""), rest };
}

export default function PricingPlans({ items, ctas, t }: { items: Plan[]; ctas: PageCta[]; t: UiStrings }) {
  const [billing, setBilling] = useState<"monthly" | "yearly">("monthly");
  const isYearly = (item: Plan) => /\(yearly\)\s*$/.test(item.title);
  const shown = items.filter(item => isYearly(item) === (billing === "yearly"));

  const card = (item: Plan) => {
    const product = productOf(item.title);
    const cta = ctas.find(c => (c as unknown as { product?: string }).product === product);
    const { price, rest } = priceOf(item.body);
    const label = cta?.label ?? `Start ${item.title.replace(/\s*\(yearly\)\s*$/, "")}`;
    const recommended = product === "pro";
    return <article className={recommended ? "price-card price-card--recommended" : "price-card"} key={product}>
      <div>
        <h3>{item.title.replace(/\s*\(yearly\)\s*$/, "")}</h3>
        <p className="ss-plan-terms"><CopyText text={item.body} /></p>
      </div>
      {price && <div className="price-card__offer"><strong>{price}</strong><span>{rest}</span></div>}
      <a className="ss-primary price-card__action" href={`/api/pay/checkout?plan=${product}`}
        data-shipsite-checkout="true" data-product={product} data-shipsite-cta=""
        data-shipsite-moment="page" data-shipsite-offer={product} rel="nofollow">{label}</a>
    </article>;
  };

  return <div className="pricing-plans" data-billing={billing}>
    <div className="billing-switch" role="group" aria-label={t.billingPeriod}>
      <button type="button" className="ss-secondary" aria-pressed={billing === "monthly"} onClick={() => setBilling("monthly")}>{t.monthly}</button>
      <button type="button" className="ss-secondary" aria-pressed={billing === "yearly"} onClick={() => setBilling("yearly")}>{t.yearly}</button>
    </div>
    <div className="pricing-grid">
      <div className="pricing-grid__set">{shown.map(card)}</div>
    </div>
  </div>;
}
