import { Faq, Section } from "../Layout";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import ComparisonTable from "./ComparisonTable";
import type { NativeRouteProps } from "./registry";
import { uiStringsFor } from "../../lib/ui-strings";
import PricingPlans from "./PricingPlans";
import { CopyText } from "./CopyText";

export default function PricingPage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const [plans, compare, trust] = content.sections;
  return <>
    <SiteHeader config={config} routePath="/pricing/" />
    <main id="main" className="page-main pricing-page">
      <header className="inner-hero inner-hero--center ss-container">
        <h1>{content.h1}</h1><p className="page-lede"><CopyText text={content.heroText} /></p>
        {content.ctas.map(cta => <a className="ss-primary" href={cta.href} key={cta.href}>{cta.label}</a>)}
      </header>
      <section className="pricing-section ss-container" id={plans.id}>
        <h2 className="sr-only">{plans.title}</h2>
        <PricingPlans items={plans.items || []} t={t} />
      </section>
      <section className="pricing-compare ss-container" id={compare.id}>
        <div className="section-heading"><h2>{compare.title}</h2><p><CopyText text={compare.body} /></p></div>
        {compare.table && <ComparisonTable table={compare.table} />}
      </section>
      <section className="ownership-note ss-container" id={trust.id}>
        <h2>{trust.title}</h2><p><CopyText text={trust.body} /></p>
      </section>
      {content.faq && <Section id="faq" title={t.faq}><Faq items={content.faq} /></Section>}
    </main>
    <SiteFooter config={config} />
  </>;
}
