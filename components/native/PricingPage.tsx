import { Faq, Section } from "../Layout";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import ComparisonTable from "./ComparisonTable";
import type { NativeRouteProps } from "./registry";
import { uiStringsFor } from "../../lib/ui-strings";
import PricingPlans from "./PricingPlans";
import { CopyText } from "./CopyText";

type Cta = { label: string; href: string; product?: string };

/** The hero's checkout calls: straight to each plan's checkout, never back to this page. */
function checkoutHref(product?: string): string {
  return product ? `/api/pay/checkout?plan=${product}` : "/pricing/";
}

export default function PricingPage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const [plans, ...rest] = content.sections;
  const ctas = content.ctas as Cta[];
  return <>
    <SiteHeader config={config} routePath="/pricing/" />
    <main id="main" className="page-main pricing-page">
      <header className="inner-hero inner-hero--center ss-container">
        <h1>{content.h1}</h1><p className="page-lede"><CopyText text={content.heroText} /></p>
        {ctas.filter(c => c.product === "pro").map(cta =>
          <a className="ss-primary" key={cta.product} href={checkoutHref(cta.product)}
            data-shipsite-checkout="true" data-product={cta.product} data-shipsite-cta=""
            data-shipsite-moment="page" data-shipsite-offer={cta.product} rel="nofollow">{cta.label}</a>)}
      </header>
      <section className="pricing-section ss-container" id={plans.id}>
        <h2 className="sr-only">{plans.title}</h2>
        <PricingPlans items={plans.items || []} ctas={ctas} t={t} />
      </section>
      {rest.map(section =>
        <section className="pricing-compare ss-container" id={section.id} key={section.id}>
          <div className="section-heading"><h2>{section.title}</h2><p><CopyText text={section.body} /></p></div>
          {section.table && <ComparisonTable table={section.table} />}
        </section>)}
      {content.faq && <Section id="faq" title={t.faq}><Faq items={content.faq} /></Section>}
    </main>
    <SiteFooter config={config} />
  </>;
}
